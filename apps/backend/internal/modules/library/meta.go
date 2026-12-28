package library

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/platform/imageprep"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// MetaMediaTTL is how long Meta keeps an uploaded file and its id ("Media
// IDs returned by the API expire after 30 days", Cloud API media
// reference).
const MetaMediaTTL = 30 * 24 * time.Hour

// MetaReuseMargin is how much longer a cached id must stay valid to be
// used, so a message queued now is still sent with a live id (and a long
// campaign renews it before it lapses).
const MetaReuseMargin = 24 * time.Hour

// CodeAssetGone fails a send whose library file was deleted.
const CodeAssetGone = "LIBRARY_ASSET_DELETED"

func (s *Service) open(ctx context.Context, key string) (io.ReadCloser, storage.Info, error) {
	if err := s.checkKey(ctx, key); err != nil {
		return nil, storage.Info{}, err
	}
	return s.stores.Private.Get(ctx, key)
}

// whatsAppFile opens what WhatsApp gets of a: the stored file, or for an
// image WhatsApp would refuse as it is (type, size, edge, not 8-bit RGB,
// rotated by EXIF) a copy made by PrepareImage (the stored file stays as
// it is). It returns the name, type and size to send the body with.
func (s *Service) whatsAppFile(ctx context.Context, a db.MediaAsset) (name, mime string, size int64, body io.ReadCloser, err error) {
	rc, _, err := s.open(ctx, a.StorageKey)
	if err != nil {
		return "", "", 0, nil, err
	}
	if a.Kind != "image" {
		return a.Name, a.MimeType, a.SizeBytes, rc, nil
	}
	defer func() { _ = rc.Close() }()
	if err := CheckWhatsApp(a, "image"); err != nil {
		return "", "", 0, nil, err
	}
	data, err := io.ReadAll(io.LimitReader(rc, imageprep.MaxInput+1))
	if err != nil {
		return "", "", 0, nil, err
	}
	if !needsPreparing(a) && imageprep.Ready(imageprep.Inspect(data), int64(len(data))) {
		return a.Name, a.MimeType, int64(len(data)), io.NopCloser(bytes.NewReader(data)), nil
	}
	out, err := imageprep.Prepare(ctx, data)
	if err != nil {
		if e := imageprep.Refusal(err); e != nil {
			return "", "", 0, nil, apperr.Validation("asset_id", e.Msg)
		}
		return "", "", 0, nil, err
	}
	return preparedName(a.Name, out.Ext), out.MIME, int64(len(out.Data)), io.NopCloser(bytes.NewReader(out.Data)), nil
}

// Open returns an asset the viewer sees and its stored file (or preview).
//
// With a conversation, a file the viewer does not see in the library (a
// private one) still opens when a template message of that conversation
// was sent with it and the viewer reads the conversation: the message was
// sent, so whoever sees the thread sees its header.
func (s *Service) Open(ctx context.Context, id uuid.UUID, thumbnail bool, conversationID *uuid.UUID) (db.MediaAsset, string, error) {
	a, err := s.Get(ctx, id)
	if e, ok := apperr.As(err); ok && e.Status == http.StatusNotFound && conversationID != nil && s.inThread != nil {
		if s.inThread(ctx, *conversationID, id) != nil {
			return a, "", notFound()
		}
		if a, err = s.q.GetMediaAssetAny(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return a, "", notFound()
		}
	}
	if err != nil {
		return a, "", err
	}
	key := a.StorageKey
	if thumbnail {
		if a.ThumbKey == nil {
			return a, "", apperr.NotFound("This file has no preview.")
		}
		key = *a.ThumbKey
	}
	if err := s.checkKey(ctx, key); err != nil {
		return a, "", notFound()
	}
	return a, key, nil
}

// SetConversationAccess installs the conversation check of Open: check
// returns nil when the request's user reads the conversation and one of its
// template messages showed the asset.
func (s *Service) SetConversationAccess(check func(ctx context.Context, conversationID, assetID uuid.UUID) error) {
	s.inThread = check
}

// CheckUse checks that an asset can be used as use (image, video, audio,
// document) on WhatsApp: it exists, the user choosing it sees it (API
// keys and jobs see team files and what they were given), and it meets
// WhatsApp's limits.
func (s *Service) CheckUse(ctx context.Context, id uuid.UUID, use string) (db.MediaAsset, error) {
	var a db.MediaAsset
	var err error
	if viewer(ctx) != uuid.Nil {
		a, err = s.Get(ctx, id)
	} else {
		a, err = s.q.GetMediaAssetAny(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			err = notFound()
		}
	}
	if err != nil {
		if e, ok := apperr.As(err); ok && e.Status == 404 {
			return a, apperr.Validation("asset_id", "This library file does not exist or is not shared with you.")
		}
		return a, err
	}
	if a.Kind != use {
		return a, apperr.Validation("asset_id", "\""+a.Name+"\" is a "+a.Kind+", not a "+use+".")
	}
	return a, CheckWhatsApp(a, use)
}

// MetaMediaID returns a Meta media id of the asset for the sending number:
// the cached one while it stays valid for MetaReuseMargin, else the file
// is uploaded again from the library and the new id cached for
// MetaMediaTTL. Meta ties uploaded media to the number that uploaded it,
// so ids are kept per number.
func (s *Service) MetaMediaID(ctx context.Context, id, phoneNumberID uuid.UUID, use string) (string, error) {
	a, err := s.q.GetMediaAssetAny(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", &apperr.Error{Status: 422, Code: CodeAssetGone, Message: "The library file of this message was deleted."}
	}
	if err != nil {
		return "", err
	}
	if use != "" {
		if err := CheckWhatsApp(a, use); err != nil {
			return "", err
		}
	}
	m, err := s.q.GetMediaAssetMeta(ctx, db.GetMediaAssetMetaParams{AssetID: id, PhoneNumberID: phoneNumberID, MarginSeconds: MetaReuseMargin.Seconds()})
	if err == nil {
		return m.MetaMediaID, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return "", err
	}
	up, err := s.upload(ctx, phoneNumberID, a)
	if err != nil {
		return "", err
	}
	exp := up.ExpiresAt
	if exp.IsZero() {
		exp = s.now().Add(MetaMediaTTL)
	}
	if err := s.q.UpsertMediaAssetMeta(ctx, db.UpsertMediaAssetMetaParams{AssetID: id, PhoneNumberID: phoneNumberID, MetaMediaID: up.ID, ExpiresAt: exp}); err != nil {
		s.log.WarnContext(ctx, "library Meta id not cached", "asset_id", id, "err", err)
	}
	return up.ID, nil
}

// ForgetMetaMedia drops a cached id Meta refused, so the next send uploads
// the file again.
func (s *Service) ForgetMetaMedia(ctx context.Context, id, phoneNumberID uuid.UUID) {
	if err := s.q.DeleteMediaAssetMeta(ctx, db.DeleteMediaAssetMetaParams{AssetID: id, PhoneNumberID: phoneNumberID}); err != nil {
		s.log.WarnContext(ctx, "library Meta id not dropped", "asset_id", id, "err", err)
	}
}

// ForSending is the library as messaging.Service sees it (SetAssets).
func (s *Service) ForSending() messaging.Assets { return sending{s} }

type sending struct{ s *Service }

func (x sending) CheckUse(ctx context.Context, id uuid.UUID, use string) error {
	_, err := x.s.CheckUse(ctx, id, use)
	return err
}

func (x sending) MetaMediaID(ctx context.Context, id, pn uuid.UUID, use string) (string, error) {
	return x.s.MetaMediaID(ctx, id, pn, use)
}

func (x sending) ForgetMetaMedia(ctx context.Context, id, pn uuid.UUID) {
	x.s.ForgetMetaMedia(ctx, id, pn)
}

func (x sending) MarkUsed(ctx context.Context, id uuid.UUID) { x.s.MarkUsed(ctx, id, "", nil, "") }

// SampleUploader uploads a template example to Meta (channels.Service).
type SampleUploader interface {
	UploadTemplateSample(ctx context.Context, accountID uuid.UUID, filename, mimeType string, body io.Reader) (string, string, int64, error)
}

// TemplateSample uploads library file assetID as a template example of
// account accountID (Meta's header_handle) and returns the handle with the
// type and size Meta got: the template builder's "from the library" and the
// offer screen's image header.
func (s *Service) TemplateSample(ctx context.Context, up SampleUploader, accountID, assetID uuid.UUID) (handle, mime string, size int64, err error) {
	a, err := s.Get(ctx, assetID)
	if err != nil {
		return "", "", 0, err
	}
	if a.Kind == "audio" {
		return "", "", 0, apperr.Validation("asset_id", "Template examples are images, videos or documents.")
	}
	if err := CheckWhatsApp(a, a.Kind); err != nil {
		return "", "", 0, err
	}
	name, mime, _, rc, err := s.whatsAppFile(ctx, a)
	if err != nil {
		return "", "", 0, err
	}
	defer func() { _ = rc.Close() }()
	handle, mime, size, err = up.UploadTemplateSample(ctx, accountID, name, mime, rc)
	if err != nil {
		return "", "", 0, err
	}
	s.RememberSample(ctx, handle, a.ID)
	s.MarkUsed(ctx, a.ID, "", nil, "")
	return handle, mime, size, nil
}

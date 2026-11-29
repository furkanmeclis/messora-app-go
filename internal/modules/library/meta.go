package library

import (
	"context"
	"errors"
	"io"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// MetaMediaTTL is how long Meta keeps an uploaded file and its id ("Media
// IDs returned by the API expire after 30 days", Cloud API media
// reference).
const MetaMediaTTL = 30 * 24 * time.Hour

// MetaReuseMargin: a cached id is used only while it stays valid this
// much longer, so a message queued now is still sent with a live id (and
// a long campaign renews it before it lapses).
const MetaReuseMargin = 24 * time.Hour

// CodeAssetGone fails a send whose library file was deleted.
const CodeAssetGone = "LIBRARY_ASSET_DELETED"

func (s *Service) open(ctx context.Context, key string) (io.ReadCloser, storage.Info, error) {
	if err := s.checkKey(ctx, key); err != nil {
		return nil, storage.Info{}, err
	}
	return s.stores.Private.Get(ctx, key)
}

// Open returns an asset the viewer sees and its stored file (or preview).
func (s *Service) Open(ctx context.Context, id uuid.UUID, thumbnail bool) (db.MediaAsset, string, error) {
	a, err := s.Get(ctx, id)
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

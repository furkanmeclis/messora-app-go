package messaging

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/imageprep"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// MediaStore keeps inbound media in the private object store. New keys are
// tenant-scoped (t/<tenant>/media/<yyyy>/<mm>/<uuid>.<ext>); keys written
// before (aa/bb/<uuid>-<hex> under MEDIA_DIR) still open with the local
// driver.
type MediaStore struct{ st storage.Store }

// NewMediaStore returns a media store on st.
func NewMediaStore(st storage.Store) *MediaStore { return &MediaStore{st: st} }

// Store returns the underlying object store.
func (m *MediaStore) Store() storage.Store { return m.st }

// Open returns a stored file of the context's tenant.
func (m *MediaStore) Open(ctx context.Context, key string) (io.ReadCloser, storage.Info, error) {
	if err := storage.CheckTenantKey(storage.TenantKey(ctx), key); err != nil {
		return nil, storage.Info{}, err
	}
	return m.st.Get(ctx, key)
}

// Check rejects a key outside the context's tenant.
func (m *MediaStore) Check(ctx context.Context, key string) error {
	return storage.CheckTenantKey(storage.TenantKey(ctx), key)
}

// mediaType picks the stored content type: the declared one, unless the
// bytes are markup or text that a browser would render while the declared
// type is not text (HTML sent as an "image", say).
func mediaType(declared string, head []byte) string {
	declared = strings.ToLower(strings.TrimSpace(strings.SplitN(declared, ";", 2)[0]))
	sniffed := strings.SplitN(http.DetectContentType(head), ";", 2)[0]
	switch {
	case declared == "":
		return sniffed
	case strings.HasPrefix(sniffed, "text/") && sniffed != "text/plain" && !strings.HasPrefix(declared, "text/"):
		return sniffed
	}
	return declared
}

// keepMedia records a Meta media of a message and schedules its download.
func keepMedia(ctx context.Context, tx pgx.Tx, q *db.Queries, messageID uuid.UUID, metaID, mimeType, filename string) error {
	f, err := q.InsertMediaFile(ctx, db.InsertMediaFileParams{MessageID: &messageID, MetaMediaID: &metaID, MimeType: mimeType, Filename: filename})
	if err != nil {
		return err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeMediaDownload), map[string]string{"media_id": f.ID.String()}, 0)
	return err
}

// keepSentMedia keeps a copy of the file a person sent from the inbox (POST
// /media, then its id), so the conversation shows it like the customer sees
// it. Library files need no copy (MediaAssetOf); automations and API
// clients send one file to many customers, which must not be stored once
// for each.
func keepSentMedia(ctx context.Context, tx pgx.Tx, q *db.Queries, messageID uuid.UUID, in SendInput) error {
	if in.Media == nil || in.Media.ID == "" || in.Source != "panel" {
		return nil
	}
	return keepMedia(ctx, tx, q, messageID, in.Media.ID, "", in.Media.Filename)
}

// MediaAssetOf is the library file an outbound message was sent with (its
// id stays in the stored payload).
func MediaAssetOf(m db.Message) (uuid.UUID, bool) {
	if m.Direction != "outbound" {
		return uuid.Nil, false
	}
	switch m.Type {
	case "image", "video", "audio", "document":
	default:
		return uuid.Nil, false
	}
	var p map[string]json.RawMessage
	var md whatsapp.Media
	if json.Unmarshal(m.Payload, &p) != nil || json.Unmarshal(p[m.Type], &md) != nil || md.AssetID == "" {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(md.AssetID)
	return id, err == nil
}

// mediaLifetime is how long Meta keeps a file a customer sent.
const mediaLifetime = 7 * 24 * time.Hour

// DownloadMedia fetches inbound media from Meta into the object store,
// streaming it (the file is never held in memory). Permanent problems mark
// the file failed; transient ones are returned so the task is retried. One
// Meta refuses because of the account's token waits for a token that works,
// as long as Meta keeps it.
func (s *Service) DownloadMedia(ctx context.Context, id uuid.UUID) error {
	f, err := s.q.GetMediaFile(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && f.Status == "stored") {
		return nil
	}
	if err != nil {
		return err
	}
	if f.MessageID == nil || f.MetaMediaID == nil {
		return s.q.MarkMediaFailed(ctx, db.MarkMediaFailedParams{ID: id, LastError: ptr("no Meta media id")})
	}
	msg, err := s.q.GetMessage(ctx, *f.MessageID)
	if err != nil {
		return err
	}
	sender, err := s.ch.SenderFor(ctx, msg.PhoneNumberID)
	if err != nil {
		return s.q.MarkMediaFailed(ctx, db.MarkMediaFailedParams{ID: id, LastError: ptr(err.Error())})
	}
	age := time.Since(f.CreatedAt)
	if sender.Account.Status == channels.StatusDisconnected && age < mediaLifetime {
		return &ErrRetry{After: 10 * time.Minute, Reason: "the WhatsApp account is disconnected"}
	}
	client := s.ch.Client()
	info, err := client.GetMedia(ctx, *f.MetaMediaID, sender.Token)
	if err != nil {
		var api *whatsapp.APIError
		if errors.As(err, &api) && api.TokenGone() && age < mediaLifetime {
			// The file can be fetched once the account has a working token.
			return &ErrRetry{After: min(max(age, 5*time.Minute), time.Hour), Reason: truncate(api.Error(), 500)}
		}
		if errors.As(err, &api) && api.HTTPStatus < 500 && api.HTTPStatus != 429 {
			return s.q.MarkMediaFailed(ctx, db.MarkMediaFailedParams{ID: id, LastError: ptr(truncate(api.Error(), 500))})
		}
		return err
	}
	declared := f.MimeType
	if declared == "" {
		declared = info.MimeType
	}
	key, err := storage.Key(storage.TenantKey(ctx), "media", storage.ExtFor(declared))
	if err != nil {
		return err
	}
	// The object is uploaded while it downloads. Its content type comes
	// from the declared type and the first 512 bytes, peeked before the
	// upload starts.
	h := sha256.New()
	var n int64
	var tooBig bool
	pr, pw := io.Pipe()
	done := make(chan struct{})
	go func() {
		defer close(done)
		var derr error
		limit := s.inboundMax(ctx)
		n, derr = client.DownloadMedia(ctx, info.URL, sender.Token, io.MultiWriter(pw, h), limit)
		tooBig = derr != nil && n > limit
		_ = pw.CloseWithError(derr)
	}()
	br := bufio.NewReaderSize(pr, 512)
	head, _ := br.Peek(512) // the first bytes (or all of a smaller file)
	perr := s.media.st.Put(ctx, key, br, -1, mediaType(declared, head), storage.PutOptions{})
	_ = pr.CloseWithError(errors.New("upload ended")) // unblocks the download after a failed upload
	<-done
	if perr != nil {
		_ = s.media.st.Delete(context.WithoutCancel(ctx), key)
		if tooBig {
			return s.q.MarkMediaFailed(ctx, db.MarkMediaFailedParams{ID: id, LastError: ptr("file exceeds the size limit")})
		}
		return perr
	}
	// Meta documents sha256 as hex; compare when both sides have one.
	if want := strings.ToLower(f.Sha256); want != "" && len(want) == 64 && want != hex.EncodeToString(h.Sum(nil)) {
		_ = s.media.st.Delete(context.WithoutCancel(ctx), key)
		return s.q.MarkMediaFailed(ctx, db.MarkMediaFailedParams{ID: id, LastError: ptr("checksum mismatch")})
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		kept, err := q.MarkMediaStored(ctx, db.MarkMediaStoredParams{ID: id, StorageKey: &key, SizeBytes: &n, MimeType: declared})
		if err != nil {
			return err
		}
		if kept == 0 {
			// The message was deleted meanwhile: nothing knows this file.
			return deleteFileLater(ctx, tx, key)
		}
		if msg.Source == SourceHistory {
			return nil // imports are not announced message by message
		}
		// Open threads show the file now.
		return announceUpdated(ctx, tx, q, msg, realtime.ChangedMedia)
	})
}

// deleteFileLater deletes a stored file once tx is committed, and as often
// as it takes.
func deleteFileLater(ctx context.Context, tx pgx.Tx, key string) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMediaDelete), map[string]string{"storage_key": key}, 0)
	return err
}

// DeleteMedia deletes a stored file whose message is gone, and its preview.
func (s *Service) DeleteMedia(ctx context.Context, key string) error {
	if err := s.media.Check(ctx, key); err != nil {
		return err
	}
	return storage.DeleteWithPreview(ctx, s.media.st, key)
}

// Outbound media limits (Meta's Cloud API media reference).
var uploadLimits = map[string]int64{
	"image/jpeg": 5 << 20, "image/png": 5 << 20, "image/webp": 500 << 10,
	"video/mp4": 16 << 20, "video/3gpp": 16 << 20,
	"audio/aac": 16 << 20, "audio/amr": 16 << 20, "audio/mpeg": 16 << 20, "audio/mp4": 16 << 20, "audio/ogg": 16 << 20,
	"text/plain": 100 << 20, "application/pdf": 100 << 20,
	"application/msword": 100 << 20, "application/vnd.openxmlformats-officedocument.wordprocessingml.document": 100 << 20,
	"application/vnd.ms-excel": 100 << 20, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": 100 << 20,
	"application/vnd.ms-powerpoint": 100 << 20, "application/vnd.openxmlformats-officedocument.presentationml.presentation": 100 << 20,
}

// MaxUpload is the largest file Meta accepts (documents).
const MaxUpload = 100 << 20

// UploadedMedia is a file stored on Meta, usable in messages for 30 days.
type UploadedMedia struct {
	ID        string
	MimeType  string
	Filename  string
	Size      int64
	ExpiresAt time.Time
}

// Upload sends a file to Meta through the given (or default) number and
// returns its media ID. The type and size are checked against Meta's limits
// before anything is sent. A JPEG or PNG photo WhatsApp would refuse as it
// is (over 5 MB or 4096 px, CMYK, 16-bit, rotated by EXIF) is sent as the
// copy imageprep prepares, as a library file would be; nothing is cropped.
func (s *Service) Upload(ctx context.Context, phoneNumberID *uuid.UUID, filename, mimeType string, size int64, body io.Reader) (UploadedMedia, error) {
	mimeType = strings.ToLower(strings.TrimSpace(strings.SplitN(mimeType, ";", 2)[0]))
	limit, ok := uploadLimits[mimeType]
	if !ok {
		return UploadedMedia{}, apperr.Validation("content_type", "WhatsApp does not accept this file type.")
	}
	photo := mimeType == "image/jpeg" || mimeType == "image/png"
	if photo {
		limit = imageprep.MaxDirectInput
	}
	if size > limit {
		return UploadedMedia{}, apperr.Validation("file", fmt.Sprintf("This file type is limited to %d MB.", limit>>20))
	}
	filename = strings.TrimSpace(filepath.Base(filename))
	if filename == "" || filename == "." || len(filename) > 240 {
		return UploadedMedia{}, apperr.Validation("filename", "A file name is required.")
	}
	pn, err := s.resolveNumber(ctx, phoneNumberID)
	if err != nil {
		return UploadedMedia{}, err
	}
	sender, err := s.ch.SenderFor(ctx, pn.ID)
	if err != nil {
		return UploadedMedia{}, err
	}
	if photo {
		data, err := io.ReadAll(io.LimitReader(body, limit+1))
		if err != nil {
			return UploadedMedia{}, err
		}
		if int64(len(data)) > limit {
			return UploadedMedia{}, apperr.Validation("file", fmt.Sprintf("This file type is limited to %d MB.", limit>>20))
		}
		img, prepared, err := imageprep.ForWhatsApp(ctx, data)
		if e := imageprep.Refusal(err); e != nil {
			return UploadedMedia{}, apperr.Validation("file", e.Msg)
		}
		if err != nil {
			return UploadedMedia{}, err
		}
		if img.MIME == "" { // unreadable: as it is, within WhatsApp's 5 MB
			if len(data) > imageprep.MaxBytes {
				return UploadedMedia{}, apperr.Validation("file", fmt.Sprintf("This file type is limited to %d MB.", imageprep.MaxBytes>>20))
			}
			img.MIME = mimeType
		}
		body, mimeType, limit = bytes.NewReader(img.Data), img.MIME, imageprep.MaxBytes
		if prepared {
			filename = strings.TrimSuffix(filename, filepath.Ext(filename)) + "." + img.Ext
		}
	}
	counted := &countingReader{r: io.LimitReader(body, limit+1)}
	id, err := s.ch.Client().UploadMedia(ctx, sender.PhoneNumber.PhoneNumberID, sender.Token, filename, mimeType, counted)
	if counted.n > limit {
		return UploadedMedia{}, apperr.Validation("file", fmt.Sprintf("This file type is limited to %d MB.", limit>>20))
	}
	if err != nil {
		var api *whatsapp.APIError
		if errors.As(err, &api) {
			return UploadedMedia{}, &apperr.Error{Status: 502, Code: "META_API_ERROR", Message: "Meta rejected the file: " + api.Error(), Cause: api}
		}
		return UploadedMedia{}, apperr.Unavailable("META_UNREACHABLE", "Meta's API could not be reached; try again.")
	}
	return UploadedMedia{ID: id, MimeType: mimeType, Filename: filename, Size: counted.n, ExpiresAt: time.Now().Add(30 * 24 * time.Hour).UTC()}, nil
}

type countingReader struct {
	r io.Reader
	n int64
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += int64(n)
	return n, err
}

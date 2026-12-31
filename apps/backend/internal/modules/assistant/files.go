package assistant

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/imageprep"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Files of the assistant (docs/ASSISTANT.md "Files"): what a member gives it
// to read, and what it prepares (export.go). Both are the member's own. The
// worker reads an upload in extract's child process; a file goes with its
// chat, the object before the row.

// Worker tasks.
const (
	TypeReadFile  = "assistant:read_file"
	TypeFilesTick = "assistant:files_tick"
)

// Kinds and states (assistant_files).
const (
	KindUpload = "upload"
	KindExport = "export"

	FileReading   = "reading"
	FilePreparing = "preparing"
	FileReady     = "ready"
	FileFailed    = "failed"
	FileExpired   = "expired"
)

// Problems of a file beside extract's (extract.Code).
const (
	problemTruncated = "truncated"
	problemNoRows    = "no_rows"
	problemForbidden = "forbidden"
	problemLost      = "lost"
	problemInternal  = "internal"
)

// Limits of files.
const (
	// MaxFileBytes is the largest file a member can give.
	MaxFileBytes = extract.MaxFile
	// MaxFiles is how many files one message carries.
	MaxFiles = 5
	// maxUnsent is how many uploads may wait to be sent.
	maxUnsent = 20
	unsentFor = 24 * time.Hour
	// exportFor is how long a prepared file can be downloaded.
	exportFor = 7 * 24 * time.Hour
	// maxPicture bounds the picture kept of an uploaded one.
	maxPicture = 3 << 20
)

const entityFile = "assistant_file"

// ReadFilePayload is the payload of TypeReadFile.
type ReadFilePayload struct {
	FileID uuid.UUID `json:"file_id"`
}

// FileOptions are what files need.
type FileOptions struct {
	Pool   *pgxpool.Pool
	Stores *storage.Stores
	Plans  func() entitlements.Provider
	Logger *slog.Logger
	Now    func() time.Time
}

// Files keeps the assistant's files, for the API and the worker.
type Files struct {
	o FileOptions
	q *db.Queries
}

// NewFiles returns the files.
func NewFiles(o FileOptions) *Files {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.Now == nil {
		o.Now = time.Now
	}
	return &Files{o: o, q: db.New(o.Pool)}
}

func (f *Files) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	return database.InTx(ctx, f.o.Pool, func(tx pgx.Tx) error { return fn(tx, f.q.WithTx(tx)) })
}

// FileRef is a file as a message shows it.
type FileRef struct {
	ID        uuid.UUID  `json:"id"`
	Kind      string     `json:"kind"`
	Status    string     `json:"status"`
	Problem   string     `json:"problem,omitempty"`
	Name      string     `json:"name"`
	MIME      string     `json:"mime"`
	Size      int64      `json:"size"`
	Rows      *int64     `json:"rows,omitempty"`
	Partial   bool       `json:"partial,omitempty"`
	ExpiresAt *time.Time `json:"expires_at,omitempty"`
}

func refOf(r db.GetAssistantFileRow) FileRef {
	out := FileRef{ID: r.ID, Kind: r.Kind, Status: r.Status, Name: r.Name, MIME: r.MimeType, Size: r.SizeBytes, Rows: r.RowCount, Partial: r.Partial}
	if r.Problem != nil {
		out.Problem = *r.Problem
	}
	if r.Kind == KindExport {
		out.ExpiresAt = r.ExpiresAt
		if r.Status == FileReady && r.ExpiresAt != nil && r.ExpiresAt.Before(time.Now()) {
			out.Status = FileExpired
		}
	}
	return out
}

// ErrFileNotFound is an unknown file (or another member's).
var ErrFileNotFound = apperr.NotFound("File not found")

func fileProblem(code, message string) error {
	e := apperr.Validation("file", message)
	e.Field = "" // it would add a first detail without our code
	e.Details = []apperr.Detail{{Field: "file", Code: code, Message: message}}
	return e
}

var fileExt = map[string]string{extract.PDF: "pdf", extract.DOCX: "docx", extract.XLSX: "xlsx", extract.CSV: "csv", extract.Plain: "txt", extract.Markdown: "md",
	"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}

// cleanName is a file's name without path and control characters.
func cleanName(s string) string {
	s = path.Base(strings.ReplaceAll(strings.TrimSpace(s), "\\", "/"))
	s = strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || r == '"' || r == utf8.RuneError {
			return -1
		}
		return r
	}, s))
	if s == "" || s == "." || s == "/" {
		return "file"
	}
	if r := []rune(s); len(r) > 240 {
		s = string(r[len(r)-240:])
	}
	return s
}

// Upload keeps a file the member gives and starts reading it.
func (f *Files) Upload(ctx context.Context, p *principal.Principal, name string, body io.Reader) (FileRef, error) {
	if err := member(p); err != nil {
		return FileRef{}, err
	}
	name = cleanName(name)
	n, err := f.q.CountUnsentAssistantFiles(ctx, &p.ID)
	if err != nil {
		return FileRef{}, err
	}
	if n >= maxUnsent {
		return FileRef{}, apperr.Conflict("ASSISTANT_TOO_MANY_FILES", "Too many files wait to be sent: send or remove some first")
	}
	tmp, size, err := f.spool(body)
	if err != nil {
		return FileRef{}, err
	}
	defer drop(tmp)
	mime, err := extract.DetectDocument(tmp, size, name)
	if err != nil {
		switch code := extract.Code(err); code {
		case "":
			return FileRef{}, err
		case "password":
			return FileRef{}, fileProblem(code, "The file is protected by a password")
		case "broken":
			return FileRef{}, fileProblem(code, "The file is damaged")
		default:
			return FileRef{}, fileProblem("type", "The assistant reads JPEG, PNG and WebP pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files")
		}
	}
	key, err := storage.Key(storage.TenantKey(ctx), "assistant", fileExt[mime])
	if err != nil {
		return FileRef{}, err
	}
	if _, err := tmp.Seek(0, io.SeekStart); err != nil {
		return FileRef{}, err
	}
	if err := f.o.Stores.Private.Put(ctx, key, tmp, size, mime, storage.PutOptions{}); err != nil {
		return FileRef{}, err
	}
	id, expires := uuid.Must(uuid.NewV7()), f.o.Now().Add(unsentFor)
	var out FileRef
	err = f.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := f.storageRoom(ctx, tx, q, size); err != nil {
			return err
		}
		row, err := q.InsertAssistantFile(ctx, db.InsertAssistantFileParams{ID: id, UserID: &p.ID, Kind: KindUpload, Status: FileReading, Name: name,
			MimeType: mime, SizeBytes: size, StorageKey: &key, ExpiresAt: &expires})
		if err != nil {
			return err
		}
		out = refOf(db.GetAssistantFileRow(row))
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeReadFile), ReadFilePayload{FileID: id}, 0)
		return err
	})
	if err != nil {
		_ = f.o.Stores.Private.Delete(context.WithoutCancel(ctx), key)
	}
	return out, err
}

// storageRoom checks the plan's storage as the media library does.
func (f *Files) storageRoom(ctx context.Context, tx pgx.Tx, q *db.Queries, n int64) error {
	if f.o.Plans == nil {
		return nil
	}
	plan, err := entitlements.For(ctx, f.o.Plans())
	if err != nil || !plan.Limited(entitlements.Storage) {
		return err
	}
	if err := q.LockTenantPlanCounter(ctx, string(entitlements.Storage)); err != nil {
		return err
	}
	used, err := q.StorageBytesUsed(ctx)
	if err != nil {
		return err
	}
	if err := plan.AllowAdd(entitlements.Storage, used, n); err != nil {
		return err
	}
	return notify.PlanLimit(ctx, tx, notify.Usage{Resource: notify.LimitStorage, Used: used + n, Limit: plan.StorageBytes, Period: notify.MonthPeriod(f.o.Now())})
}

// spool copies body to scratch space.
func (f *Files) spool(body io.Reader) (*os.File, int64, error) {
	if err := os.MkdirAll(f.o.Stores.Scratch, 0o700); err != nil {
		return nil, 0, err
	}
	tmp, err := os.CreateTemp(f.o.Stores.Scratch, "assistant-*")
	if err != nil {
		return nil, 0, err
	}
	n, err := io.Copy(tmp, io.LimitReader(body, MaxFileBytes+1))
	switch {
	case err != nil:
	case n > MaxFileBytes:
		err = fileProblem("too_big", fmt.Sprintf("The file is larger than %d MB", MaxFileBytes>>20))
	case n == 0:
		err = fileProblem("empty", "The file is empty")
	}
	if err != nil {
		drop(tmp)
		return nil, 0, err
	}
	return tmp, n, nil
}

func drop(f *os.File) {
	_ = f.Close()
	_ = os.Remove(f.Name())
}

// Get is one of the member's own files.
func (f *Files) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.GetAssistantFileRow, error) {
	if err := member(p); err != nil {
		return db.GetAssistantFileRow{}, err
	}
	r, err := f.q.GetAssistantFile(ctx, db.GetAssistantFileParams{ID: id, UserID: &p.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return r, ErrFileNotFound
	}
	return r, err
}

// Remove takes back an upload that was not sent.
func (f *Files) Remove(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	r, err := f.Get(ctx, p, id)
	if err != nil {
		return err
	}
	if r.Kind != KindUpload || r.ThreadID != nil {
		return ErrFileNotFound
	}
	// The object first: a row without one is found again by the sweep.
	if err := f.deleteObject(ctx, r.StorageKey); err != nil {
		return err
	}
	_, err = f.q.DeleteUnsentAssistantFile(ctx, db.DeleteUnsentAssistantFileParams{ID: id, UserID: &p.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrFileNotFound
	}
	return err
}

// Open checks that the member may download the file now and records the
// download of a prepared one.
func (f *Files) Open(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.GetAssistantFileRow, error) {
	r, err := f.Get(ctx, p, id)
	if err != nil {
		return r, err
	}
	if s := refOf(r).Status; r.StorageKey == nil || s == FilePreparing || s == FileExpired || r.Kind == KindExport && s != FileReady {
		return r, apperr.Conflict("ASSISTANT_FILE_NOT_READY", "The file is not ready, or can no longer be downloaded")
	}
	if err := storage.CheckTenantKey(storage.TenantKey(ctx), *r.StorageKey); err != nil {
		return r, ErrFileNotFound
	}
	if r.Kind != KindExport {
		return r, nil
	}
	if r.Permission == nil || !p.Has(*r.Permission) {
		return r, apperr.Forbidden("FORBIDDEN", "Your role may no longer export this data")
	}
	return r, audit.Record(ctx, f.q, audit.Entry{Action: "assistant.file_download", EntityType: entityFile, EntityID: &r.ID,
		Changes: map[string]any{"name": r.Name, "rows": r.RowCount}})
}

// ── The worker ────────────────────────────────────────────────────────────

// Read reads an upload (task TypeReadFile). What cannot be read ends with a
// code; an error of the store or the process is tried again.
func (f *Files) Read(ctx context.Context, id uuid.UUID) error {
	r, err := f.q.AssistantFileToRead(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // removed, or read already
	}
	if err != nil {
		return err
	}
	if r.StorageKey == nil {
		return f.q.FailAssistantUpload(ctx, db.FailAssistantUploadParams{ID: id, Problem: ptr(problemLost)})
	}
	if err := storage.CheckTenantKey(storage.TenantKey(ctx), *r.StorageKey); err != nil {
		return err
	}
	rc, _, err := f.o.Stores.Private.Get(ctx, *r.StorageKey)
	if errors.Is(err, storage.ErrNotFound) {
		return f.q.FailAssistantUpload(ctx, db.FailAssistantUploadParams{ID: id, Problem: ptr(problemLost)})
	}
	if err != nil {
		return err
	}
	tmp, size, err := f.spool(rc)
	_ = rc.Close()
	if err != nil {
		return err
	}
	defer drop(tmp)
	done := db.FinishReadingAssistantFileParams{ID: id, Status: FileReady, MimeType: r.MimeType, StorageKey: r.StorageKey, SizeBytes: size}
	if extract.IsPicture(r.MimeType) {
		return f.readPicture(ctx, tmp, done)
	}
	d, err := extract.RunDocument(ctx, tmp, r.MimeType)
	switch code := extract.Code(err); {
	case code != "":
		done.Status, done.Problem = FileFailed, &code
	case err != nil:
		return err
	default:
		if done.Content, err = json.Marshal(d); err != nil {
			return err
		}
		if d.Truncated {
			done.Problem = ptr(problemTruncated)
		}
	}
	_, err = f.q.FinishReadingAssistantFile(ctx, done)
	return err
}

// readPicture keeps a picture upright, as large as a model looks at it and
// without what the camera wrote into it (the place, for one).
func (f *Files) readPicture(ctx context.Context, tmp *os.File, done db.FinishReadingAssistantFileParams) error {
	if _, err := tmp.Seek(0, io.SeekStart); err != nil {
		return err
	}
	raw, err := io.ReadAll(tmp)
	if err != nil {
		return err
	}
	pic, err := imageprep.PrepareWith(ctx, raw, imageprep.Options{Edge: ai.ImageEdge, Limit: maxPicture})
	if r := imageprep.Refusal(err); r != nil {
		code := "broken"
		if r.Code == imageprep.TooLarge {
			code = "too_big"
		}
		done.Status, done.Problem = FileFailed, &code
		_, err := f.q.FinishReadingAssistantFile(ctx, done)
		return err
	}
	if err != nil {
		return err
	}
	old := *done.StorageKey
	key, err := storage.Key(storage.TenantKey(ctx), "assistant", pic.Ext)
	if err != nil {
		return err
	}
	if err := f.o.Stores.Private.Put(ctx, key, bytes.NewReader(pic.Data), int64(len(pic.Data)), pic.MIME, storage.PutOptions{}); err != nil {
		return err
	}
	done.StorageKey, done.MimeType, done.SizeBytes = &key, pic.MIME, int64(len(pic.Data))
	n, err := f.q.FinishReadingAssistantFile(ctx, done)
	if err != nil || n == 0 {
		_ = f.o.Stores.Private.Delete(context.WithoutCancel(ctx), key)
		return err
	}
	return f.o.Stores.Private.Delete(ctx, old)
}

func (f *Files) deleteObject(ctx context.Context, key *string) error {
	if key == nil {
		return nil
	}
	if err := storage.CheckTenantKey(storage.TenantKey(ctx), *key); err != nil {
		return err
	}
	return f.o.Stores.Private.Delete(ctx, *key)
}

// Tick removes files whose chat is gone, uploads nobody sent and expired
// downloads, and ends work that was lost with its process.
func (f *Files) Tick(ctx context.Context) error {
	gone, err := f.q.AssistantFilesToDelete(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, g := range gone {
		err := f.deleteObject(ctx, g.StorageKey)
		if err == nil {
			err = f.q.DeleteAssistantFile(ctx, g.ID)
		}
		errs = append(errs, err)
	}
	old, err := f.q.AssistantExportsToExpire(ctx)
	errs = append(errs, err)
	for _, g := range old {
		err := f.deleteObject(ctx, g.StorageKey)
		if err == nil {
			err = f.q.ExpireAssistantExport(ctx, g.ID)
		}
		errs = append(errs, err)
	}
	lost, err := f.q.StaleAssistantFiles(ctx)
	errs = append(errs, err)
	for _, l := range lost {
		if l.Kind == KindExport {
			errs = append(errs, f.finishExport(ctx, db.FinishAssistantExportParams{ID: l.ID, Status: FileFailed, Problem: ptr(problemLost)}))
			continue
		}
		errs = append(errs, f.q.FailAssistantUpload(ctx, db.FailAssistantUploadParams{ID: l.ID, Problem: ptr(problemLost)}))
	}
	return errors.Join(errs...)
}

// sweepSoon removes the files of deleted chats after tx commits.
func sweepSoon(ctx context.Context, tx outbox.DBTX) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeFilesTick), struct{}{}, 0)
	return err
}

// finishExport ends a prepared file and tells the member's open apps, and
// the member themself when they no longer wait in the chat.
func (f *Files) finishExport(ctx context.Context, p db.FinishAssistantExportParams) error {
	return f.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		r, err := q.FinishAssistantExport(ctx, p)
		if errors.Is(err, pgx.ErrNoRows) {
			return errGone
		}
		if err != nil || r.UserID == nil || r.ThreadID == nil {
			return err
		}
		if err := realtime.Publish(ctx, tx, realtime.UserChannel(*r.UserID), realtime.AssistantFileEvent{
			Envelope: realtime.NewEnvelope(realtime.TypeAssistantFile), FileID: p.ID, ThreadID: *r.ThreadID, Status: p.Status}); err != nil {
			return err
		}
		if !r.Notify {
			return nil
		}
		kind := notify.AssistantFileReady
		if p.Status != FileReady {
			kind = notify.AssistantFileFailed
		}
		return notify.Send(ctx, tx, notify.Event{Kind: kind, Users: notify.Users(r.UserID), Link: "/assistant?chat=" + r.ThreadID.String(),
			Key: "assistant_file:" + p.ID.String(), Params: map[string]string{"file": r.Name},
			Data: map[string]string{"file_id": p.ID.String(), "thread_id": r.ThreadID.String()}})
	})
}

// errGone: the file was removed, or ended, meanwhile.
var errGone = errors.New("assistant: the file is gone")

// ── Files of messages ─────────────────────────────────────────────────────

// send gives the member's read files to a chat, in the transaction of the
// message that carries them.
func sendFiles(ctx context.Context, q *db.Queries, user, thread uuid.UUID, ids []uuid.UUID) ([]Part, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := q.ListAssistantFilesOf(ctx, db.ListAssistantFilesOfParams{UserID: &user, Ids: ids})
	if err != nil {
		return nil, err
	}
	var out []Part
	for _, id := range ids {
		i := slices.IndexFunc(rows, func(r db.ListAssistantFilesOfRow) bool { return r.ID == id })
		if i < 0 || rows[i].Kind != KindUpload || rows[i].ThreadID != nil {
			return nil, apperr.Validation("file_ids", "This file is not there any more: add it again")
		}
		if rows[i].Status == FileReading {
			return nil, apperr.Conflict("ASSISTANT_FILE_READING", "A file is still being read: wait a moment")
		}
		ref := refOf(db.GetAssistantFileRow(rows[i]))
		out = append(out, Part{Type: PartFile, ID: id.String(), File: &ref})
	}
	n, err := q.SendAssistantFiles(ctx, db.SendAssistantFilesParams{ThreadID: &thread, UserID: &user, Ids: ids})
	if err == nil && int(n) != len(ids) {
		err = apperr.Conflict("ASSISTANT_FILE_READING", "A file is still being read: wait a moment")
	}
	return out, err
}

// refresh gives the files of messages their present state.
func (f *Files) refresh(ctx context.Context, p *principal.Principal, msgs []*Msg) error {
	var refs []*FileRef
	var ids []uuid.UUID
	for _, m := range msgs {
		for i := range m.Parts {
			ref := m.Parts[i].File
			if v := m.Parts[i].View; v != nil && v.File != nil {
				ref = v.File
			}
			if ref != nil {
				refs, ids = append(refs, ref), append(ids, ref.ID)
			}
		}
	}
	if len(refs) == 0 {
		return nil
	}
	rows, err := f.q.ListAssistantFilesOf(ctx, db.ListAssistantFilesOfParams{UserID: &p.ID, Ids: ids})
	if err != nil {
		return err
	}
	for _, ref := range refs {
		if i := slices.IndexFunc(rows, func(r db.ListAssistantFilesOfRow) bool { return r.ID == ref.ID }); i >= 0 {
			*ref = refOf(db.GetAssistantFileRow(rows[i]))
		} else {
			ref.Status = FileExpired
		}
	}
	return nil
}

func ptr[T any](v T) *T { return &v }

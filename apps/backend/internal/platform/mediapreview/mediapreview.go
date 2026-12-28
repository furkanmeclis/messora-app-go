// Package mediapreview serves the small copy of a stored image
// (imageprep.Preview), making it the first time somebody asks for it.
//
// The copy lives next to the original under a key that follows from the
// original's (storage.PreviewKey), so files stored before previews existed
// get theirs the same way and nothing has to be migrated. An image without
// a useful copy (animated, small already, unreadable) and any other file
// is served as it is.
package mediapreview

import (
	"bytes"
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/furkanmeclis/messora-app-go/internal/platform/imageprep"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

const (
	// makeTimeout bounds waiting for a turn, reading the original, scaling
	// and storing the copy.
	makeTimeout = 30 * time.Second
	// maxKnown is how many files without a preview are remembered.
	maxKnown = 10_000
)

// turn lets one preview at a time read and decode its original, whatever
// asks for how many: opening old conversations never becomes a load spike,
// and half of imageprep's decoding is always left to sending.
var turn = make(chan struct{}, 1)

// Maker serves previews of the images in one store.
type Maker struct {
	st    storage.Store
	log   *slog.Logger
	group singleflight.Group

	mu    sync.Mutex
	plain map[string]struct{} // keys served as they are
}

// New returns a Maker for st.
func New(st storage.Store, log *slog.Logger) *Maker {
	return &Maker{st: st, log: log, plain: map[string]struct{}{}}
}

// Serve answers r with the preview of the image at key, or with the
// original (as o describes it) when there is none. The caller has checked
// the viewer's access. mime is the original's type. A missing original
// returns storage.ErrNotFound before anything is written.
func (m *Maker) Serve(w http.ResponseWriter, r *http.Request, key, mime string, o storage.ServeOptions) error {
	o.CacheControl, o.ETag = storage.CacheImmutable, storage.KeyETag(key, "preview")
	if storage.NotModified(w, r, o) {
		return nil
	}
	if !strings.HasPrefix(mime, "image/") || m.isPlain(key) {
		return storage.Serve(w, r, m.st, key, o)
	}
	po := o
	po.ContentType, po.ContentDisposition = "", "inline" // the stored type: JPEG or PNG
	err := storage.Serve(w, r, m.st, storage.PreviewKey(key), po)
	if !errors.Is(err, storage.ErrNotFound) {
		return err
	}
	res, err := m.make(r.Context(), key)
	switch {
	case err == nil:
		return m.serveMade(w, r, res, po)
	case errors.Is(err, storage.ErrNotFound) || r.Context().Err() != nil:
		return err
	case !errors.Is(err, imageprep.ErrNoPreview):
		// A failure of the moment: show the original and do not let the
		// browser keep it in the preview's place.
		m.log.WarnContext(r.Context(), "image preview not made", "err", err)
		o.CacheControl, o.ETag = storage.CacheNone, ""
	}
	return storage.Serve(w, r, m.st, key, o)
}

// serveMade answers with a preview made just now.
func (m *Maker) serveMade(w http.ResponseWriter, r *http.Request, res imageprep.Result, o storage.ServeOptions) error {
	o.ContentType = res.MIME
	storage.ServeBytes(w, r, res.Data, o)
	return nil
}

// make creates and stores the preview of key. Requests for the same image
// share the work; it goes on when a viewer leaves, so the next one finds
// it done.
func (m *Maker) make(ctx context.Context, key string) (imageprep.Result, error) {
	ch := m.group.DoChan(key, func() (any, error) {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), makeTimeout)
		defer cancel()
		return m.create(ctx, key)
	})
	select {
	case <-ctx.Done():
		return imageprep.Result{}, ctx.Err()
	case r := <-ch:
		if r.Err != nil {
			return imageprep.Result{}, r.Err
		}
		return r.Val.(imageprep.Result), nil
	}
}

func (m *Maker) create(ctx context.Context, key string) (imageprep.Result, error) {
	select {
	case turn <- struct{}{}:
	case <-ctx.Done():
		return imageprep.Result{}, ctx.Err()
	}
	defer func() { <-turn }()
	body, info, err := m.st.Get(ctx, key)
	if err != nil {
		return imageprep.Result{}, err
	}
	defer func() { _ = body.Close() }()
	if info.Size > imageprep.MaxDirectInput {
		m.setPlain(key)
		return imageprep.Result{}, imageprep.ErrNoPreview
	}
	data, err := io.ReadAll(io.LimitReader(body, imageprep.MaxDirectInput+1))
	if err != nil {
		return imageprep.Result{}, err
	}
	if len(data) > imageprep.MaxDirectInput {
		m.setPlain(key)
		return imageprep.Result{}, imageprep.ErrNoPreview
	}
	res, err := imageprep.Preview(ctx, data)
	if err != nil {
		if errors.Is(err, imageprep.ErrNoPreview) {
			m.setPlain(key)
		}
		return res, err
	}
	pk := storage.PreviewKey(key)
	if err := m.st.Put(ctx, pk, bytes.NewReader(res.Data), int64(len(res.Data)), res.MIME, storage.PutOptions{}); err != nil {
		// Shown all the same; the next viewer tries to keep it again.
		m.log.WarnContext(ctx, "image preview not stored", "err", err)
		return res, nil
	}
	// The original may have been deleted meanwhile (DeleteWithPreview
	// removes it first): then the copy must not stay.
	if _, err := m.st.Stat(ctx, key); errors.Is(err, storage.ErrNotFound) {
		if derr := m.st.Delete(ctx, pk); derr != nil {
			m.log.ErrorContext(ctx, "preview of a deleted image not deleted", "key", pk, "err", derr)
		}
		return imageprep.Result{}, storage.ErrNotFound
	}
	return res, nil
}

func (m *Maker) isPlain(key string) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	_, ok := m.plain[key]
	return ok
}

func (m *Maker) setPlain(key string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(m.plain) >= maxKnown {
		clear(m.plain)
	}
	m.plain[key] = struct{}{}
}

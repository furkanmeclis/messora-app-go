package mediapreview

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/png"
	"io"
	"log/slog"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// store wraps the local store: counts reads of originals and can fail or
// delete the original while its preview is stored.
type store struct {
	storage.Store
	reads   atomic.Int64
	getErr  error
	putErr  error
	vanish  string
	lastPut string
}

func (s *store) Get(ctx context.Context, key string) (io.ReadCloser, storage.Info, error) {
	if !strings.Contains(key, "/previews/") {
		s.reads.Add(1)
		if err := s.getErr; err != nil {
			s.getErr = nil
			return nil, storage.Info{}, err
		}
	}
	return s.Store.Get(ctx, key)
}

func (s *store) Put(ctx context.Context, key string, r io.Reader, n int64, ct string, o storage.PutOptions) error {
	if s.putErr != nil {
		return s.putErr
	}
	s.lastPut = key
	if s.vanish != "" {
		if err := storage.DeleteWithPreview(ctx, s.Store, s.vanish); err != nil {
			return err
		}
	}
	return s.Store.Put(ctx, key, r, n, ct, o)
}

func setup(t *testing.T) (*store, *Maker) {
	t.Helper()
	st, err := storage.Open(context.Background(), storage.Options{Driver: storage.DriverLocal, LocalDir: t.TempDir(),
		AppURL: "https://app.messora.test", SigningKey: bytes.Repeat([]byte{42}, 32)})
	if err != nil {
		t.Fatal(err)
	}
	s := &store{Store: st.Private}
	return s, New(s, slog.New(slog.DiscardHandler))
}

func (s *store) add(t *testing.T, data []byte, mime string) string {
	t.Helper()
	key := storage.MustKey("acme", "library", storage.ExtFor(mime))
	if err := s.Store.Put(context.Background(), key, bytes.NewReader(data), int64(len(data)), mime, storage.PutOptions{}); err != nil {
		t.Fatal(err)
	}
	return key
}

func bigPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, 1000, 1000))
	n := uint32(7)
	for i := range img.Pix {
		n = n*1664525 + 1013904223
		img.Pix[i] = uint8(n >> 24)
		if i%4 == 3 {
			img.Pix[i] = 255
		}
	}
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func serve(t *testing.T, m *Maker, key, mime, etag string) *httptest.ResponseRecorder {
	t.Helper()
	r := httptest.NewRequest("GET", "/x", nil)
	if etag != "" {
		r.Header.Set("If-None-Match", etag)
	}
	w := httptest.NewRecorder()
	if err := m.Serve(w, r, key, mime, storage.ServeOptions{ContentType: mime, ContentDisposition: "inline"}); err != nil {
		t.Fatal(err)
	}
	return w
}

func TestServeMakesThePreviewOnce(t *testing.T) {
	s, m := setup(t)
	data := bigPNG(t)
	key := s.add(t, data, "image/png")
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			if w := serve(t, m, key, "image/png", ""); w.Code != 200 || w.Header().Get("Content-Type") != "image/jpeg" || w.Body.Len() >= len(data)/4 {
				t.Errorf("%d %v %d bytes", w.Code, w.Header(), w.Body.Len())
			}
		})
	}
	wg.Wait()
	w := serve(t, New(s, slog.New(slog.DiscardHandler)), key, "image/png", "") // another process finds it
	h := w.Header()
	if n := s.reads.Load(); n != 1 {
		t.Fatalf("the original was read %d times", n)
	}
	if h.Get("Content-Type") != "image/jpeg" || h.Get("Cache-Control") != storage.CacheImmutable || h.Get("ETag") == "" ||
		h.Get("X-Content-Type-Options") != "nosniff" || h.Get("Content-Security-Policy") != "default-src 'none'; sandbox" {
		t.Fatalf("headers: %v", h)
	}
	if w := serve(t, m, key, "image/png", h.Get("ETag")); w.Code != 304 || w.Body.Len() != 0 {
		t.Fatalf("known ETag: %d", w.Code)
	}
	if err := storage.DeleteWithPreview(context.Background(), s, key); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Stat(context.Background(), storage.PreviewKey(key)); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("the preview outlived its image: %v", err)
	}
}

func TestServeFallsBackToTheOriginal(t *testing.T) {
	s, m := setup(t)
	for name, c := range map[string]struct {
		data []byte
		mime string
	}{
		"unreadable image": {[]byte("\xff\xd8\xff fake jpeg"), "image/jpeg"},
		"cut off":          {bigPNG(t)[:5000], "image/png"},
		"a video":          {[]byte("not really a video"), "video/mp4"},
	} {
		key := s.add(t, c.data, c.mime)
		for range 2 {
			w := serve(t, m, key, c.mime, "")
			if w.Code != 200 || !bytes.Equal(w.Body.Bytes(), c.data) || w.Header().Get("Content-Type") != c.mime ||
				w.Header().Get("Cache-Control") != storage.CacheImmutable {
				t.Errorf("%s: %d %v", name, w.Code, w.Header())
			}
		}
	}
	if s.lastPut != "" {
		t.Fatalf("stored %s", s.lastPut)
	}
}

// A failure of the moment shows the original, which the browser must not
// keep in the preview's place.
func TestServeStorageTrouble(t *testing.T) {
	s, m := setup(t)
	data := bigPNG(t)
	key := s.add(t, data, "image/png")
	s.getErr = errors.New("bucket busy")
	w := serve(t, m, key, "image/png", "")
	if w.Code != 200 || w.Body.Len() != len(data) || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("%d %d bytes %v", w.Code, w.Body.Len(), w.Header())
	}
	s.putErr = errors.New("bucket full")
	if w := serve(t, m, key, "image/png", ""); w.Header().Get("Content-Type") != "image/jpeg" {
		t.Fatalf("a preview that could not be kept: %v", w.Header())
	}
	s.putErr = nil
	if w := serve(t, m, key, "image/png", ""); w.Header().Get("Content-Type") != "image/jpeg" {
		t.Fatalf("after the trouble: %v", w.Header())
	}
}

// An image deleted while its preview is made leaves no copy behind.
func TestDeletedMeanwhile(t *testing.T) {
	s, m := setup(t)
	key := s.add(t, bigPNG(t), "image/png")
	s.vanish = key
	err := m.Serve(httptest.NewRecorder(), httptest.NewRequest("GET", "/x", nil), key, "image/png", storage.ServeOptions{})
	if !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("got %v", err)
	}
	if _, err := s.Stat(context.Background(), storage.PreviewKey(key)); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("a copy stayed: %v", err)
	}
}

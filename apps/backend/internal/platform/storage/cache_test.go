package storage

import (
	"context"
	"errors"
	"io"
	"net/http/httptest"
	"testing"
)

func TestPreviewKey(t *testing.T) {
	for key, want := range map[string]string{
		"t/acme/library/2026/12/a.png": "t/acme/previews/library/2026/12/a.png.w640",
		"media/old.jpg":                "t/" + LegacyTenant + "/previews/media/old.jpg.w640",
	} {
		got := PreviewKey(key)
		if got != want || ValidateKey(got) != nil {
			t.Errorf("%s: %s", key, got)
		}
	}
	if err := CheckTenantKey("acme", PreviewKey("t/acme/media/x.jpg")); err != nil {
		t.Error(err)
	}
	if CheckTenantKey("other", PreviewKey("t/acme/media/x.jpg")) == nil {
		t.Error("another tenant's preview passed")
	}
}

// remote is a store without local files; it fails when it is read.
type remote struct{ Store }

func (remote) Get(context.Context, string) (io.ReadCloser, Info, error) {
	return nil, Info{}, errors.New("the bucket was asked")
}

func TestServeNotModified(t *testing.T) {
	st := newTestStores(t, "")
	key := MustKey("acme", "media", "txt")
	put(t, st.Private, key, "hello", "text/plain")
	o := ServeOptions{ETag: KeyETag(key, ""), CacheControl: CacheImmutable}
	if o.ETag == KeyETag(key, "preview") || o.ETag == KeyETag(key+"x", "") {
		t.Fatal("ETags are not distinct")
	}
	for header, want := range map[string]int{"": 200, `"other"`: 200, o.ETag: 304, `"other", W/` + o.ETag: 304, "*": 304} {
		r := httptest.NewRequest("GET", "/x", nil)
		if header != "" {
			r.Header.Set("If-None-Match", header)
		}
		w := httptest.NewRecorder()
		if err := Serve(w, r, st.Private, key, o); err != nil {
			t.Fatal(err)
		}
		if w.Code != want || w.Header().Get("ETag") != o.ETag || w.Header().Get("Cache-Control") != CacheImmutable {
			t.Errorf("%q: %d %v", header, w.Code, w.Header())
		}
		if want == 304 {
			if err := Serve(httptest.NewRecorder(), r, remote{st.Private}, key, o); err != nil {
				t.Errorf("%q: %v", header, err)
			}
		}
	}
	// A range of a cached video.
	r := httptest.NewRequest("GET", "/x", nil)
	r.Header.Set("Range", "bytes=1-2")
	w := httptest.NewRecorder()
	if err := Serve(w, r, st.Private, key, o); err != nil || w.Code != 206 || w.Body.String() != "el" {
		t.Fatalf("range: %d %q %v", w.Code, w.Body, err)
	}
}

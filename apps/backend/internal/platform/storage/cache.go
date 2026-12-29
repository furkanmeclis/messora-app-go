package storage

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"time"
)

// CacheImmutable is the Cache-Control of a private file that never changes
// under its address: only the viewer's own browser keeps it, for a day,
// and does not ask again meanwhile. After that it asks with the file's
// ETag, which checks the viewer's access again. The day is the bound on
// how long a browser may show a file it already loaded to somebody who has
// lost access since (docs/STORAGE.md "Browser caching").
const CacheImmutable = "private, max-age=86400, immutable"

// CacheNone is the Cache-Control of downloads.
const CacheNone = "no-store"

// KeyETag is the ETag of the object at key. An object is never written
// twice, so its key stands for its content; variant tells other forms of
// it apart ("preview"). The key itself is not revealed.
func KeyETag(key, variant string) string {
	h := sha256.Sum256([]byte(variant + "\x00" + key))
	return `"` + hex.EncodeToString(h[:16]) + `"`
}

// NotModified answers r with 304 when it names o.ETag in If-None-Match.
func NotModified(w http.ResponseWriter, r *http.Request, o ServeOptions) bool {
	if o.ETag == "" || !etagListed(r.Header.Get("If-None-Match"), o.ETag) {
		return false
	}
	h := w.Header()
	h.Set("ETag", o.ETag)
	setSafetyHeaders(h, o.CacheControl, o.ContentSecurityPolicy, "private, max-age=300")
	w.WriteHeader(http.StatusNotModified)
	return true
}

func etagListed(list, etag string) bool {
	for v := range strings.SplitSeq(list, ",") {
		if v = strings.TrimSpace(v); v == "*" || strings.TrimPrefix(v, "W/") == etag {
			return true
		}
	}
	return false
}

// ServeBytes answers r with data as Serve does with a stored object.
func ServeBytes(w http.ResponseWriter, r *http.Request, data []byte, o ServeOptions) {
	setObjectHeaders(w.Header(), o, Info{})
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(data))
}

// DeleteWithPreview deletes the object at key, then its preview, in this
// order: whoever makes a preview looks for the original after storing it
// (mediapreview), so no copy outlives a deleted file.
func DeleteWithPreview(ctx context.Context, st Store, key string) error {
	if err := st.Delete(ctx, key); err != nil && !errors.Is(err, ErrNotFound) {
		return err
	}
	if err := st.Delete(ctx, PreviewKey(key)); err != nil && !errors.Is(err, ErrNotFound) {
		return err
	}
	return nil
}

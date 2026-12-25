package site

import (
	"bytes"
	"compress/gzip"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

func TestRobots(t *testing.T) {
	r := parseRobots([]byte("User-agent: Googlebot\nDisallow: /\n\nUser-Agent: *\nDisallow: /sepet # cart\nAllow: /sepet/yardim\nDisallow: /*.php$\nDisallow: /ara?q=\nCrawl-delay: 2\nDisallow:\nSitemap: https://a.example/s.xml\n"), Agent)
	for p, want := range map[string]bool{"/": true, "/sepet": false, "/sepet/1": false, "/sepet/yardim": true, "/x.php": false, "/x.php?a=1": true, "/ara?q=1": false, "/ara": true} {
		u, _ := url.Parse("https://a.example" + p)
		if r.allowed(u) != want {
			t.Errorf("%s: allowed %v", p, !want)
		}
	}
	if r.delay != 2*time.Second || !slices.Equal(r.sitemaps, []string{"https://a.example/s.xml"}) {
		t.Errorf("%+v", r)
	}
	root, _ := url.Parse("https://a.example/x")
	if parseRobots([]byte("User-agent: *\nAllow: /\nUser-agent: messorabot\nDisallow: /"), Agent).allowed(root) {
		t.Error("our own group decides")
	}
	if !parseRobots([]byte("<html>not found</html>"), Agent).allowed(root) {
		t.Error("a page instead of rules allows everything")
	}
}

func gz(s string) []byte {
	var b bytes.Buffer
	w := gzip.NewWriter(&b)
	_, _ = w.Write([]byte(s))
	_ = w.Close()
	return b.Bytes()
}

func serve(t *testing.T, pages map[string]string) (*Reader, *url.URL) {
	t.Helper()
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.UserAgent() != UserAgent {
			t.Errorf("user agent %q", r.UserAgent())
		}
		b, ok := pages[r.URL.RequestURI()]
		switch {
		case !ok:
			w.WriteHeader(http.StatusNotFound)
		case strings.HasPrefix(b, "->"):
			http.Redirect(w, r, b[2:], http.StatusFound)
		case strings.HasPrefix(b, "!"):
			w.WriteHeader(http.StatusInternalServerError)
		case strings.HasPrefix(b, "gz:"):
			_, _ = w.Write(gz(strings.ReplaceAll(b[3:], "HOST", srv.URL)))
		default:
			if strings.HasPrefix(b, "%PDF") {
				w.Header().Set("Content-Type", "application/pdf")
			}
			if strings.HasPrefix(b, "<") && !strings.Contains(r.URL.Path, ".xml") {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
			}
			_, _ = fmt.Fprint(w, strings.ReplaceAll(b, "HOST", srv.URL))
		}
	}))
	t.Cleanup(srv.Close)
	r := NewWith(safehttp.Options{AllowPrivate: true, AllowHTTP: true})
	r.Pause = time.Millisecond
	u, _ := url.Parse(srv.URL + "/")
	return r, u
}

func paths(l Listing) string {
	var out []string
	for _, p := range l.Pages {
		u, _ := url.Parse(p)
		out = append(out, u.RequestURI())
	}
	return strings.Join(out, " ")
}

func TestListsBySitemap(t *testing.T) {
	r, u := serve(t, map[string]string{
		"/":           "<html><title>Lodos</title><p>Hoş geldiniz</p><a href=/link>x</a></html>",
		"/robots.txt": "User-agent: *\nDisallow: /gizli\nSitemap: HOST/index.xml",
		"/index.xml": `<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>HOST/a.xml.gz</loc></sitemap>
			<sitemap><loc>HOST/yok.xml</loc></sitemap><sitemap><loc>HOST/index.xml</loc></sitemap><sitemap><loc>https://baska.example/s.xml</loc></sitemap></sitemapindex>`,
		"/a.xml.gz": `gz:<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc> HOST/kargo </loc><image:image><image:loc>HOST/resim</image:loc></image:image></url>
			<url><loc>HOST/</loc></url><url><loc>HOST/gizli/1</loc></url><url><loc>HOST/kargo#a</loc></url><url><loc>HOST/katalog.pdf</loc></url>
			<url><loc>https://baska.example/x</loc></url><url><loc>HOST/iade</loc></url><url><loc>HOST/kargo/yurt-disi</loc></url></urlset>`,
	})
	l, err := r.List(context.Background(), u, true, 3)
	if err != nil {
		t.Fatal(err)
	}
	if paths(l) != "/ /kargo /iade" || l.Total != 4 || l.FoundBy != BySitemap || l.First.Title != "Lodos" {
		t.Errorf("%s %+v", paths(l), l)
	}
}

func TestListsBelowTheAddress(t *testing.T) {
	r, u := serve(t, map[string]string{
		"/kargo":       "<p>Kargo</p>",
		"/sitemap.xml": "<urlset><url><loc>HOST/kargo/a</loc></url><url><loc>HOST/kargolar</loc></url><url><loc>HOST/iade</loc></url>",
	})
	u.Path = "/kargo"
	l, err := r.List(context.Background(), u, true, 10)
	if err != nil || paths(l) != "/kargo /kargo/a" {
		t.Errorf("%s %v", paths(l), err)
	}
	if l, err = r.List(context.Background(), u, false, 10); err != nil || paths(l) != "/kargo" || l.FoundBy != ByAddress {
		t.Errorf("one page: %s %v", paths(l), err)
	}
}

func TestListsByLinks(t *testing.T) {
	r, u := serve(t, map[string]string{"/": `<nav><a href="/iade">İade</a><a href="/logo.png">x</a><a href="https://baska.example/">y</a></nav><div id=app></div>`})
	l, err := r.List(context.Background(), u, true, 10)
	if err != nil || paths(l) != "/ /iade" || l.FoundBy != ByLinks {
		t.Errorf("%s %+v %v", paths(l), l, err)
	}
}

func TestProblems(t *testing.T) {
	r, u := serve(t, map[string]string{"/robots.txt": "User-agent: *\nDisallow: /gizli", "/500": "!", "/dosya": "%PDF-1.7", "/bos": "<html></html>",
		"/yonlen": "->/gizli", "/gizli": "<p>x</p>", "/dev": "<p>" + strings.Repeat("a", maxPage)})
	for p, want := range map[string]error{"/yok": NotFound, "/500": ServerError, "/dosya": NotHTML, "/bos": Empty, "/gizli": Robots, "/yonlen": Robots, "/dev": TooLarge} {
		at := *u
		at.Path = p
		if _, err := r.List(context.Background(), &at, false, 1); !errors.Is(err, want) {
			t.Errorf("%s: %v, want %v", p, err, want)
		}
	}
	down, d := serve(t, map[string]string{"/robots.txt": "!", "/": "<p>x</p>"})
	if _, err := down.List(context.Background(), d, true, 1); !errors.Is(err, ServerError) {
		t.Errorf("robots.txt out of order: %v", err)
	}
	if _, err := r.List(context.Background(), &url.URL{Scheme: "http", Host: "127.0.0.1:1", Path: "/"}, false, 1); !errors.Is(err, Unreachable) {
		t.Errorf("closed port: %v", err)
	}
}

// The production reader takes typed addresses and refuses private ones, also
// behind a redirect.
func TestParse(t *testing.T) {
	r := New()
	for in, want := range map[string]string{"lodosev.example": "https://lodosev.example/", " http://Lodosev.example/a#b ": "https://lodosev.example/a"} {
		if u, err := r.Parse(in); err != nil || u.String() != want {
			t.Errorf("%q: %v %v", in, u, err)
		}
	}
	for _, in := range []string{"", "localhost", "https://localhost/", "https://127.0.0.1/", "http://10.0.0.8/", "https://169.254.169.254/latest", "https://2130706433/",
		"ftp://a.example/", "https://a.example:8080/", "https://u:p@a.example/", "javascript:alert(1)", "https://[::1]/"} {
		if u, err := r.Parse(in); err == nil {
			t.Errorf("%q accepted as %s", in, u)
		}
	}
	srv := httptest.NewServer(http.NotFoundHandler())
	defer srv.Close()
	u, _ := url.Parse(strings.Replace(srv.URL, "http://", "https://", 1))
	if _, err := r.List(context.Background(), u, false, 1); !errors.Is(err, Blocked) {
		t.Errorf("a private address: %v", err)
	}
}

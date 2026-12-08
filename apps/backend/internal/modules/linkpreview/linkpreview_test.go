package linkpreview

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
)

func TestFirst(t *testing.T) {
	for text, want := range map[string]string{
		"":                                           "",
		"no link here":                               "",
		"see https://example.com/a.":                 "https://example.com/a",
		"(https://example.com/a?b=c) x":              "https://example.com/a?b=c",
		"https://a.example https://b.example":        "https://a.example",
		"http://example.com:80/":                     "http://example.com:80/",
		"https://example.com:8443/x":                 "",
		"https://user:pw@example.com/":               "",
		"https://example.com/?token=abc":             "",
		"https://example.com/?a=1&Access_Token=abc":  "",
		"https://example.com/?a=1;sig=abc":           "",
		"https://example.com/?X%2DAmz%2DSignature=a": "",
		"https://b.s3.example.com/x.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=ff": "",
		"https://storage.example.com/x?X-Goog-Signature=ff":                                  "",
		"https://example.com/" + strings.Repeat("a", maxURL):                                 "",
		// The first link decides, as on WhatsApp.
		"https://example.com/?token=a https://example.org": "",
	} {
		got, ok := First(text)
		if got != want || ok != (want != "") {
			t.Errorf("First(%q) = %q, %v; want %q", text, got, ok, want)
		}
	}
}

func TestHashIgnoresFragment(t *testing.T) {
	if Hash("https://example.com/a#x") != Hash("https://example.com/a") || Hash("https://example.com/a") == Hash("https://example.com/b") {
		t.Fatal("the page decides")
	}
	if len(Hash("https://example.com")) != 64 {
		t.Fatal("hex SHA-256")
	}
}

func TestParsePage(t *testing.T) {
	base, _ := url.Parse("https://example.com/shop/item")
	p := parsePage([]byte(`<!doctype html><html><head><title>Plain &amp; simple</title>
		<meta name="description" content="plain description">
		<meta property="og:title" content="  Kış&#10;İndirimi &#x202E;evil ">
		<meta property="og:description" content="`+strings.Repeat("ş", 500)+`">
		<meta property="og:site_name" content="Örnek">
		<meta property="og:image" content="/i/a.png">
		<script>var x = "<meta property='og:title' content='no'>"</script></head>
		<body><meta property="og:image:secure_url" content="https://evil.example/x.png"></body></html>`), "text/html; charset=utf-8", base)
	if p.title != "Kış İndirimi evil" || p.site != "Örnek" || p.image != "https://example.com/i/a.png" {
		t.Fatalf("%+v", p)
	}
	if n := len([]rune(p.description)); n != maxDescription {
		t.Fatalf("description of %d runes", n)
	}
	p = parsePage([]byte("<title>\xddndirim &amp; kargo</title><meta name=description content=x>"), "text/html; charset=windows-1254", base)
	if p.title != "İndirim & kargo" || p.description != "x" || p.image != "" {
		t.Fatalf("%+v", p)
	}
	if p = parsePage([]byte(`<meta property="og:image" content="javascript:alert(1)"><meta name="twitter:image" content="file:///etc/passwd">`), "text/html", base); p.image != "" {
		t.Fatalf("image %q", p.image)
	}
}

func pngOf(t *testing.T, w, h int) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, image.NewGray(image.Rect(0, 0, w, h))); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestFetch(t *testing.T) {
	mux := http.NewServeMux()
	srv := httptest.NewServer(mux)
	defer srv.Close()
	body := func(path, ctype, s string) {
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Cookie") != "" || r.Header.Get("Authorization") != "" || r.Header.Get("Referer") != "" {
				t.Errorf("headers %v", r.Header)
			}
			w.Header().Set("Set-Cookie", "a=b")
			w.Header().Set("Content-Type", ctype)
			_, _ = w.Write([]byte(s))
		})
	}
	body("/page", "text/html", `<meta property="og:title" content="T"><meta property="og:image" content="big.png">`)
	body("/big.png", "image/png", string(pngOf(t, 1600, 800)))
	body("/icon", "text/html", `<title>T</title><meta property="og:image" content="icon.png">`)
	body("/icon.png", "image/png", string(pngOf(t, 16, 16)))
	body("/fake", "text/html", `<title>T</title><meta property="og:image" content="page">`)
	body("/untitled", "text/html", `<p>no</p>`)
	body("/json", "application/json", `{"title":"<title>T</title>"}`)
	body("/long", "text/html", `<title>T</title>`+strings.Repeat("<p>x</p>", maxPageBytes/4))
	mux.HandleFunc("/moved", func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, "/page", http.StatusFound) })
	mux.HandleFunc("/loop", func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, "/loop", http.StatusFound) })
	mux.HandleFunc("/gone", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte("<title>404</title>"))
	})

	f := New(Options{AllowPrivate: true})
	for _, path := range []string{"/page", "/moved"} {
		p, err := f.Fetch(context.Background(), srv.URL+path)
		if err != nil || p.Title != "T" || p.ImageWidth != 800 || p.ImageHeight != 400 {
			t.Fatalf("%s: %+v %v", path, p, err)
		}
		if _, format, err := image.DecodeConfig(bytes.NewReader(p.Image)); err != nil || format != "jpeg" {
			t.Fatalf("%s: stored as %s, %v", path, format, err)
		}
	}
	for _, path := range []string{"/icon", "/fake", "/long"} {
		if p, err := f.Fetch(context.Background(), srv.URL+path); err != nil || p.Title != "T" || p.Image != nil {
			t.Fatalf("%s: %+v %v", path, p, err)
		}
	}
	for _, path := range []string{"/untitled", "/json", "/loop", "/gone", "/missing"} {
		if _, err := f.Fetch(context.Background(), srv.URL+path); !errors.Is(err, ErrNone) {
			t.Fatalf("%s: %v", path, err)
		}
	}
}

func TestThumbnailRefusesHugePictures(t *testing.T) {
	if _, _, _, err := thumbnail(pngOf(t, 5000, 4000)); !errors.Is(err, ErrNone) {
		t.Fatalf("20 megapixels: %v", err)
	}
}

type privateDNS struct{ asked atomic.Int32 }

func (d *privateDNS) LookupNetIP(context.Context, string, string) ([]netip.Addr, error) {
	d.asked.Add(1)
	return []netip.Addr{netip.MustParseAddr("169.254.169.254")}, nil
}

// The production client never opens a connection to the server's own
// network, whatever form the address takes.
func TestFetchRefusesPrivateAddresses(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte("<title>secret</title>"))
	}))
	defer srv.Close()
	dns := &privateDNS{}
	f := New(Options{Resolver: dns})
	for _, u := range []string{srv.URL, "http://127.0.0.1/", "http://[::1]/", "http://10.0.0.1/", "http://169.254.169.254/latest/meta-data/",
		"http://[::ffff:169.254.169.254]/", "http://2130706433/", "http://0x7f.1/", "http://localhost/", "http://metadata.example/",
		"http://100.64.0.1/", "file:///etc/passwd", "gopher://example.com/"} {
		if _, err := f.Fetch(context.Background(), u); !errors.Is(err, ErrNone) {
			t.Errorf("%s was fetched: %v", u, err)
		}
	}
	if hits.Load() != 0 {
		t.Fatal("the local server was reached")
	}
	if dns.asked.Load() != 1 {
		t.Fatalf("only the name is resolved: %d lookups", dns.asked.Load())
	}
}

// A page must not send us on to an address we would not have opened.
func TestRedirectHopsAreChecked(t *testing.T) {
	for _, to := range []string{"https://b.example/x?X-Amz-Signature=ff", "https://b.example:8080/", "https://u:p@b.example/"} {
		u, err := url.Parse(to)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := New(Options{}).pages.CheckURL(u.String()); err == nil {
			t.Errorf("%s is followed", to)
		}
	}
}

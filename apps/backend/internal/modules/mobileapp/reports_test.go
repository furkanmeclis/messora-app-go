package mobileapp

import (
	"context"
	"strings"
	"testing"
	"time"
)

func validReport() Report {
	return Report{Platform: "ios", AppVersion: "1.0.1", BuildNumber: "45", Kind: KindJSError, Name: "TypeError",
		Message: "boom", Stack: hermesStack, InstallID: "0123456789abcdef0123", OccurredAt: time.Now()}
}

func TestCleanScrubsPersonalData(t *testing.T) {
	now := time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)
	r := validReport()
	r.Message = "Could not send to +90 532 123 45 67 for ayse@example.com with token=abcdefgh12345"
	r.Stack = "Error: ayse@example.com\n    at f (address at main.jsbundle:1:10)"
	r.Screen = "/conversations/0192f1a2-7b3c-7d4e-8f50-123456789abc/messages?draft=hello"
	r.Breadcrumbs = []string{"/inbox", "/contacts/905321234567", "/mail/ayse@example.com"}
	r.Locale = "tr-TR"
	r.DeviceModel = "iPhone16,2"
	c, ok := clean(r, now)
	if !ok {
		t.Fatal("refused a valid report")
	}
	for _, s := range append([]string{c.Message, c.Stack, c.Screen}, c.Breadcrumbs...) {
		if strings.Contains(s, "532") || strings.Contains(s, "ayse@") || strings.Contains(s, "abcdefgh12345") || strings.Contains(s, "hello") {
			t.Errorf("personal data kept: %q", s)
		}
	}
	if c.Screen != "/conversations/:id/messages" {
		t.Errorf("screen = %q", c.Screen)
	}
	if c.Breadcrumbs[1] != "/contacts/:id" {
		t.Errorf("breadcrumbs = %v", c.Breadcrumbs)
	}
	if c.Locale != "tr-TR" || c.DeviceModel != "iPhone16,2" {
		t.Errorf("locale %q model %q", c.Locale, c.DeviceModel)
	}
}

func TestCleanRefusesAndBounds(t *testing.T) {
	now := time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)
	for name, mut := range map[string]func(*Report){
		"platform": func(r *Report) { r.Platform = "windows" },
		"kind":     func(r *Report) { r.Kind = "oops" },
		"version":  func(r *Report) { r.AppVersion = "" },
		"install":  func(r *Report) { r.InstallID = "short" },
	} {
		r := validReport()
		mut(&r)
		if _, ok := clean(r, now); ok {
			t.Errorf("%s: accepted", name)
		}
	}
	r := validReport()
	r.Name = ""
	r.Message = strings.Repeat("ab ", 2000)
	r.Breadcrumbs = make([]string, 50)
	for i := range r.Breadcrumbs {
		r.Breadcrumbs[i] = "/screen"
	}
	r.Breadcrumbs[49] = "/last"
	r.OccurredAt = now.Add(time.Hour)
	c, ok := clean(r, now)
	if !ok || c.Name != "Error" || len(c.Message) != maxMessage || len(c.Breadcrumbs) != MaxBreadcrumbs ||
		c.Breadcrumbs[MaxBreadcrumbs-1] != "/last" || !c.OccurredAt.Equal(now) {
		t.Errorf("bounds: ok=%v name=%q msg=%d crumbs=%d last=%q at=%v", ok, c.Name, len(c.Message), len(c.Breadcrumbs),
			c.Breadcrumbs[len(c.Breadcrumbs)-1], c.OccurredAt)
	}
	r.OccurredAt = now.Add(-365 * 24 * time.Hour)
	if c, _ := clean(r, now); !c.OccurredAt.Equal(now.Add(-maxReportAge)) {
		t.Errorf("old report at %v", c.OccurredAt)
	}
}

func TestIngestDropsInvalidAndCapsBatch(t *testing.T) {
	s := New(nil, Options{})
	s.queue = make(chan []Report, 1)
	s.once.Do(func() {}) // no writer: the test reads the queue
	in := []Report{validReport(), {Platform: "ios"}}
	for range 30 {
		in = append(in, validReport())
	}
	if n := s.Ingest(context.Background(), in); n != MaxBatch-1 {
		t.Fatalf("accepted %d", n)
	}
	if got := len(<-s.queue); got != MaxBatch-1 {
		t.Fatalf("queued %d", got)
	}
	// A full queue drops the batch rather than block the request.
	s.queue <- nil
	if n := s.Ingest(context.Background(), []Report{validReport()}); n != 0 {
		t.Fatalf("accepted %d with a full queue", n)
	}
}

func TestInstallHash(t *testing.T) {
	a, b := installHash("0123456789abcdef0123"), installHash("0123456789abcdef0124")
	if a == b || len(a) != 32 || strings.Contains(a, "0123456789abcdef") {
		t.Errorf("hash %s %s", a, b)
	}
}

func TestPreview(t *testing.T) {
	if got := preview("  hello\n\n world  "); got != "hello world" {
		t.Errorf("preview = %q", got)
	}
	long := strings.Repeat("ş", 200)
	got := preview(long)
	if n := len([]rune(got)); n != PreviewRunes || !strings.HasSuffix(got, "…") {
		t.Errorf("long preview has %d runes: %q", n, got)
	}
}

func TestMapCacheEvicts(t *testing.T) {
	c := newMapCache(100)
	small := func(n int) *SourceMap { return &SourceMap{mappings: strings.Repeat("A", n)} }
	c.put("a", small(40))
	c.put("b", small(40))
	if c.get("a") == nil { // a is now the most recent
		t.Fatal("a missing")
	}
	c.put("c", small(40)) // evicts b
	if c.get("b") != nil || c.get("a") == nil || c.get("c") == nil {
		t.Error("wrong eviction")
	}
	c.put("huge", small(1000))
	if c.get("huge") != nil {
		t.Error("cached a map over the budget")
	}
	now := time.Now()
	c.miss("k", now)
	if !c.missed("k", now) || c.missed("k", now.Add(missTTL+time.Second)) {
		t.Error("miss cache")
	}
}

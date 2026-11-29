package errtrack

import (
	"strings"
	"testing"
)

func TestScrub(t *testing.T) {
	in := `login failed for ayse.yilmaz@example.com: password=hunter2 {"api_key":"msk_live_3f9a8b7c6d5e4f3a"} ` + // gitleaks:allow (test fixture)
		`Authorization: Bearer mss_0123456789abcdef0123 token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N ` + // gitleaks:allow (test fixture)
		`GET https://user:pa55@crm.example.com/hook?secret=abc&x=1 from 203.0.113.7 phone +90 532 123 45 67 wa 905321234567 ` +
		`hash 3f9a1c2b7d4e5f60a1b2c3d4e5f60718293a4b5c id 0193a5a0-0000-7000-8000-000000000001`
	out := Scrub(in)
	for _, secret := range []string{"ayse.yilmaz", "hunter2", "msk_live_3f9a", "mss_0123", "eyJhbGci", "pa55", "secret=abc",
		"203.0.113.7", "532 123", "905321234567", "3f9a1c2b7d4e5f60a1b2"} {
		if strings.Contains(out, secret) {
			t.Errorf("kept %q: %s", secret, out)
		}
	}
	// Identifiers stay readable.
	if !strings.Contains(out, "0193a5a0-0000-7000-8000-000000000001") || !strings.Contains(out, "crm.example.com/hook") {
		t.Fatalf("over-scrubbed: %s", out)
	}
}

func TestFingerprintGroups(t *testing.T) {
	goStack := func(line string) string {
		return "goroutine 7 [running]:\nruntime/debug.Stack()\n\t/usr/local/go/src/runtime/debug/stack.go:26 +0x5e\n" +
			"github.com/furkanmeclis/messora-app-go/internal/platform/httpx.report(0xc000)\n\t/src/x.go:1\n" +
			"github.com/furkanmeclis/messora-app-go/internal/modules/contacts.(*Service).Get(0xc000123400, {0x1})\n\t/src/contacts.go:" + line + " +0x1a4\n"
	}
	a := Fingerprint("server", "error", "load contact 0193a5a0-0000-7000-8000-000000000001: no rows", goStack("120"))
	b := Fingerprint("server", "error", "load contact 0193a5a0-0000-7000-8000-000000000002: no rows", goStack("121"))
	if a != b || len(a) != 32 {
		t.Fatalf("same error, other id and line: %s %s", a, b)
	}
	if c := Fingerprint("server", "error", "load contact x: timeout", goStack("120")); c == a {
		t.Fatal("another message groups together")
	}
	if d := Fingerprint("worker", "error", "load contact 0193a5a0-0000-7000-8000-000000000001: no rows", goStack("120")); d == a {
		t.Fatal("another source groups together")
	}
	js1 := "TypeError: x\n    at Inbox (https://app.example.com/_next/static/chunks/inbox-3f9a1c2b7d4e5f60.js:1:200)"
	js2 := "TypeError: x\n    at Inbox (https://app.example.com/_next/static/chunks/inbox-9b8a7c6d5e4f3021.js:1:204)"
	if Fingerprint("web", "unhandled", "TypeError: x", js1) != Fingerprint("web", "unhandled", "TypeError: x", js2) {
		t.Fatal("a new build of the same code splits the group")
	}
	if f := frames(goStack("1"), 5); len(f) != 1 || !strings.HasSuffix(f[0], "contacts.(*Service).Get") {
		t.Fatalf("frames: %v", f)
	}
}

func TestClip(t *testing.T) {
	if s := clip("ğğğ", 3); s != "ğ" {
		t.Fatalf("clip %q", s)
	}
}

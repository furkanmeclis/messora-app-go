// Package errtrack is Messora's own error tracking (Phase 18 P12, no
// third-party service): Go panics and 500 answers of the API, panics of
// background tasks and the panel's unhandled browser errors are grouped by
// fingerprint into error_events, with counts, first and last seen and the
// latest sample. Messages and stacks are scrubbed of secrets and personal
// data before they are stored; a new (or reopened) group can alert.
package errtrack

import (
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"strings"
)

type rule struct {
	re   *regexp.Regexp
	repl string
}

// scrubRules run in order: credentials first (so a token next to
// "password=" goes as a whole), then personal data, then long opaque
// strings.
var scrubRules = []rule{
	{regexp.MustCompile(`(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{6,}`), "$1 [redacted]"},
	{regexp.MustCompile(`(?i)("?(?:authorization|cookie|set-cookie|password|passwd|pwd|secret|token|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|x-messora-bff)"?\s*[:=]\s*"?)[^\s"',;&}]+`), "$1[redacted]"},
	{regexp.MustCompile(`\bey[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}`), "[jwt]"},
	{regexp.MustCompile(`\bms[a-z]_(?:live_)?[A-Za-z0-9_-]{8,}`), "[token]"},
	{regexp.MustCompile(`\b(?:sk|pk|rk|whsec|xox[abp])[-_][A-Za-z0-9_-]{12,}`), "[token]"},
	{regexp.MustCompile(`(https?://[^\s?#"']+)\?[^\s"'#]*`), "$1?[query]"},
	{regexp.MustCompile(`(https?://)[^\s/@"']+:[^\s/@"']+@`), "$1[credentials]@"},
	{regexp.MustCompile(`(?i)[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}`), "[email]"},
	{regexp.MustCompile(`\+\d[\d ]{8,16}\d`), "[phone]"},
	{regexp.MustCompile(`(^|[^\w-])\d{10,15}\b`), "${1}[number]"},
	{regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}\b`), "[ip]"},
	{regexp.MustCompile(`\b[0-9a-fA-F]{32,}\b`), "[hex]"},
	{regexp.MustCompile(`\b[A-Za-z0-9+/_-]{40,}={0,2}`), "[secret]"},
}

// Scrub removes secrets and personal data from s.
func Scrub(s string) string {
	for _, r := range scrubRules {
		s = r.re.ReplaceAllString(s, r.repl)
	}
	return s
}

var (
	reUUID   = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`)
	reHexPtr = regexp.MustCompile(`\b0x[0-9a-fA-F]+\b`)
	reNumber = regexp.MustCompile(`\d+`)
	reQuoted = regexp.MustCompile(`"[^"]{0,200}"|'[^']{0,200}'`)
	reChunk  = regexp.MustCompile(`[.-][0-9a-f]{8,}(\.js)`)
	reJSLoc  = regexp.MustCompile(`:\d+(:\d+)?\)?$`)
)

// normalize makes messages that differ only by identifiers, numbers or
// quoted values the same.
func normalize(msg string) string {
	msg = reUUID.ReplaceAllString(msg, "<id>")
	msg = reHexPtr.ReplaceAllString(msg, "<ptr>")
	msg = reQuoted.ReplaceAllString(msg, "<str>")
	msg = reNumber.ReplaceAllString(msg, "<n>")
	return strings.TrimSpace(msg)
}

// frames returns the top application frames of a Go or JavaScript stack,
// without line numbers, addresses or build hashes (stable across
// releases).
func frames(stack string, n int) []string {
	var out []string
	for _, line := range strings.Split(stack, "\n") {
		l := strings.TrimSpace(line)
		switch {
		case l == "", strings.HasPrefix(l, "goroutine "), strings.HasPrefix(line, "\t"):
			continue // Go: header and file:line lines
		case strings.HasPrefix(l, "at "): // JavaScript (V8)
			l = strings.TrimPrefix(l, "at ")
		case strings.Contains(l, "@"): // JavaScript (Firefox, Safari): fn@url:line:col
		case strings.Contains(l, "("): // Go: pkg.Func(args)
			if i := strings.LastIndex(l, "("); i > 0 {
				l = l[:i]
			}
		default:
			continue
		}
		if skipFrame(l) {
			continue
		}
		l = reJSLoc.ReplaceAllString(l, "")
		l = reChunk.ReplaceAllString(l, "$1")
		l = reQuoted.ReplaceAllString(l, "")
		out = append(out, l)
		if len(out) == n {
			break
		}
	}
	return out
}

// skipFrame drops the reporting machinery and the runtime.
func skipFrame(f string) bool {
	for _, p := range []string{"runtime/debug.", "runtime.", "panic", "internal/platform/httpx.", "internal/modules/errtrack.",
		"net/http.", "github.com/go-chi/", "github.com/hibiken/asynq."} {
		if strings.HasPrefix(f, p) || strings.Contains(f, "/"+p) || strings.Contains(f, p) && strings.HasPrefix(p, "internal/") {
			return true
		}
	}
	return false
}

// Fingerprint groups errors: the same source and kind, the same message up
// to identifiers and numbers, and the same top frames.
func Fingerprint(source, kind, message, stack string) string {
	h := sha256.New()
	h.Write([]byte(source + "\x00" + kind + "\x00" + normalize(message) + "\x00"))
	for _, f := range frames(stack, 5) {
		h.Write([]byte(f + "\x00"))
	}
	return hex.EncodeToString(h.Sum(nil)[:16])
}

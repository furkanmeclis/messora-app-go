package mobileapp

import (
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"strconv"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/modules/errtrack"
)

// Frame is one line of a JavaScript stack.
type Frame struct {
	Function string
	File     string
	Line     int // one-based, as stacks print it
	Column   int // as printed (Hermes: the bytecode offset)
	// Source is set when a source map placed the frame (a path inside the
	// app's sources or node_modules, one-based line).
	Source       string
	SourceLine   int
	SourceColumn int
}

var (
	// Hermes and V8: "at fn (address at index.android.bundle:1:1234)",
	// "at fn (file:1:2)", "at file:1:2".
	reAtFrame = regexp.MustCompile(`^\s*at\s+(?:(.*?)\s+\()?(?:address at\s+)?([^()\s][^()]*?):(\d+):(\d+)\)?\s*$`)
	// JavaScriptCore and Firefox: "fn@file:1:2".
	reAtSign = regexp.MustCompile(`^\s*([^@\s]*)@(.+?):(\d+):(\d+)\s*$`)
)

// parseFrame reads one stack line; ok is false for anything else (the
// message line, "at native", "[native code]").
func parseFrame(line string) (Frame, bool) {
	if m := reAtFrame.FindStringSubmatch(line); m != nil {
		l, _ := strconv.Atoi(m[3])
		c, _ := strconv.Atoi(m[4])
		return Frame{Function: m[1], File: m[2], Line: l, Column: c}, true
	}
	if m := reAtSign.FindStringSubmatch(line); m != nil {
		l, _ := strconv.Atoi(m[3])
		c, _ := strconv.Atoi(m[4])
		return Frame{Function: m[1], File: m[2], Line: l, Column: c}, true
	}
	return Frame{}, false
}

// cleanSource shortens a build machine's absolute path to the part that
// names the file: from node_modules/, else below apps/mobile/, else the
// last three segments.
func cleanSource(s string) string {
	s = strings.ReplaceAll(s, `\`, "/")
	if i := strings.LastIndex(s, "/node_modules/"); i >= 0 {
		return s[i+1:]
	}
	if i := strings.Index(s, "/apps/mobile/"); i >= 0 {
		return s[i+len("/apps/mobile/"):]
	}
	if strings.HasPrefix(s, "/") {
		parts := strings.Split(strings.Trim(s, "/"), "/")
		if len(parts) > 3 {
			parts = parts[len(parts)-3:]
		}
		return strings.Join(parts, "/")
	}
	return s
}

// Symbolicate rewrites the frames of a JavaScript stack through m; lines
// that are not frames stay as they are. ok reports whether any frame was
// placed.
func Symbolicate(stack string, m *SourceMap) (string, bool, error) {
	lines := strings.Split(stack, "\n")
	frames := make([]Frame, len(lines))
	isFrame := make([]bool, len(lines))
	var pos []Position
	var idx []int
	for i, l := range lines {
		f, ok := parseFrame(l)
		if !ok {
			continue
		}
		frames[i], isFrame[i] = f, true
		col := f.Column
		if col > 0 {
			// Stacks print one-based columns; maps hold zero-based ones.
			col--
		}
		pos = append(pos, Position{Line: max(f.Line-1, 0), Column: col})
		idx = append(idx, i)
	}
	if len(pos) == 0 || m == nil {
		return stack, false, nil
	}
	orig, err := m.LookupAll(pos)
	if err != nil {
		return stack, false, err
	}
	placed := false
	for k, o := range orig {
		if !o.OK {
			continue
		}
		i := idx[k]
		f := frames[i]
		fn := o.Name
		if fn == "" {
			fn = f.Function
		}
		if fn == "" {
			fn = "<anonymous>"
		}
		lines[i] = "    at " + fn + " (" + cleanSource(o.Source) + ":" + strconv.Itoa(o.Line+1) + ":" + strconv.Itoa(o.Column) + ")"
		placed = true
	}
	return strings.Join(lines, "\n"), placed, nil
}

// appFrames returns the top n frames that identify where an error happened,
// without line or column numbers (stable across builds): the app's own
// code first, the libraries' when the app's own code is not on the stack.
func appFrames(stack string, n int) []string {
	var own, all []string
	for _, l := range strings.Split(stack, "\n") {
		f, ok := parseFrame(l)
		if !ok {
			continue
		}
		file := cleanSource(f.File)
		if strings.Contains(file, ".bundle") || strings.HasSuffix(file, ".jsbundle") || strings.HasPrefix(file, "http") {
			// An unsymbolicated bundle: only the function name is stable.
			file = ""
		}
		fn := f.Function
		if fn == "" {
			fn = "<anonymous>"
		}
		id := fn
		if file != "" {
			id = file + " in " + fn
		}
		all = append(all, id)
		if file != "" && !strings.HasPrefix(file, "node_modules/") {
			own = append(own, id)
		}
	}
	pick := own
	if len(pick) == 0 {
		pick = all
	}
	if len(pick) > n {
		pick = pick[:n]
	}
	return pick
}

var (
	reNativeAddr = regexp.MustCompile(`\b0x[0-9a-fA-F]+\b`)
	reNativeNum  = regexp.MustCompile(`\d+`)
)

// nativeFrames returns the top n lines of a native stack, without
// addresses and numbers.
func nativeFrames(stack string, n int) []string {
	var out []string
	for _, l := range strings.Split(stack, "\n") {
		l = strings.TrimSpace(reNativeNum.ReplaceAllString(reNativeAddr.ReplaceAllString(l, ""), ""))
		l = strings.Join(strings.Fields(l), " ")
		if l == "" {
			continue
		}
		out = append(out, l)
		if len(out) == n {
			break
		}
	}
	return out
}

// framesOf picks the frames a report is grouped by.
func framesOf(kind, message, stack string) []string {
	if kind == KindNativeCrash || kind == KindANR {
		if c, ok := parseCallStacks(stack); ok {
			return c.callStackFrames(message, 5)
		}
		if f := appFrames(stack, 5); len(f) > 0 {
			return f // a JavaScript stack reported as native
		}
		return nativeFrames(stack, 5)
	}
	return appFrames(stack, 5)
}

// Fingerprint groups reports: the same kind, the same name and the same top
// frames. The message counts only when there are no frames (it often
// carries values that differ every time).
func Fingerprint(kind, name, message, stack string) string {
	h := sha256.New()
	h.Write([]byte(kind + "\x00" + strings.TrimSpace(name) + "\x00"))
	frames := framesOf(kind, message, stack)
	if len(frames) == 0 {
		if _, ok := parseCallStacks(stack); ok {
			message = reNativeAddr.ReplaceAllString(message, "<ptr>")
		}
		h.Write([]byte(normalizeMessage(message) + "\x00"))
	}
	for _, f := range frames {
		h.Write([]byte(f + "\x00"))
	}
	return hex.EncodeToString(h.Sum(nil)[:16])
}

// Culprit is the first frame a report is grouped by ("" without frames).
func Culprit(kind, message, stack string) string {
	if f := framesOf(kind, message, stack); len(f) > 0 {
		return f[0]
	}
	return ""
}

var (
	reMsgUUID   = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`)
	reMsgQuoted = regexp.MustCompile(`"[^"]{0,200}"|'[^']{0,200}'`)
	reMsgNumber = regexp.MustCompile(`\d+`)
)

func normalizeMessage(m string) string {
	m = reMsgUUID.ReplaceAllString(m, "<id>")
	m = reMsgQuoted.ReplaceAllString(m, "<str>")
	m = reMsgNumber.ReplaceAllString(m, "<n>")
	return strings.TrimSpace(m)
}

// scrub removes secrets and personal data (e-mail addresses, phone
// numbers, tokens) from s: the panel's own rules (errtrack).
func scrub(s string) string { return errtrack.Scrub(s) }

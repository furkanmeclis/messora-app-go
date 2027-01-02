package mobileapp

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"testing"
	"time"
)

// Made-up identities.
const (
	uuidApp    = "11111111-2222-3333-4444-555555555555"
	uuidKernel = "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE"
)

const watchdogMessage = `<RBSTerminateContext| domain:10 code:0x8BADF00D explanation:[application<com.example.app>:%d] Failed to terminate gracefully after 5.0s
ProcessVisibility: Background
ProcessState: Running
WatchdogEvent: process-exit
WatchdogVisibility: Background
WatchdogCPUStatistics: (
"Elapsed total CPU time (seconds): %.3f (user 2.100, system 2.060), 12%% CPU",
"Elapsed application CPU time (seconds): 0.008, 0%% CPU"
) reportType:CrashLog maxTerminationResistance:Interactive>`

func mkFrame(uuid, binary string, offset int, sub string) string {
	s := fmt.Sprintf(`{"binaryUUID":"%s","offsetIntoBinaryTextSegment":%d,"sampleCount":1,"binaryName":"%s","address":%d`,
		uuid, offset, binary, 4378204212+offset)
	if sub != "" {
		s += `,"subFrames":[` + sub + `]`
	}
	return s + "}"
}

func mkThread(crashed bool, frames string) string {
	return fmt.Sprintf(`{"threadAttributed":%v,"callStackRootFrames":[%s]}`, crashed, frames)
}

func mkTree(threads ...string) string {
	return `{"callStacks":[` + strings.Join(threads, ",") + `],"callStackPerThread":true}`
}

func waiting() string {
	return mkThread(false, mkFrame(uuidKernel, "libsystem_kernel.dylib", 3284, mkFrame(uuidApp, "hermesvm", 912345, "")))
}

func appCrash(offset int) string {
	return mkTree(waiting(), mkThread(true, mkFrame(uuidApp, "Messora", offset, mkFrame(uuidKernel, "UIKitCore", 77, ""))))
}

// oldApp is what apps up to 1.0.3 make of a tree (apps/mobile scrub.ts).
func oldApp(s string) string {
	s = regexp.MustCompile(`(?i)[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}`).ReplaceAllString(s, "<id>")
	return regexp.MustCompile(`\+?\d[\d\s().-]{7,}\d`).ReplaceAllString(s, "<number>")
}

func iosCrash(name, message, stack string) Report {
	return Report{Platform: "ios", AppVersion: "1.0.3", Kind: KindNativeCrash, Name: name, Message: message, Stack: stack,
		InstallID: "0123456789abcdef0123", OccurredAt: time.Now()}
}

func group(t *testing.T, r Report) (fingerprint, culprit string) {
	t.Helper()
	c, ok := clean(r, time.Now())
	if !ok {
		t.Fatal("refused")
	}
	return Fingerprint(c.Kind, c.Name, c.Message, c.Stack), Culprit(c.Kind, c.Message, c.Stack)
}

func TestCallStacksAreReadable(t *testing.T) {
	c, ok := parseCallStacks(appCrash(1234))
	if !ok || c.truncated {
		t.Fatalf("ok %v truncated %v", ok, c.truncated)
	}
	want := `Crashed thread:
  0  Messora + 1234
  1  UIKitCore + 77

Other thread 1:
  0  libsystem_kernel.dylib + 3284
  1  hermesvm + 912345

Binary UUIDs:
  Messora ` + uuidApp + `
  UIKitCore ` + uuidKernel + `
  libsystem_kernel.dylib ` + uuidKernel + `
  hermesvm ` + uuidApp
	if got := c.text(maxStack); got != want {
		t.Errorf("text:\n%s", got)
	}
	c, _ = parseCallStacks(mkTree(mkThread(true, ""), waiting()))
	if _, state := c.crashedThread(); state != crashedEmpty || !strings.HasPrefix(c.text(maxStack), "Crashed thread: no frames\n") {
		t.Errorf("state %s text:\n%s", state, c.text(maxStack))
	}
	for _, s := range []string{"", "{", "TypeError: x\n    at f (a.js:1:2)", `{"callStacks":[]}`, `{"callStacks":<number>}`, `{"a":"\"callStacks\""}`} {
		if _, ok := parseCallStacks(s); ok {
			t.Errorf("read %q as a tree", s)
		}
	}
}

func TestCallStacksFromOldApps(t *testing.T) {
	s := oldApp(appCrash(1234))
	if json.Valid([]byte(s)) || !strings.Contains(s, `"address":<number>`) || !strings.Contains(s, `"<id>"`) {
		t.Fatalf("not what the old app sends: %s", s)
	}
	c, ok := parseCallStacks(s)
	if !ok || c.truncated || !strings.HasPrefix(c.text(maxStack), "Crashed thread:\n  0  Messora + 1234\n  1  UIKitCore + 77\n") {
		t.Errorf("ok %v:\n%s", ok, c.text(maxStack))
	}
	// The same crash from an old and a new app is one group.
	a, _ := group(t, iosCrash("EXC 1 (signal 11)", "", s))
	b, _ := group(t, iosCrash("EXC 1 (signal 11)", "", appCrash(1234)))
	if a != b {
		t.Error("old and new app split a crash")
	}
}

// A report cut at any byte neither panics nor shows a wrong place.
func TestCallStacksCutAnywhere(t *testing.T) {
	for _, full := range []string{appCrash(1234), oldApp(appCrash(1234)), mkTree(mkThread(true, ""), waiting())} {
		c, _ := parseCallStacks(full)
		known := c.text(maxStack) + "\n"
		for i := range full {
			c, ok := parseCallStacks(full[:i])
			if !ok {
				continue
			}
			if !c.truncated {
				t.Fatalf("cut at %d is not marked", i)
			}
			for _, th := range c.threads {
				for _, f := range th.frames {
					if !strings.Contains(known, f.String()+"\n") {
						t.Fatalf("cut at %d: wrong frame %q", i, f)
					}
				}
			}
			if out := cleanStack(full[:i]); !json.Valid([]byte(out)) {
				t.Fatalf("cut at %d stored as %s", i, out)
			}
		}
	}
	// Cut before the crashed thread: said so, never taken for empty.
	full := appCrash(1234)
	for _, cut := range []string{full[:strings.Index(full, `,{"threadAttributed":true`)], full[:strings.Index(full, `{"binaryUUID":"`+uuidApp+`","offsetIntoBinaryTextSegment":1234`)]} {
		c, _ := parseCallStacks(cleanStack(cut))
		if _, state := c.crashedThread(); state != crashedMissing || !c.truncated {
			t.Errorf("state %s truncated %v", state, c.truncated)
		}
	}
}

func TestLongCallStacksKeepTheCrashedThread(t *testing.T) {
	deep := func(binary string, n int) string {
		s := ""
		for i := range n {
			s = mkFrame(uuidApp, binary, 1000+i, s)
		}
		return s
	}
	threads := []string{}
	for range 6 {
		threads = append(threads, mkThread(false, deep("hermesvm", 40)))
	}
	c, _ := parseCallStacks(mkTree(append(threads, mkThread(true, deep("Messora", 20)))...))
	for _, tc := range []struct {
		name   string
		c      callStacks
		limit  int
		frames int
	}{
		{"all fits", c, 64000, 20},
		{"others shortened", c, maxStack, 20},
		{"others dropped", c, 8000, 20},
		{"crashed shortened", c, 2000, 1},
	} {
		s := tc.c.encode(tc.limit)
		back, ok := parseCallStacks(s)
		if !ok || !json.Valid([]byte(s)) || len(s) > tc.limit {
			t.Errorf("%s: %d bytes, ok %v", tc.name, len(s), ok)
			continue
		}
		frames, _ := back.crashedThread()
		if len(frames) < tc.frames || frames[0].String() != "Messora + 1019" {
			t.Errorf("%s: crashed thread has %d frames", tc.name, len(frames))
		}
		if back.truncated != (tc.limit < 64000) {
			t.Errorf("%s: truncated = %v", tc.name, back.truncated)
		}
	}
	if s := c.text(200); len(s) > 200 || !strings.HasPrefix(s, "Crashed thread:\n  0  Messora + 1019\n") {
		t.Errorf("short text %q", s)
	}
	// Nesting as deep as a request can carry.
	s := cleanStack(`{"callStacks":[{"threadAttributed":true,"callStackRootFrames":[` + strings.Repeat(`{"subFrames":[`, 4000))
	if !json.Valid([]byte(s)) || len(s) > maxStack {
		t.Errorf("deep tree: %d bytes", len(s))
	}
}

func TestIOSCrashGroups(t *testing.T) {
	const name = "EXC 1 (signal 11)"
	a, where := group(t, iosCrash(name, "", appCrash(1234)))
	if where != "Messora + 1234" {
		t.Errorf("culprit %q", where)
	}
	if b, _ := group(t, iosCrash(name, "", appCrash(1234))); a != b {
		t.Error("one crash twice makes two groups")
	}
	if b, _ := group(t, iosCrash(name, "", appCrash(5678))); a == b {
		t.Error("two crashes of one name are merged")
	}
	// The other threads do not count.
	if b, _ := group(t, iosCrash(name, "", mkTree(mkThread(true, mkFrame(uuidApp, "Messora", 1234, mkFrame(uuidKernel, "UIKitCore", 77, "")))))); a != b {
		t.Error("another thread splits a crash")
	}

	// No frames: the reason, not the process number or the times.
	empty := mkTree(mkThread(true, ""), waiting())
	const exc = "EXC 10 (signal 9)"
	w1, where := group(t, iosCrash(exc, fmt.Sprintf(watchdogMessage, 412, 4.16), empty))
	if where != "0x8BADF00D process-exit" {
		t.Errorf("culprit %q", where)
	}
	if w2, _ := group(t, iosCrash(exc, fmt.Sprintf(watchdogMessage, 98231, 1.02), oldApp(empty))); w1 != w2 {
		t.Error("process number or times split a group")
	}
	other := strings.Replace(fmt.Sprintf(watchdogMessage, 412, 4.16), "process-exit", "scene-update", 1)
	if w3, _ := group(t, iosCrash(exc, other, empty)); w1 == w3 {
		t.Error("two reasons are merged")
	}
	// No reason either: the message without addresses and numbers.
	m1, _ := group(t, iosCrash(name, "KERN_INVALID_ADDRESS at 0x00000001f3a0", empty))
	m2, _ := group(t, iosCrash(name, "KERN_INVALID_ADDRESS at 0x0000000bcd10", empty))
	m3, _ := group(t, iosCrash(name, "KERN_PROTECTION_FAILURE at 0x0000000bcd10", empty))
	if m1 != m2 || m1 == m3 {
		t.Error("grouping by message")
	}
}

func TestReason(t *testing.T) {
	m := fmt.Sprintf(watchdogMessage, 412, 4.16)
	if got := Reason(KindNativeCrash, m); got != ReasonBackgroundExit {
		t.Errorf("reason %q", got)
	}
	for _, s := range []string{"", strings.ReplaceAll(m, "Background", "Foreground"), strings.Replace(m, "process-exit", "scene-create", 1)} {
		if got := Reason(KindNativeCrash, s); got != "" {
			t.Errorf("%q has reason %q", s, got)
		}
	}
	if got := terminationReason("Namespace RUNNINGBOARD, Code 0xdead10cc"); got != "0xDEAD10CC" {
		t.Errorf("got %q", got)
	}
}

// Keeping the binaries' UUIDs and offsets loosens nothing else.
func TestCallStacksKeepNothingPersonal(t *testing.T) {
	tree := `{"note":"ayse@example.com","callStacks":[{"threadAttributed":true,"owner":"Ayse","callStackRootFrames":[` +
		`{"binaryUUID":"` + uuidApp + `","offsetIntoBinaryTextSegment":1234,"binaryName":"Messora","address":905321234567,"user":"` + uuidKernel + `","subFrames":[` +
		`{"binaryUUID":"ayse@example.com","offsetIntoBinaryTextSegment":905321234567,"binaryName":"ayse@example.com","subFrames":[` +
		`{"binaryUUID":"` + uuidApp + `x","offsetIntoBinaryTextSegment":"+90 532 123 45 67","binaryName":"905321234567","subFrames":[` +
		`{"binaryUUID":"905321234567","offsetIntoBinaryTextSegment":-7,"binaryName":"Bearer SECRETVALUE"}]}]}]}]}]}`
	r, _ := clean(iosCrash("EXC 1", "", tree), time.Now())
	c, _ := parseCallStacks(r.Stack)
	for _, s := range []string{r.Stack, c.text(maxStack)} {
		for _, bad := range []string{"ayse", "Ayse", "532", "SECRET", uuidKernel, uuidApp + "x", "-7"} {
			if strings.Contains(s, bad) {
				t.Errorf("kept %q in %s", bad, s)
			}
		}
		if !strings.Contains(s, uuidApp) || !strings.Contains(s, "1234") {
			t.Errorf("lost the frame: %s", s)
		}
	}
	// Any other stack goes through the same rules as before, even one that
	// names these fields.
	r, _ = clean(iosCrash("Error", "", `Error: {"callStacks":1,"binaryUUID":"ayse@example.com","offsetIntoBinaryTextSegment":905321234567}`), time.Now())
	if strings.Contains(r.Stack, "ayse") || strings.Contains(r.Stack, "532") || r.Stack != scrub(r.Stack) {
		t.Errorf("kept personal data: %s", r.Stack)
	}
}

func TestStoredReportsAreReadable(t *testing.T) {
	// Before: the app's text as the stack. Now: lines, and the tree as raw.
	old := Event{Stack: oldApp(mkTree(mkThread(true, ""), waiting()))}
	old.readCallStacks()
	if old.CrashedThread != crashedEmpty || !strings.HasPrefix(old.Stack, "Crashed thread: no frames") || !strings.HasPrefix(old.RawStack, "{") {
		t.Errorf("old: %+v", old)
	}
	now := Event{Stack: "lines", RawStack: cleanStack(appCrash(1))}
	now.readCallStacks()
	if now.CrashedThread != crashedFrames || now.Stack != "lines" {
		t.Errorf("new: %+v", now)
	}
	js := Event{Stack: hermesStack}
	js.readCallStacks()
	if js.CrashedThread != "" || js.Stack != hermesStack || js.RawStack != "" {
		t.Errorf("js: %+v", js)
	}
}

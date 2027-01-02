package mobileapp

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
)

// iOS crash reports carry MetricKit's call stack tree, a JSON document:
// {"callStacks":[{"threadAttributed":true,"callStackRootFrames":[{
// "binaryUUID":…,"offsetIntoBinaryTextSegment":…,"binaryName":…,
// "subFrames":[…]}]}],…}. A root frame is where the thread was, its sub
// frames the callers. The app cuts it at 32,000 characters, and apps up to
// 1.0.3 replace values in it ("address":<number>), so what arrives is often
// not valid JSON.

// nativeFrame is a place in a binary.
type nativeFrame struct {
	UUID   string // the build's identity, for its dSYM ("" when unknown)
	Binary string
	Offset int64 // into the binary's text segment, -1 when unknown
}

func (f nativeFrame) String() string {
	if f.Offset < 0 {
		return f.Binary
	}
	return f.Binary + " + " + strconv.FormatInt(f.Offset, 10)
}

type callStack struct {
	crashed bool // MetricKit: threadAttributed
	frames  []nativeFrame
	// whole: the end of the thread's frames was read, so no frames means
	// that it has none.
	whole bool
}

// callStacks is a call stack tree, the crashed thread first.
type callStacks struct {
	threads   []callStack
	truncated bool // the report ends before its threads do
}

// What a report says about the thread that crashed.
const (
	crashedFrames  = "frames"
	crashedEmpty   = "empty"   // the thread is there, without frames
	crashedMissing = "missing" // no thread is marked (a report cut short)
)

// maxOffset bounds what counts as an offset: no text segment is that large,
// and a longer number could be somebody's phone number.
const maxOffset = 999_999_999

var (
	// Values the scrubbing (the app's and errtrack's) put in place of a
	// number.
	rePlaceholder = regexp.MustCompile(`(:\s*)(?:<[a-z]+>|\[[a-z]+\])`)
	reBinaryUUID  = regexp.MustCompile(`^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$`)
	reBinaryName  = regexp.MustCompile(`^[0-9A-Za-z._+-]{1,100}$`)
)

// parseCallStacks reads a call stack tree, as far as it goes; ok is false
// for any other stack. Only the fields of nativeFrame are read, each only in
// its valid form, and a binary's name passes the personal data rules:
// nothing else of the document is kept.
func parseCallStacks(stack string) (callStacks, bool) {
	var out callStacks
	stack = strings.TrimSpace(stack)
	if !strings.HasPrefix(stack, "{") || !strings.Contains(stack, `"callStacks"`) {
		return out, false
	}
	// Token by token: a document that ends in the middle gives everything
	// before its end, and nesting costs no recursion.
	type level struct {
		array  bool
		key    string // the field being read, or the field an array is in
		isKey  bool   // the next token is a field name
		thread int    // the thread this object is or belongs to, -1 none
		frame  int    // the frame this object is, -1 none
	}
	var levels []level
	// A number the cut went through would read as a smaller one.
	stack = strings.TrimRight(stack, "0123456789")
	d := json.NewDecoder(strings.NewReader(rePlaceholder.ReplaceAllString(stack, "${1}null")))
	d.UseNumber()
	for {
		tok, err := d.Token()
		if err != nil {
			out.truncated = true
			break
		}
		if delim, ok := tok.(json.Delim); ok && (delim == '}' || delim == ']') {
			last := levels[len(levels)-1]
			levels = levels[:len(levels)-1]
			if last.array && last.key == "callStackRootFrames" && last.thread >= 0 {
				out.threads[last.thread].whole = true
			}
			if len(levels) == 0 {
				break
			}
			continue
		}
		in := level{thread: -1, frame: -1}
		if len(levels) > 0 {
			top := &levels[len(levels)-1]
			if top.isKey {
				top.key, _ = tok.(string)
				top.isKey = false
				continue
			}
			top.isKey = !top.array
			in = *top
		}
		if delim, ok := tok.(json.Delim); ok {
			next := level{array: delim == '[', key: in.key, isKey: delim == '{', thread: in.thread, frame: -1}
			if delim == '{' && in.array {
				switch {
				case in.key == "callStacks" && in.thread < 0:
					out.threads = append(out.threads, callStack{})
					next.thread = len(out.threads) - 1
				case (in.key == "callStackRootFrames" || in.key == "subFrames") && in.thread >= 0:
					t := &out.threads[in.thread]
					t.frames = append(t.frames, nativeFrame{Offset: -1})
					next.frame = len(t.frames) - 1
				}
			}
			levels = append(levels, next)
			continue
		}
		if in.array || in.thread < 0 {
			if v, ok := tok.(bool); ok && len(levels) == 1 && in.key == "truncated" { // encode's own note
				out.truncated = v
			}
			continue
		}
		t := &out.threads[in.thread]
		if in.frame < 0 {
			if v, ok := tok.(bool); ok && in.key == "threadAttributed" {
				t.crashed = v
			}
			continue
		}
		f := &t.frames[in.frame]
		switch v := tok.(type) {
		case string:
			switch {
			case in.key == "binaryUUID" && reBinaryUUID.MatchString(v):
				f.UUID = strings.ToUpper(v)
			case in.key == "binaryName":
				if v = scrub(v); reBinaryName.MatchString(v) {
					f.Binary = v
				}
			}
		case json.Number:
			if n, err := v.Int64(); err == nil && in.key == "offsetIntoBinaryTextSegment" && n >= 0 && n <= maxOffset {
				f.Offset = n
			}
		}
	}
	return out.ordered(), len(out.threads) > 0
}

// ordered puts the crashed thread first and drops what says nothing: a
// thread cut off before its first frame and a frame without a binary at the
// end of a cut one.
func (c callStacks) ordered() callStacks {
	out := callStacks{truncated: c.truncated}
	var rest []callStack
	for _, t := range c.threads {
		if n := len(t.frames); !t.whole && n > 0 && (t.frames[n-1].Binary == "" || t.frames[n-1].Offset < 0) {
			t.frames = t.frames[:n-1]
		}
		if len(t.frames) == 0 && !t.whole {
			continue
		}
		for i := range t.frames {
			if t.frames[i].Binary == "" {
				t.frames[i].Binary = "unknown"
			}
		}
		if t.crashed {
			out.threads = append(out.threads, t)
		} else {
			rest = append(rest, t)
		}
	}
	out.threads = append(out.threads, rest...)
	return out
}

// crashedThread returns the crashed thread's frames and what the report says
// about it.
func (c callStacks) crashedThread() ([]nativeFrame, string) {
	if len(c.threads) == 0 || !c.threads[0].crashed {
		return nil, crashedMissing
	}
	if len(c.threads[0].frames) == 0 {
		return nil, crashedEmpty
	}
	return c.threads[0].frames, crashedFrames
}

// encode writes the tree back in MetricKit's form (without load addresses
// and sample counts) in at most limit bytes, always valid JSON: the crashed
// thread comes first and stays, the others lose their outermost frames, then
// go from the last.
func (c callStacks) encode(limit int) string {
	const head, tail, cut = `{"callStackPerThread":true,"callStacks":[`, `]}`, `],"truncated":true}`
	room := limit - len(head) - len(cut)
	for _, keep := range []int{0, 64, 32, 16, 8} { // 0: every frame
		var b strings.Builder
		short := c.truncated
		fits := true
		for i, t := range c.threads {
			s := t.encode(len(t.frames))
			if keep > 0 && len(t.frames) > keep && !t.crashed {
				s, short = t.encode(keep), true
			}
			if keep > 0 && t.crashed {
				// Half of the room at most when it is very deep.
				for n := len(t.frames); len(s) > room/2 && n > 1; {
					n = n * 3 / 4
					s, short = t.encode(n), true
				}
			}
			if b.Len()+len(s)+1 > room {
				fits, short = false, true
				break
			}
			if i > 0 {
				b.WriteByte(',')
			}
			b.WriteString(s)
		}
		if fits || keep == 8 {
			if short {
				return head + b.String() + cut
			}
			return head + b.String() + tail
		}
	}
	return "" // not reached
}

func (t callStack) encode(frames int) string {
	var b strings.Builder
	b.WriteString(`{"threadAttributed":` + strconv.FormatBool(t.crashed) + `,"callStackRootFrames":[`)
	for i, f := range t.frames[:frames] {
		if i > 0 {
			b.WriteString(`,"subFrames":[`)
		}
		// Binary and UUID hold no character that JSON escapes.
		b.WriteString(`{"binaryName":"` + f.Binary + `"`)
		if f.UUID != "" {
			b.WriteString(`,"binaryUUID":"` + f.UUID + `"`)
		}
		if f.Offset >= 0 {
			b.WriteString(`,"offsetIntoBinaryTextSegment":` + strconv.FormatInt(f.Offset, 10))
		}
	}
	b.WriteString(strings.Repeat("}]", frames))
	if frames == 0 {
		b.WriteString("]")
	}
	b.WriteString("}")
	return b.String()
}

// text is the tree as people read it: one "binary + offset" line a frame,
// the crashed thread first, then the builds' UUIDs. It ends at a whole line
// within limit bytes.
func (c callStacks) text(limit int) string {
	var lines []string
	_, state := c.crashedThread()
	if state == crashedMissing {
		lines = append(lines, "Crashed thread: not in the report", "")
	}
	var images []string
	seen := map[string]bool{}
	other := 0
	for _, t := range c.threads {
		title := "Crashed thread:"
		if !t.crashed {
			other++
			title = "Other thread " + strconv.Itoa(other) + ":"
		}
		if len(t.frames) == 0 {
			title += " no frames"
		}
		lines = append(lines, title)
		for i, f := range t.frames {
			lines = append(lines, "  "+strconv.Itoa(i)+"  "+f.String())
			if image := "  " + f.Binary + " " + f.UUID; f.UUID != "" && !seen[image] {
				seen[image] = true
				images = append(images, image)
			}
		}
		lines = append(lines, "")
	}
	if len(images) > 0 {
		lines = append(append(lines, "Binary UUIDs:"), images...)
	}
	var b strings.Builder
	for _, l := range lines {
		if b.Len()+len(l)+1 > limit {
			break
		}
		b.WriteString(l + "\n")
	}
	return strings.TrimSpace(b.String())
}

var (
	// "code:0x8BADF00D", "Code 0x8badf00d", and the system's well-known
	// codes wherever they stand. Other hex numbers are addresses.
	reTerminationCode = regexp.MustCompile(`(?i)\bcode[:\s]+0x([0-9a-f]{1,16})\b|\b0x(8badf00d|dead10cc|c00010ff|baadca11|bad22222|baddd15c|c51bad0[1-3]|d00d2bad)\b`)
	reWatchdogEvent   = regexp.MustCompile(`\bWatchdogEvent:\s*([a-z][a-z-]{1,40})`)
	reInBackground    = regexp.MustCompile(`\b(?:WatchdogVisibility|ProcessVisibility):\s*Background\b`)
)

// terminationReason is why iOS ended the app, out of its message
// ("0x8BADF00D process-exit"): no process number, no times. "" when the
// message names no reason.
func terminationReason(message string) string {
	var parts []string
	if m := reTerminationCode.FindStringSubmatch(message); m != nil {
		parts = append(parts, "0x"+strings.ToUpper(m[1]+m[2]))
	}
	if m := reWatchdogEvent.FindStringSubmatch(message); m != nil {
		parts = append(parts, m[1])
	}
	return strings.Join(parts, " ")
}

// ReasonBackgroundExit is a crash in which iOS asked the app to end while it was in the
// background, and ended it itself because the app did not in time.
const ReasonBackgroundExit = "background_exit"

// Reason names a crash the panel has words for, else "".
func Reason(kind, message string) string {
	if kind == KindNativeCrash && terminationReason(message) == "0x8BADF00D process-exit" && reInBackground.MatchString(message) {
		return ReasonBackgroundExit
	}
	return ""
}

// callStackFrames are the frames a call stack tree is grouped by: the
// crashed thread's top n, each with its offset. Without the offset every
// crash in the app's own binary would be the same one; with it, a new build
// of the binary makes a new group. Without frames it is the reason iOS gave;
// other threads say nothing about the crash.
func (c callStacks) callStackFrames(message string, n int) []string {
	frames, _ := c.crashedThread()
	if len(frames) == 0 {
		if r := terminationReason(message); r != "" {
			return []string{r}
		}
		return nil
	}
	out := make([]string, 0, n)
	for _, f := range frames[:min(len(frames), n)] {
		out = append(out, f.String())
	}
	return out
}

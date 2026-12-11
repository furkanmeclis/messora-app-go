package mobileapp

import (
	"encoding/json"
	"strings"
	"testing"
)

// encVLQ encodes one value (the test's own map writer).
func encVLQ(v int) string {
	const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
	u := v << 1
	if v < 0 {
		u = (-v << 1) | 1
	}
	var b strings.Builder
	for {
		d := u & 31
		u >>= 5
		if u > 0 {
			d |= 32
		}
		b.WriteByte(chars[d])
		if u == 0 {
			return b.String()
		}
	}
}

// buildMap writes a map from absolute segments (line, col[, src, srcLine,
// srcCol[, name]]).
func buildMap(sources, names []string, segs [][]int) string {
	var b strings.Builder
	line, col, src, sl, sc, name := 0, 0, 0, 0, 0, 0
	first := true
	for _, s := range segs {
		for line < s[0] {
			b.WriteByte(';')
			line++
			col = 0
			first = true
		}
		if !first {
			b.WriteByte(',')
		}
		first = false
		b.WriteString(encVLQ(s[1] - col))
		col = s[1]
		if len(s) >= 5 {
			b.WriteString(encVLQ(s[2] - src) + encVLQ(s[3]-sl) + encVLQ(s[4]-sc))
			src, sl, sc = s[2], s[3], s[4]
		}
		if len(s) == 6 {
			b.WriteString(encVLQ(s[5] - name))
			name = s[5]
		}
	}
	raw, _ := json.Marshal(map[string]any{"version": 3, "sources": sources, "names": names, "mappings": b.String()})
	return string(raw)
}

func testMap(t *testing.T) *SourceMap {
	t.Helper()
	doc := buildMap([]string{"/Users/expo/workingdir/build/apps/mobile/src/features/chat/send.tsx",
		"/Users/expo/workingdir/build/node_modules/react-native/Libraries/Core/ExceptionsManager.js"},
		[]string{"onPress", "reportException"},
		[][]int{{0, 0, 0, 9, 4, 0}, {0, 100, 1, 19, 0, 1}, {0, 200}, {1, 5, 0, 30, 2}})
	m, err := ParseSourceMap(strings.NewReader(doc))
	if err != nil {
		t.Fatal(err)
	}
	return m
}

func TestVLQ(t *testing.T) {
	for _, v := range []int{0, 1, -1, 15, 16, -16, 31, 32, 1000, -123456, 1 << 20} {
		got, n, err := vlq(encVLQ(v))
		if err != nil || got != v || n != len(encVLQ(v)) {
			t.Errorf("vlq(%d) = %d, %d, %v", v, got, n, err)
		}
	}
	if _, _, err := vlq("g"); err == nil { // continuation without an end
		t.Error("truncated value accepted")
	}
	if _, _, err := vlq("!"); err == nil {
		t.Error("bad character accepted")
	}
}

func TestLookupAll(t *testing.T) {
	m := testMap(t)
	got, err := m.LookupAll([]Position{{0, 150}, {0, 50}, {0, 250}, {1, 6}, {3, 0}, {0, 0}})
	if err != nil {
		t.Fatal(err)
	}
	want := []Original{
		{Source: m.Sources[1], Line: 19, Column: 0, Name: "reportException", OK: true},
		{Source: m.Sources[0], Line: 9, Column: 4, Name: "onPress", OK: true},
		{},                                // an unmapped segment
		{Source: m.Sources[0], Line: 30, Column: 2, OK: true},
		{},                                // no such line
		{Source: m.Sources[0], Line: 9, Column: 4, Name: "onPress", OK: true},
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("lookup %d = %+v, want %+v", i, got[i], want[i])
		}
	}
}

func TestParseSourceMapRefusesOthers(t *testing.T) {
	for _, doc := range []string{`{}`, `{"version":2,"sources":["a"],"mappings":"AAAA"}`, `not json`,
		`{"version":3,"sections":[{}],"sources":["a"],"mappings":"AAAA"}`} {
		if _, err := ParseSourceMap(strings.NewReader(doc)); err == nil {
			t.Errorf("accepted %s", doc)
		}
	}
}

const hermesStack = `TypeError: Cannot read property 'id' of undefined
    at onPress (address at index.android.bundle:1:51)
    at anonymous (address at index.android.bundle:1:151)
    at native
    at fn (index.android.bundle:2:7)`

func TestSymbolicate(t *testing.T) {
	m := testMap(t)
	out, ok, err := Symbolicate(hermesStack, m)
	if err != nil || !ok {
		t.Fatalf("Symbolicate: %v %v", ok, err)
	}
	lines := strings.Split(out, "\n")
	want := []string{
		"TypeError: Cannot read property 'id' of undefined",
		"    at onPress (src/features/chat/send.tsx:10:4)",
		"    at reportException (node_modules/react-native/Libraries/Core/ExceptionsManager.js:20:0)",
		"    at native",
		"    at fn (src/features/chat/send.tsx:31:2)",
	}
	for i := range want {
		if lines[i] != want[i] {
			t.Errorf("line %d = %q, want %q", i, lines[i], want[i])
		}
	}
	if _, ok, _ := Symbolicate("no frames here", m); ok {
		t.Error("placed frames in a message")
	}
}

func TestFingerprintGroupsAcrossBuilds(t *testing.T) {
	m := testMap(t)
	sym, _, _ := Symbolicate(hermesStack, m)
	// The same error from another build: other columns, other values in
	// the message, same frames after symbolication.
	other := strings.ReplaceAll(sym, ":10:4", ":12:8")
	a := Fingerprint(KindJSError, "TypeError", "Cannot read property 'id' of undefined", sym)
	b := Fingerprint(KindJSError, "TypeError", "Cannot read property 'name' of undefined", other)
	if a != b {
		t.Errorf("same frames grouped apart: %s %s", a, b)
	}
	if c := Fingerprint(KindJSFatal, "TypeError", "x", sym); c == a {
		t.Error("another kind grouped together")
	}
	if c := Fingerprint(KindJSError, "RangeError", "x", sym); c == a {
		t.Error("another name grouped together")
	}
	// Without frames the message decides, up to numbers and quoted values.
	x := Fingerprint(KindNativeCrash, "SIGSEGV", `null pointer at 'a' 12`, "")
	y := Fingerprint(KindNativeCrash, "SIGSEGV", `null pointer at 'b' 99`, "")
	if x != y || len(x) != 32 {
		t.Errorf("message grouping: %s %s", x, y)
	}
	if got := Culprit(KindJSError, sym); got != "src/features/chat/send.tsx in onPress" {
		t.Errorf("culprit = %q", got)
	}
	// Unsymbolicated: only function names count (columns move every build).
	u1 := Fingerprint(KindJSError, "TypeError", "", "at f (address at index.android.bundle:1:10)\nat g (address at index.android.bundle:1:20)")
	u2 := Fingerprint(KindJSError, "TypeError", "", "at f (address at index.android.bundle:1:99)\nat g (address at index.android.bundle:1:77)")
	if u1 != u2 {
		t.Error("bundle columns split a group")
	}
}

func TestNativeFrames(t *testing.T) {
	a := nativeFrames("0 Messora 0x0000000104 main + 12\n1 UIKitCore 0x00000001a0 -[UIApplication run] + 900", 5)
	b := nativeFrames("0 Messora 0x0000000999 main + 40\n1 UIKitCore 0x00000002b0 -[UIApplication run] + 12", 5)
	if strings.Join(a, "|") != strings.Join(b, "|") || len(a) != 2 {
		t.Errorf("native frames %v %v", a, b)
	}
}

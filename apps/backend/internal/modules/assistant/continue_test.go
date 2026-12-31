package assistant

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// cutAnswer stops at the output limit, in the middle of text or of a call.
func cutAnswer(text string, calls ...ai.ToolCall) func(ai.Request) (ai.Result, error) {
	return func(ai.Request) (ai.Result, error) {
		return ai.Result{Response: ai.Response{Text: text, ToolCalls: calls, StopReason: ai.StopMaxTokens,
			Usage: ai.Usage{InputTokens: 100, OutputTokens: maxStepOutput}}, Credits: 1000}, nil
	}
}

// said is the whole visible text of m, and streamed what the member saw
// arrive: both must be the same.
func said(t *testing.T, h *harness, m *Msg) string {
	t.Helper()
	var stored, streamed strings.Builder
	for _, p := range m.Parts {
		if p.Type == PartText {
			stored.WriteString(p.Text)
		}
	}
	for _, e := range h.events {
		if e.Name == "text" {
			streamed.WriteString(e.Data.(map[string]any)["delta"].(string))
		}
	}
	if stored.String() != streamed.String() {
		t.Errorf("stored %q\nstreamed %q", stored.String(), streamed.String())
	}
	return stored.String()
}

func runLoop(t *testing.T, steps ...func(ai.Request) (ai.Result, error)) (*harness, *Msg) {
	t.Helper()
	h, sess := newHarness(t, steps...)
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	return h, m
}

// An answer cut at the output limit goes on in the same text, once, without
// what the model repeats of it.
func TestCutAnswerGoesOn(t *testing.T) {
	for name, c := range map[string]struct{ first, next, want string }{
		"a clean cut":      {"Siparişler bugün yola çıktı ve yar", "ın teslim edilecek.", "Siparişler bugün yola çıktı ve yarın teslim edilecek."},
		"a repeated word":  {"Siparişler bugün yola çık", "çıktı.", "Siparişler bugün yola çıktı."},
		"repeated words":   {"Siparişler bugün yola çıktı ve yarın", "bugün yola çıktı ve yarın teslim edilecek.", "Siparişler bugün yola çıktı ve yarın teslim edilecek."},
		"an equal row":     {"| a | 0 |\n| b | 0 |\n", "| b | 0 |\n", "| a | 0 |\n| b | 0 |\n| b | 0 |\n"},
		"after a sentence": {"Bir.", " İki.", "Bir. İki."},
	} {
		t.Run(name, func(t *testing.T) {
			h, m := runLoop(t, cutAnswer(c.first), answer(c.next))
			if got := said(t, h, m); got != c.want {
				t.Errorf("got %q, want %q", got, c.want)
			}
			if len(m.Parts) != 1 || m.Status != StatusComplete || m.ErrorCode != "" || m.Steps != 2 || m.Credits != 3500 {
				t.Errorf("parts %d, %s %q, steps %d, credits %d", len(m.Parts), m.Status, m.ErrorCode, m.Steps, m.Credits)
			}
			msgs := h.model.reqs[1].Messages
			if last := msgs[len(msgs)-1]; last.Role != ai.RoleUser || last.Text != goOnText || msgs[len(msgs)-2].Text != c.first {
				t.Errorf("the model goes on from %+v", msgs[len(msgs)-2:])
			}
			if strings.Contains(string(encodeParts(m.Parts)), "Automatic note") {
				t.Error("the note to the model is stored")
			}
		})
	}
}

// After the allowed continuations the member reads that the answer is cut, in
// their language.
func TestAnswerThatStaysCutSaysSo(t *testing.T) {
	steps := make([]func(ai.Request) (ai.Result, error), 0, maxContinuations+3)
	for i := range maxContinuations + 3 {
		steps = append(steps, cutAnswer("bölüm "+string(rune('a'+i))+", "))
	}
	h, sess := newHarness(t, steps...)
	sess.locale, sess.memberLocale = "en", "de"
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if len(h.model.reqs) != maxContinuations+1 || m.ErrorCode != codeOutputLimit {
		t.Errorf("%d calls, code %q", len(h.model.reqs), m.ErrorCode)
	}
	got := said(t, h, m)
	if !strings.HasPrefix(got, "bölüm a, bölüm b, ") || strings.Contains(got, "bölüm c") || !strings.HasSuffix(got, limitNote("de", "cut")) {
		t.Errorf("%q", got)
	}
	// Nothing written at all, the model only thought: one more try, and never
	// an empty answer that looks finished.
	h, m = runLoop(t, cutAnswer(""), cutAnswer(""), answer("never asked"))
	if len(h.model.reqs) != 2 || m.ErrorCode != codeOutputLimit || said(t, h, m) != limitNote("tr", "cut") {
		t.Errorf("an empty answer: %d calls, %q", len(h.model.reqs), m.ErrorCode)
	}
	h, m = runLoop(t, cutAnswer(""), answer("Kısa cevap."))
	if msgs := h.model.reqs[1].Messages; said(t, h, m) != "Kısa cevap." || m.ErrorCode != "" || msgs[len(msgs)-1].Text != goOnEmpty {
		t.Errorf("after an empty answer: %q %q", said(t, h, m), m.ErrorCode)
	}
	// The run's own limits hold during a continuation, and say it as well.
	var long []func(ai.Request) (ai.Result, error)
	for range MaxSteps - 1 {
		long = append(long, call("list_tags", `{}`))
	}
	h, m = runLoop(t, append(long, cutAnswer("yarım"))...)
	if len(h.model.reqs) != MaxSteps || m.ErrorCode != "MAX_STEPS" || !strings.HasSuffix(said(t, h, m), "yarım"+limitNote("tr", "cut")) {
		t.Errorf("at the step limit: %d calls, %q", len(h.model.reqs), m.ErrorCode)
	}
}

// A call that was cut never runs and never waits for approval, not even one
// that looks whole; the model makes it again.
func TestCutToolCallNeverRuns(t *testing.T) {
	half := ai.ToolCall{ID: "w1", Name: "create_tag", Arguments: json.RawMessage(`{}`), Broken: true}
	whole := ai.ToolCall{ID: "r1", Name: "list_tags", Arguments: json.RawMessage(`{}`)}
	h, m := runLoop(t, cutAnswer("Etiketi oluşturuyorum.", whole, half), call("create_tag", `{"name":"vip"}`))
	if len(h.tools.calls) != 0 || m.Status != StatusPendingApproval || m.ToolCalls != 1 {
		t.Fatalf("ran %v, %s, %d calls", h.tools.calls, m.Status, m.ToolCalls)
	}
	waiting := 0
	for _, p := range m.Parts {
		if p.Type == PartTool {
			waiting++
			if p.State != StatePending || !strings.Contains(string(p.Args), "vip") {
				t.Errorf("waits: %+v", p)
			}
		}
	}
	if waiting != 1 {
		t.Errorf("%d calls wait", waiting)
	}
	if r := h.model.reqs[1]; r.Messages[len(r.Messages)-1].Text != goOnCall || r.MaxTokens != maxStepOutput {
		t.Errorf("the second try has %d tokens", r.MaxTokens)
	}

	// Broken arguments without the limit as the reason.
	for _, c := range []ai.ToolCall{half, {ID: "w2", Name: "create_tag", Arguments: json.RawMessage(`{"name":"vi`)}, {ID: "w3", Name: "list_tags", Arguments: json.RawMessage(`[1]`)}} {
		h, m := runLoop(t, func(ai.Request) (ai.Result, error) {
			return ai.Result{Response: ai.Response{StopReason: ai.StopToolUse, ToolCalls: []ai.ToolCall{c}}}, nil
		}, answer("tamam"))
		if len(h.tools.calls) != 0 || m.Status != StatusComplete || m.Parts[0].State != StateError || !strings.Contains(m.Parts[0].Result, "INVALID_ARGUMENTS") {
			t.Errorf("%s: ran %v, %+v", c.ID, h.tools.calls, m.Parts[0])
		}
	}
}

// Stopping during a continuation keeps everything written so far, and so does
// a provider's error.
func TestStoppedContinuationKeepsTheText(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	h, sess := newHarness(t, cutAnswer("İlk yarı ve "))
	h.svc.o.Model = &streamThenFail{first: h.model, text: "ikinci yarının başı", stop: cancel}
	m := newMsg()
	if err := h.svc.loop(ctx, sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if got := said(t, h, m); got != "İlk yarı ve ikinci yarının başı" || m.Status != StatusCancelled || m.ErrorCode != "CANCELLED" {
		t.Errorf("%q %s %s", got, m.Status, m.ErrorCode)
	}
	h, sess = newHarness(t, cutAnswer("İlk yarı ve "))
	h.svc.o.Model = &streamThenFail{first: h.model, text: "ikinci yarının başı", stop: func() {}}
	m = newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if got := said(t, h, m); got != "İlk yarı ve ikinci yarının başı" || m.Status != StatusError {
		t.Errorf("%q %s", got, m.Status)
	}
}

// streamThenFail answers once from first, then streams text and fails
// without an answer, as the providers do.
type streamThenFail struct {
	first *scriptedModel
	text  string
	stop  func()
}

func (*streamThenFail) AssistantSees(context.Context) *bool { return nil }

func (s *streamThenFail) AssistantReady(ctx context.Context) (string, error) {
	return s.first.AssistantReady(ctx)
}

func (s *streamThenFail) Assist(ctx context.Context, req ai.Request, onText func(string)) (ai.Result, error) {
	if len(s.first.reqs) == 0 {
		return s.first.Assist(ctx, req, onText)
	}
	for _, w := range strings.SplitAfter(s.text, " ") {
		onText(w)
	}
	s.stop()
	return ai.Result{}, &ai.Error{Kind: ai.KindUnavailable, Message: "gone"}
}

func TestLimitNotesInSixLanguages(t *testing.T) {
	for which, notes := range limitNotes {
		for _, l := range []string{"tr", "en", "de", "fr", "es", "it"} {
			if notes[l] == "" || strings.Contains(limitNote(l, which), "%") {
				t.Errorf("%s in %s: %q", which, l, limitNote(l, which))
			}
		}
	}
	for _, c := range [][3]string{{"tr", "de", "tr"}, {"en", "fr", "fr"}, {"en", "tr", "en"}, {"en", "", "en"}} {
		if got := (&session{locale: c[0], memberLocale: c[1]}).noteLocale(); got != c[2] {
			t.Errorf("asked in %s, profile %s: %s", c[0], c[1], got)
		}
	}
	if closeFence([]Part{{Type: PartText, Text: "```\nkod"}}) == "" || closeFence([]Part{{Type: PartText, Text: "```a```"}}) != "" {
		t.Error("closeFence")
	}
}

// However the pieces arrive, the joined text is the same.
func TestJoinerPieces(t *testing.T) {
	before, next := "Toplam 12 kampanya incelendi ve sonuçlar", "incelendi ve sonuçlar şöyle: iyi."
	for size := 1; size <= len([]rune(next)); size++ {
		j := newJoiner(before)
		var b strings.Builder
		for piece := range slices.Chunk([]rune(next), size) {
			b.WriteString(j.write(string(piece)))
		}
		b.WriteString(j.flush())
		if b.String() != " şöyle: iyi." {
			t.Fatalf("pieces of %d: %q", size, b.String())
		}
	}
}

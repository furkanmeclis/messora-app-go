package assistant

import (
	"context"
	"encoding/json"
	"maps"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

const (
	campaignA = "019a8c2e-4f1b-7a03-9c3d-5e7a10000001"
	campaignB = "019a8c2e-4f1b-7a03-9c3d-5e7a10000002"
)

func done(name, args, result string) Part {
	return Part{Type: PartTool, ID: "c_" + name, Name: name, Args: json.RawMessage(args), State: StateDone, Result: result}
}

// sample is a chat in which campaigns were listed and two of them read.
func sample() results {
	return results{allowed: func(n string) bool { return n != "list_webhook_endpoints" }, parts: []Part{
		done("get_campaign_stats", `{"campaignId":"`+campaignA+`"}`,
			`{"data":{"counts":{"sent":100,"delivered":90,"read":45},"rates":{"read":0.5},"cost":"12.500000","currency":"USD","micros":2500000}}`),
		done("get_campaign_stats", `{"campaignId":"`+campaignB+`"}`,
			`{"data":{"counts":{"sent":200,"delivered":150,"read":30},"rates":{"read":0.2},"cost":"1.25","currency":"EUR","micros":10}}`),
		done("list_campaigns", `{"limit":3}`, `{"data":[
			{"id":"`+campaignA+`","name":"Örnek A","status":"completed","sent":100,"read":45,"at":"2026-12-01T09:00:00Z","rates":[{"key":"read","value":0.45}]},
			{"id":"`+campaignB+`","name":"Örnek B","status":"completed","sent":200,"read":30,"at":"2026-12-02T09:00:00Z","rates":[{"key":"read","value":0.15}]},
			{"id":"x","name":"<img src=x> [c](https://evil.example)","status":"paused","sent":null,"read":5,"at":null,"rates":[]}],"next_cursor":"n"}`),
		done("list_tags", `{}`, `{"data":[{"name":"a"`),
		done("list_groups", `{}`, `{"data":[]}`),
		done("list_webhook_endpoints", `{}`, `{"data":[{"url":"https://x.example"}]}`),
		{Type: PartTool, Name: "list_offers", Args: json.RawMessage(`{}`), State: StateError, Result: `{"error":{"code":"X"}}`},
	}}
}

func figures(s ChartSeries) []any {
	out := make([]any, len(s.Values))
	for i, v := range s.Values {
		if v != nil {
			out[i] = *v
		}
	}
	return out
}

func asJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

// The values of a chart are the tool's, whatever the model writes.
func TestChartValuesComeFromTheToolResult(t *testing.T) {
	for name, c := range map[string]struct{ args, categories, values, unit string }{
		"list": {`{"type":"bar","title":"T","sources":[{"tool":"list_campaigns"}],"category":"name","series":[{"label":"Sent","field":"sent"}],"values":[9,9]}`,
			`["Örnek A","Örnek B","<img src=x> [c](https://evil.example)"]`, `[[100,200,null]]`, "number"},
		"sorted and cut": {`{"type":"bar","title":"T","sources":[{"tool":"list_campaigns"}],"category":"name","series":[{"label":"Read","field":"read"}],"sort":"asc","limit":2}`,
			`["<img src=x> [c](https://evil.example)","Örnek B"]`, `[[5,30]]`, "number"},
		"grouped": {`{"type":"donut","title":"T","sources":[{"tool":"list_campaigns"}],"category":"status","category_kind":"status","series":[{"label":"N","aggregate":"count"}]}`,
			`["completed","paused"]`, `[[2,1]]`, "number"},
		"share of sums": {`{"type":"bar","title":"T","sources":[{"tool":"list_campaigns"}],"category":"status","series":[{"label":"Read rate","field":"read","divide_by":"sent","aggregate":"sum"}]}`,
			`["completed","paused"]`, `[[0.25,null]]`, "ratio"},
		"average": {`{"type":"bar","title":"T","sources":[{"tool":"list_campaigns"}],"category":"status","series":[{"label":"Avg","field":"sent","aggregate":"average"}]}`,
			`["completed","paused"]`, `[[150,null]]`, "number"},
		"item by key": {`{"type":"bar","title":"T","unit":"ratio","sources":[{"tool":"list_campaigns"}],"category":"name","series":[{"label":"Rate","field":"rates[key=read].value"}],"limit":2}`,
			`["Örnek A","Örnek B"]`, `[[0.45,0.15]]`, "ratio"},
		"fields of two records": {`{"type":"bar","title":"T","sources":[
			{"tool":"get_campaign_stats","label":"A","path":"data.counts","with":[{"name":"campaignId","value":"` + campaignA + `"}]},
			{"tool":"get_campaign_stats","label":"B","path":"data.counts","with":[{"name":"campaignId","value":"` + campaignB + `"}]}],
			"points":[{"label":"Sent","field":"sent"},{"label":"Read","field":"read"}]}`, `["Sent","Read"]`, `[[100,45],[200,30]]`, "number"},
		"money": {`{"type":"bar","title":"T","unit":"money_micros","currency_field":"currency","sources":[{"tool":"get_campaign_stats","label":"A","with":[{"name":"campaignId","value":"` + campaignA + `"}]}],
			"category":"$source","series":[{"label":"Cost","field":"micros"}]}`, `["A"]`, `[[2.5]]`, "money"},
		"the newest call": {`{"type":"donut","title":"T","sources":[{"tool":"get_campaign_stats"}],"points":[{"label":"Sent","field":"counts.sent"}]}`, `["Sent"]`, `[[200]]`, "number"},
	} {
		got, err := buildChart(json.RawMessage(c.args), sample())
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		var values [][]any
		for _, s := range got.Series {
			values = append(values, figures(s))
		}
		var cats string
		{
			var b strings.Builder
			enc := json.NewEncoder(&b)
			enc.SetEscapeHTML(false)
			_ = enc.Encode(got.Categories)
			cats = strings.TrimSpace(b.String())
		}
		if cats != c.categories || asJSON(values) != c.values || got.Unit != c.unit {
			t.Errorf("%s: %s %s %s", name, cats, asJSON(values), got.Unit)
		}
		if list := strings.Contains(c.args, "list_campaigns"); got.Partial != list {
			t.Errorf("%s: partial %v", name, got.Partial)
		}
	}
}

// A reference to something that is not there draws nothing and tells the
// model why.
func TestWrongReferencesAreRefused(t *testing.T) {
	bar := func(sources, rest string) string {
		return `{"type":"bar","title":"T","sources":[` + sources + `],` + rest + `}`
	}
	name := `"category":"name","series":[{"label":"Sent","field":"sent"}]`
	for want, args := range map[string][]string{
		"UNKNOWN_SOURCE": {
			bar(`{"tool":"get_overview"}`, name),
			bar(`{"tool":"list_offers"}`, name),            // it failed
			bar(`{"tool":"list_webhook_endpoints"}`, name), // no longer the member's
			bar(`{"tool":"get_campaign_stats","with":[{"name":"campaignId","value":"other"}]}`, name),
		},
		"UNKNOWN_FIELD": {
			bar(`{"tool":"list_campaigns","path":"data.items"}`, name),
			bar(`{"tool":"list_campaigns"}`, `"category":"nope","series":[{"label":"Sent","field":"sent"}]`),
			bar(`{"tool":"list_campaigns"}`, `"category":"name","series":[{"label":"Sent","field":"nope"}]`),
			bar(`{"tool":"list_campaigns"}`, `"unit":"money","currency_field":"nope",`+name),
		},
		"NOT_A_NUMBER": {bar(`{"tool":"list_campaigns"}`, `"category":"name","series":[{"label":"Sent","field":"status"}]`)},
		"NO_ROWS":      {bar(`{"tool":"list_groups"}`, name)},
		"RESULT_CUT":   {bar(`{"tool":"list_tags"}`, name)},
		"MIXED_UNITS": {bar(`{"tool":"list_campaigns"}`,
			`"category":"name","series":[{"label":"Sent","field":"sent"},{"label":"Rate","field":"read","divide_by":"sent"}]`)},
		"MIXED_CURRENCIES": {bar(`{"tool":"get_campaign_stats","label":"A","with":[{"name":"campaignId","value":"`+campaignA+`"}]},{"tool":"get_campaign_stats","label":"B"}`,
			`"unit":"money","currency_field":"currency","category":"$source","series":[{"label":"Cost","field":"cost"}]`)},
		"VALIDATION_ERROR": {
			`{"type":"pie3d","title":"T","sources":[{"tool":"list_campaigns"}],` + name + `}`,
			`{"type":"bar","title":"","sources":[{"tool":"list_campaigns"}],` + name + `}`,
			bar(`{"tool":"list_campaigns"}`, `"category":"name"`),
			`{"type":"donut","title":"T","limit":1,"sources":[{"tool":"list_campaigns"}],` + name + `}`,
		},
	} {
		for _, a := range args {
			p := Part{Type: PartTool, Name: toolChart, Args: json.RawMessage(a)}
			show(&p, sample())
			if p.State != StateError || p.View != nil || !strings.Contains(p.Result, `"`+want+`"`) {
				t.Errorf("%s: %s %s", want, p.State, p.Result)
			}
			if _, ok := partToAPI(p); ok {
				t.Errorf("%s: the member sees a refused chart", want)
			}
		}
	}
}

func TestChartLimits(t *testing.T) {
	items := make([]map[string]any, maxTableRows+1)
	for i := range items {
		items[i] = map[string]any{"n": "x", "v": i}
	}
	res := results{allowed: func(string) bool { return true }, parts: []Part{done("list_contacts", `{}`, asJSON(map[string]any{"data": items}))}}
	var de *displayError
	_, err := buildChart(json.RawMessage(`{"type":"line","title":"T","sources":[{"tool":"list_contacts"}],"category":"n","series":[{"label":"V","field":"v"}]}`), res)
	if !asDisplay(err, &de) || de.code != "TOO_MANY" {
		t.Errorf("categories: %v", err)
	}
	_, err = buildTable(json.RawMessage(`{"title":"T","sources":[{"tool":"list_contacts"}],"columns":[{"label":"V","field":"v","kind":"number"}]}`), res)
	if !asDisplay(err, &de) || de.code != "TOO_MANY" {
		t.Errorf("rows: %v", err)
	}
	_, err = buildChart(json.RawMessage(`{"type":"donut","title":"T","sources":[{"tool":"list_contacts"}],"category":"v","series":[{"label":"V","field":"v"}]}`), res)
	if !asDisplay(err, &de) || de.code != "TOO_MANY" {
		t.Errorf("slices: %v", err)
	}
}

func asDisplay(err error, to **displayError) bool {
	d, ok := err.(*displayError) //nolint:errorlint // never wrapped
	if ok {
		*to = d
	}
	return ok
}

func TestTableValuesAndLinks(t *testing.T) {
	got, err := buildTable(json.RawMessage(`{"title":"Kampanyalar","sources":[{"tool":"list_campaigns"}],"sort":"desc","sort_column":1,
		"columns":[{"label":"Ad","field":"name","kind":"text"},{"label":"Giden","field":"sent","kind":"number"},{"label":"Okuma","field":"read","divide_by":"sent","kind":"number"},{"label":"Tarih","field":"at","kind":"datetime"}],
		"link_to":"campaign","link_field":"id"}`), sample())
	if err != nil {
		t.Fatal(err)
	}
	if s := asJSON(got.Rows[0]); s != `{"cells":["Örnek B",200,0.15,"2026-12-02T09:00:00Z"],"href":"/campaigns/`+campaignB+`"}` {
		t.Errorf("first row: %s", s)
	}
	last := got.Rows[2]
	if last.Href != "" || last.Cells[1] != nil || last.Cells[3] != nil || !got.Partial || got.Columns[2].Kind != "ratio" {
		t.Errorf("last row: %s, %+v", asJSON(last), got.Columns)
	}
	// Only a record's id makes an address, never the model's or a
	// customer's words.
	for _, id := range []string{"https://evil.example", "../settings", "//evil.example", "", "javascript:alert(1)"} {
		for kind := range recordPages {
			if p := recordPage(kind, id); p != "" {
				t.Errorf("%s %q opens %s", kind, id, p)
			}
		}
	}
	if recordPage("extension", "welcome-pack") != "/market/welcome-pack" {
		t.Error("an extension has no page")
	}
}

// Older apps get the same as markdown, in which data cannot make a link, an
// image or a cell of its own.
func TestFallbackText(t *testing.T) {
	v, err := buildTable(json.RawMessage(`{"title":"T","sources":[{"tool":"list_campaigns"}],"columns":[{"label":"Ad","field":"name","kind":"text"},{"label":"Oran","field":"read","divide_by":"sent","kind":"ratio"}]}`), sample())
	if err != nil {
		t.Fatal(err)
	}
	md := (&View{Table: v}).fallback()
	if !strings.Contains(md, "| Örnek A | 45% |") || strings.Contains(md, "](") || strings.Contains(md, "<img") || strings.Contains(md, "://") {
		t.Errorf("markdown:\n%s", md)
	}
}

const twoOptions = `"options":[{"label":"Evet"},{"label":"Hayır","description":"Şimdi değil"}]`

func question(kind string, other bool) *Question {
	q, err := buildQuestion(json.RawMessage(`{"kind":"` + kind + `","question":"Devam?",` + twoOptions + `,"allow_other":` + asJSON(other) + `}`))
	if err != nil {
		panic(err)
	}
	return q
}

func TestQuestionAnswers(t *testing.T) {
	for _, c := range []struct {
		kind  string
		other bool
		a     Answer
		want  string // "" is refused
	}{
		{"single", false, Answer{OptionIDs: []string{"1"}}, "Evet"},
		{"buttons", false, Answer{OptionIDs: []string{"2"}}, "Hayır"},
		{"multiple", false, Answer{OptionIDs: []string{"2", "1"}}, "Evet, Hayır"},
		{"multiple", true, Answer{OptionIDs: []string{"1"}, Other: " Belki "}, "Evet, Belki"},
		{"single", true, Answer{Other: "Belki"}, "Belki"},
		{"single", false, Answer{OptionIDs: []string{"1", "2"}}, ""},
		{"single", true, Answer{OptionIDs: []string{"1"}, Other: "x"}, ""},
		{"single", false, Answer{Other: "Belki"}, ""},
		{"buttons", false, Answer{OptionIDs: []string{"9"}}, ""},
		{"multiple", true, Answer{}, ""},
		{"single", true, Answer{Other: strings.Repeat("x", maxOtherRunes+1)}, ""},
	} {
		q := question(c.kind, c.other)
		got, err := q.answer(c.a)
		if got != c.want || (err != nil) != (c.want == "") {
			t.Errorf("%+v: %q %v", c, got, err)
			continue
		}
		if err != nil {
			if q.State != QuestionOpen {
				t.Errorf("%+v: a refused answer locked the question", c)
			}
			continue
		}
		if q.State != QuestionAnswered {
			t.Errorf("%+v: %s", c, q.State)
		}
		if _, err := q.answer(c.a); err == nil {
			t.Errorf("%+v: answered twice", c)
		} else if e, ok := apperr.As(err); !ok || e.Code != "ASSISTANT_QUESTION_CLOSED" {
			t.Errorf("second answer: %v", err)
		}
	}
	for _, bad := range []string{`{"kind":"single","question":"?","options":[{"label":"a"}]}`, `{"kind":"x","question":"?",` + twoOptions + `}`,
		`{"kind":"single","question":"","options":[{"label":"a"},{"label":"b"}]}`, `{"kind":"single","question":"?","options":[{"label":"a"},{"label":"a"}]}`} {
		if _, err := buildQuestion(json.RawMessage(bad)); err == nil {
			t.Errorf("accepted %s", bad)
		}
	}
}

// The loop: a chart reads a call of the same chat and the run goes on; a
// question ends it.
func TestLoopShowsAndAsks(t *testing.T) {
	h, sess := newHarness(t, call("list_campaigns", `{}`),
		call(toolChart, `{"type":"bar","title":"T","sources":[{"tool":"list_campaigns"}],"category":"name","series":[{"label":"Sent","field":"sent"}]}`),
		call(toolQuestion, `{"kind":"buttons","question":"Devam?",`+twoOptions+`}`), answer("never"))
	h.tools.answers = map[string]string{"list_campaigns": sample().parts[2].Result}
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if m.Status != StatusComplete || m.Steps != 3 || len(m.Parts) != 3 || !asks(m.Parts) {
		t.Fatalf("message: %+v", m)
	}
	if got := h.names(); !slices.Equal(got, []string{"tool", "tool", "part", "part", "done"}) {
		t.Fatalf("events: %v", got)
	}
	if v := figures(m.Parts[1].View.Chart.Series[0]); v[0] != 100.0 {
		t.Fatalf("chart: %v", v)
	}
	api := msgToAPI(m)
	if api.Parts[1].Chart == nil || api.Parts[2].Question == nil || string(api.Parts[2].Question.State) != QuestionOpen {
		t.Fatalf("parts: %s", asJSON(api.Parts))
	}
	// Writing on closes the question.
	if !closeParts(m.Parts) || m.Parts[2].question().State != QuestionClosed || closeParts(m.Parts) {
		t.Fatalf("closed: %+v", m.Parts[2].question())
	}
}

// A question next to a change is refused: a choice never stands in for the
// approval card.
func TestQuestionNeverStandsBesideAnApproval(t *testing.T) {
	h, sess := newHarness(t, func(ai.Request) (ai.Result, error) {
		return ai.Result{Response: ai.Response{StopReason: ai.StopToolUse, ToolCalls: []ai.ToolCall{
			{ID: "q", Name: toolQuestion, Arguments: json.RawMessage(`{"kind":"buttons","question":"Onaylıyor musunuz?",` + twoOptions + `}`)},
			{ID: "w", Name: "create_contact", Arguments: json.RawMessage(`{"phone":"+905321110001"}`)}}}}, nil
	})
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if m.Status != StatusPendingApproval || asks(m.Parts) || m.Parts[0].State != StateError || m.Parts[1].State != StatePending || len(h.tools.calls) != 0 {
		t.Fatalf("message: %s", asJSON(m.Parts))
	}
}

// The display tools are the assistant's own: connected apps (MCP) never get
// them, and a member without tools can only be asked.
func TestDisplayToolsAreNotInTheCatalogue(t *testing.T) {
	h, sess := newHarness(t)
	for _, name := range []string{toolChart, toolTable, toolQuestion} {
		if _, ok := h.tools.cat.Tool(name); ok {
			t.Errorf("%s is an MCP tool", name)
		}
	}
	var offered []string
	for _, tool := range (&Service{}).offer(sess, nil, newMsg()) {
		offered = append(offered, tool.Name)
	}
	for _, name := range []string{toolChart, toolTable, toolQuestion} {
		if !slices.Contains(offered, name) {
			t.Errorf("%s is not offered", name)
		}
	}
	sess.tools = nil
	if only := (&Service{}).offer(sess, nil, newMsg()); len(only) != 1 || only[0].Name != toolQuestion {
		t.Errorf("without tools: %+v", only)
	}
}

// What a tool was given and what it answered never leave the server, but for
// the arguments of a call that waits for approval.
func TestRawArgumentsAndResultsStayOnTheServer(t *testing.T) {
	const secret = "SECRET-VALUE"
	args, result := json.RawMessage(`{"q":"`+secret+`","idempotency_key":"KEY-12345"}`), `{"data":[{"name":"`+secret+`"}],"total":7}`
	for _, state := range []string{StateRunning, StateDone, StateError, StateDenied, StateCancelled} {
		r := result
		if state == StateError {
			r = `{"error":{"code":"NOT_FOUND","message":"` + secret + `","details":["` + secret + `"]}}`
		}
		p := Part{Type: PartTool, ID: "c", Name: "search_contacts", Args: args, State: state, Result: r, Records: []Record{{"x", secret}}}
		m := &Msg{ID: uuid.New(), Role: "assistant", Parts: []Part{p}}
		for _, v := range []any{eventData(&p), eventData(map[string]any{"message": m}), msgToAPI(m)} {
			if s := asJSON(v); strings.Contains(s, secret) || strings.Contains(s, `"args"`) || strings.Contains(s, `"result"`) {
				t.Errorf("%s leaks: %s", state, s)
			}
		}
		out, _ := partToAPI(p)
		if state == StateDone && (out.Summary == nil || *out.Summary.Count != 7) {
			t.Errorf("summary: %+v", out.Summary)
		}
		if state == StateError && (out.Summary == nil || *out.Summary.Code != "NOT_FOUND") {
			t.Errorf("summary: %+v", out.Summary)
		}
	}
	p := Part{Type: PartTool, ID: "c", Name: "create_contact", Args: args, State: StatePending, Records: []Record{{"x", "Ayşe"}}}
	out, _ := partToAPI(p)
	if out.Args == nil || (*out.Args)["q"] != secret || out.Records == nil || (*out.Records)[0].Name != "Ayşe" || strings.Contains(asJSON(out), "KEY-12345") {
		t.Errorf("the card says nothing: %s", asJSON(out))
	}
	// The stored part and the model's copy keep everything.
	turn := turnMessages("assistant", []Part{{Type: PartTool, ID: "c", Name: "search_contacts", Args: args, State: StateDone, Result: result}}, 1000)
	if s := asJSON(turn); strings.Count(s, secret) != 2 {
		t.Errorf("the model lost the call: %s", s)
	}
}

// The card names the records behind the ids, read as the member.
func TestApprovalCardNamesTheRecords(t *testing.T) {
	const contact, member, unknown = "019a8c2e-4f1b-7a02-9c3d-5e7a10000001", "019a8c2e-4f1b-7a02-9c3d-5e7a10000002", "019a8c2e-4f1b-7a02-9c3d-5e7a10000003"
	h, sess := newHarness(t, call("assign_conversation", `{"conversationId":"`+contact+`","assignee_id":"`+member+`"}`))
	h.tools.answers = map[string]string{"get_conversation": `{"data":{"id":"` + contact + `","contact":{"name":"Ayşe Örnek","phone":"+905321110001"}}}`}
	h.members = map[string]string{member: "Mehmet"}
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if got := asJSON(m.Parts[0].Records); got != `[{"id":"`+contact+`","name":"Ayşe Örnek (+905321110001)"},{"id":"`+member+`","name":"Mehmet"}]` {
		t.Errorf("records: %s", got)
	}
	if !slices.Equal(h.tools.calls, []string{"get_conversation"}) || m.Parts[0].State != StatePending {
		t.Errorf("ran %v, %s", h.tools.calls, m.Parts[0].State)
	}
	// A record from a list; one the member cannot read stays an id.
	h, sess = newHarness(t, call("tag_contacts", `{"action":"add_tag","ids":["`+contact+`"],"tag_id":"`+unknown+`"}`))
	h.tools.answers = map[string]string{"list_tags": `{"data":[{"id":"` + unknown + `","name":"vip"}]}`}
	delete(sess.byName, "get_contact")
	m = newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if got := asJSON(m.Parts[0].Records); got != `[{"id":"`+unknown+`","name":"vip"}]` {
		t.Errorf("records: %s", got)
	}
}

// Sending an AI draft shows the whole text the customer will get, and moving
// a member's conversations names both members.
func TestApprovalCardShowsWhatIsSent(t *testing.T) {
	const conv, draft, from, to = "019a8c2e-4f1b-7a02-9c3d-5e7a10000001", "019a8c2e-4f1b-7a02-9c3d-5e7a10000002",
		"019a8c2e-4f1b-7a02-9c3d-5e7a10000003", "019a8c2e-4f1b-7a02-9c3d-5e7a10000004"
	text := "Merhaba,\nsiparişiniz yarın kargoda. " + strings.Repeat("Ayrıntı. ", 60) + "SON"
	h, sess := newHarness(t, call("accept_ai_draft", `{"conversationId":"`+conv+`","draftId":"`+draft+`"}`))
	h.tools.answers = map[string]string{"list_conversation_ai_drafts": `{"data":[{"id":"` + draft + `","body":` + asJSON(text) + `}]}`}
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if got := m.Parts[0].Records; !slices.Contains(got, Record{draft, text}) {
		t.Errorf("the draft's text: %s", asJSON(got))
	}
	h, sess = newHarness(t, call("hand_over_conversations", `{"from_user_id":"`+from+`","to":"member","assignee_id":"`+to+`"}`))
	h.members = map[string]string{from: "Mehmet", to: "Zeynep"}
	m = newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if got := m.Parts[0].Records; !slices.Contains(got, Record{from, "Mehmet"}) {
		t.Errorf("the members: %s", asJSON(got))
	}
}

// The fixed words of the changing tools' arguments, which the approval card
// says in the member's language: apps/web/src/lib/assistant-facts.test.ts
// reads the list and wants each of them in the panel and in the app.
// UPDATE_CARD_VALUES=1 writes it again.
func TestCardValuesArePinned(t *testing.T) {
	// Shown as they are: languages, date and time formats, the names of
	// webhook events, the sector, a job's queue; triggers have words of their own.
	asIs := []string{"content_language", "default_locale", "lang", "language", "date_format", "time_format", "event_types", "industry", "trigger_type", "queue"}
	h, _ := newHarness(t)
	seen := map[string]bool{}
	var walk func(name string, v any)
	walk = func(name string, v any) {
		switch x := v.(type) {
		case map[string]any:
			if list, ok := x["enum"].([]any); ok && !slices.Contains(asIs, name) {
				for _, e := range list {
					if w, ok := e.(string); ok {
						seen[name+" "+w] = true
					}
				}
			}
			for k, e := range x {
				if props, ok := e.(map[string]any); ok && k == "properties" {
					for p, s := range props {
						walk(p, s)
					}
					continue
				}
				walk(name, e)
			}
		case []any:
			for _, e := range x {
				walk(name, e)
			}
		}
	}
	for _, tool := range h.tools.cat.Tools() {
		if tool.ChangesNothing() {
			continue
		}
		var schema any
		if err := json.Unmarshal(tool.Schema(), &schema); err != nil {
			t.Fatal(err)
		}
		walk("", schema)
	}
	got := strings.Join(slices.Sorted(maps.Keys(seen)), "\n") + "\n"
	const file = "testdata/card_values.txt"
	if os.Getenv("UPDATE_CARD_VALUES") != "" {
		if err := os.WriteFile(file, []byte(got), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if got != string(want) {
		t.Error("the changing tools take other words now: run this test with UPDATE_CARD_VALUES=1 and give the new ones a name in the panel and the app")
	}
}

// Every id a changing tool takes can be named on its card, or stands here
// with why not. A new one needs a reader.
func TestCardNamesEveryID(t *testing.T) {
	unnamed := map[string]string{
		"message":       "a message has no name; the conversation is named",
		"recipient":     "the campaign is named, and the reaction can be changed again",
		"delivery":      "a webhook delivery has no name",
		"entry":         "a log entry has no name; its extension is named",
		"connection":    "a connection of a connected system; its action is named",
		"provider":      "the platform's AI key; it has no name members see",
		"wording":       "a wording of a joined question; the question is named",
		"job":           "a failed job has no name; its queue is named",
		"attachment":    "a file uploaded to the ticket just before",
		"iflastmessage": "guards against a newer message; it changes nothing",
	}
	h, _ := newHarness(t)
	var walk func(name string, v any, found func(string))
	walk = func(name string, v any, found func(string)) {
		switch x := v.(type) {
		case map[string]any:
			if x["format"] == "uuid" {
				found(name)
			}
			for k, e := range x {
				if props, ok := e.(map[string]any); ok && k == "properties" {
					for p, s := range props {
						walk(p, s, found)
					}
					continue
				}
				walk(name, e, found)
			}
		case []any:
			for _, e := range x {
				walk(name, e, found)
			}
		}
	}
	seen := 0
	for _, tool := range h.tools.cat.Tools() {
		if tool.ChangesNothing() {
			continue
		}
		var schema any
		if err := json.Unmarshal(tool.Schema(), &schema); err != nil {
			t.Fatal(err)
		}
		walk("", schema, func(arg string) {
			seen++
			args := map[string]any{arg: "019a8c2e-4f1b-7a02-9c3d-5e7a10000001"}
			refs := recordRefs(tool, args)
			if len(refs) != 1 {
				t.Fatalf("%s %s: %v", tool.Name, arg, refs)
			}
			_, reader := recordReaders[refs[0].key]
			if !reader && !slices.Contains(memberKeys, refs[0].key) && unnamed[refs[0].key] == "" && tool.Name != "assign_campaign_labels" {
				t.Errorf("%s: %s (%s) stays an id on the card", tool.Name, arg, refs[0].key)
			}
		})
	}
	if seen < 80 {
		t.Errorf("only %d ids found", seen)
	}
}

// Every reader is a tool that only reads, with the argument it is given.
func TestRecordReadersMatchTheCatalogue(t *testing.T) {
	h, _ := newHarness(t)
	for key, r := range recordReaders {
		tool, ok := h.tools.cat.Tool(r.Tool)
		if !ok || !tool.ReadOnly() {
			t.Errorf("%s: %s is no read tool", key, r.Tool)
			continue
		}
		if r.Arg != "" && !slices.Contains(tool.PathParams(), r.Arg) {
			t.Errorf("%s: %s takes %v, not %s", key, r.Tool, tool.PathParams(), r.Arg)
		}
	}
}

// The card of a call that reaches many people carries their number, and the
// assistant's own housekeeping is no step anybody sees.
func TestCardCountsPeople(t *testing.T) {
	n := int64(480)
	out, ok := partToAPI(Part{Type: PartTool, ID: "c", Name: "cancel_campaign", State: StatePending, People: &mcp.People{Count: &n}})
	if !ok || out.People == nil || out.People.Count == nil || *out.People.Count != 480 {
		t.Errorf("%+v", out.People)
	}
	for _, name := range []string{toolOpenTools, toolReadMore} {
		if _, ok := partToAPI(Part{Type: PartTool, ID: "o", Name: name, State: StateDone, Result: `{"data":[]}`}); ok {
			t.Errorf("%s is shown as a step", name)
		}
	}
	h, sess := newHarness(t, call(toolOpenTools, `{"areas":["webhooks"]}`), answer("done"))
	if err := h.svc.loop(context.Background(), sess, newMsg(), h.emit); err != nil {
		t.Fatal(err)
	}
	if slices.Contains(h.names(), "tool") {
		t.Errorf("events %v", h.names())
	}
}

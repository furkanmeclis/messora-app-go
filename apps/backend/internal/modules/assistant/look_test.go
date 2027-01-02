package assistant

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func ptrTo[T any](v T) *T { return &v }

func TestParseLook(t *testing.T) {
	long := strings.Repeat("ş", 60)
	raw, _ := json.Marshal(map[string]any{"icon": "rocket", "color": "red",
		"names": []string{` "Aralık  siparişleri". `, "aralık siparişleri", "", "x", long, "Two", "Three", "Four", "Five"}})
	l, err := parseLook(raw)
	if err != nil {
		t.Fatal(err)
	}
	if l.Icon != "idea" || l.Color != Colors["indigo"] {
		t.Errorf("unknown icon and colour became %q and %q", l.Icon, l.Color)
	}
	if len(l.Names) != suggestedNames || l.Names[0] != "Aralık siparişleri" || len([]rune(l.Names[1])) != suggestedNameLen || l.Names[2] != "Two" {
		t.Errorf("names = %q", l.Names)
	}
	if _, err := parseLook(json.RawMessage(`no`)); err == nil {
		t.Error("an answer that is no JSON passed")
	}
}

func TestLookText(t *testing.T) {
	ask := &Msg{Role: "user", Parts: []Part{{Type: PartText, Text: "Siparişleri\n listele"}}}
	if got := lookText([]*Msg{ask, {Role: "assistant"}}); got != "" {
		t.Errorf("a chat without an answer has a text: %q", got)
	}
	got := lookText([]*Msg{ask, {Role: "assistant", Parts: []Part{{Type: PartTool, Name: "search", Result: "secret result"}, {Type: PartText, Text: strings.Repeat("a", 900)}}}})
	if !strings.HasPrefix(got, "Member: Siparişleri listele\nAssistant: aaa") || strings.Contains(got, "secret") || len([]rune(got)) > 700 {
		t.Errorf("text = %q", got)
	}
}

// What the member chose by hand wins over what Ora suggests.
func TestThreadLook(t *testing.T) {
	look, _ := json.Marshal(Look{Icon: "bag", Color: "#0f766e", Names: []string{"Orders"}})
	plain := threadToAPI(db.AssistantThread{})
	if plain.Icon != nil || plain.Color != nil || *plain.LookManual || plain.Suggestion != nil {
		t.Errorf("a new chat has a look: %+v", plain)
	}
	ora := threadToAPI(db.AssistantThread{Look: look})
	if *ora.Icon != "bag" || *ora.Color != "#0f766e" || *ora.LookManual || !slices.Equal(ora.Suggestion.Names, []string{"Orders"}) {
		t.Errorf("Ora's look = %+v", ora)
	}
	own := threadToAPI(db.AssistantThread{Look: look, Icon: ptrTo("star")})
	if *own.Icon != "star" || *own.Color != "#0f766e" || !*own.LookManual {
		t.Errorf("the member's look = %+v", own)
	}
}

// The spec, the model's choices and the server's list are one list.
func TestIconsOfTheSpec(t *testing.T) {
	for _, i := range Icons {
		if !api.AssistantThreadIcon(i).Valid() {
			t.Errorf("icon %q is not in the spec", i)
		}
	}
	if len(Icons) != 16 || len(Colors) != 8 {
		t.Errorf("%d icons, %d colours", len(Icons), len(Colors))
	}
}

func TestSubjectOf(t *testing.T) {
	part := func(name, args string, records ...Record) Part {
		return Part{Type: PartTool, Name: name, Args: json.RawMessage(args), Records: records}
	}
	for want, p := range map[string]Part{
		"Ayşe Örnek":    part("create_contact", `{"name":"Ayşe  Örnek","group_id":"g"}`, Record{"g", "Toptan"}),
		"Yeni yıl":      part("schedule_campaign", `{"campaignId":"c"}`, Record{"c", "Yeni yıl"}),
		"Eski ad":       part("update_group", `{"groupId":"g","name":"Yeni ad"}`, Record{"g", "Eski ad"}),
		"+905550000000": part("send_message", `{"to":"+905550000000"}`),
		"":              part("tag_contacts", `{"ids":["a","b"],"tag_name":"vip"}`, Record{"a", "Ali Örnek"}),
	} {
		if got := subjectOf(p); got != want {
			t.Errorf("%s: %q, not %q", p.Name, got, want)
		}
	}
}

func TestQuestionIcons(t *testing.T) {
	q, err := buildQuestion(json.RawMessage(`{"kind":"single","question":"Kime?","options":[{"label":"A","icon":"tag"},{"label":"B","icon":"rocket"}]}`))
	if err != nil || q.Options[0].Icon != "tag" || q.Options[1].Icon != "" {
		t.Errorf("options = %+v, %v", q, err)
	}
}

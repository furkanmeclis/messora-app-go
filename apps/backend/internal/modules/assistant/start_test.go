package assistant

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestStartItems(t *testing.T) {
	newest, older := uuid.New(), uuid.New()
	call := encodeParts([]Part{
		{Type: PartText, Text: "Hazırladım."},
		{Type: PartTool, Name: "create_contact", State: StatePending, Args: json.RawMessage(`{"name":"  Ayşe \n Örnek ","phone":"+905550000001"}`)},
	})
	got := startItems([]db.OpenItemsRow{
		{Kind: "approval", ID: uuid.New(), ThreadID: newest, Name: "Yeni kişi", Parts: call},
		{Kind: "question", ID: older, Name: "Ece Deneme", Parts: []byte("[]")},
		{Kind: "approval", ID: uuid.New(), ThreadID: older, Name: "Eski", Parts: []byte("[]")},
	})
	if len(got) != 2 || got[0].Kind != "question" || got[1].Kind != "approval" {
		t.Fatalf("kinds: %+v", got)
	}
	if q := got[0]; q.Name != "Ece Deneme" || q.Thread != nil || q.Link != "/assistant?question="+older.String() {
		t.Errorf("question: %+v", q)
	}
	if a := got[1]; a.Count != 2 || a.Tool != "create_contact" || a.Name != "Ayşe Örnek" || a.Thread == nil || *a.Thread != newest {
		t.Errorf("approval: %+v", a)
	}
	if startItems(nil) == nil {
		t.Error("nothing open must be an empty list")
	}
}

func TestWaitsFor(t *testing.T) {
	for name, c := range map[string]struct {
		part        Part
		tool, about string
	}{
		"its title":  {Part{Name: "create_campaign", Args: json.RawMessage(`{"title":"Ocak"}`)}, "create_campaign", "Ocak"},
		"its record": {Part{Name: "schedule_campaign", Args: json.RawMessage(`{"id":"x"}`), Records: []Record{{ID: "x", Name: "Yılbaşı"}}}, "schedule_campaign", "Yılbaşı"},
		"the chat":   {Part{Name: "send_message", Args: json.RawMessage(`{"text":"Merhaba"}`)}, "send_message", "Sohbet"},
	} {
		c.part.Type, c.part.State = PartTool, StatePending
		if tool, about := waitsFor([]Part{c.part}, "Sohbet"); tool != c.tool || about != c.about {
			t.Errorf("%s: %q %q", name, tool, about)
		}
	}
}

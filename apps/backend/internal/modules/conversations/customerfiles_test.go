package conversations

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

func ptrTo[T any](v T) *T { return &v }

// What the AI may not decide on, or did not read, goes to a person whatever
// the model answered.
func TestFilesDecide(t *testing.T) {
	sure := ai.Reply{Reply: "Ödemeniz onaylandı.", Confidence: 1, Intent: "question", FileKind: "other", FileUnderstood: true, Actions: []string{"add_tag"}}
	with := func(change func(r *ai.Reply)) ai.Reply {
		r := sure
		change(&r)
		return r
	}
	read := &customerFile{answered: true, read: true}
	for name, c := range map[string]struct {
		reply  ai.Reply
		file   *customerFile
		text   string
		ask    bool
		reason Reason
		detail string
	}{
		"read":            {reply: sure, file: read},
		"receipt":         {reply: with(func(r *ai.Reply) { r.FileKind = "payment_receipt" }), file: read, reason: ReasonCriticalIntent, detail: detailSensitive},
		"identity":        {reply: with(func(r *ai.Reply) { r.FileKind = "identity_document" }), file: read, reason: ReasonCriticalIntent, detail: detailSensitive},
		"health":          {reply: with(func(r *ai.Reply) { r.FileKind = "health_document" }), file: read, reason: ReasonCriticalIntent, detail: detailSensitive},
		"not understood":  {reply: with(func(r *ai.Reply) { r.FileUnderstood = false }), file: read, reason: ReasonNoAnswer, detail: detailFileNotRead},
		"not read":        {reply: sure, file: &customerFile{answered: true}, reason: ReasonNoAnswer, detail: detailFileNotRead},
		"an earlier file": {reply: with(func(r *ai.Reply) { r.FileUnderstood, r.FileKind = false, "none" }), file: &customerFile{}},
		"no file":         {reply: with(func(r *ai.Reply) { r.FileUnderstood, r.FileKind = false, "" })},
		"asks back":       {reply: with(func(r *ai.Reply) { r.FileUnderstood, r.AskingBack = false, true }), file: &customerFile{answered: true}, ask: true},
		"asks for a person": {reply: with(func(r *ai.Reply) { r.FileKind = "payment_receipt" }), file: read, text: "temsilciye bağlayın",
			reason: ReasonCustomerRequest},
	} {
		p := ai.Profile{AllowedActions: []string{"add_tag"}, HandoffOptions: &ai.HandoffOptions{AskFirst: c.ask}}
		tn := &turn{profile: &p, msgs: []db.Message{{Direction: "inbound", Body: c.text}}}
		if c.file != nil {
			tn.files = map[uuid.UUID]*customerFile{uuid.New(): c.file}
		}
		d := tn.decide(c.reply, false)
		if d.Escalate != (c.reason != "") || d.Reason != c.reason || d.Detail != c.detail && c.detail != "" {
			t.Errorf("%s: %+v", name, d)
		}
		if d.Escalate && len(d.Actions) > 0 {
			t.Errorf("%s: actions %v run", name, d.Actions)
		}
	}
}

func TestTurnWithFiles(t *testing.T) {
	id, other := uuid.New(), uuid.New()
	in := TurnInput{Profile: ai.Profile{ReadFiles: ptrTo(true)}, Lang: ai.LangTR, Messages: []db.Message{
		{ID: id, Direction: "inbound", Type: "document", Body: "liste"}, {ID: other, Direction: "inbound", Type: "image"}},
		Files: map[uuid.UUID]*customerFile{id: {text: `[JSON] {"data":[]}`}, other: {text: "[picture]", picture: &ai.Image{MIME: "image/jpeg"}}}}
	req := BuildTurn(in)
	if !strings.Contains(req.System, "Files from the customer") || !strings.Contains(req.Messages[0].Text, `[document] liste`+"\n"+`[JSON]`) || len(req.Messages[1].Images) != 1 {
		t.Errorf("request %+v", req)
	}
	if _, ok := req.Output.Schema["properties"].(map[string]any)["file_kind"]; !ok {
		t.Error("the model is not asked what the file is")
	}
	in.Files = nil
	req = BuildTurn(in)
	if _, ok := req.Output.Schema["properties"].(map[string]any)["file_kind"]; ok || strings.Contains(req.System, "Files from the customer") || req.Messages[0].Text != "[document] liste" {
		t.Error("a turn without files changed")
	}
}

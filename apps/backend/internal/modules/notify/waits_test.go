package notify

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Every kind of wait has a list to open and words for one and for many
// customers in every language.
func TestWaitKinds(t *testing.T) {
	for _, k := range WaitKinds {
		if waitLinks[k] == "" || gatheringKinds[k] == "" {
			t.Errorf("%s: link %q, group %q", k, waitLinks[k], gatheringKinds[k])
		}
		for _, l := range Languages {
			one, _ := byKind[k].Render(l, map[string]string{"contact": "Ayşe"}, 1)
			many, _ := byKind[k].Render(l, nil, 12)
			if !strings.Contains(one, "Ayşe") || !strings.Contains(many, "12") {
				t.Errorf("%s %s: %q / %q", k, l, one, many)
			}
		}
	}
}

func TestWaitingPushWithoutPreviews(t *testing.T) {
	n := db.Notification{Kind: string(ConversationAIHandoff), GroupKey: "handed_over", Count: 12, Title: "12 müşteri ekip bekliyor"}
	if title, body := withoutNames(n, "tr-TR", "Messora", "Yeni bir bildiriminiz var"); title != "Messora" || body != "12 müşteri ekip bekliyor" {
		t.Fatalf("many: %q %q", title, body)
	}
	n.Count, n.Title = 1, "Ayşe ekip bekliyor"
	if _, body := withoutNames(n, "tr", "Messora", "x"); strings.Contains(body, "Ayşe") || body != "Bir müşteri yanıt bekliyor" {
		t.Fatalf("one: %q", body)
	}
	other := db.Notification{Kind: string(ConversationMessage), GroupKey: "id", Count: 3}
	if _, body := withoutNames(other, "tr", "Messora", "x"); body != "x" {
		t.Fatalf("another kind: %q", body)
	}
	for _, l := range Languages {
		if !strings.Contains(waitingLine(l, 7), "7") || waitingLine(l, 1) == "" {
			t.Errorf("%s: %q", l, waitingLine(l, 7))
		}
	}
}

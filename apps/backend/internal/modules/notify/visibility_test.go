package notify

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestPushWithoutAccessIsNeutral(t *testing.T) {
	conv := uuid.New()
	n := db.Notification{UserID: uuid.New(), Title: "Yeni mesaj: Ayşe", Body: "Siparişim nerede?", Link: "/inbox?c=" + conv.String(),
		Data: []byte(`{"conversation_id":"` + conv.String() + `"}`)}
	s := &Service{}
	var asked uuid.UUID
	s.SetConversationCheck(func(_ context.Context, user, id uuid.UUID) (bool, error) {
		asked = id
		return false, nil
	})
	title, body, path, err := s.pushLine(context.Background(), n, "tr", true)
	if err != nil {
		t.Fatal(err)
	}
	wt, wb := neutral("tr")
	if title != wt || body != wb || path != "/inbox" || asked != conv {
		t.Fatalf("got %q %q %q (asked %s)", title, body, path, asked)
	}

	s.SetConversationCheck(func(context.Context, uuid.UUID, uuid.UUID) (bool, error) { return true, nil })
	if title, body, path, _ = s.pushLine(context.Background(), n, "tr", true); title != n.Title || body != n.Body || path != n.Link {
		t.Fatalf("with access: %q %q %q", title, body, path)
	}
	if title, _, path, _ = s.pushLine(context.Background(), n, "tr", false); title != wt || path != n.Link {
		t.Fatalf("previews off keeps the link: %q %q", title, path)
	}
	other := db.Notification{Title: "Kampanya tamamlandı", Body: "3 alıcı", Link: "/campaigns/x"}
	if title, _, path, _ = s.pushLine(context.Background(), other, "tr", true); title != other.Title || path != other.Link {
		t.Fatal("no conversation: not checked")
	}
}

func TestNeutralSixLanguages(t *testing.T) {
	seen := map[string]bool{}
	for _, l := range []string{"tr", "en", "de", "es", "fr", "it"} {
		_, b := neutral(l)
		if seen[b] {
			t.Fatalf("%s repeats %q", l, b)
		}
		seen[b] = true
	}
}

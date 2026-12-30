package easytrade

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

func TestSignature(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	body := []byte(`{"id":"x"}`)
	good := Sign("secret", now, body)
	for name, c := range map[string]struct {
		secret, header string
		body           []byte
		now            time.Time
		want           bool
	}{
		"good":             {"secret", good, body, now, true},
		"within 5 minutes": {"secret", good, body, now.Add(5 * time.Minute), true},
		"late":             {"secret", good, body, now.Add(5*time.Minute + time.Second), false},
		"from the future":  {"secret", good, body, now.Add(-6 * time.Minute), false},
		"another secret":   {"other", good, body, now, false},
		"no secret":        {"", Sign("", now, body), body, now, false},
		"another body":     {"secret", good, []byte(`{}`), now, false},
		"no header":        {"secret", "", body, now, false},
		"no signature":     {"secret", "t=1800000000", body, now, false},
		"second signature": {"secret", good + ",v1=" + "00", body, now, true},
	} {
		if got := verify(c.secret, c.header, c.body, c.now); got != c.want {
			t.Errorf("%s: %v", name, got)
		}
	}
}

func TestRequests(t *testing.T) {
	loc, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 30, 9, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		action string
		params map[string]string
		want   string // "" = refused
	}{
		{"add_note", map[string]string{"text": "Merhaba"}, `POST /notes {"text":"Merhaba"}`},
		{"add_note", nil, ""},
		{"create_task", map[string]string{"title": "Ara", "due_at": "31.12.2026 14:30"}, `POST /tasks {"due_at":"2026-12-31T11:30:00Z","title":"Ara"}`},
		{"create_task", map[string]string{"title": "Ara", "due_at": "2026-12-31"}, `POST /tasks {"due_at":"2026-12-31T06:00:00Z","title":"Ara"}`},
		{"create_task", map[string]string{"title": "Ara", "due_at": "yarın"}, ""},
		{"add_meeting", map[string]string{"follow_up_at": "2026-12-31T14:30", "call_outcome": "call_later"}, `POST /meetings {"call_outcome":"call_later","follow_up_at":"2026-12-31T11:30:00Z"}`},
		{"add_meeting", nil, ""},
		{"change_stage", map[string]string{"stage": "won"}, `POST /meetings {"stage":"won"}`},
		{"change_stage", map[string]string{"note": "x"}, ""},
		{"change_status", map[string]string{"status": "inactive"}, `PATCH  {"status":"inactive"}`},
		{"update_info", map[string]string{"name": "A"}, `PATCH  {"name":"A"}`},
		{"update_info", nil, ""},
		{"opt_out", nil, `PUT /messaging-consent {"at":"2026-12-30T09:00:00Z","marketing":"denied"}`},
		{"request_transfer", map[string]string{"representative_id": "8", "reason": "izin"}, `POST /transfer-requests {"reason":"izin","representative_id":"8"}`},
		{"request_transfer", map[string]string{"reason": "izin"}, ""},
		{"delete_customer", nil, ""},
	} {
		method, path, body, err := request(c.action, c.params, loc, now)
		got := ""
		if err == nil {
			raw, _ := json.Marshal(body)
			got = method + " " + path + " " + string(raw)
		} else if sdk.CodeOf(err) != sdk.CodeInvalid {
			t.Errorf("%s: %v", c.action, err)
		}
		if got != c.want {
			t.Errorf("%s %v: %q, want %q", c.action, c.params, got, c.want)
		}
	}
}

func TestCustomerReadsBothForms(t *testing.T) {
	var c customer
	if err := json.Unmarshal([]byte(`{"id":"1","name":"Ayşe Nur Yılmaz","phone":null,"source":{"value":"web","label":"Web sitesi"},"sector":"Perakende",
		"stage":{"value":"new","label":"Yeni"},"representative":null,"last_sale":{"id":"5","total":1250.5,"currency":"TRY","at":null},"open_tasks":0}`), &c); err != nil {
		t.Fatal(err)
	}
	card := c.full()
	if c.firstName() != "Ayşe" || c.Source != "Web sitesi" || c.Sector != "Perakende" || c.Phone != "" || card["stage"].Label != "Yeni" ||
		card["last_sale"].Value != "1250.5" || card["open_tasks"].Value != "0" {
		t.Fatalf("%+v %+v", c, card)
	}
	if _, ok := card["representative"]; ok {
		t.Fatal("an empty field is on the card")
	}
	if err := json.Unmarshal([]byte(`{"id":"1","last_sale":{"total":"çok"}}`), &c); err == nil {
		t.Fatal("an amount that is no number was read")
	}
}

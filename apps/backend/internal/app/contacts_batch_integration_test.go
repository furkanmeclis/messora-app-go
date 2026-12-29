//go:build integration

package app

import (
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

func (h *harness) batch(key string, body map[string]any) (map[string]any, []map[string]any) {
	h.t.Helper()
	r := h.as(key, "POST", "/contacts/batch", body)
	h.expect(r, 200, "")
	var rows []map[string]any
	for _, x := range r.data()["results"].([]any) {
		rows = append(rows, x.(map[string]any))
	}
	return r.data(), rows
}

func wantBatch(t *testing.T, d map[string]any, created, updated, unchanged, duplicates, failed int) {
	t.Helper()
	got := fmt.Sprint(d["created"], d["updated"], d["unchanged"], d["duplicates"], d["failed"])
	if want := fmt.Sprint(created, updated, unchanged, duplicates, failed); got != want {
		t.Fatalf("created updated unchanged duplicates failed: %s, want %s\n%v", got, want, d["results"])
	}
}

func rowErr(row map[string]any) string {
	e, _ := row["error"].(map[string]any)
	if e == nil {
		return ""
	}
	return fmt.Sprint(e["code"], " ", e["field"])
}

type batchRows = []map[string]any

func TestContactBatch(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.allowLocalReceivers()
	h.createEndpoint(owner, newHookReceiver(t), "contact.created", "contact.updated", "contact.opted_in", "contact.opted_out")
	key := h.apiKey(owner, "contacts.create", "contacts.update")
	r := h.as(key, "POST", "/groups", map[string]any{"name": "CRM list"})
	h.expect(r, 201, "")
	group := r.data()["id"].(string)
	h.want(1, "SELECT count(*) FROM audit_logs WHERE action = 'contact_group.create' AND actor_type = 'api_key' AND entity_id = $1", group)
	h.expect(h.as(key, "POST", "/groups", map[string]any{"name": "crm LIST"}), 409, "GROUP_EXISTS")
	h.expect(h.as(h.apiKey(owner, "contacts.create"), "POST", "/groups", map[string]any{"name": "Other"}), 403, "")

	// Somebody who refused, somebody complete, and somebody in the trash.
	add := func(body map[string]any) string { return h.created(owner, "/api/v1/contacts", body) }
	refused := add(map[string]any{"phone": "+905550000001", "name": "Refused"})
	h.exec("UPDATE contacts SET marketing_consent = 'opted_out', service_consent = 'opted_out', opted_out_at = now() WHERE id = $1", refused)
	full := add(map[string]any{"phone": "+905550000002", "name": "Full", "email": "full@example.com", "var1": "Gold",
		"attributes": map[string]any{"city": "Ankara", "plan": "a"}, "tags": []string{"old"}})
	trashed := add(map[string]any{"phone": "+905550000003", "name": "Back", "attributes": map[string]any{"city": "Izmir"}, "tags": []string{"kept"}})
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + trashed, token: owner}), 204, "")
	h.exec("DELETE FROM outgoing_webhook_events")

	body := map[string]any{"group_id": group, "contacts": batchRows{
		{"phone": "0555 000 00 01", "name": "Refused now"},
		{"phone": "+905550000002", "name": "", "email": nil, "attributes": map[string]any{"plan": "b", "city": ""}, "tags": []string{"new"}},
		{"phone": "+905550000003", "name": "Back again"},
		{"phone": "+905550000004", "name": "New", "email": "new@example.com", "attributes": map[string]any{"no": "7"}, "tags": []string{"new", "NEW"}},
		{"phone": "12", "name": "Wrong"},
		{"name": "No phone"},
		{"phone": "+905550000005", "email": "not an address"},
		{"phone": "+90 555 000 00 04", "name": "Newer", "tags": []string{"second"}},
		{"phone": "+905550000006", "name": strings.Repeat("x", 201)},
		{"phone": "+905550000007", "name": "a\x00b"},
		{"phone": "+905550000008", "tags": []string{" "}},
	}}
	d, rs := h.batch(key, body)
	wantBatch(t, d, 2, 2, 0, 1, 6)
	if d["group_added"] != 4.0 {
		t.Fatalf("group_added %v", d["group_added"])
	}
	for i, want := range map[int]string{0: "updated", 1: "updated", 2: "created", 3: "created", 7: "created", 4: "error", 10: "error"} {
		if rs[i]["status"] != want || rs[i]["index"] != float64(i) || (rs[i]["contact_id"] == nil) != (want == "error") {
			t.Errorf("row %d: %v, want %s", i, rs[i], want)
		}
	}
	for i, want := range map[int]string{4: "VALIDATION_ERROR phone", 5: "VALIDATION_ERROR phone", 6: "VALIDATION_ERROR email", 8: "VALIDATION_ERROR name",
		9: "VALIDATION_ERROR <nil>", 10: "VALIDATION_ERROR tags"} {
		if got := rowErr(rs[i]); got != want {
			t.Errorf("row %d: %s, want %s", i, got, want)
		}
	}
	if rs[0]["contact_id"] != refused || rs[1]["contact_id"] != full || rs[2]["contact_id"] != trashed || rs[7]["contact_id"] != rs[3]["contact_id"] ||
		rs[7]["duplicate_of"] != 3.0 || rs[3]["duplicate_of"] != nil || rs[0]["phone"] != "+905550000001" {
		t.Fatalf("rows: %v", rs)
	}
	// Consent is as it was; what a row does not say stays.
	h.want(1, "SELECT count(*) FROM contacts WHERE id = $1 AND name = 'Refused now' AND marketing_consent = 'opted_out' AND service_consent = 'opted_out' AND opted_out_at IS NOT NULL", refused)
	h.want(1, `SELECT count(*) FROM contacts WHERE id = $1 AND name = 'Full' AND email = 'full@example.com' AND var1 = 'Gold' AND attributes = '{"city": "Ankara", "plan": "b"}'`, full)
	h.want(2, "SELECT count(*) FROM contact_tags WHERE contact_id = $1", full)
	h.want(1, `SELECT count(*) FROM contacts WHERE id = $1 AND name = 'Back again' AND attributes = '{"city": "Izmir"}' AND deleted_at IS NULL`, trashed)
	h.want(1, "SELECT count(*) FROM contact_tags WHERE contact_id = $1", trashed)
	h.want(1, `SELECT count(*) FROM contacts WHERE id = $1 AND name = 'Newer' AND email = 'new@example.com' AND source = 'api' AND counted
		AND marketing_consent = 'unknown' AND service_consent = 'unknown'`, rs[3]["contact_id"])
	h.want(2, "SELECT count(*) FROM contact_tags WHERE contact_id = $1", rs[3]["contact_id"])
	h.want(0, "SELECT count(*) FROM consent_events")
	h.want(4, "SELECT count(*) FROM contact_group_members WHERE group_id = $1", group)
	h.want(4, "SELECT count(*) FROM contacts WHERE phone_e164 LIKE '+90555000000%'")
	h.want(2, "SELECT count(*) FROM outgoing_webhook_events WHERE type = 'contact.created'")
	h.want(2, "SELECT count(*) FROM outgoing_webhook_events WHERE type = 'contact.updated'")
	h.want(1, "SELECT count(*) FROM audit_logs WHERE action = 'contact.create' AND actor_type = 'api_key'")
	h.want(2, "SELECT count(*) FROM audit_logs WHERE action = 'contact.update' AND actor_type = 'api_key'")
	h.want(1, "SELECT count(*) FROM contact_field_sources WHERE contact_id = $1 AND field = 'attr:plan' AND source = 'api'", full)

	// The same again changes nothing and says so.
	h.exec("DELETE FROM outgoing_webhook_events")
	d, _ = h.batch(key, body)
	wantBatch(t, d, 0, 0, 4, 1, 6)
	if d["group_added"] != 0.0 {
		t.Fatalf("group_added %v", d["group_added"])
	}
	h.want(0, "SELECT count(*) FROM outgoing_webhook_events")

	// Repeated with an Idempotency-Key: the first answer, nothing done twice.
	once := func(name string) resp {
		return h.do(call{method: "POST", path: "/api/v1/contacts/batch", token: key, noBFF: true, headers: map[string]string{"Idempotency-Key": "batch-0001"},
			body: map[string]any{"contacts": batchRows{{"phone": "+905551000001", "name": name}}}})
	}
	first, again := once("One"), once("One")
	h.expect(first, 200, "")
	h.expect(again, 200, "")
	if string(again.raw) != string(first.raw) || !strings.Contains(string(again.raw), `"created"`) {
		t.Fatalf("replayed %s, first %s", again.raw, first.raw)
	}
	h.expect(once("Two"), 409, "IDEMPOTENCY_KEY_REUSED")

	// The request as a whole.
	for name, body := range map[string]map[string]any{
		"empty":         {"contacts": batchRows{}},
		"consent":       {"contacts": batchRows{{"phone": "+905551000002", "marketing_consent": "opted_in"}}},
		"unknown group": {"group_id": uuid.NewString(), "contacts": batchRows{{"phone": "+905551000002"}}},
	} {
		if r := h.as(key, "POST", "/contacts/batch", body); r.status != 422 {
			t.Errorf("%s: %d %s", name, r.status, r.raw)
		}
	}
	h.want(0, "SELECT count(*) FROM contacts WHERE phone_e164 = '+905551000002'")

	// contacts.create alone adds, but changes nobody and no group.
	adder := h.apiKey(owner, "contacts.create")
	d, rs = h.batch(adder, map[string]any{"contacts": batchRows{{"phone": "+905551000003"}, {"phone": "+905550000002", "name": "Changed"}}})
	wantBatch(t, d, 1, 0, 0, 0, 1)
	if rowErr(rs[1]) != "CONTACT_EXISTS <nil>" {
		t.Fatalf("row: %v", rs[1])
	}
	h.expect(h.as(adder, "POST", "/contacts/batch", map[string]any{"group_id": group, "contacts": batchRows{{"phone": "+905551000004"}}}), 403, "FORBIDDEN")
	h.expect(h.as(h.apiKey(owner, "contacts.update"), "POST", "/contacts/batch", map[string]any{"contacts": batchRows{{"phone": "+905551000004"}}}), 403, "FORBIDDEN")

	// At most 50 own fields, with those the contact had.
	attrs := map[string]any{}
	for i := range 49 {
		attrs[fmt.Sprintf("k%d", i)] = "v"
	}
	d, rs = h.batch(key, map[string]any{"contacts": batchRows{{"phone": "+905550000002", "name": "Full 2", "attributes": attrs},
		{"phone": "+905551000005", "attributes": attrs}, {"phone": "+905551000005", "attributes": map[string]any{"x": "1", "y": "2"}}}})
	wantBatch(t, d, 0, 0, 0, 0, 3)
	if rowErr(rs[0]) != "VALIDATION_ERROR attributes" || rowErr(rs[2]) != "VALIDATION_ERROR attributes" {
		t.Fatalf("rows: %v", rs)
	}
	h.want(1, "SELECT count(*) FROM contacts WHERE id = $1 AND name = 'Full'", full)
	h.want(0, "SELECT count(*) FROM contacts WHERE phone_e164 = '+905551000005'")

	// Another workspace has none of it, and its group is unknown here.
	hb := h.tenant("beta")
	other := hb.setupOwnerAs("owner@beta.test")
	hb.want(0, "SELECT count(*) FROM contacts")
	bkey := hb.apiKey(other, "contacts.create", "contacts.update")
	hb.expect(hb.as(bkey, "POST", "/contacts/batch", map[string]any{"group_id": group, "contacts": batchRows{{"phone": "+905550000001"}}}), 422, "VALIDATION_ERROR")
	d, _ = hb.batch(bkey, map[string]any{"contacts": batchRows{{"phone": "+905550000001"}}})
	wantBatch(t, d, 1, 0, 0, 0, 0)
}

// A full request, and the plan's contact limit in the middle of one.
func TestContactBatchLimits(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	key := h.apiKey(owner, "contacts.create", "contacts.update")
	many := func(from, n int) map[string]any {
		var cs batchRows
		for i := range n {
			cs = append(cs, map[string]any{"phone": fmt.Sprintf("+90556%07d", from+i), "name": "C", "attributes": map[string]any{"no": fmt.Sprint(i)}, "tags": []string{"crm"}})
		}
		return map[string]any{"contacts": cs}
	}
	if r := h.as(key, "POST", "/contacts/batch", many(0, 1001)); r.status != 422 {
		t.Fatalf("1001 rows: %d", r.status)
	}
	d, _ := h.batch(key, many(0, 1000))
	wantBatch(t, d, 1000, 0, 0, 0, 0)
	h.want(1000, "SELECT count(*) FROM contacts")

	plan := entitlements.Default()
	plan.Contacts = 1002
	h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: plan})
	d, rs := h.batch(key, many(998, 6))
	wantBatch(t, d, 2, 2, 0, 0, 2)
	for _, x := range rs[4:] {
		if rowErr(x) != "PLAN_LIMIT_REACHED <nil>" {
			t.Fatalf("row: %v", x)
		}
	}
	h.want(1002, "SELECT count(*) FROM contacts")
	if n := h.limitNotices(owner, "contacts", "reached"); n != 1 {
		t.Fatalf("%d notices", n)
	}
}

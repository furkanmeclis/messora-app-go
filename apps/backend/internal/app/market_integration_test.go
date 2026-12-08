//go:build integration

package app

import (
	"context"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

// marketItem is an installed item of the installation in r by kind and key.
func marketItem(t *testing.T, inst map[string]any, kind, key string) map[string]any {
	t.Helper()
	for _, raw := range inst["items"].([]any) {
		it := raw.(map[string]any)
		if it["kind"] == kind && it["key"] == key {
			return it
		}
	}
	t.Fatalf("no %s %s in %v", kind, key, inst["items"])
	return nil
}

// The content language, the items' real state, restoring and removing
// with the pack's Meta templates (docs/EXTENSIONS.md §12).
func TestMarketInstallStateRestoreUninstall(t *testing.T) {
	h := newHarness(t)
	tok, _ := h.connect()
	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := registry.Publish(context.Background(), h.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}
	const base = "/api/v1/extensions/ecommerce-starter"
	detail := func() map[string]any {
		r := h.do(call{method: "GET", path: base + "?lang=en", token: tok})
		h.expect(r, 200, "")
		return r.data()
	}
	d := detail()
	if d["workspace_language"] == nil {
		t.Fatalf("no workspace_language: %v", d)
	}
	pv := d["privacy"].(map[string]any)["version"]

	// Installed in German: the texts the pack lacks in German are English.
	r := h.do(call{method: "POST", path: base + "/installation", token: tok,
		body: map[string]any{"accept_privacy": true, "privacy_version": pv, "lang": "en", "content_language": "de"}})
	h.expect(r, 201, "")
	inst := r.data()
	if inst["language"] != "de" {
		t.Fatalf("language %v", inst["language"])
	}
	draft := marketItem(t, inst, "template_draft", "order_confirmation")
	if draft["state"] != "present" || draft["modified"] != false || len(draft["meta_templates"].([]any)) != 0 {
		t.Fatalf("draft: %v", draft)
	}
	if n := h.count("SELECT count(*) FROM template_drafts WHERE name = 'order_confirmation' AND language = 'de'"); n != 1 {
		t.Fatalf("%d German drafts", n)
	}

	// The draft is submitted to Meta (the panel then deletes the draft).
	acc := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: tok}).list()[0].(map[string]any)["id"]
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: tok, body: map[string]any{
		"account_id": acc, "name": "order_confirmation", "language": "de", "category": "UTILITY",
		"components": []any{map[string]any{"type": "BODY", "text": "Danke"}}}}), 201, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/template-drafts/" + draft["item_id"].(string), token: tok}), 204, "")

	// One automation edited, one deleted.
	shipped := marketItem(t, inst, "automation", "return_request")
	welcome := marketItem(t, inst, "automation", "new_customer_welcome")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/automations/" + shipped["item_id"].(string), token: tok,
		body: map[string]any{"name": "Shipped (mine)"}}), 200, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/automations/" + welcome["item_id"].(string), token: tok}), 204, "")

	inst = detail()["installation"].(map[string]any)
	draft = marketItem(t, inst, "template_draft", "order_confirmation")
	if draft["state"] != "submitted" || draft["exists"] != false {
		t.Fatalf("submitted draft: %v", draft)
	}
	if meta := draft["meta_templates"].([]any); len(meta) != 1 || meta[0].(map[string]any)["status"] != "PENDING" {
		t.Fatalf("meta templates: %v", draft["meta_templates"])
	}
	if it := marketItem(t, inst, "automation", "return_request"); it["state"] != "present" || it["modified"] != true || it["name"] != "Shipped (mine)" {
		t.Fatalf("edited automation: %v", it)
	}
	if it := marketItem(t, inst, "automation", "new_customer_welcome"); it["state"] != "missing" {
		t.Fatalf("deleted automation: %v", it)
	}

	// An item the installation does not have is refused.
	h.expect(h.do(call{method: "POST", path: base + "/installation/restore", token: tok,
		body: map[string]any{"items": []any{map[string]any{"kind": "automation", "key": "no_such_flow"}}}}), 422, "VALIDATION_ERROR")

	// Restoring one item touches only it.
	r = h.do(call{method: "POST", path: base + "/installation/restore", token: tok,
		body: map[string]any{"items": []any{map[string]any{"kind": "automation", "key": "return_request"}}}})
	h.expect(r, 200, "")
	it := marketItem(t, r.data(), "automation", "return_request")
	if it["modified"] != false || it["item_id"] != shipped["item_id"] || it["name"] == "Shipped (mine)" || it["active"] != false {
		t.Fatalf("restored in place: %v", it)
	}
	if it := marketItem(t, r.data(), "automation", "new_customer_welcome"); it["state"] != "missing" {
		t.Fatalf("not asked for: %v", it)
	}

	// Restoring all brings back the deleted automation and a new draft.
	r = h.do(call{method: "POST", path: base + "/installation/restore", token: tok, body: map[string]any{}})
	h.expect(r, 200, "")
	inst = r.data()
	for _, k := range [][2]string{{"automation", "new_customer_welcome"}, {"template_draft", "order_confirmation"}} {
		if it := marketItem(t, inst, k[0], k[1]); it["state"] != "present" || it["modified"] != false || it["created"] != true {
			t.Fatalf("%s restored: %v", k[1], it)
		}
	}
	if n := h.count("SELECT count(*) FROM template_drafts WHERE name = 'order_confirmation' AND language = 'de'"); n != 1 {
		t.Fatalf("%d drafts after restoring", n)
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'extension.restore'"); n != 2 {
		t.Fatalf("%d restore audit entries", n)
	}

	// Removing with the Meta templates deletes them at Meta too.
	r = h.do(call{method: "DELETE", path: base + "/installation?delete_meta_templates=true", token: tok})
	h.expect(r, 200, "")
	res := r.data()
	if del := res["meta_deleted"].([]any); len(del) != 1 || del[0].(map[string]any)["name"] != "order_confirmation" {
		t.Fatalf("meta_deleted: %v", res["meta_deleted"])
	}
	if len(res["meta_failed"].([]any)) != 0 {
		t.Fatalf("meta_failed: %v", res["meta_failed"])
	}
	if n := h.count("SELECT count(*) FROM message_templates WHERE name = 'order_confirmation'"); n != 0 {
		t.Fatalf("%d Meta templates left", n)
	}
	if n := h.count("SELECT count(*) FROM automations WHERE name = 'Shipped (mine)'"); n != 0 {
		t.Fatal("the edit was not overwritten")
	}
}

// Reinstalling links the drafts and automations a removal kept instead of
// doubling them; without delete_meta_templates nothing at Meta changes.
func TestMarketReinstallReusesLeftovers(t *testing.T) {
	h := newHarness(t)
	tok, _ := h.connect()
	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := registry.Publish(context.Background(), h.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}
	const base = "/api/v1/extensions/ecommerce-starter"
	d := h.do(call{method: "GET", path: base, token: tok})
	h.expect(d, 200, "")
	install := func() map[string]any {
		r := h.do(call{method: "POST", path: base + "/installation", token: tok,
			body: map[string]any{"accept_privacy": true, "privacy_version": d.data()["privacy"].(map[string]any)["version"], "content_language": "en"}})
		h.expect(r, 201, "")
		return r.data()
	}
	inst := install()
	shipped := marketItem(t, inst, "automation", "return_request")
	draft := marketItem(t, inst, "template_draft", "order_shipped")
	// Edited, so removing keeps them.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/automations/" + shipped["item_id"].(string), token: tok,
		body: map[string]any{"description": "mine"}}), 200, "")
	if _, err := h.pool.Exec(h.ctx(), "UPDATE template_drafts SET updated_at = updated_at + interval '1 second' WHERE id = $1", draft["item_id"]); err != nil {
		t.Fatal(err)
	}
	metaBefore := h.count("SELECT count(*) FROM message_templates")
	r := h.do(call{method: "DELETE", path: base + "/installation", token: tok})
	h.expect(r, 200, "")
	if len(r.data()["meta_deleted"].([]any)) != 0 || h.count("SELECT count(*) FROM message_templates") != metaBefore {
		t.Fatal("Meta templates touched without delete_meta_templates")
	}

	inst = install()
	if it := marketItem(t, inst, "automation", "return_request"); it["item_id"] != shipped["item_id"] || it["created"] != false {
		t.Fatalf("automation not linked again: %v", it)
	}
	if it := marketItem(t, inst, "template_draft", "order_shipped"); it["item_id"] != draft["item_id"] || it["created"] != false {
		t.Fatalf("draft not linked again: %v", it)
	}
	if n := h.count("SELECT count(*) FROM automations WHERE id <> $1 AND name = $2", shipped["item_id"], shipped["name"]); n != 0 {
		t.Fatalf("%d doubled automations", n)
	}
	if n := h.count("SELECT count(*) FROM template_drafts WHERE name = 'order_shipped'"); n != 1 {
		t.Fatalf("%d drafts, want the kept one only", n)
	}
}

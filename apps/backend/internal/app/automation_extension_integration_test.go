//go:build integration

package app

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Task 1.6 (preflight F-17): a flow whose HTTP request step needs the
// webhooks extension can still be saved; when it runs without the
// extension, the steps before it run, the run fails at the step with
// extension_not_active and the flow stays active.
func TestHTTPStepWithoutWebhooksRun(t *testing.T) {
	h := newHarness(t)
	h.setPlan(h.tenantID, "growth", "")
	h.planRule("growth", "webhooks", entitlements.OfferIncluded)
	token, _ := h.connect()
	h.uninstall("webhooks")

	id := h.automation(token, map[string]any{"name": "Tell the CRM", "active": true, "trigger_type": "message_received",
		"steps": []any{
			map[string]any{"type": "add_tag", "tag": "crm-pending"},
			map[string]any{"type": "http_request", "url": "https://crm.example.com/hooks/messora", "body": `{"m":"{{message}}"}`},
			map[string]any{"type": "set_field", "field": "var2", "value": "after-http"},
		}})
	h.webhook(whatsapptest.InboundText(testPNID, testCustomer, "wamid.ext-step-1", "Merhaba", "Ayşe Kaya", time.Now()))
	h.drain()

	var status, code string
	if err := h.pool.QueryRow(h.ctx(), "SELECT status, coalesce(error_code, '') FROM automation_runs WHERE automation_id = $1", id).
		Scan(&status, &code); err != nil {
		t.Fatal(err)
	}
	if status != "failed" || code != automation.CodeExtensionNotActive {
		t.Fatalf("run: %s %s", status, code)
	}
	var detail []byte
	if err := h.pool.QueryRow(h.ctx(), `SELECT s.detail FROM automation_run_steps s JOIN automation_runs r ON r.id = s.run_id
		WHERE r.automation_id = $1 AND s.action = 'http_request'`, id).Scan(&detail); err != nil {
		t.Fatal(err)
	}
	var d map[string]any
	_ = json.Unmarshal(detail, &d)
	if d["extension"] != "webhooks" || d["state"] != "not_installed" || d["code"] != automation.CodeExtensionNotActive {
		t.Fatalf("step detail: %s", detail)
	}
	// The step before it ran; the one after did not.
	if h.count(`SELECT count(*) FROM contact_tags ct JOIN tags g ON g.id = ct.tag_id JOIN contacts c ON c.id = ct.contact_id
		WHERE c.phone_e164 = $1 AND g.name = 'crm-pending'`, "+"+testCustomer) != 1 {
		t.Fatal("add_tag before the HTTP step did not run")
	}
	if h.count("SELECT count(*) FROM contacts WHERE phone_e164 = $1 AND var2 = 'after-http'", "+"+testCustomer) != 0 {
		t.Fatal("the step after the refused one ran")
	}
	if h.count("SELECT count(*) FROM automations WHERE id = $1 AND active", id) != 1 {
		t.Fatal("the flow was switched off")
	}
	// The run's failure is not retried.
	if h.count(`SELECT count(*) FROM automation_run_steps s JOIN automation_runs r ON r.id = s.run_id
		WHERE r.automation_id = $1 AND s.outcome = 'retrying'`, id) != 0 {
		t.Fatal("the refused step was retried")
	}
}

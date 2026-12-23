package privacy

import (
	"bytes"
	"encoding/json"
	"io"
	"slices"
	"strings"
	"testing"

	"go.foxforensics.eu/go-zip/zip"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func TestPassword(t *testing.T) {
	seen := map[string]bool{}
	for range 200 {
		p, err := NewPassword()
		if err != nil {
			t.Fatal(err)
		}
		if len(p) != 29 || strings.Count(p, "-") != 5 {
			t.Fatalf("shape: %q", p)
		}
		for _, r := range strings.ReplaceAll(p, "-", "") {
			if !strings.ContainsRune(passwordAlphabet, r) {
				t.Fatalf("%q has %q", p, r)
			}
		}
		if seen[p] {
			t.Fatalf("repeated password %q", p)
		}
		seen[p] = true
	}
}

func TestDeclarations(t *testing.T) {
	st := DefaultSettings()
	for _, kind := range []string{KindExport, KindAnonymize, KindDelete} {
		ds := Declarations(kind, st)
		keys := make([]string, len(ds))
		for i, d := range ds {
			if d.TR == "" || d.EN == "" {
				t.Fatalf("%s/%s: empty text", kind, d.Key)
			}
			keys[i] = d.Key
		}
		if _, err := checkDeclarations(kind, st, DeclarationVersion, keys); err != nil {
			t.Fatalf("%s: all accepted: %v", kind, err)
		}
		if _, err := checkDeclarations(kind, st, DeclarationVersion, keys[1:]); codeOf(err) != "VALIDATION_ERROR" {
			t.Fatalf("%s: one missing: %v", kind, err)
		}
		if _, err := checkDeclarations(kind, st, DeclarationVersion, append(slices.Clone(keys), "nonsense")); codeOf(err) != "VALIDATION_ERROR" {
			t.Fatalf("%s: unknown key: %v", kind, err)
		}
		if _, err := checkDeclarations(kind, st, "2020-01-01", keys); codeOf(err) != "DECLARATIONS_CHANGED" {
			t.Fatalf("%s: old version: %v", kind, err)
		}
	}
	// The texts carry the periods in effect and the backup rotation.
	exp := Declarations(KindExport, api.DataRequestSettings{ExportLinkDays: 3, CoolingOffDays: 10})
	if !strings.Contains(exp[1].EN, "3 days") || !strings.Contains(exp[1].TR, "3 gün") {
		t.Fatalf("export link period: %+v", exp[1])
	}
	del := Declarations(KindDelete, api.DataRequestSettings{ExportLinkDays: 3, CoolingOffDays: 10})
	if !strings.Contains(del[1].EN, "10-day") || !strings.Contains(del[3].EN, "35 days") || !strings.Contains(del[2].TR, "10 yıl") {
		t.Fatalf("erasure texts: %+v", del)
	}
}

func codeOf(err error) string {
	if e, ok := apperr.As(err); ok {
		return e.Code
	}
	return ""
}

func TestSettingsValidation(t *testing.T) {
	if err := validateSettings(DefaultSettings()); err != nil {
		t.Fatal(err)
	}
	d := DefaultSettings()
	if d.AutoApproveExports || d.CoolingOffDays != 30 || d.ExportLinkDays != 7 {
		t.Fatalf("defaults: %+v", d)
	}
	for _, bad := range []api.DataRequestSettings{{CoolingOffDays: 0, ExportLinkDays: 7}, {CoolingOffDays: 91, ExportLinkDays: 7},
		{CoolingOffDays: 30, ExportLinkDays: 0}, {CoolingOffDays: 30, ExportLinkDays: 31}} {
		if validateSettings(bad) == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}

func TestSanitizeAndCells(t *testing.T) {
	m, err := decodeRow([]byte(`{"id": "1", "tenant_id": "t", "password_hash": "x", "access_token_enc": "y", "name": "=cmd()",
		"value": {"smtp": {"password": "p", "host": "h"}, "list": [{"secret": 1, "ok": 2}]}, "n": 12345678901234567890}`), entity{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := json.Marshal(m)
	for _, gone := range []string{"tenant_id", "password", "token", "secret"} {
		if strings.Contains(string(b), gone) {
			t.Fatalf("%s left in %s", gone, b)
		}
	}
	if !strings.Contains(string(b), `"host":"h"`) || !strings.Contains(string(b), `"ok":2`) {
		t.Fatalf("too much removed: %s", b)
	}
	if cell(m["name"]) != "'=cmd()" || cell(m["n"]) != "12345678901234567890" || cell(nil) != "" || cell(true) != "true" {
		t.Fatalf("cells: %q %q", cell(m["name"]), cell(m["n"]))
	}
	if !strings.HasPrefix(cell(m["value"]), "{") {
		t.Fatalf("object cell: %q", cell(m["value"]))
	}
}

// The ZIP opens only with its password (AES-256).
func TestEncryptedZip(t *testing.T) {
	var buf bytes.Buffer
	w := &zipWriter{z: zip.NewWriter(&buf), password: "Right-Pass-1234"}
	fw, err := w.create("data/contacts.json")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = fw.Write([]byte(`[{"name":"Ayşe"}]`))
	if err := w.z.Close(); err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(buf.Bytes(), []byte("Ayşe")) {
		t.Fatal("plain text in the archive")
	}
	read := func(pw string) (string, error) {
		r, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
		if err != nil {
			return "", err
		}
		f := r.File[0]
		if !f.IsEncrypted() {
			t.Fatal("entry is not encrypted")
		}
		f.SetPassword(pw)
		rc, err := f.Open()
		if err != nil {
			return "", err
		}
		defer rc.Close()
		b, err := io.ReadAll(rc)
		return string(b), err
	}
	if got, err := read("Right-Pass-1234"); err != nil || got != `[{"name":"Ayşe"}]` {
		t.Fatalf("right password: %q %v", got, err)
	}
	if got, err := read("wrong"); err == nil && got == `[{"name":"Ayşe"}]` {
		t.Fatal("opened with a wrong password")
	}
}

func TestTaskNames(t *testing.T) {
	if TypeTick != queue.TypePrivacyTick || TypeRun != queue.TypePrivacyRun || TypePurge != queue.TypePrivacyPurge {
		t.Fatal("task types differ from the queue's allowlist")
	}
	if !queue.IsPlatformTask(TypeTick) || !queue.IsPlatformTask(TypeRun) {
		t.Fatal("data request jobs must run without a tenant header")
	}
}

func TestEntitiesAndRetention(t *testing.T) {
	names := EntityNames()
	for _, want := range []string{"contacts", "conversations", "messages", "campaigns", "campaign_recipients", "templates", "automations",
		"offers", "library_assets", "media_files", "tags", "segments", "members", "audit_log", "invoices", "proformas", "settings"} {
		if !slices.Contains(names, want) {
			t.Errorf("export lacks %s", want)
		}
	}
	for _, keep := range []string{"invoices", "proformas", "billing_payments", "data_requests", "data_request_events", "tenants"} {
		if !slices.Contains(Retained(), keep) {
			t.Errorf("deletion would remove %s", keep)
		}
	}
	for _, p := range personalTables {
		if slices.Contains(retained, p) {
			t.Errorf("%s is both kept and personal", p)
		}
	}
}

// Keys and models of the platform that older versions stored do not leave
// with an export.
func TestExportHidesPlatformAI(t *testing.T) {
	own := &audit.OwnAI{}
	rows := map[string]string{
		"ai_profiles":     `{"id": "1", "platform_provider_id": "p-secret", "provider_id": null, "model": "secret-model"}`,
		"settings":        `{"key": "ai", "value": {"enabled": true, "default_provider_id": "p-secret", "default_model": "secret-model"}}`,
		"audit_log":       `{"action": "ai.settings.update", "changes": {"default_provider_id": [null, "p-secret"], "default_model": ["", "secret-model"]}}`,
		"automation_runs": `{"id": "1", "error": "AI request failed: ai openai: auth (401): secret-model"}`,
	}
	for _, e := range entities {
		raw, ok := rows[e.name]
		if !ok {
			continue
		}
		m, err := decodeRow([]byte(raw), e, own)
		if err != nil {
			t.Fatal(err)
		}
		if b, _ := json.Marshal(m); strings.Contains(string(b), "secret") || strings.Contains(string(b), "openai") {
			t.Errorf("%s: %s", e.name, b)
		}
		delete(rows, e.name)
	}
	if len(rows) != 0 {
		t.Fatalf("not exported: %v", rows)
	}
	m, _ := decodeRow([]byte(`{"provider_id": "own", "model": "own-model"}`), tableEntity("ai_profiles", "").hiding(hideProfileModel), own)
	if m["model"] != "own-model" {
		t.Fatalf("own model removed: %v", m)
	}
}

package extensions

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// settingsManifest has a connection, two plain settings and a sensitive one.
const settingsManifest = `{
 "connection": {"fields": [{"key": "api_key", "type": "secret", "label": "field.api_key"}]},
 "settings": [
  {"key": "direction", "type": "select", "label": "setting.direction", "options": ["two_way", "one_way"], "default": "two_way"},
  {"key": "timeline_full", "type": "toggle", "label": "setting.timeline_full", "default": false, "sensitive": true},
  {"key": "limit", "type": "number", "label": "setting.limit"},
  {"key": "note", "type": "text", "label": "setting.note"},
  {"key": "field_map", "type": "field_mapping", "label": "setting.field_map"}
 ]}`

func settingsVersion(t *testing.T) version {
	t.Helper()
	v := version{locales: map[string]map[string]string{
		"en": {"setting.direction": "Sync direction", "setting.limit": "Limit", "setting.timeline_full": "Full conversations"},
		"tr": {"setting.direction": "Eşitleme yönü"},
	}}
	v.row.Key = "crm-sync"
	v.row.Manifest = json.RawMessage(settingsManifest)
	return v
}

// The settings read lists every setting but the sensitive ones and the
// connection's fields, with the stored value, else the default.
func TestSettingsReadHidesSensitive(t *testing.T) {
	v := settingsVersion(t)
	out, err := v.settingsView("tr", map[string]any{"direction": "one_way", "timeline_full": true})
	if err != nil {
		t.Fatal(err)
	}
	keys := []string{}
	for _, f := range out.Fields {
		keys = append(keys, f.Key)
	}
	if len(keys) != 4 || keys[0] != "direction" || keys[1] != "limit" || keys[2] != "note" || keys[3] != "field_map" {
		t.Fatalf("fields %v", keys)
	}
	d := out.Fields[0]
	if d.Value != "one_way" || d.Default != "two_way" || d.Label != "Eşitleme yönü" || d.Options == nil || len(*d.Options) != 2 {
		t.Fatalf("direction %+v", d)
	}
	if out.Fields[1].Value != nil || out.Fields[1].Label != "Limit" {
		t.Fatalf("limit %+v", out.Fields[1])
	}
	raw, _ := json.Marshal(out)
	for _, hidden := range []string{"timeline_full", "api_key", "Full conversations"} {
		if strings.Contains(string(raw), hidden) {
			t.Errorf("%s shown: %s", hidden, raw)
		}
	}
}

// A sensitive setting or a connection field is refused with 403
// EXTENSION_SETTING_SENSITIVE, whatever else the call changes; nothing of
// it is applied.
func TestSensitiveSettingRefused(t *testing.T) {
	v := settingsVersion(t)
	for _, key := range []string{"timeline_full", "api_key"} {
		_, err := v.applySettings(map[string]any{"direction": "two_way"}, map[string]any{"direction": "one_way", key: true})
		var e *apperr.Error
		if !errors.As(err, &e) || e.Status != http.StatusForbidden || e.Code != CodeSettingSensitive || len(e.Details) != 1 ||
			e.Details[0].Field != "values."+key {
			t.Fatalf("%s: %v", key, err)
		}
	}
}

// Values are checked against the setting's type and options; null goes
// back to the default; the others keep theirs.
func TestSettingsUpdateValidates(t *testing.T) {
	v := settingsVersion(t)
	stored := map[string]any{"direction": "one_way", "limit": 3.0, "timeline_full": true}
	for _, bad := range []map[string]any{
		{"nope": 1}, {"direction": "sideways"}, {"direction": 1}, {"limit": "3"}, {"note": true},
		{"note": string(make([]byte, 1001))}, {"field_map": []any{"a"}}, {"field_map": map[string]any{"a": 1}},
	} {
		_, err := v.applySettings(stored, bad)
		var e *apperr.Error
		if !errors.As(err, &e) || e.Status != http.StatusUnprocessableEntity {
			t.Errorf("%v: %v", bad, err)
		}
	}
	got, err := v.applySettings(stored, map[string]any{"direction": nil, "limit": 10.0, "note": "hi", "field_map": map[string]any{"name": "first_name"}})
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := got["direction"]; ok || got["limit"] != 10.0 || got["note"] != "hi" || got["timeline_full"] != true {
		t.Fatalf("merged %v", got)
	}
	if stored["limit"] != 3.0 {
		t.Fatal("the stored values were changed in place")
	}
}

// A recommendation names the extension, its offer and its Market page.
func TestSuggestReturnsMarketURL(t *testing.T) {
	v := settingsVersion(t)
	v.manifest.Name, v.manifest.Summary = "setting.direction", "setting.limit"
	s := suggestionOf(v, "en", workspace{})
	if s.Key != "crm-sync" || s.Url != "/market/crm-sync" || s.Name != "Sync direction" || s.Summary != "Limit" || s.Offer.State == "" {
		t.Fatalf("%+v", s)
	}
}

package extensions

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"net/url"
	"slices"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// What the in-panel assistant and MCP apps read and change of the Market
// (spec §5.11): the extensions with the workspace's state of each, a
// recommendation with the Market's link, and an installed extension's
// settings except the sensitive ones. Nothing here installs, removes,
// buys, tries or cancels an extension, or touches a right.

const (
	// CodeSettingSensitive refuses changing a sensitive setting or a
	// connection field through the settings operation (403).
	CodeSettingSensitive = "EXTENSION_SETTING_SENSITIVE"
	// CodeNotInstalled refuses the settings of an extension that is not
	// installed (409: store app 1.0.1 reads an unknown 403 as a role).
	CodeNotInstalled = "EXTENSION_NOT_INSTALLED"
)

// Limits of a setting's value.
const (
	maxSettingText    = 1000
	maxFieldMapping   = 200
	maxFieldMapLength = 200
)

// settingDef is one setting of extension.yaml.
type settingDef struct {
	Key       string          `json:"key"`
	Type      string          `json:"type"`
	Label     string          `json:"label"`
	Options   []string        `json:"options"`
	Default   json.RawMessage `json:"default"`
	Sensitive bool            `json:"sensitive"`
}

// settingsSpec is the manifest's settings and its connection's field keys
// (always sensitive).
type settingsSpec struct {
	settings   []settingDef
	connection []string
}

func (v version) settingsSpec() (settingsSpec, error) {
	var m struct {
		Connection *struct {
			Fields []struct {
				Key string `json:"key"`
			} `json:"fields"`
		} `json:"connection"`
		Settings []settingDef `json:"settings"`
	}
	if err := json.Unmarshal(v.row.Manifest, &m); err != nil {
		return settingsSpec{}, err
	}
	out := settingsSpec{settings: m.Settings}
	if m.Connection != nil {
		for _, f := range m.Connection.Fields {
			out.connection = append(out.connection, f.Key)
		}
	}
	return out, nil
}

// settingsView is the installed extension's settings in l with values
// (the stored ones, else the defaults), sensitive ones left out.
func (v version) settingsView(l string, values map[string]any) (api.ExtensionSettings, error) {
	spec, err := v.settingsSpec()
	if err != nil {
		return api.ExtensionSettings{}, err
	}
	out := api.ExtensionSettings{Key: v.row.Key, Fields: []api.ExtensionSettingField{}}
	for _, d := range spec.settings {
		if d.Sensitive {
			continue
		}
		f := api.ExtensionSettingField{Key: d.Key, Type: api.ExtensionSettingFieldType(d.Type), Label: v.text(l, d.Label)}
		if d.Type == "select" {
			opts := slices.Clone(d.Options)
			if opts == nil {
				opts = []string{}
			}
			f.Options = &opts
		}
		if len(d.Default) > 0 && string(d.Default) != "null" {
			var def any
			if json.Unmarshal(d.Default, &def) == nil {
				f.Default = def
			}
		}
		f.Value = f.Default
		if val, ok := values[d.Key]; ok {
			f.Value = val
		}
		out.Fields = append(out.Fields, f)
	}
	return out, nil
}

// applySettings checks in (key → new value, nil: back to the default)
// against the manifest and returns stored with it applied; stored is not
// changed. A sensitive setting or a connection field refuses the whole
// call (403), as does an unknown key or a wrong value (422).
func (v version) applySettings(stored, in map[string]any) (map[string]any, error) {
	spec, err := v.settingsSpec()
	if err != nil {
		return nil, err
	}
	keys := slices.Sorted(maps.Keys(in))
	for _, k := range keys {
		sensitive := slices.Contains(spec.connection, k)
		for _, d := range spec.settings {
			if d.Key == k && d.Sensitive {
				sensitive = true
			}
		}
		if sensitive {
			e := apperr.Forbidden(CodeSettingSensitive, "This setting is sensitive: a member changes it in the extension's page in the panel.")
			e.Details = append(e.Details, apperr.Detail{Field: "values." + k, Code: CodeSettingSensitive, Message: "Sensitive setting"})
			return nil, e
		}
	}
	out := maps.Clone(stored)
	if out == nil {
		out = map[string]any{}
	}
	for _, k := range keys {
		i := slices.IndexFunc(spec.settings, func(d settingDef) bool { return d.Key == k })
		if i < 0 {
			return nil, apperr.Validation("values."+k, "The extension has no setting "+k+".")
		}
		val := in[k]
		if val == nil {
			delete(out, k)
			continue
		}
		if msg := checkSettingValue(spec.settings[i], val); msg != "" {
			return nil, apperr.Validation("values."+k, msg)
		}
		out[k] = val
	}
	return out, nil
}

// checkSettingValue is why val does not fit d ("" when it does).
func checkSettingValue(d settingDef, val any) string {
	switch d.Type {
	case "select":
		s, ok := val.(string)
		if !ok || !slices.Contains(d.Options, s) {
			return "Choose one of the setting's options."
		}
	case "toggle":
		if _, ok := val.(bool); !ok {
			return "Use true or false."
		}
	case "number":
		if _, ok := val.(float64); !ok {
			return "Use a number."
		}
	case "text":
		s, ok := val.(string)
		if !ok || utf8.RuneCountInString(s) > maxSettingText {
			return "Use a text of at most 1000 characters."
		}
	case "field_mapping":
		m, ok := val.(map[string]any)
		if !ok || len(m) > maxFieldMapping {
			return "Use an object of field → field (at most 200)."
		}
		for k, x := range m {
			s, ok := x.(string)
			if !ok || utf8.RuneCountInString(k) > maxFieldMapLength || utf8.RuneCountInString(s) > maxFieldMapLength {
				return "Use an object of field → field (at most 200)."
			}
		}
	default:
		return "This setting cannot be changed here."
	}
	return ""
}

// installedVersion reads the installation of key and its version.
func (s *Service) installedVersion(ctx context.Context, q *db.Queries, key string) (db.ExtensionInstallation, version, error) {
	inst, err := q.GetExtensionInstallation(ctx, key)
	if errors.Is(err, pgx.ErrNoRows) {
		e := apperr.Conflict(CodeNotInstalled, "Install the extension in the Market first: its settings exist once it is installed.")
		e.Details = append(e.Details, apperr.Detail{Field: "extension", Code: key, Message: "Not installed"})
		return inst, version{}, e
	}
	if err != nil {
		return inst, version{}, err
	}
	row, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
	if err != nil {
		return inst, version{}, err
	}
	v, err := decode(row)
	return inst, v, err
}

func storedSettings(inst db.ExtensionInstallation) map[string]any {
	out := map[string]any{}
	_ = json.Unmarshal(inst.Settings, &out)
	return out
}

// InstalledSettings are the installed extension key's settings in l, sensitive ones
// left out.
func (s *Service) InstalledSettings(ctx context.Context, key, l string) (api.ExtensionSettings, error) {
	inst, v, err := s.installedVersion(ctx, s.q, key)
	if err != nil {
		return api.ExtensionSettings{}, err
	}
	return v.settingsView(lang(l), storedSettings(inst))
}

// UpdateInstalledSettings changes the installed extension key's settings (values:
// key → value, nil: the default) and answers them in l. Only the settings
// column changes: the installation's state, the price, a trial and the
// company's rights stay. Audited as extension.settings_updated (the audit
// log's via names the assistant or the MCP app that made it).
func (s *Service) UpdateInstalledSettings(ctx context.Context, key string, values map[string]any, l string) (api.ExtensionSettings, error) {
	var out api.ExtensionSettings
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		if err := LockInstallations(ctx, tx); err != nil {
			return err
		}
		q := db.New(tx)
		inst, v, err := s.installedVersion(ctx, q, key)
		if err != nil {
			return err
		}
		old := storedSettings(inst)
		next, err := v.applySettings(old, values)
		if err != nil {
			return err
		}
		raw, err := json.Marshal(next)
		if err != nil {
			return err
		}
		if inst, err = q.UpdateExtensionInstallationSettings(ctx, db.UpdateExtensionInstallationSettingsParams{ID: inst.ID, Settings: raw}); err != nil {
			return err
		}
		changes := map[string]any{}
		for _, k := range slices.Sorted(maps.Keys(values)) {
			changes[k] = []any{old[k], next[k]}
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "extension.settings_updated", EntityType: "extension_installation", EntityID: &inst.ID,
			Changes: map[string]any{"extension": inst.ExtensionKey, "version": inst.Version, "settings": changes}}); err != nil {
			return err
		}
		out, err = v.settingsView(lang(l), next)
		return err
	})
	return out, err
}

// marketURL is an extension's Market page in the panel.
func marketURL(key string) string { return "/market/" + url.PathEscape(key) }

// suggestionOf is the recommendation of v in l for the workspace w.
func suggestionOf(v version, l string, w workspace) api.ExtensionSuggestion {
	return api.ExtensionSuggestion{Key: v.row.Key, Name: v.text(l, v.manifest.Name), Summary: v.text(l, v.manifest.Summary),
		Offer: w.offer(v), Url: marketURL(v.row.Key)}
}

// Suggest recommends extension key in l: what the plan offers of it and its
// Market page. It changes nothing. The assistant does not recommend a
// content pack whose requirements are not active (not found, as in List).
func (s *Service) Suggest(ctx context.Context, key, l string) (api.ExtensionSuggestion, error) {
	l = lang(l)
	v, err := s.find(ctx, s.q, key)
	if err != nil {
		return api.ExtensionSuggestion{}, err
	}
	ws := s.marketWorkspace(ctx)
	if forAssistant(ctx) && ws.hidesFromAssistant(v.row.Kind, v.manifest.Requires) {
		return api.ExtensionSuggestion{}, errNotFound
	}
	out := suggestionOf(v, l, ws)
	s.decorate(ctx, map[string]*api.ExtensionOffer{key: &out.Offer})
	return out, nil
}

// useState is key's state in the workspace: the plan's when it has the
// extension system, else the installation's.
func (w workspace) useState(key string, status string, installed bool, requires []string) api.ExtensionUseState {
	if w.known && !w.fallback && w.plan.Extensions != nil {
		return api.ExtensionUseState(w.plan.Extension(key))
	}
	switch {
	case !installed:
		return api.ExtensionUseState(entitlements.ExtNotInstalled)
	case status != "active":
		return api.ExtensionUseState(entitlements.ExtPaused)
	case w.known && !w.fallback && len(w.plan.InactiveRequires(requires)) > 0:
		return api.ExtensionUseState(entitlements.ExtRequiresInactive)
	}
	return api.ExtensionUseState(entitlements.ExtActive)
}

// States lists the Market as List does, with the workspace's state of each
// extension and its Market page: what the assistant sees of the pool.
func (s *Service) States(ctx context.Context, l string) ([]api.ExtensionStateItem, error) {
	l = lang(l)
	vs, err := s.visible(ctx, s.q)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListExtensionInstallations(ctx)
	if err != nil {
		return nil, err
	}
	status := map[string]string{}
	for _, r := range rows {
		status[r.ExtensionKey] = r.Status
	}
	featured := s.featured(ctx, s.q)
	ws := s.marketWorkspace(ctx)
	assistant := forAssistant(ctx)
	out := make([]api.ExtensionStateItem, 0, len(vs))
	for _, v := range vs {
		if assistant && ws.hidesFromAssistant(v.row.Kind, v.manifest.Requires) {
			continue
		}
		st, installed := status[v.row.Key]
		out = append(out, api.ExtensionStateItem{Key: v.row.Key, Kind: api.ExtensionKind(v.row.Kind), Name: v.text(l, v.manifest.Name),
			Summary: v.text(l, v.manifest.Summary), Installed: installed, State: ws.useState(v.row.Key, st, installed, v.manifest.Requires),
			Offer: ws.offer(v), Url: marketURL(v.row.Key)})
	}
	offers := make(map[string]*api.ExtensionOffer, len(out))
	for i := range out {
		offers[out[i].Key] = &out[i].Offer
	}
	s.decorate(ctx, offers)
	slices.SortStableFunc(out, func(a, b api.ExtensionStateItem) int {
		return marketOrder(featured[a.Key], featured[b.Key], a.Name, b.Name)
	})
	return out, nil
}

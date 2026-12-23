// Package extensions is the Messora Market (docs/EXTENSIONS.md): the
// extensions a workspace sees and installs, and the admin panel's control
// of them. The messora-extensions service publishes the registry folders
// into extension_versions (internal/extensions/registry); this package
// reads them. A content pack's installation creates its items (tags,
// groups, segments, template drafts, disabled automations) in one
// transaction and records what it created, so removing it takes back only
// what is unchanged and unused.
package extensions

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Options configure the service.
type Options struct {
	// Plans answers the workspace's plan: its offer of each extension
	// (the plan × extension matrix, rights, grants, overrides) decides
	// what installs; nil offers every extension to every plan.
	Plans func() entitlements.Provider
	// Invalidate drops cached plans of the tenants (entitlements
	// DBProvider.Invalidate): installing, removing and restoring change
	// the extension states. nil: nothing is cached.
	Invalidate func(ids ...uuid.UUID)
	// InvalidateAll drops every cached plan (entitlements
	// DBProvider.InvalidateAll): a matrix edit changes the plan of every
	// company on it. nil: nothing is cached.
	InvalidateAll func()
	// Flag reads a platform-wide switch (platformcfg); a built-in whose
	// switch is off (the MCP server, the assistant) is not in the Market.
	// nil: every switch is on.
	Flag   func(ctx context.Context, key string) bool
	Logger *slog.Logger
	// Sealer seals connection credentials (APP_ENCRYPTION_KEY); nil
	// refuses connections.
	Sealer *crypto.Sealer
	// PublicURL is messora-extensions' public address (the authorization
	// callback; default connect.DefaultPublicURL).
	PublicURL string
	// Origin is the panel's origin of the request (where the third party
	// sends the member back after an authorization).
	Origin func(ctx context.Context) string
	// DeleteTemplate deletes a WhatsApp template at Meta and in Messora
	// (the channels service); uninstall's delete_meta_templates needs it.
	DeleteTemplate func(ctx context.Context, id uuid.UUID) error
	// OnInstalled is told, after the commit, that the context workspace
	// installed extension key: billing resumes a bought subscription's
	// renewal on a reinstall (docs/BILLING.md "Extensions"). nil: nothing
	// to tell.
	OnInstalled func(ctx context.Context, key string)
	// OnRemoving runs before the context workspace removes extension key:
	// billing stops a bought subscription's renewal. Its error fails the
	// removal; undo (nil: nothing to undo) runs when the removal fails
	// after it.
	OnRemoving func(ctx context.Context, key string) (undo func(context.Context), err error)
	// DecorateOffers adds billing's view of the Market's offers (key →
	// offer): price, trial and the company's current right. Its error is
	// logged; the Market answers without them. nil: offers stay bare.
	DecorateOffers func(ctx context.Context, offers map[string]*api.ExtensionOffer) error
}

// Service reads the market and installs extensions.
type Service struct {
	pool           *pgxpool.Pool
	q              *db.Queries
	plans          func() entitlements.Provider
	log            *slog.Logger
	sealer         *crypto.Sealer
	publicURL      string
	origin         func(ctx context.Context) string
	deleteTemplate func(ctx context.Context, id uuid.UUID) error
	invalidatePlan func(ids ...uuid.UUID)
	invalidateAll  func()
	flag           func(ctx context.Context, key string) bool
	onInstalled    func(ctx context.Context, key string)
	onRemoving     func(ctx context.Context, key string) (func(context.Context), error)
	decorateOffers func(ctx context.Context, offers map[string]*api.ExtensionOffer) error
	// texts keeps the names and summaries the search reads (search.go).
	texts textCache
	// hooks are the modules' install and uninstall hooks (statehooks.go).
	hooks stateHooks
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.PublicURL == "" {
		o.PublicURL = connect.DefaultPublicURL
	}
	return &Service{pool: pool, q: db.New(pool), plans: o.Plans, log: o.Logger, sealer: o.Sealer, publicURL: o.PublicURL, origin: o.Origin,
		deleteTemplate: o.DeleteTemplate, invalidatePlan: o.Invalidate, invalidateAll: o.InvalidateAll, flag: o.Flag, onInstalled: o.OnInstalled, onRemoving: o.OnRemoving,
		decorateOffers: o.DecorateOffers}
}

// errNotFound hides an extension the workspace may not see.
var errNotFound = apperr.NotFound("Extension not found.")

// manifest is what the market reads of extension.yaml.
type manifest struct {
	Name        string `json:"name"`
	Summary     string `json:"summary"`
	Description string `json:"description"`
	Plans       struct {
		Visible  []string `json:"visible"`
		Included []string `json:"included"`
	} `json:"plans"`
	Pricing []struct {
		Model string `json:"model"`
	} `json:"pricing"`
	// Requires are the extensions that must be installed first; Package
	// the main extension this one belongs to.
	Requires []string `json:"requires"`
	Package  string   `json:"package"`
}

// privacyDoc is privacy.yaml.
type privacyDoc struct {
	Version int64  `json:"version"`
	Role    string `json:"role"`
	Flows   []struct {
		ID          string   `json:"id"`
		Direction   string   `json:"direction"`
		Data        []string `json:"data"`
		Purpose     string   `json:"purpose"`
		Optional    bool     `json:"optional"`
		Destination *struct {
			Location string `json:"location"`
		} `json:"destination"`
	} `json:"flows"`
	Stored []struct {
		Data      []string `json:"data"`
		Form      string   `json:"form"`
		Retention string   `json:"retention"`
		Purpose   string   `json:"purpose"`
	} `json:"stored_by_messora"`
	NotDone        []string `json:"not_done"`
	Responsibility string   `json:"responsibility"`
	Subprocessor   bool     `json:"subprocessor"`
}

// version is a stored version, decoded.
type version struct {
	row      db.ExtensionVersion
	manifest manifest
	privacy  privacyDoc
	content  registry.Content
	locales  map[string]map[string]string
	guides   map[string]string
	// priceModel is the platform admin's price model
	// (extension_settings.price_model, the source of truth; "" before a
	// settings row is read, then the manifest's pricing decides).
	priceModel string
}

func decode(row db.ExtensionVersion) (version, error) {
	v := version{row: row}
	if err := json.Unmarshal(row.Manifest, &v.manifest); err != nil {
		return v, err
	}
	if err := json.Unmarshal(row.Privacy, &v.privacy); err != nil {
		return v, err
	}
	if err := json.Unmarshal(row.Locales, &v.locales); err != nil {
		return v, err
	}
	if err := json.Unmarshal(row.Guides, &v.guides); err != nil {
		return v, err
	}
	c, err := registry.ParseContent(row.Content)
	if err != nil {
		return v, err
	}
	v.content = c
	return v, nil
}

// text is a locale key's text in lang, else English, else the key.
func (v version) text(lang, key string) string {
	if key == "" {
		return ""
	}
	return registry.Extension{Locales: v.locales}.Text(lang, key)
}

func (v version) guide(lang string) string {
	if g := v.guides[lang]; g != "" {
		return g
	}
	return v.guides[registry.Fallback]
}

// free reports whether installing costs nothing: the admin's price model,
// else (no settings row) the manifest's pricing.
func (v version) free() bool {
	if v.priceModel != "" {
		return v.priceModel == "free"
	}
	for _, p := range v.manifest.Pricing {
		if p.Model != "free" {
			return false
		}
	}
	return true
}

// manifestFree is whether v's manifest itself lists only free prices (at
// least one): a sold extension whose admin price is not set yet is not.
func (v version) manifestFree() bool {
	if len(v.manifest.Pricing) == 0 {
		return false
	}
	for _, p := range v.manifest.Pricing {
		if p.Model != "free" {
			return false
		}
	}
	return true
}

// lang returns a supported language: l, else English.
func lang(l string) string {
	if slices.Contains(registry.Languages, l) {
		return l
	}
	return registry.Fallback
}

// privacy is the declaration in lang with its text's hash.
func (v version) privacyIn(l string) api.ExtensionPrivacy {
	p := v.privacy
	out := api.ExtensionPrivacy{Version: p.Version, Role: v.text(l, p.Role), Responsibility: v.text(l, p.Responsibility),
		Subprocessor: p.Subprocessor, Flows: []api.ExtensionPrivacyFlow{}, Stored: []api.ExtensionPrivacyStored{}, NotDone: []string{}}
	for _, f := range p.Flows {
		flow := api.ExtensionPrivacyFlow{Id: f.ID, Direction: api.ExtensionPrivacyFlowDirection(f.Direction), Data: f.Data,
			Purpose: v.text(l, f.Purpose), Optional: f.Optional}
		if flow.Data == nil {
			flow.Data = []string{}
		}
		if f.Destination != nil && f.Destination.Location != "" {
			d := v.text(l, f.Destination.Location)
			flow.Destination = &d
		}
		out.Flows = append(out.Flows, flow)
	}
	for _, s := range p.Stored {
		st := api.ExtensionPrivacyStored{Data: s.Data, Form: api.ExtensionPrivacyStoredForm(s.Form),
			Retention: api.ExtensionPrivacyStoredRetention(s.Retention)}
		if st.Data == nil {
			st.Data = []string{}
		}
		if s.Purpose != "" {
			purpose := v.text(l, s.Purpose)
			st.Purpose = &purpose
		}
		out.Stored = append(out.Stored, st)
	}
	for _, k := range p.NotDone {
		out.NotDone = append(out.NotDone, v.text(l, k))
	}
	raw, _ := json.Marshal(out)
	sum := sha256.Sum256(raw)
	out.TextHash = hex.EncodeToString(sum[:])
	return out
}

// items are what a content pack adds, in lang.
func (v version) items(l string) []api.ExtensionItem {
	c := v.content
	out := []api.ExtensionItem{}
	add := func(kind api.ExtensionItemKind, key, name, desc string, cat *api.ExtensionItemCategory) {
		it := api.ExtensionItem{Kind: kind, Key: key, Name: name, Category: cat}
		if desc != "" {
			it.Description = &desc
		}
		out = append(out, it)
	}
	for _, t := range c.Tags {
		add(api.ExtensionItemKindTag, t.ID, t.Name.In(l), "", nil)
	}
	for _, g := range c.Groups {
		add(api.ExtensionItemKindGroup, g.ID, g.Name.In(l), g.Description.In(l), nil)
	}
	for _, s := range c.Segments {
		add(api.ExtensionItemKindSegment, s.ID, s.Name.In(l), s.Description.In(l), nil)
	}
	for _, t := range c.Templates {
		cat := api.ExtensionItemCategory(t.Category)
		add(api.ExtensionItemKindTemplateDraft, t.ID, t.Name.In(l), t.Body.In(l), &cat)
	}
	for _, a := range c.Automations {
		add(api.ExtensionItemKindAutomation, a.ID, a.Name.In(l), a.Description.In(l), nil)
	}
	return out
}

// previews are the content pack's items in full, in lang, for the sections
// the manifest opts into (extension.yaml previews); nil when it opts into
// none, the default. They are built from the stored version only: nothing
// is created and nothing is sent to anyone.
func (v version) previews(l string) (*api.ExtensionPreviews, error) {
	sections := registry.Previews(v.row.Manifest)
	if len(sections) == 0 {
		return nil, nil
	}
	c := v.content
	tags := c.TagNames(l)
	out := &api.ExtensionPreviews{}
	for _, section := range sections {
		switch section {
		case registry.PreviewAutomations:
			list := make([]api.ExtensionAutomationPreview, 0, len(c.Automations))
			for _, a := range c.Automations {
				d, err := automationDraft(a, l, tags)
				if err != nil {
					return nil, err
				}
				p := api.ExtensionAutomationPreview{Key: a.ID, Name: d.Name, Description: d.Description,
					TriggerType: api.AutomationTriggerType(d.TriggerType), Steps: []api.AutomationStep{}}
				if len(d.Trigger) > 0 {
					if err := json.Unmarshal(d.Trigger, &p.Trigger); err != nil {
						return nil, fmt.Errorf("automation %s: trigger: %w", a.ID, err)
					}
				}
				if len(d.Steps) > 0 {
					if err := json.Unmarshal(d.Steps, &p.Steps); err != nil {
						return nil, fmt.Errorf("automation %s: steps: %w", a.ID, err)
					}
				}
				list = append(list, p)
			}
			out.Automations = &list
		case registry.PreviewTemplates:
			list := make([]api.ExtensionTemplatePreview, 0, len(c.Templates))
			for _, t := range c.Templates {
				raw, err := Components(t, l)
				if err != nil {
					return nil, err
				}
				p := api.ExtensionTemplatePreview{Key: t.ID, Name: t.Name.In(l),
					Category: api.ExtensionTemplatePreviewCategory(t.Category), Language: api.Locale(l)}
				if err := json.Unmarshal(raw, &p.Components); err != nil {
					return nil, fmt.Errorf("template %s: %w", t.ID, err)
				}
				list = append(list, p)
			}
			out.Templates = &list
		case registry.PreviewTags:
			list := make([]api.ExtensionTagPreview, 0, len(c.Tags))
			for _, t := range c.Tags {
				list = append(list, api.ExtensionTagPreview{Key: t.ID, Name: t.Name.In(l), Color: t.Color})
			}
			out.Tags = &list
		case registry.PreviewSegments:
			list := make([]api.ExtensionSegmentPreview, 0, len(c.Segments))
			for _, sg := range c.Segments {
				raw, err := registry.Localize(sg.Definition, l, tags)
				if err != nil {
					return nil, fmt.Errorf("segment %s: %w", sg.ID, err)
				}
				p := api.ExtensionSegmentPreview{Key: sg.ID, Name: sg.Name.In(l), Description: sg.Description.In(l),
					Definition: api.SegmentDefinition{}}
				if err := json.Unmarshal(raw, &p.Definition); err != nil {
					return nil, fmt.Errorf("segment %s: %w", sg.ID, err)
				}
				list = append(list, p)
			}
			out.Segments = &list
		}
	}
	return out, nil
}

// gate decides which versions of the market a workspace may see, for the
// market and for the search: the rollout of the extension and, for a
// built-in, the platform switches it needs. What the plan offers does not
// hide anything: an extension not offered is listed locked (its offer).
type gate struct {
	s        *Service
	settings map[string]db.ExtensionSetting
}

func (s *Service) gate(ctx context.Context, q *db.Queries) (*gate, error) {
	settings, err := q.ListExtensionSettings(ctx)
	if err != nil {
		return nil, err
	}
	g := &gate{s: s, settings: map[string]db.ExtensionSetting{}}
	for _, st := range settings {
		g.settings[st.Key] = st
	}
	return g, nil
}

// shows reports whether the extension's rollout includes the workspace and
// the platform switches it needs are on.
func (g *gate) shows(ctx context.Context, key string) bool {
	st, ok := g.settings[key]
	return (!ok || st.Rollout != "workspaces" || slices.Contains(st.WorkspaceIds, tenant.ID(ctx))) && g.s.flagsOn(ctx, key)
}

// builtinFlags are the platform switches a built-in needs on.
var builtinFlags = builtin.PlatformFlags

// visible returns the newest live version of every extension the
// workspace may see, by key, in key order.
func (s *Service) visible(ctx context.Context, q *db.Queries) ([]version, error) {
	rows, err := q.ListLiveExtensionVersions(ctx)
	if err != nil {
		return nil, err
	}
	g, err := s.gate(ctx, q)
	if err != nil {
		return nil, err
	}
	var out []version
	for _, row := range rows {
		if len(out) > 0 && out[len(out)-1].row.Key == row.Key {
			continue // newest first per key
		}
		if !g.shows(ctx, row.Key) {
			continue
		}
		v, err := decode(row)
		if err != nil {
			s.log.ErrorContext(ctx, "extensions: a stored version does not decode", "key", row.Key, "version", row.Version, "err", err)
			continue
		}
		if st, ok := g.settings[row.Key]; ok {
			v.priceModel = st.PriceModel
		}
		out = append(out, v)
	}
	return out, nil
}

func (s *Service) find(ctx context.Context, q *db.Queries, key string) (version, error) {
	vs, err := s.visible(ctx, q)
	if err != nil {
		return version{}, err
	}
	for _, v := range vs {
		if v.row.Key == key {
			return v, nil
		}
	}
	return version{}, errNotFound
}

// currentIcon is the logo of the market's current version of key, or
// fallback (the installed version's) when the market has none for the
// workspace. The logo is branding, not behaviour, so an older installation
// shows the current one.
func (s *Service) currentIcon(ctx context.Context, q *db.Queries, key, fallback string) string {
	if v, err := s.find(ctx, q, key); err == nil && v.row.Icon != "" {
		return v.row.Icon
	}
	return fallback
}

func (s *Service) featured(ctx context.Context, q *db.Queries) map[string]bool {
	out := map[string]bool{}
	settings, err := q.ListExtensionSettings(ctx)
	if err != nil {
		return out
	}
	for _, st := range settings {
		out[st.Key] = st.Featured
	}
	return out
}

// List is the market for the workspace in lang: featured first, then by
// name. The in-panel assistant does not see a content pack whose
// requirements are not all active (owner's answer O-1).
func (s *Service) List(ctx context.Context, l string) ([]api.Extension, error) {
	l = lang(l)
	vs, err := s.visible(ctx, s.q)
	if err != nil {
		return nil, err
	}
	installed := map[string]string{}
	rows, err := s.q.ListExtensionInstallations(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		installed[r.ExtensionKey] = r.Version
	}
	featured := s.featured(ctx, s.q)
	ws := s.marketWorkspace(ctx)
	assistant := forAssistant(ctx)
	out := make([]api.Extension, 0, len(vs))
	for _, v := range vs {
		if assistant && ws.hidesFromAssistant(v.row.Kind, v.manifest.Requires) {
			continue
		}
		e := api.Extension{Key: v.row.Key, Version: v.row.Version, Kind: api.ExtensionKind(v.row.Kind), Categories: v.row.Categories,
			Name: v.text(l, v.manifest.Name), Summary: v.text(l, v.manifest.Summary), IconSvg: v.row.Icon,
			Featured: featured[v.row.Key], Free: v.free(), Offer: ws.offer(v)}
		if e.Categories == nil {
			e.Categories = []string{}
		}
		if iv, ok := installed[v.row.Key]; ok {
			e.Installed, e.InstalledVersion = true, &iv
		}
		out = append(out, e)
	}
	offers := make(map[string]*api.ExtensionOffer, len(out))
	for i := range out {
		offers[out[i].Key] = &out[i].Offer
	}
	s.decorate(ctx, offers)
	slices.SortStableFunc(out, func(a, b api.Extension) int { return marketOrder(a.Featured, b.Featured, a.Name, b.Name) })
	return out, nil
}

// marketOrder sorts the market: featured first, then by name.
func marketOrder(aFeatured, bFeatured bool, a, b string) int {
	switch {
	case aFeatured && !bFeatured:
		return -1
	case bFeatured && !aFeatured:
		return 1
	}
	return compareFold(a, b)
}

func compareFold(a, b string) int {
	switch la, lb := lowerASCII(a), lowerASCII(b); {
	case la < lb:
		return -1
	case la > lb:
		return 1
	}
	return 0
}

func lowerASCII(s string) string {
	b := []byte(s)
	for i, c := range b {
		if c >= 'A' && c <= 'Z' {
			b[i] = c + 32
		}
	}
	return string(b)
}

// Detail is one extension for the workspace in lang.
func (s *Service) Detail(ctx context.Context, key, l string) (api.ExtensionDetail, error) {
	l = lang(l)
	v, err := s.find(ctx, s.q, key)
	if err != nil {
		return api.ExtensionDetail{}, err
	}
	out := api.ExtensionDetail{Key: v.row.Key, Version: v.row.Version, Kind: api.ExtensionKind(v.row.Kind), Categories: v.row.Categories,
		Name: v.text(l, v.manifest.Name), Summary: v.text(l, v.manifest.Summary), Description: v.text(l, v.manifest.Description),
		IconSvg: v.row.Icon, Featured: s.featured(ctx, s.q)[v.row.Key], Free: v.free(), Guide: v.guide(l),
		Privacy: v.privacyIn(l), Items: v.items(l), Connection: connectionSpec(v, v.row.Manifest, l)}
	if pv, err := v.previews(l); err != nil {
		// A preview that does not build hides the previews, not the page.
		s.log.ErrorContext(ctx, "extensions: a preview does not build", "key", v.row.Key, "version", v.row.Version, "err", err)
	} else {
		out.Previews = pv
	}
	if out.Categories == nil {
		out.Categories = []string{}
	}
	out.Offer = s.marketWorkspace(ctx).offer(v)
	s.decorate(ctx, map[string]*api.ExtensionOffer{v.row.Key: &out.Offer})
	// The content language the install dialog offers first.
	wl := api.Locale(lang(consent.WorkspaceLocale(ctx, s.q)))
	out.WorkspaceLanguage = &wl
	inst, err := s.q.GetExtensionInstallation(ctx, key)
	switch {
	case err == nil:
		ie, err := s.installed(ctx, s.q, inst, l)
		if err != nil {
			return out, err
		}
		out.Installed, out.Installation = true, &ie
	case !errors.Is(err, pgx.ErrNoRows):
		return out, err
	}
	return out, nil
}

// Installed lists the workspace's installations in lang.
func (s *Service) Installed(ctx context.Context, l string) ([]api.InstalledExtension, error) {
	l = lang(l)
	rows, err := s.q.ListExtensionInstallations(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.InstalledExtension, 0, len(rows))
	for _, r := range rows {
		ie, err := s.installed(ctx, s.q, r, l)
		if err != nil {
			return nil, err
		}
		out = append(out, ie)
	}
	return out, nil
}

// installed is an installation with its items; the texts come from the
// installed version.
func (s *Service) installed(ctx context.Context, q *db.Queries, inst db.ExtensionInstallation, l string) (api.InstalledExtension, error) {
	out := api.InstalledExtension{Key: inst.ExtensionKey, Version: inst.Version, Name: inst.ExtensionKey,
		Language: api.Locale(inst.Language), InstalledAt: inst.InstalledAt, InstalledBy: inst.InstalledBy, Items: []api.InstalledExtensionItem{}}
	row, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
	if err != nil {
		return out, err
	}
	if v, err := decode(row); err == nil {
		out.Name, out.IconSvg = v.text(l, v.manifest.Name), s.currentIcon(ctx, q, inst.ExtensionKey, row.Icon)
	}
	items, err := q.ListExtensionInstalledItems(ctx, inst.ID)
	if err != nil {
		return out, err
	}
	for _, it := range items {
		st, err := itemState(ctx, q, it, inst.Language)
		if err != nil {
			return out, err
		}
		out.Items = append(out.Items, itemToAPI(it, st))
	}
	return out, nil
}

// status is an installed item as it is now.
type status struct {
	exists   bool
	modified bool // changed since installing (or restoring)
	active   bool // an automation that is on
	name     string
	// meta are the Meta templates of a template draft's name and language
	// (the draft is deleted when it is submitted).
	meta []db.MessageTemplate
}

func itemToAPI(it db.ExtensionInstalledItem, st status) api.InstalledExtensionItem {
	out := api.InstalledExtensionItem{Kind: api.ExtensionItemKind(it.Kind), Key: it.ItemKey, Name: it.Name, ItemId: it.ItemID,
		Created: it.Created, Exists: st.exists, Modified: st.modified, Active: st.active, State: api.InstalledExtensionItemStatePresent}
	if st.name != "" {
		out.Name = st.name
	}
	if !st.exists {
		out.State = api.InstalledExtensionItemStateMissing
		if len(st.meta) > 0 {
			out.State = api.InstalledExtensionItemStateSubmitted
		}
	}
	if it.Kind == kindTemplateDraft {
		meta := make([]api.ExtensionMetaTemplate, 0, len(st.meta))
		for _, t := range st.meta {
			meta = append(meta, metaToAPI(t))
		}
		out.MetaTemplates = &meta
	}
	return out
}

func metaToAPI(t db.MessageTemplate) api.ExtensionMetaTemplate {
	return api.ExtensionMetaTemplate{Id: t.ID, Name: t.Name, Language: t.Language, Status: t.Status}
}

// itemState reads an installed item as it is now; l is the installation's
// language (a template draft's Meta templates).
func itemState(ctx context.Context, q *db.Queries, it db.ExtensionInstalledItem, l string) (status, error) {
	var st status
	var err error
	switch it.Kind {
	case kindTag:
		var t db.Tag
		if t, err = q.GetTag(ctx, it.ItemID); err == nil {
			st = status{exists: true, name: t.Name, modified: !strings.EqualFold(t.Name, it.Fingerprint)}
		}
	case kindGroup:
		var g db.ContactGroup
		if g, err = q.GetContactGroup(ctx, it.ItemID); err == nil {
			st = status{exists: true, name: g.Name, modified: stamp(g.UpdatedAt) != it.Fingerprint}
		}
	case kindSegment:
		var sg db.Segment
		if sg, err = q.GetSegment(ctx, it.ItemID); err == nil {
			st = status{exists: true, name: sg.Name, modified: stamp(sg.UpdatedAt) != it.Fingerprint}
		}
	case kindTemplateDraft:
		var d db.TemplateDraft
		if d, err = q.GetTemplateDraft(ctx, it.ItemID); err == nil {
			st = status{exists: true, name: d.Name, modified: stamp(d.UpdatedAt) != it.Fingerprint}
		}
	case kindAutomation:
		var a db.Automation
		if a, err = q.GetAutomation(ctx, it.ItemID); err == nil {
			st = status{exists: true, name: a.Name, active: a.Active, modified: automationStamp(a) != it.Fingerprint}
		}
	default:
		return st, nil
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return st, err
	}
	if it.Kind == kindTemplateDraft {
		name := it.Name
		if st.name != "" {
			name = st.name
		}
		if st.meta, err = q.ListPackMetaTemplates(ctx, db.ListPackMetaTemplatesParams{Name: name, Language: l}); err != nil {
			return st, err
		}
	}
	return st, nil
}

// Item kinds (extension_installed_items.kind).
const (
	kindTag           = "tag"
	kindGroup         = "group"
	kindSegment       = "segment"
	kindTemplateDraft = "template_draft"
	kindAutomation    = "automation"
)

// decorate adds billing's view to offers (Options.DecorateOffers); a
// failure is logged and leaves them bare.
func (s *Service) decorate(ctx context.Context, offers map[string]*api.ExtensionOffer) {
	if s.decorateOffers == nil {
		return
	}
	if err := s.decorateOffers(ctx, offers); err != nil {
		s.log.ErrorContext(ctx, "extensions: prices and rights could not be read; the Market shows the offers without them", "err", err)
	}
}

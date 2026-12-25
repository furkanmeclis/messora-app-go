package search

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/meilisearch/meilisearch-go"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Hit is one search result.
type Hit struct {
	Kind           Kind
	ID             uuid.UUID
	Title          string
	Subtitle       string
	URL            string
	TitleRanges    []Range
	SubtitleRanges []Range
	ContactID      *uuid.UUID
	ConversationID *uuid.UUID
	Status         string
	At             *time.Time
}

// Group is the hits of one kind.
type Group struct {
	Kind  Kind
	Total int64
	Hits  []Hit
}

// QuickAction is a panel action offered for the query.
type QuickAction struct {
	Key, Title, URL string
	Locked          bool
	Feature         string
}

// Results answer a search.
type Results struct {
	Query        string
	Engine       string // meilisearch | database
	Groups       []Group
	QuickActions []QuickAction
	// NotGranted are the kinds left out because the connected app that
	// asks was not granted their tool pack.
	NotGranted []Kind
}

// Engines of Results.
const (
	EngineMeili    = "meilisearch"
	EngineDatabase = "database"
)

// Service answers searches. The API calls it with the request's tenant in
// ctx; every engine query carries tenant_id = <that tenant> (and the inbox
// visibility filter), added here and nowhere else.
type Service struct {
	pool   *pgxpool.Pool
	engine *Engine
	plans  entitlements.Provider
	log    *slog.Logger
	// sources list the entries of the live kinds (SetSource).
	sources map[Kind]Source
	// languageOf is the panel language of a person (language; tests).
	languageOf func(ctx context.Context, p *principal.Principal) string
	// inbox describes the caller as a viewer of the inbox (nil: without
	// Departments mode).
	inbox func(ctx context.Context, p *principal.Principal) (Inbox, error)
}

// Inbox is the caller as a viewer of the inbox (conversations.Viewer,
// which this package cannot import).
type Inbox struct {
	SeesAll, DeptMode bool
	Departments       []uuid.UUID
}

// SetInbox installs the inbox viewer (Departments mode).
func (s *Service) SetInbox(fn func(ctx context.Context, p *principal.Principal) (Inbox, error)) {
	s.inbox = fn
}

// NewService returns the service; engine may be nil (database only).
func NewService(pool *pgxpool.Pool, engine *Engine, plans entitlements.Provider, log *slog.Logger) *Service {
	if log == nil {
		log = slog.Default()
	}
	s := &Service{pool: pool, engine: engine, plans: plans, log: log, sources: map[Kind]Source{}}
	s.languageOf = s.language
	return s
}

// kindRule is what a kind needs and how its hits look.
type kindRule struct {
	// anyOf: one of these permissions (or API key scopes).
	anyOf []string
	// keyAnyOf replaces anyOf for API keys, when the record's list takes
	// other scopes than permissions (empty: anyOf).
	keyAnyOf []string
	// session: signed-in members only, like the record's list. An API key
	// never finds it, whatever its scopes.
	session bool
	// member: open to every signed-in member, without a permission.
	member bool
	// feature the plan must include (empty: none).
	feature entitlements.Feature
	// pack is the MCP tool pack whose tools show the same records
	// (internal/modules/mcp/tools.go): a connected app finds the kind only
	// when it was granted that pack. noPack: no connected app finds it.
	pack string
	// title and subtitle attributes, in order of preference.
	title, subtitle []string
	// crop marks attributes shown as an excerpt around the match.
	crop []string
	// url is the panel page; the entries of a live kind carry their own.
	url func(d map[string]any, id string) string
}

// noPack marks a kind no tool pack shows yet: connected apps do not find it.
const noPack = "none"

func str(d map[string]any, k string) string {
	s, _ := d[k].(string)
	return s
}

var rules = map[Kind]kindRule{
	KindContacts: {pack: "contacts", anyOf: []string{"contacts.read"}, title: []string{"name", "profile_name", "phone", "username"}, subtitle: []string{"phone", "email", "username"},
		url: func(_ map[string]any, id string) string { return "/contacts/" + id }},
	KindConversations: {pack: "inbox", anyOf: []string{"conversations.read", "conversations.read_all"}, title: []string{"contact_name", "phone"},
		subtitle: []string{"snippet"}, crop: []string{"snippet"},
		url: func(_ map[string]any, id string) string { return "/inbox?status=all&c=" + id }},
	KindMessages: {pack: "inbox", anyOf: []string{"conversations.read", "conversations.read_all"}, title: []string{"contact_name"},
		subtitle: []string{"body"}, crop: []string{"body"},
		url: func(d map[string]any, id string) string {
			return "/inbox?status=all&c=" + str(d, "conversation_id") + "&m=" + id
		}},
	KindCampaigns: {pack: "campaigns", anyOf: []string{"campaigns.read"}, title: []string{"name"}, subtitle: []string{"template_name"},
		url: func(_ map[string]any, id string) string { return "/campaigns/" + id }},
	KindTemplates: {pack: "templates", anyOf: []string{"templates.read"}, title: []string{"name"}, subtitle: []string{"body"}, crop: []string{"body"},
		url: func(_ map[string]any, id string) string { return "/templates?id=" + id }},
	KindAutomations: {pack: "automations", anyOf: []string{"automations.read"}, title: []string{"name"}, subtitle: []string{"description"}, crop: []string{"description"},
		url: func(_ map[string]any, id string) string { return "/automations/" + id }},
	KindOffers: {pack: "templates", anyOf: []string{"templates.read"}, title: []string{"title"}, subtitle: []string{"product", "coupon_code", "description"},
		crop: []string{"description"}, url: func(_ map[string]any, id string) string { return "/templates/offers?id=" + id }},
	KindAIProfiles: {pack: "ai_profiles", anyOf: []string{"ai.read"}, session: true, feature: entitlements.AIAgents, title: []string{"name"}, subtitle: []string{"status"},
		url: func(_ map[string]any, id string) string { return "/ai-profiles/" + id }},
	KindWebhooks: {pack: "webhooks", anyOf: []string{"webhooks.manage"}, feature: entitlements.Webhooks, title: []string{"url"}, subtitle: []string{"description"},
		url: func(_ map[string]any, id string) string { return "/settings/webhooks?id=" + id }},
	KindUsers: {pack: noPack, anyOf: []string{"users.manage"}, session: true, title: []string{"name"}, subtitle: []string{"email"},
		url: func(_ map[string]any, id string) string { return "/settings/team?id=" + id }},
	KindLibrary: {pack: "library", anyOf: []string{"library.read"}, session: true, title: []string{"name"}, subtitle: []string{"folder", "kind"},
		url: func(_ map[string]any, id string) string { return "/library?asset=" + id }},
	KindGroups: {pack: "contacts", anyOf: []string{"contacts.read"}, title: []string{"name"}, subtitle: []string{"description"}, crop: []string{"description"},
		url: func(_ map[string]any, id string) string { return "/contacts/groups/" + id }},
	KindSegments: {pack: "contacts", anyOf: []string{"segments.read"}, title: []string{"name"}, subtitle: []string{"description"}, crop: []string{"description"},
		url: func(_ map[string]any, id string) string { return "/contacts/segments/" + id }},
	KindTags: {pack: "contacts", anyOf: []string{"contacts.read"}, title: []string{"name"},
		url: func(_ map[string]any, id string) string { return "/contacts/tags/" + id }},
	// The numbers are rows of one settings page. GET /channels/phone-numbers
	// takes other scopes of an API key than channels.read.
	KindPhoneNumbers: {pack: "messaging", anyOf: []string{"channels.read"}, keyAnyOf: []string{"messages.send", "templates.read", "templates.manage"},
		title: []string{"name", "phone"}, subtitle: []string{"phone"},
		url: func(map[string]any, string) string { return "/settings/phone-numbers" }},
	KindQuickReplies: {pack: "inbox", anyOf: []string{"quick_replies.read"}, session: true, title: []string{"title"}, subtitle: []string{"shortcut", "body"},
		crop: []string{"body"}, url: func(_ map[string]any, id string) string { return "/settings/quick-replies?id=" + id }},
	// Every member sees the company's tickets (GET /support/tickets).
	KindSupportTickets: {pack: "support", session: true, member: true, title: []string{"subject"}, subtitle: []string{"number"},
		url: func(_ map[string]any, id string) string { return "/support/" + id }},
	KindPresets:    {pack: "automations", anyOf: []string{"automations.read"}, session: true},
	KindExtensions: {pack: "market", anyOf: []string{"extensions.manage"}, session: true},
	KindHelp:       {pack: "insights", session: true, member: true},
}

// allowed reports whether p may search kind k under plan.
func allowed(p *principal.Principal, plan entitlements.Plan, k Kind) bool {
	r := rules[k]
	if r.feature != "" && !plan.Has(r.feature) {
		return false
	}
	if r.session && p.Kind != principal.KindUser {
		return false
	}
	if p.MCP != nil && !granted(p.MCP, r.pack) {
		return false
	}
	if r.member {
		return true
	}
	anyOf := r.anyOf
	if p.Kind == principal.KindAPIKey && len(r.keyAnyOf) > 0 {
		anyOf = r.keyAnyOf
	}
	for _, perm := range anyOf {
		if p.Has(perm) {
			return true
		}
	}
	return false
}

// granted reports whether connection c was granted pack.
func granted(c *principal.MCP, pack string) bool {
	return pack != "" && pack != noPack && slices.Contains(c.Scopes, pack)
}

// notGranted are the kinds among kinds that the member behind a connected
// app may search and the connection may not. A kind no pack shows (the
// team's members) is left out: no connection can be granted it.
func notGranted(p *principal.Principal, plan entitlements.Plan, kinds []Kind) []Kind {
	if p.MCP == nil {
		return nil
	}
	member := *p
	member.MCP = nil
	var out []Kind
	for _, k := range AllKinds {
		if containsKind(kinds, k) && rules[k].pack != noPack && allowed(&member, plan, k) && !allowed(p, plan, k) {
			out = append(out, k)
		}
	}
	return out
}

// defaultKinds are the kinds searched when the caller names none: every
// kind, except that the mobile app gets laterKinds only when it asks for
// them. Version 1.0.1 would show them without a title and open the wrong
// screen. The assistant runs on the server, also in the app.
func defaultKinds(p *principal.Principal) []Kind {
	if !p.Mobile() || p.Assistant != nil {
		return AllKinds
	}
	out := make([]Kind, 0, len(AllKinds))
	for _, k := range AllKinds {
		if !containsKind(laterKinds, k) {
			out = append(out, k)
		}
	}
	return out
}

// visibility is the inbox rule as an engine filter (conversations.go):
// without read_all, only conversations assigned to the caller or nobody.
func visibility(p *principal.Principal, k Kind) []string {
	return inboxVisibility(p, k, Inbox{SeesAll: p.Has("conversations.read_all")})
}

// inboxVisibility is the one visibility rule of the inbox (conversations.
// Viewer) as an engine filter. Outside Departments mode: assigned to the
// caller or to nobody. In it: assigned to the caller, or (not while
// routing runs) the caller's departments or a read-only grant (readers:
// the user, or "dept:<id>" of their departments); a user without a
// department sees unassigned conversations without one.
func inboxVisibility(p *principal.Principal, k Kind, v Inbox) []string {
	if k == KindLibrary {
		// A private library file is its uploader's only (docs/LIBRARY.md).
		return []string{`visibility = "team" OR owner = "` + p.ID.String() + `"`}
	}
	if (k != KindConversations && k != KindMessages) || v.SeesAll || p.Has("conversations.read_all") {
		return nil
	}
	me := p.ID.String()
	if !v.DeptMode {
		return []string{`assignee IN ["none", "` + me + `"]`}
	}
	readers := []string{strconv.Quote(me)}
	for _, d := range v.Departments {
		readers = append(readers, strconv.Quote("dept:"+d.String()))
	}
	inner := `(assignee = "none" AND department = "none")`
	if len(v.Departments) > 0 {
		ids := make([]string, len(v.Departments))
		for i, d := range v.Departments {
			ids[i] = strconv.Quote(d.String())
		}
		inner = `department IN [` + strings.Join(ids, ", ") + `]`
	}
	return []string{`assignee = "` + me + `" OR (department != "pending" AND (` + inner + ` OR readers IN [` + strings.Join(readers, ", ") + `]))`}
}

// Search answers q for p in the tenant of ctx. kinds empty means every
// kind (defaultKinds); limit is per kind.
func (s *Service) Search(ctx context.Context, p *principal.Principal, q string, kinds []Kind, limit int) (Results, error) {
	tid, ok := tenant.FromCtx(ctx)
	if !ok || tid == uuid.Nil || tenant.IsSystem(ctx) || p == nil || (p.TenantID != uuid.Nil && p.TenantID != tid) {
		return Results{}, errors.New("search: no tenant")
	}
	q = strings.TrimSpace(q)
	if len(kinds) == 0 {
		kinds = defaultKinds(p)
	}
	limit = max(1, min(limit, 20))
	plan, err := entitlements.For(ctx, s.plans)
	if err != nil {
		return Results{}, err
	}
	out := Results{Query: q, Engine: EngineMeili, Groups: []Group{}, NotGranted: notGranted(p, plan, kinds)}
	if p.Kind == principal.KindUser {
		out.QuickActions = quickActions(p, plan, q)
	}
	if out.QuickActions == nil {
		out.QuickActions = []QuickAction{}
	}
	if q == "" {
		return out, nil
	}
	var want []Kind
	for _, k := range AllKinds {
		if containsKind(kinds, k) && allowed(p, plan, k) {
			want = append(want, k)
		}
	}
	if len(want) == 0 {
		return out, nil
	}
	indexed := without(want, liveKinds)
	live := s.live(ctx, p, q, want, limit)
	if len(indexed) == 0 {
		out.Groups = append(out.Groups, live()...)
		return out, nil
	}
	if s.engine.Healthy(ctx) {
		groups, err := s.meili(ctx, tid, p, q, indexed, limit)
		if err == nil && phonePart(q) && containsKind(want, KindContacts) && !hasGroup(groups, KindContacts) {
			// The engine finds words from their start; people remember the
			// last digits of a number.
			var g Group
			if g, err = s.fallbackContacts(ctx, q, limit); err == nil && len(g.Hits) > 0 {
				groups = append(groups, g)
			}
		}
		if err == nil {
			out.Groups = inOrder(groups, live())
			return out, nil
		}
		if !errors.Is(err, errNotReady) { // logged when the indexes were refused
			s.log.WarnContext(ctx, "search engine failed; answering from the database", "err", err)
		}
	}
	out.Engine = EngineDatabase
	if containsKind(want, KindContacts) {
		g, err := s.fallbackContacts(ctx, q, limit)
		if err != nil {
			return out, err
		}
		if len(g.Hits) > 0 {
			out.Groups = append(out.Groups, g)
		}
	}
	out.Groups = inOrder(out.Groups, live())
	return out, nil
}

// inOrder joins groups in the order of AllKinds.
func inOrder(a, b []Group) []Group {
	out := append(append(make([]Group, 0, len(a)+len(b)), a...), b...)
	slices.SortStableFunc(out, func(x, y Group) int { return slices.Index(AllKinds, x.Kind) - slices.Index(AllKinds, y.Kind) })
	return out
}

func hasGroup(gs []Group, k Kind) bool {
	return slices.ContainsFunc(gs, func(g Group) bool { return g.Kind == k })
}

// phonePart reports whether q is typed like (part of) a phone number.
func phonePart(q string) bool {
	return len(digits(q)) >= 3 && strings.Trim(q, "0123456789 +-().") == ""
}

func containsKind(ks []Kind, k Kind) bool {
	for _, x := range ks {
		if x == k {
			return true
		}
	}
	return false
}

func (s *Service) meili(ctx context.Context, tid uuid.UUID, p *principal.Principal, q string, kinds []Kind, limit int) ([]Group, error) {
	inbox := Inbox{SeesAll: p.Has("conversations.read_all")}
	if s.inbox != nil && (containsKind(kinds, KindConversations) || containsKind(kinds, KindMessages)) {
		var err error
		if inbox, err = s.inbox(ctx, p); err != nil {
			return nil, err
		}
	}
	query := func(k Kind) *meilisearch.SearchRequest {
		r := rules[k]
		filter := append([]string{tenantFilter(tid)}, inboxVisibility(p, k, inbox)...)
		hl := append(append([]string{}, r.title...), r.subtitle...)
		return &meilisearch.SearchRequest{
			IndexUID: s.engine.Index(k), Query: q, Limit: int64(limit), Filter: filter,
			AttributesToHighlight: hl, HighlightPreTag: preTag, HighlightPostTag: postTag,
			AttributesToCrop: r.crop, CropLength: 24, CropMarker: "…",
		}
	}
	engineCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	results, missing, err := s.engine.search(engineCtx, kinds, query)
	if err != nil {
		return nil, err
	}
	groups := []Group{}
	if containsKind(missing, KindContacts) {
		// Contacts never go missing: the database knows them too. They are
		// the first group (AllKinds).
		g, err := s.fallbackContacts(ctx, q, limit)
		if err != nil {
			return nil, err
		}
		if len(g.Hits) > 0 {
			groups = append(groups, g)
		}
	}
	for _, r := range results {
		k := r.kind
		g := Group{Kind: k, Total: r.res.EstimatedTotalHits}
		for _, raw := range r.res.Hits {
			h, ok := toHit(k, tid, raw, q)
			if ok && k == KindLibrary && !libraryVisible(p, raw) {
				ok = false // defence in depth, like the tenant check
			}
			if ok {
				g.Hits = append(g.Hits, h)
			}
		}
		if len(g.Hits) > 0 {
			g.Total = max(g.Total, int64(len(g.Hits)))
			groups = append(groups, g)
		}
	}
	return groups, nil
}

// toHit turns an engine hit into a Hit. A hit of another tenant can never
// come back (the filter), but it is checked again: defence in depth.
func toHit(k Kind, tid uuid.UUID, raw meilisearch.Hit, q string) (Hit, bool) {
	doc := map[string]any{}
	for key, v := range raw {
		if key == "_formatted" {
			continue
		}
		var x any
		if json.Unmarshal(v, &x) == nil {
			doc[key] = x
		}
	}
	if str(doc, "tenant_id") != tid.String() {
		return Hit{}, false
	}
	formatted := map[string]any{}
	if f, ok := raw["_formatted"]; ok {
		_ = json.Unmarshal(f, &formatted)
	}
	idStr := str(doc, "id")
	switch k { // docID
	case KindUsers:
		idStr = str(doc, "user_id")
	case KindSupportTickets:
		idStr = str(doc, "ticket_id")
	}
	id, err := uuid.Parse(idStr)
	if err != nil {
		return Hit{}, false
	}
	r := rules[k]
	h := Hit{Kind: k, ID: id, URL: r.url(doc, id.String()), Status: str(doc, "status")}
	h.Title, h.TitleRanges = pick(r.title, doc, formatted, q, false)
	h.Subtitle, h.SubtitleRanges = pick(r.subtitle, doc, formatted, q, true)
	if h.Subtitle == h.Title {
		h.Subtitle, h.SubtitleRanges = "", nil
	}
	if c, err := uuid.Parse(str(doc, "contact_id")); err == nil {
		h.ContactID = &c
	}
	if c, err := uuid.Parse(str(doc, "conversation_id")); err == nil {
		h.ConversationID = &c
	}
	if at, ok := doc["at"].(float64); ok && (k == KindMessages || k == KindConversations) {
		t := time.Unix(int64(at), 0).UTC()
		h.At = &t
	}
	return h, true
}

// pick returns the first non-empty attribute (with preferMatch, the first
// one with a match: a subtitle shows the phone a number search matched)
// with its highlighted ranges (the engine's, else a folded comparison). A
// title stays the record's name whatever matched.
func pick(attrs []string, doc, formatted map[string]any, q string, preferMatch bool) (string, []Range) {
	first, firstRanges := "", []Range(nil)
	for _, a := range attrs {
		plain := str(doc, a)
		if plain == "" {
			continue
		}
		text, ranges := plain, []Range(nil)
		if f := str(formatted, a); f != "" {
			text, ranges = parseTagged(f)
		}
		if len(ranges) == 0 {
			ranges = Highlight(text, q)
		}
		if len(ranges) > 0 && (preferMatch || first == "") {
			return text, ranges
		}
		if !preferMatch && first == "" {
			return text, ranges
		}
		if first == "" {
			first, firstRanges = text, ranges
		}
	}
	return first, firstRanges
}

// fallbackContacts searches contacts in PostgreSQL while the engine is
// down: name, profile name and e-mail contain the folded query, the phone
// contains its digits, or the WhatsApp username contains it (with or
// without "@").
func (s *Service) fallbackContacts(ctx context.Context, q string, limit int) (Group, error) {
	folded := likeEscape(Fold(q))
	// "0532 411" is stored as +90532411…
	d := strings.TrimLeft(digits(q), "0")
	if len(d) < 3 {
		d = ""
	}
	rows, err := s.pool.Query(ctx, `SELECT id, name, profile_name, coalesce(phone_e164, ''), contact_wa_username(id), coalesce(email, '') FROM contacts c
		WHERE translate(lower(name || ' ' || profile_name || ' ' || coalesce(email, '')), 'çğıöşüâîû' || U&'\0307', 'cgiosuaiu') LIKE '%' || $1 || '%'
		   OR ($2 <> '' AND phone_e164 LIKE '%' || $2 || '%')
		   OR ($4 <> '' AND EXISTS (SELECT 1 FROM contact_identities i
			WHERE i.contact_id = c.id AND i.kind = 'username' AND i.value ILIKE '%' || $4 || '%'))
		ORDER BY updated_at DESC LIMIT $3`, folded, d, limit, likeEscape(strings.TrimPrefix(strings.TrimSpace(q), "@")))
	if err != nil {
		return Group{}, err
	}
	defer rows.Close()
	g := Group{Kind: KindContacts}
	for rows.Next() {
		var id uuid.UUID
		var name, profile, phone, username, email string
		if err := rows.Scan(&id, &name, &profile, &phone, &username, &email); err != nil {
			return g, err
		}
		title := name
		if title == "" {
			title = firstNonEmpty(profile, phone, handle(username))
		}
		sub := phone
		if title == phone || phone == "" {
			sub = email
		}
		g.Hits = append(g.Hits, Hit{Kind: KindContacts, ID: id, Title: title, Subtitle: sub, URL: "/contacts/" + id.String(),
			TitleRanges: Highlight(title, q), SubtitleRanges: Highlight(sub, q)})
	}
	g.Total = int64(len(g.Hits))
	return g, rows.Err()
}

// libraryVisible: a team file, or the caller's own private one.
func libraryVisible(p *principal.Principal, raw meilisearch.Hit) bool {
	var vis, owner string
	_ = json.Unmarshal(raw["visibility"], &vis)
	_ = json.Unmarshal(raw["owner"], &owner)
	return vis == "team" || (owner != "" && owner == p.ID.String())
}

func likeEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// action is a quick action: what it needs and the words that find it.
type action struct {
	key, title, url string
	perm            string // required permission; empty with member set
	member          bool   // open to every signed-in member (no permission)
	feature         entitlements.Feature
	words           string // Turkish and English keywords, folded on match
}

var actions = []action{
	{key: "campaign.create", title: "New campaign", url: "/campaigns/new", perm: "campaigns.create",
		words: "yeni kampanya oluştur başlat gönder toplu new campaign create broadcast send"},
	{key: "contact.create", title: "Add contact", url: "/contacts?new=1", perm: "contacts.create",
		words: "kişi ekle yeni müşteri numara add contact new customer"},
	{key: "library.upload", title: "Upload a file", url: "/library?upload=1", perm: "library.upload",
		words: "dosya yükle görsel resim video belge kütüphane medya upload file image video document library media"},
	{key: "contact.import", title: "Import contacts", url: "/contacts/import", perm: "contacts.import",
		words: "kişileri içe aktar dosya yükle excel csv liste import contacts upload file"},
	{key: "template.create", title: "Create template", url: "/templates/new", perm: "templates.manage",
		words: "şablon oluştur yeni mesaj şablonu create template new message"},
	{key: "automation.create", title: "Create automation", url: "/automations/new", perm: "automations.manage",
		words: "otomasyon oluştur yeni akış create automation flow workflow new"},
	{key: "offer.create", title: "Create offer", url: "/templates/offers/new", perm: "templates.manage",
		words: "teklif kampanya indirim kupon oluştur create offer discount coupon"},
	{key: "group.create", title: "Create a group", url: "/contacts/groups?new=1", perm: "contacts.update",
		words: "grup oluştur yeni kişi grubu liste create group new contact list"},
	{key: "segment.create", title: "Create a segment", url: "/contacts/segments/new", perm: "segments.manage",
		words: "segment oluştur yeni kitle filtre create segment new audience filter"},
	{key: "ai_profile.create", title: "Create AI agent", url: "/ai-profiles/new", perm: "ai.manage", feature: entitlements.AIAgents,
		words: "yapay zeka ai ajan asistan oluştur create ai agent assistant bot"},
	{key: "webhook.create", title: "Add webhook", url: "/settings/webhooks?new=1", perm: "webhooks.manage", feature: entitlements.Webhooks,
		words: "webhook ekle uç nokta entegrasyon add webhook endpoint integration"},
	{key: "user.invite", title: "Invite a teammate", url: "/settings/team?invite=1", perm: "users.manage",
		words: "ekip arkadaşı davet kullanıcı ekle invite teammate user team member"},
	{key: "settings.open", title: "Open settings", url: "/settings", perm: "settings.read",
		words: "ayarlar ayarlara git yapılandırma settings preferences configuration"},
	{key: "market.open", title: "Open the market", url: "/market", perm: "extensions.manage",
		words: "market eklenti uzantı mağaza paket aç extension add-on store marketplace open"},
	{key: "partner.open", title: "Open my customers", url: "/partner/customers", perm: "partner.read", feature: entitlements.Partner,
		words: "müşterilerim alt müşteri iş ortağı partner sağlayıcı kredi bakiye bakiyesi my customers sub-customer provider credits balance open"},
	{key: "partner.usage", title: "See the usage report", url: "/partner/usage", perm: "partner.read", feature: entitlements.Partner,
		words: "kullanım raporu tüketim gönderim kredi bakiye bakiyesi harcama iş ortağı partner sağlayıcı usage report consumption sends credits balance spend provider"},
	{key: "support.ticket_create", title: "Contact support", url: "/support/new", member: true,
		words: "destek talebi yardım sorun bildir iletişim support ticket help problem contact"},
}

// quickActions are the actions p may take whose words match q (all of
// them for an empty query); a feature outside the plan locks the action,
// or leaves it out when the feature is admitted by application only.
func quickActions(p *principal.Principal, plan entitlements.Plan, q string) []QuickAction {
	words := strings.Fields(Fold(q))
	var out []QuickAction
	for _, a := range actions {
		if p.ReadOnly() || (a.member && p.Kind != principal.KindUser) || (!a.member && !p.Has(a.perm)) {
			continue
		}
		hay := Fold(a.words + " " + a.title)
		match := true
		for _, w := range words {
			if !containsWordPrefix(hay, w) {
				match = false
				break
			}
		}
		if !match {
			continue
		}
		qa := QuickAction{Key: a.key, Title: a.title, URL: a.url}
		if a.feature != "" && !plan.Has(a.feature) {
			// A feature admitted by application (partner) is not an
			// upgrade to offer: the action is left out, not locked.
			if entitlements.AdmissionOnly(a.feature) {
				continue
			}
			qa.Locked, qa.Feature = true, string(a.feature)
		}
		out = append(out, qa)
	}
	return out
}

// containsWordPrefix reports whether a word of hay starts with w.
func containsWordPrefix(hay, w string) bool {
	for _, x := range strings.Fields(hay) {
		if strings.HasPrefix(x, w) {
			return true
		}
	}
	return false
}

// SetEngine replaces the engine (tests start one after the API is mounted).
func (s *Service) SetEngine(e *Engine) { s.engine = e }

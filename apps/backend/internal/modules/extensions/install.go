package extensions

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts/segment"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Install is what a member asked: the declaration's version, the
// language it was shown in and the language of the content (default the
// workspace language).
type Install struct {
	Key             string
	PrivacyVersion  int64
	Lang            string
	ContentLanguage string
}

// Install records the acceptance and installs the extension in one
// transaction. created is false when it was installed already (the
// installation is returned as it is). The workspace's offer decides first:
// an extension the plan does not offer, one whose requirements are not
// installed and one sold without a right are refused (offer.go). The
// workspace's cached plan is dropped after a new installation.
func (s *Service) Install(ctx context.Context, in Install) (out api.InstalledExtension, created bool, err error) {
	defer func() {
		if err == nil && created {
			s.invalidate(ctx)
			if s.onInstalled != nil {
				s.onInstalled(ctx, in.Key)
			}
		}
	}()
	actor := principal.From(ctx)
	meta := principal.Meta(ctx)
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		// The workspace's installations lock: a removal of an extension
		// this one requires waits, and so does a concurrent install, until
		// this commits (Uninstall takes the same lock).
		if err := LockInstallations(ctx, tx); err != nil {
			return err
		}
		q := db.New(tx)
		v, err := s.find(ctx, q, in.Key)
		if err != nil {
			return err
		}
		workspaceLang := lang(consent.WorkspaceLocale(ctx, q))
		itemsLang := workspaceLang
		if in.ContentLanguage != "" {
			itemsLang = lang(in.ContentLanguage)
		}
		if existing, err := q.GetExtensionInstallation(ctx, in.Key); err == nil {
			out, err = s.installed(ctx, q, existing, itemsLang)
			return err
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if err := s.offered(ctx, q, v); err != nil {
			return err
		}
		if in.PrivacyVersion != v.privacy.Version {
			return apperr.Conflict("PRIVACY_DECLARATION_CHANGED", "The privacy declaration changed; read it again before installing.")
		}
		shown := lang(in.Lang)
		if in.Lang == "" {
			shown = workspaceLang
		}
		cp := consentParams(v, shown, actor, meta)
		if err := q.InsertExtensionConsent(ctx, cp); err != nil {
			return err
		}
		by := memberID(actor)
		inst, err := q.InsertExtensionInstallation(ctx, db.InsertExtensionInstallationParams{ExtensionKey: v.row.Key,
			Version: v.row.Version, Language: itemsLang, InstalledBy: by})
		if err != nil {
			if isUnique(err) {
				return apperr.Conflict("ALREADY_INSTALLING", "The extension is being installed; try again in a moment.")
			}
			return err
		}
		items, err := createItems(ctx, q, v, inst.ID, itemsLang, by)
		if err != nil {
			return err
		}
		if err := s.stateChanged(ctx, tx, v.row.Key, true); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "extension.install", EntityType: "extension_installation", EntityID: &inst.ID,
			Changes: map[string]any{"extension": v.row.Key, "version": v.row.Version, "privacy_version": v.privacy.Version,
				"privacy_text_hash": cp.TextHash, "language": itemsLang, "items": items}}); err != nil {
			return err
		}
		out, err = s.installed(ctx, q, inst, itemsLang)
		created = true
		return err
	})
	return out, created, err
}

// InstallIncluded installs extension key in workspace tid for platform
// work (a partner approval opening the provider's workspace) when the
// workspace's plan includes it; the offer rules apply as for a member's
// install. No member accepted a privacy declaration, so no consent row is
// written: the caller records the platform admin's action in the platform
// audit log. created is false when it was installed already.
func (s *Service) InstallIncluded(ctx context.Context, tid uuid.UUID, key string) (created bool, err error) {
	ctx = tenant.Enter(ctx, tid)
	defer func() {
		if err == nil && created {
			s.invalidate(ctx)
		}
	}()
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		if err := LockInstallations(ctx, tx); err != nil {
			return err
		}
		q := db.New(tx)
		v, err := s.find(ctx, q, key)
		if err != nil {
			return err
		}
		if _, err := q.GetExtensionInstallation(ctx, key); err == nil {
			return nil
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if err := s.offered(ctx, q, v); err != nil {
			return err
		}
		if _, err := q.InsertExtensionInstallation(ctx, db.InsertExtensionInstallationParams{ExtensionKey: v.row.Key,
			Version: v.row.Version, Language: lang(consent.WorkspaceLocale(ctx, q))}); err != nil {
			return err
		}
		created = true
		return s.stateChanged(ctx, tx, v.row.Key, true)
	})
	return created, err
}

// offered refuses installing v when the workspace's plan does not offer it,
// an extension it requires is not installed or it is sold without a right.
func (s *Service) offered(ctx context.Context, q *db.Queries, v version) error {
	ws, err := s.workspaceOf(ctx, q, true)
	if err != nil {
		return err
	}
	rows, err := q.ListExtensionInstallations(ctx)
	if err != nil {
		return err
	}
	installed := make(map[string]bool, len(rows))
	for _, r := range rows {
		installed[r.ExtensionKey] = true
	}
	if v.row.Kind == kindContent && ws.known {
		installed = readyRequirements(installed, ws.plan)
	}
	return installRefusal(v.row.Key, ws.offer(v), installed)
}

// readyRequirements narrows the installed extensions to those a content
// pack may build on (owner's rule: a pack installs only while its module
// is active): installed and active in the workspace. A paused or lapsed
// one counts as missing (409 EXTENSION_REQUIRES). A plan without the
// extension system has no states and keeps every installed one.
func readyRequirements(installed map[string]bool, plan entitlements.Plan) map[string]bool {
	out := make(map[string]bool, len(installed))
	for k := range installed {
		if st := plan.Extension(k); st == "" || st == entitlements.ExtActive {
			out[k] = true
		}
	}
	return out
}

// requiredBy are the other installed extensions whose installed version
// requires key. A version whose requires do not decode is logged and
// skipped: it does not block every removal.
func (s *Service) requiredBy(ctx context.Context, q *db.Queries, key string) ([]string, error) {
	rows, err := q.ListInstalledExtensionRequires(ctx)
	if err != nil {
		return nil, err
	}
	req := make(map[string][]string, len(rows))
	for _, r := range rows {
		var keys []string
		if err := json.Unmarshal(r.Requires, &keys); err != nil {
			s.log.ErrorContext(ctx, "extensions: an installed version's requires do not decode", "key", r.ExtensionKey,
				"version", r.Version, "err", err)
			continue
		}
		req[r.ExtensionKey] = keys
	}
	return dependents(key, req), nil
}

// LockInstallations takes the context workspace's installations lock until
// tx ends (a transaction-level advisory lock keyed by the tenant id):
// installing and removing extensions of one workspace run one at a time,
// so "a main extension stays while one requiring it is installed" holds.
func LockInstallations(ctx context.Context, tx pgx.Tx) error {
	_, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('extension_installations:' || $1::text, 0))`,
		tenant.ID(ctx).String())
	return err
}

// memberID is the acting member (nil for an API key or no principal).
func memberID(p *principal.Principal) *uuid.UUID {
	if p == nil || p.Kind != principal.KindUser || p.ID == uuid.Nil {
		return nil
	}
	id := p.ID
	return &id
}

func consentParams(v version, l string, actor *principal.Principal, meta principal.RequestMeta) db.InsertExtensionConsentParams {
	p := db.InsertExtensionConsentParams{ExtensionKey: v.row.Key, Version: v.row.Version, PrivacyVersion: v.privacy.Version,
		Language: l, TextHash: v.privacyIn(l).TextHash, UserAgent: truncate(meta.UserAgent, 500), UserID: memberID(actor)}
	if meta.IP.IsValid() {
		ip := meta.IP
		p.Ip = &ip
	}
	return p
}

func truncate(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

func isUnique(err error) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505"
}

// stamp is the fingerprint of a row's last change.
func stamp(updatedAt interface{ UnixMicro() int64 }) string {
	return strconv.FormatInt(updatedAt.UnixMicro(), 10)
}

// createItems creates a content pack's items in lang and records them.
// Tags, groups and segments of the same name are used instead of created.
// It returns the counts per kind (audit).
func createItems(ctx context.Context, q *db.Queries, v version, instID uuid.UUID, l string, by *uuid.UUID) (map[string]int, error) {
	c := v.content
	counts := map[string]int{}
	record := func(kind, key string, id uuid.UUID, name string, created bool, fp string) error {
		counts[kind]++
		return q.InsertExtensionInstalledItem(ctx, db.InsertExtensionInstalledItemParams{InstallationID: instID, Kind: kind,
			ItemKey: key, ItemID: id, Name: name, Created: created, Fingerprint: fp})
	}

	// Tags first: segments and automations name them.
	tagNames := map[string]string{}
	for _, t := range c.Tags {
		name := t.Name.In(l)
		tag, err := q.FindTagByName(ctx, name)
		created := false
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			if tag, err = q.UpsertTag(ctx, db.UpsertTagParams{Name: name, Color: t.Color}); err != nil {
				return nil, err
			}
			created = true
		case err != nil:
			return nil, err
		}
		tagNames[t.ID] = tag.Name
		if err := record(kindTag, t.ID, tag.ID, tag.Name, created, tag.Name); err != nil {
			return nil, err
		}
	}

	for _, g := range c.Groups {
		name := g.Name.In(l)
		group, err := q.FindContactGroupByName(ctx, name)
		created := false
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			if group, err = q.InsertContactGroup(ctx, db.InsertContactGroupParams{Name: name, Description: g.Description.In(l), CreatedBy: by}); err != nil {
				return nil, err
			}
			created = true
		case err != nil:
			return nil, err
		}
		if err := record(kindGroup, g.ID, group.ID, group.Name, created, stamp(group.UpdatedAt)); err != nil {
			return nil, err
		}
	}

	for _, sg := range c.Segments {
		name := sg.Name.In(l)
		seg, err := q.FindSegmentByName(ctx, name)
		created := false
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			def, err := registry.Localize(sg.Definition, l, tagNames)
			if err != nil {
				return nil, fmt.Errorf("extensions: segment %s: %w", sg.ID, err)
			}
			if _, err := segment.Parse(def); err != nil {
				return nil, fmt.Errorf("extensions: segment %s: %w", sg.ID, err)
			}
			if seg, err = q.InsertSegment(ctx, db.InsertSegmentParams{Name: name, Description: sg.Description.In(l), Definition: def, CreatedBy: by}); err != nil {
				return nil, err
			}
			created = true
		case err != nil:
			return nil, err
		}
		if err := record(kindSegment, sg.ID, seg.ID, seg.Name, created, stamp(seg.UpdatedAt)); err != nil {
			return nil, err
		}
	}

	// A draft an earlier installation of the pack left behind (it was
	// edited, so removing kept it) is linked again instead of doubled; it is
	// not the installation's own, so removing keeps it.
	source := "extension:" + v.row.Key
	left := map[string]db.TemplateDraft{}
	for _, t := range c.Templates {
		d, err := q.FindPackTemplateDraft(ctx, db.FindPackTemplateDraftParams{Source: source, Name: t.Name.In(l), Language: l})
		switch {
		case err == nil:
			left[t.ID] = d
		case !errors.Is(err, pgx.ErrNoRows):
			return nil, err
		}
	}
	if err := checkDraftRoom(ctx, q, len(c.Templates)-len(left)); err != nil {
		return nil, err
	}
	for _, t := range c.Templates {
		if d, ok := left[t.ID]; ok {
			if err := record(kindTemplateDraft, t.ID, d.ID, d.Name, false, stamp(d.UpdatedAt)); err != nil {
				return nil, err
			}
			continue
		}
		d, err := insertDraft(ctx, q, t, l, source, by)
		if err != nil {
			return nil, err
		}
		if err := record(kindTemplateDraft, t.ID, d.ID, d.Name, true, stamp(d.UpdatedAt)); err != nil {
			return nil, err
		}
	}

	for _, a := range c.Automations {
		d, err := automationDraft(a, l, tagNames)
		if err != nil {
			return nil, err
		}
		// The same goes for an automation of the pack's name and trigger.
		row, err := q.FindPackAutomation(ctx, db.FindPackAutomationParams{Name: d.Name, TriggerType: d.TriggerType})
		switch {
		case err == nil:
			if err := record(kindAutomation, a.ID, row.ID, row.Name, false, automationStamp(row)); err != nil {
				return nil, err
			}
			continue
		case !errors.Is(err, pgx.ErrNoRows):
			return nil, err
		}
		d.CreatedBy = by
		row, err = automation.CreateDisabled(ctx, q, d)
		if err != nil {
			return nil, fmt.Errorf("extensions: automation %s: %w", a.ID, err)
		}
		if err := record(kindAutomation, a.ID, row.ID, row.Name, true, automationStamp(row)); err != nil {
			return nil, err
		}
	}
	return counts, nil
}

// checkDraftRoom refuses adding n template drafts past the workspace's
// limit.
func checkDraftRoom(ctx context.Context, q *db.Queries, n int) error {
	if n <= 0 {
		return nil
	}
	have, err := q.CountTemplateDrafts(ctx)
	if err != nil {
		return err
	}
	if have+int64(n) > channels.MaxTemplateDrafts {
		return apperr.Conflict("TOO_MANY_DRAFTS", fmt.Sprintf("Delete some template drafts first: the pack adds %d and a workspace keeps at most %d.",
			n, channels.MaxTemplateDrafts))
	}
	return nil
}

func insertDraft(ctx context.Context, q *db.Queries, t registry.ContentTemplate, l, source string, by *uuid.UUID) (db.TemplateDraft, error) {
	comps, err := Components(t, l)
	if err != nil {
		return db.TemplateDraft{}, err
	}
	return q.InsertTemplateDraft(ctx, db.InsertTemplateDraftParams{Name: t.Name.In(l), Language: l, Category: t.Category,
		Components: comps, Source: source, CreatedBy: by})
}

func automationStamp(a db.Automation) string {
	return strconv.Itoa(int(a.Version)) + ":" + stamp(a.UpdatedAt)
}

func automationDraft(a registry.ContentAutomation, l string, tags map[string]string) (automation.Draft, error) {
	trig, err := registry.Localize(a.Trigger, l, tags)
	if err != nil {
		return automation.Draft{}, fmt.Errorf("extensions: automation %s: %w", a.ID, err)
	}
	steps, err := registry.Localize(a.Steps, l, tags)
	if err != nil {
		return automation.Draft{}, fmt.Errorf("extensions: automation %s: %w", a.ID, err)
	}
	var setup []automation.SetupItem
	for _, it := range a.Setup {
		setup = append(setup, automation.SetupItem{StepID: it.StepID, Field: it.Field, Label: it.Label.In(l)})
	}
	return automation.Draft{Name: a.Name.In(l), Description: a.Description.In(l), TriggerType: a.TriggerType, Trigger: trig,
		Steps: steps, Setup: setup}, nil
}

// Components are a template's draft components in lang, the shape the
// template editor reads (HEADER, BODY with examples, FOOTER, BUTTONS).
func Components(t registry.ContentTemplate, l string) (json.RawMessage, error) {
	comps := []map[string]any{}
	if h := t.Header.In(l); h != "" {
		comps = append(comps, map[string]any{"type": "HEADER", "format": "TEXT", "text": h})
	}
	body := map[string]any{"type": "BODY", "text": t.Body.In(l)}
	examples := t.Examples[l]
	if examples == nil {
		examples = t.Examples[registry.Fallback]
	}
	if len(examples) > 0 {
		body["example"] = map[string]any{"body_text": [][]string{examples}}
	}
	comps = append(comps, body)
	if f := t.Footer.In(l); f != "" {
		comps = append(comps, map[string]any{"type": "FOOTER", "text": f})
	}
	if len(t.Buttons) > 0 {
		buttons := make([]map[string]any, len(t.Buttons))
		for i, b := range t.Buttons {
			buttons[i] = map[string]any{"type": "QUICK_REPLY", "text": b.In(l)}
		}
		comps = append(comps, map[string]any{"type": "BUTTONS", "buttons": buttons})
	}
	return json.Marshal(comps)
}

// Kept reasons of an uninstallation.
const (
	reasonExisted     = api.Existed
	reasonModified    = api.Modified
	reasonHasContacts = api.HasContacts
	reasonHasMembers  = api.HasMembers
	reasonInUse       = api.InUse
	reasonEnabled     = api.Enabled
	reasonHasRuns     = api.HasRuns
)

// Uninstall removes the installation and the items it created that are
// unchanged and unused; the others stay and are reported with the reason.
// deleteMeta first deletes every Meta template of the pack's drafts (any
// status) at Meta and in Messora; one Meta refuses is reported and stays.
// An extension other installed extensions require stays (remove those
// first); a key that is not installed answers 404 first. Both are decided
// before Meta is asked anything. A built-in has no items: only its installation goes; its data
// and the workspace's rights to it stay.
func (s *Service) Uninstall(ctx context.Context, key string, deleteMeta bool) (out api.UninstallExtensionResult, err error) {
	out = api.UninstallExtensionResult{Removed: []api.InstalledExtensionItem{}, Kept: []api.UninstallKeptItem{},
		MetaDeleted: []api.ExtensionMetaTemplate{}, MetaFailed: []api.UninstallMetaFailure{}}
	// Billing stops the renewal first: a removal it cannot follow fails
	// rather than leave the workspace paying for what it removed.
	var undo func(context.Context)
	if s.onRemoving != nil {
		if undo, err = s.onRemoving(ctx, key); err != nil {
			return out, err
		}
	}
	defer func() {
		if err == nil {
			s.invalidate(ctx)
		} else if undo != nil {
			undo(context.WithoutCancel(ctx))
		}
	}()
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		// The workspace's installations lock: no extension that requires
		// this one can be installed until the removal commits (Install
		// takes the same lock), so the dependents read below stay true.
		if err := LockInstallations(ctx, tx); err != nil {
			return err
		}
		q := db.New(tx)
		inst, err := q.GetExtensionInstallation(ctx, key)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("The extension is not installed.")
		}
		if err != nil {
			return err
		}
		deps, err := s.requiredBy(ctx, q, key)
		if err != nil {
			return err
		}
		if err := dependentsRefusal(key, deps); err != nil {
			return err
		}
		// Meta is asked only now, under the lock and after every refusal:
		// its deletions cannot be undone (they run outside this
		// transaction, through the channels service).
		if deleteMeta {
			if err := s.deleteMetaTemplates(ctx, key, &out); err != nil {
				return err
			}
		}
		items, err := q.ListExtensionInstalledItems(ctx, inst.ID)
		if err != nil {
			return err
		}
		// Automations first, tags last: what refers to a tag goes before it.
		order := map[string]int{kindAutomation: 0, kindSegment: 1, kindGroup: 2, kindTemplateDraft: 3, kindTag: 4}
		for pass := 0; pass <= 4; pass++ {
			for _, it := range items {
				if order[it.Kind] != pass {
					continue
				}
				st, err := itemState(ctx, q, it, inst.Language)
				if err != nil {
					return err
				}
				reason, err := removeItem(ctx, q, it, st)
				if err != nil {
					return err
				}
				if reason != "" {
					out.Kept = append(out.Kept, api.UninstallKeptItem{Item: itemToAPI(it, st), Reason: reason})
				} else {
					st.exists = false
					out.Removed = append(out.Removed, itemToAPI(it, st))
				}
			}
		}
		// Connections: their clean-up at the third party (webhooks) runs in
		// messora-extensions, which then deletes them and their
		// credentials; the installation's removal leaves them without it.
		conns, err := q.ListInstallationConnections(ctx, &inst.ID)
		if err != nil {
			return err
		}
		for _, c := range conns {
			if c.Status == connect.StatusRemoving {
				continue
			}
			if _, err := removeConnection(ctx, tx, q, c.ID); err != nil {
				return err
			}
		}
		if _, err := q.DeleteExtensionInstallation(ctx, inst.ID); err != nil {
			return err
		}
		if err := s.stateChanged(ctx, tx, inst.ExtensionKey, false); err != nil {
			return err
		}
		kept := map[string]string{}
		for _, k := range out.Kept {
			kept[string(k.Item.Kind)+":"+k.Item.Key] = string(k.Reason)
		}
		meta := make([]string, 0, len(out.MetaDeleted))
		for _, t := range out.MetaDeleted {
			meta = append(meta, t.Name+"/"+t.Language)
		}
		return audit.Record(ctx, q, audit.Entry{Action: "extension.uninstall", EntityType: "extension_installation", EntityID: &inst.ID,
			Changes: map[string]any{"extension": inst.ExtensionKey, "version": inst.Version, "removed": len(out.Removed), "kept": kept,
				"connections": len(conns), "meta_deleted": meta, "meta_failed": len(out.MetaFailed)}})
	})
	return out, err
}

// deleteMetaTemplates deletes the Meta templates of an installation's
// template drafts through the channels service (at Meta, then in
// Messora), on its own connections, not in the uninstall's transaction
// (which holds the installations lock meanwhile): Meta's answer is not
// undone by a rollback. A template Meta refuses is reported and stays.
func (s *Service) deleteMetaTemplates(ctx context.Context, key string, out *api.UninstallExtensionResult) error {
	inst, err := s.q.GetExtensionInstallation(ctx, key)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("The extension is not installed.")
	}
	if err != nil {
		return err
	}
	if s.deleteTemplate == nil {
		// The server always wires the channels service; only a
		// misconfigured build gets here.
		return errors.New("extensions: no template deletion configured")
	}
	items, err := s.q.ListExtensionInstalledItems(ctx, inst.ID)
	if err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, it := range items {
		if it.Kind != kindTemplateDraft {
			continue
		}
		st, err := itemState(ctx, s.q, it, inst.Language)
		if err != nil {
			return err
		}
		for _, t := range st.meta {
			if seen[t.ID.String()] {
				continue
			}
			seen[t.ID.String()] = true
			if err := s.deleteTemplate(ctx, t.ID); err != nil {
				msg := err.Error()
				var ae *apperr.Error
				if errors.As(err, &ae) {
					msg = ae.Message
				}
				out.MetaFailed = append(out.MetaFailed, api.UninstallMetaFailure{Template: metaToAPI(t), Message: msg})
				continue
			}
			out.MetaDeleted = append(out.MetaDeleted, metaToAPI(t))
		}
	}
	return nil
}

// removeItem deletes an item when the installation created it and it is
// unchanged and unused. It returns why it was kept ("" when removed or
// already gone).
func removeItem(ctx context.Context, q *db.Queries, it db.ExtensionInstalledItem, st status) (api.UninstallKeptItemReason, error) {
	if !st.exists {
		return "", nil
	}
	if !it.Created {
		return reasonExisted, nil
	}
	if it.Kind == kindAutomation && st.active {
		return reasonEnabled, nil
	}
	if st.modified {
		return reasonModified, nil
	}
	var err error
	switch it.Kind {
	case kindTag:
		if n, err := q.CountTagContacts(ctx, it.ItemID); err != nil || n > 0 {
			return reasonHasContacts, err
		}
		_, err = q.DeleteTag(ctx, it.ItemID)
	case kindGroup:
		if n, err := q.CountGroupMembers(ctx, it.ItemID); err != nil || n > 0 {
			return reasonHasMembers, err
		}
		_, err = q.DeleteContactGroup(ctx, it.ItemID)
	case kindSegment:
		if n, err := q.CountCampaignsWithSegment(ctx, it.ItemID.String()); err != nil || n > 0 {
			return reasonInUse, err
		}
		_, err = q.DeleteSegment(ctx, it.ItemID)
	case kindTemplateDraft:
		_, err = q.DeleteTemplateDraft(ctx, it.ItemID)
	case kindAutomation:
		if n, err := q.CountAutomationRuns(ctx, it.ItemID); err != nil || n > 0 {
			return reasonHasRuns, err
		}
		_, err = q.DeleteAutomation(ctx, it.ItemID)
	default:
		return reasonExisted, nil
	}
	return "", err
}

// RestoreItem names an item to restore.
type RestoreItem struct{ Kind, Key string }

// Restore puts an installation's automations and template drafts back as
// installing created them, in the installation's language and from the
// installed version: a deleted one is created again (a template that was
// submitted gets a new draft; its Meta template stays), a changed one is
// overwritten in place (same id) and an automation is switched off. No
// items means every automation and template draft that is missing or
// changed. Nothing is sent to anyone.
func (s *Service) Restore(ctx context.Context, key string, only []RestoreItem) (out api.InstalledExtension, err error) {
	defer func() {
		if err == nil {
			s.invalidate(ctx)
		}
	}()
	by := memberID(principal.From(ctx))
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		inst, err := q.GetExtensionInstallation(ctx, key)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("The extension is not installed.")
		}
		if err != nil {
			return err
		}
		row, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
		if err != nil {
			return err
		}
		v, err := decode(row)
		if err != nil {
			return err
		}
		items, err := q.ListExtensionInstalledItems(ctx, inst.ID)
		if err != nil {
			return err
		}
		l := inst.Language
		// $tag: references name the tags as they are now.
		tags := v.content.TagNames(l)
		states := make([]status, len(items))
		for i, it := range items {
			if states[i], err = itemState(ctx, q, it, l); err != nil {
				return err
			}
			if it.Kind == kindTag && states[i].exists {
				tags[it.ItemKey] = states[i].name
			}
		}
		want := map[string]bool{}
		for _, r := range only {
			want[r.Kind+":"+r.Key] = true
		}
		found := map[string]bool{}
		var picked []int
		for i, it := range items {
			if it.Kind != kindAutomation && it.Kind != kindTemplateDraft {
				continue
			}
			k := it.Kind + ":" + it.ItemKey
			if len(only) > 0 {
				if want[k] {
					found[k] = true
					picked = append(picked, i)
				}
			} else if !states[i].exists || states[i].modified {
				picked = append(picked, i)
			}
		}
		for _, r := range only {
			if !found[r.Kind+":"+r.Key] {
				return apperr.Validation("items", fmt.Sprintf("The installation has no %s %q.", r.Kind, r.Key))
			}
		}
		recreate := 0
		for _, i := range picked {
			if items[i].Kind == kindTemplateDraft && !states[i].exists {
				recreate++
			}
		}
		if err := checkDraftRoom(ctx, q, recreate); err != nil {
			return err
		}
		source := "extension:" + v.row.Key
		restored := []string{}
		for _, i := range picked {
			it, st := items[i], states[i]
			upd := db.UpdateExtensionInstalledItemParams{ID: it.ID, ItemID: it.ItemID, Created: it.Created}
			switch it.Kind {
			case kindTemplateDraft:
				t, ok := v.content.Template(it.ItemKey)
				if !ok {
					continue
				}
				var d db.TemplateDraft
				if st.exists {
					comps, err := Components(t, l)
					if err != nil {
						return err
					}
					d, err = q.UpdateTemplateDraftContent(ctx, db.UpdateTemplateDraftContentParams{ID: it.ItemID, Name: t.Name.In(l),
						Language: l, Category: t.Category, Components: comps})
					if err != nil {
						return err
					}
				} else {
					if d, err = insertDraft(ctx, q, t, l, source, by); err != nil {
						return err
					}
					upd.Created = true
				}
				upd.ItemID, upd.Name, upd.Fingerprint = d.ID, d.Name, stamp(d.UpdatedAt)
			case kindAutomation:
				a, ok := v.content.Automation(it.ItemKey)
				if !ok {
					continue
				}
				d, err := automationDraft(a, l, tags)
				if err != nil {
					return err
				}
				var row db.Automation
				if st.exists {
					row, err = automation.RestoreDisabled(ctx, q, it.ItemID, d)
				} else {
					d.CreatedBy = by
					row, err = automation.CreateDisabled(ctx, q, d)
					upd.Created = true
				}
				if err != nil {
					return fmt.Errorf("extensions: automation %s: %w", a.ID, err)
				}
				upd.ItemID, upd.Name, upd.Fingerprint = row.ID, row.Name, automationStamp(row)
			}
			if err := q.UpdateExtensionInstalledItem(ctx, upd); err != nil {
				return err
			}
			restored = append(restored, it.Kind+":"+it.ItemKey)
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "extension.restore", EntityType: "extension_installation", EntityID: &inst.ID,
			Changes: map[string]any{"extension": inst.ExtensionKey, "version": inst.Version, "items": restored}}); err != nil {
			return err
		}
		out, err = s.installed(ctx, q, inst, lang(consent.WorkspaceLocale(ctx, q)))
		return err
	})
	return out, err
}

// CheckContent installs nothing: it builds every item of a content pack in
// every language the way Install does and checks it with the editors'
// validation (segments, automations). The registry's CI test runs it.
func CheckContent(raw json.RawMessage) error {
	c, err := registry.ParseContent(raw)
	if err != nil {
		return err
	}
	var errs []error
	for _, l := range registry.Languages {
		tags := c.TagNames(l)
		for _, sg := range c.Segments {
			def, err := registry.Localize(sg.Definition, l, tags)
			if err == nil {
				_, err = segment.Parse(def)
			}
			if err != nil {
				errs = append(errs, fmt.Errorf("segment %s (%s): %w", sg.ID, l, err))
			}
		}
		for _, a := range c.Automations {
			d, err := automationDraft(a, l, tags)
			if err == nil {
				err = automation.CheckDraft(d)
			}
			if err != nil {
				errs = append(errs, fmt.Errorf("automation %s (%s): %w", a.ID, l, err))
			}
		}
		for _, t := range c.Templates {
			if _, err := Components(t, l); err != nil {
				errs = append(errs, fmt.Errorf("template %s (%s): %w", t.ID, l, err))
			}
		}
	}
	return errors.Join(errs...)
}

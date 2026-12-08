package extensions

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"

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
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Install is what a member asked: the declaration's version and the
// language it was shown in.
type Install struct {
	Key            string
	PrivacyVersion int64
	Lang           string
}

// Install records the acceptance and installs the extension in one
// transaction. created is false when it was installed already (the
// installation is returned as it is).
func (s *Service) Install(ctx context.Context, in Install) (out api.InstalledExtension, created bool, err error) {
	actor := principal.From(ctx)
	meta := principal.Meta(ctx)
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		v, err := s.find(ctx, q, in.Key)
		if err != nil {
			return err
		}
		itemsLang := lang(consent.WorkspaceLocale(ctx, q))
		if existing, err := q.GetExtensionInstallation(ctx, in.Key); err == nil {
			out, err = s.installed(ctx, q, existing, itemsLang)
			return err
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if in.PrivacyVersion != v.privacy.Version {
			return apperr.Conflict("PRIVACY_DECLARATION_CHANGED", "The privacy declaration changed; read it again before installing.")
		}
		shown := lang(in.Lang)
		if in.Lang == "" {
			shown = itemsLang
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

	if len(c.Templates) > 0 {
		n, err := q.CountTemplateDrafts(ctx)
		if err != nil {
			return nil, err
		}
		if n+int64(len(c.Templates)) > channels.MaxTemplateDrafts {
			return nil, apperr.Conflict("TOO_MANY_DRAFTS", fmt.Sprintf("Delete some template drafts first: the pack adds %d and a workspace keeps at most %d.",
				len(c.Templates), channels.MaxTemplateDrafts))
		}
	}
	for _, t := range c.Templates {
		comps, err := Components(t, l)
		if err != nil {
			return nil, err
		}
		d, err := q.InsertTemplateDraft(ctx, db.InsertTemplateDraftParams{Name: t.Name.In(l), Language: l, Category: t.Category,
			Components: comps, Source: "extension:" + v.row.Key, CreatedBy: by})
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
		d.CreatedBy = by
		row, err := automation.CreateDisabled(ctx, q, d)
		if err != nil {
			return nil, fmt.Errorf("extensions: automation %s: %w", a.ID, err)
		}
		if err := record(kindAutomation, a.ID, row.ID, row.Name, true, automationStamp(row)); err != nil {
			return nil, err
		}
	}
	return counts, nil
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
	return automation.Draft{Name: a.Name.In(l), Description: a.Description.In(l), TriggerType: a.TriggerType, Trigger: trig, Steps: steps}, nil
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
func (s *Service) Uninstall(ctx context.Context, key string) (api.UninstallExtensionResult, error) {
	out := api.UninstallExtensionResult{Removed: []api.InstalledExtensionItem{}, Kept: []api.UninstallKeptItem{}}
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		inst, err := q.GetExtensionInstallation(ctx, key)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("The extension is not installed.")
		}
		if err != nil {
			return err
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
				reason, gone, err := removeItem(ctx, q, it)
				if err != nil {
					return err
				}
				if reason != "" {
					out.Kept = append(out.Kept, api.UninstallKeptItem{Item: itemToAPI(it, true), Reason: reason})
				} else {
					out.Removed = append(out.Removed, itemToAPI(it, !gone))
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
		kept := map[string]string{}
		for _, k := range out.Kept {
			kept[string(k.Item.Kind)+":"+k.Item.Key] = string(k.Reason)
		}
		return audit.Record(ctx, q, audit.Entry{Action: "extension.uninstall", EntityType: "extension_installation", EntityID: &inst.ID,
			Changes: map[string]any{"extension": inst.ExtensionKey, "version": inst.Version, "removed": len(out.Removed), "kept": kept,
				"connections": len(conns)}})
	})
	for i := range out.Removed {
		out.Removed[i].Exists = false
	}
	return out, err
}

// removeItem deletes an item when the installation created it and it is
// unchanged and unused. It returns why it was kept ("" when removed or
// already gone) and whether it was gone already.
func removeItem(ctx context.Context, q *db.Queries, it db.ExtensionInstalledItem) (api.UninstallKeptItemReason, bool, error) {
	exists, err := itemExists(ctx, q, it)
	if err != nil || !exists {
		return "", true, err
	}
	if !it.Created {
		return reasonExisted, false, nil
	}
	switch it.Kind {
	case kindTag:
		tag, err := q.GetTag(ctx, it.ItemID)
		if err != nil {
			return "", false, err
		}
		if !strings.EqualFold(tag.Name, it.Fingerprint) {
			return reasonModified, false, nil
		}
		if n, err := q.CountTagContacts(ctx, it.ItemID); err != nil || n > 0 {
			return reasonHasContacts, false, err
		}
		_, err = q.DeleteTag(ctx, it.ItemID)
		return "", false, err
	case kindGroup:
		g, err := q.GetContactGroup(ctx, it.ItemID)
		if err != nil {
			return "", false, err
		}
		if stamp(g.UpdatedAt) != it.Fingerprint {
			return reasonModified, false, nil
		}
		if n, err := q.CountGroupMembers(ctx, it.ItemID); err != nil || n > 0 {
			return reasonHasMembers, false, err
		}
		_, err = q.DeleteContactGroup(ctx, it.ItemID)
		return "", false, err
	case kindSegment:
		sg, err := q.GetSegment(ctx, it.ItemID)
		if err != nil {
			return "", false, err
		}
		if stamp(sg.UpdatedAt) != it.Fingerprint {
			return reasonModified, false, nil
		}
		if n, err := q.CountCampaignsWithSegment(ctx, it.ItemID.String()); err != nil || n > 0 {
			return reasonInUse, false, err
		}
		_, err = q.DeleteSegment(ctx, it.ItemID)
		return "", false, err
	case kindTemplateDraft:
		d, err := q.GetTemplateDraft(ctx, it.ItemID)
		if err != nil {
			return "", false, err
		}
		if stamp(d.UpdatedAt) != it.Fingerprint {
			return reasonModified, false, nil
		}
		_, err = q.DeleteTemplateDraft(ctx, it.ItemID)
		return "", false, err
	case kindAutomation:
		a, err := q.GetAutomation(ctx, it.ItemID)
		if err != nil {
			return "", false, err
		}
		if a.Active {
			return reasonEnabled, false, nil
		}
		if automationStamp(a) != it.Fingerprint {
			return reasonModified, false, nil
		}
		if n, err := q.CountAutomationRuns(ctx, it.ItemID); err != nil || n > 0 {
			return reasonHasRuns, false, err
		}
		_, err = q.DeleteAutomation(ctx, it.ItemID)
		return "", false, err
	}
	return reasonExisted, false, nil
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

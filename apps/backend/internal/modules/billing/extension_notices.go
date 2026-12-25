package billing

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
)

// Pause notices (docs/BILLING.md "Extensions"): before installed
// extensions pause because the plan stops including them, the company's
// billing contact and owners get an e-mail (extension_pause_notice) and
// a panel notification (billing.extension_pause), once per event
// (billing_events kind extension_pause_notice):
//
//   - a scheduled downgrade: renewal_lead_days before the period's end,
//     the installed extensions the next plan does not include and nothing
//     else gives after the change;
//   - a matrix edit's kept time (grace rights, note "plan …") that ends
//     within renewal_lead_days, for the extensions nothing else gives.

// ExtensionsPath is the panel's extensions page.
const ExtensionsPath = "/extensions"

const eventPauseNotice = "extension_pause_notice"

// pausing is one notice: the extensions that pause at at, and the plan
// the company moves to ("" when its own plan stopped including them).
type pausing struct {
	at   time.Time
	plan *db.Plan
	keys []string
	// names are each key's name per panel language (its locales).
	names map[string]map[string]string
}

// pauseNotices sends the notices due now for the company q is scoped to.
func (s *Service) pauseNotices(ctx context.Context, q *db.Queries, id uuid.UUID, sub db.Subscription, t db.Tenant, now time.Time,
	lead int, fx *effects) error {
	var due []pausing
	if sub.PendingPlanKey != nil && sub.PeriodEnd != nil && !now.Before(sub.PeriodEnd.AddDate(0, 0, -lead)) && now.Before(*sub.PeriodEnd) {
		p, err := s.downgradePausing(ctx, q, *sub.PendingPlanKey, *sub.PeriodEnd)
		if err != nil {
			return err
		}
		if len(p.keys) > 0 {
			due = append(due, p)
		}
	}
	grace, err := s.gracePausing(ctx, q, deref(t.PlanKey, ""), now, now.AddDate(0, 0, lead))
	if err != nil {
		return err
	}
	due = append(due, grace...)
	for _, p := range due {
		key := "grace:" + p.at.UTC().Format(time.RFC3339)
		if p.plan != nil {
			key = "downgrade:" + p.at.UTC().Format(time.RFC3339) + ":" + p.plan.Key
		}
		n, err := q.InsertBillingEvent(ctx, db.InsertBillingEventParams{Kind: eventPauseNotice, Key: key})
		if err != nil {
			return err
		}
		if n != 1 {
			continue
		}
		if err := s.auditChange(ctx, q, id, "billing.extension_pause_notice", map[string]any{"extensions": p.keys, "at": p.at,
			"plan": planKeyOf(p.plan)}); err != nil {
			return err
		}
		fx.later(func(ctx context.Context) { s.sendPauseNotice(ctx, id, key, p) })
	}
	return nil
}

func planKeyOf(p *db.Plan) string {
	if p == nil {
		return ""
	}
	return p.Key
}

// installedKeys are the context company's installed extensions.
func installedKeys(ctx context.Context, q *db.Queries) ([]string, error) {
	rows, err := q.ListTenantExtensionStatuses(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, r := range rows {
		out = append(out, r.ExtensionKey)
	}
	return out, nil
}

// keptAfter are the extensions a right gives after at: one that runs past
// at (or for good), or a bought subscription renewing at at that plan
// sells.
func keptAfter(ctx context.Context, q *db.Queries, at time.Time) (map[string]bool, error) {
	rights, err := q.ListRightsNotEndedAt(ctx, at)
	if err != nil {
		return nil, err
	}
	out := map[string]bool{}
	for _, r := range rights {
		if r.EndsAt == nil || r.EndsAt.After(at) {
			out[r.ExtensionKey] = true
		}
	}
	return out, nil
}

// downgradePausing is what pauses at at when the company moves to plan
// planKey: each installed extension the plan does not include and no
// right gives after at, unless it is a bought subscription the plan still
// sells (it renews).
func (s *Service) downgradePausing(ctx context.Context, q *db.Queries, planKey string, at time.Time) (pausing, error) {
	plan, err := q.GetPlan(ctx, planKey)
	if err != nil {
		return pausing{}, err
	}
	out := pausing{at: at, plan: &plan}
	keys, err := installedKeys(ctx, q)
	if err != nil {
		return out, err
	}
	kept, err := keptAfter(ctx, q, at)
	if err != nil {
		return out, err
	}
	renews, err := renewingAt(ctx, q, at)
	if err != nil {
		return out, err
	}
	for _, k := range keys {
		if kept[k] {
			continue
		}
		e, err := s.extension(ctx, q, k, planKey)
		if errors.Is(err, errExtNotFound) {
			continue
		}
		if err != nil {
			return out, err
		}
		if e.offer == entitlements.OfferIncluded || (renews[k] && e.offer == entitlements.OfferPurchasable) {
			continue
		}
		out.add(k, e.names)
	}
	return out, nil
}

// renewingAt are the bought subscriptions that renew at at (not
// cancelled).
func renewingAt(ctx context.Context, q *db.Queries, at time.Time) (map[string]bool, error) {
	rows, err := q.ListRenewingRights(ctx, at)
	if err != nil {
		return nil, err
	}
	out := map[string]bool{}
	for _, r := range rows {
		if !r.CancelAtPeriodEnd {
			out[r.ExtensionKey] = true
		}
	}
	return out, nil
}

// gracePausing is what pauses when the kept time of a matrix edit ends
// between from and to: each extension of such a grace right that the
// current plan (planKey) does not include and no other right gives after
// it ends (a bought subscription the plan sells renews), grouped by that
// end.
func (s *Service) gracePausing(ctx context.Context, q *db.Queries, planKey string, from, to time.Time) ([]pausing, error) {
	rows, err := q.ListPlanGraceEnding(ctx, db.ListPlanGraceEndingParams{FromAt: &from, ToAt: &to})
	if err != nil {
		return nil, err
	}
	installed, err := installedKeys(ctx, q)
	if err != nil {
		return nil, err
	}
	var out []pausing
	for _, r := range rows {
		if r.EndsAt == nil || !slices.Contains(installed, r.ExtensionKey) {
			continue
		}
		at := *r.EndsAt
		kept, err := keptAfter(ctx, q, at)
		if err != nil {
			return nil, err
		}
		if kept[r.ExtensionKey] {
			continue
		}
		e, err := s.extension(ctx, q, r.ExtensionKey, planKey)
		if errors.Is(err, errExtNotFound) {
			continue
		}
		if err != nil {
			return nil, err
		}
		if e.offer == entitlements.OfferIncluded {
			continue
		}
		if e.offer == entitlements.OfferPurchasable {
			renews, err := renewingAt(ctx, q, at)
			if err != nil {
				return nil, err
			}
			if renews[r.ExtensionKey] {
				continue
			}
		}
		if i := slices.IndexFunc(out, func(p pausing) bool { return p.at.Equal(at) }); i >= 0 {
			out[i].add(r.ExtensionKey, e.names)
			continue
		}
		p := pausing{at: at}
		p.add(r.ExtensionKey, e.names)
		out = append(out, p)
	}
	return out, nil
}

func (p *pausing) add(key string, names map[string]string) {
	if slices.Contains(p.keys, key) {
		return
	}
	if p.names == nil {
		p.names = map[string]map[string]string{}
	}
	p.keys = append(p.keys, key)
	p.names[key] = names
}

// namesIn are the extensions' names in lang (else the English, else the
// key), sorted.
func (p pausing) namesIn(lang string) []string {
	out := make([]string, 0, len(p.keys))
	for _, k := range p.keys {
		out = append(out, nameIn(p.names[k], lang, k))
	}
	slices.Sort(out)
	return out
}

// nameIn is names in lang, else the English, else key.
func nameIn(names map[string]string, lang, key string) string {
	if n := names[lang]; n != "" {
		return n
	}
	if n := names["en"]; n != "" {
		return n
	}
	return key
}

// localizedNames are the names of p in every panel language.
func (p pausing) localizedNames() map[string][]string {
	out := map[string][]string{}
	for _, lang := range extLanguages {
		out[lang] = p.namesIn(lang)
	}
	return out
}

// sendPauseNotice e-mails the notice and records the panel notification.
func (s *Service) sendPauseNotice(ctx context.Context, id uuid.UUID, key string, p pausing) {
	plan := ""
	if p.plan != nil {
		plan = p.plan.NameEn
	}
	s.notify(ctx, id, templates.ExtensionPauseNotice, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		return templates.ExtensionPauseNoticeData{Common: c, Extensions: p.namesIn("en"), Localized: p.localizedNames(),
			PauseAt: p.at.In(loc), Plan: plan, ExtensionsURL: link(ExtensionsPath)}
	})
	params := map[string]string{}
	for lang, f := range pauseSummary {
		list := strings.Join(p.namesIn(lang), ", ")
		name := plan
		if lang == "tr" && p.plan != nil {
			name = p.plan.NameTr
		}
		params["summary."+lang] = f(list, noticeDay(p.at, lang), name)
	}
	s.notice(ctx, id, notify.Event{Kind: notify.ExtensionPause, Key: "extension_pause:" + key, GroupKey: "extension_pause",
		Params: params, Data: map[string]string{"extensions": strings.Join(p.keys, ","), "at": p.at.UTC().Format(time.RFC3339)}})
}

// noticeDay writes a day of a panel notification on the Istanbul calendar
// (the proforma's) in lang.
func noticeDay(t time.Time, lang string) string {
	switch lang {
	case "tr", "de":
		return t.In(istanbul).Format("02.01.2006")
	case "en":
		return t.In(istanbul).Format("2 Jan 2006")
	}
	return t.In(istanbul).Format("02/01/2006")
}

// pauseSummary is the panel notification's text in the six panel
// languages: the extensions, the day and the next plan ("" for a kept
// time that ends).
var pauseSummary = map[string]func(list, when, plan string) string{
	"tr": func(list, when, plan string) string {
		if plan != "" {
			return fmt.Sprintf("%s tarihinde %s planına geçiyorsunuz; şu eklentiler duraklatılacak: %s. Verileri korunur; satın alarak kullanmaya devam edebilirsiniz.", when, plan, list)
		}
		return fmt.Sprintf("Planınız artık içermediği için şu eklentiler %s tarihinde duraklatılacak: %s. Verileri korunur; satın alarak kullanmaya devam edebilirsiniz.", when, list)
	},
	"en": func(list, when, plan string) string {
		if plan != "" {
			return fmt.Sprintf("You move to the %s plan on %s; these extensions will be paused then: %s. Their data is kept; buy them to keep using them.", plan, when, list)
		}
		return fmt.Sprintf("Your plan no longer includes these extensions; they will be paused on %s: %s. Their data is kept; buy them to keep using them.", when, list)
	},
	"de": func(list, when, plan string) string {
		if plan != "" {
			return fmt.Sprintf("Am %s wechseln Sie in den Tarif %s; diese Erweiterungen werden dann pausiert: %s. Ihre Daten bleiben erhalten; kaufen Sie sie, um sie weiter zu nutzen.", when, plan, list)
		}
		return fmt.Sprintf("Ihr Tarif enthält diese Erweiterungen nicht mehr; sie werden am %s pausiert: %s. Ihre Daten bleiben erhalten; kaufen Sie sie, um sie weiter zu nutzen.", when, list)
	},
	"fr": func(list, when, plan string) string {
		if plan != "" {
			return fmt.Sprintf("Vous passez au forfait %s le %s ; ces extensions seront alors suspendues : %s. Leurs données sont conservées ; achetez-les pour continuer à les utiliser.", plan, when, list)
		}
		return fmt.Sprintf("Votre forfait n’inclut plus ces extensions ; elles seront suspendues le %s : %s. Leurs données sont conservées ; achetez-les pour continuer à les utiliser.", when, list)
	},
	"it": func(list, when, plan string) string {
		if plan != "" {
			return fmt.Sprintf("Il %s passa al piano %s; queste estensioni saranno sospese: %s. I loro dati restano; le acquisti per continuare a usarle.", when, plan, list) //nolint:misspell // Italian "continuare" (to go on)
		}
		return fmt.Sprintf("Il Suo piano non include più queste estensioni; saranno sospese il %s: %s. I loro dati restano; le acquisti per continuare a usarle.", when, list) //nolint:misspell // Italian "continuare" (to go on)
	},
	"es": func(list, when, plan string) string {
		if plan != "" {
			return fmt.Sprintf("El %s pasa al plan %s; estas extensiones se pausarán: %s. Sus datos se conservan; cómprelas para seguir usándolas.", when, plan, list) //nolint:misspell // Spanish "extensiones" (extensions)
		}
		return fmt.Sprintf("Su plan ya no incluye estas extensiones; se pausarán el %s: %s. Sus datos se conservan; cómprelas para seguir usándolas.", when, list) //nolint:misspell // Spanish "extensiones" (extensions)
	},
}

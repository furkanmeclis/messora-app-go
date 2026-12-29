package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/metacost"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/phonecountry"
)

// Meta moves templates between categories by itself, and a marketing message
// costs many times a utility one. A campaign is therefore sent for the
// category (and estimated cost) somebody approved: starting, scheduling and
// resuming ask Meta first, and a campaign that sends stops as soon as a
// template webhook, a sync or the price Meta reports for a message says
// something else (docs/CAMPAIGN_ANALYTICS.md "The template's category").

const (
	// PauseReasonCategory says the template is not in the category the campaign
	// was approved for any more. Resuming approves the new one; nothing else
	// ends this pause.
	PauseReasonCategory = "template_category_changed"
	// PauseReasonCategoryUnread says Meta could not be asked for the category
	// before a start, resume or later try that nobody was waiting for.
	PauseReasonCategoryUnread = "template_category_unverified"

	// CodeCategoryChanged refuses a start or resume until the category Meta
	// says now is confirmed.
	CodeCategoryChanged = "TEMPLATE_CATEGORY_CHANGED"
	// CodeCategoryUnread refuses a start or resume while Meta cannot be asked.
	CodeCategoryUnread = "TEMPLATE_CATEGORY_UNVERIFIED"

	// TypeCategoryPaused is the task that works out what is left of a
	// campaign paused for its category, and tells people (CategoryPaused).
	TypeCategoryPaused = "campaign:category_paused"
)

// How a changed category was found (category_change.source).
const (
	categoryFromTemplate = "template" // Meta says so about the template
	categoryFromPricing  = "pricing"  // Meta charged a message for it
)

const (
	// categoryFresh is how long Meta's answer counts for the later tries of
	// a running campaign.
	categoryFresh = 10 * time.Minute
	// categoryRetry is how soon Meta is asked again after it did not answer.
	categoryRetry = time.Minute
	// categoryGiveUp is how long an unattended start, resume or later try
	// waits for Meta before the campaign pauses.
	categoryGiveUp = 15 * time.Minute
)

// TemplateReader asks Meta for a template (channels.Service.ReadTemplate).
type TemplateReader func(ctx context.Context, account uuid.UUID, name, language string) (db.MessageTemplate, error)

// SetTemplateReader installs the way to ask Meta for a template (nil: what
// is stored counts).
func (s *Service) SetTemplateReader(r TemplateReader) { s.readTemplate = r }

// categoryRank orders categories by price; one Messora does not know counts
// as marketing.
func categoryRank(category string) int {
	switch strings.ToUpper(category) {
	case "UTILITY":
		return 1
	case "AUTHENTICATION":
		return 2
	}
	return 3
}

// campaignCategory is the category c is charged for, when its template says
// category: a dearer one Meta already charged its messages for counts.
func campaignCategory(c db.Campaign, category string) string {
	if b := deref(c.BilledCategory); b != "" && categoryRank(b) > categoryRank(category) {
		return b
	}
	return strings.ToUpper(category)
}

// pricedCategory is the template category behind a pricing category of
// Meta's status webhooks, "" for one that says nothing about a template.
func pricedCategory(category string) string {
	switch metacost.NormalizeCategory(category) {
	case "marketing", "marketing_lite":
		return "MARKETING"
	case "utility":
		return "UTILITY"
	case "authentication", "authentication-international":
		return "AUTHENTICATION"
	}
	return ""
}

// CategoryChange is why a campaign is paused for its category, and what
// going on means (campaigns.category_change).
type CategoryChange struct {
	Approved string    `json:"approved_category"`
	Current  string    `json:"current_category"`
	Source   string    `json:"source"`
	FoundAt  time.Time `json:"found_at"`
	// The rest is worked out right after the pause (CategoryPaused).
	Ready bool `json:"ready"`
	// Spent is what Meta charged so far.
	Spent    string `json:"spent,omitempty"`
	Currency string `json:"currency,omitempty"`
	// Remaining are the people left, Eligible those the rules of the
	// current category let through.
	Remaining int64 `json:"remaining"`
	Eligible  int64 `json:"eligible"`
	// RemainingCost is what they cost now, RemainingCostBefore what they
	// would have cost; nil without a price.
	RemainingCost       *string `json:"remaining_cost"`
	RemainingCostBefore *string `json:"remaining_cost_before"`
}

func categoryChangeOf(c db.Campaign) *CategoryChange {
	if len(c.CategoryChange) == 0 {
		return nil
	}
	var ch CategoryChange
	if json.Unmarshal(c.CategoryChange, &ch) != nil {
		return nil
	}
	return &ch
}

// ── Estimates ────────────────────────────────────────────────────────────

// quote is the estimate of a campaign, or of what is left of it, in one
// category.
type quote struct {
	People, Eligible int64
	// Micros is nil when nobody could be priced.
	Micros   *int64
	Currency string
}

func (e quote) amount() *string {
	if e.Micros == nil {
		return nil
	}
	return ptr(metacost.Micros(*e.Micros).String())
}

func quoteOf(people int64, eligible []costGroup, card metacost.Card, currency, category string, at time.Time) quote {
	out := quote{People: people, Currency: currency}
	for _, g := range eligible {
		out.Eligible += g.N
	}
	cost := estimateCost(card, eligible, metacost.TemplateCategory(category), at)
	if out.Currency == "" {
		out.Currency = cost.Currency
	}
	if cost.Priced > 0 || cost.NotInRateCard == 0 {
		if m, err := metacost.ParseMicros(cost.Amount); err == nil {
			out.Micros = ptr(int64(m))
		}
	}
	return out
}

// quoteAudience estimates c, which has not collected its people yet.
func (s *Service) quoteAudience(ctx context.Context, c db.Campaign, category string, at time.Time) (quote, error) {
	var a Audience
	if err := json.Unmarshal(c.Audience, &a); err != nil {
		return quote{}, err
	}
	pn, err := s.q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return quote{}, err
	}
	rules, err := rulesAs(ctx, s.q, pn.AccountID, category, a)
	if err != nil {
		return quote{}, err
	}
	f, err := filter(ctx, s.q, a)
	if err != nil {
		return quote{}, err
	}
	groups, err := s.contacts.ForecastGroups(ctx, f, pn.ID, pn.AccountID)
	if err != nil {
		return quote{}, err
	}
	card, currency, err := s.rateCard(ctx, pn)
	if err != nil {
		return quote{}, err
	}
	var people int64
	var eligible []costGroup
	for _, g := range groups {
		people += g.N
		if rules.decideGroup(g.State, g.NoPhone, g.NoUserID, strings.HasPrefix(g.Prefix, consent.TurkeyPrefix)).Allowed() {
			eligible = append(eligible, costGroup{Country: phonecountry.Of(g.Prefix), WindowOpen: g.WindowOpen, N: g.N})
		}
	}
	return quoteOf(people, eligible, card, currency, category, at), nil
}

// quoteRemaining estimates what going on with c costs.
func (s *Service) quoteRemaining(ctx context.Context, c db.Campaign, category string) (quote, error) {
	collected, err := s.q.CampaignCollected(ctx, c.ID)
	if err != nil {
		return quote{}, err
	}
	if !collected {
		return s.quoteAudience(ctx, c, category, time.Now().UTC()) // nobody was written to yet
	}
	var a Audience
	_ = json.Unmarshal(c.Audience, &a)
	pn, err := s.q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return quote{}, err
	}
	rules, err := rulesAs(ctx, s.q, pn.AccountID, category, a)
	if err != nil {
		return quote{}, err
	}
	groups, err := s.q.RemainingCostGroups(ctx, c.ID)
	if err != nil {
		return quote{}, err
	}
	card, currency, err := s.rateCard(ctx, pn)
	if err != nil {
		return quote{}, err
	}
	set := time.Unix(0, 0).UTC()
	flag := func(on bool) *time.Time {
		if on {
			return &set
		}
		return nil
	}
	var people int64
	var eligible []costGroup
	for _, g := range groups {
		people += g.N
		st := consent.StateOf(db.Contact{MarketingConsent: g.MarketingConsent, ServiceConsent: g.ServiceConsent,
			OptedOutAt: flag(g.OptedOut), MetaMarketingStoppedAt: flag(g.Stopped), UndeliverableAt: flag(g.Undeliverable)})
		if rules.decideGroup(st, g.NoPhone, g.NoAddress, strings.HasPrefix(g.Prefix, consent.TurkeyPrefix)).Allowed() {
			eligible = append(eligible, costGroup{Country: phonecountry.Of(g.Prefix), WindowOpen: g.WindowOpen, N: g.N})
		}
	}
	return quoteOf(people, eligible, card, currency, category, time.Now().UTC()), nil
}

// estimate is quoteAudience or quoteRemaining; an estimate that cannot be
// made is logged and has no cost, it never decides whether to send.
func (s *Service) estimate(ctx context.Context, c db.Campaign, category string, at time.Time) quote {
	var e quote
	var err error
	if IsPaused(c.Status) {
		e, err = s.quoteRemaining(ctx, c, category)
	} else {
		e, err = s.quoteAudience(ctx, c, category, at)
	}
	if err != nil {
		s.log.WarnContext(ctx, "campaign cost not estimated", "campaign_id", c.ID, "category", category, "error", err)
		return quote{}
	}
	return e
}

// spentOn is what Meta charged for c so far.
func spentOn(ctx context.Context, q *db.Queries, id uuid.UUID) (metacost.Micros, error) {
	counts, err := stats(ctx, q, id)
	return metacost.Micros(counts["a_cost_micros"]), err
}

// ── Asking Meta ──────────────────────────────────────────────────────────

// categoryCheck is what Meta says about the category of a campaign that is
// about to send, read before the transaction that decides (check).
type categoryCheck struct {
	c db.Campaign
	// seen is the stored category before Meta was asked: what a campaign
	// without an approved category was shown with.
	seen string
	// template is the category Meta says now ("" when the template or its
	// number is gone: other checks say so).
	template string
	// unread: Meta could not be asked.
	unread error
}

// askCategory reads the campaign's template from Meta. A disconnected or
// disabled account cannot be asked: nothing is sent through it either, and
// the reconnect asks.
func (s *Service) askCategory(ctx context.Context, c db.Campaign) (categoryCheck, error) {
	out := categoryCheck{c: c}
	pn, err := s.q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: c.TemplateName, Language: c.TemplateLanguage})
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	out.seen, out.template = strings.ToUpper(t.Category), strings.ToUpper(t.Category)
	if s.readTemplate == nil {
		return out, nil
	}
	if gone, err := disconnected(ctx, s.q, c); err != nil || gone != nil {
		return out, err
	}
	fresh, err := s.readTemplate(ctx, pn.AccountID, c.TemplateName, c.TemplateLanguage)
	if ctx.Err() != nil {
		return out, ctx.Err()
	}
	if e, ok := apperr.As(err); ok && (e.Code == channels.CodeDisconnected || e.Code == "ACCOUNT_DISABLED") {
		return out, nil
	}
	if err != nil {
		s.log.WarnContext(ctx, "template category not read before sending", "campaign_id", c.ID, "error", err)
		out.unread = err
	} else {
		out.template = strings.ToUpper(fresh.Category)
	}
	return out, s.q.SetCampaignCategoryRead(ctx, db.SetCampaignCategoryReadParams{ID: c.ID, Ok: err == nil})
}

// approvedOr is the category c was approved for (for a draft: made for), or
// seen when that was not kept.
func (k categoryCheck) approvedOr(c db.Campaign) string {
	if a := deref(c.ApprovedCategory); a != "" {
		return strings.ToUpper(a)
	}
	return k.seen
}

// moved reports whether the campaign was pointed at another template or
// number after Meta was asked.
func (k categoryCheck) moved(c db.Campaign) bool {
	return c.TemplateName != k.c.TemplateName || c.TemplateLanguage != k.c.TemplateLanguage || c.PhoneNumberID != k.c.PhoneNumberID
}

// now is the category c would be charged for.
func (k categoryCheck) now(c db.Campaign) string { return campaignCategory(c, k.template) }

// waitedTooLong reports whether Meta has not answered for so long that a
// campaign nobody is waiting for pauses.
func waitedTooLong(c db.Campaign) bool {
	return c.CategoryUnreadSince != nil && time.Since(*c.CategoryUnreadSince) >= categoryGiveUp
}

func errCategoryUnread() error {
	return apperr.Unavailable(CodeCategoryUnread,
		"Meta could not be asked whether the template is still in the same category, so nothing was sent. Try again in a few minutes.")
}

// errCategoryChanged tells whoever starts or resumes what changed.
func errCategoryChanged(was, now string, before, after quote) error {
	msg := fmt.Sprintf("Meta moved the template from %s to %s.", was, now)
	details := []apperr.Detail{{Field: "approved_category", Code: "category", Message: was}, {Field: "current_category", Code: "category", Message: now}}
	add := func(field string, e quote) string {
		a := e.amount()
		if a == nil {
			return "?"
		}
		details = append(details, apperr.Detail{Field: field, Code: "cost", Message: *a})
		return shortAmount(*a, e.Currency)
	}
	old, cost := add("approved_cost", before), add("current_cost", after)
	if after.Currency != "" {
		details = append(details, apperr.Detail{Field: "currency", Code: "currency", Message: after.Currency})
	}
	if before.Micros != nil || after.Micros != nil {
		msg += fmt.Sprintf(" The estimated cost goes from %s to %s.", old, cost)
	}
	details = append(details, apperr.Detail{Field: "eligible", Code: "people", Message: strconv.FormatInt(after.Eligible, 10)})
	e := apperr.Conflict(CodeCategoryChanged, msg+" Check it and confirm the new category to send.")
	e.Details = details
	return e
}

// shortAmount writes a decimal amount with two decimals and its currency.
func shortAmount(amount, currency string) string {
	if f, err := strconv.ParseFloat(amount, 64); err == nil {
		amount = strconv.FormatFloat(f, 'f', 2, 64)
	}
	return strings.TrimSpace(amount + " " + currency)
}

func validCategory(category *string) error {
	if category == nil {
		return nil
	}
	*category = strings.ToUpper(strings.TrimSpace(*category))
	if *category == "" || len(*category) > 40 {
		return apperr.Validation("confirmed_category", "The confirmed category is the template's category, e.g. MARKETING.")
	}
	return nil
}

// ── Approving ────────────────────────────────────────────────────────────

// approveCategory keeps what c is sent for from now on. The messages that
// have not left yet follow the new category's rules: right before Meta is
// called, marketing consent and İYS are checked for them like for a new
// message (messaging.recheckConsent); everybody else gets their message from
// the dispatcher, which reads the approved category.
func approveCategory(ctx context.Context, q *db.Queries, c db.Campaign, category string, e quote) (db.Campaign, error) {
	out, err := q.ApproveCampaignCategory(ctx, db.ApproveCampaignCategoryParams{ID: c.ID, Category: category, CostMicros: e.Micros, Currency: nonEmptyStr(e.Currency)})
	if err != nil {
		return c, err
	}
	if IsPaused(c.Status) {
		_, err = q.SetUnsentConsentCategory(ctx, db.SetUnsentConsentCategoryParams{CampaignID: &c.ID, Category: ptr(consent.MessageCategory(category))})
	}
	return out, err
}

func approvalDetail(category string, e quote) map[string]any {
	d := map[string]any{"category": category}
	if a := e.amount(); a != nil {
		d["estimated_cost"], d["currency"] = *a, e.Currency
	}
	return d
}

// seeCategory keeps the category a campaign that has not started is made
// for.
func seeCategory(ctx context.Context, q *db.Queries, c db.Campaign) (db.Campaign, error) {
	_, t, err := templateShape(ctx, q, c)
	if err != nil {
		return c, err
	}
	var category *string
	if t != nil {
		category = ptr(strings.ToUpper(t.Category))
	}
	return q.SetCampaignSeenCategory(ctx, db.SetCampaignSeenCategoryParams{ID: c.ID, Category: category})
}

// ── Stopping ─────────────────────────────────────────────────────────────

var categorySending = []string{"running", "preparing", "paused_limit"}

// pauseCategory pauses c, whose row is locked, for its category; the task it
// queues works out the cost and tells people. from are the statuses it may
// have.
func (s *Service) pauseCategory(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign, was, now, source string, from ...string) (db.Campaign, error) {
	ch := CategoryChange{Approved: was, Current: now, Source: source, FoundAt: time.Now().UTC()}
	raw, _ := json.Marshal(ch)
	if c.ApprovedCategory == nil {
		if err := q.AdoptCampaignCategory(ctx, db.AdoptCampaignCategoryParams{ID: c.ID, Category: was}); err != nil {
			return c, err
		}
	}
	if _, err := q.SetCampaignCategoryChange(ctx, db.SetCampaignCategoryChangeParams{ID: c.ID, Change: raw}); err != nil {
		return c, err
	}
	out, err := s.transition(ctx, q, tx, c.ID, "paused", from, "paused",
		map[string]any{"reason": PauseReasonCategory, "approved_category": was, "current_category": now, "source": source}, nil, nil)
	if err != nil {
		return c, err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeCategoryPaused), map[string]string{"campaign_id": c.ID.String()}, 0)
	return out, err
}

// pauseUnread pauses c, whose row is locked, because Meta could not be asked
// for a long time and nobody is there to try again.
func (s *Service) pauseUnread(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign) (db.Campaign, error) {
	c, err := s.transition(ctx, q, tx, c.ID, "paused", []string{c.Status}, "paused", map[string]any{"reason": PauseReasonCategoryUnread}, nil, nil)
	if err != nil {
		return c, err
	}
	return c, tellCategory(ctx, tx, c, categoryUnreadWords)
}

// TemplateCategoryChanged stops the campaigns that send t, whose category
// changed from was. Webhooks and syncs call it in their transaction.
func (s *Service) TemplateCategoryChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, t db.MessageTemplate, was string) error {
	ids, err := q.CampaignsSendingTemplate(ctx, db.CampaignsSendingTemplateParams{AccountID: t.AccountID, Name: t.Name, Language: t.Language})
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := messaging.TellCampaign(ctx, tx, q, id, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
			return s.stopForCategory(ctx, tx, q, id, was, t.Category, categoryFromTemplate)
		}); err != nil {
			return err
		}
	}
	return nil
}

// MessagePriced is the second safeguard: Meta says in each status webhook
// what it charges a message for, also when it never reported the template's
// new category. A message charged as queued costs no query here, and of a
// campaign that has stopped already only one read without a lock.
func (s *Service) MessagePriced(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, pricing string) error {
	charged := pricedCategory(pricing)
	if m.CampaignID == nil || charged == "" {
		return nil
	}
	if sentAs := deref(m.ConsentCategory); sentAs != "" && categoryRank(charged) <= categoryRank(sentAs) {
		return nil // as approved, or cheaper
	}
	id := *m.CampaignID
	return messaging.TellCampaign(ctx, tx, q, id, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		a, err := q.CampaignApproval(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		approved := deref(a.ApprovedCategory)
		if approved == "" || categoryRank(charged) <= categoryRank(approved) || (a.Status != "running" && a.Status != "preparing" && a.Status != "paused_limit") {
			return nil
		}
		// Meta's times are whole seconds.
		if a.CategoryApprovedAt != nil && m.SentAt != nil && m.SentAt.Before(a.CategoryApprovedAt.Truncate(time.Second)) {
			return nil // sent before the category was approved again
		}
		return s.stopForCategory(ctx, tx, q, id, approved, charged, categoryFromPricing)
	})
}

// stopForCategory pauses campaign id if it still sends and category is not
// the one approved. Of many webhooks at the same moment the first pauses it;
// the others find it paused once they have its row.
func (s *Service) stopForCategory(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, was, category, source string) error {
	c, err := q.LockCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if c.Status != "running" && c.Status != "preparing" && c.Status != "paused_limit" {
		return nil
	}
	if a := deref(c.ApprovedCategory); a != "" {
		was = a
	}
	was, now := strings.ToUpper(was), campaignCategory(c, category)
	if now == was {
		return nil
	}
	if source == categoryFromPricing {
		if err := q.SetCampaignBilledCategory(ctx, db.SetCampaignBilledCategoryParams{ID: id, Category: category}); err != nil {
			return err
		}
	}
	_, err = s.pauseCategory(ctx, tx, q, c, was, now, source, categorySending...)
	return err
}

// stopIfCategoryChanged is the dispatcher's own look at the stored category:
// it catches what changed while the campaign was being started. c is locked.
func (s *Service) stopIfCategoryChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign) (bool, error) {
	_, t, err := templateShape(ctx, q, c)
	if err != nil || t == nil {
		return false, err
	}
	now := campaignCategory(c, t.Category)
	if c.ApprovedCategory == nil {
		return false, q.AdoptCampaignCategory(ctx, db.AdoptCampaignCategoryParams{ID: c.ID, Category: now})
	}
	if now == *c.ApprovedCategory {
		return false, nil
	}
	_, err = s.pauseCategory(ctx, tx, q, c, *c.ApprovedCategory, now, categoryFromTemplate, "running")
	return true, err
}

// resendsVerified asks Meta for the category before the later tries of a
// running campaign that are due, at most every ten minutes. ok: they may be
// sent; otherwise the dispatcher leaves them, or pauses the campaign when
// Meta has not answered for long (give up).
func (s *Service) resendsVerified(ctx context.Context, id uuid.UUID) (ok, giveUp bool, err error) {
	if s.readTemplate == nil {
		return true, false, nil
	}
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && c.Status != "running") {
		return false, false, nil
	}
	if err != nil {
		return false, false, err
	}
	due, err := s.q.DueRetryContacts(ctx, db.DueRetryContactsParams{CampaignID: id, Lim: 1})
	if err != nil || len(due) == 0 {
		return false, false, err
	}
	if c.CategoryCheckedAt != nil {
		age := time.Since(*c.CategoryCheckedAt)
		if c.CategoryUnreadSince == nil && age < categoryFresh {
			return true, false, nil
		}
		if c.CategoryUnreadSince != nil && age < categoryRetry {
			return false, false, nil
		}
	}
	// A changed category pauses the campaign while it is stored
	// (TemplateCategoryChanged): the tick finds it paused.
	k, err := s.askCategory(ctx, c)
	if err != nil {
		return false, false, err
	}
	return k.unread == nil, k.unread != nil && waitedTooLong(c), nil
}

// startCategory decides about the category of c, which is about to start
// for a person: it must be the one they saw. confirmed is what they state;
// without it the category the campaign was made (or scheduled) for counts.
func (k categoryCheck) startCategory(c db.Campaign, confirmed *string) (was, now string, same bool) {
	was, now = k.approvedOr(c), k.now(c)
	if confirmed != nil {
		was = *confirmed
	}
	return was, now, was == now
}

// decideResume looks at the category of the paused campaign cur, locked by
// the caller, before it goes on. goes: it may; approve: for a category that
// was not approved yet, which this resume confirms. Otherwise c is the
// campaign as it stays, and refusal what to tell whoever resumed it (nil
// when its time came by itself).
func (s *Service) decideResume(ctx context.Context, tx pgx.Tx, q *db.Queries, cur db.Campaign, k categoryCheck, o ResumeOptions, before, after quote) (
	c db.Campaign, goes, approve bool, refusal, err error) {
	if k.moved(cur) {
		return cur, false, false, errChangedMeanwhile(), nil
	}
	if k.template == "" {
		return cur, true, false, nil, nil
	}
	if k.unread != nil {
		switch {
		case !o.due:
			return cur, false, false, errCategoryUnread(), nil
		case waitedTooLong(cur):
			c, err = s.pauseUnread(ctx, tx, q, cur)
			return c, false, false, nil, err
		}
		return cur, false, false, nil, nil // asked again in a minute
	}
	was, now := k.approvedOr(cur), k.now(cur)
	ch := categoryChangeOf(cur)
	forCategory := deref(cur.PausedReason) == PauseReasonCategory && ch != nil
	switch {
	case o.ConfirmedCategory != nil && !o.due:
		if *o.ConfirmedCategory == now {
			return cur, true, was != now || forCategory, nil, nil
		}
		was = *o.ConfirmedCategory
	case was == now:
		return cur, true, forCategory, nil, nil
	case forCategory && ch.Current == now && !o.due && !o.Explicit:
		return cur, true, true, nil, nil // the pause named the category
	}
	if !o.due {
		refusal = errCategoryChanged(was, now, before, after)
	}
	if approved := k.approvedOr(cur); approved != now && (!forCategory || ch.Current != now) {
		c, err = s.pauseCategory(ctx, tx, q, cur, approved, now, categoryFromTemplate, cur.Status)
		return c, false, false, refusal, err
	}
	return cur, false, false, refusal, nil
}

func errChangedMeanwhile() error {
	return apperr.Conflict("CAMPAIGN_CHANGED", "The campaign was changed just now; look at it and try again.")
}

// startScheduled starts a scheduled campaign whose time has come, unless
// its template is in another category than the one it was scheduled for.
func (s *Service) startScheduled(ctx context.Context, id uuid.UUID) (started bool, err error) {
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if c.CategoryUnreadSince != nil && c.CategoryCheckedAt != nil && time.Since(*c.CategoryCheckedAt) < categoryRetry/2 {
		return false, nil
	}
	k, err := s.askCategory(ctx, c)
	if err != nil {
		return false, err
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		started = false
		c, err := q.LockCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if c.Status != "scheduled" || c.ScheduledAt == nil || c.ScheduledAt.After(time.Now()) || k.moved(c) {
			return nil // changed just now; the next minute looks again
		}
		if k.unread != nil {
			if waitedTooLong(c) {
				_, err = s.pauseUnread(ctx, tx, q, c)
			}
			return err
		}
		if k.template != "" {
			was, now := k.approvedOr(c), k.now(c)
			if was != now {
				_, err := s.pauseCategory(ctx, tx, q, c, was, now, categoryFromTemplate, "scheduled")
				return err
			}
			if err := q.AdoptCampaignCategory(ctx, db.AdoptCampaignCategoryParams{ID: id, Category: now}); err != nil {
				return err
			}
		}
		if c.ButtonAutomations == nil { // scheduled before buttons were kept
			if _, err := freezeButtons(ctx, q, c, nil); err != nil {
				return err
			}
		}
		if _, err := s.transition(ctx, q, tx, id, "preparing", []string{"scheduled"}, "started", map[string]any{"scheduled": true}, nil, nil); err != nil {
			return err
		}
		started = true
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeMaterialize), map[string]string{"campaign_id": id.String()}, 0)
		return err
	})
	return started && err == nil, err
}

// ── Telling people ───────────────────────────────────────────────────────

// CategoryPaused works out what is left of a campaign that was paused for
// its category, and tells the people who can start campaigns. It runs as a
// task: a webhook must not wait for it. Running it again tells nobody twice.
func (s *Service) CategoryPaused(ctx context.Context, id uuid.UUID) error {
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	ch := categoryChangeOf(c)
	if !IsPaused(c.Status) || deref(c.PausedReason) != PauseReasonCategory || ch == nil || ch.Ready {
		return nil
	}
	found := ch.FoundAt
	after, before := s.estimate(ctx, c, ch.Current, time.Now()), s.estimate(ctx, c, ch.Approved, time.Now())
	spent, err := spentOn(ctx, s.q, id)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		ch := categoryChangeOf(c)
		if !IsPaused(c.Status) || ch == nil || ch.Ready || !ch.FoundAt.Equal(found) {
			return nil // somebody decided already, or it paused anew
		}
		ch.Ready, ch.Spent, ch.Currency = true, spent.String(), after.Currency
		ch.Remaining, ch.Eligible, ch.RemainingCost, ch.RemainingCostBefore = after.People, after.Eligible, after.amount(), before.amount()
		raw, _ := json.Marshal(ch)
		if c, err = q.SetCampaignCategoryChange(ctx, db.SetCampaignCategoryChangeParams{ID: id, Change: raw}); err != nil {
			return err
		}
		if err := s.publish(ctx, tx, q, c); err != nil {
			return err
		}
		return tellCategory(ctx, tx, c, categoryChangedWords(*ch))
	})
}

func tellCategory(ctx context.Context, tx pgx.Tx, c db.Campaign, reason map[string]string) error {
	return notify.Send(ctx, tx, notify.Event{Kind: notify.CampaignCategory, Permission: "campaigns.start", Link: "/campaigns/" + c.ID.String(),
		Key:    string(notify.CampaignCategory) + ":" + c.ID.String() + ":" + strconv.FormatInt(c.PausedAt.UnixNano(), 36),
		Data:   map[string]string{"campaign_id": c.ID.String()},
		Params: notify.InLanguages(map[string]string{"campaign": c.Name}, "reason", reason)})
}

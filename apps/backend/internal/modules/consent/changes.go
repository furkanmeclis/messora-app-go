package consent

import (
	"context"
	"errors"
	"slices"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Sources of a consent change (consent_events.source).
const (
	SourceManual  = "manual"
	SourceBulk    = "bulk"
	SourceAPI     = "api"
	SourceImport  = "import"
	SourceKeyword = "keyword"
	// SourceImportedFromPhone: off because nobody asked the person; they
	// were only in the address book or the chats of the phone.
	SourceImportedFromPhone   = "imported_from_phone"
	SourceMetaUserPreferences = "meta_user_preferences"
	SourceMetaError           = "meta_error"
	SourceAutomation          = "automation"
	SourceInbound             = "inbound"
)

// OptOutObserver is told, inside the transaction that records it, that a
// contact stopped marketing at a moment: opted out with the business, or
// chose Stop in WhatsApp (campaign analytics attributes it to the campaign
// that reached them last). tx is nil when the caller has none at hand.
type OptOutObserver func(ctx context.Context, tx pgx.Tx, q *db.Queries, contactID uuid.UUID, at time.Time) error

// Opt-out observers by name, in the order first installed.
var (
	optOutNames     []string
	optOutObservers = map[string]OptOutObserver{}
)

// ObserveOptOuts installs the opt-out observer called name (the campaign
// attribution, the İYS reports); installing a name again replaces it, so a
// rebuilt app (tests) keeps one per name.
func ObserveOptOuts(name string, f OptOutObserver) {
	if _, ok := optOutObservers[name]; !ok {
		optOutNames = append(optOutNames, name)
	}
	optOutObservers[name] = f
}

// notifyOptOut calls every observer in order and returns the first error.
func notifyOptOut(ctx context.Context, tx pgx.Tx, q *db.Queries, contactID uuid.UUID, at time.Time) error {
	var first error
	for _, name := range optOutNames {
		f := optOutObservers[name]
		if err := f(ctx, tx, q, contactID, at); err != nil && first == nil {
			first = err
		}
	}
	return first
}

// Change sets the consent of one contact.
type Change struct {
	ContactID uuid.UUID
	// Categories to change; empty = both.
	Categories []string
	Status     Status
	Source     string
	Reason     string
	ActorID    *uuid.UUID
	// inherited: the change repeats a choice already recorded on another
	// contact, so the opt-out observer (campaign attribution) is not told.
	inherited bool
	// at is when an inherited choice was made (nil: now).
	at *time.Time
}

// OnlyImported reports whether the contact's refusal of category is
// nobody's decision: off because they were only imported from a phone.
func OnlyImported(c db.Contact, category string) bool {
	status, source := c.MarketingConsent, c.MarketingConsentSource
	if category == CatService {
		status, source = c.ServiceConsent, c.ServiceConsentSource
	}
	return Status(status) == OptedOut && source != nil && *source == SourceImportedFromPhone
}

// kindOf maps a status to its consent_events kind.
func kindOf(s Status) string {
	switch s {
	case OptedIn:
		return "opt_in"
	case OptedOut:
		return "opt_out"
	case OptOutRequested:
		return "opt_out_requested"
	case Resubscribed:
		return "resubscribed"
	}
	return "unknown"
}

// Result describes what Apply changed.
type Result struct {
	Before, After db.Contact
	// Changed lists the categories whose status changed, or whose refusal
	// became somebody's decision.
	Changed []string
}

// FullyOptedOut reports whether the legacy "opted out" flag changed and how.
func (r Result) legacyChanged() (changed, optedOut bool) {
	return (r.Before.OptedOutAt != nil) != (r.After.OptedOutAt != nil), r.After.OptedOutAt != nil
}

// Apply records a consent change inside the caller's transaction: the
// contact's columns, one consent event per changed category, and the
// contact.opted_out / contact.opted_in webhook when the legacy flag flips.
// Setting a category to the status it already has records nothing, unless
// somebody now refuses what was only off because of an import.
func Apply(ctx context.Context, tx pgx.Tx, q *db.Queries, ch Change) (Result, error) {
	if !ch.Status.Valid() {
		return Result{}, apperr.Validation("status", "Unknown consent status.")
	}
	if len(ch.Reason) > 500 {
		return Result{}, apperr.Validation("reason", "Reason is limited to 500 characters.")
	}
	cats := ch.Categories
	if len(cats) == 0 {
		cats = []string{CatMarketing, CatService}
	}
	before, err := q.LockContact(ctx, ch.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Result{}, apperr.NotFound("Contact not found.")
	}
	if err != nil {
		return Result{}, err
	}
	st := StateOf(before)
	res := Result{Before: before, After: before}
	var marketing, service bool
	decided := func(category string) bool {
		return ch.Status == OptedOut && ch.Source != SourceImportedFromPhone && OnlyImported(before, category)
	}
	for _, c := range cats {
		switch c {
		case CatMarketing:
			marketing = marketing || st.Marketing.Status != ch.Status || before.MarketingConsent != string(ch.Status) || decided(CatMarketing)
		case CatService:
			service = service || st.Service.Status != ch.Status || before.ServiceConsent != string(ch.Status) || decided(CatService)
		default:
			return Result{}, apperr.Validation("category", "Category is marketing or service.")
		}
	}
	if !marketing && !service {
		return res, nil
	}
	var reason *string
	if ch.Reason != "" {
		reason = &ch.Reason
	}
	after, err := q.SetContactConsent(ctx, db.SetContactConsentParams{ID: ch.ContactID, Marketing: marketing, Service: service,
		Status: string(ch.Status), Source: ch.Source, Reason: reason, At: ch.at})
	if err != nil {
		return res, err
	}
	res.After = after
	status := string(ch.Status)
	if marketing && (st.Marketing.Status != ch.Status || decided(CatMarketing)) {
		res.Changed = append(res.Changed, CatMarketing)
	}
	if service && (st.Service.Status != ch.Status || decided(CatService)) {
		res.Changed = append(res.Changed, CatService)
	}
	// One event per change; a change of both categories is one event
	// without a category (as every record before consent per category).
	var cat *string
	switch len(res.Changed) {
	case 0:
		return res, nil // only the columns caught up with the legacy flag
	case 1:
		cat = &res.Changed[0]
	}
	if _, err := q.InsertConsentEvent(ctx, db.InsertConsentEventParams{ContactID: ch.ContactID, Kind: kindOf(ch.Status),
		Source: ch.Source, Note: ch.Reason, ActorID: ch.ActorID, Category: cat, Status: &status}); err != nil {
		return res, err
	}
	if ch.Status == OptedOut && !ch.inherited && slices.Contains(res.Changed, CatMarketing) {
		if err := notifyOptOut(ctx, tx, q, ch.ContactID, time.Now()); err != nil {
			return res, err
		}
	}
	if changed, out := res.legacyChanged(); changed {
		typ := webhooks.TypeContactOptedIn
		if out {
			typ = webhooks.TypeContactOptedOut
		}
		if err := webhooks.ContactChanged(ctx, tx, typ, ch.ContactID); err != nil {
			return res, err
		}
	}
	return res, nil
}

// SetMetaMarketingStopped records the customer's "Stop" (true) or "Resume"
// (false) for marketing in WhatsApp. It never touches the contact's own
// marketing consent: a customer who opted out with the business stays opted
// out after resuming in WhatsApp. It reports whether anything changed. tx is
// the caller's transaction (nil for a refusal, which nobody observes).
func SetMetaMarketingStopped(ctx context.Context, tx pgx.Tx, q *db.Queries, contactID uuid.UUID, stopped bool, at time.Time, source, note string) (bool, error) {
	n, err := q.SetMetaMarketingStopped(ctx, db.SetMetaMarketingStoppedParams{ID: contactID, Stopped: stopped, At: at})
	if err != nil || n == 0 {
		return false, err
	}
	kind := "meta_marketing_resumed"
	if stopped {
		kind = "meta_marketing_stopped"
	}
	cat := CatMarketing
	if _, err = q.InsertConsentEvent(ctx, db.InsertConsentEventParams{ContactID: contactID, Kind: kind, Source: source,
		Note: truncate(note, 500), Category: &cat}); err != nil {
		return false, err
	}
	// A 131050 only reveals an earlier Stop; the customer's own Stop counts.
	if stopped && source != SourceMetaError {
		if err := notifyOptOut(ctx, tx, q, contactID, at); err != nil {
			return false, err
		}
	}
	return true, nil
}

// InheritRefusals carries the refusals of contact from over to contact to,
// which took over its phone number: an opt-out (or a request for one) and
// WhatsApp's marketing Stop, each with a consent event that names from.
// Anything less restrictive than what to already has is left alone, and
// nothing is ever opted back in. Off only because from was imported from a
// phone is nobody's refusal: it only replaces an unknown consent, and keeps
// its time, so what the person wrote since can still be answered.
func InheritRefusals(ctx context.Context, tx pgx.Tx, q *db.Queries, to uuid.UUID, from db.Contact) error {
	c, err := q.GetContact(ctx, to)
	if err != nil {
		return err
	}
	note := "Carried over from contact " + from.ID.String() + ", which had this phone number."
	have, src := StateOf(c), StateOf(from)
	var changes []Change
	for _, x := range []struct {
		cat        string
		have, from Status
		source     *string
		at         *time.Time
	}{
		{CatMarketing, have.Marketing.Status, src.Marketing.Status, from.MarketingConsentSource, from.MarketingConsentAt},
		{CatService, have.Service.Status, src.Service.Status, from.ServiceConsentSource, from.ServiceConsentAt},
	} {
		if x.from != OptedOut && (x.from != OptOutRequested || x.have == OptedOut) {
			continue
		}
		var at *time.Time
		if OnlyImported(from, x.cat) {
			if x.have != Unknown {
				continue
			}
			at = x.at
		}
		source := SourceInbound
		if x.source != nil && *x.source != "" {
			source = *x.source
		}
		// Both categories alike: one change, one event.
		if len(changes) == 1 && changes[0].Status == x.from && changes[0].Source == source {
			changes[0].Categories = append(changes[0].Categories, x.cat)
			continue
		}
		changes = append(changes, Change{ContactID: to, Categories: []string{x.cat}, Status: x.from, Source: source, Reason: note, inherited: true, at: at})
	}
	for _, ch := range changes {
		if _, err := Apply(ctx, tx, q, ch); err != nil {
			return err
		}
	}
	if from.MetaMarketingStoppedAt == nil {
		return nil
	}
	n, err := q.SetMetaMarketingStopped(ctx, db.SetMetaMarketingStoppedParams{ID: to, Stopped: true, At: *from.MetaMarketingStoppedAt})
	if err != nil || n == 0 {
		return err
	}
	cat := CatMarketing
	_, err = q.InsertConsentEvent(ctx, db.InsertConsentEventParams{ContactID: to, Kind: "meta_marketing_stopped",
		Source: SourceMetaUserPreferences, Note: note, Category: &cat})
	return err
}

// SetUndeliverable flags a number Meta could not deliver to (131026).
func SetUndeliverable(ctx context.Context, q *db.Queries, contactID uuid.UUID, code string) (bool, error) {
	n, err := q.SetContactUndeliverable(ctx, db.SetContactUndeliverableParams{ID: contactID, Code: &code})
	if err != nil || n == 0 {
		return false, err
	}
	_, err = q.InsertConsentEvent(ctx, db.InsertConsentEventParams{ContactID: contactID, Kind: "undeliverable",
		Source: SourceMetaError, Note: "Meta error " + code})
	return err == nil, err
}

// ClearUndeliverable lifts the flag after the number wrote to the business.
func ClearUndeliverable(ctx context.Context, q *db.Queries, contactID uuid.UUID) (bool, error) {
	n, err := q.ClearContactUndeliverable(ctx, contactID)
	if err != nil || n == 0 {
		return false, err
	}
	_, err = q.InsertConsentEvent(ctx, db.InsertConsentEventParams{ContactID: contactID, Kind: "deliverable",
		Source: SourceInbound, Note: "The customer wrote again."})
	return err == nil, err
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	for n > 0 && !utf8.RuneStart(s[n]) {
		n-- // never inside a letter: Postgres refuses half of one
	}
	return s[:n]
}

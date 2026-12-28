package messaging

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// TypeUserPreference is the internal event raised when a WhatsApp user
// stops or resumes marketing messages from the business (Meta's
// user_preferences webhook). Consent handling consumes it.
const TypeUserPreference = "meta.user_preference"

// UserPreferenceEvent is the payload of TypeUserPreference.
type UserPreferenceEvent struct {
	ID     uuid.UUID `json:"id"` // meta_user_preferences row
	WaID   string    `json:"wa_id,omitempty"`
	UserID string    `json:"user_id,omitempty"`
	// ParentUserID and BusinessPortfolioID (of the receiving account) let a
	// user Meta names only by BSUID be found.
	ParentUserID        string    `json:"parent_user_id,omitempty"`
	BusinessPortfolioID string    `json:"business_portfolio_id,omitempty"`
	PhoneE164           string    `json:"phone_e164,omitempty"`
	Category            string    `json:"category"` // marketing_messages
	Value               string    `json:"value"`    // stop | resume
	OccurredAt          time.Time `json:"occurred_at"`
}

// ApplyUserPreference turns a WhatsApp Stop/Resume for marketing into the
// contact's meta_marketing_stopped flag (with a consent event). Resume
// clears only that flag: a contact who opted out with the business stays
// opted out. Out-of-order webhooks are ignored unless they are the
// number's latest recorded choice.
func (s *Service) ApplyUserPreference(ctx context.Context, e UserPreferenceEvent) error {
	if e.Category != "marketing_messages" || (e.Value != "stop" && e.Value != "resume") {
		return nil
	}
	if e.PhoneE164 == "" && (e.UserID == "" || e.BusinessPortfolioID == "") {
		return nil
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		// Somebody in the trash keeps their choice, too (and stays there).
		if err := q.ShowTrash(ctx, true); err != nil {
			return err
		}
		var latest db.MetaUserPreference
		var err error
		if e.PhoneE164 != "" {
			latest, err = q.LatestMetaUserPreference(ctx, db.LatestMetaUserPreferenceParams{PhoneE164: &e.PhoneE164, Category: e.Category})
		} else {
			latest, err = q.LatestMetaUserPreferenceByUserID(ctx, db.LatestMetaUserPreferenceByUserIDParams{UserID: &e.UserID, Category: e.Category})
		}
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if err == nil && latest.ID != e.ID {
			return nil // a newer choice exists (and is applied by its own event)
		}
		var c db.Contact
		if e.PhoneE164 != "" {
			var wa *string
			if e.WaID != "" {
				wa = &e.WaID
			}
			// Matched like the sender of a message: a user id whose contact has
			// another phone changed number, and the choice is theirs.
			var id uuid.UUID
			id, err = s.preferenceContact(ctx, tx, e, wa)
			if err == nil {
				c, err = q.GetContact(ctx, id)
			}
		} else {
			// Known only by BSUID: found (or created without a phone, so the
			// Stop is never lost) like the sender of a message.
			var id uuid.UUID
			id, err = s.resolveContact(ctx, tx, e.BusinessPortfolioID, "", e.UserID, e.ParentUserID, "", "")
			if err == nil && id == uuid.Nil {
				return nil // a malformed id
			}
			if err == nil {
				c, err = q.GetContact(ctx, id)
			}
		}
		if err != nil {
			return err
		}
		note := "The customer chose Stop for marketing messages in WhatsApp."
		if e.Value == "resume" {
			note = "The customer chose Resume for marketing messages in WhatsApp."
		}
		_, err = consent.SetMetaMarketingStopped(ctx, tx, q, c.ID, e.Value == "stop", e.OccurredAt, consent.SourceMetaUserPreferences, note)
		return err
	})
}

// preferenceContact finds or creates the contact of a preference that names
// a phone (and maybe user ids, which are recorded on it).
func (s *Service) preferenceContact(ctx context.Context, tx pgx.Tx, e UserPreferenceEvent, waID *string) (uuid.UUID, error) {
	q := db.New(tx)
	bsuid := s.validBSUID(ctx, identityBSUID, e.UserID)
	parent := s.validBSUID(ctx, identityParentBSUID, e.ParentUserID)
	if e.BusinessPortfolioID == "" {
		bsuid, parent = "", ""
	}
	if err := q.LockContactIdentity(ctx, lockKey(e.BusinessPortfolioID, e.PhoneE164, bsuid, parent, "")); err != nil {
		return uuid.Nil, err
	}
	id, onPhone, err := s.matchContact(ctx, tx, e.BusinessPortfolioID, e.PhoneE164, e.WaID, bsuid, parent)
	if err != nil {
		return uuid.Nil, err
	}
	if id == uuid.Nil || onPhone {
		c, err := q.UpsertContactByPhone(ctx, db.UpsertContactByPhoneParams{PhoneE164: e.PhoneE164, WaID: waID})
		if err != nil {
			return uuid.Nil, err
		}
		if id == uuid.Nil {
			if err := q.ClaimPhoneIdentity(ctx, db.ClaimPhoneIdentityParams{ContactID: c.ID, Value: e.PhoneE164}); err != nil {
				return uuid.Nil, err
			}
		}
		id = c.ID
	}
	return s.recordUserIDs(ctx, tx, e.BusinessPortfolioID, id, bsuid, parent)
}

// ThroughputCeiling is NumberCeiling of the service's database.
func (s *Service) ThroughputCeiling(ctx context.Context, pn uuid.UUID) (int, error) {
	return NumberCeiling(s.q)(ctx, pn)
}

// NumberCeiling returns the send throttle's ceiling of a number: the
// throughput Meta reported for it (messages per second; 0 = unknown), and
// at most its fixed limit (20 for a number in the WhatsApp Business app),
// which Meta's figure does not show.
func NumberCeiling(q *db.Queries) CeilingFunc {
	return func(ctx context.Context, pn uuid.UUID) (int, error) {
		r, err := q.GetPhoneNumberThroughput(ctx, pn)
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, nil // no such number: nothing is known about it
		}
		if err != nil {
			return 0, err
		}
		v := 0
		if r.ThroughputMps != nil {
			v = int(*r.ThroughputMps)
		}
		if limit := channels.ThroughputCap(r.ThroughputCapMps, r.IsOnBizApp); limit != nil && (v <= 0 || *limit < v) {
			v = *limit
		}
		return v, nil
	}
}

// highThroughputMPS is the throughput after Meta's automatic upgrade.
const highThroughputMPS = 1000

// disconnectEvents are the account_update events that end the connection,
// and the reason each one stands for.
var disconnectEvents = map[string]string{
	"PARTNER_REMOVED":         channels.ReasonPartnerRemoved,
	"PARTNER_APP_UNINSTALLED": channels.ReasonAppUninstalled,
	"ACCOUNT_OFFBOARDED":      channels.ReasonOffboarded,
}

// accountChange applies the account-level webhooks: quality and limit
// changes update the phone numbers, template quality the template, and
// every alert is kept in whatsapp_account_events. user_preferences are
// stored and announced as TypeUserPreference.
func (s *Service) accountChange(ctx context.Context, tx pgx.Tx, q *db.Queries, e whatsapp.Entry, c whatsapp.Change) error {
	if c.Field == "user_preferences" {
		return s.userPreferences(ctx, tx, q, c)
	}
	waba := e.WABA()
	acc, err := q.GetWhatsAppAccountByWABA(ctx, waba)
	if errors.Is(err, pgx.ErrNoRows) {
		s.log.WarnContext(ctx, "account webhook for a WhatsApp Business Account that is not connected", "waba_id", logger.Safe(waba), "field", c.Field)
		return nil
	}
	if err != nil {
		return err
	}
	at := e.At()
	record := func(kind string, pn *uuid.UUID) error {
		payload := []byte(c.Value)
		if !json.Valid(payload) {
			payload = []byte("{}")
		}
		return q.InsertWhatsAppAccountEvent(ctx, db.InsertWhatsAppAccountEventParams{AccountID: acc.ID, PhoneNumberID: pn,
			Kind: kind, Payload: payload, OccurredAt: at})
	}
	number := func(display string) (*uuid.UUID, error) {
		if display == "" {
			return nil, nil
		}
		pn, err := q.FindPhoneNumberByDisplay(ctx, db.FindPhoneNumberByDisplayParams{AccountID: acc.ID, DisplayPhoneNumber: display})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		return &pn.ID, nil
	}
	switch c.Field {
	case "phone_number_quality_update":
		var v whatsapp.QualityValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return err
		}
		pn, err := number(v.DisplayPhoneNumber)
		if err != nil {
			return err
		}
		if limit := v.MessagingLimit(); limit != "" {
			// The limit belongs to the business portfolio: every number shares it.
			if err := q.SetAccountMessagingLimit(ctx, db.SetAccountMessagingLimitParams{AccountID: acc.ID, MessagingLimit: limit}); err != nil {
				return err
			}
		}
		if pn != nil && v.Event == "THROUGHPUT_UPGRADE" {
			if err := q.SetPhoneNumberSignals(ctx, db.SetPhoneNumberSignalsParams{ID: *pn, ThroughputMps: ptr(int32(highThroughputMPS))}); err != nil {
				return err
			}
		}
		if err := record("phone_number_quality_update."+strings.ToLower(v.Event), pn); err != nil {
			return err
		}
		if v.Event == "FLAGGED" && s.hooks.Account != nil {
			// Meta flags a number whose quality dropped to low.
			if err := s.hooks.Account(ctx, tx, q, AccountSignal{AccountID: acc.ID, PhoneNumberID: pn, NumberQuality: "RED"}); err != nil {
				return err
			}
		}
		// The event does not carry the quality rating: read the numbers'
		// current signals from Meta.
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(channels.TypeSignalSync), map[string]string{"account_id": acc.ID.String()}, 0)
		return err
	case "phone_number_name_update":
		var v whatsapp.NameUpdateValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return err
		}
		pn, err := number(v.DisplayPhoneNumber)
		if err != nil {
			return err
		}
		if pn != nil && v.Decision == "APPROVED" {
			if err := q.MarkNameApproved(ctx, *pn); err != nil {
				return err
			}
		}
		if err := record("phone_number_name_update."+strings.ToLower(v.Decision), pn); err != nil {
			return err
		}
		// Reads the name's status and registers an approved one.
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(channels.TypeSignalSync), map[string]string{"account_id": acc.ID.String()}, 0)
		return err
	case "account_update":
		var v whatsapp.AccountUpdateValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return err
		}
		pn, err := number(v.PhoneNumber)
		if err != nil {
			return err
		}
		switch v.Event {
		case "ACCOUNT_RESTRICTION", "ACCOUNT_VIOLATION", "DISABLED_UPDATE", "ACCOUNT_DELETED":
			s.log.WarnContext(ctx, "Meta reported an account problem", "account_id", acc.ID, "event", v.Event)
		}
		if err := record("account_update."+strings.ToLower(v.Event), pn); err != nil {
			return err
		}
		switch reason := disconnectEvents[v.Event]; {
		case reason != "":
			if err := s.ch.ReportDisconnect(ctx, tx, acc, reason, at); err != nil {
				return err
			}
		case v.Event == "ACCOUNT_RECONNECTED":
			if err := s.ch.MarkReconnectedAt(ctx, tx, acc.ID, at); err != nil {
				return err
			}
		}
		if s.hooks.Account != nil && v.LimitsMessages() {
			return s.hooks.Account(ctx, tx, q, AccountSignal{AccountID: acc.ID, PhoneNumberID: pn, AccountEvent: v.Event})
		}
		return nil
	case "message_template_quality_update":
		var v whatsapp.TemplateQualityValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return err
		}
		if err := s.ch.TemplateQualityReported(ctx, tx, q, v, at); err != nil {
			return err
		}
		if err := record("message_template_quality_update", nil); err != nil {
			return err
		}
		if s.hooks.Account != nil && v.NewQualityScore != "" {
			return s.hooks.Account(ctx, tx, q, AccountSignal{AccountID: acc.ID, TemplateName: v.MessageTemplateName,
				TemplateLanguage: v.MessageTemplateLanguage, TemplateQuality: v.NewQualityScore})
		}
		return nil
	case "template_category_update":
		var v whatsapp.TemplateCategoryValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return err
		}
		return s.ch.TemplateCategoryReported(ctx, tx, q, v)
	case "message_template_components_update":
		// The content was changed in WhatsApp Manager (or here): read it.
		return channels.QueueTemplateSync(ctx, tx, acc.ID, 0)
	case "business_capability_update":
		var v whatsapp.CapabilityValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return err
		}
		if limit := v.MessagingLimit(); limit != "" {
			if err := q.SetAccountMessagingLimit(ctx, db.SetAccountMessagingLimitParams{AccountID: acc.ID, MessagingLimit: limit}); err != nil {
				return err
			}
		}
		return record("business_capability_update", nil)
	}
	return nil
}

func (s *Service) userPreferences(ctx context.Context, tx pgx.Tx, q *db.Queries, c whatsapp.Change) error {
	var v whatsapp.UserPreferencesValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		return err
	}
	var pnID *uuid.UUID
	var portfolio string
	if v.Metadata.PhoneNumberID != "" {
		pn, err := q.GetPhoneNumberByMetaID(ctx, v.Metadata.PhoneNumberID)
		switch {
		case err == nil:
			pnID = &pn.ID
			if portfolio, err = s.portfolioOf(ctx, q, pn); err != nil {
				return err
			}
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}
	}
	for _, p := range v.UserPreferences {
		if p.Category == "" || p.Value == "" {
			continue
		}
		at := p.Time()
		if at.IsZero() {
			at = time.Now().UTC()
		}
		var phone *string
		if e164, ok := NormalizePhone(p.WaID); ok && p.WaID != "" {
			phone = &e164
		}
		row, err := q.InsertMetaUserPreference(ctx, db.InsertMetaUserPreferenceParams{PhoneNumberID: pnID,
			WaID: nonEmpty(p.WaID), UserID: nonEmpty(p.UserID), PhoneE164: phone, Category: p.Category, Value: p.Value,
			Detail: truncate(p.Detail, 500), OccurredAt: at})
		if errors.Is(err, pgx.ErrNoRows) {
			continue // already recorded (webhook retried)
		}
		if err != nil {
			return err
		}
		ev := UserPreferenceEvent{ID: row.ID, WaID: p.WaID, UserID: p.UserID, ParentUserID: p.ParentUserID,
			BusinessPortfolioID: portfolio, Category: p.Category, Value: p.Value, OccurredAt: at}
		if phone != nil {
			ev.PhoneE164 = *phone
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeUserPreference), ev, 0); err != nil {
			return err
		}
	}
	return nil
}

package channels

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Coexistence: a number that stays in the WhatsApp Business app and is used
// through the Cloud API at the same time (docs/WHATSAPP.md). Its onboarding
// asks the app for its contacts and its chat history in place of
// registering the number:
//
//	exchange → claim → subscribe → sync_contacts → sync_history → finish
//
// Meta takes each request once per number, within 24 hours of the signup,
// and sends the data through webhooks. An attempt is stored before the
// request and Meta's request id after it. A repeat is safe: when the answer
// to an accepted request was lost, Meta refuses the next one with 2593107,
// which settles it. (Without an attempt before, 2593107 means that another
// app took the data.) A history the business declined to share is asked for
// once more by the next onboarding; 2593107 then means that the one request
// is used up. What the onboarding could not request is repeated by
// WatchCoexistence, without holding up the connection, and also when the
// onboarding itself stopped.

// The onboarding steps of a coexistence number.
const (
	StepSyncContacts = "sync_contacts"
	StepSyncHistory  = "sync_history"
)

// CoexistenceMPS is Meta's fixed throughput of a coexistence number, in
// messages per second.
const CoexistenceMPS = 20

// ThroughputCap is a number's fixed limit in messages per second, nil
// without one: its own (limit), or Meta's for every number that is in the
// WhatsApp Business app, also when it is not connected with coexistence.
func ThroughputCap(limit *int32, onBizApp *bool) *int {
	if onBizApp != nil && *onBizApp && (limit == nil || *limit > CoexistenceMPS) {
		return ptrTo(CoexistenceMPS)
	}
	if limit == nil {
		return nil
	}
	return ptrTo(int(*limit))
}

// TypeSMBSyncWatchdog is the periodic task that runs WatchCoexistence.
const TypeSMBSyncWatchdog = "channels:smb_sync_watchdog"

// Graph API errors of POST /{phone-number-id}/smb_app_data.
const (
	errSyncRequestedBefore = 2593107 // the one allowed request was made
	errSyncWindowClosed    = 2593108 // more than 24 hours after the signup
)

// Who has coexistence while the platform switch is on.
const (
	RolloutAll        = "all"
	RolloutWorkspaces = "workspaces"
)

// CoexistenceFields are the webhook fields Messora's app needs for
// coexistence, on top of the ones every number needs.
var CoexistenceFields = []string{"account_update", "history", "smb_app_state_sync", "smb_message_echoes"}

// CoexistenceFor reports whether workspace id may connect a coexistence
// number. Numbers connected before keep working without it.
func (c TechProviderConfig) CoexistenceFor(id uuid.UUID) bool {
	return c.CoexistenceEnabled && (c.CoexistenceRollout == RolloutAll || slices.Contains(c.CoexistenceWorkspaces, id))
}

// checkCoexistence refuses a coexistence onboarding the workspace may not
// start. While the switch is off, a number that is connected that way in
// account may be connected again; phone "" is not known yet, and the
// exchange step checks the one it finds.
func (s *Service) checkCoexistence(ctx context.Context, c TechProviderConfig, account *uuid.UUID, phone string) error {
	if c.CoexistenceFor(tenant.ID(ctx)) {
		return nil
	}
	if account != nil {
		had, err := s.q.AccountHasCoexistenceNumber(ctx, db.AccountHasCoexistenceNumberParams{AccountID: *account, PhoneNumberID: phone})
		if err != nil || had {
			return err
		}
	}
	return apperr.Forbidden("COEXISTENCE_DISABLED", "Connecting a number that stays in the WhatsApp Business app is not available.")
}

// checkPhoneApp checks a signup's number against what Meta just said about
// it (n): an ordinary onboarding never takes a number out of somebody's
// WhatsApp Business app. leaves: the number was connected with coexistence
// and is no longer in the app, as Meta or a person says.
func (s *Service) checkPhoneApp(ctx context.Context, cfg TechProviderConfig, row db.MetaOnboarding, n whatsapp.PhoneNumber) (leaves bool, err error) {
	if row.Coexistence {
		err := s.checkCoexistence(ctx, cfg, row.ReconnectAccountID, row.PhoneNumberID)
		var ae *apperr.Error
		if errors.As(err, &ae) && ae.Status < 500 {
			return false, failStep("coexistence_disabled", ae.Message)
		}
		return false, err
	}
	stored, err := s.q.GetCoexistenceOfNumber(ctx, n.ID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return false, err
	}
	on := n.OnBizApp()
	inApp := on != nil && *on
	switch {
	case row.PlatformManaged && (inApp || stored) && row.TakeoverConfirmedAt != nil:
		return true, nil
	case row.PlatformManaged && inApp:
		return false, failStep("takeover_unconfirmed", "The number is in the WhatsApp Business app, and connecting it here takes it out. Messora's platform admin has to confirm that.")
	case inApp:
		return false, failStep("coexistence_required", "The number is in the WhatsApp Business app. Connect it as a number that stays in the app; registering it here would take it out.")
	case !stored:
		return false, nil
	case on != nil && n.PlatformType == "CLOUD_API", row.LeftAppConfirmedAt != nil:
		return true, nil
	}
	return false, failStep("left_app_unconfirmed", "The number was connected together with the WhatsApp Business app, and Meta does not say whether it still is in the app. Confirm that it is not.")
}

// endCoexistence makes the number of row an ordinary one.
func (s *Service) endCoexistence(ctx context.Context, row db.MetaOnboarding) error {
	return s.tx(ctx, func(q *db.Queries) error {
		n, err := q.EndCoexistenceOfNumber(ctx, row.PhoneNumberID)
		if err != nil || n == 0 {
			return err
		}
		id := row.ID
		return audit.Record(ctx, q, audit.Entry{Action: "channel.coexistence_end", EntityType: "meta_onboarding", EntityID: &id,
			Changes: map[string]any{"phone_number_id": row.PhoneNumberID, "confirmed": row.LeftAppConfirmedAt != nil}})
	})
}

// afterwards is a context to store what happened, with time of its own:
// that of ctx may be over.
func afterwards(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
}

// signupNumber finds the number of a signup that did not name it: for a
// reconnect the stored number of that account, else the only number of the
// WhatsApp Business Account.
func (s *Service) signupNumber(ctx context.Context, row db.MetaOnboarding, numbers []whatsapp.PhoneNumber) (string, error) {
	found := metaIDs(numbers)
	if len(found) == 0 {
		return "", failStep("phone_not_in_waba", fmt.Sprintf("WhatsApp Business Account %s has no phone number.", row.WabaID))
	}
	if row.ReconnectAccountID != nil {
		stored, err := s.q.ListPhoneNumberIDsOfAccount(ctx, *row.ReconnectAccountID)
		if err != nil {
			return "", err
		}
		found = slices.DeleteFunc(found, func(id string) bool { return !slices.Contains(stored, id) })
		if len(found) == 0 {
			return "", failStep("reconnect_other_number", "Another phone number was chosen in Meta's popup than the one to connect again; nothing was changed.")
		}
	}
	if len(found) > 1 {
		return "", failStep("phone_ambiguous", fmt.Sprintf("WhatsApp Business Account %s has %d phone numbers and Meta did not say which one was chosen.", row.WabaID, len(found)))
	}
	return found[0], nil
}

// setSignupNumber stores the number signupNumber found, if the plan has
// room for it.
func (s *Service) setSignupNumber(ctx context.Context, row db.MetaOnboarding, id string) (next db.MetaOnboarding, err error) {
	err = s.tx(ctx, func(q *db.Queries) error {
		if err := s.checkNumbers(ctx, q, []string{id}); err != nil {
			var ae *apperr.Error
			if errors.As(err, &ae) && ae.Status < 500 {
				return failStep("number_limit", ae.Message)
			}
			return err
		}
		next, err = q.SetMetaOnboardingNumber(ctx, db.SetMetaOnboardingNumberParams{ID: row.ID, PhoneNumberID: id})
		return err
	})
	return next, err
}

// stepSync requests one sync and goes on either way: a refused request is
// WatchCoexistence's to repeat and does not hold up the connection.
func (s *Service) stepSync(ctx context.Context, cfg TechProviderConfig, row db.MetaOnboarding, kind whatsapp.SMBSyncKind, next string) (db.MetaOnboarding, error) {
	token, err := s.onboardingToken(ctx, row)
	if err != nil {
		return row, err
	}
	if row, err = s.requestSync(ctx, s.tpClient(cfg), row, kind, token); err != nil {
		return row, err
	}
	ctx, cancel := afterwards(ctx)
	defer cancel()
	return s.q.AdvanceMetaOnboarding(ctx, db.AdvanceMetaOnboardingParams{ID: row.ID, Step: next})
}

// requestSync asks the WhatsApp Business app for its contacts or its
// history, unless that was requested for this number before or an attempt
// is less than five minutes old. Meta's refusal is stored, not returned.
func (s *Service) requestSync(ctx context.Context, wa *whatsapp.Client, row db.MetaOnboarding, kind whatsapp.SMBSyncKind, token string) (db.MetaOnboarding, error) {
	row, err := s.q.CopySMBSyncs(ctx, row.ID)
	if err != nil {
		return row, err
	}
	history := kind == whatsapp.SMBSyncHistory
	asked, err := s.q.SMBSyncAttempted(ctx, db.SMBSyncAttemptedParams{ID: row.ID, History: history})
	if err != nil {
		return row, err
	}
	claimed, err := s.q.ClaimSMBSync(ctx, db.ClaimSMBSyncParams{ID: row.ID, History: history})
	if errors.Is(err, pgx.ErrNoRows) {
		return row, nil
	}
	if err != nil {
		return row, err
	}
	row = claimed
	requestID, rerr := wa.RequestSMBSync(ctx, row.PhoneNumberID, token, kind)
	// What Meta answered is stored even when the time for the run is over.
	ctx, cancel := afterwards(ctx)
	defer cancel()
	var ge *whatsapp.APIError
	code := 0
	if errors.As(rerr, &ge) {
		code = ge.Code
	}
	if rerr != nil && code != errSyncRequestedBefore {
		se := metaStepError("sync_failed", rerr)
		s.log.WarnContext(ctx, "coexistence sync request failed", "onboarding_id", row.ID, "kind", kind, "code", code, "error", rerr)
		return s.q.FailSMBSync(ctx, db.FailSMBSyncParams{ID: row.ID, SyncError: ptrS(truncate(se.msg, 500)), Closed: code == errSyncWindowClosed})
	}
	elsewhere := code == errSyncRequestedBefore && !asked
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		if row, err = q.FinishSMBSync(ctx, db.FinishSMBSyncParams{ID: row.ID, History: history, RequestID: nonEmpty(requestID), Elsewhere: elsewhere}); err != nil {
			return err
		}
		id := row.ID
		return audit.Record(ctx, q, audit.Entry{Action: "channel.coexistence_sync", EntityType: "meta_onboarding", EntityID: &id,
			Changes: map[string]any{"kind": string(kind), "phone_number_id": row.PhoneNumberID, "request_id": requestID, "elsewhere": elsewhere}})
	})
	return row, err
}

// WatchCoexistence repeats the context tenant's syncs Meta has not accepted
// yet, every five minutes until their 24 hours are over, and then tells the
// people who manage channels. An onboarding that died in those steps is
// finished; for one that failed only the syncs are requested, since the
// rest needs a person and they do not wait. It also asks Meta again about numbers whose
// is_on_biz_app it did not know right after the signup. It does not look at
// the coexistence switch: a connected number is finished without it.
//
// Afterwards, and also while the method is off, it cleans up after the
// onboardings another signup replaced.
func (s *Service) WatchCoexistence(ctx context.Context) error {
	return errors.Join(s.watchSyncs(ctx), s.cleanReplaced(ctx))
}

// cleanReplaced takes the token from replaced onboardings that need none
// any more, and ends them once nothing they asked Meta for can come.
func (s *Service) cleanReplaced(ctx context.Context) error {
	if _, err := s.q.EndReplacedOnboardings(ctx); err != nil {
		return fmt.Errorf("end replaced onboardings: %w", err)
	}
	if _, err := s.q.DropReplacedTokens(ctx); err != nil {
		return fmt.Errorf("tokens of replaced onboardings: %w", err)
	}
	return nil
}

func (s *Service) watchSyncs(ctx context.Context) error {
	cfg, err := s.TechProvider(ctx)
	if err != nil || !cfg.Enabled || !cfg.Ready() {
		return err // while the method is off Meta's webhooks do not arrive
	}
	rows, err := s.q.ListOpenSMBSyncs(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, row := range rows {
		if err := s.watchSync(ctx, cfg, row); err != nil {
			errs = append(errs, fmt.Errorf("onboarding %s: %w", row.ID, err))
		}
	}
	numbers, err := s.q.ListNumbersWithoutBizAppState(ctx)
	if err != nil {
		return errors.Join(append(errs, err)...)
	}
	for _, n := range numbers {
		if err := s.readOnBizApp(ctx, cfg, n); err != nil {
			errs = append(errs, fmt.Errorf("number %s: %w", n.ID, err))
		}
	}
	return errors.Join(errs...)
}

func (s *Service) watchSync(ctx context.Context, cfg TechProviderConfig, row db.MetaOnboarding) error {
	if row.Status == OnboardingRunning {
		claimed, err := s.q.ClaimMetaOnboarding(ctx, row.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // somebody else goes on with it
		}
		if err != nil {
			return err
		}
		_, err = s.runOnboarding(ctx, cfg, claimed, "")
		return err
	}
	// Requested by another onboarding of the number, or too late?
	row, err := s.q.CopySMBSyncs(ctx, row.ID)
	if err != nil || (row.ContactsSyncRequestedAt != nil && row.HistorySyncRequestedAt != nil) {
		return err
	}
	if row.SyncUntil == nil || !time.Now().Before(*row.SyncUntil) {
		return s.giveUpSync(ctx, row)
	}
	token, err := s.syncToken(ctx, row)
	if err != nil || token == "" {
		return err
	}
	for _, kind := range []whatsapp.SMBSyncKind{whatsapp.SMBSyncContacts, whatsapp.SMBSyncHistory} {
		if row, err = s.requestSync(ctx, s.tpClient(cfg), row, kind, token); err != nil {
			return err
		}
	}
	return nil
}

// syncToken is the token to request row's syncs with: the account's, or the
// onboarding's while it is not finished. Empty when what Meta sends would
// not arrive.
func (s *Service) syncToken(ctx context.Context, row db.MetaOnboarding) (string, error) {
	if row.Status != OnboardingCompleted {
		return s.onboardingToken(ctx, row)
	}
	if row.AccountID == nil {
		return "", nil
	}
	acc, err := s.q.GetWhatsAppAccount(ctx, *row.AccountID)
	if err != nil || acc.Status == "disabled" || acc.Status == StatusDisconnected {
		return "", err
	}
	_, token, err := s.accountToken(ctx, acc.ID)
	return token, err
}

// The words of the channel.sync_failed notification: what did not come (as
// its sentence in each language needs it) and whether the number works.
var (
	syncChats = map[string]string{
		"tr": "Sohbet geçmişi",
		"en": "The chat history",
		"de": "Die Chatverläufe",
		"es": "los chats anteriores",
		"fr": "l’historique des discussions",
		"it": "la cronologia delle chat",
	}
	syncContacts = map[string]string{
		"tr": "Rehber",
		"en": "The contacts",
		"de": "Die Kontakte",
		"es": "los contactos", //nolint:misspell // Spanish "contactos"
		"fr": "les contacts",
		"it": "i contatti",
	}
	syncBoth = map[string]string{
		"tr": "Rehber ve sohbet geçmişi",
		"en": "The contacts and the chat history",
		"de": "Die Kontakte und Chatverläufe",
		"es": "los contactos y los chats anteriores", //nolint:misspell // Spanish "contactos"
		"fr": "les contacts et l’historique des discussions",
		"it": "i contatti e la cronologia delle chat",
	}
	numberOff = map[string]string{
		"tr": "Numara şu anda bağlı değil.",
		"en": "The number is not connected at the moment.",
		"de": "Die Nummer ist derzeit nicht verbunden.",
		"es": "El número no está conectado en este momento.", //nolint:misspell // Italian "momento"
		"fr": "Le numéro n’est pas connecté pour le moment.",
		"it": "Al momento il numero non è collegato.", //nolint:misspell // Italian "momento"
	}
	numberOn = map[string]string{
		"tr": "Mesajlaşma çalışıyor.",
		"en": "Messaging works.",
		"de": "Der Nachrichtenversand funktioniert.",
		"es": "La mensajería funciona.",
		"fr": "La messagerie fonctionne.",
		"it": "La messaggistica funziona.",
	}
)

// giveUpSync ends the syncs of row and tells the people who manage
// channels, once.
func (s *Service) giveUpSync(ctx context.Context, row db.MetaOnboarding) error {
	return s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		n, err := q.GiveUpSMBSync(ctx, row.ID)
		if err != nil || n == 0 {
			return err
		}
		what := syncChats
		switch {
		case row.HistorySyncRequestedAt != nil:
			what = syncContacts
		case row.ContactsSyncRequestedAt == nil:
			what = syncBoth
		}
		data := map[string]string{}
		if row.AccountID != nil {
			data["account_id"] = row.AccountID.String()
		}
		state := numberOff
		if works, err := numberWorks(ctx, q, row); err != nil {
			return err
		} else if works {
			state = numberOn
		}
		id := row.ID
		if err := audit.Record(ctx, q, audit.Entry{Action: "channel.coexistence_sync_failed", EntityType: "meta_onboarding", EntityID: &id,
			Changes: map[string]any{"phone_number_id": row.PhoneNumberID, "contacts": row.ContactsSyncRequestedAt != nil, "history": row.HistorySyncRequestedAt != nil}}); err != nil {
			return err
		}
		return notify.Send(ctx, tx, notify.Event{Kind: notify.ChannelSyncFailed, Permission: "channels.manage", Link: "/settings/meta",
			Key:    "channel.sync_failed:" + row.ID.String(),
			Params: notify.InLanguages(notify.InLanguages(map[string]string{"account": row.Name}, "what", what), "state", state),
			Data:   data})
	})
}

// numberWorks reports whether row's number is connected, so that messages
// go through whatever happened to its syncs.
func numberWorks(ctx context.Context, q *db.Queries, row db.MetaOnboarding) (bool, error) {
	pn, err := q.GetPhoneNumberByMetaID(ctx, row.PhoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	acc, err := q.GetWhatsAppAccount(ctx, pn.AccountID)
	return err == nil && acc.Status != "disabled" && acc.Status != StatusDisconnected, err
}

func (s *Service) readOnBizApp(ctx context.Context, cfg TechProviderConfig, n db.ListNumbersWithoutBizAppStateRow) error {
	acc, err := s.q.GetWhatsAppAccount(ctx, n.AccountID)
	if err != nil || acc.Status != "active" {
		return err
	}
	_, token, err := s.accountToken(ctx, acc.ID)
	if err != nil {
		return err
	}
	pn, err := s.tpClient(cfg).GetPhoneNumber(ctx, n.PhoneNumberID, token)
	if err != nil {
		return err
	}
	on := pn.OnBizApp()
	if on == nil {
		return nil // asked again in a minute
	}
	return s.q.SetNumberOnBizApp(ctx, db.SetNumberOnBizAppParams{ID: n.ID, IsOnBizApp: *on})
}

// missingCoexistenceFields are the CoexistenceFields not in fields.
func missingCoexistenceFields(fields []string) string {
	var out []string
	for _, f := range CoexistenceFields {
		if !slices.Contains(fields, f) {
			out = append(out, f)
		}
	}
	return strings.Join(out, ", ")
}

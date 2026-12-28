package channels

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Connecting a disconnected account again (docs/WHATSAPP.md): Meta's popup
// for one connected through Messora's app, a new access token (Update) for
// the company's own app.

// reconnectRefused is a 409 with the plain explanation of step.
func reconnectRefused(code, step, msg string) error {
	e := apperr.Conflict(code, msg)
	e.Explanation = func(lang string) any { return explanationAPI(whatsapp.ExplainParts(0, 0, step, "", ""), lang) }
	return e
}

// checkReconnect refuses a popup that was opened to connect account again
// and came back with something else. A number of the account under another
// WhatsApp Business Account is fine: the company moved it there. What the
// browser says is proved by the exchange step later.
func (s *Service) checkReconnect(ctx context.Context, account uuid.UUID, wabaID, phoneNumberID string) error {
	acc, err := s.q.GetWhatsAppAccount(ctx, account)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("WhatsApp account not found.")
	}
	if err != nil {
		return err
	}
	if acc.ConnectionMethod != MethodTechProvider {
		return apperr.Conflict("NOT_TECH_PROVIDER", "This account is connected with your own Meta app; give it a new access token instead.")
	}
	numbers, err := s.q.ListPhoneNumberIDsOfAccount(ctx, account)
	if err != nil {
		return err
	}
	switch {
	case slices.Contains(numbers, phoneNumberID):
		return nil
	case phoneNumberID == "":
		return nil // a coexistence signup: the exchange step finds and checks it
	case acc.WabaID != wabaID:
		return reconnectRefused("RECONNECT_OTHER_WABA", "reconnect_other_waba",
			"Another WhatsApp Business Account was chosen in Meta's popup than the one to connect again; nothing was changed.")
	case len(numbers) == 0:
		return nil // the account has none to compare with
	}
	return reconnectRefused("RECONNECT_OTHER_NUMBER", "reconnect_other_number",
		"The account to connect again does not have the number chosen in Meta's popup; nothing was changed.")
}

// retireAccount follows a number that was connected again under another
// account, in that transaction: if the account it had is disconnected and
// has no number left, it is switched off and its token, its templates and
// its route go. One with another number keeps them: it may be connected
// again for that number.
func retireAccount(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID) error {
	r, err := q.RetireWhatsAppAccount(ctx, db.RetireWhatsAppAccountParams{ID: id,
		Reason: ptrS("Its number was connected again under another WhatsApp Business Account.")})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := q.DeleteTemplatesOfAccount(ctx, id); err != nil {
		return err
	}
	if r.ConnectionMethod == MethodTechProvider {
		if _, err := tx.Exec(ctx, `SELECT meta_route_release($1)`, r.WabaID); err != nil {
			return err
		}
	}
	return audit.Record(ctx, q, audit.Entry{Action: "channel.retired", EntityType: "whatsapp_account", EntityID: &id,
		Changes: map[string]any{"waba_id": r.WabaID}})
}

// knownPIN is the two-step verification PIN the number was registered with
// when Messora connected it before, sealed for onboarding id. nil when it
// is not known: registering a number again with another PIN is refused.
func (s *Service) knownPIN(ctx context.Context, id uuid.UUID, phoneNumberID string) (sealed []byte, err error) {
	last, err := s.q.LastMetaOnboardingOfNumber(ctx, phoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	pin, err := s.sealer.Open(last.PinEnc, onboardingPinAD(last.ID))
	if err != nil {
		s.log.WarnContext(ctx, "the PIN of an earlier onboarding cannot be read", "onboarding_id", last.ID, "error", err)
		return nil, nil
	}
	return s.sealer.Seal(pin, onboardingPinAD(id))
}

// checkSwitchOn refuses to switch acc on with a token Meta no longer
// accepts. Switching a disconnected account off forgets that it was
// disconnected, so switching it on again has to ask.
func (s *Service) checkSwitchOn(ctx context.Context, acc db.WhatsappAccount) error {
	if len(acc.AccessTokenEnc) == 0 {
		return errNeedsReconnect()
	}
	if acc.Status != "disabled" {
		return nil
	}
	token, err := s.openToken(ctx, acc)
	if err != nil {
		return err
	}
	err = s.askAboutToken(ctx, acc, token)
	switch {
	case err == nil, errors.Is(err, whatsapp.ErrDryRun):
		return nil
	case probeResultOf(err) == probeRefused:
		return errNeedsReconnect()
	}
	return metaFailure(err)
}

func errNeedsReconnect() *apperr.Error {
	return apperr.Conflict(CodeDisconnected, "This account is disconnected; connect it again with a new access token or with Meta.")
}

// unreadableText is the account's last_error (packages/meta-texts).
const unreadableText = "The stored access of this account can no longer be read. Connect the account again."

// tokenUnreadable is the answer for a stored token that does not open: it
// was sealed with another key or not by Messora. No retry helps, so the
// account shows that it needs a new one. It is flagged, not disconnected: if
// the server had the wrong key, the next check takes the flag back.
func (s *Service) tokenUnreadable(ctx context.Context, acc db.WhatsappAccount, err error) error {
	s.log.ErrorContext(ctx, "a stored access token cannot be decrypted", "account_id", acc.ID, "error", err)
	s.FlagAccountProblem(ctx, acc.ID, unreadableText)
	e := errNeedsReconnect()
	e.Cause = err
	return e
}

// IsTokenUnreadable reports whether err is that answer; the account itself
// is not disconnected then.
func IsTokenUnreadable(err error) bool { return errors.Is(err, crypto.ErrDecrypt) }

// TokenMissing follows a send that found no token on the account, in tx:
// the account is disconnected, so its messages wait for a new one.
func (s *Service) TokenMissing(ctx context.Context, tx pgx.Tx, id uuid.UUID) error {
	acc, err := db.New(tx).LockWhatsAppAccount(ctx, id)
	if err != nil || len(acc.AccessTokenEnc) > 0 && !acc.PlatformManaged || acc.Status == StatusDisconnected {
		return err
	}
	return s.MarkDisconnected(ctx, tx, id, ReasonTokenLost)
}

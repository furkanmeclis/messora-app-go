package channels

import (
	"context"
	"errors"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// A disconnected account (docs/WHATSAPP.md, "Disconnected accounts"): its
// connection ended in WhatsApp, or Meta no longer takes its token. What
// customers write still arrives; sending waits until it is connected again.

// StatusDisconnected is the status of such an account.
const StatusDisconnected = "disconnected"

// CodeDisconnected is the API error of what needs a connected account, the
// error code of API messages that failed by the disconnect, and the pause
// reason of its campaigns.
const CodeDisconnected = "channel_disconnected"

// Disconnect reasons (whatsapp_accounts.disconnect_reason).
const (
	// ReasonPartnerRemoved: the company disconnected Messora in the
	// WhatsApp Business app or in Business Manager.
	ReasonPartnerRemoved = "partner_removed"
	// ReasonAppUninstalled: Messora's app was removed from the business.
	ReasonAppUninstalled = "app_uninstalled"
	// ReasonOffboarded: Meta ended the number's use with the Cloud API
	// (the WhatsApp Business app was not opened for long, or was set up
	// on another phone).
	ReasonOffboarded = "offboarded"
	// ReasonTokenLost: Meta refused the token of two sends.
	ReasonTokenLost = "token_lost"
)

const (
	// TokenErrorWindow: two refusals of the token within it disconnect.
	TokenErrorWindow = 24 * time.Hour
	// TokenErrorGap is how far apart two refusals must be to count as two.
	// Sends run in parallel, so one hiccup at Meta refuses several at
	// once; a request takes at most 20 seconds, and a minute is past
	// everything that was on its way with the first.
	TokenErrorGap = time.Minute
	// TokenRetryAfter is when a message whose token was refused once is
	// tried again: late enough to count as the second refusal.
	TokenRetryAfter = TokenErrorGap + 30*time.Second
)

var disconnectTexts = map[string]string{
	ReasonPartnerRemoved: "WhatsApp was disconnected from Messora in the WhatsApp Business app or in Business Manager. Connect the account again.",
	ReasonAppUninstalled: "Messora's app was removed from this WhatsApp Business Account. Connect the account again.",
	ReasonOffboarded:     "WhatsApp ended the connection of this number (for example after the WhatsApp Business app was not opened for a long time, or was moved to another phone). Connect the account again.",
	ReasonTokenLost:      "Meta no longer accepts this account's access. Connect the account again.",
}

// noticeReasons are the same for the owners' notification.
var noticeReasons = map[string][2]string{ // Turkish, English
	ReasonPartnerRemoved: {"Bağlantı WhatsApp Business uygulamasından ya da Business Manager’dan kaldırılmış.", "The connection was removed in the WhatsApp Business app or in Business Manager."},
	ReasonAppUninstalled: {"Messora uygulaması WhatsApp Business hesabından kaldırılmış.", "Messora's app was removed from the WhatsApp Business account."},
	ReasonOffboarded:     {"WhatsApp bu numaranın bağlantısını sonlandırmış.", "WhatsApp ended this number's connection."},
	ReasonTokenLost:      {"Meta, hesabın erişim iznini artık kabul etmiyor.", "Meta no longer accepts the account's access."},
}

// DisconnectHooks are told, inside the transaction that changes the state
// and with the account's row locked, what else has to follow it.
type DisconnectHooks struct {
	// Disconnected: campaigns pause, queued API messages fail.
	Disconnected func(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error
	// Released: the messages that waited go on. The account was connected
	// again, or it was switched off and nothing is worth waiting for.
	Released func(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error
}

// SetDisconnectHooks installs the hooks.
func (s *Service) SetDisconnectHooks(h DisconnectHooks) { s.onDisconnect = h }

// ErrDisconnected refuses what needs a connected account.
func ErrDisconnected() *apperr.Error {
	return apperr.Conflict(CodeDisconnected, "The WhatsApp account is disconnected. Connect it again before sending.")
}

// CheckConnected returns ErrDisconnected for a disconnected account.
func CheckConnected(ctx context.Context, q *db.Queries, accountID uuid.UUID) error {
	st, err := q.WhatsAppAccountStatus(ctx, accountID)
	if err != nil {
		return err
	}
	if st == StatusDisconnected {
		return ErrDisconnected()
	}
	return nil
}

// MarkDisconnected ends an account's connection in tx: sending waits, its
// campaigns pause and the people who manage channels are told once. An
// account that is disconnected already, or switched off, stays as it is.
func (s *Service) MarkDisconnected(ctx context.Context, tx pgx.Tx, accountID uuid.UUID, reason string) error {
	return s.MarkDisconnectedAt(ctx, tx, accountID, reason, time.Now())
}

// MarkDisconnectedAt is MarkDisconnected for an event of time at (whole
// seconds, as Meta sends them). One from before the last reconnect is
// ignored: webhooks arrive out of order.
func (s *Service) MarkDisconnectedAt(ctx context.Context, tx pgx.Tx, accountID uuid.UUID, reason string, at time.Time) error {
	text, ok := disconnectTexts[reason]
	if !ok {
		return errors.New("channels: unknown disconnect reason " + reason)
	}
	q := db.New(tx)
	acc, err := q.LockWhatsAppAccount(ctx, accountID)
	if err != nil {
		return err
	}
	if acc.ReconnectedAt != nil && at.Before(acc.ReconnectedAt.Truncate(time.Second)) {
		s.log.InfoContext(ctx, "disconnect from before the last reconnect ignored", "account_id", accountID, "reason", reason)
		return nil
	}
	if acc.Status == StatusDisconnected {
		// The token failed first, and now Meta says why.
		return q.SetWhatsAppDisconnectReason(ctx, db.SetWhatsAppDisconnectReasonParams{ID: accountID, Reason: &reason, LastError: &text})
	}
	if now := time.Now(); at.After(now) {
		at = now
	}
	acc, err = q.SetWhatsAppAccountDisconnected(ctx, db.SetWhatsAppAccountDisconnectedParams{ID: accountID, Reason: &reason, At: &at, LastError: &text})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // switched off
	}
	if err != nil {
		return err
	}
	s.log.WarnContext(ctx, "WhatsApp account disconnected", "account_id", accountID, "reason", reason)
	if err := audit.Record(ctx, q, audit.Entry{Action: "channel.disconnected", EntityType: "whatsapp_account", EntityID: &accountID,
		Changes: map[string]any{"reason": reason}}); err != nil {
		return err
	}
	if s.onDisconnect.Disconnected != nil {
		if err := s.onDisconnect.Disconnected(ctx, tx, q, acc); err != nil {
			return err
		}
	}
	words := noticeReasons[reason]
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ChannelDisconnected, Permission: "channels.manage", Link: "/settings/phone-numbers",
		// The state changes once per disconnect, so this is written once.
		Key:    "channel.disconnected:" + accountID.String() + ":" + strconv.FormatInt(time.Now().UnixNano(), 36),
		Params: map[string]string{"account": acc.Name, "reason.tr": words[0], "reason.en": words[1]},
		Data:   map[string]string{"account_id": accountID.String()}})
}

// MarkReconnected ends the disconnected state in tx: the account is active
// and the messages that waited are sent. Other accounts stay as they are.
func (s *Service) MarkReconnected(ctx context.Context, tx pgx.Tx, accountID uuid.UUID) error {
	return s.MarkReconnectedAt(ctx, tx, accountID, time.Now())
}

// MarkReconnectedAt is MarkReconnected for an event of time at; one from
// before the disconnect is ignored.
func (s *Service) MarkReconnectedAt(ctx context.Context, tx pgx.Tx, accountID uuid.UUID, at time.Time) error {
	q := db.New(tx)
	acc, err := q.LockWhatsAppAccount(ctx, accountID)
	if err != nil {
		return err
	}
	if now := time.Now(); at.After(now) {
		at = now
	}
	if acc.Status != StatusDisconnected {
		// The disconnect it follows may still be on its way.
		return q.NoteWhatsAppReconnect(ctx, db.NoteWhatsAppReconnectParams{ID: accountID, At: &at})
	}
	if acc.DisconnectedAt != nil && at.Before(acc.DisconnectedAt.Truncate(time.Second)) {
		s.log.InfoContext(ctx, "reconnect from before the disconnect ignored", "account_id", accountID)
		return nil
	}
	reason := deref(acc.DisconnectReason)
	acc, err = q.SetWhatsAppAccountReconnected(ctx, db.SetWhatsAppAccountReconnectedParams{ID: accountID, At: &at})
	if err != nil {
		return err
	}
	s.log.InfoContext(ctx, "WhatsApp account connected again", "account_id", accountID)
	if err := audit.Record(ctx, q, audit.Entry{Action: "channel.reconnected", EntityType: "whatsapp_account", EntityID: &accountID,
		Changes: map[string]any{"after": reason}}); err != nil {
		return err
	}
	return s.released(ctx, tx, q, acc)
}

func (s *Service) released(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
	if s.onDisconnect.Released == nil {
		return nil
	}
	return s.onDisconnect.Released(ctx, tx, q, acc)
}

// recovered follows a token check by a person that passed: a flagged
// account is usable again, and so is one that was disconnected because its
// token failed. One that was removed in WhatsApp needs connecting again,
// whatever its old token answers.
func (s *Service) recovered(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID) error {
	if err := q.ReactivateWhatsAppAccount(ctx, id); err != nil {
		return err
	}
	acc, err := q.LockWhatsAppAccount(ctx, id)
	if err != nil {
		return err
	}
	if acc.Status == StatusDisconnected && deref(acc.DisconnectReason) == ReasonTokenLost {
		return s.MarkReconnected(ctx, tx, id)
	}
	return nil
}

// TokenRefused counts, in tx, that Meta refused the account's token for a
// send that began at started, and reports whether the account is
// disconnected now. One refusal may be a blip: a second one within
// TokenErrorWindow, at least TokenErrorGap later, disconnects. The count is
// kept with the account and cleared by a send that works (TokenWorked).
func (s *Service) TokenRefused(ctx context.Context, tx pgx.Tx, accountID uuid.UUID, e *whatsapp.APIError, started time.Time) (bool, error) {
	q := db.New(tx)
	acc, err := q.LockWhatsAppAccount(ctx, accountID)
	if err != nil {
		return false, err
	}
	now := time.Now()
	switch {
	case acc.Status == StatusDisconnected:
		return true, nil
	case acc.Status == "disabled", acc.ReconnectedAt != nil && started.Before(*acc.ReconnectedAt):
		return false, nil // switched off, or sent with the token before this one
	case acc.TokenErrorAt == nil || now.Sub(*acc.TokenErrorAt) > TokenErrorWindow:
		s.log.WarnContext(ctx, "Meta refused the account's token; another refusal disconnects it", "account_id", accountID, "code", e.Code, "subcode", e.Subcode)
		return false, q.SetWhatsAppTokenError(ctx, db.SetWhatsAppTokenErrorParams{ID: accountID, At: &now})
	case now.Sub(*acc.TokenErrorAt) < TokenErrorGap:
		return false, nil
	}
	return true, s.MarkDisconnected(ctx, tx, accountID, ReasonTokenLost)
}

// TokenWorked forgets a counted refusal of acc's token after a send that
// began at started was accepted.
func (s *Service) TokenWorked(ctx context.Context, acc db.WhatsappAccount, started time.Time) {
	if acc.TokenErrorAt == nil {
		return
	}
	if err := s.q.ClearWhatsAppTokenError(ctx, db.ClearWhatsAppTokenErrorParams{ID: acc.ID, Before: &started}); err != nil {
		s.log.WarnContext(ctx, "clear the counted token error", "account_id", acc.ID, "error", err)
	}
}

// TokenInDoubt reports whether acc is flagged because of its token: a send
// may try it (Meta decides, and the message waits when it is refused),
// unlike one of an account with another problem.
func TokenInDoubt(acc db.WhatsappAccount) bool {
	return acc.Status == "error" && acc.LastErrorCode != nil && whatsapp.TokenGone(int(*acc.LastErrorCode))
}

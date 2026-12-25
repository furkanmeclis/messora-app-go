package channels

import (
	"bytes"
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
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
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
	// ReasonTokenLost: Meta refused the token of two sends, and the token
	// itself when asked.
	ReasonTokenLost = "token_lost"
)

const (
	// TokenErrorWindow is how far apart two refusals of the token disconnect,
	// when Meta confirms that the token does not work.
	TokenErrorWindow = 24 * time.Hour
	// TokenErrorGap is how far apart two refusals must be to count as two.
	// Sends run in parallel, so one hiccup at Meta refuses several at
	// once; a request takes at most 20 seconds, and a minute is past
	// everything that was on its way with the first.
	TokenErrorGap = time.Minute
	// TokenRetryAfter is when a message whose token was refused once is
	// tried again: late enough to count as the second refusal.
	TokenRetryAfter = TokenErrorGap + 30*time.Second
	// maxTokenRetryAfter bounds the wait while Meta does not say whether
	// the token works.
	maxTokenRetryAfter = 5 * time.Minute
	// tokenProbeGap is how long nobody else asks Meta about a token after
	// someone started to; tokenProbeTimeout ends the question before that.
	tokenProbeGap     = time.Minute
	tokenProbeTimeout = 40 * time.Second
)

// ReconnectGrace is how long a token given by a reconnect is left alone: no
// periodic check runs, and a refusal does not count against it. Meta needs a
// moment until a new token works everywhere.
const ReconnectGrace = 10 * time.Minute

// justReconnected reports whether acc was connected again within
// ReconnectGrace.
func justReconnected(acc db.WhatsappAccount) bool {
	return acc.ReconnectedAt != nil && time.Since(*acc.ReconnectedAt) < ReconnectGrace
}

var disconnectTexts = map[string]string{
	ReasonPartnerRemoved: "WhatsApp was disconnected from Messora in the WhatsApp Business app or in Business Manager. Connect the account again.",
	ReasonAppUninstalled: "Messora's app was removed from this WhatsApp Business Account. Connect the account again.",
	ReasonOffboarded:     "WhatsApp ended the connection of this number (for example after the WhatsApp Business app was not opened for a long time, or was moved to another phone). Connect the account again.",
	ReasonTokenLost:      "Meta no longer accepts this account's access. Connect the account again.",
}

// noticeReasons are the same for the owners' notification.
var noticeReasons = map[string]map[string]string{
	ReasonPartnerRemoved: {
		"tr": "Bağlantı WhatsApp Business uygulamasından ya da Business Manager’dan kaldırılmış.",
		"en": "The connection was removed in the WhatsApp Business app or in Business Manager.",
		"de": "Die Verbindung wurde in der WhatsApp Business App oder im Business Manager entfernt.",
		"es": "La conexión se eliminó en la aplicación WhatsApp Business o en Business Manager.",
		"fr": "La connexion a été supprimée dans l’application WhatsApp Business ou dans Business Manager.",
		"it": "Il collegamento è stato rimosso nell’app WhatsApp Business o in Business Manager.",
	},
	ReasonAppUninstalled: {
		"tr": "Messora uygulaması WhatsApp Business hesabından kaldırılmış.",
		"en": "Messora's app was removed from the WhatsApp Business account.",
		"de": "Die Messora-App wurde aus dem WhatsApp-Business-Konto entfernt.",
		"es": "La aplicación de Messora se quitó de la cuenta de WhatsApp Business.",
		"fr": "L’application Messora a été retirée du compte WhatsApp Business.",
		"it": "L’app di Messora è stata rimossa dall’account WhatsApp Business.",
	},
	ReasonOffboarded: {
		"tr": "WhatsApp bu numaranın bağlantısını sonlandırmış.",
		"en": "WhatsApp ended this number's connection.",
		"de": "WhatsApp hat die Verbindung dieser Nummer beendet.",
		"es": "WhatsApp finalizó la conexión de este número.",
		"fr": "WhatsApp a mis fin à la connexion de ce numéro.",
		"it": "WhatsApp ha interrotto il collegamento di questo numero.",
	},
	ReasonTokenLost: {
		"tr": "Meta, hesabın erişim iznini artık kabul etmiyor.",
		"en": "Meta no longer accepts the account's access.",
		"de": "Meta akzeptiert den Zugriff des Kontos nicht mehr.",
		"es": "Meta ya no acepta el acceso de la cuenta.",
		"fr": "Meta n’accepte plus l’accès du compte.",
		"it": "Meta non accetta più l’accesso dell’account.",
	},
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
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ChannelDisconnected, Permission: "channels.manage", Link: "/settings/phone-numbers",
		// The state changes once per disconnect, so this is written once.
		Key:    "channel.disconnected:" + accountID.String() + ":" + strconv.FormatInt(time.Now().UnixNano(), 36),
		Params: notify.InLanguages(map[string]string{"account": acc.Name}, "reason", noticeReasons[reason]),
		Data:   map[string]string{"account_id": accountID.String()}})
}

// MarkReconnected ends the disconnected state in tx: the account is active
// and the messages that waited are sent. Other accounts stay as they are.
func (s *Service) MarkReconnected(ctx context.Context, tx pgx.Tx, accountID uuid.UUID) error {
	return s.MarkReconnectedAt(ctx, tx, accountID, time.Now())
}

// MarkReconnectedAt is MarkReconnected for an event of time at; one from
// before the disconnect is ignored. An account without a token stays
// disconnected: a new token is stored first.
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
	if len(acc.AccessTokenEnc) == 0 {
		// Nothing could be sent: it needs a new token first.
		s.log.WarnContext(ctx, "reconnect of an account without a token ignored", "account_id", accountID)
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

// TokenState is what is known about an account's token after Meta refused
// it for a send.
type TokenState int

// Token states.
const (
	// TokenDoubted: one refusal may be a blip. The send is tried again.
	TokenDoubted TokenState = iota
	// TokenAsk: the caller asks Meta about the token (ProbeToken) outside
	// any transaction, and settles the answer (SettleProbe).
	TokenAsk
	// TokenUnconfirmed: refused again, but Meta has not said yet whether
	// the token works: it gave no clear answer, or another worker is
	// asking. The send waits, and that is not an attempt.
	TokenUnconfirmed
	// TokenWorks: the refusals were about the message.
	TokenWorks
	// TokenLost: the account is disconnected.
	TokenLost
)

// TokenVerdict is a TokenState and when a send that waits is tried again.
type TokenVerdict struct {
	State      TokenState
	RetryAfter time.Duration
}

// waitForToken grows with the time the token has been in doubt. It stays
// below ten minutes, when the reaper takes a message's task for lost.
func waitForToken(since *time.Time) time.Duration {
	if since == nil {
		return TokenRetryAfter
	}
	return min(max(time.Since(*since), TokenRetryAfter), maxTokenRetryAfter)
}

// TokenRefused counts, in tx, that Meta refused the account's token for a
// send that began at started. A second refusal within TokenErrorWindow, at
// least TokenErrorGap later, asks for a probe: the code of a refused
// message alone does not prove that the token is dead. The count is kept
// with the account and cleared by a send that works (TokenWorked).
func (s *Service) TokenRefused(ctx context.Context, tx pgx.Tx, accountID uuid.UUID, e *whatsapp.APIError, started time.Time) (TokenVerdict, error) {
	q := db.New(tx)
	doubted := TokenVerdict{State: TokenDoubted, RetryAfter: TokenRetryAfter}
	acc, err := q.LockWhatsAppAccount(ctx, accountID)
	if err != nil {
		return doubted, err
	}
	now := time.Now()
	switch {
	case acc.Status == StatusDisconnected:
		return TokenVerdict{State: TokenLost}, nil
	case acc.Status == "disabled", acc.ReconnectedAt != nil && started.Before(*acc.ReconnectedAt):
		return doubted, nil // switched off, or sent with the token before this one
	case justReconnected(acc):
		// Too early to judge the new token: the send waits.
		return TokenVerdict{State: TokenUnconfirmed, RetryAfter: TokenRetryAfter}, nil
	case acc.TokenErrorAt == nil || now.Sub(*acc.TokenErrorAt) > TokenErrorWindow:
		s.log.WarnContext(ctx, "Meta refused the account's token; after another refusal Meta is asked about it", "account_id", accountID, "code", e.Code, "subcode", e.Subcode)
		return doubted, q.SetWhatsAppTokenError(ctx, db.SetWhatsAppTokenErrorParams{ID: accountID, At: &now})
	case now.Sub(*acc.TokenErrorAt) < TokenErrorGap:
		return doubted, nil
	}
	mine, err := startProbe(ctx, q, accountID)
	if err != nil {
		return doubted, err
	}
	if !mine {
		return TokenVerdict{State: TokenUnconfirmed, RetryAfter: waitForToken(acc.TokenErrorAt)}, nil
	}
	return TokenVerdict{State: TokenAsk, RetryAfter: waitForToken(acc.TokenErrorAt)}, nil
}

// startProbe reserves the account's next question to Meta for the caller:
// many workers are refused at once, and one of them asks.
func startProbe(ctx context.Context, q *db.Queries, accountID uuid.UUID) (bool, error) {
	n, err := q.StartWhatsAppTokenProbe(ctx, db.StartWhatsAppTokenProbeParams{ID: accountID, GapSeconds: tokenProbeGap.Seconds()})
	return n > 0, err
}

type probeResult int

const (
	probeUnclear probeResult = iota // no clear answer: ask again later
	probeWorks
	probeRefused
)

// TokenProbe is Meta's answer to a question about an account's token.
type TokenProbe struct {
	result  probeResult
	token   []byte // as stored when it was asked about
	started time.Time
}

// outdated reports whether acc got another token, or was connected again,
// since p was asked.
func (p TokenProbe) outdated(acc db.WhatsappAccount) bool {
	return !bytes.Equal(p.token, acc.AccessTokenEnc) || acc.ReconnectedAt != nil && acc.ReconnectedAt.After(p.started)
}

// ProbeToken asks Meta about the account's token itself, as CheckToken
// does, and changes nothing. It must not run inside a transaction.
func (s *Service) ProbeToken(ctx context.Context, accountID uuid.UUID) TokenProbe {
	ctx, cancel := context.WithTimeout(ctx, tokenProbeTimeout)
	defer cancel()
	p := TokenProbe{started: time.Now()}
	acc, token, err := s.accountToken(ctx, accountID)
	if err == nil {
		p.token = acc.AccessTokenEnc
		err = s.askAboutToken(ctx, acc, token)
	}
	p.result = probeResultOf(err)
	s.log.InfoContext(ctx, "asked Meta about the account's token", "account_id", accountID,
		"works", p.result == probeWorks, "refused", p.result == probeRefused, "error", logger.SafeErr(err))
	return p
}

// askAboutToken asks Meta whether token works for acc.
func (s *Service) askAboutToken(ctx context.Context, acc db.WhatsappAccount, token string) error {
	appID, appSecret := s.appCredentials(ctx, acc)
	if _, err := s.describeToken(ctx, acc.WabaID, appID, appSecret, token); err != nil {
		return err
	}
	// Like a send, this needs the token to reach the account.
	_, err := s.wa.ListPhoneNumbers(ctx, acc.WabaID, token)
	return err
}

func probeResultOf(err error) probeResult {
	var problem *tokenProblem
	var api *whatsapp.APIError
	switch {
	case err == nil:
		return probeWorks
	case errors.As(err, &problem):
		return probeRefused
	case errors.As(err, &api) && (api.TokenGone() || api.NoAccess()):
		return probeRefused
	}
	return probeUnclear // the network, a timeout, Meta's own trouble, a rate limit
}

// SettleProbe applies the answer to a TokenAsk in tx. What happened to the
// account while Meta was asked counts more than the answer.
func (s *Service) SettleProbe(ctx context.Context, tx pgx.Tx, accountID uuid.UUID, p TokenProbe) (TokenVerdict, error) {
	q := db.New(tx)
	acc, err := q.LockWhatsAppAccount(ctx, accountID)
	if err != nil {
		return TokenVerdict{}, err
	}
	later := TokenVerdict{State: TokenUnconfirmed, RetryAfter: waitForToken(acc.TokenErrorAt)}
	switch {
	case acc.Status == StatusDisconnected:
		return TokenVerdict{State: TokenLost}, nil
	case acc.Status == "disabled", p.outdated(acc), p.result == probeUnclear:
		return later, nil
	case p.result == probeWorks:
		now := time.Now()
		return TokenVerdict{State: TokenWorks}, q.ClearWhatsAppTokenError(ctx, db.ClearWhatsAppTokenErrorParams{ID: accountID, Before: &now})
	case acc.TokenErrorAt == nil:
		return later, nil // a send worked meanwhile
	}
	return TokenVerdict{State: TokenLost}, s.MarkDisconnected(ctx, tx, accountID, ReasonTokenLost)
}

// TypeConfirmDisconnect is the task that confirms a DisconnectReport.
const TypeConfirmDisconnect = "channels:confirm_disconnect"

// DisconnectReport is an event of Meta that says a partner was removed
// from an account.
type DisconnectReport struct {
	AccountID uuid.UUID `json:"account_id"`
	Reason    string    `json:"reason"`
	At        time.Time `json:"at"`
}

// ReportDisconnect handles Meta's event that acc's connection ended. An
// account connected through the company's own app may have lost another
// partner than Messora, and the event does not say which: Meta is asked
// about the token first, by a task of its own.
func (s *Service) ReportDisconnect(ctx context.Context, tx pgx.Tx, acc db.WhatsappAccount, reason string, at time.Time) error {
	if acc.ConnectionMethod != MethodOwnApp || reason == ReasonOffboarded {
		return s.MarkDisconnectedAt(ctx, tx, acc.ID, reason, at)
	}
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeConfirmDisconnect), DisconnectReport{AccountID: acc.ID, Reason: reason, At: at}, 0)
	return err
}

// ConfirmDisconnect is the TypeConfirmDisconnect task. after is when to try
// again because Meta gave no clear answer; zero means done.
func (s *Service) ConfirmDisconnect(ctx context.Context, r DisconnectReport) (after time.Duration, err error) {
	acc, err := s.q.GetWhatsAppAccount(ctx, r.AccountID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	mark := func(p *TokenProbe) error {
		return s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			acc, err := q.LockWhatsAppAccount(ctx, r.AccountID)
			if err != nil {
				return err
			}
			if p != nil && acc.Status != StatusDisconnected && p.outdated(acc) {
				after = tokenProbeGap
				return nil
			}
			return s.MarkDisconnectedAt(ctx, tx, r.AccountID, r.Reason, r.At)
		})
	}
	if acc.Status == StatusDisconnected {
		return 0, mark(nil) // its token failed first: now the reason is known
	}
	if acc.Status == "disabled" {
		return 0, nil
	}
	if time.Since(r.At) > TokenErrorWindow {
		// Refused sends still find out.
		s.log.WarnContext(ctx, "a reported disconnect could not be confirmed", "account_id", r.AccountID, "reason", r.Reason)
		return 0, nil
	}
	if justReconnected(acc) {
		return ReconnectGrace - time.Since(*acc.ReconnectedAt) + time.Second, nil
	}
	mine, err := startProbe(ctx, s.q, r.AccountID)
	if err != nil {
		return 0, err
	}
	if !mine {
		return tokenProbeGap, nil
	}
	p := s.ProbeToken(ctx, r.AccountID)
	switch p.result {
	case probeWorks:
		s.log.InfoContext(ctx, "a partner was removed from the WhatsApp account, but the connection works", "account_id", r.AccountID, "reason", r.Reason)
		return 0, nil
	case probeRefused:
		err = mark(&p)
		return after, err
	}
	return maxTokenRetryAfter, nil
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

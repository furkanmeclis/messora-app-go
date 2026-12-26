package channels

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/imageprep"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// TypeTokenCheck is the periodic task that re-validates every account's
// access token with Meta.
const TypeTokenCheck = "channels:token_check"

// Scopes a token must carry for Messora to work.
var requiredScopes = []string{"whatsapp_business_management", "whatsapp_business_messaging"}

// ExpiryNotice is how long before a token's expiry the owners are warned.
const ExpiryNotice = 7 * 24 * time.Hour

// shortLived: user tokens closer than this to expiry are exchanged for a
// long-lived one when the app secret is known (Graph Explorer tokens live
// about an hour, "temporary" dashboard tokens 24 hours).
const shortLived = 3 * 24 * time.Hour

// Attention is a WhatsApp account that needs attention, and why.
type Attention struct {
	AccountName, WabaID, Reason string
	// API is Meta's refusal that caused it (nil for a warning such as an
	// expiring token); it is explained in the reader's language.
	API *whatsapp.APIError
}

// AttentionReason is the reason of a, in the reader's locale: Meta's
// refusal in plain language (what happened and what to do) when there is
// one, else the stored reason. The explanations are in Turkish and
// English; the other languages read the translated reason instead.
func AttentionReason(locale string, a Attention) string {
	lang := whatsapp.LangOf(locale)
	if r := ReasonIn(locale, a.Reason); a.API == nil || lang == "en" && r != a.Reason {
		return r
	}
	l := whatsapp.Explain(a.API, "").In(lang)
	return l.Title + ". " + l.What + " " + l.Fix
}

// Notifier tells the owners and admins that an account needs attention.
type Notifier func(ctx context.Context, a Attention)

// SetNotifier installs the notifier (e-mail to owners and admins).
func (s *Service) SetNotifier(n Notifier) { s.notify = n }

// tokenReport is what Messora learnt about a token.
type tokenReport struct {
	token   string // possibly exchanged for a long-lived one
	info    whatsapp.TokenInfo
	checked bool // debug_token answered
	warning string
}

// tokenProblem is a token Meta does not accept for this account.
// code is the Graph code the problem corresponds to (190 invalid, 200 a
// permission is missing, 10 no access to the account), for its explanation.
type tokenProblem struct {
	msg  string
	code int
}

func (p *tokenProblem) Error() string { return p.msg }

// inspectToken asks Meta what token is: valid, which type, until when, with
// which permissions on which WhatsApp Business Accounts. A token that will
// not work returns *tokenProblem.
func (s *Service) inspectToken(ctx context.Context, wabaID, appID, appSecret, token string) (tokenReport, error) {
	rep, err := s.describeToken(ctx, wabaID, appID, appSecret, token)
	if err != nil || !rep.checked {
		return rep, err
	}
	// A short-lived user token: trade it for a long-lived one.
	if info := rep.info; info.ExpiresAt != nil && info.Type == "USER" && appID != "" && appSecret != "" && time.Until(*info.ExpiresAt) < shortLived {
		long, _, err := s.wa.ExchangeToken(ctx, appID, appSecret, token)
		if err == nil && long != "" {
			if again, err := s.wa.DebugToken(ctx, long, inspector(appID, appSecret)); err == nil && again.Valid {
				rep.token, rep.info = long, again
			}
		} else if err != nil {
			s.log.Warn("token exchange failed", "waba_id", logger.Safe(wabaID), "error", logger.SafeErr(err))
		}
	}
	if exp := rep.info.ExpiresAt; exp != nil {
		rep.warning = fmt.Sprintf("This token expires on %s. A System User token (Business Settings → System users → Generate token) never expires; replace it before then.", exp.Format("2006-01-02"))
	}
	return rep, nil
}

// inspector is the app token debug_token is asked with, if there is one.
func inspector(appID, appSecret string) string {
	if appID == "" || appSecret == "" {
		return ""
	}
	return appID + "|" + appSecret
}

// describeToken is inspectToken without changing the token.
func (s *Service) describeToken(ctx context.Context, wabaID, appID, appSecret, token string) (tokenReport, error) {
	rep := tokenReport{token: token}
	info, err := s.wa.DebugToken(ctx, token, inspector(appID, appSecret))
	if err != nil {
		if errors.Is(err, whatsapp.ErrDryRun) {
			return rep, err
		}
		// Inspection is best effort: some tokens may not inspect
		// themselves. The phone-number check that follows still proves the
		// token works.
		rep.warning = "Meta did not report this token's expiry, so Messora cannot warn before it stops working. Use a System User token, or add the App ID and App secret."
		s.log.Warn("debug_token failed", "waba_id", logger.Safe(wabaID), "error", logger.SafeErr(err))
		return rep, nil
	}
	rep.checked, rep.info = true, info
	if !info.Valid {
		msg := "Meta says this access token is not valid"
		if info.Error != "" {
			msg += ": " + info.Error
		}
		return rep, &tokenProblem{msg: msg + ". Create a System User token in Business Settings (it never expires).", code: 190}
	}
	var missing []string
	for _, sc := range requiredScopes {
		if !slices.Contains(info.Scopes, sc) {
			missing = append(missing, sc)
		}
	}
	if len(missing) > 0 {
		return rep, &tokenProblem{msg: "The access token lacks the permission " + strings.Join(missing, " and ") + ".", code: 200}
	}
	if ids := info.Targets["whatsapp_business_management"]; len(ids) > 0 && !slices.Contains(ids, wabaID) {
		return rep, &tokenProblem{msg: fmt.Sprintf("The access token has no access to WhatsApp Business Account %s; assign the account to the System User in Business Settings.", wabaID), code: 10}
	}
	return rep, nil
}

// asValidation turns a token problem into a form error on access_token.
func asValidation(err error) error {
	var p *tokenProblem
	if errors.As(err, &p) {
		e := apperr.Validation("access_token", p.msg)
		e.Explanation = func(lang string) any {
			return explanationAPI(whatsapp.ExplainParts(p.code, 0, "", p.msg, ""), lang)
		}
		return e
	}
	if errors.Is(err, whatsapp.ErrDryRun) {
		return metaFailure(err)
	}
	return err
}

func (s *Service) saveTokenInfo(ctx context.Context, q *db.Queries, id uuid.UUID, rep tokenReport) (db.WhatsappAccount, error) {
	p := db.SetWhatsAppTokenInfoParams{ID: id}
	if rep.checked {
		t := rep.info.Type
		p.TokenType, p.TokenExpiresAt, p.TokenDataAccessExpiresAt, p.TokenScopes = &t, rep.info.ExpiresAt, rep.info.DataAccessExpiresAt, rep.info.Scopes
	}
	if rep.warning != "" {
		w := rep.warning
		p.TokenWarning = &w
	}
	return q.SetWhatsAppTokenInfo(ctx, p)
}

// appCredentials returns an account's app id and app secret, if stored.
// A Tech Provider account uses Messora's app.
func (s *Service) appCredentials(ctx context.Context, acc db.WhatsappAccount) (appID, appSecret string) {
	if acc.ConnectionMethod == MethodTechProvider {
		cfg, err := s.TechProvider(ctx)
		if err != nil {
			s.log.WarnContext(ctx, "read the tech provider settings", "error", err)
			return "", ""
		}
		return cfg.AppID, cfg.AppSecret
	}
	if acc.AppID != nil {
		appID = *acc.AppID
	}
	if len(acc.AppSecretEnc) > 0 {
		if b, err := s.sealer.Open(acc.AppSecretEnc, secretAD(acc.ID)); err == nil {
			appSecret = string(b)
		}
	}
	return appID, appSecret
}

// CheckToken re-validates one account's token now (the "Check connection"
// button and the periodic job). The account is flagged when Meta refuses
// the token and reactivated when it works again. Right after a reconnect
// (ReconnectGrace) a refusal is only answered to the person who asked.
func (s *Service) CheckToken(ctx context.Context, id uuid.UUID) (db.WhatsappAccount, error) {
	acc, token, err := s.accountToken(ctx, id)
	if err != nil {
		return acc, err
	}
	appID, appSecret := s.appCredentials(ctx, acc)
	rep, err := s.inspectToken(ctx, acc.WabaID, appID, appSecret, token)
	var problem *tokenProblem
	if errors.As(err, &problem) {
		if justReconnected(acc) {
			return acc, metaFailure(&whatsapp.APIError{Code: problem.code, Message: problem.msg})
		}
		s.flagCode(ctx, id, problem.msg, &problem.code)
		s.attention(ctx, acc, problem.msg, &whatsapp.APIError{Code: problem.code, Message: problem.msg})
		return s.q.GetWhatsAppAccount(ctx, id)
	}
	if err != nil {
		return acc, metaFailure(err)
	}
	// The token must still reach the account's numbers.
	numbers, err := s.wa.ListPhoneNumbers(ctx, acc.WabaID, rep.token)
	if err != nil {
		var api *whatsapp.APIError
		if errors.As(err, &api) && api.TokenGone() && justReconnected(acc) {
			return acc, metaFailure(err)
		}
		s.flag(ctx, id, err)
		if api != nil {
			s.attention(ctx, acc, whatsapp.AccountProblemReason(api), api)
		}
		return s.q.GetWhatsAppAccount(ctx, id)
	}
	err = s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if rep.token != token && !acc.PlatformManaged {
			sealed, err := s.sealer.Seal([]byte(rep.token), tokenAD(id))
			if err != nil {
				return err
			}
			if _, err := q.UpdateWhatsAppAccount(ctx, db.UpdateWhatsAppAccountParams{ID: id, AccessTokenEnc: sealed}); err != nil {
				return err
			}
		}
		if err := s.upsertNumbers(ctx, tx, q, id, numbers); err != nil {
			return err
		}
		if acc, err = s.saveTokenInfo(ctx, q, id, rep); err != nil {
			return err
		}
		return s.recovered(ctx, tx, q, id)
	})
	if err != nil {
		return acc, err
	}
	if exp := rep.info.ExpiresAt; exp != nil && time.Until(*exp) < ExpiryNotice {
		s.attention(ctx, acc, fmt.Sprintf("The access token of %q expires on %s; afterwards nothing can be sent. Replace it with a System User token under Channels.", acc.Name, exp.Format("2006-01-02 15:04 MST")), nil)
	}
	return s.q.GetWhatsAppAccount(ctx, id)
}

// CheckTokens re-validates every active or flagged account. A disconnected
// one is left alone: only connecting it again ends that. So is one that was
// connected again a moment ago (ReconnectGrace).
func (s *Service) CheckTokens(ctx context.Context) error {
	accs, err := s.q.ListWhatsAppAccountsToCheck(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, a := range accs {
		// The next system user token brings a managed one back.
		waits := a.PlatformManaged && deref(a.DisconnectReason) == ReasonTokenLost
		if a.Status == StatusDisconnected && !waits || justReconnected(a) {
			continue
		}
		if _, err := s.CheckToken(ctx, a.ID); err != nil {
			errs = append(errs, fmt.Errorf("account %s: %w", a.ID, err))
		}
	}
	return errors.Join(errs...)
}

// attention records and announces a problem, at most once a day per
// account.
func (s *Service) attention(ctx context.Context, acc db.WhatsappAccount, reason string, api *whatsapp.APIError) {
	if acc.Status == StatusDisconnected {
		return // its owners were told when it happened
	}
	if api != nil && api.TokenGone() && justReconnected(acc) {
		return // too early to judge the new token
	}
	if acc.TokenNotifiedAt != nil && time.Since(*acc.TokenNotifiedAt) < 24*time.Hour {
		return
	}
	if err := s.tx(ctx, func(q *db.Queries) error {
		if err := q.MarkWhatsAppTokenNotified(ctx, acc.ID); err != nil {
			return err
		}
		id := acc.ID
		return audit.Record(ctx, q, audit.Entry{Action: "channel.attention", EntityType: "whatsapp_account", EntityID: &id,
			Changes: map[string]any{"reason": reason}})
	}); err != nil {
		s.log.Error("record channel attention", "account_id", acc.ID, "error", err)
		return
	}
	if s.notify != nil {
		s.notify(ctx, Attention{AccountName: acc.Name, WabaID: acc.WabaID, Reason: reason, API: api})
	}
}

// AccountRefused handles Meta refusing an account's credentials during a
// send: the account is flagged with a readable reason and the owners are
// told.
func (s *Service) AccountRefused(ctx context.Context, id uuid.UUID, e *whatsapp.APIError) {
	reason := whatsapp.AccountProblemReason(e)
	s.flagCode(ctx, id, reason, &e.Code)
	if acc, err := s.q.GetWhatsAppAccount(ctx, id); err == nil {
		s.attention(ctx, acc, reason, e)
	}
}

// sampleLimits are Meta's limits for template example files.
var sampleLimits = map[string]int64{
	"image/jpeg": 5 << 20, "image/png": 5 << 20, "image/webp": 5 << 20,
	"video/mp4":       16 << 20,
	"application/pdf": 100 << 20,
}

// UploadTemplateSample sends the example file of a media-header template to
// Meta and returns its handle. An image WhatsApp would refuse as it is
// (over 5 MB or 4096 px, a WebP, CMYK, 16-bit, rotated by EXIF) is sent
// as the copy imageprep prepares, as for a library file; nothing is
// cropped.
func (s *Service) UploadTemplateSample(ctx context.Context, accountID uuid.UUID, filename, mimeType string, body io.Reader) (string, string, int64, error) {
	mimeType = strings.ToLower(strings.TrimSpace(strings.SplitN(mimeType, ";", 2)[0]))
	limit, ok := sampleLimits[mimeType]
	if !ok {
		return "", "", 0, apperr.Validation("content_type", "Template examples are JPEG, PNG or WebP images, MP4 videos or PDF documents.")
	}
	isImage := strings.HasPrefix(mimeType, "image/")
	if isImage {
		limit = imageprep.MaxDirectInput
	}
	acc, token, err := s.accountToken(ctx, accountID)
	if err != nil {
		return "", "", 0, err
	}
	if acc.AppID == nil {
		return "", "", 0, apperr.Validation("account_id", "Add the App ID to this WhatsApp account (Channels → Edit) to create media templates.")
	}
	data, err := io.ReadAll(io.LimitReader(body, limit+1))
	if err != nil {
		return "", "", 0, err
	}
	if int64(len(data)) > limit {
		return "", "", 0, apperr.Validation("file", fmt.Sprintf("This file type is limited to %d MB.", limit>>20))
	}
	if len(data) == 0 {
		return "", "", 0, apperr.Validation("file", "The file is empty.")
	}
	name := strings.TrimSpace(filepath.Base(filename))
	if name == "" || name == "." {
		name = "example"
	}
	if isImage {
		img, prepared, err := imageprep.ForWhatsApp(ctx, data)
		if e := imageprep.Refusal(err); e != nil {
			return "", "", 0, apperr.Validation("file", e.Msg)
		}
		if err != nil {
			return "", "", 0, err
		}
		if img.MIME == "" { // unreadable: as it is, within WhatsApp's 5 MB
			if len(data) > imageprep.MaxBytes {
				return "", "", 0, apperr.Validation("file", fmt.Sprintf("This file type is limited to %d MB.", imageprep.MaxBytes>>20))
			}
			img.MIME = mimeType
		}
		data, mimeType = img.Data, img.MIME
		if prepared {
			name = strings.TrimSuffix(name, filepath.Ext(name)) + "." + img.Ext
		}
	}
	handle, err := s.wa.UploadTemplateSample(ctx, *acc.AppID, token, name, mimeType, data)
	if err != nil {
		s.flag(ctx, acc.ID, err)
		return "", "", 0, metaFailure(err)
	}
	return handle, mimeType, int64(len(data)), nil
}

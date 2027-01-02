// Package channels manages connected WhatsApp Business Accounts, their
// phone numbers and message templates. Access tokens and app secrets are
// sealed at rest and only decrypted for a Graph API call.
package channels

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Service is the channels API.
type Service struct {
	pool   *pgxpool.Pool
	q      *db.Queries
	sealer *crypto.Sealer
	wa     *whatsapp.Client
	log    *slog.Logger
	notify Notifier
	// plans caps the connected phone numbers.
	plans entitlements.Provider
	// onDisconnect follows an account that is disconnected or back.
	onDisconnect DisconnectHooks
	// onCategory: a template's category changed (SetCategoryHook).
	onCategory CategoryHook
	// onCap follows a number whose throughput got a limit of its own.
	onCap func(ctx context.Context, number uuid.UUID, mps int)
	// onboardingTimeout bounds one run of an onboarding's steps.
	onboardingTimeout time.Duration
	// samples reads the media examples of templates from Meta's CDN.
	samples *safehttp.Client
	// sampleFiles keeps members' template examples in the library.
	sampleFiles SampleFiles
}

// OnThroughputCap installs what follows a number that got a throughput
// limit, after it is stored.
func (s *Service) OnThroughputCap(fn func(ctx context.Context, number uuid.UUID, mps int)) {
	s.onCap = fn
}

// SetOnboardingTimeout changes how long one run of an onboarding's steps
// may take (tests).
func (s *Service) SetOnboardingTimeout(d time.Duration) { s.onboardingTimeout = d }

// SetPlans installs the plan provider.
func (s *Service) SetPlans(p entitlements.Provider) { s.plans = p }

// checkNumbers refuses the phone numbers with these Meta IDs past the
// plan's limit (numbers of disabled accounts do not count).
func (s *Service) checkNumbers(ctx context.Context, q *db.Queries, ids []string) error {
	// A number the workspace already counts (it moves from another of its
	// active accounts) adds nothing.
	counted, err := q.CountPlanPhoneNumbersAmong(ctx, ids)
	if err != nil {
		return err
	}
	n := int64(len(ids)) - counted
	if n <= 0 {
		return nil
	}
	return entitlements.CheckAdd(ctx, q, s.plans, entitlements.PhoneNumbers, n, func() (int64, error) { return q.CountPhoneNumbersForPlan(ctx) })
}

// metaIDs are the Graph API IDs of numbers.
func metaIDs(numbers []whatsapp.PhoneNumber) []string {
	out := make([]string, 0, len(numbers))
	for _, n := range numbers {
		out = append(out, n.ID)
	}
	return out
}

// New returns the service. Every Meta credential is the tenant's own and
// lives in the database: there is no platform-wide app, token or secret.
func New(pool *pgxpool.Pool, sealer *crypto.Sealer, wa *whatsapp.Client, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), sealer: sealer, wa: wa, log: log, onboardingTimeout: onboardingTimeout, samples: metaSamples()}
}

// Client returns the Graph API client.
func (s *Service) Client() *whatsapp.Client { return s.wa }

var digits = regexp.MustCompile(`^[0-9]{1,32}$`)

func tokenAD(id uuid.UUID) string  { return "whatsapp_account.token:" + id.String() }
func secretAD(id uuid.UUID) string { return "whatsapp_account.app_secret:" + id.String() }

// AccountInput connects or updates an account.
type AccountInput struct {
	Name        string
	WABAID      string
	AppID       string
	AccessToken string
	AppSecret   string
}

// metaFailure turns a Graph API error during an admin action into a
// client-facing error without leaking the token.
func metaFailure(err error) error { return metaFailureAt(err, "") }

// metaFailureAt is metaFailure for a step that has its own explanation.
func metaFailureAt(err error, step string) error {
	if errors.Is(err, whatsapp.ErrDryRun) {
		return apperr.Unavailable("META_DRY_RUN", "Requests to Meta are disabled (META_DRY_RUN or APP_ENV=test).")
	}
	var api *whatsapp.APIError
	if errors.As(err, &api) {
		msg := api.Data.Details
		if msg == "" {
			msg = api.UserMsg
		}
		if msg == "" {
			msg = api.Message
		}
		return &apperr.Error{Status: http.StatusBadGateway, Code: "META_API_ERROR", Message: fmt.Sprintf("Meta rejected the request (%d): %s", api.Code, msg),
			Explanation: func(lang string) any { return explanationAPI(whatsapp.Explain(api, step), lang) }}
	}
	return apperr.Unavailable("META_UNREACHABLE", "Meta's API could not be reached; try again.")
}

// Connect validates the credentials against Meta, then stores the account
// and its phone numbers.
func (s *Service) Connect(ctx context.Context, in AccountInput, actor *uuid.UUID) (db.WhatsappAccount, error) {
	if err := s.requireOwnApp(ctx); err != nil {
		return db.WhatsappAccount{}, err
	}
	in.Name, in.WABAID, in.AppID = strings.TrimSpace(in.Name), strings.TrimSpace(in.WABAID), strings.TrimSpace(in.AppID)
	in.AppSecret, in.AccessToken = strings.TrimSpace(in.AppSecret), strings.TrimSpace(in.AccessToken)
	switch {
	case in.Name == "":
		return db.WhatsappAccount{}, apperr.Validation("name", "Name is required.")
	case !digits.MatchString(in.WABAID):
		return db.WhatsappAccount{}, apperr.Validation("waba_id", "WhatsApp Business Account ID must be numeric.")
	case !digits.MatchString(in.AppID):
		return db.WhatsappAccount{}, apperr.Validation("app_id", "App ID must be numeric.")
	case len(strings.TrimSpace(in.AppSecret)) < 8:
		// The app secret signs the webhooks of this account; without it
		// nothing Meta sends could be accepted.
		return db.WhatsappAccount{}, apperr.Validation("app_secret", "The App secret is required (Meta app → App settings → Basic).")
	case len(in.AccessToken) < 20:
		return db.WhatsappAccount{}, apperr.Validation("access_token", "Access token looks too short.")
	}
	// A WABA has one account and one connection method. A Tech Provider
	// account that was disconnected from Messora's app switches back to
	// the company's own app here, with its history.
	var convert *db.WhatsappAccount
	if existing, err := s.q.GetWhatsAppAccountByWABA(ctx, in.WABAID); err == nil {
		if existing.ConnectionMethod != MethodTechProvider {
			return db.WhatsappAccount{}, apperr.Conflict("ACCOUNT_EXISTS", "This WhatsApp Business Account is already connected.")
		}
		routed, err := s.routed(ctx, in.WABAID)
		if err != nil {
			return db.WhatsappAccount{}, err
		}
		if routed || existing.Status != "disabled" {
			return db.WhatsappAccount{}, apperr.Conflict("WABA_CONNECTED_TECH_PROVIDER",
				"This WhatsApp Business Account is connected through Messora's Meta app. Disconnect it there first.")
		}
		convert = &existing
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return db.WhatsappAccount{}, err
	}
	rep, err := s.inspectToken(ctx, in.WABAID, in.AppID, in.AppSecret, in.AccessToken)
	if err != nil {
		return db.WhatsappAccount{}, asValidation(err)
	}
	in.AccessToken = rep.token
	numbers, err := s.wa.ListPhoneNumbers(ctx, in.WABAID, in.AccessToken)
	if err != nil {
		return db.WhatsappAccount{}, metaFailure(err)
	}
	id := uuid.Must(uuid.NewV7())
	if convert != nil {
		id = convert.ID
	}
	tok, err := s.sealer.Seal([]byte(in.AccessToken), tokenAD(id))
	if err != nil {
		return db.WhatsappAccount{}, err
	}
	sec, err := s.sealer.Seal([]byte(in.AppSecret), secretAD(id))
	if err != nil {
		return db.WhatsappAccount{}, err
	}
	var acc db.WhatsappAccount
	err = s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := s.checkNumbers(ctx, q, metaIDs(numbers)); err != nil {
			return err
		}
		if convert != nil {
			acc, err = q.ConvertAccountToOwnApp(ctx, db.ConvertAccountToOwnAppParams{ID: id, Name: in.Name, AppID: nonEmpty(in.AppID),
				AccessTokenEnc: tok, AppSecretEnc: sec})
		} else {
			acc, err = q.InsertWhatsAppAccount(ctx, db.InsertWhatsAppAccountParams{ID: id, Name: in.Name, WabaID: in.WABAID,
				AppID: nonEmpty(in.AppID), AccessTokenEnc: tok, AppSecretEnc: sec, CreatedBy: actor})
		}
		if err != nil {
			return err
		}
		if err := s.afterTechProviderRemoved(ctx, q); err != nil {
			return err
		}
		if err := s.upsertNumbers(ctx, tx, q, id, numbers); err != nil {
			return err
		}
		if acc, err = s.saveTokenInfo(ctx, q, id, rep); err != nil {
			return err
		}
		if convert != nil {
			// It may have been disconnected: what waited goes out.
			if err := s.released(ctx, tx, q, acc); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "channel.connect", EntityType: "whatsapp_account", EntityID: &id,
			Changes: map[string]any{"name": in.Name, "waba_id": in.WABAID, "phone_numbers": len(numbers), "method": MethodOwnApp,
				"switched_from_tech_provider": convert != nil}})
	})
	if isUnique(err) {
		return db.WhatsappAccount{}, apperr.Conflict("ACCOUNT_EXISTS", "This WhatsApp Business Account or one of its numbers is already connected.")
	}
	if err == nil {
		// The workspace's webhook address and health exist from the first
		// account on, so the webhooks it is about to receive are recorded.
		if _, cerr := s.Connection(ctx); cerr != nil {
			s.log.WarnContext(ctx, "create the Meta connection", "error", cerr)
		}
		// Import templates in the background; the request does not wait
		// for (or cancel) it.
		go s.syncTemplatesDetached(context.WithoutCancel(ctx), acc.ID)
	}
	return acc, err
}

func (s *Service) syncTemplatesDetached(parent context.Context, id uuid.UUID) {
	ctx, cancel := context.WithTimeout(parent, time.Minute)
	defer cancel()
	if _, err := s.SyncTemplates(ctx, id); err != nil {
		s.log.Warn("initial template sync failed", "account_id", id, "error", err)
	}
	if err := s.SyncSignals(ctx, &id); err != nil {
		s.log.Warn("initial signal sync failed", "account_id", id, "error", err)
	}
}

// throughputMPS is the number's throughput in messages per second, nil
// when Meta did not report a known level.
func throughputMPS(n whatsapp.PhoneNumber) *int32 {
	if mps := n.ThroughputMPS(); mps > 0 {
		v := int32(mps) //nolint:gosec // 80 or 1000
		return &v
	}
	return nil
}

// upsertNumbers stores the account's numbers as Meta lists them. One the
// workspace had under another account moves here (takeOverNumber), and the
// messages that waited for that account to be connected again go on.
func (s *Service) upsertNumbers(ctx context.Context, tx pgx.Tx, q *db.Queries, account uuid.UUID, numbers []whatsapp.PhoneNumber) error {
	var former []uuid.UUID // the accounts the moved numbers had
	for _, n := range numbers {
		if !digits.MatchString(n.ID) {
			continue
		}
		quality := n.QualityRating
		if quality == "" {
			quality = "UNKNOWN"
		}
		from, err := takeOverNumber(ctx, q, account, n)
		if err != nil {
			return err
		}
		if from != nil && !slices.Contains(former, *from) {
			former = append(former, *from)
		}
		_, err = q.UpsertPhoneNumber(ctx, db.UpsertPhoneNumberParams{AccountID: account, PhoneNumberID: n.ID,
			DisplayPhoneNumber: n.DisplayPhoneNumber, VerifiedName: n.VerifiedName, QualityRating: quality,
			MessagingLimit: n.MessagingLimit, ThroughputLevel: n.Throughput.Level, ThroughputMps: throughputMPS(n),
			CodeVerificationStatus: n.CodeVerificationStatus, MetaStatus: n.Status,
			IsOnBizApp: n.OnBizApp(), NameStatus: n.NameStatus, NewNameStatus: n.NewNameStatus})
		// The number's row belongs to another workspace: row-level security
		// refuses the update (42501). No row: another account kept it.
		if errors.Is(err, pgx.ErrNoRows) || isRLSRefusal(err) {
			return apperr.Conflict("NUMBER_OWNED_ELSEWHERE", fmt.Sprintf("Phone number %s belongs to another connected account.", n.DisplayPhoneNumber))
		}
		if err != nil {
			return err
		}
	}
	for _, id := range former {
		if err := retireAccount(ctx, tx, q, id); err != nil {
			return err
		}
	}
	if len(former) > 0 {
		acc, err := q.GetWhatsAppAccount(ctx, account)
		if err != nil {
			return err
		}
		if acc.Status != StatusDisconnected {
			if err := s.released(ctx, tx, q, acc); err != nil {
				return err
			}
		}
	}
	// Make sure there is a default sender.
	if _, err := q.GetDefaultPhoneNumber(ctx); err == nil {
		var any bool
		nums, err := q.ListPhoneNumbers(ctx)
		if err != nil {
			return err
		}
		for _, n := range nums {
			any = any || n.IsDefault
		}
		if !any && len(nums) > 0 {
			_, err = q.SetDefaultPhoneNumber(ctx, nums[0].ID)
			return err
		}
	}
	return nil
}

// takeOverNumber moves number n to account when the workspace stores it
// under another of its accounts: Meta lists a number under one WABA only,
// so the owner reconnected it (a new WABA, app or connection method) and
// the old account is disabled or stale. The row keeps its id, so the
// number's conversations, messages and campaigns stay with it, and so does
// its default flag (one default sender per workspace). The old account is
// kept, even with no number left. Row-level security hides other
// workspaces' numbers here; MovePhoneNumber checks the workspace again, so
// a number of another workspace is never moved and the upsert refuses it
// (NUMBER_OWNED_ELSEWHERE). It returns the account the number moved from,
// nil when it did not move.
func takeOverNumber(ctx context.Context, q *db.Queries, account uuid.UUID, n whatsapp.PhoneNumber) (from *uuid.UUID, err error) {
	cur, err := q.GetPhoneNumberByMetaID(ctx, n.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if cur.AccountID == account {
		return nil, nil
	}
	rows, err := q.MovePhoneNumber(ctx, db.MovePhoneNumberParams{ID: cur.ID, AccountID: account})
	if err != nil {
		return nil, err
	}
	if rows == 0 {
		return nil, apperr.Conflict("NUMBER_OWNED_ELSEWHERE", fmt.Sprintf("Phone number %s belongs to another connected account.", n.DisplayPhoneNumber))
	}
	return &cur.AccountID, audit.Record(ctx, q, audit.Entry{Action: "channel.number_move", EntityType: "phone_number", EntityID: &cur.ID,
		Changes: map[string]any{"phone_number": n.DisplayPhoneNumber, "phone_number_id": n.ID,
			"account_id": []string{cur.AccountID.String(), account.String()}}})
}

// UpdateInput is a partial change to an account; nil fields stay as they are.
type UpdateInput struct {
	Name, AccessToken, AppSecret, AppID, Status *string
}

// Update changes the name or rotates credentials. A new token is checked
// with Meta (validity, permissions, expiry) and, when it works, brings an
// account that Meta had refused back into service.
func (s *Service) Update(ctx context.Context, id uuid.UUID, in UpdateInput) (db.WhatsappAccount, error) {
	acc, err := s.q.GetWhatsAppAccount(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return acc, apperr.NotFound("WhatsApp account not found.")
	}
	if err != nil {
		return acc, err
	}
	if acc.ConnectionMethod != MethodTechProvider && (in.AccessToken != nil || in.AppSecret != nil || in.AppID != nil) {
		if err := s.requireOwnApp(ctx); err != nil {
			return acc, err
		}
	}
	if acc.ConnectionMethod == MethodTechProvider {
		if in.AccessToken != nil || in.AppSecret != nil || in.AppID != nil {
			return acc, apperr.Conflict("MANAGED_BY_MESSORA", "This account is connected through Messora's Meta app; its credentials are managed by Messora.")
		}
		if in.Status != nil && *in.Status == "active" {
			routed, err := s.routed(ctx, acc.WabaID)
			if err != nil {
				return acc, err
			}
			if !routed {
				return acc, apperr.Conflict("TECH_PROVIDER_DISCONNECTED", "This account was disconnected from Messora's Meta app; connect it again with Meta.")
			}
		}
	}
	switchOn := in.Status != nil && *in.Status == "active" && in.AccessToken == nil
	if switchOn && acc.Status == StatusDisconnected {
		return acc, errNeedsReconnect()
	}
	if switchOn {
		if err := s.checkSwitchOn(ctx, acc); err != nil {
			return acc, err
		}
	}
	p := db.UpdateWhatsAppAccountParams{ID: id, Status: in.Status}
	changes := map[string]any{}
	if in.Name != nil {
		n := strings.TrimSpace(*in.Name)
		if n == "" {
			return acc, apperr.Validation("name", "Name is required.")
		}
		p.Name, changes["name"] = &n, n
	}
	appID, appSecret := s.appCredentials(ctx, acc)
	if in.AppID != nil {
		a := strings.TrimSpace(*in.AppID)
		if !digits.MatchString(a) {
			return acc, apperr.Validation("app_id", "App ID must be numeric.")
		}
		p.AppID, appID, changes["app_id"] = &a, a, a
	}
	if in.AppSecret != nil {
		if p.AppSecretEnc, err = s.sealer.Seal([]byte(*in.AppSecret), secretAD(id)); err != nil {
			return acc, err
		}
		appSecret, changes["app_secret"] = *in.AppSecret, "rotated"
	}
	var rep *tokenReport
	var numbers []whatsapp.PhoneNumber
	if in.AccessToken != nil {
		tok := strings.TrimSpace(*in.AccessToken)
		if len(tok) < 20 {
			return acc, apperr.Validation("access_token", "Access token looks too short.")
		}
		r, err := s.inspectToken(ctx, acc.WabaID, appID, appSecret, tok)
		if err != nil {
			return acc, asValidation(err)
		}
		if numbers, err = s.wa.ListPhoneNumbers(ctx, acc.WabaID, r.token); err != nil {
			return acc, metaFailure(err)
		}
		if p.AccessTokenEnc, err = s.sealer.Seal([]byte(r.token), tokenAD(id)); err != nil {
			return acc, err
		}
		rep, changes["access_token"] = &r, "rotated"
	}
	if in.Status != nil {
		if *in.Status != "active" && *in.Status != "disabled" {
			return acc, apperr.Validation("status", "Status must be active or disabled.")
		}
		changes["status"] = *in.Status
	}
	err = s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		before, err := q.LockWhatsAppAccount(ctx, id)
		if err != nil {
			return err
		}
		if switchOn && (before.Status == StatusDisconnected || len(before.AccessTokenEnc) == 0) {
			return errNeedsReconnect() // disconnected meanwhile
		}
		if before.Status == StatusDisconnected && rep != nil && (in.Status == nil || *in.Status == "active") {
			// The new token works: connected again, with it.
			if _, err := q.UpdateWhatsAppAccount(ctx, db.UpdateWhatsAppAccountParams{ID: id, AccessTokenEnc: p.AccessTokenEnc}); err != nil {
				return err
			}
			if err := s.MarkReconnected(ctx, tx, id); err != nil {
				return err
			}
		}
		if acc, err = q.UpdateWhatsAppAccount(ctx, p); err != nil {
			return err
		}
		if before.Status == StatusDisconnected && acc.Status == "disabled" {
			if err := s.released(ctx, tx, q, acc); err != nil {
				return err
			}
		}
		if rep != nil {
			if err := s.upsertNumbers(ctx, tx, q, id, numbers); err != nil {
				return err
			}
			if acc, err = s.saveTokenInfo(ctx, q, id, *rep); err != nil {
				return err
			}
			// The new token works: lift the "Meta refused" flag at once
			// instead of failing every send until the next sync.
			if err := q.ReactivateWhatsAppAccount(ctx, id); err != nil {
				return err
			}
			if acc, err = q.GetWhatsAppAccount(ctx, id); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "channel.update", EntityType: "whatsapp_account", EntityID: &id, Changes: changes})
	})
	return acc, err
}

// Disconnect removes an account. Accounts with message history cannot be
// removed (disable them instead) so conversations stay intact.
func (s *Service) Disconnect(ctx context.Context, id uuid.UUID) error {
	var tp *db.WhatsappAccount
	err := s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		n, err := q.CountMessagesForAccount(ctx, id)
		if err != nil {
			return err
		}
		if n > 0 {
			return apperr.Conflict("ACCOUNT_HAS_MESSAGES", "This account has message history; disable it instead.")
		}
		if c, err := q.CountCampaignsForAccount(ctx, id); err != nil {
			return err
		} else if c > 0 {
			return apperr.Conflict("ACCOUNT_HAS_CAMPAIGNS", "Campaigns use this account's numbers; delete them or disable the account instead.")
		}
		acc, err := q.GetWhatsAppAccount(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("WhatsApp account not found.")
		}
		if err != nil {
			return err
		}
		if acc.ConnectionMethod == MethodTechProvider {
			// Its events stop being accepted with the account.
			if _, err := tx.Exec(ctx, `SELECT meta_route_release($1)`, acc.WabaID); err != nil {
				return err
			}
			tp = &acc
		}
		rows, err := q.DeleteWhatsAppAccount(ctx, id)
		if err != nil {
			return err
		}
		if rows == 0 {
			return apperr.NotFound("WhatsApp account not found.")
		}
		if tp != nil {
			if err := s.afterTechProviderRemoved(ctx, q); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "channel.disconnect", EntityType: "whatsapp_account", EntityID: &id,
			Changes: map[string]any{"method": acc.ConnectionMethod}})
	})
	if err == nil && tp != nil {
		if cfg, cerr := s.TechProvider(ctx); cerr == nil && cfg.AppID != "" {
			_ = s.unsubscribeTP(ctx, cfg, *tp)
		}
	}
	return err
}

// routed reports whether waba has a Tech Provider route (any tenant).
func (s *Service) routed(ctx context.Context, waba string) (bool, error) {
	var ok bool
	err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM meta_routes WHERE waba_id = $1)`, waba).Scan(&ok)
	return ok, err
}

// Sync refreshes phone numbers and templates from Meta.
func (s *Service) Sync(ctx context.Context, id uuid.UUID) (numbers, templates int, err error) {
	acc, token, err := s.accountToken(ctx, id)
	if err != nil {
		return 0, 0, err
	}
	list, err := s.wa.ListPhoneNumbers(ctx, acc.WabaID, token)
	if err != nil {
		s.flag(ctx, acc.ID, err)
		return 0, 0, metaFailure(err)
	}
	if err := s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error { return s.upsertNumbers(ctx, tx, q, acc.ID, list) }); err != nil {
		return 0, 0, err
	}
	if err := s.syncCurrency(ctx, acc, token); err != nil {
		s.log.WarnContext(ctx, "account currency not read", "account_id", acc.ID, "error", err)
	}
	s.syncPortfolio(ctx, acc, token)
	templates, err = s.SyncTemplates(ctx, id)
	return len(list), templates, err
}

// SyncTemplates mirrors the account's templates; ones deleted on Meta's side
// are removed locally.
func (s *Service) SyncTemplates(ctx context.Context, id uuid.UUID) (int, error) {
	acc, token, err := s.accountToken(ctx, id)
	if err != nil {
		return 0, err
	}
	// Rows not touched by this sync (synced_at older than its start) were
	// deleted on Meta's side. Rows a webhook or a member changed since are
	// newer than what Meta answers here and stay as they are.
	var since time.Time
	if err := s.pool.QueryRow(ctx, "SELECT now()").Scan(&since); err != nil {
		return 0, err
	}
	list, err := s.wa.ListTemplates(ctx, acc.WabaID, token)
	if err != nil {
		s.flag(ctx, acc.ID, err)
		return 0, metaFailure(err)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	// One sync of an account at a time: the import that follows connecting
	// an account runs in the background while the person may press Sync.
	// Two first syncs inserting the same new templates would otherwise
	// collide on (account_id, meta_template_id), which the upsert's
	// ON CONFLICT (account_id, name, language) does not cover; the second
	// now waits and updates what the first stored.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('template-sync:' || $1::text, 0))`, acc.ID); err != nil {
		return 0, err
	}
	q := db.New(tx)
	// A change the sync finds (a missed Meta webhook) is reported like
	// Meta's own; templates seen for the first time are not news.
	known, err := q.LockAccountTemplates(ctx, acc.ID)
	if err != nil {
		return 0, err
	}
	before := make(map[[2]string]db.MessageTemplate, len(known))
	for _, t := range known {
		before[[2]string{t.Name, t.Language}] = t
	}
	var news []templateNews
	for _, t := range list {
		prev, ok := before[[2]string{t.Name, t.Language}]
		if ok && prev.ChangeSeenAt != nil && prev.ChangeSeenAt.After(since) {
			if err := q.TouchTemplateSynced(ctx, prev.ID); err != nil {
				return 0, err
			}
			continue
		}
		row, err := syncTemplate(ctx, q, acc.ID, t, since)
		if err != nil {
			return 0, err
		}
		// Another template of the same name (deleted and created again) is
		// not a change of the old one.
		if !ok || prev.MetaTemplateID != row.MetaTemplateID {
			continue
		}
		if err := templateChanged(ctx, tx, prev, row, "sync", &news); err != nil {
			return 0, err
		}
		if err := s.categoryMoved(ctx, tx, q, prev, row); err != nil {
			return 0, err
		}
	}
	if err := tellTemplateNews(ctx, tx, news); err != nil {
		return 0, err
	}
	if _, err := q.DeleteTemplatesNotSynced(ctx, db.DeleteTemplatesNotSyncedParams{AccountID: acc.ID, Since: since}); err != nil {
		return 0, err
	}
	if err := q.MarkWhatsAppAccountSynced(ctx, acc.ID); err != nil {
		return 0, err
	}
	if err := queueTemplateFiles(ctx, tx, acc.ID); err != nil {
		return 0, err
	}
	return len(list), tx.Commit(ctx)
}

func syncTemplate(ctx context.Context, q *db.Queries, account uuid.UUID, t whatsapp.TemplateInfo, readAt time.Time) (db.MessageTemplate, error) {
	comps := []byte(t.Components)
	if len(comps) == 0 || !json.Valid(comps) || string(comps) == "null" {
		comps = []byte("[]")
	}
	pf := t.ParameterFormat
	if pf == "" {
		pf = "POSITIONAL"
	}
	p := db.SyncTemplateParams{AccountID: account, MetaTemplateID: t.ID, Name: t.Name, Language: t.Language, Category: t.Category,
		Status: t.Status, ParameterFormat: pf, Components: comps, RejectedReason: t.RejectedReason, QualityReasons: []string{},
		SubCategory: t.SubCategory, PreviousCategory: t.PreviousCategory, MetaUpdatedAt: t.UpdatedAt(), ReadAt: readAt}
	if t.CorrectCategory != t.Category {
		p.CorrectCategory = t.CorrectCategory
	}
	quality := t.Quality()
	p.QualityScore = quality.Score
	if quality.Reasons != nil {
		p.QualityReasons = quality.Reasons
	}
	if quality.Date > 0 {
		at := time.Unix(quality.Date, 0).UTC()
		p.QualityAt = &at
	}
	return q.SyncTemplate(ctx, p)
}

// TemplateInput creates a template on Meta.
type TemplateInput struct {
	AccountID       uuid.UUID
	Name            string
	Language        string
	Category        string
	ParameterFormat string
	Components      json.RawMessage
}

var templateName = regexp.MustCompile(`^[a-z0-9_]{1,512}$`)

// templateAccount is the account a template is created on: the given one,
// or the workspace's only connected account.
func (s *Service) templateAccount(ctx context.Context, id *uuid.UUID) (uuid.UUID, error) {
	if id != nil {
		return *id, nil
	}
	accs, err := s.q.ListWhatsAppAccountsToCheck(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	switch len(accs) {
	case 0:
		return uuid.Nil, apperr.Validation("account_id", "Connect a WhatsApp account first.")
	case 1:
		return accs[0].ID, nil
	}
	return uuid.Nil, apperr.Validation("account_id", "This workspace has several WhatsApp accounts: choose one.")
}

// TemplateAccount is the account a template is created on: id, or the
// workspace's only connected account when id is nil.
func (s *Service) TemplateAccount(ctx context.Context, id *uuid.UUID) (uuid.UUID, error) {
	return s.templateAccount(ctx, id)
}

// CreateTemplate submits a template for Meta review and stores it as PENDING.
func (s *Service) CreateTemplate(ctx context.Context, in TemplateInput) (db.MessageTemplate, error) {
	switch {
	case !templateName.MatchString(in.Name):
		return db.MessageTemplate{}, apperr.Validation("name", "Use lowercase letters, digits and underscores.")
	case in.Category != "MARKETING" && in.Category != "UTILITY" && in.Category != "AUTHENTICATION":
		return db.MessageTemplate{}, apperr.Validation("category", "Category must be MARKETING, UTILITY or AUTHENTICATION.")
	case len(in.Language) < 2 || len(in.Language) > 15:
		return db.MessageTemplate{}, apperr.Validation("language", "Language code is required, e.g. en_US.")
	}
	if in.ParameterFormat == "" {
		in.ParameterFormat = "POSITIONAL"
	}
	if err := ValidateComponents(in.Category, in.ParameterFormat, in.Components); err != nil {
		return db.MessageTemplate{}, err
	}
	acc, token, err := s.accountToken(ctx, in.AccountID)
	if err != nil {
		return db.MessageTemplate{}, err
	}
	// Storing it below would replace the template that has this name now.
	switch _, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: acc.ID, Name: in.Name, Language: in.Language}); {
	case err == nil:
		return db.MessageTemplate{}, apperr.Validation("name", "A template with this name and language exists already. Choose another name.")
	case !errors.Is(err, pgx.ErrNoRows):
		return db.MessageTemplate{}, err
	}
	body, _ := json.Marshal(map[string]any{"name": in.Name, "language": in.Language, "category": in.Category,
		"parameter_format": in.ParameterFormat, "components": in.Components})
	metaID, status, err := s.wa.CreateTemplate(ctx, acc.WabaID, token, body)
	if err != nil {
		s.logTemplateRefusal(ctx, "create", acc.ID, uuid.Nil, err)
		s.flag(ctx, acc.ID, err)
		return db.MessageTemplate{}, metaFailure(err)
	}
	if status == "" {
		status = "PENDING"
	}
	var out db.MessageTemplate
	err = s.tx(ctx, func(q *db.Queries) error {
		out, err = q.UpsertTemplate(ctx, db.UpsertTemplateParams{AccountID: acc.ID, MetaTemplateID: metaID, Name: in.Name,
			Language: in.Language, Category: in.Category, Status: status, ParameterFormat: in.ParameterFormat,
			Components: in.Components, SubmittedBy: memberID(ctx)})
		if err != nil {
			return err
		}
		if err := rememberFiles(ctx, q, out, in.Components, nil); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template.create", EntityType: "message_template", EntityID: &out.ID,
			Changes: map[string]any{"name": in.Name, "language": in.Language, "category": in.Category}})
	})
	return out, err
}

// DeleteTemplate deletes one language version on Meta and locally.
func (s *Service) DeleteTemplate(ctx context.Context, id uuid.UUID) error {
	t, err := s.q.GetTemplate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Template not found.")
	}
	if err != nil {
		return err
	}
	acc, token, err := s.accountToken(ctx, t.AccountID)
	if err != nil {
		return err
	}
	if err := s.wa.DeleteTemplate(ctx, acc.WabaID, token, t.Name, t.MetaTemplateID); err != nil {
		s.logTemplateRefusal(ctx, "delete", acc.ID, id, err)
		var api *whatsapp.APIError
		// Already gone on Meta's side: just drop the local copy.
		if !errors.As(err, &api) || api.Code != 100 {
			s.flag(ctx, acc.ID, err)
			return metaFailure(err)
		}
	}
	return s.tx(ctx, func(q *db.Queries) error {
		if _, err := q.DeleteTemplate(ctx, id); err != nil {
			return err
		}
		if err := q.DeleteTemplateFiles(ctx, db.DeleteTemplateFilesParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language}); err != nil {
			return err
		}
		if err := q.DeleteTemplateButtonAutomations(ctx, db.DeleteTemplateButtonAutomationsParams{AccountID: t.AccountID, TemplateName: t.Name,
			TemplateLanguage: t.Language}); err != nil {
			return err
		}
		// The tags belong to the name: they go with its last language.
		left, err := q.CountTemplateLanguages(ctx, db.CountTemplateLanguagesParams{AccountID: t.AccountID, Name: t.Name})
		if err != nil {
			return err
		}
		if left == 0 {
			if err := q.RemoveTemplateTagLinks(ctx, db.RemoveTemplateTagLinksParams{AccountID: t.AccountID, TemplateName: t.Name, Keep: []uuid.UUID{}}); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template.delete", EntityType: "message_template", EntityID: &id,
			Changes: map[string]any{"name": t.Name, "language": t.Language}})
	})
}

// SetDefaultNumber picks the sender used when a request names none.
func (s *Service) SetDefaultNumber(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		if err := q.ClearDefaultPhoneNumber(ctx); err != nil {
			return err
		}
		n, err := q.SetDefaultPhoneNumber(ctx, id)
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Phone number not found.")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "channel.default_number", EntityType: "phone_number", EntityID: &id})
	})
}

// Sender resolves what is needed to send from a phone number.
type Sender struct {
	PhoneNumber db.PhoneNumber
	Account     db.WhatsappAccount
	Token       string
}

// SenderFor returns the credentials to send from phone number id.
func (s *Service) SenderFor(ctx context.Context, id uuid.UUID) (Sender, error) {
	pn, err := s.q.GetPhoneNumber(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Sender{}, apperr.NotFound("Phone number not found.")
	}
	if err != nil {
		return Sender{}, err
	}
	acc, token, err := s.accountToken(ctx, pn.AccountID)
	return Sender{PhoneNumber: pn, Account: acc, Token: token}, err
}

// AppSecrets returns the app secrets the context's tenant's webhooks may be
// signed with: those of its active accounts (row-level security keeps
// every other tenant's out).
func (s *Service) AppSecrets(ctx context.Context) ([]string, error) {
	rows, err := s.q.ListAppSecrets(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, r := range rows {
		b, err := s.sealer.Open(r.AppSecretEnc, secretAD(r.ID))
		if err != nil {
			s.log.Error("cannot decrypt app secret", "account_id", r.ID, "error", err)
			continue
		}
		out = append(out, string(b))
	}
	return out, nil
}

// usesTechProvider reports whether an account is connected with the
// platform's Meta app.
func (s *Service) usesTechProvider(ctx context.Context) (bool, error) {
	return s.q.UsesTechProvider(ctx)
}

// FlagAccountProblem marks an account unusable after Meta refused its
// credentials, so operators see it in the panel.
func (s *Service) FlagAccountProblem(ctx context.Context, id uuid.UUID, reason string) {
	s.flagCode(ctx, id, reason, nil)
}

// flagCode is FlagAccountProblem with Meta's error code of the problem.
func (s *Service) flagCode(ctx context.Context, id uuid.UUID, reason string, code *int) {
	p := db.MarkWhatsAppAccountErrorParams{ID: id, LastError: &reason, GraceSeconds: ReconnectGrace.Seconds()}
	if code != nil {
		v := int64(*code)
		p.LastErrorCode, p.AboutToken = &v, whatsapp.TokenGone(*code)
	}
	if err := s.q.MarkWhatsAppAccountError(ctx, p); err != nil {
		s.log.Error("flag account", "account_id", id, "error", err)
	}
}

func (s *Service) flag(ctx context.Context, id uuid.UUID, err error) {
	var api *whatsapp.APIError
	if errors.As(err, &api) {
		if se := whatsapp.Classify(api, 0); se.AccountProblem {
			s.flagCode(ctx, id, whatsapp.AccountProblemReason(api), &api.Code)
		}
	}
}

func (s *Service) accountToken(ctx context.Context, id uuid.UUID) (db.WhatsappAccount, string, error) {
	acc, err := s.q.GetWhatsAppAccount(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return acc, "", apperr.NotFound("WhatsApp account not found.")
	}
	if err != nil {
		return acc, "", err
	}
	if acc.Status == "disabled" {
		return acc, "", apperr.Conflict("ACCOUNT_DISABLED", "This WhatsApp account is disabled.")
	}
	tok, err := s.openToken(ctx, acc)
	return acc, tok, err
}

// openToken is the access token acc works with: its own, or the system user
// token of the platform settings for one Messora manages (own_number.go).
func (s *Service) openToken(ctx context.Context, acc db.WhatsappAccount) (string, error) {
	if len(acc.AccessTokenEnc) == 0 {
		return "", ErrDisconnected() // RetireWhatsAppAccount
	}
	if acc.PlatformManaged {
		cfg, err := s.TechProvider(ctx)
		if err == nil && cfg.SystemUserToken == "" {
			err = ErrDisconnected()
		}
		return cfg.SystemUserToken, err
	}
	tok, err := s.sealer.Open(acc.AccessTokenEnc, tokenAD(acc.ID))
	if err != nil {
		return "", s.tokenUnreadable(ctx, acc, err)
	}
	return string(tok), nil
}

func (s *Service) tx(ctx context.Context, fn func(*db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func isUnique(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23505"
}

// isRLSRefusal is PostgreSQL refusing a row of another workspace.
func isRLSRefusal(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "42501"
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

package messaging

import (
	"bytes"
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/metacost"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// maxWebhookBody is above Meta's documented 3 MB payload limit.
const maxWebhookBody = 4 << 20

// statusGrace is how long a status for a not-yet-known wamid is retried
// (the send response may still be in flight when the webhook arrives).
const statusGrace = 15 * time.Minute

// WebhookHandler serves Meta's webhooks for a tenant already in the
// request context: GET (subscription handshake against the tenant's verify
// token) and POST (events signed with one of the tenant's app secrets).
// Events are stored before the 200 is sent and processed asynchronously.
// It serves the host-resolved paths (/webhooks/whatsapp, /webhooks/meta on
// a tenant's own address) and, through KeyedWebhookHandler, the keyed one.
func (s *Service) WebhookHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet:
			verifyToken, err := s.ch.VerifyToken(r.Context())
			if err != nil {
				s.log.ErrorContext(r.Context(), "webhook verification: read the verify token", "error", err)
				http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
				return
			}
			q := r.URL.Query()
			c, ok := whatsapp.VerifyChallenge(q.Get("hub.mode"), q.Get("hub.verify_token"), q.Get("hub.challenge"), verifyToken)
			if !ok {
				http.Error(w, "verification failed", http.StatusForbidden)
				return
			}
			// The challenge is echoed only after the verify token matched; as
			// plain text with nosniff it cannot be interpreted as markup.
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			_, _ = io.WriteString(w, c) //nolint:gosec // G705: see above
		case http.MethodPost:
			s.ingest(w, r)
		default:
			w.Header().Set("Allow", "GET, POST")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	})
}

// KeyedWebhookHandler serves https://hooks.<base domain>/meta/<key>: the
// webhook key (keyOf reads it from the path) names the tenant, which is
// resolved before anything is read under it. Unknown and expired keys get
// a plain 404, suspended tenants 403.
func (s *Service) KeyedWebhookHandler(keyOf func(*http.Request) string) http.Handler {
	inner := s.WebhookHandler()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		route, found, err := s.ch.WebhookKeyTenant(r.Context(), keyOf(r))
		switch {
		case err != nil:
			s.log.ErrorContext(r.Context(), "resolve webhook key", "error", err)
			http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
			return
		case !found || route.Status == tenant.StatusDeleted:
			http.NotFound(w, r)
			return
		case route.Status != tenant.StatusActive:
			http.Error(w, "workspace suspended", http.StatusForbidden)
			return
		}
		ctx := tenant.WithID(r.Context(), route.TenantID)
		ctx = logger.WithAttrs(ctx, slog.String("tenant_id", route.TenantID.String()))
		inner.ServeHTTP(w, r.WithContext(ctx))
	})
}

// envelope is a webhook body with its entries left raw, so the ones that
// are kept are stored exactly as Meta sent them.
type envelope struct {
	Object string            `json:"object"`
	Entry  []json.RawMessage `json:"entry"`
}

func (s *Service) ingest(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxWebhookBody))
	if err != nil {
		http.Error(w, "payload too large", http.StatusRequestEntityTooLarge)
		return
	}
	secrets, err := s.ch.AppSecrets(ctx)
	if err != nil {
		// Meta retries; better than dropping the event.
		http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
		return
	}
	if len(secrets) == 0 {
		s.log.WarnContext(ctx, "webhook rejected: no account of this tenant has an app secret")
		s.ch.RecordSignatureFailure(ctx)
		http.Error(w, "signature verification unavailable", http.StatusUnauthorized)
		return
	}
	if !whatsapp.VerifySignature(body, r.Header.Get("X-Hub-Signature-256"), secrets...) {
		s.log.WarnContext(ctx, "webhook rejected: invalid signature")
		s.ch.RecordSignatureFailure(ctx)
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}
	var env envelope
	if err := json.Unmarshal(body, &env); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if env.Object != "whatsapp_business_account" {
		w.WriteHeader(http.StatusOK) // not ours; acknowledge so Meta stops retrying
		return
	}
	body, err = s.ownEntries(ctx, body, env)
	if err != nil {
		s.log.ErrorContext(ctx, "webhook: read the tenant's accounts", "error", err)
		http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
		return
	}
	if err := s.store(ctx, body); err != nil {
		s.log.ErrorContext(ctx, "store webhook", "error", err)
		http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusOK)
}

// store records a verified webhook body of the context's tenant (nil: no
// entry was the tenant's) and queues its processing. A body Meta sends
// again is stored once (tenant, SHA-256).
func (s *Service) store(ctx context.Context, body []byte) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.TouchMetaWebhook(ctx); err != nil {
			return err
		}
		if body == nil {
			return nil // nothing for this tenant's accounts
		}
		sum := sha256.Sum256(body)
		id, err := q.InsertWebhookEvent(ctx, db.InsertWebhookEventParams{PayloadSha256: sum[:], Body: storableJSON(body)})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // Meta retried an event we already have
		}
		if err != nil {
			return err
		}
		task := map[string]string{"event_id": id.String()}
		if onlyStatuses(body) {
			task[queue.KindField] = queue.KindStatuses
		}
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeWebhook), task, 0)
		return err
	})
}

// onlyStatuses reports whether a webhook body holds delivery reports and
// nothing else. Those come by the thousands with a campaign and wait behind
// customers' messages (queue.RouteTask). Everything it does not recognise
// for certain, and a body with both, is not.
func onlyStatuses(body []byte) bool {
	var n struct {
		Entry []struct {
			Changes []struct {
				Field string                     `json:"field"`
				Value map[string]json.RawMessage `json:"value"`
			} `json:"changes"`
		} `json:"entry"`
	}
	if json.Unmarshal(body, &n) != nil {
		return false
	}
	found := false
	for _, e := range n.Entry {
		for _, c := range e.Changes {
			if c.Field != "messages" {
				return false
			}
			for key, raw := range c.Value {
				switch key {
				case "messaging_product", "metadata", "contacts":
				case "statuses":
					var list []json.RawMessage
					if json.Unmarshal(raw, &list) != nil {
						return false
					}
					found = found || len(list) > 0
				default:
					return false
				}
			}
		}
	}
	return found
}

// TechProviderWebhookHandler serves https://hooks.<base domain>/meta/tp,
// the one address of every company connected through Messora's Meta app
// (docs/SECURITY.md "Tech Provider webhook'u"). The GET handshake checks
// the platform verify token, every POST is signed with Messora's app
// secret. Each entry names its WhatsApp Business Account (entry[].id); the
// platform routing table (meta_routes) names its tenant. A batch is split
// per tenant and each part stored under its tenant; entries of unknown
// WABAs are dropped and counted. While the method is off the address does
// not exist (404).
func (s *Service) TechProviderWebhookHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := tenant.System(r.Context())
		cfg, err := s.ch.TechProvider(ctx)
		if err != nil {
			s.log.ErrorContext(ctx, "tech provider webhook: read the settings", "error", err)
			http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
			return
		}
		if !cfg.Enabled || !cfg.Ready() {
			http.NotFound(w, r)
			return
		}
		switch r.Method {
		case http.MethodGet:
			q := r.URL.Query()
			c, ok := whatsapp.VerifyChallenge(q.Get("hub.mode"), q.Get("hub.verify_token"), q.Get("hub.challenge"), cfg.VerifyToken)
			if !ok {
				http.Error(w, "verification failed", http.StatusForbidden)
				return
			}
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			_, _ = io.WriteString(w, c) //nolint:gosec // G705: echoed only after the verify token matched, as plain text
		case http.MethodPost:
			s.ingestTechProvider(w, r.WithContext(ctx), cfg.AppSecret)
		default:
			w.Header().Set("Allow", "GET, POST")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	})
}

func (s *Service) ingestTechProvider(w http.ResponseWriter, r *http.Request, appSecret string) {
	ctx := r.Context()
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxWebhookBody))
	if err != nil {
		http.Error(w, "payload too large", http.StatusRequestEntityTooLarge)
		return
	}
	if !whatsapp.VerifySignature(body, r.Header.Get("X-Hub-Signature-256"), appSecret) {
		s.log.WarnContext(ctx, "tech provider webhook rejected: invalid signature")
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}
	var env envelope
	if err := json.Unmarshal(body, &env); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if env.Object != "whatsapp_business_account" {
		w.WriteHeader(http.StatusOK)
		return
	}
	ids := make([]string, len(env.Entry))
	for i, raw := range env.Entry {
		ids[i] = entryWABA(raw)
	}
	routes, err := s.ch.TechProviderRoutes(ctx, ids)
	if err != nil {
		s.log.ErrorContext(ctx, "tech provider webhook: resolve the WABAs", "error", err)
		http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
		return
	}
	// Split per tenant, keeping Meta's order within each part.
	parts := map[uuid.UUID][]int{}
	var order []uuid.UUID
	for i, id := range ids {
		route, ok := routes[id]
		switch {
		case !ok:
			channels.RecordUnrouted(id)
			s.log.WarnContext(ctx, "tech provider webhook entry for an unknown WhatsApp Business Account dropped", "waba_id", logger.Safe(truncate(id, 64)))
			continue
		case route.Status != tenant.StatusActive:
			s.log.WarnContext(ctx, "tech provider webhook entry of a suspended workspace dropped", "waba_id", logger.Safe(id), "tenant_id", route.TenantID)
			continue
		}
		if _, seen := parts[route.TenantID]; !seen {
			order = append(order, route.TenantID)
		}
		parts[route.TenantID] = append(parts[route.TenantID], i)
	}
	for _, t := range order {
		tctx := logger.WithAttrs(tenant.WithID(r.Context(), t), slog.String("tenant_id", t.String()))
		part, err := s.techProviderPart(tctx, env, ids, parts[t], body)
		if err == nil {
			err = s.store(tctx, part)
		}
		if err != nil {
			// Meta retries the whole batch; the parts already stored are
			// recognised by their hash.
			s.log.ErrorContext(tctx, "store tech provider webhook", "error", err)
			http.Error(w, "temporarily unavailable", http.StatusServiceUnavailable)
			return
		}
	}
	w.WriteHeader(http.StatusOK)
}

// techProviderPart is the body to store for one tenant: the entries at idx
// whose WABA is a Tech Provider account of the tenant (the route says so;
// the account is checked as a second line), the original body when that is
// every entry, nil when none.
func (s *Service) techProviderPart(ctx context.Context, env envelope, ids []string, idx []int, body []byte) ([]byte, error) {
	own, err := s.ch.TechProviderWABAs(ctx)
	if err != nil {
		return nil, err
	}
	kept := make([]json.RawMessage, 0, len(idx))
	for _, i := range idx {
		if slices.Contains(own, ids[i]) {
			kept = append(kept, env.Entry[i])
			continue
		}
		s.log.WarnContext(ctx, "tech provider webhook entry for a WABA without a Tech Provider account dropped", "waba_id", logger.Safe(ids[i]))
	}
	switch {
	case len(kept) == 0:
		return nil, nil
	case len(kept) == len(env.Entry):
		return body, nil
	}
	return json.Marshal(envelope{Object: env.Object, Entry: kept})
}

// entryWABA is the WhatsApp Business Account a raw entry is about, empty
// when the entry cannot be read.
func entryWABA(raw json.RawMessage) string {
	var e whatsapp.Entry
	if json.Unmarshal(raw, &e) != nil {
		// Only the id: what is wrong with the rest is found when the event
		// is processed.
		var only struct {
			ID string `json:"id"`
		}
		_ = json.Unmarshal(raw, &only)
		return only.ID
	}
	return e.WABA()
}

// ownEntries keeps the entries of body whose WhatsApp Business Account
// (entry[].id, or the one an account_update names) is connected in the
// tenant; the others are dropped, logged and counted, so a tenant's app cannot inject events for an account it
// has not connected (or that belongs to another tenant). It returns body
// unchanged when every entry is the tenant's, nil when none is.
func (s *Service) ownEntries(ctx context.Context, body []byte, env envelope) ([]byte, error) {
	ids, err := s.q.ListWABAIDs(ctx)
	if err != nil {
		return nil, err
	}
	kept := make([]json.RawMessage, 0, len(env.Entry))
	var foreign []string
	for _, raw := range env.Entry {
		id := entryWABA(raw)
		if id != "" && slices.Contains(ids, id) {
			kept = append(kept, raw)
			continue
		}
		foreign = append(foreign, id)
	}
	if len(foreign) == 0 {
		return body, nil
	}
	s.log.WarnContext(ctx, "webhook entries for WhatsApp Business Accounts this tenant has not connected were dropped",
		"waba_ids", logger.SafeAll(foreign), "kept", len(kept))
	waba := truncate(foreign[0], 64)
	if err := s.q.RecordMetaWABAMismatch(ctx, &waba); err != nil {
		s.log.WarnContext(ctx, "record webhook WABA mismatch", "error", err)
	}
	if len(kept) == 0 {
		return nil, nil
	}
	return json.Marshal(envelope{Object: env.Object, Entry: kept})
}

var statusRank = map[string]int16{"sent": 3, "delivered": 4, "read": 5, "played": 5, "failed": 6}

// ProcessWebhook applies a stored event. It is idempotent: inbound messages
// are unique by wamid, status changes are monotonic.
func (s *Service) ProcessWebhook(ctx context.Context, id uuid.UUID, attempt, maxAttempts int) error {
	ev, err := s.q.GetWebhookEvent(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && ev.Status != "pending") {
		return nil
	}
	if err != nil {
		return err
	}
	var n whatsapp.Notification
	if err := json.Unmarshal(ev.Body, &n); err != nil {
		return s.q.MarkWebhookAttempt(ctx, db.MarkWebhookAttemptParams{ID: id, LastError: ptr("invalid json: " + err.Error()), Final: true})
	}
	var unmatched []lostStatus
	var unwanted int
	// What the phone app sent is kept for its import or was applied or
	// dropped: none of it stays here.
	body := []byte(nil)
	if slices.ContainsFunc(n.Entry, func(e whatsapp.Entry) bool {
		return slices.ContainsFunc(e.Changes, func(c whatsapp.Change) bool { return fromBusinessApp(c.Field) && len(c.Value) > 0 })
	}) {
		if body, err = contacts.WebhookBodyWithout(ev.Body, fromBusinessApp); err != nil {
			return err
		}
	}
	var media []uuid.UUID
	err = s.retryTx(ctx, "webhook", func(tx pgx.Tx, q *db.Queries) error {
		unmatched, unwanted, media = nil, 0, nil
		news := campaignNews{}
		ctx := context.WithValue(ctx, campaignNewsKey{}, news)
		if err := s.lockWebhookPeople(ctx, q, &n); err != nil {
			return err
		}
		for _, e := range n.Entry {
			for _, c := range e.Changes {
				if fromBusinessApp(c.Field) {
					if len(c.Value) == 0 {
						continue // done by an earlier try
					}
					wanted, err := s.applyBusinessApp(ctx, tx, q, e, c)
					if err != nil {
						return fmt.Errorf("%s: %w", c.Field, err)
					}
					if !wanted {
						unwanted++
					}
					continue
				}
				u, m, err := s.applyChange(ctx, tx, q, e, c, news)
				if err != nil {
					return fmt.Errorf("%s: %w", c.Field, err)
				}
				unmatched = append(unmatched, u...)
				media = append(media, m...)
			}
		}
		if err := s.tellCampaigns(ctx, tx, q, news); err != nil {
			return err
		}
		for _, m := range media {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMediaDownload), map[string]string{"media_id": m.String()}, 0); err != nil {
				return err
			}
		}
		if body != nil {
			if err := q.SetWebhookEventBody(ctx, db.SetWebhookEventBodyParams{ID: id, Body: body}); err != nil {
				return err
			}
		}
		if len(unmatched) > 0 && time.Since(ev.ReceivedAt) < statusGrace {
			return nil // committed what we could; the caller retries the rest
		}
		return q.MarkWebhookProcessed(ctx, id)
	})
	if err != nil {
		final := attempt+1 >= maxAttempts
		_ = s.q.MarkWebhookAttempt(context.WithoutCancel(ctx), db.MarkWebhookAttemptParams{ID: id, LastError: ptr(truncate(err.Error(), 500)), Final: final})
		return err
	}
	if unwanted > 0 {
		s.log.WarnContext(ctx, "dropped contacts, chats or echoes of numbers that are not connected with coexistence", "event_id", id, "count", unwanted)
	}
	if len(unmatched) > 0 && time.Since(ev.ReceivedAt) < statusGrace {
		return &ErrRetry{After: 30 * time.Second, Reason: fmt.Sprintf("%d status update(s) for unknown messages", len(unmatched))}
	}
	if len(unmatched) > 0 {
		s.log.WarnContext(ctx, "dropped status updates for messages Messora did not send",
			append([]any{"event_id", id, "count", len(unmatched)}, describeLost(unmatched, ev.ReceivedAt)...)...)
	}
	return nil
}

func (s *Service) applyChange(ctx context.Context, tx pgx.Tx, q *db.Queries, e whatsapp.Entry, c whatsapp.Change, news campaignNews) (unmatched []lostStatus, media []uuid.UUID, err error) {
	switch c.Field {
	case "messages":
		var v whatsapp.MessagesValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return nil, nil, err
		}
		pn, err := q.GetPhoneNumberByMetaID(ctx, v.Metadata.PhoneNumberID)
		if errors.Is(err, pgx.ErrNoRows) {
			s.log.WarnContext(ctx, "webhook for a phone number that is not connected", "phone_number_id", v.Metadata.PhoneNumberID)
			return nil, nil, nil
		}
		if err != nil {
			return nil, nil, err
		}
		portfolio, err := s.portfolioOf(ctx, q, pn)
		if err != nil {
			return nil, nil, err
		}
		for i := range v.Messages {
			mid, err := s.inbound(ctx, tx, q, pn, portfolio, &v.Messages[i], v.Contacts)
			if err != nil {
				return nil, nil, err
			}
			if mid != uuid.Nil {
				media = append(media, mid)
			}
		}
		// Every webhook takes the messages in the same order, so two of them
		// about the same messages do not wait for each other.
		slices.SortStableFunc(v.Statuses, func(a, b whatsapp.Status) int { return cmp.Compare(a.ID, b.ID) })
		for i := range v.Statuses {
			// Also of messages to somebody who is in the trash by now.
			var ok bool
			err := contacts.ShowTrash(ctx, q, func() (err error) {
				ok, err = s.status(ctx, tx, q, portfolio, &v.Statuses[i], news)
				return err
			})
			if err != nil {
				return nil, nil, err
			}
			if !ok {
				unmatched = append(unmatched, lostStatusOf(pn, &v.Statuses[i]))
			}
		}
	case "message_template_status_update":
		var v whatsapp.TemplateStatusValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			return nil, nil, err
		}
		if err := s.ch.TemplateStatusReported(ctx, tx, q, v, e.At()); err != nil {
			return nil, nil, err
		}
		if s.hooks.Account == nil {
			return nil, nil, nil
		}
		acc, err := q.GetWhatsAppAccountByWABA(ctx, e.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, nil
		}
		if err != nil {
			return nil, nil, err
		}
		return nil, nil, s.hooks.Account(ctx, tx, q, AccountSignal{AccountID: acc.ID, TemplateName: v.MessageTemplateName,
			TemplateLanguage: v.MessageTemplateLanguage, TemplateStatus: v.Event})
	case "phone_number_quality_update", "phone_number_name_update", "account_update", "message_template_quality_update",
		"template_category_update", "message_template_components_update", "business_capability_update", "user_preferences":
		return nil, nil, s.accountChange(ctx, tx, q, e, c)
	}
	return unmatched, media, nil
}

// portfolioOf is the business portfolio of the number's account, "" while
// it is unknown (BSUIDs cannot be stored then; said once per account).
func (s *Service) portfolioOf(ctx context.Context, q *db.Queries, pn db.PhoneNumber) (string, error) {
	acc, err := q.GetWhatsAppAccount(ctx, pn.AccountID)
	if err != nil {
		return "", err
	}
	if acc.BusinessPortfolioID != nil {
		return *acc.BusinessPortfolioID, nil
	}
	if _, logged := s.noPortfolio.LoadOrStore(acc.ID, true); !logged {
		s.log.WarnContext(ctx, "account business portfolio unknown: WhatsApp user ids (BSUID) are not stored, contacts are matched by phone and username",
			"account_id", acc.ID)
	}
	return "", nil
}

// inbound stores a customer message and announces it to the inbox; it
// returns the media row to download. The sender is matched by phone, BSUID
// or username (resolveContact); a customer without a phone gets a contact
// without one.
func (s *Service) inbound(ctx context.Context, tx pgx.Tx, q *db.Queries, pn db.PhoneNumber, portfolio string, m *whatsapp.InboundMessage, senders []whatsapp.Contact) (uuid.UUID, error) {
	if m.ID == "" {
		s.log.WarnContext(ctx, "inbound message without an id dropped")
		return uuid.Nil, nil
	}
	sender := senderOf(m, senders)
	phone := m.From
	if phone == "" {
		phone = sender.WaID
	}
	bsuid := m.FromUserID
	if bsuid == "" {
		bsuid = sender.UserID
	}
	var cid uuid.UUID
	gone := false // the notice is about somebody in the trash
	err := contacts.ShowTrash(ctx, q, func() error {
		moved, err := s.systemIdentityChange(ctx, tx, portfolio, m)
		if err != nil {
			return err
		}
		if moved != "" {
			phone = moved
		}
		cid, err = s.resolveContact(ctx, tx, portfolio, phone, bsuid, sender.ParentUserID, sender.Profile.Username, sender.Profile.Name)
		if err != nil || cid == uuid.Nil {
			return err
		}
		gone, err = s.wroteAgain(ctx, q, cid, m)
		return err
	})
	if err != nil || gone {
		return uuid.Nil, err
	}
	if cid == uuid.Nil {
		if portfolio == "" && (whatsapp.IsUserID(bsuid) || whatsapp.IsUserID(sender.ParentUserID)) {
			// Only a BSUID, and the account's business portfolio is not known
			// yet, so it cannot be stored: the message is lost. The hourly
			// account sync records the portfolio and closes this window.
			s.log.ErrorContext(ctx, "inbound message from a BSUID-only sender dropped: the account's business portfolio is unknown",
				"account_id", pn.AccountID, "wamid", m.ID)
			return uuid.Nil, nil
		}
		s.log.WarnContext(ctx, "inbound message without a usable sender", "wamid", m.ID)
		return uuid.Nil, nil
	}
	c, err := q.GetContact(ctx, cid)
	if err != nil {
		return uuid.Nil, err
	}
	raw, _ := json.Marshal(m)
	at := m.Time()
	if at.IsZero() {
		at = time.Now()
	}
	var reply *string
	if m.Context != nil && m.Context.ID != "" {
		reply = &m.Context.ID
	}
	known, err := q.ContactHasMessages(ctx, db.ContactHasMessagesParams{ContactID: c.ID, Wamid: m.ID})
	if err != nil {
		return uuid.Nil, err
	}
	row, err := q.InsertInboundMessage(ctx, db.InsertInboundMessageParams{PhoneNumberID: pn.ID, ContactID: c.ID, Wamid: &m.ID,
		Type: m.Type, Body: m.Body(), Payload: raw, ReplyToWamid: reply, OccurredAt: at})
	fromHistory := errors.Is(err, pgx.ErrNoRows)
	if fromHistory {
		// Known already. When only the chat history had it, it goes on as
		// the new message it is.
		row, err = q.TakeHistoryMessage(ctx, db.TakeHistoryMessageParams{Wamid: &m.ID, Direction: "inbound", Source: "webhook", ContactID: c.ID,
			OccurredAt: at, Type: m.Type, Body: m.Body(), Payload: raw, ReplyToWamid: reply})
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil // duplicate delivery
	}
	if err != nil {
		return uuid.Nil, err
	}
	if r := m.Referral; r != nil {
		// Click-to-WhatsApp ad data: kept for every ad message (a retry of
		// the same message adds nothing).
		if err := q.InsertContactReferral(ctx, db.InsertContactReferralParams{ContactID: c.ID, MessageID: &row.ID,
			SourceType: r.SourceType, SourceID: r.SourceID, SourceUrl: r.SourceURL, Headline: r.Headline, Body: r.Body,
			MediaType: r.MediaType, ImageUrl: r.ImageURL, VideoUrl: r.VideoURL, ThumbnailUrl: r.ThumbnailURL,
			CtwaClid: r.CtwaClid, WelcomeText: r.WelcomeMessage.Text}); err != nil {
			return uuid.Nil, fmt.Errorf("referral: %w", err)
		}
	}
	// A number in notification mode (docs/PARTNERS.md) stores the reply
	// but creates no inbox work: no inbox announcements, no automations,
	// no AI, no auto-replies.
	quiet := pn.NotificationOnly
	if m.IsNotice() {
		// The customer deleted, edited or pinned a message: nobody is asked
		// to answer that, no person and no automation.
		if quiet {
			return uuid.Nil, nil
		}
		return uuid.Nil, recordNotice(ctx, tx, q, row)
	}
	// An automatic greeting or away message may start less than a message
	// a person wrote (docs/AUTO_REPLIES.md).
	var check *db.AutoReplyCheck
	if !quiet && s.autoReplyHook != nil && row.Type == "text" {
		if check, err = s.autoReplyHook(ctx, tx, q, row, !known); err != nil {
			return uuid.Nil, fmt.Errorf("auto reply: %w", err)
		}
	}
	conv, thread, err := recordNew(ctx, tx, q, row, quiet, check)
	if err != nil {
		return uuid.Nil, err
	}
	// Routing (Departments mode) may hold the message's automations and AI
	// turn until the conversation has a department (ResumeInbound).
	if thread.Reopened && !quiet && s.reopenHook != nil {
		if err := s.reopenHook(ctx, tx, q, conv, thread.PrevClosedAt); err != nil {
			return uuid.Nil, fmt.Errorf("reopen hook: %w", err)
		}
	}
	deferred := false
	if !quiet && s.routingHook != nil {
		in := RoutingInput{Reopened: thread.Reopened, PrevClosedAt: thread.PrevClosedAt, NewContact: !known}
		if deferred, err = s.routingHook(ctx, tx, q, conv, row, in); err != nil {
			return uuid.Nil, fmt.Errorf("routing hook: %w", err)
		}
		if deferred {
			if err := q.DeferInboundMessage(ctx, db.DeferInboundMessageParams{MessageID: row.ID, ConversationID: conv.ID, NewContact: !known}); err != nil {
				return uuid.Nil, err
			}
		}
	}
	ctx, tap, err := s.tapped(ctx, tx, q, conv, row, !quiet && !deferred)
	if err != nil {
		return uuid.Nil, err
	}
	if !quiet && !deferred && !skipped(check, SkipAutomation) {
		if err := s.inboundTriggers(ctx, tx, q, pn, c, conv, row, m, !known); err != nil {
			return uuid.Nil, err
		}
	}
	if opensWindow(m.Type) {
		if err := q.TouchContactInbound(ctx, db.TouchContactInboundParams{ID: c.ID, At: &at}); err != nil {
			return uuid.Nil, err
		}
	}
	keyword, err := s.inboundConsent(ctx, tx, q, pn, c, conv, row, quiet)
	if err != nil {
		return uuid.Nil, fmt.Errorf("consent: %w", err)
	}
	if s.hooks.Inbound != nil && !skipped(check, SkipCampaign) {
		// After consent: an opt-out keyword is already attributed.
		if err := s.hooks.Inbound(ctx, tx, q, row); err != nil {
			return uuid.Nil, fmt.Errorf("campaign reply: %w", err)
		}
	}
	if !quiet && !deferred {
		parts := partsOf(check)
		parts.AI = parts.AI && !tap.Writes
		if err := s.callInboundHook(ctx, tx, q, conv, row, parts); err != nil {
			return uuid.Nil, err
		}
	}
	var media uuid.UUID
	md := m.Media()
	if md != nil && md.ID != "" {
		f, err := messageFile(ctx, q, row.ID, fromHistory, db.InsertMediaFileParams{MessageID: &row.ID, MetaMediaID: &md.ID,
			MimeType: md.MimeType, Filename: md.Filename, Sha256: md.SHA256})
		if err != nil {
			return uuid.Nil, err
		}
		media = f.ID
	}
	// Last, when the message's file and the campaign it answers are known.
	if err := webhooks.MessageReceived(ctx, tx, row, conv.ID, func(q *db.Queries) (webhooks.ReceivedExtras, error) {
		return s.receivedExtras(ctx, q, conv, row)
	}); err != nil {
		return uuid.Nil, err
	}
	if s.partner.Inbound != nil {
		in := PartnerInbound{Number: pn, Contact: c, Message: row, Keyword: keyword, Media: md}
		if media != uuid.Nil {
			in.MediaFileID = &media
		}
		if m.Type == "reaction" && m.Reaction != nil {
			in.ReactionTo = m.Reaction.MessageID
		}
		if err := s.partner.Inbound(ctx, tx, q, in); err != nil {
			return uuid.Nil, fmt.Errorf("partner reply: %w", err)
		}
	}
	return media, nil
}

// wroteAgain takes the sender of a message out of the trash, with their
// earlier conversations: a customer who writes is never left unseen, and
// nobody is refused for the plan. gone: they stay there, since the message is
// only a notice of WhatsApp's or was stored before they were deleted.
func (s *Service) wroteAgain(ctx context.Context, q *db.Queries, id uuid.UUID, m *whatsapp.InboundMessage) (gone bool, err error) {
	c, err := q.GetContact(ctx, id)
	if err != nil || !c.InTrash() {
		return false, err
	}
	if m.Type == "system" || m.IsNotice() {
		return true, nil
	}
	known, err := q.GetMessageByWAMID(ctx, &m.ID)
	if err == nil && known.Source != SourceHistory {
		return true, nil
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return false, err
	}
	return false, contacts.RestoreWriter(ctx, q, id)
}

// inboundTriggers emits the automation triggers of a customer message:
// message_received, new_contact for a first message, reactions.
func (s *Service) inboundTriggers(ctx context.Context, tx pgx.Tx, q *db.Queries, pn db.PhoneNumber, c db.Contact, conv db.Conversation,
	row db.Message, m *whatsapp.InboundMessage, newContact bool) error {
	ev := trigger.Event{Type: trigger.MessageReceived, Key: "msg:" + m.ID, ContactID: c.ID, ConversationID: &conv.ID,
		PhoneNumberID: &pn.ID, MessageID: &row.ID, MessageType: m.Type, Body: row.Body}
	if err := trigger.Emit(ctx, tx, q, ev); err != nil {
		return err
	}
	if newContact {
		ev.Type, ev.Key = trigger.NewContact, "contact:"+c.ID.String()
		if err := trigger.Emit(ctx, tx, q, ev); err != nil {
			return err
		}
	}
	return s.engagementTriggers(ctx, tx, q, pn, c, conv, row, m)
}

// ResumeInbound lets the conversation's messages held by the routing hook
// go on, oldest first: their automation triggers and the AI's inbound
// hook, as at their arrival. The held messages are taken once: a second
// call (the routing decision after the reply cap) resumes nothing. It
// returns how many messages went on.
func (s *Service) ResumeInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation) (int, error) {
	held, err := q.TakeDeferredInbound(ctx, conv.ID)
	if err != nil || len(held) == 0 {
		return 0, err
	}
	slices.SortFunc(held, func(a, b db.TakeDeferredInboundRow) int {
		return cmp.Compare(a.MessageID.String(), b.MessageID.String())
	})
	pn, err := q.GetPhoneNumber(ctx, conv.PhoneNumberID)
	if err != nil {
		return 0, err
	}
	c, err := q.GetContact(ctx, conv.ContactID)
	if err != nil {
		return 0, err
	}
	for _, h := range held {
		row, err := q.GetMessage(ctx, h.MessageID)
		if errors.Is(err, pgx.ErrNoRows) {
			continue // erased meanwhile
		}
		if err != nil {
			return 0, err
		}
		// What the autoreply module holds back or leaves out stays so.
		check, err := checkOf(ctx, q, row.ID)
		if err != nil {
			return 0, err
		}
		ctx, tap, err := s.tapped(ctx, tx, q, conv, row, true)
		if err != nil {
			return 0, err
		}
		if !skipped(check, SkipAutomation) {
			m := RawInbound(row)
			if err := s.inboundTriggers(ctx, tx, q, pn, c, conv, row, &m, h.NewContact); err != nil {
				return 0, err
			}
		}
		parts := partsOf(check)
		parts.AI = parts.AI && !tap.Writes
		if err := s.callInboundHook(ctx, tx, q, conv, row, parts); err != nil {
			return 0, err
		}
	}
	return len(held), nil
}

// messageFile records the file of a message; one that came with the chat
// history first may have it already.
func messageFile(ctx context.Context, q *db.Queries, message uuid.UUID, fromHistory bool, p db.InsertMediaFileParams) (db.MediaFile, error) {
	if fromHistory {
		files, err := q.ListMediaForMessage(ctx, &message)
		if err != nil || len(files) > 0 {
			return append(files, db.MediaFile{})[0], err
		}
	}
	return q.InsertMediaFile(ctx, p)
}

// campaignNews collects, per campaign, what a webhook's events have to tell
// it, for tellCampaigns.
type campaignNews map[uuid.UUID][]CampaignNews

// CampaignNews is told to a campaign inside a webhook's transaction.
type CampaignNews func(ctx context.Context, tx pgx.Tx, q *db.Queries) error

type campaignNewsKey struct{}

// TellCampaign runs tell, which may lock the campaign's row: inside a
// webhook's transaction (or InTxLikeWebhook) at its end, otherwise at once.
func TellCampaign(ctx context.Context, tx pgx.Tx, q *db.Queries, campaign uuid.UUID, tell CampaignNews) error {
	if news, ok := ctx.Value(campaignNewsKey{}).(campaignNews); ok {
		news[campaign] = append(news[campaign], tell)
		return nil
	}
	return tell(ctx, tx, q)
}

// tellCampaigns passes a webhook's news on to the campaigns, last in its
// transaction: they lock the campaign's row, and a transaction that holds it
// must not wait for a message or a person another webhook has.
func (s *Service) tellCampaigns(ctx context.Context, tx pgx.Tx, q *db.Queries, news campaignNews) error {
	if len(news) == 0 {
		return nil
	}
	// What is told now is not put off again.
	ctx = context.WithValue(ctx, campaignNewsKey{}, nil)
	return contacts.ShowTrash(ctx, q, func() error {
		for _, id := range slices.SortedFunc(maps.Keys(news), func(a, b uuid.UUID) int { return bytes.Compare(a[:], b[:]) }) {
			for _, tell := range news[id] {
				if err := tell(ctx, tx, q); err != nil {
					return err
				}
			}
			if s.campaignProgress != nil {
				if err := s.campaignProgress(ctx, tx, q, id); err != nil {
					return err
				}
			}
		}
		return nil
	})
}

// InTxLikeWebhook runs work outside a webhook that sets off what a customer
// message sets off, with a webhook's lock order: fn takes the person first
// (contacts.LockPerson), and what it tells campaigns (TellCampaign) comes
// last. A deadlock runs it again, so fn must start from scratch.
func (s *Service) InTxLikeWebhook(ctx context.Context, what string, fn func(ctx context.Context, tx pgx.Tx, q *db.Queries) error) error {
	return s.retryTx(ctx, what, func(tx pgx.Tx, q *db.Queries) error {
		news := campaignNews{}
		if err := fn(context.WithValue(ctx, campaignNewsKey{}, news), tx, q); err != nil {
			return err
		}
		return s.tellCampaigns(ctx, tx, q, news)
	})
}

// lockWebhookPeople takes the locks of everybody a webhook's messages and
// statuses are about, sorted and before any row: a status locks its
// message and recipient first and an answer the person first, so without it
// two webhooks about the same people wait for each other.
func (s *Service) lockWebhookPeople(ctx context.Context, q *db.Queries, n *whatsapp.Notification) error {
	keys := map[string]bool{}
	for _, e := range n.Entry {
		for _, c := range e.Changes {
			if c.Field != "messages" {
				continue
			}
			var v whatsapp.MessagesValue
			if err := json.Unmarshal(c.Value, &v); err != nil {
				return fmt.Errorf("%s: %w", c.Field, err)
			}
			pn, err := q.GetPhoneNumberByMetaID(ctx, v.Metadata.PhoneNumberID)
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			}
			if err != nil {
				return err
			}
			portfolio, err := s.portfolioOf(ctx, q, pn)
			if err != nil {
				return err
			}
			for _, k := range peopleKeys(portfolio, &v) {
				keys[k] = true
			}
		}
	}
	for _, k := range slices.Sorted(maps.Keys(keys)) {
		if err := q.LockContactIdentity(ctx, k); err != nil {
			return err
		}
	}
	return nil
}

// peopleKeys are the lock keys of the people in v. A sender's phone is
// locked beside their user id: a status may name only the phone.
func peopleKeys(portfolio string, v *whatsapp.MessagesValue) (keys []string) {
	add := func(phone, bsuid, parent, username string) {
		e164, ok := NormalizePhone(phone)
		if !ok {
			e164 = ""
		}
		if portfolio == "" || !whatsapp.IsUserID(bsuid) {
			bsuid = ""
		}
		if portfolio == "" || !whatsapp.IsUserID(parent) {
			parent = ""
		}
		if k := lockKey(portfolio, e164, bsuid, parent, cleanUsername(username)); k != "" {
			keys = append(keys, k)
		}
	}
	for i := range v.Messages {
		m := &v.Messages[i]
		sender := senderOf(m, v.Contacts)
		phone := cmp.Or(m.From, sender.WaID)
		add(phone, cmp.Or(m.FromUserID, sender.UserID), sender.ParentUserID, sender.Profile.Username)
		add(phone, "", "", "")
		if sys := m.System; m.Type == "system" && sys != nil {
			add(sys.WaID, "", "", "")
			add("", sys.PreviousUserID, sys.PreviousParentUserID, "")
		}
	}
	for _, st := range v.Statuses {
		add(st.RecipientID, st.RecipientUserID, st.RecipientParentUserID, "")
	}
	return keys
}

// status applies a delivery update and announces an actual change; false
// means the message is unknown. What its campaign is told goes to news.
func (s *Service) status(ctx context.Context, tx pgx.Tx, q *db.Queries, portfolio string, st *whatsapp.Status, news campaignNews) (bool, error) {
	rank, ok := statusRank[st.Status]
	if !ok {
		return true, nil // unknown status kinds are ignored
	}
	status := st.Status
	if status == "played" {
		status = "read"
	}
	m, err := q.GetMessageByWAMID(ctx, &st.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		// The send response may have been lost: our ID travels in the
		// callback data.
		id, perr := uuid.Parse(st.BizOpaqueCallbackData)
		if perr != nil {
			return false, nil
		}
		m, err = q.GetMessage(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
	}
	if err != nil {
		return false, err
	}
	at := st.Time()
	if at.IsZero() {
		at = time.Now()
	}
	p := db.ApplyMessageStatusParams{ID: m.ID, Wamid: &st.ID, Status: status, Rank: rank, At: &at}
	if status == "failed" && len(st.Errors) > 0 {
		code := fmt.Sprint(st.Errors[0].Code)
		title := st.Errors[0].Title
		if d := st.Errors[0].ErrorData.Details; d != "" {
			title += ": " + d
		}
		p.ErrorCode, p.ErrorTitle = &code, ptr(truncate(title, 500))
		p.FailureClass = ptr(whatsapp.FailureClassOf(st.Errors[0].Code))
	} else if status == "failed" {
		p.FailureClass = ptr(whatsapp.FailureRejectedByMeta)
	}
	updated, err := q.ApplyMessageStatus(ctx, p)
	if errors.Is(err, pgx.ErrNoRows) {
		return true, nil // inbound message id; nothing to do
	}
	if err != nil {
		return false, err
	}
	// Meta names the recipient by BSUID too: kept as the contact's ids. That
	// may merge the contact away; everything below uses the one left.
	contact, err := s.recordRecipientIDs(ctx, tx, portfolio, updated.ContactID, st)
	if err != nil {
		return false, err
	}
	updated.ContactID, m.ContactID = contact, contact
	// A reply that came with, or before, this news is looked at again.
	if s.deliveryHook != nil && (!sameTime(m.DeliveredAt, updated.DeliveredAt) || !sameTime(m.ReadAt, updated.ReadAt)) {
		if err := s.deliveryHook(ctx, tx, q, updated); err != nil {
			return false, fmt.Errorf("auto reply: %w", err)
		}
	}
	if !ThroughMessora(m.Source) {
		// Written on the phone: only its ticks change. It has no cost here
		// and starts nothing.
		if updated.Status == m.Status {
			return true, nil
		}
		return true, announceStatus(ctx, tx, q, updated)
	}
	if p := st.Pricing; p != nil {
		c, err := q.GetContact(ctx, updated.ContactID)
		if err != nil {
			return false, err
		}
		pricing := metacost.Pricing{Type: p.Type, Category: p.Category, Model: p.PricingModel, Billable: p.Billable}
		if err := metacost.PriceMessage(ctx, q, updated, pricing, cmp.Or(c.Phone(), st.RecipientUserID, st.RecipientParentUserID)); err != nil {
			return false, fmt.Errorf("price message: %w", err)
		}
		if updated.CampaignID != nil && s.hooks.Priced != nil {
			if err := s.hooks.Priced(ctx, tx, q, updated, p.Category); err != nil {
				return false, fmt.Errorf("campaign pricing: %w", err)
			}
		}
	}
	if updated.Source == SourcePartner && s.partner.State != nil {
		// Every report of Meta (also one that changes nothing here: "sent"
		// after the request was accepted) settles the send's credits once
		// and tells the provider once.
		if err := s.partner.State(ctx, tx, q, updated, status); err != nil {
			return false, fmt.Errorf("partner state: %w", err)
		}
	}
	if updated.Status != m.Status {
		if updated.Status == "failed" && p.ErrorCode != nil {
			// 131050 and 131026 usually arrive here, after Meta accepted
			// the request.
			if err := applyMetaRefusal(ctx, q, updated, *p.ErrorCode); err != nil {
				return false, err
			}
		}
		if updated.Status == "failed" && m.CampaignID == nil {
			if err := recordFailure(ctx, tx, q, updated); err != nil {
				return false, err
			}
		}
		if err := announceStatus(ctx, tx, q, updated); err != nil {
			return false, err
		}
		if m.CampaignID != nil && s.campaignWithheld != nil && withheld(updated) {
			if err := s.campaignWithheld(ctx, tx, q, updated); err != nil {
				return false, err
			}
		}
		if m.CampaignID != nil {
			tell := news[*m.CampaignID] // also without anything but its progress
			if updated.ErrorCode != nil && updated.Status == "failed" && s.hooks.MessageError != nil {
				tell = append(tell, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
					return s.hooks.MessageError(ctx, tx, q, updated)
				})
			}
			news[*m.CampaignID] = tell
		}
		// Statuses of messages an automation sent, and of notifications,
		// never trigger automations.
		if m.Source != "automation" && m.Source != SourcePartner &&
			(updated.Status == "delivered" || updated.Status == "read" || updated.Status == "failed") {
			if quiet, err := q.PhoneNumberNotificationOnly(ctx, m.PhoneNumberID); err != nil || quiet {
				return err == nil, err
			}
			if err := trigger.Emit(ctx, tx, q, trigger.Event{Type: trigger.MessageStatus, Key: "status:" + m.ID.String() + ":" + updated.Status,
				ContactID: m.ContactID, PhoneNumberID: &m.PhoneNumberID, MessageID: &m.ID, MessageType: m.Type,
				Status: updated.Status, CampaignID: m.CampaignID}); err != nil {
				return false, err
			}
		}
	}
	return true, nil
}

// TypeWebhookCleanup is the periodic task that runs CleanWebhookEvents.
const TypeWebhookCleanup = "whatsapp:webhook_cleanup"

// Retention of raw webhooks. Processed ones go after webhookRetention
// (RETENTION_WEBHOOK_EVENTS_DAYS, 30 days by default), the others, which
// somebody may have to look at, after 90 days or that, whichever is longer.
const (
	defaultWebhookRetention = 30 * 24 * time.Hour
	failedWebhookRetention  = 90 * 24 * time.Hour
	webhookCleanBatch       = 1000
)

// SetWebhookRetention sets how long processed raw webhooks are kept.
func (s *Service) SetWebhookRetention(d time.Duration) { s.webhookRetention = d }

// CleanWebhookEvents deletes the context tenant's raw webhooks that are old
// enough, in small transactions.
func (s *Service) CleanWebhookEvents(ctx context.Context) error {
	keep := cmp.Or(s.webhookRetention, defaultWebhookRetention)
	now := time.Now()
	p := db.DeleteOldWebhookEventsParams{ProcessedBefore: now.Add(-keep), OthersBefore: now.Add(-max(keep, failedWebhookRetention)), BatchSize: webhookCleanBatch}
	var total int64
	for {
		n, err := s.q.DeleteOldWebhookEvents(ctx, p)
		if err != nil {
			return err
		}
		total += n
		if n < webhookCleanBatch {
			break
		}
	}
	if total > 0 {
		s.log.InfoContext(ctx, "old raw webhooks deleted", "events", total)
	}
	return nil
}

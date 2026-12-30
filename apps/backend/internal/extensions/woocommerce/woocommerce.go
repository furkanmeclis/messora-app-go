// Package woocommerce is the WooCommerce extension's code (extensions/
// woocommerce, docs/EXTENSIONS.md §13): it connects stores through their
// REST API (keys from WooCommerce's wc-auth approval or pasted by hand),
// registers webhooks for orders and customers, turns their deliveries into
// automation events and runs the order steps (add a note, update the
// status).
package woocommerce

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// Key is the extension's key (extensions/woocommerce/extension.yaml).
const Key = "woocommerce"

// Connection fields (extension.yaml) and the secret the runtime adds.
const (
	fieldStoreURL       = "store_url"
	fieldConsumerKey    = "consumer_key"
	fieldConsumerSecret = "consumer_secret"
	credWebhookSecret   = "webhook_secret"
)

// hookPath is the webhooks_in path every store delivers to.
const hookPath = "events"

// Topics are the store webhooks Messora registers.
var Topics = []string{"order.created", "order.updated", "order.deleted", "customer.created",
	"product.created", "product.updated", "product.deleted"}

// PaymentCheckDelay is how long after an unpaid order payment_pending is
// checked.
const PaymentCheckDelay = time.Hour

// taskPaymentCheck is the runtime task that checks an unpaid order.
const taskPaymentCheck = "payment_check"

// Record kinds (extension_records).
const recordOrder = "order"

// Runtime implements sdk.Runtime for WooCommerce.
type Runtime struct{}

// New returns the runtime.
func New() *Runtime { return &Runtime{} }

// Key implements sdk.Runtime.
func (*Runtime) Key() string { return Key }

// remote is what Messora set up in a store.
type remote struct {
	// Webhooks are the ids of Messora's webhooks by topic.
	Webhooks map[string]int64 `json:"webhooks"`
}

func readRemote(raw json.RawMessage) remote {
	var r remote
	_ = json.Unmarshal(raw, &r)
	if r.Webhooks == nil {
		r.Webhooks = map[string]int64{}
	}
	return r
}

// webhook is a store webhook (GET/POST /webhooks).
type webhook struct {
	ID          int64  `json:"id,omitempty"`
	Name        string `json:"name"`
	Status      string `json:"status"`
	Topic       string `json:"topic"`
	DeliveryURL string `json:"delivery_url"`
	Secret      string `json:"secret,omitempty"`
}

// Probe implements sdk.Runtime: an authenticated read of one order proves
// the keys and the read permission.
func (*Runtime) Probe(ctx context.Context, c *sdk.Conn) error {
	cl, err := newClient(c)
	if err != nil {
		return err
	}
	var orders []json.RawMessage
	return asRemote(cl.do(ctx, http.MethodGet, "/orders", url.Values{"per_page": {"1"}}, nil, &orders))
}

// Connect implements sdk.Runtime: it proves the keys and makes sure the
// store has Messora's webhooks, active, pointing at this connection and
// signed with its secret. Webhooks the store disabled (after failed
// deliveries) or that lost their secret are replaced.
func (r *Runtime) Connect(ctx context.Context, c *sdk.Conn, _ sdk.Host) (sdk.Setup, error) {
	if err := r.Probe(ctx, c); err != nil {
		return sdk.Setup{}, err
	}
	cl, err := newClient(c)
	if err != nil {
		return sdk.Setup{}, err
	}
	setup := sdk.Setup{}
	secret := c.Creds[credWebhookSecret]
	fresh := secret == ""
	if fresh {
		if secret, err = newSecret(); err != nil {
			return sdk.Setup{}, err
		}
		setup.Credentials = map[string]string{credWebhookSecret: secret}
	}
	hook := c.HookURL(hookPath)
	existing, err := r.listHooks(ctx, cl, hook)
	if err != nil {
		return sdk.Setup{}, err
	}
	rem := remote{Webhooks: map[string]int64{}}
	for _, w := range existing {
		keep := !fresh && w.Status == "active" && slices.Contains(Topics, w.Topic) && rem.Webhooks[w.Topic] == 0
		if keep {
			rem.Webhooks[w.Topic] = w.ID
			continue
		}
		if err := cl.do(ctx, http.MethodDelete, idPath("/webhooks", w.ID), url.Values{"force": {"true"}}, nil, nil); err != nil && !isNotFound(err) {
			return sdk.Setup{}, asRemote(err)
		}
	}
	for _, topic := range Topics {
		if rem.Webhooks[topic] != 0 {
			continue
		}
		var created webhook
		err := cl.do(ctx, http.MethodPost, "/webhooks", nil, webhook{Name: "Messora – " + topic, Status: "active", Topic: topic,
			DeliveryURL: hook, Secret: secret}, &created)
		if err != nil {
			return sdk.Setup{}, asRemote(err)
		}
		rem.Webhooks[topic] = created.ID
	}
	raw, err := json.Marshal(rem)
	if err != nil {
		return sdk.Setup{}, err
	}
	setup.Remote = raw
	return setup, nil
}

// listHooks lists the store's webhooks that deliver to this connection.
func (*Runtime) listHooks(ctx context.Context, cl *client, hook string) ([]webhook, error) {
	var out []webhook
	for page := 1; page <= 10; page++ {
		var got []webhook
		if err := cl.do(ctx, http.MethodGet, "/webhooks", url.Values{"per_page": {"100"}, "page": {strconv.Itoa(page)}}, nil, &got); err != nil {
			return nil, asRemote(err)
		}
		for _, w := range got {
			if w.DeliveryURL == hook {
				out = append(out, w)
			}
		}
		if len(got) < 100 {
			break
		}
	}
	return out, nil
}

// Disconnect implements sdk.Runtime: Messora's webhooks are deleted from
// the store. Keys the store refuses (revoked) end it: nothing more can be
// done there, and the store disables webhooks the gone connection answers
// with 410. WooCommerce has no API to revoke the REST key itself.
func (r *Runtime) Disconnect(ctx context.Context, c *sdk.Conn) error {
	cl, err := newClient(c)
	if err != nil {
		return nil
	}
	ids := map[int64]bool{}
	for _, id := range readRemote(c.Remote).Webhooks {
		ids[id] = true
	}
	if hooks, err := r.listHooks(ctx, cl, c.HookURL(hookPath)); err == nil {
		for _, w := range hooks {
			ids[w.ID] = true
		}
	} else if gone(err) {
		return nil
	}
	for id := range ids {
		err := cl.do(ctx, http.MethodDelete, idPath("/webhooks", id), url.Values{"force": {"true"}}, nil, nil)
		switch {
		case err == nil, isNotFound(err):
		case gone(err):
			return nil
		default:
			return err
		}
	}
	return nil
}

// gone reports errors after which the store cannot be cleaned up.
func gone(err error) bool {
	c := sdk.CodeOf(err)
	return c == sdk.CodeAuth || c == sdk.CodeForbidden || (c == sdk.CodeInvalid && sdk.IsPermanent(err))
}

// wcAuthCallback is what WooCommerce's wc-auth posts to the callback.
type wcAuthCallback struct {
	KeyID          json.Number `json:"key_id"`
	UserID         any         `json:"user_id"`
	ConsumerKey    string      `json:"consumer_key"`
	ConsumerSecret string      `json:"consumer_secret"`
	KeyPermissions string      `json:"key_permissions"`
}

// Callback implements sdk.Runtime: the keys the store approved.
func (*Runtime) Callback(_ context.Context, _ *sdk.Conn, _ *http.Request, body []byte) (map[string]string, error) {
	var cb wcAuthCallback
	if err := json.Unmarshal(body, &cb); err != nil {
		return nil, sdk.Errorf(sdk.CodeInvalid, true, "the store's answer could not be read")
	}
	if !strings.HasPrefix(cb.ConsumerKey, "ck_") || !strings.HasPrefix(cb.ConsumerSecret, "cs_") ||
		len(cb.ConsumerKey) > 200 || len(cb.ConsumerSecret) > 200 {
		return nil, sdk.Errorf(sdk.CodeInvalid, true, "the store sent no keys")
	}
	if cb.KeyPermissions != "" && cb.KeyPermissions != "read_write" {
		return nil, sdk.Errorf(sdk.CodeForbidden, true, "the keys must have read/write access")
	}
	return map[string]string{fieldConsumerKey: cb.ConsumerKey, fieldConsumerSecret: cb.ConsumerSecret}, nil
}

// Webhook implements sdk.Runtime: the store's signature (base64
// HMAC-SHA256 of the body with the webhook's secret) is checked and the
// delivery named by what changed: topic, resource and its modification
// time (a redelivery of the same change is the same delivery). The
// creation ping (form-encoded webhook_id) is answered and ignored.
func (*Runtime) Webhook(_ context.Context, c *sdk.Conn, _ string, h http.Header, body []byte) (sdk.Delivery, error) {
	topic := strings.TrimSpace(h.Get("X-WC-Webhook-Topic"))
	trimmed := strings.TrimSpace(string(body))
	if topic == "" || !strings.HasPrefix(trimmed, "{") {
		return sdk.Delivery{}, sdk.ErrIgnore
	}
	secret := c.Creds[credWebhookSecret]
	if secret == "" || !validSignature(secret, body, h.Get("X-WC-Webhook-Signature")) {
		return sdk.Delivery{}, sdk.ErrUnauthorized
	}
	if !slices.Contains(Topics, topic) {
		return sdk.Delivery{}, sdk.ErrIgnore
	}
	switch {
	case strings.HasSuffix(topic, ".deleted"), strings.HasPrefix(topic, "product."):
		return storeDelivery(topic, body)
	case strings.HasPrefix(topic, "order."):
		var o order
		if err := json.Unmarshal(body, &o); err != nil || o.ID <= 0 {
			return sdk.Delivery{}, sdk.ErrIgnore
		}
		payload, err := json.Marshal(o.compact())
		if err != nil {
			return sdk.Delivery{}, err
		}
		key := fmt.Sprintf("%s:%d:%s:%s", topic, o.ID, o.Status, o.DateModifiedGMT)
		return sdk.Delivery{Topic: topic, DedupKey: dedup(key), Payload: payload}, nil
	default:
		var cu customer
		if err := json.Unmarshal(body, &cu); err != nil || cu.ID <= 0 {
			return sdk.Delivery{}, sdk.ErrIgnore
		}
		payload, err := json.Marshal(cu.compact())
		if err != nil {
			return sdk.Delivery{}, err
		}
		return sdk.Delivery{Topic: topic, DedupKey: dedup(fmt.Sprintf("%s:%d", topic, cu.ID)), Payload: payload}, nil
	}
}

// dedup keeps a key within the column's 200 characters.
func dedup(k string) string {
	if len(k) <= 200 {
		return k
	}
	s := sha256.Sum256([]byte(k))
	return hex.EncodeToString(s[:])
}

func validSignature(secret string, body []byte, sig string) bool {
	got, err := base64.StdEncoding.DecodeString(strings.TrimSpace(sig))
	if err != nil || len(got) == 0 {
		return false
	}
	m := hmac.New(sha256.New, []byte(secret))
	m.Write(body)
	return hmac.Equal(got, m.Sum(nil))
}

// Sign is the signature a store puts on body (tests, the fake store).
func Sign(secret string, body []byte) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write(body)
	return base64.StdEncoding.EncodeToString(m.Sum(nil))
}

func newSecret() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// orderState is what Messora remembers of an order.
type orderState struct {
	Status string `json:"status"`
	// PaymentCheck: an unpaid-order check was scheduled.
	PaymentCheck bool `json:"payment_check,omitempty"`
	// PaymentPending: payment_pending was emitted.
	PaymentPending bool `json:"payment_pending,omitempty"`
}

// unpaid are the statuses of an order still waiting for its payment.
func unpaid(status string) bool { return status == "pending" || status == "on-hold" }

// Process implements sdk.Runtime.
func (r *Runtime) Process(ctx context.Context, c *sdk.Conn, h sdk.Host, d sdk.Delivery) error {
	switch d.Topic {
	case "order.created", "order.updated":
		var o compactOrder
		if err := json.Unmarshal(d.Payload, &o); err != nil {
			return sdk.Errorf(sdk.CodeInvalid, true, "bad order")
		}
		return r.processOrder(ctx, c, h, d.Topic == "order.created", o)
	case "customer.created":
		var cu compactCustomer
		if err := json.Unmarshal(d.Payload, &cu); err != nil {
			return sdk.Errorf(sdk.CodeInvalid, true, "bad customer")
		}
		contact, ok, err := contactOf(ctx, h, cu.Phone, cu.Country, cu.FirstName, cu.LastName, cu.Email)
		if err != nil || !ok {
			return err
		}
		return h.Emit(ctx, sdk.Event{Event: "customer_created", Key: fmt.Sprintf("customer:%d", cu.ID), ContactID: contact,
			Data: map[string]string{"customer_id": strconv.FormatInt(cu.ID, 10), "first_name": cu.FirstName, "last_name": cu.LastName,
				"email": cu.Email, "store_name": c.Name}})
	}
	return sdk.ErrIgnore // products and deletions concern the store model only
}

func (r *Runtime) processOrder(ctx context.Context, c *sdk.Conn, h sdk.Host, created bool, o compactOrder) error {
	id := strconv.FormatInt(o.ID, 10)
	var st orderState
	seen, err := h.Record(ctx, recordOrder, id, &st)
	if err != nil {
		return err
	}
	prev := st.Status
	next := st
	next.Status = o.Status
	schedule := unpaid(o.Status) && !st.PaymentCheck && !st.PaymentPending
	if schedule {
		next.PaymentCheck = true
	}

	var events []sdk.Event
	contact, hasContact, err := contactOf(ctx, h, o.Phone, o.Country, o.FirstName, o.LastName, o.Email)
	if err != nil {
		return err
	}
	if hasContact {
		data := o.data(c.Name)
		if created {
			events = append(events, sdk.Event{Event: "order_created", Key: "order:" + id + ":created", ContactID: contact, Data: data})
		}
		// A status change is a status other than the one Messora saw last;
		// an order Messora never saw (placed before the store was
		// connected) starts status automations from its next change.
		if seen && prev != "" && prev != o.Status {
			d := o.data(c.Name)
			d["previous_status"] = prev
			events = append(events, sdk.Event{Event: "order_status_changed",
				Key: "order:" + id + ":status:" + prev + ">" + o.Status + ":" + o.Modified, ContactID: contact, Data: d})
		}
	}
	for _, e := range events {
		if err := h.Emit(ctx, e); err != nil {
			return err
		}
	}
	if schedule && hasContact {
		if err := h.Schedule(ctx, taskPaymentCheck, map[string]string{"order_id": id}, PaymentCheckDelay); err != nil {
			return err
		}
	}
	if !seen || next != st {
		return h.SetRecord(ctx, recordOrder, id, next)
	}
	return nil
}

// contactOf finds or creates the contact of a billing phone; ok is false
// when there is no usable phone (nothing reaches automations then).
func contactOf(ctx context.Context, h sdk.Host, phone, country, first, last, email string) (id uuid.UUID, ok bool, err error) {
	if strings.TrimSpace(phone) == "" {
		return id, false, nil
	}
	name := strings.TrimSpace(first + " " + last)
	cid, _, err := h.Contact(ctx, sdk.ContactInput{Phone: phone, Country: country, Name: name, Email: email})
	if err != nil {
		if sdk.CodeOf(err) == sdk.CodeInvalid {
			return id, false, nil
		}
		return id, false, err
	}
	return cid, true, nil
}

// Task implements sdk.Runtime: payment_check reads the order again and
// emits payment_pending once when it is still unpaid.
func (r *Runtime) Task(ctx context.Context, c *sdk.Conn, h sdk.Host, name string, data map[string]string) error {
	if name != taskPaymentCheck {
		return nil
	}
	id, err := strconv.ParseInt(data["order_id"], 10, 64)
	if err != nil || id <= 0 {
		return nil
	}
	cl, err := newClient(c)
	if err != nil {
		return err
	}
	var o order
	if err := cl.do(ctx, http.MethodGet, idPath("/orders", id), nil, nil, &o); err != nil {
		if isNotFound(err) {
			return nil
		}
		return err
	}
	co := o.compact()
	key := strconv.FormatInt(id, 10)
	var st orderState
	if _, err := h.Record(ctx, recordOrder, key, &st); err != nil {
		return err
	}
	if st.PaymentPending || !unpaid(co.Status) {
		st.Status = co.Status
		return h.SetRecord(ctx, recordOrder, key, st)
	}
	contact, ok, err := contactOf(ctx, h, co.Phone, co.Country, co.FirstName, co.LastName, co.Email)
	if err != nil || !ok {
		return err
	}
	if err := h.Emit(ctx, sdk.Event{Event: "payment_pending", Key: "order:" + key + ":payment_pending", ContactID: contact,
		Data: co.data(c.Name)}); err != nil {
		return err
	}
	st.Status, st.PaymentPending = co.Status, true
	return h.SetRecord(ctx, recordOrder, key, st)
}

// Statuses an order may be set to (the manifest's update_order_status).
var settable = []string{"pending", "processing", "on-hold", "completed", "cancelled", "refunded", "failed", "shipped", "delivered"}

// Action implements sdk.Runtime: the order is the one of the event that
// started the run.
func (*Runtime) Action(ctx context.Context, c *sdk.Conn, _ sdk.Host, a sdk.Action) (map[string]any, error) {
	id, err := strconv.ParseInt(a.Event["order_id"], 10, 64)
	if err != nil || id <= 0 {
		return nil, sdk.Errorf(sdk.CodeInvalid, true, "the run was not started by an order of this store")
	}
	cl, err := newClient(c)
	if err != nil {
		return nil, err
	}
	switch a.ID {
	case "add_order_note":
		note := strings.TrimSpace(a.Params["note"])
		if note == "" {
			return nil, sdk.Errorf(sdk.CodeInvalid, true, "the note is empty")
		}
		var out struct {
			ID int64 `json:"id"`
		}
		body := map[string]any{"note": note, "customer_note": a.Params["customer_note"] == "true"}
		if err := cl.do(ctx, http.MethodPost, idPath("/orders", id)+"/notes", nil, body, &out); err != nil {
			return nil, orderErr(err)
		}
		return map[string]any{"order_id": id, "note_id": out.ID}, nil
	case "update_order_status":
		status := a.Params["status"]
		if !slices.Contains(settable, status) {
			return nil, sdk.Errorf(sdk.CodeInvalid, true, "unknown status %q", status)
		}
		var out struct {
			Status string `json:"status"`
		}
		if err := cl.do(ctx, http.MethodPut, idPath("/orders", id), nil, map[string]string{"status": status}, &out); err != nil {
			return nil, orderErr(err)
		}
		return map[string]any{"order_id": id, "status": out.Status}, nil
	}
	return nil, sdk.Errorf(sdk.CodeInvalid, true, "unknown action %q", a.ID)
}

// orderErr: a missing order (deleted since) ends the action.
func orderErr(err error) error {
	if isNotFound(err) {
		return sdk.Errorf(sdk.CodeRemote, true, "the order no longer exists")
	}
	return err
}

var _ sdk.Runtime = (*Runtime)(nil)

// Package wctest is a fake WooCommerce store for tests: the REST API parts
// Messora uses (orders, order notes, products, webhooks) with consumer key
// authentication, and webhook deliveries signed like WooCommerce's.
package wctest

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Store is a fake WooCommerce store.
type Store struct {
	*httptest.Server
	Key, Secret string

	mu       sync.Mutex
	orders   map[int64]map[string]any
	products map[int64]map[string]any
	// variations by product id.
	variations map[int64][]map[string]any
	notes      map[int64][]map[string]any
	webhooks   map[int64]*Webhook
	nextID     int64
	// Fail makes every API request answer this status (0: none).
	Fail int
	// StripAuth drops the Authorization header (some hosts do): only the
	// key in the query works.
	StripAuth bool
	// Currency is the store's, read from its settings.
	Currency string
	// Requests are the calls made, "GET /path".
	Requests []string
}

// Webhook is a webhook registered in the store.
type Webhook struct {
	ID          int64  `json:"id"`
	Name        string `json:"name"`
	Status      string `json:"status"`
	Topic       string `json:"topic"`
	DeliveryURL string `json:"delivery_url"`
	Secret      string `json:"secret,omitempty"`
}

// New starts a store.
func New() *Store {
	s := &Store{Key: "ck_" + strings.Repeat("a", 40), Secret: "cs_" + strings.Repeat("b", 40),
		orders: map[int64]map[string]any{}, products: map[int64]map[string]any{},
		variations: map[int64][]map[string]any{}, Currency: "TRY", notes: map[int64][]map[string]any{}, webhooks: map[int64]*Webhook{}, nextID: 100}
	s.Server = httptest.NewServer(http.HandlerFunc(s.serve))
	return s
}

// Transport sends every request to the store, whatever its host (the
// connection's https address, e.g. https://shop.example.com).
func (s *Store) Transport() http.RoundTripper {
	return rewrite{to: s.URL}
}

type rewrite struct{ to string }

func (r rewrite) RoundTrip(req *http.Request) (*http.Response, error) {
	u, _ := url.Parse(r.to)
	req = req.Clone(req.Context())
	req.URL.Scheme, req.URL.Host = u.Scheme, u.Host
	return http.DefaultTransport.RoundTrip(req)
}

// AddOrder stores an order (fields as WooCommerce returns them) and
// returns its id.
func (s *Store) AddOrder(o map[string]any) int64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.nextID++
	id := s.nextID
	o["id"] = id
	if _, ok := o["number"]; !ok {
		o["number"] = strconv.FormatInt(id, 10)
	}
	now := time.Now().UTC().Format(gmt)
	o["date_modified_gmt"] = now
	if _, ok := o["date_created_gmt"]; !ok {
		o["date_created_gmt"] = now
	}
	s.orders[id] = o
	return id
}

// gmt is the format of the store's times (with a fraction WooCommerce
// does not have, so that quick changes in a test have an order).
const gmt = "2006-01-02T15:04:05.000000000"

// AddProduct stores a product with its variations (fields as WooCommerce
// returns them) and returns its id.
func (s *Store) AddProduct(p map[string]any, variations ...map[string]any) int64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.nextID++
	id := s.nextID
	p["id"] = id
	for k, v := range map[string]any{"type": "simple", "status": "publish", "catalog_visibility": "visible", "stock_status": "instock"} {
		if _, ok := p[k]; !ok {
			p[k] = v
		}
	}
	if len(variations) > 0 {
		p["type"] = "variable"
	}
	for _, v := range variations {
		s.nextID++
		v["id"], v["parent_id"], v["type"], v["status"] = s.nextID, id, "variation", "publish"
	}
	p["date_modified_gmt"] = time.Now().UTC().Format(gmt)
	s.products[id], s.variations[id] = p, variations
	return id
}

// ChangeProduct sets a product's fields and returns the product.
func (s *Store) ChangeProduct(id int64, fields map[string]any) map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.products[id]
	for k, v := range fields {
		p[k] = v
	}
	p["date_modified_gmt"] = time.Now().UTC().Format(gmt)
	return clone(p)
}

// Delete removes an order or a product.
func (s *Store) Delete(id int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.orders, id)
	delete(s.products, id)
	delete(s.variations, id)
}

// Calls counts the requests that begin with prefix.
func (s *Store) Calls(prefix string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	n := 0
	for _, r := range s.Requests {
		if strings.HasPrefix(r, prefix) {
			n++
		}
	}
	return n
}

// list answers a list of orders or products: filtered, ordered by id,
// paged by offset and cut to _fields, as the REST API does.
func list(w http.ResponseWriter, all map[int64]map[string]any, q url.Values) {
	ids := make([]int64, 0, len(all))
	for id, o := range all {
		at := func(k string) string { v, _ := o[k].(string); return v }
		if v := q.Get("modified_after"); v != "" && at("date_modified_gmt") <= v {
			continue
		}
		if v := q.Get("after"); v != "" && at("date_created_gmt") <= v {
			continue
		}
		if v := q.Get("search"); v != "" && !strings.Contains(at("number"), v) {
			continue
		}
		ids = append(ids, id)
	}
	slices.Sort(ids)
	if q.Get("order") != "asc" {
		slices.Reverse(ids)
	}
	limit, offset := 10, 0
	if n, err := strconv.Atoi(q.Get("per_page")); err == nil {
		limit = n
	}
	if n, err := strconv.Atoi(q.Get("offset")); err == nil {
		offset = n
	}
	ids = ids[min(offset, len(ids)):min(offset+limit, len(ids))]
	out := make([]map[string]any, len(ids))
	for i, id := range ids {
		out[i] = pick(all[id], q.Get("_fields"))
	}
	write(w, 200, out)
}

// pick keeps the asked fields of an object ("a,b,c.d"), all for none.
func pick(o map[string]any, fields string) map[string]any {
	if fields == "" {
		return o
	}
	src, out := clone(o), map[string]any{}
	for _, f := range strings.Split(fields, ",") {
		outer, inner, nested := strings.Cut(f, ".")
		v, ok := src[outer]
		if !ok {
			continue
		}
		if !nested {
			out[outer] = v
			continue
		}
		m, _ := out[outer].(map[string]any)
		if m == nil {
			m = map[string]any{}
			out[outer] = m
		}
		if from, ok := v.(map[string]any); ok && from[inner] != nil {
			m[inner] = from[inner]
		}
	}
	return out
}

// SetStatus changes an order's status (as the shop manager would).
func (s *Store) SetStatus(id int64, status string) map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	o := s.orders[id]
	o["status"] = status
	o["date_modified_gmt"] = time.Now().UTC().Format(gmt)
	return clone(o)
}

// Order returns an order.
func (s *Store) Order(id int64) map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	return clone(s.orders[id])
}

// Notes returns an order's notes.
func (s *Store) Notes(id int64) []map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]map[string]any(nil), s.notes[id]...)
}

// Webhooks returns the registered webhooks.
func (s *Store) Webhooks() []Webhook {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []Webhook
	for _, w := range s.webhooks {
		out = append(out, *w)
	}
	return out
}

// Disable marks a webhook disabled (WooCommerce does after failures).
func (s *Store) Disable(id int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if w := s.webhooks[id]; w != nil {
		w.Status = "disabled"
	}
}

// Deliver sends a webhook of topic with body to every active webhook of
// that topic, signed with its secret, through client (which must reach
// the delivery address); it returns the answers' status codes.
func (s *Store) Deliver(ctx context.Context, client *http.Client, topic string, body any) []int {
	raw, _ := json.Marshal(body)
	s.mu.Lock()
	var hooks []Webhook
	for _, w := range s.webhooks {
		if w.Topic == topic && w.Status == "active" {
			hooks = append(hooks, *w)
		}
	}
	s.mu.Unlock()
	var codes []int
	for _, w := range hooks {
		codes = append(codes, Post(ctx, client, w.DeliveryURL, topic, w.Secret, raw, w.ID))
	}
	return codes
}

// Post sends one signed delivery.
func Post(ctx context.Context, client *http.Client, to, topic, secret string, raw []byte, hookID int64) int {
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, to, bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-WC-Webhook-Source", "https://shop.example.com/")
	req.Header.Set("X-WC-Webhook-Topic", topic)
	req.Header.Set("X-WC-Webhook-Resource", strings.SplitN(topic, ".", 2)[0])
	req.Header.Set("X-WC-Webhook-Event", strings.SplitN(topic, ".", 2)[1])
	req.Header.Set("X-WC-Webhook-ID", strconv.FormatInt(hookID, 10))
	req.Header.Set("X-WC-Webhook-Signature", Sign(secret, raw))
	res, err := client.Do(req)
	if err != nil {
		return 0
	}
	_, _ = io.Copy(io.Discard, res.Body)
	res.Body.Close()
	return res.StatusCode
}

// Sign is WooCommerce's webhook signature.
func Sign(secret string, body []byte) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write(body)
	return base64.StdEncoding.EncodeToString(m.Sum(nil))
}

func clone(m map[string]any) map[string]any {
	b, _ := json.Marshal(m)
	var out map[string]any
	_ = json.Unmarshal(b, &out)
	return out
}

func write(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func wcErr(w http.ResponseWriter, status int, code, msg string) {
	write(w, status, map[string]any{"code": code, "message": msg, "data": map[string]any{"status": status}})
}

func (s *Store) authorized(r *http.Request) bool {
	if !s.StripAuth {
		if k, sec, ok := r.BasicAuth(); ok {
			return k == s.Key && sec == s.Secret
		}
	}
	q := r.URL.Query()
	return q.Get("consumer_key") == s.Key && q.Get("consumer_secret") == s.Secret
}

func (s *Store) serve(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	s.Requests = append(s.Requests, r.Method+" "+r.URL.Path)
	fail := s.Fail
	s.mu.Unlock()
	const base = "/wp-json/wc/v3"
	if !strings.HasPrefix(r.URL.Path, base+"/") {
		w.Header().Set("Content-Type", "text/html")
		_, _ = io.WriteString(w, "<html>not the API</html>")
		return
	}
	if fail != 0 {
		wcErr(w, fail, "fail", "failing on purpose")
		return
	}
	if !s.authorized(r) {
		wcErr(w, http.StatusUnauthorized, "woocommerce_rest_cannot_view", "Sorry, you cannot list resources.")
		return
	}
	parts := strings.Split(strings.Trim(strings.TrimPrefix(r.URL.Path, base), "/"), "/")
	var body map[string]any
	if r.Body != nil {
		_ = json.NewDecoder(r.Body).Decode(&body)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	switch {
	case parts[0] == "orders" && len(parts) == 1 && r.Method == http.MethodGet:
		list(w, s.orders, r.URL.Query())
	case parts[0] == "products" && len(parts) == 1 && r.Method == http.MethodGet:
		list(w, s.products, r.URL.Query())
	case parts[0] == "products" && len(parts) >= 2 && r.Method == http.MethodGet:
		id, _ := strconv.ParseInt(parts[1], 10, 64)
		p, ok := s.products[id]
		switch {
		case !ok:
			wcErr(w, 404, "woocommerce_rest_product_invalid_id", "Invalid ID.")
		case len(parts) == 2:
			write(w, 200, pick(p, r.URL.Query().Get("_fields")))
		default:
			out := []map[string]any{}
			for _, v := range s.variations[id] {
				out = append(out, pick(v, r.URL.Query().Get("_fields")))
			}
			write(w, 200, out)
		}
	case strings.Join(parts, "/") == "settings/general/woocommerce_currency":
		write(w, 200, map[string]any{"id": "woocommerce_currency", "value": s.Currency})
	case parts[0] == "orders" && len(parts) >= 2:
		id, _ := strconv.ParseInt(parts[1], 10, 64)
		o, ok := s.orders[id]
		if !ok {
			wcErr(w, 404, "woocommerce_rest_shop_order_invalid_id", "Invalid ID.")
			return
		}
		switch {
		case len(parts) == 2 && r.Method == http.MethodGet:
			write(w, 200, pick(o, r.URL.Query().Get("_fields")))
		case len(parts) == 2 && r.Method == http.MethodPut:
			if st, ok := body["status"].(string); ok {
				o["status"] = st
				o["date_modified_gmt"] = time.Now().UTC().Format(gmt)
			}
			write(w, 200, o)
		case len(parts) == 3 && parts[2] == "notes" && r.Method == http.MethodPost:
			s.nextID++
			n := map[string]any{"id": s.nextID, "note": body["note"], "customer_note": body["customer_note"]}
			s.notes[id] = append(s.notes[id], n)
			write(w, 201, n)
		default:
			wcErr(w, 404, "rest_no_route", "No route was found matching the URL and request method.")
		}
	case parts[0] == "webhooks" && len(parts) == 1 && r.Method == http.MethodGet:
		out := []*Webhook{}
		page, _ := strconv.Atoi(r.URL.Query().Get("page"))
		if page <= 1 {
			for _, h := range s.webhooks {
				c := *h
				c.Secret = ""
				out = append(out, &c)
			}
		}
		write(w, 200, out)
	case parts[0] == "webhooks" && len(parts) == 1 && r.Method == http.MethodPost:
		s.nextID++
		h := &Webhook{ID: s.nextID, Status: "active"}
		b, _ := json.Marshal(body)
		_ = json.Unmarshal(b, h)
		h.ID = s.nextID
		if h.Secret == "" || h.DeliveryURL == "" || h.Topic == "" {
			wcErr(w, 400, "rest_invalid_param", "Invalid parameter(s).")
			return
		}
		s.webhooks[h.ID] = h
		c := *h
		c.Secret = ""
		write(w, 201, c)
	case parts[0] == "webhooks" && len(parts) == 2 && r.Method == http.MethodDelete:
		id, _ := strconv.ParseInt(parts[1], 10, 64)
		h, ok := s.webhooks[id]
		if !ok {
			wcErr(w, 404, "woocommerce_rest_webhook_invalid_id", "Invalid ID.")
			return
		}
		delete(s.webhooks, id)
		write(w, 200, h)
	default:
		wcErr(w, 404, "rest_no_route", fmt.Sprintf("No route was found matching %s %s.", r.Method, r.URL.Path))
	}
}

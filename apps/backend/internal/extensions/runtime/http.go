package runtime

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Body limits of the public endpoints.
const (
	maxHookBody     = 1 << 20
	maxCallbackBody = 64 << 10
)

// Handler is the service's public HTTP surface (extensions.messora.tech):
// /hooks/<connection>/<path>, /oauth/callback and /healthz. Nothing of the
// API is reachable through it.
func (s *Service) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST "+connect.HooksPath+"{connection}/{path}", s.hook)
	mux.HandleFunc("GET "+connect.CallbackPath, s.callback)
	mux.HandleFunc("POST "+connect.CallbackPath, s.callback)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	return mux
}

func plain(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = io.WriteString(w, msg+"\n")
}

// hook records an inbound webhook once and queues its processing; the
// third party gets 200 as soon as it is recorded.
func (s *Service) hook(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("connection"))
	if err != nil {
		plain(w, http.StatusNotFound, "not found")
		return
	}
	path := r.PathValue("path")
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxHookBody))
	if err != nil {
		plain(w, http.StatusRequestEntityTooLarge, "too large")
		return
	}
	ctx := r.Context()
	tid, err := s.q.ConnectionTenant(tenant.System(ctx), id)
	if err != nil || tid == uuid.Nil {
		plain(w, http.StatusNotFound, "not found")
		return
	}
	ctx = tenant.WithID(ctx, tid)
	l, err := s.load(ctx, s.q, id)
	switch {
	case errors.Is(err, pgx.ErrNoRows), errors.Is(err, errNoRuntime):
		plain(w, http.StatusNotFound, "not found")
		return
	case err != nil:
		s.log.ErrorContext(ctx, "extensions: webhook: load connection", "connection", id, "err", err)
		plain(w, http.StatusServiceUnavailable, "try again")
		return
	}
	if l.row.Status == connect.StatusRemoving || l.row.Status == connect.StatusPending {
		// Gone: the third party stops sending (WooCommerce disables a
		// webhook that keeps failing).
		plain(w, http.StatusGone, "gone")
		return
	}
	if !l.manifest.hookPath(path) {
		plain(w, http.StatusNotFound, "not found")
		return
	}
	d, err := l.rt.Webhook(ctx, l.conn, path, r.Header, body)
	switch {
	case errors.Is(err, sdk.ErrIgnore):
		plain(w, http.StatusOK, "ok")
		return
	case errors.Is(err, sdk.ErrUnauthorized):
		s.log.WarnContext(ctx, "extensions: webhook signature mismatch", "extension", l.row.ExtensionKey, "connection", id)
		plain(w, http.StatusUnauthorized, "signature mismatch")
		return
	case err != nil:
		plain(w, http.StatusBadRequest, "bad request")
		return
	}
	if len(d.Topic) > 80 || d.Topic == "" || d.DedupKey == "" || len(d.DedupKey) > 200 {
		plain(w, http.StatusBadRequest, "bad request")
		return
	}
	payload := d.Payload
	if !json.Valid(payload) {
		plain(w, http.StatusBadRequest, "bad request")
		return
	}
	err = database.InTx(ctx, s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		did, err := q.InsertExtensionDelivery(ctx, db.InsertExtensionDeliveryParams{ConnectionID: id, Topic: d.Topic,
			DedupKey: d.DedupKey, Payload: payload})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // seen already
		}
		if err != nil {
			return err
		}
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeDelivery), connect.DeliveryTask{ConnectionID: id, DeliveryID: did}, 0)
		return err
	})
	if err != nil {
		s.log.ErrorContext(ctx, "extensions: webhook: record", "connection", id, "err", err)
		plain(w, http.StatusServiceUnavailable, "try again")
		return
	}
	plain(w, http.StatusOK, "ok")
}

// stateOf finds the authorization state in a callback: the query's state
// (OAuth 2.0), else user_id in a JSON or form body (WooCommerce's wc-auth
// posts {"user_id": …, "consumer_key": …}).
func stateOf(r *http.Request, body []byte) string {
	if st := r.URL.Query().Get("state"); st != "" {
		return st
	}
	var j struct {
		UserID json.RawMessage `json:"user_id"`
	}
	if json.Unmarshal(body, &j) == nil && len(j.UserID) > 0 {
		var str string
		if json.Unmarshal(j.UserID, &str) == nil {
			return str
		}
		return strings.Trim(string(j.UserID), `"`)
	}
	if v, err := url.ParseQuery(string(body)); err == nil {
		return v.Get("user_id")
	}
	return ""
}

// callback is the single authorization callback: the state names the
// pending connection; its runtime reads the credentials, which are sealed,
// and the connection is connected (tested, webhooks registered) from the
// queue.
func (s *Service) callback(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxCallbackBody))
	if err != nil {
		plain(w, http.StatusRequestEntityTooLarge, "too large")
		return
	}
	state := stateOf(r, body)
	if state == "" || len(state) > 200 {
		plain(w, http.StatusBadRequest, "missing state")
		return
	}
	hash := connect.HashState(state)
	ctx := r.Context()
	tid, err := s.q.ConnectStateTenant(tenant.System(ctx), hash)
	if err != nil || tid == uuid.Nil {
		plain(w, http.StatusBadRequest, "unknown or expired authorization")
		return
	}
	ctx = tenant.WithID(ctx, tid)
	if r.Method == http.MethodGet && s.codeCallback(ctx, w, r, hash) {
		return
	}
	err = database.InTx(ctx, s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		row, err := q.CompleteExtensionConnect(ctx, hash)
		if err != nil {
			return err
		}
		l, err := s.load(ctx, q, row.ID)
		if err != nil {
			return err
		}
		creds, err := l.rt.Callback(ctx, l.conn, r, body)
		if err != nil {
			return err
		}
		if err := connect.StoreCredentials(ctx, q, s.o.Sealer, row, creds, func(string) bool { return true }); err != nil {
			return err
		}
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeConnect), connect.ConnectionTask{ConnectionID: row.ID}, 0)
		return err
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			plain(w, http.StatusBadRequest, "unknown or expired authorization")
			return
		}
		s.log.WarnContext(ctx, "extensions: authorization callback refused", "err", err)
		plain(w, http.StatusBadRequest, "the authorization could not be completed")
		return
	}
	if r.Method == http.MethodGet {
		plain(w, http.StatusOK, "Connected. You can close this window and return to Messora.")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = io.WriteString(w, `{"ok":true}`+"\n")
}

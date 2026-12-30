package runtime

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// exchangeTimeout bounds the exchange of an authorization code: the
// member's browser waits for it.
const exchangeTimeout = 20 * time.Second

// codeCallback answers an authorization_code callback (a Runtime that is an
// sdk.Exchanger) and reports whether it did. The state is used up first and
// for good, then the code is exchanged outside any transaction, and the
// member's browser goes back to the panel: with the connection when it
// worked, else with connect_error, and the pending connection is gone.
func (s *Service) codeCallback(ctx context.Context, w http.ResponseWriter, r *http.Request, state []byte) bool {
	pending, err := s.q.GetPendingExtensionConnect(ctx, state)
	if err != nil {
		return false // the common path answers unknown and expired states
	}
	rt, ok := s.runtimes[pending.ExtensionKey].(sdk.Exchanger)
	if !ok {
		return false
	}
	back := func(id uuid.UUID, code string) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		to := backTo(pending.ReturnUrl, code)
		if to == "" {
			plain(w, http.StatusOK, "You can close this window and return to Messora.")
			return
		}
		s.log.InfoContext(ctx, "extensions: authorization answered", "extension", pending.ExtensionKey, "connection", id, "outcome", code)
		http.Redirect(w, r, to, http.StatusSeeOther) //nolint:gosec // the panel's own address, stored when the authorization began
	}

	var l loaded
	var verifier string
	err = database.InTx(ctx, s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		row, err := q.CompleteExtensionConnect(ctx, state)
		if err != nil {
			return err
		}
		if l, err = s.load(ctx, q, row.ID); err != nil {
			return err
		}
		verifier = l.conn.Creds[connect.FieldVerifier]
		delete(l.conn.Creds, connect.FieldVerifier)
		return q.DeleteExtensionCredential(ctx, db.DeleteExtensionCredentialParams{ConnectionID: row.ID, Field: connect.FieldVerifier})
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return false // answered by another request meanwhile
	}
	if err != nil {
		s.log.ErrorContext(ctx, "extensions: authorization callback", "connection", pending.ID, "err", err)
		plain(w, http.StatusServiceUnavailable, "try again")
		return true
	}
	fail := func(code string) {
		if _, err := s.q.DeleteExtensionConnection(ctx, pending.ID); err != nil {
			s.log.ErrorContext(ctx, "extensions: drop an authorization", "connection", pending.ID, "err", err)
		}
		back(pending.ID, code)
	}
	q := r.URL.Query()
	if e := q.Get("error"); e != "" {
		if e == "access_denied" {
			fail(connect.ConnectDenied)
		} else {
			fail(connect.ConnectFailed)
		}
		return true
	}
	code := q.Get("code")
	if code == "" || len(code) > 2048 {
		fail(connect.ConnectFailed)
		return true
	}
	xctx, cancel := context.WithTimeout(ctx, exchangeTimeout)
	defer cancel()
	creds, err := rt.Exchange(xctx, l.conn, code, verifier, connect.CallbackURL(s.o.PublicURL))
	if err != nil {
		s.log.WarnContext(ctx, "extensions: code not exchanged", "extension", pending.ExtensionKey, "connection", pending.ID,
			"code", sdk.CodeOf(err), "err", err)
		switch sdk.CodeOf(err) {
		case sdk.CodeInvalid, sdk.CodeAuth:
			fail(connect.ConnectExpired)
		case sdk.CodeUnreachable:
			fail(connect.ConnectUnreachable)
		default:
			fail(connect.ConnectFailed)
		}
		return true
	}
	err = database.InTx(ctx, s.o.Pool, func(tx pgx.Tx) error {
		if err := connect.StoreCredentials(ctx, db.New(tx), s.o.Sealer, l.row, creds, nil); err != nil {
			return err
		}
		_, err := outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeConnect), connect.ConnectionTask{ConnectionID: l.row.ID}, 0)
		return err
	})
	if err != nil {
		s.log.ErrorContext(ctx, "extensions: store an authorization", "connection", pending.ID, "err", err)
		fail(connect.ConnectFailed)
		return true
	}
	back(pending.ID, "")
	return true
}

// backTo is the panel's page the member returns to; with a failure the
// connection is replaced by connect_error.
func backTo(returnURL, failure string) string {
	u, err := url.Parse(returnURL)
	if err != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
		return ""
	}
	if failure != "" {
		q := u.Query()
		q.Del("connection")
		q.Set(connect.ParamConnectError, failure)
		u.RawQuery = q.Encode()
	}
	return u.String()
}

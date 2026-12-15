//go:build integration

package app

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// statements names the statements a pool runs (the tenant's setting and its
// reset of each connection left out).
type statements struct {
	mu    sync.Mutex
	names []string
}

func (s *statements) TraceQueryStart(ctx context.Context, _ *pgx.Conn, d pgx.TraceQueryStartData) context.Context {
	name, _ := strings.CutPrefix(d.SQL, "-- name: ")
	name, _, _ = strings.Cut(name, " ")
	if strings.Contains(d.SQL, "set_config(") || name == "RESET" {
		return ctx
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.names = append(s.names, name)
	return ctx
}

func (s *statements) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

func (s *statements) take() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := s.names
	s.names = nil
	return out
}

// A campaign message that has to wait for its turn costs two statements per
// try, and one that goes out none for what only concerns automatic answers.
func TestCampaignSendStatements(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = time.Hour
	campaign := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(2, "+90563", "cost")}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + campaign + "/start", token: token}), 200, "")
	h.pumpTopic(campaigns.TypeMaterialize)
	h.pumpTopic(campaigns.TypeDispatch)
	rows, err := h.pool.Query(h.ctx(), `SELECT id FROM messages WHERE campaign_id = $1 AND status = 'pending' ORDER BY id`, campaign)
	if err != nil {
		t.Fatal(err)
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	if err != nil || len(ids) != 2 {
		t.Fatalf("messages: %v %v", ids, err)
	}

	var ran statements
	cfg := h.pool.Config()
	cfg.ConnConfig.Tracer = &ran
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	msg := messaging.New(pool, h.svc.channels, nil, testutil.DiscardLogger())
	h.exec(`UPDATE phone_numbers SET throughput_mps = 1`)
	msg.SetThrottle(messaging.NewThrottle(h.rdb, 1))

	if err := msg.Send(h.ctx(), ids[0]); err != nil {
		t.Fatal(err)
	}
	sent := ran.take()
	h.want(1, `SELECT count(*) FROM messages WHERE id = $1 AND status = 'sent'`, ids[0])
	t.Logf("sent: %d statements: %v", len(sent), sent)
	var wait *messaging.ErrRetry
	if err := msg.Send(h.ctx(), ids[1]); !errors.As(err, &wait) {
		t.Fatalf("the second message did not wait: %v", err)
	}
	waited := ran.take()
	t.Logf("waited: %d statements: %v", len(waited), waited)
	if got := strings.Join(waited, " "); got != "HoldIfCampaignStopped GetMessage" {
		t.Errorf("a message that waits: %s", got)
	}
	if strings.Contains(strings.Join(sent, " "), "AutoReplyToSend") {
		t.Errorf("a campaign message was looked at as an automatic answer: %v", sent)
	}
}

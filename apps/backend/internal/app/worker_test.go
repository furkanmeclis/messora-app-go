package app

import (
	"context"
	"encoding/json"
	"log/slog"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
)

// engineCalls records which campaign each task reached.
type engineCalls struct {
	campaignEngine
	mu   sync.Mutex
	seen map[uuid.UUID][]int32
}

func (e *engineCalls) add(id uuid.UUID, gen int32) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.seen[id] = append(e.seen[id], gen)
	return nil
}

func (e *engineCalls) Materialize(_ context.Context, id uuid.UUID) error { return e.add(id, 0) }
func (e *engineCalls) Dispatch(_ context.Context, id uuid.UUID, gen int32) error {
	return e.add(id, gen)
}

// Campaign tasks run at the same time: each one works on its own campaign
// and generation, and one without a generation does not get another's.
func TestCampaignTasksKeepTheirPayload(t *testing.T) {
	e := &engineCalls{seen: map[uuid.UUID][]int32{}}
	mux := asynq.NewServeMux()
	registerCampaigns(mux, e, nil, slog.New(slog.DiscardHandler))
	want := map[uuid.UUID]int32{}
	var wg sync.WaitGroup
	for i := range int32(400) {
		id, kind, body := uuid.New(), campaigns.TypeMaterialize, map[string]any{}
		body["campaign_id"] = id
		want[id] = 0
		if i%4 != 0 {
			kind = campaigns.TypeDispatch
		}
		if i%4 > 1 {
			body["gen"], want[id] = i, i
		}
		payload, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		wg.Go(func() {
			if err := mux.ProcessTask(t.Context(), asynq.NewTask(kind, payload)); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	for id, gen := range want {
		if got := e.seen[id]; len(got) != 1 || got[0] != gen {
			t.Fatalf("campaign %s with generation %d: handled with %v", id, gen, got)
		}
	}
}

func TestWorkerConns(t *testing.T) {
	for _, c := range []struct {
		maxConns    int32
		concurrency int
		want        int32
	}{{20, 20, 22}, {20, 10, 20}, {5, 40, 42}, {20, -1, 20}, {20, 1 << 40, 10_000}} {
		if got := workerConns(c.maxConns, c.concurrency); got != c.want {
			t.Errorf("workerConns(%d, %d) = %d, want %d", c.maxConns, c.concurrency, got, c.want)
		}
	}
}

// The pool covers the slots this process really runs: interactive and shared
// ones, and only those of the queues it listens to.
func TestWorkerConnsCoverEverySlot(t *testing.T) {
	for name, c := range map[string]struct {
		queues map[string]int
		want   int32
	}{
		"all queues":    {map[string]int{queue.Critical: 6, queue.Campaigns: 3, queue.Default: 3}, 52},
		"only critical": {map[string]int{queue.Critical: 1}, 32},
		"no critical":   {map[string]int{queue.Campaigns: 1, queue.Bulk: 1}, 22},
	} {
		w := config.WorkerConfig{Concurrency: 20, InteractiveConcurrency: 30, Queues: c.queues}
		if got := workerConns(20, workersOptions(w).Slots()); got != c.want {
			t.Errorf("%s: %d connections, want %d", name, got, c.want)
		}
	}
}

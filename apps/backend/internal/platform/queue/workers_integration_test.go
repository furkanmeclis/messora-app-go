//go:build integration

package queue_test

import (
	"context"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

const (
	campaignSend = `{"message_id":"m","campaign_id":"c"}`
	replySend    = `{"message_id":"m"}`
	statusHook   = `{"event_id":"e","kind":"statuses"}`
)

// While one tenant's campaign holds every shared slot, its replies and
// customers' messages, and those of others, run at once.
func TestInteractiveWorkHasItsOwnSlots(t *testing.T) {
	rdb := testutil.Redis(t)
	client := queue.NewClient(rdb)
	defer client.Close()

	o := queue.WorkersOptions{ServerOptions: queue.ServerOptions{Concurrency: 2, ShutdownTimeout: time.Second, Logger: testutil.DiscardLogger(),
		Queues: map[string]int{queue.Critical: 6, queue.Campaigns: 3}}, Interactive: 4}
	release := make(chan struct{})
	busy, done := make(chan struct{}, 100), make(chan time.Time, 100)
	mux := asynq.NewServeMux()
	mux.Use(queue.TenantMiddleware, queue.NewLimiters(o, func(context.Context) float64 { return 0.5 }).Middleware)
	mux.HandleFunc("whatsapp:send", func(ctx context.Context, _ *asynq.Task) error {
		if q, _ := asynq.GetQueueName(ctx); q == queue.Campaigns {
			busy <- struct{}{}
			<-release
			return nil
		}
		done <- time.Now()
		return nil
	})
	srv := queue.NewWorkers(rdb, o)
	if err := srv.Start(mux); err != nil {
		t.Fatal(err)
	}
	defer srv.Shutdown()
	defer close(release)

	ctx, noisy, other := context.Background(), uuid.New(), uuid.New()
	enqueue := func(id uuid.UUID, payload string) {
		t.Helper()
		if err := queue.EnqueueFor(ctx, client, id, "whatsapp:send", []byte(payload)); err != nil {
			t.Fatal(err)
		}
	}
	for range 50 {
		enqueue(noisy, campaignSend)
	}
	select {
	case <-busy:
	case <-time.After(10 * time.Second):
		t.Fatal("the campaign did not start")
	}
	start := time.Now()
	enqueue(noisy, replySend)
	enqueue(other, replySend)
	for range 2 {
		select {
		case at := <-done:
			if d := at.Sub(start); d > 2*time.Second {
				t.Errorf("a reply waited %s behind the campaign", d)
			}
		case <-time.After(10 * time.Second):
			t.Fatal("a reply never ran")
		}
	}
}

// During a rolling deployment a worker of the previous release (one server
// for all queues) and a new one share the queues: every task runs exactly
// once, whoever takes it.
func TestOldAndNewWorkersShareTheQueues(t *testing.T) {
	rdb := testutil.Redis(t)
	client := queue.NewClient(rdb)
	defer client.Close()

	var mu sync.Mutex
	runs := map[string]int{}
	handler := func() asynq.Handler {
		return asynq.HandlerFunc(func(ctx context.Context, _ *asynq.Task) error {
			id, _ := asynq.GetTaskID(ctx)
			time.Sleep(5 * time.Millisecond)
			mu.Lock()
			runs[id]++
			mu.Unlock()
			return nil
		})
	}
	o := queue.ServerOptions{Concurrency: 4, ShutdownTimeout: 5 * time.Second, Logger: testutil.DiscardLogger(),
		Queues: map[string]int{queue.Critical: 6, queue.Campaigns: 3, queue.Default: 3}}
	old := queue.NewServer(rdb, o)
	if err := old.Start(handler()); err != nil {
		t.Fatal(err)
	}
	cur := queue.NewWorkers(rdb, queue.WorkersOptions{ServerOptions: o})
	if err := cur.Start(handler()); err != nil {
		t.Fatal(err)
	}
	defer cur.Shutdown()

	kinds := []struct{ typ, payload string }{
		{"whatsapp:send", replySend}, {"whatsapp:send", campaignSend}, {"whatsapp:webhook", statusHook},
		{"whatsapp:webhook", `{"event_id":"e"}`}, {"automation:run", `{"run_id":"r","reply":"yes"}`}, {"automation:run", `{"run_id":"r"}`},
	}
	const n = 600
	for i := range n {
		k := kinds[i%len(kinds)]
		if err := queue.Enqueue(context.Background(), client, k.typ, []byte(k.payload), asynq.TaskID(fmt.Sprint(i))); err != nil {
			t.Fatal(err)
		}
		if i == n/2 {
			old.Shutdown() // the old container goes while work is waiting
		}
	}
	deadline := time.Now().Add(30 * time.Second)
	for {
		mu.Lock()
		seen := len(runs)
		mu.Unlock()
		if seen == n {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("%d of %d tasks ran", seen, n)
		}
		time.Sleep(50 * time.Millisecond)
	}
	mu.Lock()
	defer mu.Unlock()
	for id, c := range runs {
		if c != 1 {
			t.Errorf("task %s ran %d times", id, c)
		}
	}
}

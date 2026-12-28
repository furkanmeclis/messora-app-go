package system

import (
	"slices"
	"testing"

	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
)

func TestWorkersOf(t *testing.T) {
	interactive := func(host string, pid int) *asynq.ServerInfo {
		return &asynq.ServerInfo{Host: host, PID: pid, Concurrency: 20, Queues: map[string]int{queue.Critical: 6}}
	}
	shared := func(host string, pid int) *asynq.ServerInfo {
		return &asynq.ServerInfo{Host: host, PID: pid, Concurrency: 20, Queues: map[string]int{queue.Campaigns: 3, queue.Default: 3}}
	}
	for name, c := range map[string]struct {
		servers     []*asynq.ServerInfo
		processes   int
		interactive int
		unserved    []string
		healthy     bool
	}{
		"none":                    {nil, 0, 0, []string{queue.Critical, queue.Campaigns}, false},
		"one process":             {[]*asynq.ServerInfo{interactive("a", 7), shared("a", 7)}, 1, 20, nil, true},
		"two containers, one pid": {[]*asynq.ServerInfo{interactive("a", 1), shared("a", 1), interactive("b", 1), shared("b", 1)}, 2, 40, nil, true},
		"split by queue":          {[]*asynq.ServerInfo{interactive("a", 1), shared("b", 1)}, 2, 20, nil, true},
		"nobody runs replies":     {[]*asynq.ServerInfo{shared("a", 1)}, 1, 0, []string{queue.Critical}, false},
		"nobody runs campaigns":   {[]*asynq.ServerInfo{interactive("a", 1)}, 1, 20, []string{queue.Campaigns}, false},
	} {
		d := workersOf(c.servers)
		if d.Servers != c.processes || d.Interactive != c.interactive || !slices.Equal(d.Unserved, c.unserved) || (d.err() == nil) != c.healthy {
			t.Errorf("%s: %+v, err %v", name, d, d.err())
		}
	}
}

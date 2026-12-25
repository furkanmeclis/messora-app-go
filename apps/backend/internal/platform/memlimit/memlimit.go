// Package memlimit tells the Go runtime how much memory its container has,
// so that the garbage collector works harder near the limit instead of the
// kernel ending the process.
package memlimit

import (
	"math"
	"os"
	"runtime/debug"
	"strconv"
	"strings"
)

// cgroupV2 is where a container sees its own memory limit.
const cgroupV2 = "/sys/fs/cgroup/memory.max"

// Apply sets the runtime's soft memory limit to 85 % of the container's.
// The rest is for memory the runtime does not count. GOMEMLIMIT, when set,
// wins; without a limit nothing changes.
func Apply() {
	if os.Getenv("GOMEMLIMIT") != "" {
		return
	}
	raw, err := os.ReadFile(cgroupV2)
	if err != nil {
		return
	}
	if limit, ok := parse(string(raw)); ok {
		debug.SetMemoryLimit(limit)
	}
}

// parse reads a memory.max file ("max" means unlimited).
func parse(raw string) (int64, bool) {
	n, err := strconv.ParseInt(strings.TrimSpace(raw), 10, 64)
	if err != nil || n <= 0 || n == math.MaxInt64 {
		return 0, false
	}
	return n / 100 * 85, true
}

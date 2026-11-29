package status

import (
	"bufio"
	"context"
	"crypto/tls"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
)

// Result is one probe run.
type Result struct {
	Level   Level
	Latency time.Duration
	// Value is the probe's measurement (days of a certificate, hours since
	// the last backup, pending tasks…), kept with the sample.
	Value  *float64
	Detail string
}

// Probe is one check of the monitor.
type Probe struct {
	Key string
	Run func(ctx context.Context) Result
}

func val(v float64) *float64 { return &v }

// truncate keeps details short (they are internal, but stored).
func truncate(s string) string {
	if len(s) > 500 {
		return s[:500]
	}
	return s
}

// CheckProbe turns a health check into a probe: an error fails it.
func CheckProbe(key string, c health.Check) Probe {
	return Probe{Key: key, Run: func(ctx context.Context) Result {
		start := time.Now()
		_, err := c(ctx)
		r := Result{Level: OK, Latency: time.Since(start)}
		if err != nil {
			r.Level, r.Detail = Fail, truncate(err.Error())
		}
		return r
	}}
}

// SlowHTTP is when an answer counts as degraded.
const SlowHTTP = 5 * time.Second

// HTTPProbe GETs url from the outside: a 5xx, a timeout or a connection
// error fails it, a slow answer degrades it. Any other status (a 404 of a
// webhook host, a redirect to sign-in) means the service answers.
func HTTPProbe(key, url string, client *http.Client) Probe {
	return Probe{Key: key, Run: func(ctx context.Context) Result {
		if url == "" {
			return Result{Level: Skip, Detail: "no address configured"}
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return Result{Level: Fail, Detail: truncate(err.Error())}
		}
		req.Header.Set("User-Agent", "Messora-Monitor/1")
		start := time.Now()
		res, err := client.Do(req) //nolint:gosec // the platform admin's own monitor targets
		lat := time.Since(start)
		if err != nil {
			return Result{Level: Fail, Latency: lat, Detail: truncate(err.Error())}
		}
		_ = res.Body.Close()
		r := Result{Level: OK, Latency: lat, Value: val(float64(res.StatusCode)), Detail: "HTTP " + strconv.Itoa(res.StatusCode)}
		switch {
		case res.StatusCode >= 500:
			r.Level = Fail
		case lat > SlowHTTP:
			r.Level, r.Detail = Warn, fmt.Sprintf("HTTP %d in %s", res.StatusCode, lat.Round(time.Millisecond))
		}
		return r
	}}
}

// SMTPProbe connects to the platform sender and expects its 220 greeting.
func SMTPProbe(addr func(ctx context.Context) (string, bool)) Probe {
	return Probe{Key: "smtp", Run: func(ctx context.Context) Result {
		a, ok := addr(ctx)
		if !ok {
			return Result{Level: Skip, Detail: "no platform sender configured"}
		}
		start := time.Now()
		var d net.Dialer
		conn, err := d.DialContext(ctx, "tcp", a)
		if err != nil {
			return Result{Level: Fail, Latency: time.Since(start), Detail: truncate(err.Error())}
		}
		defer conn.Close()
		if dl, ok := ctx.Deadline(); ok {
			_ = conn.SetDeadline(dl)
		}
		// Port 465 speaks TLS first.
		rw := net.Conn(conn)
		if strings.HasSuffix(a, ":465") {
			host, _, _ := net.SplitHostPort(a)
			tc := tls.Client(conn, &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12})
			if err := tc.HandshakeContext(ctx); err != nil {
				return Result{Level: Fail, Latency: time.Since(start), Detail: truncate(err.Error())}
			}
			rw = tc
		}
		line, err := bufio.NewReader(rw).ReadString('\n')
		lat := time.Since(start)
		if err != nil {
			return Result{Level: Fail, Latency: lat, Detail: truncate("no greeting: " + err.Error())}
		}
		_, _ = rw.Write([]byte("QUIT\r\n"))
		if !strings.HasPrefix(line, "220") {
			return Result{Level: Warn, Latency: lat, Detail: truncate("unexpected greeting: " + strings.TrimSpace(line))}
		}
		return Result{Level: OK, Latency: lat}
	}}
}

// CertProbe checks host's TLS certificate on port 443: invalid or expired
// fails, expiring within warnDays warns.
func CertProbe(host string, warnDays int, now func() time.Time) Probe {
	return Probe{Key: "cert:" + host, Run: func(ctx context.Context) Result {
		start := time.Now()
		d := tls.Dialer{Config: &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}}
		conn, err := d.DialContext(ctx, "tcp", net.JoinHostPort(host, "443"))
		lat := time.Since(start)
		if err != nil {
			return Result{Level: Fail, Latency: lat, Detail: truncate(err.Error())}
		}
		defer conn.Close()
		certs := conn.(*tls.Conn).ConnectionState().PeerCertificates
		if len(certs) == 0 {
			return Result{Level: Fail, Latency: lat, Detail: "no certificate"}
		}
		left := certs[0].NotAfter.Sub(now())
		days := left.Hours() / 24
		r := Result{Level: OK, Latency: lat, Value: val(days),
			Detail: fmt.Sprintf("expires %s (%d days)", certs[0].NotAfter.UTC().Format(time.DateOnly), int(days))}
		switch {
		case left <= 0:
			r.Level = Fail
		case days < float64(warnDays):
			r.Level = Warn
		}
		return r
	}}
}

// BackupProbe reads the backup sidecar's markers (deployments/backup:
// last-success and started hold Unix times): no marker means there is no
// backup here (skip); a last success older than staleHours fails.
func BackupProbe(dir string, staleHours int, now func() time.Time) Probe {
	return Probe{Key: "backup", Run: func(context.Context) Result {
		if dir == "" {
			return Result{Level: Skip, Detail: "no backup directory configured"}
		}
		read := func(name string) (time.Time, bool) {
			b, err := os.ReadFile(filepath.Join(dir, name)) // #nosec G304 -- fixed names in the configured directory
			if err != nil {
				return time.Time{}, false
			}
			n, err := strconv.ParseInt(strings.TrimSpace(string(b)), 10, 64)
			if err != nil {
				return time.Time{}, false
			}
			return time.Unix(n, 0), true
		}
		last, okLast := read("last-success")
		started, okStarted := read("started")
		limit := time.Duration(staleHours) * time.Hour
		switch {
		case okLast:
			age := now().Sub(last)
			r := Result{Level: OK, Value: val(age.Hours()), Detail: "last backup " + last.UTC().Format(time.RFC3339)}
			if age > limit {
				r.Level = Fail
			}
			return r
		case okStarted:
			// No backup yet: fine until the first one is overdue.
			if now().Sub(started) > limit {
				return Result{Level: Fail, Detail: "no successful backup since " + started.UTC().Format(time.RFC3339)}
			}
			return Result{Level: OK, Detail: "waiting for the first backup"}
		}
		return Result{Level: Skip, Detail: "no backup sidecar"}
	}}
}

// DiskProbe checks the free space of the file system holding path: below
// freePercent warns, below half of it fails.
func DiskProbe(path string, freePercent int) Probe {
	return Probe{Key: "disk", Run: func(context.Context) Result {
		if path == "" {
			return Result{Level: Skip, Detail: "no path configured"}
		}
		free, ok := freeSpace(path)
		if !ok {
			return Result{Level: Skip, Detail: "free space unknown here"}
		}
		r := Result{Level: OK, Value: val(free), Detail: fmt.Sprintf("%.1f%% free", free)}
		switch {
		case free < float64(freePercent)/2:
			r.Level = Fail
		case free < float64(freePercent):
			r.Level = Warn
		}
		return r
	}}
}

// BacklogProbe warns when a queue holds more than threshold pending tasks.
func BacklogProbe(pending func() (map[string]int, error), threshold int) Probe {
	return Probe{Key: "queue_backlog", Run: func(context.Context) Result {
		p, err := pending()
		if err != nil {
			return Result{Level: Fail, Detail: truncate(err.Error())}
		}
		names := make([]string, 0, len(p))
		for q := range p {
			names = append(names, q)
		}
		sort.Strings(names)
		top, worst := 0, ""
		var parts []string
		for _, q := range names {
			parts = append(parts, fmt.Sprintf("%s=%d", q, p[q]))
			if p[q] > top {
				top, worst = p[q], q
			}
		}
		r := Result{Level: OK, Value: val(float64(top)), Detail: "pending " + strings.Join(parts, " ")}
		if top > threshold {
			r.Level, r.Detail = Warn, fmt.Sprintf("%s has %d pending tasks (threshold %d)", worst, top, threshold)
		}
		return r
	}}
}

// SpikeProbe warns when the failed jobs grew by threshold or more within
// SpikeWindow; earlier returns the count of about SpikeWindow ago.
func SpikeProbe(total func() (int, error), earlier func(ctx context.Context) (float64, bool), threshold int) Probe {
	return Probe{Key: "failed_jobs", Run: func(ctx context.Context) Result {
		n, err := total()
		if err != nil {
			return Result{Level: Fail, Detail: truncate(err.Error())}
		}
		r := Result{Level: OK, Value: val(float64(n)), Detail: fmt.Sprintf("%d failed jobs", n)}
		if before, ok := earlier(ctx); ok && float64(n)-before >= float64(threshold) {
			r.Level = Warn
			r.Detail = fmt.Sprintf("%d new failed jobs in %s (%d in total)", n-int(before), SpikeWindow, n)
		}
		return r
	}}
}

// SpikeWindow is the failed jobs spike window.
const SpikeWindow = 15 * time.Minute

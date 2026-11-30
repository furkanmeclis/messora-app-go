package status

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

func TestStepHysteresis(t *testing.T) {
	th := Thresholds{Failure: 2, Recovery: 2}
	seq := []struct {
		raw  Level
		want Level
	}{
		{OK, OK}, {Fail, OK}, {OK, OK}, // a single failure never counts
		{Fail, OK}, {Fail, Fail}, // two in a row do
		{Warn, Warn},                                                 // while bad, the severity follows at once
		{Fail, Fail}, {OK, Fail}, {Fail, Fail}, {OK, Fail}, {OK, OK}, // recovery needs two good results in a row
		{Skip, Skip}, {Fail, OK}, {Fail, Fail},
	}
	st := ProbeState{Level: Unknown}
	for i, s := range seq {
		st = Step(st, s.raw, th)
		if st.Level != s.want {
			t.Fatalf("step %d (%s): level %s, want %s", i, s.raw, st.Level, s.want)
		}
	}
	// A threshold of 1 reacts at once, also for a new probe.
	if st := Step(ProbeState{Level: Unknown}, Fail, Thresholds{Failure: 1, Recovery: 1}); st.Level != Fail {
		t.Fatalf("threshold 1: %v", st)
	}
}

func TestDeriveAndPublic(t *testing.T) {
	d := Derive(map[string]Level{"postgres": OK, "redis": Fail, "centrifugo": Warn, "cert:app.example.com": Fail, "backup": Fail})
	want := map[string]State{"app": MajorOutage, "api": MajorOutage, "webhooks": PartialOutage, "realtime": PartialOutage,
		"email": Operational, "website": Operational}
	for k, v := range want {
		if d[k] != v {
			t.Errorf("%s: %s, want %s", k, d[k], v)
		}
	}
	pub, overall := Public(d, Overlay{Maintenance: map[string]bool{"app": true}, Floor: map[string]State{"email": Degraded}})
	if pub["app"] != Maintenance || pub["email"] != Degraded || overall != MajorOutage {
		t.Fatalf("public %v overall %s", pub, overall)
	}
	ok := Derive(map[string]Level{"postgres": OK})
	if _, overall := Public(ok, Overlay{Maintenance: map[string]bool{"website": true}}); overall != Maintenance {
		t.Fatalf("maintenance only: %s", overall)
	}
}

func TestNotableAndAlertFor(t *testing.T) {
	for _, c := range []struct {
		from, to Level
		want     bool
	}{{Unknown, Fail, false}, {OK, Warn, true}, {Warn, Fail, true}, {Fail, Warn, false}, {Fail, OK, true}, {OK, Skip, false}} {
		if got := notable(c.from, c.to); got != c.want {
			t.Errorf("%s→%s: %v", c.from, c.to, got)
		}
	}
	a := alertFor(Transition{Probe: "redis", From: OK, To: Fail, Detail: "refused"})
	if a.Kind != alerts.ComponentDown || a.Key != "probe:redis" || a.TitleTR != "Redis: çalışmıyor" {
		t.Fatalf("down: %+v", a)
	}
	a = alertFor(Transition{Probe: "cert:app.example.com", From: OK, To: Warn})
	if a.Kind != alerts.CertificateExpiring || a.Title != "Certificate of app.example.com: needs attention" {
		t.Fatalf("cert: %+v", a)
	}
	a = alertFor(Transition{Probe: "backup", From: Fail, To: OK})
	if a.Kind != alerts.ComponentRecovered || !a.Recovered || a.Key != "probe:backup:recovered" {
		t.Fatalf("recovered: %+v", a)
	}
}

func TestIncidentTitle(t *testing.T) {
	tr, en := incidentTitle([]string{"api", "app", "email"}, PartialOutage)
	if tr != "Panel, API ve E-posta: kısmi kesinti" || en != "Panel, API and E-mail: partial outage" {
		t.Fatalf("%q / %q", tr, en)
	}
}

func TestHTTPProbe(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		code, _ := strconv.Atoi(r.URL.Query().Get("code"))
		w.WriteHeader(code)
	}))
	defer srv.Close()
	ctx := context.Background()
	for code, want := range map[int]Level{200: OK, 404: OK, 302: OK, 503: Fail} {
		if r := HTTPProbe("http_app", srv.URL+"?code="+strconv.Itoa(code), srv.Client()).Run(ctx); r.Level != want {
			t.Errorf("HTTP %d: %s (%s)", code, r.Level, r.Detail)
		}
	}
	if r := HTTPProbe("http_app", "", srv.Client()).Run(ctx); r.Level != Skip {
		t.Fatalf("no address: %v", r)
	}
	if r := HTTPProbe("http_app", "http://127.0.0.1:1/", srv.Client()).Run(ctx); r.Level != Fail {
		t.Fatalf("refused: %v", r)
	}
}

func TestBackupDiskBacklogSpike(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	clock := func() time.Time { return now }
	dir := t.TempDir()
	if r := BackupProbe(dir, 26, clock).Run(context.Background()); r.Level != Skip {
		t.Fatalf("no sidecar: %v", r)
	}
	write := func(name string, at time.Time) {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(strconv.FormatInt(at.Unix(), 10)+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write("started", now.Add(-time.Hour))
	if r := BackupProbe(dir, 26, clock).Run(context.Background()); r.Level != OK {
		t.Fatalf("waiting for the first: %v", r)
	}
	write("last-success", now.Add(-27*time.Hour))
	if r := BackupProbe(dir, 26, clock).Run(context.Background()); r.Level != Fail {
		t.Fatalf("stale: %v", r)
	}
	write("last-success", now.Add(-2*time.Hour))
	if r := BackupProbe(dir, 26, clock).Run(context.Background()); r.Level != OK {
		t.Fatalf("fresh: %v", r)
	}
	if r := DiskProbe(dir, 1).Run(context.Background()); r.Level == Fail {
		t.Fatalf("disk: %v", r)
	}
	pending := func() (map[string]int, error) { return map[string]int{"critical": 5, "bulk": 2000}, nil }
	if r := BacklogProbe(pending, 1000).Run(context.Background()); r.Level != Warn || r.Detail == "" {
		t.Fatalf("backlog: %v", r)
	}
	total := func() (int, error) { return 50, nil }
	before := func(context.Context) (float64, bool) { return 10, true }
	if r := SpikeProbe(total, before, 20).Run(context.Background()); r.Level != Warn {
		t.Fatalf("spike: %v", r)
	}
	if r := SpikeProbe(total, before, 100).Run(context.Background()); r.Level != OK {
		t.Fatalf("no spike: %v", r)
	}
}

func TestDefaultsOnlyForHTTPS(t *testing.T) {
	svc := New(nil, nil)
	m := NewMonitor(svc, Deps{}, tenant.NewHosts("https://app.messora.tech", "messora.tech"), nil, nil)
	d := m.Defaults()
	if d.APIURL != "https://app.messora.tech/api/v1/status" || d.WebsiteURL != "https://messora.tech/" || len(d.CertHosts) != 5 {
		t.Fatalf("defaults: %+v", d)
	}
	local := NewMonitor(svc, Deps{}, tenant.NewHosts("http://localhost:8090", "messora.localhost"), nil, nil)
	if d := local.Defaults(); d.AppURL != "" || len(d.CertHosts) != 0 {
		t.Fatalf("http stack checks the outside: %+v", d)
	}
}

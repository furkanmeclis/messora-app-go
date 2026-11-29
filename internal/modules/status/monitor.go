package status

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// TypeMonitor is the monitor's platform task (every minute, no tenant).
const TypeMonitor = queue.TypeStatusMonitor

// Retention of the monitor's tables.
const (
	SampleRetention = 14 * 24 * time.Hour
	DailyRetention  = 400 * 24 * time.Hour
)

// ProbeTimeout bounds one probe.
const ProbeTimeout = 10 * time.Second

// Deps are the installation's own components the monitor checks; a nil
// check is skipped.
type Deps struct {
	Postgres, Redis, Storage, Worker, Scheduler, Centrifugo health.Check
	// Pending is each queue's pending tasks; FailedJobs every company's
	// failed jobs (the dead letter).
	Pending    func() (map[string]int, error)
	FailedJobs func() (int, error)
	// SMTP is the platform sender's host:port (false: none configured).
	SMTP func(ctx context.Context) (string, bool)
	// BackupDir holds the backup sidecar's markers; DiskPath is the file
	// system whose free space is watched. Empty skips them.
	BackupDir, DiskPath string
	// HTTP is the client of the outside checks (redirects not followed).
	HTTP *http.Client
}

// Monitor runs the probes and keeps the status page's data.
type Monitor struct {
	svc    *Service
	pool   *pgxpool.Pool
	deps   Deps
	hosts  tenant.Hosts
	alerts alerts.Raiser
	log    *slog.Logger
	// probes replaces the probe list (tests).
	probes func(alerts.Monitor) []Probe
	// Maintenance runs after each run (retention of other tables).
	maintenance []func(context.Context) error
}

// NewMonitor returns the monitor.
func NewMonitor(svc *Service, deps Deps, hosts tenant.Hosts, raiser alerts.Raiser, log *slog.Logger) *Monitor {
	if deps.HTTP == nil {
		deps.HTTP = &http.Client{Timeout: ProbeTimeout, CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		}}
	}
	if log == nil {
		log = slog.Default()
	}
	return &Monitor{svc: svc, pool: svc.pool, deps: deps, hosts: hosts, alerts: raiser, log: log}
}

// SetProbes replaces the probes (tests).
func (m *Monitor) SetProbes(fn func(alerts.Monitor) []Probe) { m.probes = fn }

// AddMaintenance runs fn after every run (errors are logged).
func (m *Monitor) AddMaintenance(fn func(context.Context) error) {
	m.maintenance = append(m.maintenance, fn)
}

// Defaults are the outside targets derived from the installation's
// addresses: only with https (a real deployment); a local or test stack
// on http checks nothing from the outside unless the admin sets targets.
func (m *Monitor) Defaults() alerts.Monitor {
	h := m.hosts
	if h.Base == "" || !h.Secure() {
		return alerts.Monitor{}
	}
	base := h.Base
	return alerts.Monitor{
		AppURL:     h.SharedURL() + "/api/health",
		AdminURL:   h.AdminURL() + "/login",
		APIURL:     h.SharedURL() + "/api/v1/status",
		HooksURL:   "https://hooks." + base + "/webhooks/meta",
		WebsiteURL: "https://" + base + "/",
		CertHosts:  []string{base, h.SharedHost(), h.Admin(), "hooks." + base, "status." + base},
	}
}

func or(v, d string) string {
	if v != "" {
		return v
	}
	return d
}

// Probes is the probe list for the settings.
func (m *Monitor) Probes(set alerts.Monitor) []Probe {
	if m.probes != nil {
		return m.probes(set)
	}
	d := m.Defaults()
	now := m.svc.now
	var out []Probe
	add := func(key string, c health.Check) {
		if c != nil {
			out = append(out, CheckProbe(key, c))
		}
	}
	add("postgres", m.deps.Postgres)
	add("redis", m.deps.Redis)
	add("storage", m.deps.Storage)
	add("worker", m.deps.Worker)
	add("scheduler", m.deps.Scheduler)
	add("centrifugo", m.deps.Centrifugo)
	if m.deps.SMTP != nil {
		out = append(out, SMTPProbe(m.deps.SMTP))
	}
	if m.deps.Pending != nil {
		out = append(out, BacklogProbe(m.deps.Pending, set.QueueBacklog))
	}
	if m.deps.FailedJobs != nil {
		out = append(out, SpikeProbe(m.deps.FailedJobs, m.failedJobsBefore, set.FailedJobsSpike))
	}
	out = append(out,
		HTTPProbe("http_app", or(set.AppURL, d.AppURL), m.deps.HTTP),
		HTTPProbe("http_admin", or(set.AdminURL, d.AdminURL), m.deps.HTTP),
		HTTPProbe("http_api", or(set.APIURL, d.APIURL), m.deps.HTTP),
		HTTPProbe("http_hooks", or(set.HooksURL, d.HooksURL), m.deps.HTTP),
		HTTPProbe("http_website", or(set.WebsiteURL, d.WebsiteURL), m.deps.HTTP),
		BackupProbe(m.deps.BackupDir, set.BackupStaleHours, now),
		DiskProbe(m.deps.DiskPath, set.DiskFreePercent))
	certs := set.CertHosts
	if len(certs) == 0 {
		certs = d.CertHosts
	}
	for _, h := range certs {
		out = append(out, CertProbe(h, set.CertWarnDays, now))
	}
	return out
}

// failedJobsBefore is the failed jobs count of about SpikeWindow ago.
func (m *Monitor) failedJobsBefore(ctx context.Context) (float64, bool) {
	var v *float64
	err := m.pool.QueryRow(sys(ctx), `SELECT value FROM status_samples WHERE probe = 'failed_jobs' AND at <= $1
		ORDER BY at DESC LIMIT 1`, m.svc.now().Add(-SpikeWindow)).Scan(&v)
	if err != nil || v == nil {
		return 0, false
	}
	return *v, true
}

// Transition is a probe whose effective level changed.
type Transition struct {
	Probe    string
	From, To Level
	Since    time.Time // when From began
	Detail   string
	Latency  time.Duration
}

// Report is what one run did.
type Report struct {
	Skipped     bool // another run held the lock
	Levels      map[string]Level
	States      map[string]State
	Transitions []Transition
	Alerts      []alerts.Event
}

type probeRow struct {
	state     ProbeState
	changedAt time.Time
}

// monitorLock keeps runs from overlapping.
const monitorLock = `SELECT pg_try_advisory_xact_lock(hashtextextended('status:monitor', 0))`

// Run checks everything once, records it and raises the alerts.
func (m *Monitor) Run(ctx context.Context) (Report, error) {
	ctx = sys(ctx)
	set, err := alerts.Load(ctx, m.pool)
	if err != nil {
		return Report{}, err
	}
	mon := set.Monitor
	results := runAll(ctx, m.Probes(mon))
	now := m.svc.now()
	th := Thresholds{Failure: mon.FailureThreshold, Recovery: mon.RecoveryThreshold}
	rep := Report{Levels: map[string]Level{}}
	err = database.InTx(ctx, m.pool, func(tx pgx.Tx) error {
		var locked bool
		if err := tx.QueryRow(ctx, monitorLock).Scan(&locked); err != nil {
			return err
		}
		if !locked {
			rep.Skipped = true
			return nil
		}
		prev, err := loadProbes(ctx, tx)
		if err != nil {
			return err
		}
		keys := make([]string, 0, len(results))
		for key, r := range results {
			keys = append(keys, key)
			p, ok := prev[key]
			if !ok {
				p = probeRow{state: ProbeState{Level: Unknown}, changedAt: now}
			}
			st := Step(p.state, r.Level, th)
			changedAt := p.changedAt
			if st.Level != p.state.Level {
				changedAt = now
				if notable(p.state.Level, st.Level) {
					rep.Transitions = append(rep.Transitions, Transition{Probe: key, From: p.state.Level, To: st.Level,
						Since: p.changedAt, Detail: r.Detail, Latency: r.Latency})
				}
			}
			rep.Levels[key] = st.Level
			var lat *int32
			if r.Latency > 0 {
				ms := int32(min(r.Latency.Milliseconds(), 1<<30)) //nolint:gosec // bounded
				lat = &ms
			}
			if _, err := tx.Exec(ctx, `INSERT INTO status_probes (key, level, raw_level, streak, latency_ms, value, detail, last_checked_at, changed_at)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
				ON CONFLICT (key) DO UPDATE SET level = EXCLUDED.level, raw_level = EXCLUDED.raw_level, streak = EXCLUDED.streak,
				  latency_ms = EXCLUDED.latency_ms, value = EXCLUDED.value, detail = EXCLUDED.detail,
				  last_checked_at = EXCLUDED.last_checked_at, changed_at = EXCLUDED.changed_at`,
				key, st.Level, r.Level, st.Streak, lat, r.Value, truncate(r.Detail), now, changedAt); err != nil {
				return err
			}
			if r.Level != Skip {
				if _, err := tx.Exec(ctx, `INSERT INTO status_samples (probe, at, level, latency_ms, value) VALUES ($1, $2, $3, $4, $5)
					ON CONFLICT DO NOTHING`, key, now, r.Level, lat, r.Value); err != nil {
					return err
				}
			}
		}
		// Probes no longer configured (a removed certificate host).
		if _, err := tx.Exec(ctx, `DELETE FROM status_probes WHERE NOT (key = ANY($1))`, keys); err != nil {
			return err
		}
		rep.States = Derive(rep.Levels)
		for _, c := range Components {
			if _, err := tx.Exec(ctx, `UPDATE status_components SET state = $2, updated_at = $3,
				changed_at = CASE WHEN state = $2 THEN changed_at ELSE $3 END WHERE key = $1`, c.Key, rep.States[c.Key], now); err != nil {
				return err
			}
		}
		if err := advanceMaintenance(ctx, tx, now); err != nil {
			return err
		}
		if err := autoIncident(ctx, tx, rep.States, now); err != nil {
			return err
		}
		o, err := overlay(ctx, tx, now)
		if err != nil {
			return err
		}
		public, _ := Public(rep.States, o)
		return countDay(ctx, tx, public, now)
	})
	if err != nil {
		return rep, err
	}
	m.svc.Invalidate()
	if rep.Skipped {
		return rep, nil
	}
	for _, t := range rep.Transitions {
		if m.alerts == nil {
			break
		}
		ev, err := m.alerts.Raise(ctx, alertFor(t))
		if err != nil {
			m.log.ErrorContext(ctx, "raise alert", "probe", t.Probe, "err", err)
			continue
		}
		rep.Alerts = append(rep.Alerts, ev)
	}
	m.prune(ctx, now)
	return rep, nil
}

func (m *Monitor) prune(ctx context.Context, now time.Time) {
	if _, err := m.pool.Exec(ctx, `DELETE FROM status_samples WHERE at < $1`, now.Add(-SampleRetention)); err != nil {
		m.log.WarnContext(ctx, "prune status samples", "err", err)
	}
	if _, err := m.pool.Exec(ctx, `DELETE FROM status_daily WHERE day < $1`, now.Add(-DailyRetention)); err != nil {
		m.log.WarnContext(ctx, "prune status days", "err", err)
	}
	for _, fn := range m.maintenance {
		if err := fn(ctx); err != nil {
			m.log.WarnContext(ctx, "monitor maintenance", "err", err)
		}
	}
}

// runAll runs every probe in parallel, each within ProbeTimeout.
func runAll(ctx context.Context, probes []Probe) map[string]Result {
	out := make(map[string]Result, len(probes))
	var mu sync.Mutex
	var wg sync.WaitGroup
	for _, p := range probes {
		wg.Go(func() {
			pctx, cancel := context.WithTimeout(ctx, ProbeTimeout)
			defer cancel()
			r := safeRun(pctx, p)
			mu.Lock()
			out[p.Key] = r
			mu.Unlock()
		})
	}
	wg.Wait()
	return out
}

func safeRun(ctx context.Context, p Probe) (r Result) {
	defer func() {
		if v := recover(); v != nil {
			r = Result{Level: Fail, Detail: fmt.Sprintf("probe panicked: %v", v)}
		}
	}()
	return p.Run(ctx)
}

func loadProbes(ctx context.Context, tx pgx.Tx) (map[string]probeRow, error) {
	rows, err := tx.Query(ctx, `SELECT key, level, streak, changed_at FROM status_probes FOR UPDATE`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]probeRow{}
	for rows.Next() {
		var k, lvl string
		var p probeRow
		if err := rows.Scan(&k, &lvl, &p.state.Streak, &p.changedAt); err != nil {
			return nil, err
		}
		p.state.Level = Level(lvl)
		out[k] = p
	}
	return out, rows.Err()
}

// notable transitions alert: turning bad, getting worse, recovering. The
// first result of a probe and skips never do.
func notable(from, to Level) bool {
	switch {
	case from == Unknown || from == Skip || to == Skip || to == Unknown:
		return false
	case from == OK:
		return to.bad()
	case to == OK:
		return true
	default:
		return from == Warn && to == Fail
	}
}

// countDay adds this run to each component's day (UTC).
func countDay(ctx context.Context, tx pgx.Tx, public map[string]State, now time.Time) error {
	day := now.UTC().Format(time.DateOnly)
	for _, c := range Components {
		st := public[c.Key]
		deg, down, mnt := 0, 0, 0
		switch st {
		case Degraded:
			deg = 1
		case PartialOutage, MajorOutage:
			down = 1
		case Maintenance:
			mnt = 1
		}
		if _, err := tx.Exec(ctx, `INSERT INTO status_daily AS d (component, day, samples, degraded, down, maintenance, worst)
			VALUES ($1, $2, 1, $3, $4, $5, $6)
			ON CONFLICT (component, day) DO UPDATE SET samples = d.samples + 1, degraded = d.degraded + EXCLUDED.degraded,
			  down = d.down + EXCLUDED.down, maintenance = d.maintenance + EXCLUDED.maintenance,
			  worst = CASE WHEN `+rankSQL("EXCLUDED.worst")+` > `+rankSQL("d.worst")+` THEN EXCLUDED.worst ELSE d.worst END`,
			c.Key, day, deg, down, mnt, st); err != nil {
			return err
		}
	}
	return nil
}

func rankSQL(col string) string {
	return `(CASE ` + col + ` WHEN 'maintenance' THEN 1 WHEN 'degraded' THEN 2 WHEN 'partial_outage' THEN 3 WHEN 'major_outage' THEN 4 ELSE 0 END)`
}

// Automatic incident texts.
const (
	autoInvestigatingTR = "Bir sorun tespit ettik ve inceliyoruz."
	autoInvestigatingEN = "We detected an issue and are investigating."
	autoResolvedTR      = "Sorun giderildi; etkilenen hizmetler normal çalışıyor."
	autoResolvedEN      = "The issue is resolved; the affected services are operating normally."
	maintStartedTR      = "Planlı bakım başladı."
	maintStartedEN      = "The scheduled maintenance has started."
	maintCompletedTR    = "Planlı bakım tamamlandı."
	maintCompletedEN    = "The scheduled maintenance is complete."
)

// autoIncident opens a draft incident when a component stops being
// operational, widens it while more break, and resolves it when every
// component recovered. Admins publish and edit it.
func autoIncident(ctx context.Context, tx pgx.Tx, states map[string]State, now time.Time) error {
	var bad []string
	worst := Operational
	for _, c := range Components {
		if s := states[c.Key]; s != Operational {
			bad = append(bad, c.Key)
			worst = Worse(worst, s)
		}
	}
	var id uuid.UUID
	var comps []string
	var imp string
	var published bool
	err := tx.QueryRow(ctx, `SELECT id, components, impact, published FROM status_incidents
		WHERE auto AND kind = 'incident' AND resolved_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE`).
		Scan(&id, &comps, &imp, &published)
	open := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	switch {
	case len(bad) > 0 && !open:
		tr, en := incidentTitle(bad, worst)
		if err := tx.QueryRow(ctx, `INSERT INTO status_incidents (kind, status, impact, title_tr, title_en, components, auto,
			starts_at, created_at, updated_at) VALUES ('incident', 'investigating', $1, $2, $3, $4, true, $5, $5, $5) RETURNING id`,
			string(worst), tr, en, bad, now).Scan(&id); err != nil {
			return err
		}
		return addUpdate(ctx, tx, id, "investigating", autoInvestigatingTR, autoInvestigatingEN, now)
	case len(bad) > 0:
		union := slices.Clone(comps)
		for _, k := range bad {
			if !slices.Contains(union, k) {
				union = append(union, k)
			}
		}
		newImp := Worse(State(imp), worst)
		if len(union) == len(comps) && string(newImp) == imp {
			return nil
		}
		if published { // the admin's wording stays
			_, err := tx.Exec(ctx, `UPDATE status_incidents SET components = $2, impact = $3, updated_at = $4 WHERE id = $1`,
				id, union, string(newImp), now)
			return err
		}
		tr, en := incidentTitle(union, newImp)
		_, err := tx.Exec(ctx, `UPDATE status_incidents SET components = $2, impact = $3, title_tr = $4, title_en = $5,
			updated_at = $6 WHERE id = $1`, id, union, string(newImp), tr, en, now)
		return err
	case open:
		if _, err := tx.Exec(ctx, `UPDATE status_incidents SET status = 'resolved', resolved_at = $2, updated_at = $2 WHERE id = $1`,
			id, now); err != nil {
			return err
		}
		return addUpdate(ctx, tx, id, "resolved", autoResolvedTR, autoResolvedEN, now)
	}
	return nil
}

func addUpdate(ctx context.Context, tx pgx.Tx, id uuid.UUID, st, tr, en string, now time.Time) error {
	_, err := tx.Exec(ctx, `INSERT INTO status_incident_updates (incident_id, status, body_tr, body_en, created_at)
		VALUES ($1, $2, $3, $4, $5)`, id, st, tr, en, now)
	return err
}

// advanceMaintenance starts scheduled maintenance windows that began and
// completes those past their planned end.
func advanceMaintenance(ctx context.Context, tx pgx.Tx, now time.Time) error {
	steps := []struct{ sql, st, tr, en string }{
		{`UPDATE status_incidents SET status = 'in_progress', updated_at = $1
			WHERE kind = 'maintenance' AND status = 'scheduled' AND starts_at <= $1 AND (ends_at IS NULL OR ends_at > $1) RETURNING id`,
			"in_progress", maintStartedTR, maintStartedEN},
		{`UPDATE status_incidents SET status = 'completed', resolved_at = $1, updated_at = $1
			WHERE kind = 'maintenance' AND status IN ('scheduled', 'in_progress') AND ends_at IS NOT NULL AND ends_at <= $1 RETURNING id`,
			"completed", maintCompletedTR, maintCompletedEN},
	}
	for _, s := range steps {
		rows, err := tx.Query(ctx, s.sql, now)
		if err != nil {
			return err
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
		if err != nil {
			return err
		}
		for _, id := range ids {
			if err := addUpdate(ctx, tx, id, s.st, s.tr, s.en, now); err != nil {
				return err
			}
		}
	}
	return nil
}

// probeLabels name the probes in alerts ([English, Turkish]).
var probeLabels = map[string][2]string{
	"postgres":      {"PostgreSQL", "PostgreSQL"},
	"redis":         {"Redis", "Redis"},
	"storage":       {"Object storage", "Dosya deposu"},
	"worker":        {"Background worker", "Arka plan işçisi"},
	"scheduler":     {"Scheduler", "Zamanlayıcı"},
	"centrifugo":    {"Realtime (Centrifugo)", "Gerçek zamanlı (Centrifugo)"},
	"smtp":          {"E-mail sender (SMTP)", "E-posta göndericisi (SMTP)"},
	"queue_backlog": {"Queue backlog", "Kuyruk birikmesi"},
	"failed_jobs":   {"Failed jobs", "Başarısız işler"},
	"http_app":      {"Panel (from outside)", "Panel (dışarıdan)"},
	"http_admin":    {"Admin panel (from outside)", "Yönetici paneli (dışarıdan)"},
	"http_api":      {"API (from outside)", "API (dışarıdan)"},
	"http_hooks":    {"Webhook host (from outside)", "Webhook adresi (dışarıdan)"},
	"http_website":  {"Website (from outside)", "Web sitesi (dışarıdan)"},
	"backup":        {"Database backup", "Veritabanı yedeği"},
	"disk":          {"Disk space", "Disk alanı"},
}

func probeLabel(key string) (string, string) {
	if host, ok := strings.CutPrefix(key, "cert:"); ok {
		return "Certificate of " + host, host + " sertifikası"
	}
	if l, ok := probeLabels[key]; ok {
		return l[0], l[1]
	}
	return key, key
}

// alertFor turns a transition into an alert.
func alertFor(t Transition) alerts.Alert {
	en, tr := probeLabel(t.Probe)
	fields := []alerts.Field{{Label: "Check", LabelTR: "Kontrol", Value: t.Probe, Mono: true},
		{Label: "Detail", LabelTR: "Ayrıntı", Value: t.Detail, Mono: true}}
	var affectedEN, affectedTR []string
	for _, im := range impacts[probeFamily(t.Probe)] {
		c, _ := component(im.component)
		affectedEN, affectedTR = append(affectedEN, c.NameEN), append(affectedTR, c.NameTR)
	}
	if len(affectedEN) > 0 {
		fields = append(fields, alerts.Field{Label: "Status page", LabelTR: "Durum sayfası",
			Value: strings.Join(affectedEN, ", "), ValueTR: strings.Join(affectedTR, ", ")})
	}
	if t.Latency > 0 {
		fields = append(fields, alerts.Field{Label: "Response time", LabelTR: "Yanıt süresi", Value: t.Latency.Round(time.Millisecond).String()})
	}
	a := alerts.Alert{Key: "probe:" + t.Probe, Fields: fields, PanelPath: "/system"}
	if t.To == OK {
		a.Kind, a.Recovered, a.Since = alerts.ComponentRecovered, true, t.Since
		a.Key += ":recovered"
		a.Title, a.TitleTR = en+": recovered", tr+": düzeldi"
		return a
	}
	switch fam := probeFamily(t.Probe); fam {
	case "cert":
		a.Kind = alerts.CertificateExpiring
	case "backup":
		a.Kind = alerts.BackupStale
	case "disk":
		a.Kind = alerts.DiskLow
	case "queue_backlog":
		a.Kind = alerts.QueueBacklog
	case "failed_jobs":
		a.Kind = alerts.FailedJobsSpike
	default:
		a.Kind = alerts.ComponentDegraded
		if t.To == Fail {
			a.Kind = alerts.ComponentDown
		}
	}
	if t.To == Fail {
		a.Title, a.TitleTR = en+": failing", tr+": çalışmıyor"
	} else {
		a.Title, a.TitleTR = en+": needs attention", tr+": dikkat gerekiyor"
	}
	return a
}

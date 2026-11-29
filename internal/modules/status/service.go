package status

import (
	"context"
	"log/slog"
	"slices"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Service reads and edits the status page's data: the public status and
// history, the incidents, and the monitor's probes for the platform admin.
type Service struct {
	pool *pgxpool.Pool
	log  *slog.Logger
	now  func() time.Time

	// The public documents are cached briefly (CacheTTL) per process; the
	// admin panel's edits invalidate them at once.
	mu      sync.Mutex
	ttl     time.Duration
	current *cached[api.PublicStatus]
	history *cached[api.PublicStatusHistory]
}

type cached[T any] struct {
	at time.Time
	v  T
}

// CacheTTL is how long a process reuses a public document it built.
const CacheTTL = 10 * time.Second

// New returns the service.
func New(pool *pgxpool.Pool, log *slog.Logger) *Service {
	if log == nil {
		log = slog.Default()
	}
	return &Service{pool: pool, log: log, now: time.Now, ttl: CacheTTL}
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// SetCacheTTL changes the public documents' cache lifetime (0: none).
func (s *Service) SetCacheTTL(d time.Duration) { s.mu.Lock(); s.ttl = d; s.mu.Unlock() }

// Invalidate drops the cached public documents.
func (s *Service) Invalidate() { s.mu.Lock(); s.current, s.history = nil, nil; s.mu.Unlock() }

func sys(ctx context.Context) context.Context { return tenant.System(ctx) }

// incident is a status_incidents row with its updates.
type incident struct {
	ID         uuid.UUID
	Kind       string
	Status     string
	Impact     string
	TitleTR    string
	TitleEN    string
	Components []string
	Published  bool
	Auto       bool
	StartsAt   time.Time
	EndsAt     *time.Time
	ResolvedAt *time.Time
	CreatedAt  time.Time
	UpdatedAt  time.Time
	Updates    []update
}

type update struct {
	Status    string
	BodyTR    string
	BodyEN    string
	CreatedAt time.Time
}

const incidentCols = `id, kind, status, impact, title_tr, title_en, components, published, auto, starts_at, ends_at, resolved_at, created_at, updated_at`

type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// incidents loads the incidents matching where (with args) and their
// updates, newest update first.
func incidents(ctx context.Context, q querier, where string, args ...any) ([]incident, error) {
	rows, err := q.Query(ctx, `SELECT `+incidentCols+` FROM status_incidents WHERE `+where, args...)
	if err != nil {
		return nil, err
	}
	out, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (incident, error) {
		var i incident
		err := r.Scan(&i.ID, &i.Kind, &i.Status, &i.Impact, &i.TitleTR, &i.TitleEN, &i.Components, &i.Published, &i.Auto,
			&i.StartsAt, &i.EndsAt, &i.ResolvedAt, &i.CreatedAt, &i.UpdatedAt)
		return i, err
	})
	if err != nil || len(out) == 0 {
		return out, err
	}
	ids := make([]uuid.UUID, len(out))
	for i, inc := range out {
		ids[i] = inc.ID
	}
	urows, err := q.Query(ctx, `SELECT incident_id, status, body_tr, body_en, created_at FROM status_incident_updates
		WHERE incident_id = ANY($1) ORDER BY created_at DESC, id DESC`, ids)
	if err != nil {
		return nil, err
	}
	defer urows.Close()
	byID := map[uuid.UUID][]update{}
	for urows.Next() {
		var id uuid.UUID
		var u update
		if err := urows.Scan(&id, &u.Status, &u.BodyTR, &u.BodyEN, &u.CreatedAt); err != nil {
			return nil, err
		}
		byID[id] = append(byID[id], u)
	}
	for i := range out {
		out[i].Updates = byID[out[i].ID]
	}
	return out, urows.Err()
}

func (i incident) public() api.PublicStatusIncident {
	comps := make([]api.StatusComponentKey, 0, len(i.Components))
	for _, k := range ComponentKeys() { // display order
		if slices.Contains(i.Components, k) {
			comps = append(comps, api.StatusComponentKey(k))
		}
	}
	out := api.PublicStatusIncident{Id: i.ID, Kind: api.StatusIncidentKind(i.Kind), Status: api.StatusIncidentStatus(i.Status),
		Impact: api.StatusIncidentImpact(i.Impact), Title: api.StatusTitle{Tr: i.TitleTR, En: i.TitleEN}, Components: comps,
		StartsAt: i.StartsAt.UTC(), EndsAt: utc(i.EndsAt), ResolvedAt: utc(i.ResolvedAt), UpdatedAt: i.UpdatedAt.UTC(),
		Updates: make([]api.PublicStatusIncidentUpdate, len(i.Updates))}
	for n, u := range i.Updates {
		out.Updates[n] = api.PublicStatusIncidentUpdate{Status: api.StatusIncidentStatus(u.Status),
			Body: api.StatusText{Tr: u.BodyTR, En: u.BodyEN}, CreatedAt: u.CreatedAt.UTC()}
	}
	return out
}

func (i incident) admin() api.StatusIncident {
	p := i.public()
	return api.StatusIncident{Id: p.Id, Kind: p.Kind, Status: p.Status, Impact: p.Impact, Title: p.Title, Components: p.Components,
		StartsAt: p.StartsAt, EndsAt: p.EndsAt, ResolvedAt: p.ResolvedAt, UpdatedAt: p.UpdatedAt, Updates: p.Updates,
		Published: i.Published, Auto: i.Auto, CreatedAt: i.CreatedAt.UTC()}
}

func utc(t *time.Time) *time.Time {
	if t == nil {
		return nil
	}
	u := t.UTC()
	return &u
}

// overlay reads what published incidents and maintenance windows add at
// now.
func overlay(ctx context.Context, q querier, now time.Time) (Overlay, error) {
	o := Overlay{Maintenance: map[string]bool{}, Floor: map[string]State{}}
	rows, err := q.Query(ctx, `SELECT kind, impact, components FROM status_incidents
		WHERE published AND resolved_at IS NULL AND status <> 'completed' AND starts_at <= $1
		  AND (ends_at IS NULL OR ends_at > $1 OR kind = 'incident')`, now)
	if err != nil {
		return o, err
	}
	defer rows.Close()
	for rows.Next() {
		var kind, imp string
		var comps []string
		if err := rows.Scan(&kind, &imp, &comps); err != nil {
			return o, err
		}
		for _, c := range comps {
			if kind == "maintenance" {
				o.Maintenance[c] = true
			} else {
				o.Floor[c] = Worse(o.Floor[c], State(imp))
			}
		}
	}
	return o, rows.Err()
}

// Current builds the public status (cached for CacheTTL).
func (s *Service) Current(ctx context.Context) (api.PublicStatus, error) {
	s.mu.Lock()
	if c := s.current; c != nil && s.ttl > 0 && s.now().Sub(c.at) < s.ttl {
		s.mu.Unlock()
		return c.v, nil
	}
	s.mu.Unlock()
	v, err := s.build(ctx)
	if err != nil {
		return v, err
	}
	s.mu.Lock()
	s.current = &cached[api.PublicStatus]{at: s.now(), v: v}
	s.mu.Unlock()
	return v, nil
}

func (s *Service) build(ctx context.Context) (api.PublicStatus, error) {
	ctx = sys(ctx)
	now := s.now()
	derived := map[string]State{}
	var updated *time.Time
	rows, err := s.pool.Query(ctx, `SELECT key, state, updated_at FROM status_components`)
	if err != nil {
		return api.PublicStatus{}, err
	}
	for rows.Next() {
		var k, st string
		var at time.Time
		if err := rows.Scan(&k, &st, &at); err != nil {
			rows.Close()
			return api.PublicStatus{}, err
		}
		derived[k] = State(st)
		if updated == nil || at.After(*updated) {
			updated = &at
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return api.PublicStatus{}, err
	}
	o, err := overlay(ctx, s.pool, now)
	if err != nil {
		return api.PublicStatus{}, err
	}
	states, overall := Public(derived, o)
	out := api.PublicStatus{Status: api.StatusLevel(overall), UpdatedAt: now.UTC().Truncate(time.Second),
		Components: make([]api.PublicStatusComponent, 0, len(Components)),
		Incidents:  []api.PublicStatusIncident{}, Maintenances: []api.PublicStatusIncident{}}
	if updated != nil {
		out.UpdatedAt = updated.UTC().Truncate(time.Second)
	}
	for _, c := range Components {
		out.Components = append(out.Components, api.PublicStatusComponent{Key: api.StatusComponentKey(c.Key),
			Name: api.LocalizedText{Tr: c.NameTR, En: c.NameEN}, Status: api.StatusLevel(states[c.Key])})
	}
	open, err := incidents(ctx, s.pool, `published AND resolved_at IS NULL AND status NOT IN ('resolved', 'completed')
		AND (kind = 'incident' OR ends_at IS NULL OR ends_at > $1) ORDER BY starts_at DESC, id DESC LIMIT 50`, now)
	if err != nil {
		return api.PublicStatus{}, err
	}
	for _, i := range open {
		if i.Kind == "maintenance" {
			out.Maintenances = append(out.Maintenances, i.public())
		} else {
			out.Incidents = append(out.Incidents, i.public())
		}
	}
	return out, nil
}

// HistoryDays is the period of the uptime bars.
const HistoryDays = 90

// History builds the 90-day uptime and incident history (cached for
// CacheTTL).
func (s *Service) History(ctx context.Context) (api.PublicStatusHistory, error) {
	s.mu.Lock()
	if c := s.history; c != nil && s.ttl > 0 && s.now().Sub(c.at) < s.ttl {
		s.mu.Unlock()
		return c.v, nil
	}
	s.mu.Unlock()
	v, err := s.buildHistory(ctx)
	if err != nil {
		return v, err
	}
	s.mu.Lock()
	s.history = &cached[api.PublicStatusHistory]{at: s.now(), v: v}
	s.mu.Unlock()
	return v, nil
}

type day struct {
	samples, down int
	worst         string
}

func (s *Service) buildHistory(ctx context.Context) (api.PublicStatusHistory, error) {
	ctx = sys(ctx)
	now := s.now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	first := today.AddDate(0, 0, -(HistoryDays - 1))
	rows, err := s.pool.Query(ctx, `SELECT component, day, samples, down, worst FROM status_daily WHERE day >= $1`, first)
	if err != nil {
		return api.PublicStatusHistory{}, err
	}
	days := map[string]map[string]day{}
	for rows.Next() {
		var comp, worst string
		var d time.Time
		var samples, down int
		if err := rows.Scan(&comp, &d, &samples, &down, &worst); err != nil {
			rows.Close()
			return api.PublicStatusHistory{}, err
		}
		if days[comp] == nil {
			days[comp] = map[string]day{}
		}
		days[comp][d.Format(time.DateOnly)] = day{samples: samples, down: down, worst: worst}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return api.PublicStatusHistory{}, err
	}
	out := api.PublicStatusHistory{Days: HistoryDays, Components: make([]api.PublicStatusUptime, 0, len(Components)),
		Incidents: []api.PublicStatusIncident{}}
	for _, c := range Components {
		u := api.PublicStatusUptime{Key: api.StatusComponentKey(c.Key), Name: api.LocalizedText{Tr: c.NameTR, En: c.NameEN},
			Days: make([]api.PublicStatusDay, 0, HistoryDays)}
		var total, down int
		for n := range HistoryDays {
			date := first.AddDate(0, 0, n)
			d, ok := days[c.Key][date.Format(time.DateOnly)]
			pd := api.PublicStatusDay{Date: openapi_types.Date{Time: date}, Status: api.PublicStatusDayStatus("no_data")}
			if ok && d.samples > 0 {
				pd.Status = api.PublicStatusDayStatus(d.worst)
				pd.Uptime = percent(d.samples-d.down, d.samples)
				total, down = total+d.samples, down+d.down
			}
			u.Days = append(u.Days, pd)
		}
		if total > 0 {
			u.Uptime = percent(total-down, total)
		}
		out.Components = append(out.Components, u)
	}
	past, err := incidents(ctx, s.pool, `published AND (starts_at >= $1 OR resolved_at IS NULL)
		ORDER BY starts_at DESC, id DESC LIMIT 50`, first)
	if err != nil {
		return api.PublicStatusHistory{}, err
	}
	for _, i := range past {
		out.Incidents = append(out.Incidents, i.public())
	}
	return out, nil
}

// percent is up/total in percent, rounded to three decimals.
func percent(up, total int) *float64 {
	v := float64(int64(float64(up)/float64(total)*100000+0.5)) / 1000
	return &v
}

// Probes lists the monitor's probes for the platform admin (internal
// detail included).
func (s *Service) Probes(ctx context.Context) ([]api.MonitorProbe, error) {
	rows, err := s.pool.Query(sys(ctx), `SELECT key, level, raw_level, streak, latency_ms, detail, last_checked_at, changed_at
		FROM status_probes ORDER BY key`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (api.MonitorProbe, error) {
		var p api.MonitorProbe
		var lvl, raw string
		err := r.Scan(&p.Key, &lvl, &raw, &p.Streak, &p.LatencyMs, &p.Detail, &p.LastCheckedAt, &p.ChangedAt)
		p.Level, p.RawLevel = api.MonitorProbeLevel(lvl), api.MonitorProbeRawLevel(raw)
		return p, err
	})
}

// Snapshot is the monitor's state for the system health page.
func (s *Service) Snapshot(ctx context.Context) ([]api.MonitorProbe, api.PublicStatus, error) {
	probes, err := s.Probes(ctx)
	if err != nil {
		return nil, api.PublicStatus{}, err
	}
	st, err := s.build(ctx)
	return probes, st, err
}

// Package statuspage is Messora's public status page (status.<base
// domain>): a small server that polls the application's public status API
// (GET /api/v1/status and /api/v1/status/history), keeps the last good
// snapshot in memory and renders it server-side in Turkish and English,
// with an Atom feed of incidents (docs/OPERATIONS.md, "Durum sayfası").
//
// It depends on nothing inside the application: it only reads the public,
// coarse documents, so it can never show more than any visitor of the API
// could see. It keeps serving when the API is unreachable; after
// StaleAfter without a successful refresh the panel and the API are shown
// as a major outage (the API being unreachable is itself the outage).
package statuspage

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

// Config configures the status page.
type Config struct {
	// Addr is the listen address (STATUS_ADDR, default ":8085").
	Addr string
	// APIURL is the application's base URL (STATUS_API_URL, default
	// http://messora-api:8080).
	APIURL string
	// AppURL and SiteURL are optional links to the panel and the website
	// (STATUS_APP_URL, STATUS_SITE_URL).
	AppURL, SiteURL string
	// Title replaces "Messora" in the page title (STATUS_TITLE).
	Title string
	// PublicURL is the page's own address for the feed links
	// (STATUS_PUBLIC_URL, e.g. https://status.messora.tech); without it the
	// request's host is used.
	PublicURL string
	// Interval between refreshes (default 30 s); Timeout of one fetch
	// (default 5 s); StaleAfter is how long the API may stay unreachable
	// before app and api are shown as down (default 2 min).
	Interval, Timeout, StaleAfter time.Duration
	// Now is the clock (tests).
	Now func() time.Time
	// Client fetches the API (default: an http.Client with Timeout).
	Client *http.Client
	Logger *slog.Logger
}

// ConfigFromEnv reads the STATUS_* variables.
func ConfigFromEnv() Config {
	return Config{
		Addr:    os.Getenv("STATUS_ADDR"),
		APIURL:  os.Getenv("STATUS_API_URL"),
		AppURL:  os.Getenv("STATUS_APP_URL"),
		SiteURL: os.Getenv("STATUS_SITE_URL"),
		Title:   os.Getenv("STATUS_TITLE"),

		PublicURL: os.Getenv("STATUS_PUBLIC_URL"),
	}
}

func (c Config) withDefaults() Config {
	c.Addr = cmp.Or(c.Addr, ":8085")
	c.APIURL = strings.TrimRight(cmp.Or(c.APIURL, "http://messora-api:8080"), "/")
	c.Title = cmp.Or(c.Title, "Messora")
	c.PublicURL = strings.TrimRight(c.PublicURL, "/")
	c.Interval = cmp.Or(c.Interval, 30*time.Second)
	c.Timeout = cmp.Or(c.Timeout, 5*time.Second)
	c.StaleAfter = cmp.Or(c.StaleAfter, 2*time.Minute)
	if c.Now == nil {
		c.Now = time.Now
	}
	if c.Client == nil {
		c.Client = &http.Client{Timeout: c.Timeout}
	}
	if c.Logger == nil {
		c.Logger = slog.New(slog.NewJSONHandler(os.Stdout, nil))
	}
	return c
}

// ── The public documents (packages/openapi/openapi.yaml PublicStatus, PublicStatusHistory) ──

// Localized is a text in Turkish and English.
type Localized struct {
	TR string `json:"tr"`
	EN string `json:"en"`
}

// In returns the text in lang, falling back to the other language.
func (l Localized) In(lang string) string {
	if lang == "tr" {
		return cmp.Or(l.TR, l.EN)
	}
	return cmp.Or(l.EN, l.TR)
}

// Component is one user-facing service.
type Component struct {
	Key    string    `json:"key"`
	Name   Localized `json:"name"`
	Status string    `json:"status"`
}

// IncidentUpdate is one update of an incident.
type IncidentUpdate struct {
	Status    string    `json:"status"`
	Body      Localized `json:"body"`
	CreatedAt time.Time `json:"created_at"`
}

// Incident is an incident or a maintenance window.
type Incident struct {
	ID         string           `json:"id"`
	Kind       string           `json:"kind"`
	Status     string           `json:"status"`
	Impact     string           `json:"impact"`
	Title      Localized        `json:"title"`
	Components []string         `json:"components"`
	StartsAt   time.Time        `json:"starts_at"`
	EndsAt     *time.Time       `json:"ends_at"`
	ResolvedAt *time.Time       `json:"resolved_at"`
	UpdatedAt  time.Time        `json:"updated_at"`
	Updates    []IncidentUpdate `json:"updates"`
}

// Status is GET /api/v1/status.
type Status struct {
	Status       string      `json:"status"`
	UpdatedAt    time.Time   `json:"updated_at"`
	Components   []Component `json:"components"`
	Incidents    []Incident  `json:"incidents"`
	Maintenances []Incident  `json:"maintenances"`
}

// Day is one day of a component's uptime.
type Day struct {
	Date   string   `json:"date"`
	Status string   `json:"status"`
	Uptime *float64 `json:"uptime"`
}

// Uptime is one component's history.
type Uptime struct {
	Key    string    `json:"key"`
	Name   Localized `json:"name"`
	Uptime *float64  `json:"uptime"`
	Days   []Day     `json:"days"`
}

// History is GET /api/v1/status/history.
type History struct {
	Days       int        `json:"days"`
	Components []Uptime   `json:"components"`
	Incidents  []Incident `json:"incidents"`
}

// ── Poller ──────────────────────────────────────────────────────────────

type doc[T any] struct {
	val  T
	raw  []byte
	etag string
	ok   bool
}

// Snapshot is what a page renders.
type Snapshot struct {
	Status     Status
	History    History
	HasStatus  bool
	HasHistory bool
	// LastSuccess is the last successful refresh of the status document;
	// Stale is set once it is older than StaleAfter (or never happened
	// after StaleAfter since start).
	LastSuccess time.Time
	Stale       bool
}

// Page polls the API and serves the status page.
type Page struct {
	cfg     Config
	mu      sync.RWMutex
	status  doc[Status]
	history doc[History]
	last    time.Time
	started time.Time
}

// New returns a page for cfg (not yet polling).
func New(cfg Config) *Page {
	cfg = cfg.withDefaults()
	return &Page{cfg: cfg, started: cfg.Now()}
}

// Refresh fetches both documents once.
func (p *Page) Refresh(ctx context.Context) {
	if err := fetch(ctx, p, "/api/v1/status", &p.status); err != nil {
		p.cfg.Logger.WarnContext(ctx, "status refresh failed", "err", err)
	} else {
		p.mu.Lock()
		p.last = p.cfg.Now()
		p.mu.Unlock()
	}
	if err := fetch(ctx, p, "/api/v1/status/history", &p.history); err != nil {
		p.cfg.Logger.WarnContext(ctx, "status history refresh failed", "err", err)
	}
}

func fetch[T any](ctx context.Context, p *Page, path string, d *doc[T]) error {
	ctx, cancel := context.WithTimeout(ctx, p.cfg.Timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.cfg.APIURL+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "messora-status")
	p.mu.RLock()
	etag := d.etag
	p.mu.RUnlock()
	if etag != "" {
		req.Header.Set("If-None-Match", etag)
	}
	res, err := p.cfg.Client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusNotModified {
		return nil
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("%s: HTTP %d", path, res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return err
	}
	var v T
	if err := json.Unmarshal(raw, &v); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	p.mu.Lock()
	*d = doc[T]{val: v, raw: raw, etag: res.Header.Get("ETag"), ok: true}
	p.mu.Unlock()
	return nil
}

// Snapshot returns the current data; when stale, app and api are marked
// as a major outage.
func (p *Page) Snapshot() Snapshot {
	p.mu.RLock()
	defer p.mu.RUnlock()
	s := Snapshot{Status: p.status.val, History: p.history.val, HasStatus: p.status.ok, HasHistory: p.history.ok, LastSuccess: p.last}
	ref := p.last
	if ref.IsZero() {
		ref = p.started
	}
	s.Stale = p.cfg.Now().Sub(ref) > p.cfg.StaleAfter
	if s.Stale && s.HasStatus {
		comps := make([]Component, len(s.Status.Components))
		copy(comps, s.Status.Components)
		for i := range comps {
			if comps[i].Key == "app" || comps[i].Key == "api" {
				comps[i].Status = "major_outage"
			}
		}
		s.Status.Components = comps
		s.Status.Status = "major_outage"
	}
	return s
}

// Run polls every Interval and serves HTTP on Addr until ctx ends.
func Run(ctx context.Context, cfg Config) error {
	p := New(cfg)
	srv := &http.Server{Addr: p.cfg.Addr, Handler: p.Handler(), ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		p.Refresh(ctx)
		t := time.NewTicker(p.cfg.Interval)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				p.Refresh(ctx)
			}
		}
	}()
	errc := make(chan error, 1)
	go func() { errc <- srv.ListenAndServe() }()
	p.cfg.Logger.Info("status page serving", "addr", p.cfg.Addr, "api", p.cfg.APIURL)
	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	sctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(sctx); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

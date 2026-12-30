package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/easytrade"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/runtime"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/metrics"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tracing"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// DefaultRegistryDir is where the messora-extensions image keeps the
// registry (deployments/extensions/Dockerfile).
const DefaultRegistryDir = "/usr/share/messora/extensions"

// ValidateRegistry checks every folder of the registry in dir and prints
// one line per extension (the image build and `make extensions-check`).
func ValidateRegistry(dir string) error {
	exts, err := registry.LoadDir(dir)
	if err != nil {
		return err
	}
	for _, e := range exts {
		fmt.Printf("ok  %s %s (%s, %s) %s\n", e.Key, e.Version, e.Kind, e.Runtime, e.Hash[:12])
	}
	return nil
}

// RunExtensions is messora-extensions (docs/EXTENSIONS.md): it validates
// the registry (EXTENSIONS_REGISTRY_DIR), stores every version that is not
// stored yet (EXTENSIONS_INITIAL_STATE, draft by default; built-ins are
// left to the main app's `messora migrate`) and then serves
// /healthz and /readyz on INTERNAL_ADDR until stopped. An invalid registry
// stops it; a published version whose folder changed is logged and left
// as it is.
//
// With APP_ENCRYPTION_KEY (and Redis) it also runs the installed
// integrations (§13): the public endpoints on EXTENSIONS_ADDR (third-party
// webhooks, the authorization callback; extensions.messora.tech in front),
// the extensions queue and the minute tick of health checks. Without it
// the service only publishes, as before.
func RunExtensions(ctx context.Context) error {
	cfg, log, err := bootstrap(config.RoleExtensions)
	if err != nil {
		return reportFatal(log, err)
	}
	dir := os.Getenv("EXTENSIONS_REGISTRY_DIR")
	if dir == "" {
		dir = DefaultRegistryDir
	}
	state := os.Getenv("EXTENSIONS_INITIAL_STATE")
	if state == "" {
		state = registry.StateDraft
	}
	exts, err := registry.LoadDir(dir)
	if err != nil {
		return reportFatal(log, fmt.Errorf("extensions registry %s: %w", dir, err))
	}
	pool, err := openAppPool(ctx, cfg, config.RoleExtensions, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()

	integrations := len(cfg.EncryptionKey) == 32
	runtimes := extensionRuntimes()
	if integrations {
		for _, r := range runtimes {
			registry.Runtimes[r.Key()] = true
		}
	}
	// Built-ins are the main app's: `messora migrate` publishes them live.
	results, err := registry.PublishWith(ctx, pool, exts, registry.Options{State: state, SkipBuiltin: true})
	for _, r := range results {
		log.Info("extension", "key", r.Key, "version", r.Version, "outcome", string(r.Outcome), "reason", r.Reason)
	}
	switch {
	case errors.Is(err, registry.ErrConflict):
		log.Error("extensions: a published version's folder changed; raise its version", "err", err)
	case err != nil:
		return reportFatal(log, err)
	}

	reg := metrics.NewRegistry(Version, string(config.RoleExtensions))
	ready := health.NewChecker(2*time.Second).Add("postgres", health.Postgres(pool))
	if !integrations {
		log.Info("extensions: APP_ENCRYPTION_KEY is not set; integrations are off (publishing only)")
		if err := serve(ctx, internalServer(cfg.InternalAddr, reg, ready), cfg.ShutdownTimeout, log, "internal"); err != nil {
			return reportFatal(log, err)
		}
		flushTracing()
		return nil
	}

	rdb, err := openRedis(ctx, cfg, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer rdb.Close()
	ready.Add("redis", health.Redis(rdb))
	sealer, err := crypto.NewSealer(cfg.EncryptionKey, nil)
	if err != nil {
		return reportFatal(log, err)
	}
	q := db.New(pool)
	planDB := entitlements.NewDBProvider(pool, entitlements.NewSettingsProvider(pool))
	workspace := settings.NewStore(q, 15*time.Second)
	rt := runtime.New(runtime.Options{Pool: pool, Sealer: sealer, Runtimes: runtimes, PublicURL: cfg.ExtensionsPublicURL,
		HTTP: safehttp.New(safehttp.Options{Timeout: 20 * time.Second, MaxResponseBytes: 4 << 20,
			UserAgent: "Messora-Extensions/" + Version}).HTTPClient(),
		Contacts: extensionContacts{svc: contacts.New(pool, &storage.Stores{}, log), q: q}, Logger: log,
		Assigner: departments.New(pool, departments.NewPlanGate(planDB, pool), log),
		TimeZone: func(ctx context.Context) string {
			v, err := workspace.Get(ctx)
			if err != nil {
				return ""
			}
			return v.DefaultTimezone
		}})

	taskMetrics := queue.NewMetrics(reg)
	mux := asynq.NewServeMux()
	mux.Use(taskMetrics.Middleware, tracing.TaskMiddleware, queue.TenantMiddleware)
	rt.Register(mux)
	srv := queue.NewServer(rdb, queue.ServerOptions{Concurrency: extensionsConcurrency(), Queues: map[string]int{queue.Extensions: 1},
		ShutdownTimeout: cfg.ShutdownTimeout, Logger: log})
	if err := srv.Start(mux); err != nil {
		return reportFatal(log, fmt.Errorf("extensions queue: %w", err))
	}
	defer srv.Shutdown()
	log.Info("extensions: integrations on", "runtimes", rt.Keys(), "public_url", cfg.ExtensionsPublicURL)

	go func() {
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			if err := rt.Tick(ctx); err != nil && ctx.Err() == nil {
				log.Warn("extensions: tick", "err", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
		}
	}()

	public := &http.Server{Addr: cfg.ExtensionsAddr, Handler: rt.Handler(), ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout: 30 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	errc := make(chan error, 2)
	go func() { errc <- serve(ctx, public, cfg.ShutdownTimeout, log, "extensions-public") }()
	go func() {
		errc <- serve(ctx, internalServer(cfg.InternalAddr, reg, ready), cfg.ShutdownTimeout, log, "internal")
	}()
	for range 2 {
		if err := <-errc; err != nil {
			return reportFatal(log, err)
		}
	}
	flushTracing()
	return nil
}

// extensionRuntimes are the extensions whose code this build has.
func extensionRuntimes() []sdk.Runtime {
	return []sdk.Runtime{woocommerce.New(), easytrade.New()}
}

// extensionsConcurrency is EXTENSIONS_CONCURRENCY (default 8).
func extensionsConcurrency() int {
	if n, err := strconv.Atoi(os.Getenv("EXTENSIONS_CONCURRENCY")); err == nil && n > 0 && n <= 100 {
		return n
	}
	return 8
}

// extensionContacts finds or creates the contacts extensions report (the
// contacts module: the plan's contact limit, webhooks and the audit log
// apply as for any contact the API creates).
type extensionContacts struct {
	svc *contacts.Service
	q   *db.Queries
}

// Find implements runtime.Contacts.
func (c extensionContacts) Find(ctx context.Context, phone string) (uuid.UUID, error) {
	got, err := c.q.GetContactByPhone(ctx, phone)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil
	}
	return got.ID, err
}

// Read implements runtime.Contacts.
func (c extensionContacts) Read(ctx context.Context, id uuid.UUID) (sdk.Contact, error) {
	got, err := c.q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return sdk.Contact{}, sdk.Errorf(sdk.CodeInvalid, true, "the contact was deleted")
	}
	if err != nil {
		return sdk.Contact{}, err
	}
	out := sdk.Contact{ID: got.ID, Phone: got.Phone(), Name: got.Name, OptedOut: got.MarketingConsent == string(consent.OptedOut)}
	if out.Name == "" {
		out.Name = got.ProfileName
	}
	if got.Email != nil {
		out.Email = *got.Email
	}
	return out, nil
}

// Update implements runtime.Contacts: only what changes is written.
func (c extensionContacts) Update(ctx context.Context, id uuid.UUID, up sdk.ContactUpdate) error {
	got, err := c.q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	f, changed := contacts.Fields{}, false
	if name := strings.TrimSpace(up.Name); name != "" && got.Name == "" {
		f.Name, changed = &name, true
	}
	if mail := strings.TrimSpace(up.Email); strings.Contains(mail, "@") && len(mail) <= 254 && (got.Email == nil || *got.Email == "") {
		f.Email, changed = &mail, true
	}
	attrs := map[string]string{}
	_ = json.Unmarshal(got.Attributes, &attrs)
	vars := [5]*string{got.Var1, got.Var2, got.Var3, got.Var4, got.Var5}
	for to, v := range up.Fields {
		v = strings.TrimSpace(v)
		if name, ok := strings.CutPrefix(to, "attr:"); ok {
			if name == "" || len(name) > 60 || attrs[name] == v {
				continue
			}
			if v = clipRunes(v, 250); v == "" {
				delete(attrs, name)
			} else if len(attrs) < 50 || attrs[name] != "" {
				attrs[name] = v
			}
			f.Attributes, changed = attrs, true
			continue
		}
		if len(to) != 4 || to[:3] != "var" || to[3] < '1' || to[3] > '5' {
			continue
		}
		i := to[3] - '1'
		v = clipRunes(v, 500)
		if (vars[i] == nil && v == "") || (vars[i] != nil && *vars[i] == v) {
			continue
		}
		f.Vars[i], changed = &v, true
	}
	if !changed {
		return nil
	}
	_, err = c.svc.Update(ctx, id, f)
	return err
}

func clipRunes(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// OptOut implements runtime.Contacts.
func (c extensionContacts) OptOut(ctx context.Context, id uuid.UUID, reason string) error {
	got, err := c.q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && got.MarketingConsent == string(consent.OptedOut)) {
		return nil
	}
	if err != nil {
		return err
	}
	return c.svc.SetConsent(ctx, id, contacts.ConsentInput{Categories: []string{consent.CatMarketing}, Status: consent.OptedOut,
		Source: consent.SourceAPI, Reason: reason})
}

func (c extensionContacts) FindOrCreate(ctx context.Context, phone, name, email string) (uuid.UUID, bool, error) {
	if got, err := c.q.GetContactByPhone(ctx, phone); err == nil {
		return got.ID, false, nil
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, false, err
	}
	f := contacts.Fields{}
	if name = strings.TrimSpace(name); name != "" {
		f.Name = &name
	}
	if email = strings.TrimSpace(email); email != "" && strings.Contains(email, "@") && len(email) <= 254 {
		f.Email = &email
	}
	ct, err := c.svc.Create(ctx, phone, f, "api")
	if e, ok := apperr.As(err); ok && e.Code == "CONTACT_EXISTS" {
		got, err := c.q.GetContactByPhone(ctx, phone)
		return got.ID, false, err
	}
	if err != nil {
		return uuid.Nil, false, err
	}
	return ct.ID, true, nil
}

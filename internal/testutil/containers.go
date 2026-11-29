//go:build integration

// Package testutil gives integration tests real PostgreSQL and Redis (run
// with `make test-integration`, requires Docker).
//
// One PostgreSQL and one Redis container serve a whole test binary; they
// start on first use and stop when the binary exits (Main, or the
// testcontainers reaper). Every test still gets its own state:
//
//   - PostgreSQL: the migrations run once per binary into a template
//     database; each TenantDB is a `CREATE DATABASE … TEMPLATE` copy of it
//     (milliseconds instead of a container start plus every migration),
//     dropped when the test ends.
//   - Redis: each Redis call gets a logical database of its own, flushed
//     before the test sees it and again when it ends.
//
// The service roles (messora_app, messora_system, messora_platform) belong
// to the cluster, so the template's migration creates them once and gives
// them their test passwords; every copy shares them, exactly as databases of
// one installation would. Tests that run the migrations themselves change
// those roles (the down sections revoke their grants), so Postgres, the
// empty database they start from, is still a container of its own.
//
// The copies are independent, so tests on them may run in parallel
// (t.Parallel) as long as they share no process state.
package testutil

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/moby/moby/api/types/container"
	goredis "github.com/redis/go-redis/v9"
	"github.com/testcontainers/testcontainers-go"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"
	tcredis "github.com/testcontainers/testcontainers-go/modules/redis"
	"github.com/testcontainers/testcontainers-go/wait"

	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
)

// Image tags must match docker-compose.yml.
const (
	PostgresImage = "postgres:18"
	RedisImage    = "redis:8.10.3"
)

// DiscardLogger is a logger for tests; set TEST_LOG=1 to see the output.
func DiscardLogger() *slog.Logger {
	if os.Getenv("TEST_LOG") != "" {
		return slog.New(slog.NewTextHandler(os.Stderr, nil))
	}
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

// Main runs the tests of a package and then stops the shared containers.
// Use it from TestMain: func TestMain(m *testing.M) { testutil.Main(m) }.
// Without it the testcontainers reaper removes them when the binary exits.
func Main(m *testing.M) {
	code := m.Run()
	stopShared()
	os.Exit(code)
}

// shared is a container started once per test binary; start registers
// how to stop it with onStop.
type shared[T any] struct {
	once sync.Once
	val  T
	err  error
}

func (s *shared[T]) get(start func() (T, error)) (T, error) {
	s.once.Do(func() { s.val, s.err = start() })
	return s.val, s.err
}

var (
	sharedMu    sync.Mutex
	sharedStops []func()
)

func onStop(f func()) {
	sharedMu.Lock()
	defer sharedMu.Unlock()
	sharedStops = append(sharedStops, f)
}

func stopShared() {
	sharedMu.Lock()
	defer sharedMu.Unlock()
	for i := len(sharedStops) - 1; i >= 0; i-- {
		sharedStops[i]()
	}
	sharedStops = nil
}

// ── PostgreSQL ───────────────────────────────────────────────────────────────

const (
	pgUser     = "messora"
	pgPassword = "messora-test" // gitleaks:allow (test fixture)
	pgAdminDB  = "messora"
	// templateDB holds the migrated schema every TenantDB copies.
	templateDB = "messora_template"
)

// pgServer is the binary's PostgreSQL: the owner's DSN template and a
// maintenance pool (on the admin database) that creates and drops the
// per-test databases.
type pgServer struct {
	base  *url.URL
	admin *pgxpool.Pool
	// template is built once, on the first TenantDB.
	template sync.Once
	tmplErr  error
}

var (
	pgShared shared[*pgServer]
	dbSeq    atomic.Int64
)

func startPostgres() (*pgServer, error) {
	ctx := context.Background()
	c, err := tcpostgres.Run(ctx, PostgresImage,
		tcpostgres.WithDatabase(pgAdminDB),
		tcpostgres.WithUsername(pgUser),
		tcpostgres.WithPassword(pgPassword),
		tcpostgres.BasicWaitStrategies(),
		// A throw-away cluster: no durability, room for the connections of
		// parallel tests (three pools each), shared memory for parallel
		// queries.
		testcontainers.WithCmdArgs("-c", "synchronous_commit=off", "-c", "full_page_writes=off",
			"-c", "max_connections=1000", "-c", "shared_buffers=256MB"),
		testcontainers.WithHostConfigModifier(func(hc *container.HostConfig) { hc.ShmSize = 512 << 20 }),
	)
	if err != nil {
		return nil, fmt.Errorf("start postgres: %w", err)
	}
	stop := func() { _ = testcontainers.TerminateContainer(c) }
	dsn, err := c.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		stop()
		return nil, err
	}
	base, err := url.Parse(dsn)
	if err != nil {
		stop()
		return nil, err
	}
	admin, err := database.Open(ctx, database.PoolOptions{DSN: dsn, MaxConns: 4}, 30*time.Second, DiscardLogger())
	if err != nil {
		stop()
		return nil, err
	}
	onStop(func() { admin.Close(); stop() })
	return &pgServer{base: base, admin: admin}, nil
}

func server(t testing.TB) *pgServer {
	t.Helper()
	s, err := pgShared.get(startPostgres)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

// dsn is the connection string of database name as user.
func (s *pgServer) dsn(name, user, password string) string {
	u := *s.base
	u.Path = "/" + name
	u.User = url.UserPassword(user, password)
	return u.String()
}

// buildTemplate migrates the template database and gives the service roles
// their test passwords. Nothing stays connected to it afterwards, so it can
// be copied.
func (s *pgServer) buildTemplate() error {
	s.template.Do(func() {
		ctx := context.Background()
		if _, err := s.admin.Exec(ctx, "CREATE DATABASE "+templateDB); err != nil {
			s.tmplErr = fmt.Errorf("create template: %w", err)
			return
		}
		pool, err := database.Open(ctx, database.PoolOptions{DSN: s.dsn(templateDB, pgUser, pgPassword), MaxConns: 2}, 30*time.Second, DiscardLogger())
		if err != nil {
			s.tmplErr = err
			return
		}
		defer pool.Close()
		if _, err := database.Migrate(ctx, pool, DiscardLogger()); err != nil {
			s.tmplErr = fmt.Errorf("migrate template: %w", err)
			return
		}
		if err := database.SetRolePasswords(ctx, pool, map[string]string{database.AppRole: appPassword, database.SystemRole: systemPassword}); err != nil {
			s.tmplErr = err
		}
	})
	return s.tmplErr
}

// newDatabase creates a database for t as a copy of template and drops it
// when t ends. It returns the database's name.
func (s *pgServer) newDatabase(t testing.TB, template string) string {
	t.Helper()
	ctx := context.Background()
	name := fmt.Sprintf("test_%d", dbSeq.Add(1))
	// CREATE DATABASE waits up to five seconds for the template's last
	// session to end; the pool that migrated it has just closed, so retry a
	// few times on the "being accessed by other users" error.
	stmt := "CREATE DATABASE " + pgx.Identifier{name}.Sanitize() + " TEMPLATE " + pgx.Identifier{template}.Sanitize()
	var err error
	for range 5 {
		if _, err = s.admin.Exec(ctx, stmt); err == nil {
			break
		}
		time.Sleep(200 * time.Millisecond)
	}
	if err != nil {
		t.Fatalf("create test database: %v", err)
	}
	// Registered first, so it runs after the cleanups of the pools opened
	// on the database (t.Cleanup is last-in, first-out); FORCE ends any
	// session a test left behind.
	t.Cleanup(func() {
		if _, err := s.admin.Exec(context.Background(), "DROP DATABASE IF EXISTS "+pgx.Identifier{name}.Sanitize()+" WITH (FORCE)"); err != nil {
			t.Logf("drop test database %s: %v", name, err)
		}
	})
	return name
}

// Postgres starts a PostgreSQL container of the test's own and returns a
// pool to its empty database (no migrations applied, no service roles yet),
// as the owner (a superuser, so row-level security does not apply to it).
// It is for the tests that run the migrations themselves: their up and down
// sections create, grant and revoke the cluster-wide roles, which must not
// reach the databases of other tests.
func Postgres(t testing.TB) *pgxpool.Pool {
	t.Helper()
	ctx := context.Background()
	c, err := tcpostgres.Run(ctx, PostgresImage,
		tcpostgres.WithDatabase(pgAdminDB),
		tcpostgres.WithUsername(pgUser),
		tcpostgres.WithPassword(pgPassword),
		tcpostgres.BasicWaitStrategies(),
	)
	if err != nil {
		t.Fatalf("start postgres: %v", err)
	}
	t.Cleanup(func() { _ = testcontainers.TerminateContainer(c) })
	dsn, err := c.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	pool, err := database.Open(ctx, database.PoolOptions{DSN: dsn, MaxConns: 10}, 30*time.Second, DiscardLogger())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

// migrated gives the test a copy of the template database, as the owner.
func migrated(t testing.TB) (*pgxpool.Pool, string) {
	t.Helper()
	s := server(t)
	if err := s.buildTemplate(); err != nil {
		t.Fatal(err)
	}
	dsn := s.dsn(s.newDatabase(t, templateDB), pgUser, pgPassword)
	pool, err := database.Open(context.Background(), database.PoolOptions{DSN: dsn, MaxConns: 10}, 30*time.Second, DiscardLogger())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool, dsn
}

// MigratedPostgres is a migrated database of the test's own, as the owner
// (a copy of the shared template; see TenantDB for the service roles).
func MigratedPostgres(t testing.TB) *pgxpool.Pool {
	t.Helper()
	pool, _ := migrated(t)
	return pool
}

// DB is a migrated database with a pool per role.
type DB struct {
	// Owner runs migrations; a superuser here, so it sees every tenant.
	Owner *pgxpool.Pool
	// App is the services' pool: messora_app, tenant-scoped (fail-closed,
	// row-level security applies).
	App *pgxpool.Pool
	// System is messora_system (BYPASSRLS), for the outbox relay.
	System *pgxpool.Pool
}

// Test passwords of the service roles.
const (
	appPassword    = "app-test-password"    // gitleaks:allow (test fixture)
	systemPassword = "system-test-password" // gitleaks:allow (test fixture)
)

// TenantDB gives the test a migrated database of its own and connects as
// each role, exactly as the services do.
func TenantDB(t testing.TB) *DB {
	t.Helper()
	owner, dsn := migrated(t)
	return &DB{Owner: owner, App: RolePool(t, dsn, database.AppRole, appPassword, true), System: RolePool(t, dsn, database.SystemRole, systemPassword, false)}
}

// RolePool connects to the database of dsn as another role.
func RolePool(t testing.TB, dsn, user, password string, tenantScoped bool) *pgxpool.Pool {
	t.Helper()
	u, err := url.Parse(dsn)
	if err != nil {
		t.Fatal(err)
	}
	u.User = url.UserPassword(user, password)
	pool, err := database.Open(context.Background(), database.PoolOptions{DSN: u.String(), MaxConns: 10, TenantScoped: tenantScoped}, 30*time.Second, DiscardLogger())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

// ── Redis ────────────────────────────────────────────────────────────────────

// redisDatabases is the number of logical databases of the shared Redis:
// one per concurrent Redis call (database 0 is left unused).
const redisDatabases = 1024

type redisServer struct {
	opts *goredis.Options
	mu   sync.Mutex
	free []int
}

var redisShared shared[*redisServer]

func startRedis() (*redisServer, error) {
	ctx := context.Background()
	c, err := tcredis.Run(ctx, RedisImage,
		testcontainers.WithCmdArgs("--databases", fmt.Sprint(redisDatabases), "--save", "", "--appendonly", "no"))
	if err != nil {
		return nil, fmt.Errorf("start redis: %w", err)
	}
	stop := func() { _ = testcontainers.TerminateContainer(c) }
	uri, err := c.ConnectionString(ctx)
	if err != nil {
		stop()
		return nil, err
	}
	opts, err := goredis.ParseURL(uri)
	if err != nil {
		stop()
		return nil, err
	}
	s := &redisServer{opts: opts}
	for i := redisDatabases - 1; i >= 1; i-- {
		s.free = append(s.free, i)
	}
	onStop(stop)
	return s, nil
}

func (s *redisServer) acquire() (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.free) == 0 {
		return 0, errors.New("testutil: every Redis database is in use")
	}
	n := s.free[len(s.free)-1]
	s.free = s.free[:len(s.free)-1]
	return n, nil
}

func (s *redisServer) release(n int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.free = append(s.free, n)
}

// Redis gives the test an empty Redis database of its own (a logical
// database of the binary's Redis; every call gets another one).
func Redis(t testing.TB) *goredis.Client {
	t.Helper()
	s, err := redisShared.get(startRedis)
	if err != nil {
		t.Fatal(err)
	}
	n, err := s.acquire()
	if err != nil {
		t.Fatal(err)
	}
	opts := *s.opts
	opts.DB = n
	rdb := goredis.NewClient(&opts)
	ctx := context.Background()
	if err := rdb.FlushDB(ctx).Err(); err != nil {
		_ = rdb.Close()
		s.release(n)
		t.Fatal(err)
	}
	t.Cleanup(func() {
		// Flushed on a fresh connection: the test may have closed rdb.
		c := goredis.NewClient(&opts)
		err := c.FlushDB(context.Background()).Err()
		_ = c.Close()
		_ = rdb.Close()
		if err != nil {
			t.Logf("flush redis database %d: %v", n, err)
			return // not reused
		}
		s.release(n)
	})
	return rdb
}

// ── Meilisearch ──────────────────────────────────────────────────────────────

// MeilisearchImage must match docker-compose.yml.
const MeilisearchImage = "getmeili/meilisearch:v1.58.0"

// MeiliMasterKey is the master key of the test engine (a test fixture).
const MeiliMasterKey = "test-master-key-0123456789" //nolint:gosec // test fixture

// Meilisearch starts a fresh search engine and returns its URL and a
// function that stops it (the database fallback tests).
func Meilisearch(t testing.TB) (endpoint string, stop func()) {
	t.Helper()
	ctx := context.Background()
	c, err := testcontainers.GenericContainer(ctx, testcontainers.GenericContainerRequest{
		ContainerRequest: testcontainers.ContainerRequest{
			Image:        MeilisearchImage,
			ExposedPorts: []string{"7700/tcp"},
			Env:          map[string]string{"MEILI_MASTER_KEY": MeiliMasterKey, "MEILI_ENV": "production", "MEILI_NO_ANALYTICS": "true"},
			WaitingFor:   wait.ForHTTP("/health").WithPort("7700/tcp").WithStartupTimeout(90 * time.Second),
		},
		Started: true,
	})
	if err != nil {
		t.Fatalf("start meilisearch: %v", err)
	}
	t.Cleanup(func() { _ = testcontainers.TerminateContainer(c) })
	host, err := c.Host(ctx)
	if err != nil {
		t.Fatal(err)
	}
	port, err := c.MappedPort(ctx, "7700/tcp")
	if err != nil {
		t.Fatal(err)
	}
	return "http://" + host + ":" + port.Port(), func() { _ = c.Stop(ctx, nil) }
}

package mcp

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Owner's answer O-1.1 (2026-12-22): the assistant never installs a
// built-in extension, whichever one, even when the Market calls it free.
func TestPrepareRefusesEveryBuiltin(t *testing.T) {
	tool, ok := catalogue(t).Tool("install_extension")
	if !ok {
		t.Fatal("no tool install_extension")
	}
	keys := builtin.Keys()
	if len(keys) < 10 {
		t.Fatalf("built-ins: %v", keys)
	}
	var posts []string
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			posts = append(posts, r.URL.Path)
			w.WriteHeader(http.StatusCreated)
			return
		}
		key := strings.TrimPrefix(r.URL.Path, "/api/v1/extensions/")
		_, _ = w.Write([]byte(`{"data":{"key":"` + key + `","name":"` + key + `","version":"1.0.0","kind":"content","free":true,` +
			`"privacy":{"version":1},"offer":{"state":"included","requires":[]}}}`))
	}))
	for _, key := range keys {
		args := map[string]any{"extensionKey": key, "accept_privacy": true, "privacy_version": 1}
		if prep := svc.Prepare(t.Context(), tool, args); prep.Refusal == nil || prep.Refusal.Code != "MARKET_ONLY" || prep.Extension != nil {
			t.Errorf("%s: %+v", key, prep)
		}
		if out := svc.Invoke(t.Context(), tool, args); !out.IsError || out.Code != "MARKET_ONLY" {
			t.Errorf("%s invoked: %+v", key, out)
		}
	}
	if len(posts) != 0 {
		t.Fatalf("installed: %v", posts)
	}
}

// Owner's answer O-1.2: the assistant installs a content pack only when
// every extension it requires is installed and active in the workspace;
// otherwise the call is refused with REQUIRES_INACTIVE, naming what is
// missing and its state. It installs nothing but content packs.
func TestPrepareContentPackNeedsActiveRequires(t *testing.T) {
	tool, ok := catalogue(t).Tool("install_extension")
	if !ok {
		t.Fatal("no tool install_extension")
	}
	tid := uuid.New()
	var plan entitlements.Plan
	var posts []string
	svc := &Service{o: Options{Plans: entitlements.ProviderFunc(func(_ context.Context, id uuid.UUID) (entitlements.Plan, error) {
		if id != tid {
			t.Errorf("plan of %s", id)
		}
		return plan, nil
	})}}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/extensions/hooks-pack":
			_, _ = w.Write([]byte(`{"data":{"key":"hooks-pack","name":"Hooks pack","version":"1.0.0","kind":"content","free":true,` +
				`"privacy":{"version":2},"offer":{"state":"included","requires":["webhooks"]}}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/extensions/shop-sync":
			_, _ = w.Write([]byte(`{"data":{"key":"shop-sync","name":"Shop sync","version":"1.0.0","kind":"integration","free":true,` +
				`"privacy":{"version":1},"offer":{"state":"included","requires":[]}}}`))
		case r.Method == http.MethodPost:
			posts = append(posts, r.URL.Path)
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"data":{"key":"hooks-pack"}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	ctx := tenant.WithID(t.Context(), tid)
	args := func(key string) map[string]any {
		return map[string]any{"extensionKey": key, "accept_privacy": true, "privacy_version": 2}
	}
	withWebhooks := func(st entitlements.ExtState) {
		plan = entitlements.Default()
		plan.Extensions = map[string]entitlements.ExtState{"mcp": entitlements.ExtActive}
		if st != entitlements.ExtNotInstalled {
			plan.Extensions["webhooks"] = st
		}
	}
	for _, st := range []entitlements.ExtState{entitlements.ExtNotInstalled, entitlements.ExtPaused, entitlements.ExtNotEntitled,
		entitlements.ExtRequiresInactive} {
		withWebhooks(st)
		prep := svc.Prepare(ctx, tool, args("hooks-pack"))
		if prep.Refusal == nil || prep.Refusal.Code != CodeRequiresInactive || prep.Extension != nil {
			t.Fatalf("%s: %+v", st, prep)
		}
		var body struct {
			Error struct {
				Details struct {
					Missing   []string          `json:"missing"`
					State     map[string]string `json:"state"`
					MarketURL string            `json:"market_url"`
				} `json:"details"`
			} `json:"error"`
		}
		if err := json.Unmarshal([]byte(prep.Refusal.Text), &body); err != nil {
			t.Fatal(err)
		}
		d := body.Error.Details
		if len(d.Missing) != 1 || d.Missing[0] != "webhooks" || d.State["webhooks"] != string(st) || d.MarketURL != "/market/webhooks" {
			t.Fatalf("%s: details %+v", st, d)
		}
		if out := svc.Invoke(ctx, tool, args("hooks-pack")); !out.IsError || out.Code != CodeRequiresInactive {
			t.Fatalf("%s invoked: %+v", st, out)
		}
	}
	if len(posts) != 0 {
		t.Fatalf("installed with an inactive requirement: %v", posts)
	}
	// Active: the approval card gets the declaration, and it installs.
	withWebhooks(entitlements.ExtActive)
	if prep := svc.Prepare(ctx, tool, args("hooks-pack")); prep.Refusal != nil || !strings.Contains(string(prep.Extension), "Hooks pack") {
		t.Fatalf("active: %+v", prep)
	}
	if out := svc.Invoke(ctx, tool, args("hooks-pack")); out.IsError || out.Status != http.StatusCreated {
		t.Fatalf("active invoked: %+v", out)
	}
	if len(posts) != 1 {
		t.Fatalf("installs: %v", posts)
	}
	// Not a content pack: a member installs it in the Market.
	if prep := svc.Prepare(ctx, tool, args("shop-sync")); prep.Refusal == nil || prep.Refusal.Code != "MARKET_ONLY" ||
		!strings.Contains(prep.Refusal.Text, "/market/shop-sync") {
		t.Fatalf("integration: %+v", prep)
	}
}

# Messora developer tasks. Everything that needs a pinned tool runs it in
# Docker, so only Go (any version with GOTOOLCHAIN=auto), Node and Docker are
# required locally. Run every target from the repository root: the Go module
# is apps/backend (Go targets change into it), the panel apps/web, the API
# reference apps/docs, the site apps/website, the mobile app apps/mobile and
# the API spec packages/openapi.

BACKEND         := apps/backend
WEB             := apps/web
DOCS            := apps/docs
WEBSITE         := apps/website
MOBILE          := apps/mobile
SPEC            := packages/openapi/openapi.yaml
# Go packages, relative to $(BACKEND).
GO_PKGS         := ./cmd/... ./internal/... ./migrations/... ./status/...
GOLANGCI_IMAGE  := golangci/golangci-lint:v2.15.0
SQLC_IMAGE      := sqlc/sqlc:1.31.1
GITLEAKS_IMAGE  := zricethezav/gitleaks:v8.30.1
GOVULNCHECK     := golang.org/x/vuln/cmd/govulncheck@v1.10.0
GO_LICENSES     := github.com/google/go-licenses/v2@v2.0.1
HADOLINT_IMAGE  := hadolint/hadolint:v2.15.1
ACTIONLINT_IMAGE:= rhysd/actionlint:1.7.12
# golangci-lint's build and analysis caches (make lint), kept between runs.
LINT_CACHE      ?= $(HOME)/.cache/messora-lint
TRIVY_IMAGE     := aquasec/trivy:0.76.2
SQUAWK          := squawk-cli@2.73.0
NPM_LICENSES    := license-checker-rseidelsohn@5.0.1
# Minimum total statement coverage (unit + integration). Raised every phase.
COVERAGE_MIN    ?= 60
NPM_ALLOWED_LICENSES := MIT;Apache-2.0;ISC;BSD-2-Clause;BSD-3-Clause;0BSD;CC-BY-4.0;BlueOak-1.0.0;OFL-1.1
VERSION         ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)

.DEFAULT_GOAL := help

.PHONY: help
help: ## Show this help
	@grep -hE '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*## "}{printf "  \033[36m%-18s\033[0m %s\n",$$1,$$2}'

## ── Backend ──────────────────────────────────────────────────────────────────
.PHONY: build
build: ## Build the messora binary into ./bin
	cd $(BACKEND) && CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X github.com/furkanmeclis/messora-app-go/internal/app.Version=$(VERSION)" -o $(CURDIR)/bin/messora ./cmd/messora

.PHONY: test
test: ## Run unit tests
	cd $(BACKEND) && go test -race -count=1 $(GO_PKGS)

.PHONY: test-integration
test-integration: ## Run unit + integration tests against real PostgreSQL/Redis containers (needs Docker)
	cd $(BACKEND) && go test -race -count=1 -tags=integration -timeout 30m $(GO_PKGS)

.PHONY: cover
# The race/coverage run sends the campaign load test a smaller audience; the
# full 100,000-recipient criterion runs without -race in `make load-test`.
COVER_LOAD_RECIPIENTS ?= 10000

# The suite runs in shards. `rest` is every package but ./internal/app, in
# one `go test`; `app` is ./internal/app (the HTTP/worker integration suite,
# by far the longest), split into APP_SHARDS shards by scripts/go-shard.sh (a
# deterministic split by test name and the durations in
# scripts/go-shard-weights.txt). Each shard writes its own profile with
# -coverpkg=./internal/... and a manifest of the tests it ran; cover-gate
# checks that the app shards ran every test exactly once, merges the profiles
# (go tool cover sums the counts of identical blocks) and checks the total.
# The profiles and manifests are written to $(BACKEND) (go tool cover reads
# them inside the module).
# CI runs the shards as parallel jobs; `make cover` runs them here, one after
# the other.
COVER_REST_PKGS   = $(shell cd $(BACKEND) && go list $(GO_PKGS) | grep -v '/internal/app$$')
# CI runs 10 machines with 2 app shards each; locally one shard is the whole suite. APP_JOBS runs
# that many shards at once (separate processes, each with its own
# containers), e.g. make cover APP_SHARDS=20 APP_JOBS=2.
APP_SHARDS      ?= 1
APP_JOBS        ?= 1

cover: ## Integration tests with race detector + coverage gate (COVERAGE_MIN)
	rm -f $(BACKEND)/coverage-app-*.out $(BACKEND)/shard-app-*.manifest
	$(MAKE) cover-shard SHARD=rest
	seq 1 $(APP_SHARDS) | xargs -P $(APP_JOBS) -I{} $(MAKE) --no-print-directory cover-shard SHARD=app INDEX={} TOTAL=$(APP_SHARDS)
	$(MAKE) cover-gate

.PHONY: cover-shard
cover-shard: ## One coverage shard: SHARD=rest (all but ./internal/app) or SHARD=app INDEX=i TOTAL=n [JOBS=j side by side]
	@case "$(SHARD)" in \
	  app) MESSORA_LOAD_RECIPIENTS=$(COVER_LOAD_RECIPIENTS) ./scripts/go-shard.sh run $(or $(INDEX),1) $(or $(TOTAL),1) $(or $(JOBS),1);; \
	  rest) cd $(BACKEND) && MESSORA_LOAD_RECIPIENTS=$(COVER_LOAD_RECIPIENTS) go test -race -count=1 -tags=integration -timeout 40m -coverpkg=./internal/... -coverprofile=coverage-rest.out $(COVER_REST_PKGS);; \
	  *) echo "SHARD must be app or rest"; exit 2;; \
	esac

.PHONY: cover-gate
cover-gate: ## Check the app shards ran every test once, merge coverage-rest.out + coverage-app-*.out (in apps/backend), enforce COVERAGE_MIN
	@test -f $(BACKEND)/coverage-rest.out || { echo "$(BACKEND)/coverage-rest.out is required"; exit 1; }
	@./scripts/go-shard.sh check $(BACKEND)
	@cd $(BACKEND) && for f in shard-app-*.manifest; do p="coverage-app-$${f#shard-app-}"; p="$${p%.manifest}.out"; \
	  test -f "$$p" || { echo "$$f has no $$p"; exit 1; }; done
	@cd $(BACKEND) && { head -n 1 coverage-rest.out; tail -q -n +2 coverage-rest.out coverage-app-*.out; } > coverage.out
	@total=$$(cd $(BACKEND) && go tool cover -func=coverage.out | awk '/^total:/{sub("%","",$$3); print $$3}'); \
	echo "total coverage: $$total% (minimum $(COVERAGE_MIN)%)"; \
	awk -v t="$$total" -v m="$(COVERAGE_MIN)" 'BEGIN{exit (t+0 < m+0)}' || { echo "coverage below minimum"; exit 1; }

.PHONY: load-test
# CI runs it nightly, on release tags and on demand (.github/workflows/load.yml).
LOAD_RECIPIENTS ?= 100000
load-test: ## Campaign load criterion: LOAD_RECIPIENTS (100,000) recipients, no duplicate, no loss (no race detector)
	cd $(BACKEND) && MESSORA_LOAD_RECIPIENTS=$(LOAD_RECIPIENTS) go test -count=1 -tags=integration -timeout 25m -run '^TestCampaignLoadHundredThousand$$' ./internal/app/

.PHONY: tidy-check
tidy-check: ## Fail if go.mod/go.sum are not tidy
	cd $(BACKEND) && go mod tidy -diff

.PHONY: licenses
licenses: ## Fail on dependencies with forbidden or restricted licenses
	# github.com/segmentio/asm (via the MCP Go SDK) is MIT-0 upstream, but its
	# v1.2.1 module ships without a LICENSE file, so go-licenses cannot see it.
	cd $(BACKEND) && go run $(GO_LICENSES) check ./cmd/... ./internal/... --disallowed_types=forbidden,restricted --ignore github.com/furkanmeclis/messora-app-go --ignore github.com/segmentio/asm
	cd $(WEB) && npx -y $(NPM_LICENSES) --production --excludePrivatePackages \
	  --excludePackagesStartingWith "@img/sharp-libvips" --onlyAllow "$(NPM_ALLOWED_LICENSES)" >/dev/null
	cd $(DOCS) && npx -y $(NPM_LICENSES) --production --excludePrivatePackages \
	  --excludePackagesStartingWith "@img/sharp-libvips" --onlyAllow "$(NPM_ALLOWED_LICENSES)" >/dev/null

.PHONY: migrations-lint
migrations-lint: ## Lint SQL migrations for unsafe operations (squawk)
	npx -y $(SQUAWK) $(BACKEND)/migrations/*.sql

.PHONY: docker-lint
docker-lint: ## Lint Dockerfiles (hadolint)
	@for f in $(BACKEND)/Dockerfile $(WEB)/Dockerfile $(DOCS)/Dockerfile deployments/caddy/Dockerfile deployments/backup/Dockerfile deployments/extensions/Dockerfile; do echo "hadolint $$f"; docker run --rm -i $(HADOLINT_IMAGE) hadolint --failure-threshold warning - < $$f || exit 1; done

.PHONY: actions-lint
actions-lint: ## Lint GitHub Actions workflows (actionlint)
	docker run --rm -v "$(CURDIR)":/repo -w /repo $(ACTIONLINT_IMAGE) -color

.PHONY: image-scan
image-scan: ## Scan built images for HIGH/CRITICAL vulnerabilities with a fix available
	@for img in messora/messora:$${MESSORA_VERSION:-dev} messora/messora-web:$${MESSORA_VERSION:-dev} messora/messora-docs:$${MESSORA_VERSION:-dev}; do \
	  echo "trivy $$img"; docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$(CURDIR)/.trivyignore.yaml:/.trivyignore.yaml:ro" $(TRIVY_IMAGE) image --quiet --scanners vuln --ignorefile /.trivyignore.yaml \
	    --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 $$img || exit 1; done

.PHONY: config-scan
config-scan: ## Scan Dockerfiles and Compose for misconfigurations
	docker run --rm -v "$(CURDIR)":/src $(TRIVY_IMAGE) config --quiet --severity HIGH,CRITICAL --exit-code 1 \
	  --skip-dirs /src/reference --skip-dirs /src/$(WEB)/node_modules --skip-dirs /src/$(DOCS)/node_modules --skip-dirs /src/$(WEBSITE)/node_modules --skip-dirs /src/$(MOBILE)/node_modules /src

.PHONY: lint
lint: ## Run golangci-lint (pinned, in Docker)
	@# Runs as the host user so the shared module cache never gets root-owned files.
	@# Create the caches first: Docker would create a missing bind-mount source as root.
	@# The build and analysis caches persist in LINT_CACHE, so a second run
	@# only re-checks what changed.
	@mkdir -p "$$(go env GOMODCACHE)" "$(LINT_CACHE)/go-build" "$(LINT_CACHE)/golangci"
	docker run --rm -u "$$(id -u):$$(id -g)" -v "$(CURDIR)":/src -v "$$(go env GOMODCACHE)":/go/pkg/mod -w /src/$(BACKEND) \
	  -v "$(LINT_CACHE)/go-build":/cache/go-build -v "$(LINT_CACHE)/golangci":/cache/golangci \
	  -e HOME=/tmp -e GOPATH=/tmp/gopath -e GOMODCACHE=/go/pkg/mod -e GOCACHE=/cache/go-build -e GOLANGCI_LINT_CACHE=/cache/golangci -e GOTOOLCHAIN=auto -e GOFLAGS=-buildvcs=false \
	  $(GOLANGCI_IMAGE) golangci-lint run ./...

.PHONY: vuln
vuln: ## Scan Go dependencies for known vulnerabilities
	cd $(BACKEND) && go run $(GOVULNCHECK) $(GO_PKGS)

.PHONY: sqlc
sqlc: ## Regenerate type-safe query code from apps/backend/queries and migrations
	docker run --rm -u "$$(id -u):$$(id -g)" -v "$(CURDIR)/$(BACKEND)":/src -w /src $(SQLC_IMAGE) generate

.PHONY: sqlc-check
sqlc-check: ## Fail if generated sqlc code is out of date
	docker run --rm -u "$$(id -u):$$(id -g)" -v "$(CURDIR)/$(BACKEND)":/src -w /src $(SQLC_IMAGE) diff

.PHONY: api
api: ## Regenerate apps/backend/internal/api from packages/openapi/openapi.yaml
	cd $(BACKEND) && go tool oapi-codegen -config oapi-codegen.yaml $(CURDIR)/$(SPEC)

.PHONY: api-check
api-check: ## Fail if generated API code is out of date with the spec
	@sed 's#^output: .*#output: /tmp/messora-api.gen.go#' $(BACKEND)/oapi-codegen.yaml > /tmp/messora-oapi.yaml
	@cd $(BACKEND) && go tool oapi-codegen -config /tmp/messora-oapi.yaml $(CURDIR)/$(SPEC)
	@cmp -s /tmp/messora-api.gen.go $(BACKEND)/internal/api/api.gen.go || { echo "$(BACKEND)/internal/api is stale: run make api"; exit 1; }

.PHONY: api-docs
api-docs: ## Regenerate docs/API.md (public endpoint inventory), bin/openapi.public.json and bin/openapi.partner.json
	cd $(BACKEND) && go run ./cmd/apidocs -spec $(CURDIR)/$(SPEC) -md $(CURDIR)/docs/API.md -json $(CURDIR)/bin/openapi.public.json -partner-json $(CURDIR)/bin/openapi.partner.json -version $(VERSION)

.PHONY: api-docs-check
api-docs-check: ## Fail if a public operation is undocumented or docs/API.md is stale
	cd $(BACKEND) && go run ./cmd/apidocs -spec $(CURDIR)/$(SPEC) -md $(CURDIR)/docs/API.md -check

.PHONY: mobile-api
mobile-api: ## Regenerate apps/mobile/openapi.yaml (the x-mobile operations of packages/openapi/openapi.yaml)
	cd $(BACKEND) && go run ./cmd/mobileapi -spec $(CURDIR)/$(SPEC) -out $(CURDIR)/$(MOBILE)/openapi.yaml

.PHONY: mobile-api-check
mobile-api-check: ## Fail if apps/mobile/openapi.yaml is stale or an x-mobile operation breaks the subset's rules
	cd $(BACKEND) && go run ./cmd/mobileapi -spec $(CURDIR)/$(SPEC) -out $(CURDIR)/$(MOBILE)/openapi.yaml -check

.PHONY: extensions-check
extensions-check: ## Validate every folder of the extensions registry (extensions/; CI: the registry's Go tests)
	cd $(BACKEND) && go run ./cmd/extensions validate $(CURDIR)/extensions

BUILTINS_DIR := $(BACKEND)/internal/extensions/builtin/registry
.PHONY: builtins
builtins: ## Copy extensions/schema, every runtime: builtin folder and every bundled content pack into the main app (embedded; TestBuiltinCopyIsCurrent checks the copy)
	rm -rf $(BUILTINS_DIR)
	mkdir -p $(BUILTINS_DIR)
	cp -R extensions/schema $(BUILTINS_DIR)/schema
	@for d in extensions/*/; do \
		k=$$(basename $$d); \
		if grep -Eq '^(runtime:[[:space:]]*builtin|bundled:[[:space:]]*true)([[:space:]]|$$)' $$d/extension.yaml 2>/dev/null; then cp -R $$d $(BUILTINS_DIR)/$$k; echo "builtin $$k"; fi; \
	done
	@# Dotfiles (.DS_Store and the like) never enter the embedded copy.
	find $(BUILTINS_DIR) -name '.*' -type f -delete

.PHONY: meta-texts
meta-texts: ## Copy packages/meta-texts (Meta's account problems and events in six languages) into the panel and the mobile app
	cp packages/meta-texts/meta-texts.ts $(WEB)/src/i18n/meta-texts.gen.ts
	cp packages/meta-texts/meta-texts.ts $(MOBILE)/src/i18n/meta-texts.gen.ts
	cp packages/meta-texts/errors.json $(BACKEND)/internal/modules/whatsapp/metaerrors.json

.PHONY: meta-texts-check
meta-texts-check: ## Fail if the backend's copy of packages/meta-texts/errors.json is stale
	@cmp -s packages/meta-texts/errors.json $(BACKEND)/internal/modules/whatsapp/metaerrors.json || { echo "metaerrors.json is stale: run make meta-texts"; exit 1; }

CONTRACT_TEXTS := $(BACKEND)/internal/modules/billing/contracts/texts
.PHONY: contract-texts
contract-texts: ## Copy the distance sales agreement and the pre-information form (six languages) from the website into the backend (TestTextsAreCurrent checks the copy)
	@for l in tr en de fr it es; do mkdir -p $(CONTRACT_TEXTS)/$$l && \
	  cp $(WEBSITE)/src/content/legal/$$l/distance-sales.md $(WEBSITE)/src/content/legal/$$l/pre-information.md $(CONTRACT_TEXTS)/$$l/ || exit 1; done

.PHONY: help-articles
help-articles: ## Regenerate the search's list of help articles from apps/website/src/content/help (CI: the search package's tests)
	cd $(BACKEND) && go test ./internal/modules/search -run TestHelpArticlesAreCurrent -update

.PHONY: mail-preview
mail-preview: ## Render every e-mail template (TR/EN) into tmp/mail-preview with an index.html gallery
	cd $(BACKEND) && go run ./cmd/mailpreview -out $(CURDIR)/tmp/mail-preview

.PHONY: fmt
fmt: ## Format Go and frontend code
	cd $(BACKEND) && gofmt -w cmd internal migrations status
	cd $(WEB) && npm run format

## ── Frontend ─────────────────────────────────────────────────────────────────
.PHONY: web-install web-lint web-build
web-install: ## Install frontend dependencies from the lockfile
	cd $(WEB) && npm ci --no-audit --no-fund
web-lint: ## Lint and type-check the frontend
	cd $(WEB) && npm run lint && npm run typecheck
web-build: ## Production build of the frontend
	cd $(WEB) && npm run build

## ── API reference (apps/docs) ────────────────────────────────────────────────
.PHONY: docs-install docs-lint docs-build
docs-install: ## Install the API reference's dependencies from the lockfile
	cd $(DOCS) && npm ci --no-audit --no-fund
docs-lint: ## Lint and type-check the API reference
	cd $(DOCS) && npm run lint && npm run typecheck
docs-build: ## Production build of the API reference
	cd $(DOCS) && npm run build

## ── Links ────────────────────────────────────────────────────────────────────
.PHONY: links-check
links-check: ## No broken links: build + crawl the website (links, anchors, hreflang, 301s), then the app's links to its routes and the site
	cd $(WEBSITE) && npm ci --no-audit --no-fund && PLANS_API_URL=file:src/data/plans-fallback.json npm run build && npm run linkcheck:serve
	node $(WEB)/scripts/check-links.mjs --site-dist $(WEBSITE)/dist

## ── Content (screenshots, screencasts) ───────────────────────────────────────
.PHONY: help-screenshots meta-review-videos
help-screenshots: ## Help center screenshots (TR/EN) from the real panel on a throw-away stack → apps/website/src/assets/help
	scripts/content.sh help-screenshots.spec.ts
meta-review-videos: ## Meta App Review screencasts (TR/EN, MP4) on a throw-away stack with the fake Meta → META_REVIEW_OUT (not committed)
	scripts/content.sh meta-review.spec.ts

## ── Repository hygiene ───────────────────────────────────────────────────────
.PHONY: secrets-scan
secrets-scan: ## Scan the working tree for committed secrets
	docker run --rm -v "$(CURDIR)":/repo -w /repo $(GITLEAKS_IMAGE) dir . --no-banner --redact -c /repo/.gitleaks.toml

.PHONY: check
check: tidy-check api-check api-docs-check mobile-api-check meta-texts-check lint test web-lint docs-lint vuln licenses migrations-lint docker-lint actions-lint secrets-scan sqlc-check ## Fast local gate (no containers started)

## ── Stack ────────────────────────────────────────────────────────────────────
.PHONY: up down logs ps
up: ## Build and start the full stack
	@test -f .env || cp .env.example .env
	docker compose up -d --build
down: ## Stop the stack (data volumes are kept)
	docker compose down
logs: ## Follow logs of all services
	docker compose logs -f --tail=100
ps: ## Show service status
	docker compose ps -a

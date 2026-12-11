# syntax=docker/dockerfile:1
# messora-extensions (docs/EXTENSIONS.md): publishes the extensions registry
# into the database for the market, then runs the installed integrations
# (public :8090) and serves /healthz and /readyz (:9100).
# Build context: the repository root, so the backend's code and the
# registry (extensions/) are both in it:
#   docker build -f deployments/extensions/Dockerfile .
# Dockerfile.dockerignore next to this file keeps the context small.

FROM golang:1.27.5@sha256:69a66737734b5ce5a8fd0d5f4a6f2cfa052d4c5771d9617947b0603680551deb AS build
WORKDIR /src
ENV CGO_ENABLED=0 GOTOOLCHAIN=local GOFLAGS=-mod=readonly
COPY apps/backend/go.mod apps/backend/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY apps/backend/cmd ./cmd
COPY apps/backend/internal ./internal
COPY apps/backend/migrations ./migrations
COPY apps/backend/status ./status
COPY extensions /out/extensions
ARG VERSION=dev
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    go build -trimpath \
      -ldflags "-s -w -X github.com/furkanmeclis/messora-app-go/internal/app.Version=${VERSION}" \
      -o /out/messora-extensions ./cmd/extensions \
 && /out/messora-extensions validate /out/extensions

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=build /out/messora-extensions /usr/local/bin/messora-extensions
COPY --from=build /out/extensions /usr/share/messora/extensions
ENV EXTENSIONS_REGISTRY_DIR=/usr/share/messora/extensions
USER nonroot:nonroot
EXPOSE 8090 9100
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["/usr/local/bin/messora-extensions", "healthcheck", "http://127.0.0.1:9100/healthz"]
ENTRYPOINT ["/usr/local/bin/messora-extensions"]
CMD ["serve"]

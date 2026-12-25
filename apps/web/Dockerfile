# syntax=docker/dockerfile:1
# Messora panel + BFF (Next.js standalone server).

FROM node:26-slim@sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

FROM node:26-slim@sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The ids of server actions are salted with this key. Next.js makes up a new
# one per build, so every deploy broke the forms of tabs that were open. It
# is no secret: it ships in the (public) image either way, and no action of
# the panel closes over values it would encrypt.
RUN NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(node -p 'crypto.createHash("sha256").update("messora-panel-action-ids").digest("base64")')" npm run build

# Runtime: distroless Node (no shell, no npm, non-root UID 65532).
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:98f3e55809fbef854a14bbcfc7a83e70906ff818643b60ff1c997a1c9ff49ac9 AS run
WORKDIR /app
# Longer than Caddy keeps an idle connection (2 minutes): otherwise Node may
# close one in the moment Caddy sends a request on it, which answers 502.
ENV KEEP_ALIVE_TIMEOUT=150000
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=65532:65532 /app/.next/standalone ./
COPY --from=build --chown=65532:65532 /app/.next/static ./.next/static
COPY --from=build --chown=65532:65532 /app/public ./public
USER 65532:65532
EXPOSE 3000
CMD ["server.js"]

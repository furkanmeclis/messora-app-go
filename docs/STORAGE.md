# File storage

Messora keeps every file it stores — inbound WhatsApp media, contact import
files and their error reports, campaign export files and the organisation
logo — in an object store (`apps/backend/internal/platform/storage`). Two drivers exist:

| Driver | Use | Where files live |
|---|---|---|
| `local` (default) | self-hosted single server | the `messora-media` volume (`STORAGE_LOCAL_DIR`) |
| `s3` | SaaS, several servers, staging | two S3 buckets — AWS S3, Cloudflare R2 or MinIO |

Code never touches the file system for stored files; it calls
`storage.Store` (`Put`, `Get`, `Stat`, `Delete`, `PresignGet`, `PublicURL`,
`Ping`).

## Two classes of objects

| Class | Contents | How it is read |
|---|---|---|
| **private** | inbound media, imports, import error reports, exports | through an authenticated API route (visibility checked first), or a short-lived presigned URL |
| **public** | logos, template and campaign header images | `PUBLIC_ASSET_BASE_URL` (a CDN) or, without one, the app's `/media/p/<key>` route |

Private objects are never reachable without a check or a signature. Public
objects are tenant-scoped (`t/<tenant>/…`); nothing else is served from the
public route.

## Keys

New keys are tenant-scoped:

```
t/<tenant_id>/<kind>/<yyyy>/<mm>/<uuid>[.<ext>]
```

| kind | Written by |
|---|---|
| `media` | inbound WhatsApp media (worker, `messaging.DownloadMedia`) |
| `imports` | uploaded contact files, stored as CSV (workbooks are converted first) |
| `import-errors` | the error report of an import |
| `exports` | background campaign exports (CSV, XLSX, PDF) |
| `assistant` | files given to the assistant and those it prepared (docs/ASSISTANT.md); private, for their member only |
| `library` | media library files and their JPEG previews (docs/LIBRARY.md); one object per content and tenant, shared by rows with the same checksum |
| `previews/<kind>/…/<uuid>.<ext>.w640` | the small copy of an image under `media` or `library` ("Image previews" below); its key follows from the original's (`storage.PreviewKey`), nothing records it, and it is deleted with the original (`storage.DeleteWithPreview`) |
| `knowledge` | files of the AI knowledge base (docs/KNOWLEDGE.md); private, never offered for download, deleted with their source |
| `branding/logo-<version>` | the logo (public; a new key per upload so a CDN never serves a stale one) |

`storage.Key(tenantID, kind, ext)` builds keys. `storage.ValidateKey` refuses
`..`, `.` and empty segments, absolute paths, backslashes, control
characters, and segments starting with `_` or `.` or ending in `._meta`
(reserved by the local driver). `storage.CheckTenantKey(tenant, key)` refuses
keys outside `t/<tenant>/`; every read of a key taken from the database goes
through it.

**Tenant id.** `storage.TenantKey(ctx)` returns the tenant the context
carries (`storage.WithTenant`). `tenant.WithID` sets it together with the
database tenant, so every request (host → tenant middleware) and every job
(queue middleware) stores under `t/<tenant_id>/`. A context without a
tenant, or with a malformed id, fails closed: no key is built and no key is
accepted.

**Older files.** Keys written before the object store (`aa/bb/<uuid>-<hex>`
for media, `imports/uploads/<hex>.csv`, `exports/<id>.<format>`,
`branding/logo`) map one-to-one onto the same paths under
`STORAGE_LOCAL_DIR`, so an existing `MEDIA_DIR` keeps working with the local
driver without a migration. They belong to tenant #1 only
(`storage.LegacyTenant`, the tenant that took over the pre-tenancy data).

## Drivers

### local

- Objects are files under `STORAGE_LOCAL_DIR` (key `a/b/c` is
  `<dir>/a/b/c`); public objects under `<dir>/_public/`. A `<file>._meta`
  sidecar keeps the content type.
- Writes go to `<dir>/_staging/` and are renamed into place: a reader never
  sees a partial file, and a failed or cancelled write leaves nothing.
- **Presigned URLs** are app URLs signed with HMAC-SHA256:
  `<origin>/media/s/<key>?exp=<unix>&ct=<type>&cd=<disposition>&sig=<mac>`,
  where the origin is the host of the request that created the link (the
  tenant's own address, `storage.WithRequestHost`) or `PUBLIC_APP_URL`.
  **Tenant-bound (Phase 17 WP3):** the MAC also covers the object's tenant
  (the `t/<tenant>/` segment of the key, tenant #1 for legacy keys), the
  `/media/s/` route runs behind the tenant middleware, and a link whose
  object belongs to another tenant than the request host's is refused with
  403 — a valid link of tenant A does not open at tenant B's address. A
  context of one tenant cannot presign another tenant's object.
  `/media/p/` (public assets such as logos) stays host-agnostic.
  The MAC covers the key, the expiry, the content type and the disposition,
  so none can be changed. The `/media/s/` handler answers with Range
  support, the signed `Content-Type` and `Content-Disposition`,
  `X-Content-Type-Options: nosniff`, a sandboxing CSP,
  `Referrer-Policy: no-referrer` and `Cache-Control: private, max-age=60`;
  an expired or tampered link gets 403.
- The key is `MEDIA_SIGNING_KEY`, or — when unset — derived from
  `APP_ENCRYPTION_KEY` with HKDF-SHA256 (`messora media signing v1`).
  Changing it invalidates outstanding links only.
- Caddy routes `/media/*` to the Go API (`deployments/caddy/Caddyfile`).

### s3

- AWS SDK for Go v2 (`service/s3`, `feature/s3/transfermanager`).
  Uploads of unknown or large size go up as multipart uploads in 16 MiB
  parts; a failed upload is aborted, so no orphaned parts are billed.
- Every object is written with server-side encryption `AES256` (SSE-S3).
  `S3_SSE=none` disables the header for services that refuse it.
- Credentials: the default chain (environment, shared files, **EC2 instance
  role**, ECS task role) unless `S3_ACCESS_KEY_ID` and
  `S3_SECRET_ACCESS_KEY` are both set.
- R2 and MinIO: set `S3_ENDPOINT`; MinIO also needs
  `S3_FORCE_PATH_STYLE=true`. With a custom endpoint, request checksums are
  only sent when an operation requires them (compatibility).
- Presigned URLs are S3's own (SigV4), with `response-content-type` and
  `response-content-disposition`.

## Serving

`storage.Serve` answers a request with an object:

- local objects: `http.ServeContent` (Content-Length, Range, conditional
  requests);
- S3 objects: streamed through the API, a single `Range` passed on to the
  bucket (audio and video seeking keeps working);
- with `ServeOptions.Redirect`: a 302 to a presigned URL instead. Only for
  routes browsers call directly — the panel's BFF fetches API routes
  server-side and would follow a redirect with its own headers. The
  `/media/p/` fallback route redirects; the authenticated media, export and
  logo routes stream.

### Image previews

`internal/platform/mediapreview` serves the small copy of an image
(`?preview=true` on `GET /library/assets/{id}/content` and
`GET /conversations/{id}/media/{mediaId}`): scaled to fit 640 × 960 pixels,
upright, JPEG quality 80, or PNG when parts of it are transparent. The panel
shows it everywhere; the original loads when somebody opens or downloads it.

- It is made the first time somebody asks and stored next to the original,
  so files from before previews existed need no migration or background job.
  One preview is made at a time per API process, and requests for the same
  image share the work: opening old conversations is never a load spike.
- Animated GIF and WebP, images of at most 64 KB already within the box,
  files over 50 MB and files that cannot be read are served as they are.
  When storage fails, the original is shown with `no-store`.
- Previews do not count toward the plan's storage (tens of KB each) and are
  left out of data exports, which hold the originals. They go with their
  file, and with the workspace.

### Browser caching

A stored file never changes under its id, so the browser may keep what the
panel **shows** (previews, thumbnails, originals of pictures, video, audio):
`Cache-Control: private, max-age=86400, immutable` with an `ETag` derived
from the object's key; `If-None-Match` is answered with 304 before the bucket
is asked. A library picture has one address (`/bff/library/<id>?preview=1`),
whichever conversation shows it. **Downloads and exports stay `no-store`**
(`streamDownload` in the panel caches nothing unless a route says `shown`).

What this means for access:

- Every request that reaches the server is checked for its viewer first,
  also one that ends in 304. A member who lost access (removed, another
  department, a file made private) gets 404 for anything not loaded before.
- What a browser already loaded it may show again for up to a day. It is
  the same person on the same computer who has already seen it, and only
  under the file's unguessable address. The day is that bound; a longer one
  would save little.
- Signing out sends `Clear-Site-Data: "cache"`, so on a shared computer the
  pictures go with the session (over HTTPS, in browsers that support it;
  elsewhere the day applies).
- `private` keeps shared caches and CDNs out.

Files opened in their own tab keep `nosniff` and the sandboxing policy
(`default-src 'none'; sandbox`).

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `STORAGE_DRIVER` | `local` | `local` or `s3` |
| `STORAGE_LOCAL_DIR` | `MEDIA_DIR`, else `/var/lib/messora/media` | local objects, and scratch space (`_tmp/`) for every driver — the containers' root file system is read-only |
| `MEDIA_SIGNING_KEY` | derived from `APP_ENCRYPTION_KEY` | signs local download links (≥ 32 characters) |
| `S3_REGION` | `AWS_REGION` | bucket region (required for `s3`) |
| `S3_BUCKET_PRIVATE` | — | private bucket (required for `s3`) |
| `S3_BUCKET_PUBLIC` | — | public bucket (required for `s3`; must differ from the private one) |
| `S3_ENDPOINT` | AWS | `https://<account>.r2.cloudflarestorage.com`, `http://minio:9000` … |
| `S3_FORCE_PATH_STYLE` | `false` | `true` for MinIO |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | default chain | static credentials, both or neither |
| `S3_SSE` | `AES256` | `AES256` or `none` |
| `PUBLIC_ASSET_BASE_URL` | app `/media/p/` | CDN in front of the public bucket; `https` in production. Also read by `messora-web`: the panel's CSP allows its origin in `img-src` and `media-src` |

The API and the worker validate these at start-up and refuse to start with a
clear message (unknown driver, missing region or buckets, the same bucket
twice, half a key pair, a malformed endpoint or CDN URL, a short signing
key).

**Readiness.** `/readyz` of the API and the worker includes a `storage`
check: the local directory must be writable, or `HeadBucket` must succeed on
both buckets.

## AWS setup (staging)

Region `eu-central-1`:

| Resource | Name | Notes |
|---|---|---|
| private bucket | `messora-media-ACCOUNT_ID` | Block Public Access on, SSE-S3 default encryption |
| public bucket | `messora-public-ACCOUNT_ID` | Block Public Access on; read only by CloudFront through Origin Access Control |
| CDN | CloudFront distribution → `PUBLIC_ASSET_BASE_URL` (e.g. `https://cdn.messora.tech`) | **pending**: CloudFront is waiting for AWS account verification |
| instance role | `messora-staging-ec2` | read/write on both buckets; the SDK picks it up from the instance metadata service, so no keys are configured |

Environment of the staging stack (Dokploy *Environment* tab):

```sh
STORAGE_DRIVER=s3
S3_REGION=eu-central-1
S3_BUCKET_PRIVATE=messora-media-ACCOUNT_ID
S3_BUCKET_PUBLIC=messora-public-ACCOUNT_ID
# Once the CloudFront distribution exists:
# PUBLIC_ASSET_BASE_URL=https://cdn.messora.tech
```

Until `PUBLIC_ASSET_BASE_URL` is set, public assets are served by the app
under `/media/p/` (redirected to a presigned URL of the public bucket).

**The panel and the CDN.** `messora-web` gets the same variable
(docker-compose.yml passes the `.env` line through) and adds its origin
(scheme and host) to `img-src` and `media-src` of every page's
Content-Security-Policy; without it the browser blocks files addressed on
the CDN. A value that is not an absolute URL, or not https while the panel
runs on https, is ignored by the panel with an error in its log. The panel
never reads a public file's bytes with `fetch` or a canvas, so neither the
bucket nor the distribution needs a CORS rule.

The instance role needs, on both buckets:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:ListBucket", "s3:ListBucketMultipartUploads"],
      "Resource": ["arn:aws:s3:::messora-media-ACCOUNT_ID", "arn:aws:s3:::messora-public-ACCOUNT_ID"] },
    { "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
      "Resource": ["arn:aws:s3:::messora-media-ACCOUNT_ID/*", "arn:aws:s3:::messora-public-ACCOUNT_ID/*"] }
  ]
}
```

(`HeadBucket` is authorised by `s3:ListBucket`.) The public bucket's policy
grants `s3:GetObject` to the CloudFront service principal with the
distribution's ARN as `AWS:SourceArn` (OAC); nothing is public on the
bucket itself. Add a lifecycle rule that aborts incomplete multipart uploads
after a day as a safety net.

On EC2 with IMDSv2 inside Docker, the instance's metadata hop limit must be
at least 2, or the containers cannot reach the role's credentials.

## Tests

- Unit (`go test ./internal/platform/storage/` in `apps/backend`): keys and traversal, the
  local backend (put/get/stat/delete, failed writes, legacy layout), signed
  URLs (expiry, tampering, foreign keys), the `/media` handler, ranges,
  `Serve` for local and remote stores, ETags and 304. `mediapreview`: made
  once, fallbacks, storage failures, an image deleted meanwhile.
- Integration (`-tags integration`): the S3 backend against MinIO in a
  container (testcontainers) — SSE, multipart of unknown size and abort,
  presigned URLs with ranges and tampering, streaming and redirects, public
  URLs and the public fallback route.

## Still to do

- **Legacy keys:** drop the tenant #1 allowance for unprefixed keys once no
  installation has pre-tenancy files.
- **Presigned links from jobs** (no request) point at `PUBLIC_APP_URL`,
  which is not the tenant's address, so they would be refused there;
  nothing presigns local links outside a request today. When something
  does, it needs the tenant's primary domain (WP7).

## Lifecycle

Cleanups run once per tenant (the scheduler's per-tenant fan-out), each
touching only the objects under its tenant's prefix:

- exports are removed after `ExportRetention` (7 days) by
  `campaign:analytics_reconcile`;
- the assistant's prepared files go after 7 days, uploads never sent after a day,
  files of a deleted chat at the next run (`assistant:files_tick`, 15 minutes);
- contact imports that finished (or were uploaded and never started) more
  than 30 days ago lose their uploaded file, their error report and their
  row (`contacts:import_retention`, every 6 hours, `contacts.ImportRetention`).
  An import whose objects cannot be deleted keeps its row for the next run.

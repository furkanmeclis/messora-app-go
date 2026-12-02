# Media library

Every workspace has a shared media library (Phase 18 P9): campaign
images, product videos, catalogues and voice notes are uploaded once and
reused in campaigns, template examples, inbox replies, automation template
steps and offers. Code: `apps/backend/internal/modules/library`, page `/library`, the
shared picker `apps/web/src/components/media-library/`.

## Model

`media_assets` (migration 00048, tenant RLS):

| Column | Meaning |
|---|---|
| `kind` | `image`, `video`, `document`, `audio` (from the content type; HTML, SVG and other markup are refused) |
| `mime_type`, `size_bytes` | the stored type (images are sniffed from their bytes) and size, at most 100 MB |
| `width`, `height`, `duration_ms` | measured for images; for video and audio as the browser measured them |
| `checksum` | SHA-256 of the content (hex) |
| `storage_key`, `thumb_key` | private objects `t/<tenant>/library/<yyyy>/<mm>/<uuid>.<ext>`; images get a JPEG preview (longest edge 480 px) |
| `name`, `folder`, `tags` | rename, one level of folders, up to 20 lower-case tags |
| `owner_id`, `visibility` | **private** (only the uploader) or **team** (the whole workspace) |
| `use_count`, `last_used_at` | counted when a file is chosen (campaign, automation, offer, template example) or sent from the inbox |

`media_asset_uses` records what refers to a file now (campaigns,
automations and offers rewrite theirs on every save); `media_asset_meta`
caches Meta media ids per file and sending number.

## Rules

- **Visibility.** Every read takes the viewer: a private file is visible to
  its uploader only, in lists, details, downloads, links and when it is
  chosen for a send. Sends already queued by campaigns and automations use
  the file whatever its visibility later (it was checked when chosen).
- **Rights.** `library.read` (every role) lists, opens and picks files;
  `library.upload` (every role) uploads and edits or deletes one's own
  files; `library.manage` (owner, admin, manager) edits, shares and deletes
  every team file and changes the library settings. Only the uploader makes
  a file private again.
- **Dedupe.** Content is stored once per tenant. An upload whose content the
  viewer already sees (a team file or their own) answers that file with
  `deduplicated: true`. Content another user keeps privately gets a new row
  that shares the stored object; the object is deleted with its last row.
  Tenants never share objects.
- **Quota.** Library objects count toward the plan's `storage_bytes` (once
  per object, with the preview). An upload that would pass it answers 409
  `PLAN_LIMIT_REACHED` (resource `storage_bytes`), checked under the
  tenant's storage lock. The page shows the workspace's usage and limit.
- **Settings** (`/settings/library` and the library page; `GET /library`,
  `PUT /library/settings`, settings key `library`): `share_by_default` (default on) — new uploads are team files
  unless the uploader keeps them private. The pickers' "Share with team"
  option starts from it.
- **Delete.** While a campaign that has not finished, an active automation
  or an offer that has not expired uses the file, `DELETE` answers 409
  `ASSET_IN_USE` with the uses in `details`; `?force=true` deletes anyway
  and those sends fail with `LIBRARY_ASSET_DELETED`. Template examples are
  copied by Meta and never block a delete.
- **Links.** `POST /library/assets/{id}/link` signs a download link (1 hour
  by default, at most 7 days). Local links are tenant-bound (docs/STORAGE.md
  WP3): they open only at the workspace's own address (or the shared app
  host for the session's tenant), never at another workspace's.

## WhatsApp limits

The library keeps files WhatsApp cannot send (a 20 MB image, a WAV file).
Limits are checked when a file is used — in the picker (with a message
naming the limit) and again on the server when a message is queued and
when a campaign, automation or offer is saved:

| Use | Accepted |
|---|---|
| image | JPEG, PNG; ≤ 5 MB; ≤ 4096 px on an edge — or any JPEG, PNG or WebP measured at upload (≤ 40 M pixels), sent as a prepared copy |
| video | MP4, 3GPP (H.264 + AAC); ≤ 16 MB |
| audio | AAC, AMR, MP3, M4A, OGG (Opus); ≤ 16 MB |
| document | PDF, Word, Excel, PowerPoint, text; ≤ 100 MB |

Source: Meta's Cloud API media reference, "Supported media types".

An image beyond these limits (a 5120 px phone photo, a 9 MB JPEG, a WebP)
is still usable when it decoded at upload: when it is sent (and when it
becomes a template example) the server uploads a copy instead of the
original, scaled to fit 4096×4096 on white and encoded as a JPEG of at most
5 MB (quality 85 stepping down, then smaller). The stored original stays as
it is; the copy is made once per sending number, like any Meta upload
below. GIFs (their animation would be lost), images that never decoded and
images over 40 M pixels are refused as before.

## Sending library files

Media names a library file with `asset_id` instead of `id` or `link`:
`MediaRef.asset_id` (messages, inbox replies), `TemplateHeaderMedia.asset_id`
(template headers and carousel cards in campaigns, inbox template replies,
automation `send_template` steps) and `Offer.image_asset_id`.

The stored message keeps `messora_asset_id`; right before the message goes
to Meta, `messaging.Send` asks the library for a Meta media id **of the
sending number**:

1. a cached id in `media_asset_meta` that stays valid for at least another
   day is reused;
2. otherwise the file is uploaded from the library (`POST /<number>/media`)
   and the id cached with `expires_at = now + 30 days`.

Meta: "Media IDs returned by the API expire after 30 days" and uploaded
files "persist for 30 days, unless they are deleted earlier" (Cloud API
media reference); uploaded media is tied to the number that uploaded it,
hence the cache per number. The one-day margin keeps a message queued now
from going out with an id that lapses meanwhile; a long campaign renews
the id once it is inside the margin. When Meta refuses a media id (131053,
131052) the cached id is dropped and the next send uploads again. A
campaign of 100 000 recipients uploads its header image once per number.

## Template headers in the inbox

A template sent with a library header (inbox, campaigns, automation
steps) records the file in its snapshot (`header.media.asset_id`, or a
card's, with `mime_type` and `filename`; docs/WHATSAPP.md). The bubble
loads an image header from
`GET /library/assets/{id}/content?conversation_id=<conversation>`: the
file opens there when the viewer reads that conversation and one of its
template messages showed it, even if it is another member's private file
(the message was sent). Without `conversation_id`, or for a conversation
that never showed it or the viewer cannot read, visibility applies as
usual (404); it never reaches another tenant's file.

## Template examples

`POST /templates/samples/library` (`{account_id, asset_id}`) uploads a
library image, video or document as a media-header template's example
(Meta's resumable upload) and returns the handle, like the raw upload.

## Search

Library files are a search kind (`library`, P5): triggers on
`media_assets` queue them in `search_outbox` (name, folder, tags,
visibility, owner); documents carry `visibility` and `owner`, and every
search adds `visibility = "team" OR owner = "<caller>"` to the tenant
filter (the hit is checked again after the engine). Results open
`/library?asset=<id>`; the command palette's "Upload a file" quick action
(`library.upload`) opens `/library?upload=1` with the upload area focused.
`library.Service.SetObserver` also receives `library.asset.created`,
`.updated` and `.deleted` after each commit.

## API

| Operation | Permission |
|---|---|
| `GET /library` (usage, folders, tags, settings) | `library.read` |
| `PUT /library/settings` | `library.manage` |
| `GET /library/assets` (`q`, `kind`, `visibility`, `folder`, `tag`, `owner_id`, cursor) | `library.read` |
| `POST /library/assets?filename=…` (raw body; `visibility`, `folder`, `tags`, `width`, `height`, `duration_ms`) | `library.upload` |
| `GET /library/assets/{id}` (with `uses`) | `library.read` |
| `PATCH /library/assets/{id}` (`name`, `folder`, `tags`, `visibility`) | `library.upload` (own) / `library.manage` (team) |
| `DELETE /library/assets/{id}?force=` | `library.upload` (own) / `library.manage` (team) |
| `GET /library/assets/{id}/content?thumbnail=&download=&conversation_id=` | `library.read` |
| `POST /library/assets/{id}/link` | `library.read` |

Session only for now (not part of the public API); API keys send library
files by `asset_id` (team files).

## Tests

`apps/backend/internal/app/library_integration_test.go`: upload, preview and dedupe;
private vs team (another member cannot list, open, download or choose a
private file); editing rights and filters; inbox sends reusing the Meta id
per number and renewing it near expiry; WhatsApp limit refusals; campaigns
with a library header (one upload for the whole campaign), where-used and
the in-use delete warning; automations, forced delete and the shared
object; tenant-bound links; tenant isolation; settings and the storage
quota; template headers from the library (snapshot, a private header
opened through its conversation, another conversation or tenant refused).
Frontend unit tests for the WhatsApp limits and the picker's
save/share choices; E2E `library.spec.ts`.

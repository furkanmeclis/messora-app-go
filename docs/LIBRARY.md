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
| `storage_key`, `thumb_key` | private objects `t/<tenant>/library/<yyyy>/<mm>/<uuid>.<ext>`; images get a JPEG thumbnail for lists (longest edge 480 px); larger previews are made on demand (docs/STORAGE.md "Image previews") |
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

## Images of synced templates

Meta names a template's example image by an address on its CDN that
expires. `POST /library/template-media` (`channels.manage` and
`library.upload`) copies the header images of the synced templates, carousel
cards included, to the team's files: each content once, named
`<template>_<language>`, in the given folder, and recorded as a use of the
template. This import, which a member starts, does not copy videos and
documents; the background job below does.

- In the panel: **Get template images** on the library page syncs every
  account and then saves the images; the choice **Also save images to the
  library** beside the sync buttons (templates, phone numbers) does the same
  after a sync. The choice is kept in the browser and starts off.
- Only https addresses on Meta's CDN are fetched (`platform/safehttp`), at
  most 8 MB each. A broken image is counted (`failed`) and stops nothing; a
  full plan stops the import (`storage_full`).
- A request starts downloads for 20 seconds and reports the templates it did
  not reach (`remaining`); the panel asks again. Templates that already have
  a saved image come last and are looked at again, because Meta's image may
  have been replaced.

## The file behind a template

Whoever sends a template with a media header would have to pick the same file
again each time. `template_files` (migration 00295) therefore keeps the
library file of a template's header (slot 0) and of each carousel card
(slot 1…), by account, template name and language, so syncs leave it alone.
`GET /templates` and `GET /templates/{id}` return it as `files`, only the files
the caller may see, and the panel chooses it already in the campaign wizard,
the inbox, tickets and automation steps, the app in campaigns and the inbox. A
send still names its file itself.

Where it comes from (`source`):

| Source | When |
|---|---|
| `sample` | the example the template was submitted or edited with here. Meta takes examples as opaque handles: `template_sample_files` remembers for 180 days which library file a handle (its SHA-256) stands for |
| `campaign` | the file of the last campaign with the template |
| `meta` | a copy of the example Meta serves, as a team file `<template>_<language>`: images, videos and documents up to 16 MB, stored once per content and within the plan's storage |
| `none` | nothing was found; looked for again after a day |

The job `library:template_files` (`FillTemplateFiles`) follows every sync and
looks only for what is missing. Meta signs its addresses anew with each read,
so an address is compared without its signature. A file is copied again only
when the address *and* Meta's date of the last change are newer. A file deleted
from the library leaves an empty entry and is not brought back. An edit keeps
the file of an example that stayed, also when its card moved, and takes the
new one for the others. A full plan stops the copies and never a template.

## WhatsApp limits

The library keeps files WhatsApp cannot send (a 20 MB image, a WAV file).
Limits are checked when a file is used — in the picker (with a message
naming the limit) and again on the server when a message is queued and
when a campaign, automation or offer is saved:

| Use | Accepted |
|---|---|
| image | JPEG, PNG; ≤ 5 MB; ≤ 4096 px on an edge; 8-bit RGB or RGBA — or any JPEG, PNG or WebP measured at upload (≤ 40 M pixels), sent as a prepared copy |
| video | MP4, 3GPP (H.264 + AAC); ≤ 16 MB |
| audio | AAC, AMR, MP3, M4A, OGG (Opus); ≤ 16 MB |
| document | PDF, Word, Excel, PowerPoint, text; ≤ 100 MB |

Source: Meta's Cloud API media reference, "Supported media types"
(checked December 2026): images are JPEG, PNG or static WebP of at most
5 MB, "Images must be 8-bit, RGB or RGBA", and "Animated WebP images, files
that cannot be decoded as valid WebP, and images over 4,096 pixels on an
edge are rejected." Meta turns a static WebP into a JPEG itself; Messora
sends its own prepared copy instead, so a WebP behaves the same in messages
and template examples.

### Prepared copies (`internal/platform/imageprep`)

An image WhatsApp would refuse as it is goes out as a prepared copy; the
stored original is never changed and **nothing is ever cropped** — the
whole picture always stays in the frame. The server reads the file's header
first (format, size, bit depth, colour model, EXIF orientation, frames) and
sends the original when it already fits (JPEG or PNG, ≤ 5 MB, ≤ 4096 px,
8-bit RGB/RGBA, upright). Otherwise the copy is:

1. **upright** — the EXIF orientation (1–8, JPEG APP1, PNG `eXIf`, WebP
   `EXIF`) is applied, so a portrait phone photo is not sent sideways (the
   copy carries no orientation tag); library previews are turned the same
   way;
2. **on white** — transparent pixels (PNG, WebP alpha) become white;
3. **fitted** — scaled down (never up) to fit 4096×4096 with its aspect
   ratio, Catmull-Rom;
4. **encoded within 5 MB** — a PNG that needs no scaling first tries to stay
   a lossless 8-bit RGB PNG (a 16-bit, grayscale or palette PNG within the
   limit stays a PNG); otherwise a JPEG, quality 90, 85 … 60, and only when
   quality 60 is still too big is the image made smaller (by the square root
   of the overshoot, 10–50 % at a time) and tried again.

CMYK and YCCK JPEGs (print exports), grayscale JPEGs and 12-bit JPEGs are
converted to RGB; progressive JPEGs are read like any other. GIFs are never
sent as images (an animated GIF would show one still frame): the message
says to send it as an MP4 video or save it as a JPEG or PNG; animated WebPs
get the same answer.

Memory stays bounded: the pixel count is read from the header before
anything is decoded — at most 40 M pixels, and 20 M for 16-bit images
(8 bytes a pixel), so one decode takes at most 160 MB — and at most two
images are decoded at once per process (the others wait, cancellable with
their request).

The copy is made when a library file is sent (once per sending number, like
any Meta upload below) and when it becomes a template example. **Direct
uploads** outside the library use the same engine: a template example
uploaded without library rights or by an API key (`POST /templates/samples`,
images up to 50 MB) and a JPEG or PNG attached in the inbox or a campaign without
saving (`POST /media`, up to 50 MB).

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
loads the small copy of an image header from
`GET /library/assets/{id}/content?preview=true`, one address for every
conversation, so the browser loads a campaign's image once. When the viewer
does not see the file in the library, the bubble asks again with
`conversation_id=<conversation>`: the file opens there when the viewer reads that conversation and one of its
template messages showed it, even if it is another member's private file
(the message was sent). Without `conversation_id`, or for a conversation
that never showed it or the viewer cannot read, visibility applies as
usual (404); it never reaches another tenant's file.

## The picker

Every place that chooses a file for WhatsApp uses the same picker
(`apps/web/src/components/media-library/picker.tsx`): template headers and
carousel cards, campaign and automation media, the inbox composer and
template sender, offers. Its Upload tab uploads **as soon as a file is
chosen or dropped** — there is no separate "Upload" step — with a progress
bar, Cancel, and "Try again" when it fails. "Save to library" and "Share
with the team" are chosen **before** the file, above the drop area: they
start from the defaults (images and videos saved, sharing from the
workspace setting), and left untouched the file's own type decides (a PDF
in the inbox is not saved). A saved file goes through the same upload as
the library page (`uploadToLibrary`: measuring, the "already in the
library" notice, WhatsApp's limits on the stored file, the preview); with
saving off the caller's own upload runs (Meta directly). The template builder
always saves (`alwaysSave`). The file is
checked before anything is sent: kind, GIFs, the type, and the upload
limits (100 MB into the library, 50 MB for a direct image); a big photo or
a WebP is not refused there, the server prepares it. The template builder
says "wait until the example has finished uploading" instead of "upload an
example" when the form is submitted mid-upload.

The app's picker (`apps/mobile/src/features/library/picker.tsx`) also
uploads at once from the camera, photos or files, with "Share with the
team" chosen first, progress, Cancel, "Try again", the "already in the
library" notice and the same WhatsApp limits (`limits.ts`).

## Template examples

`POST /templates/samples/library` (`{account_id, asset_id}`) uploads a
library image, video or document as a media-header template's example
(Meta's resumable upload) and returns the handle, like the raw upload.

The raw upload (`POST /templates/samples`) also goes to the library, as a team
file, whoever sends it: a template is the whole team's, so is its example.
Without room in the plan the example still counts, and only the library copy is
left out. Both ways remember the file for the template (above).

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
| `GET /library/folders` (every folder, with its file count) | `library.read` |
| `POST /library/folders` (`path`) | `library.upload` |
| `PATCH /library/folders` (`path`, `new_path`: files and subfolders go along) | `library.upload` (own, nothing of others inside) / `library.manage` |
| `DELETE /library/folders?path=` (files go to the folder above) | same as `PATCH` |
| `GET /library/assets` (`q`, `kind`, `visibility`, `folder`, `tag`, `owner_id`, cursor) | `library.read` |
| `POST /library/assets?filename=…` (raw body; `visibility`, `folder`, `tags`, `width`, `height`, `duration_ms`) | `library.upload` |
| `GET /library/assets/{id}` (with `uses`) | `library.read` |
| `PATCH /library/assets/{id}` (`name`, `folder`, `tags`, `visibility`) | `library.upload` (own) / `library.manage` (team) |
| `DELETE /library/assets/{id}?force=` | `library.upload` (own) / `library.manage` (team) |
| `GET /library/assets/{id}/content?thumbnail=&preview=&download=&conversation_id=` | `library.read` |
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
`apps/backend/internal/platform/imageprep`: oversized JPEGs scaled without
cropping, quality stepping before scaling, transparent PNGs on white, PNGs
over the size only, 16-bit PNGs, CMYK, grayscale and progressive JPEGs, all
eight EXIF orientations, WebP, animated GIF/WebP refusals, huge pixel counts
refused from the header, the decode slots. Frontend unit tests for the
WhatsApp limits, the checks on a picked file and the picker's save/share
choices (`media-library.test.ts`), the app's limits
(`library-limits.test.ts`); E2E `library.spec.ts` (a file picked in a
campaign or a template header uploads with no second click).

# Operating Messora

Everything an operator needs after `docker compose up -d --build`: going
live on a domain, backups, upgrades, monitoring and troubleshooting.

## 1. Going live

The multi-tenant installation (platform domain, wildcard and custom-domain
certificates, Dokploy) is described in [INSTALL.md](INSTALL.md); staging on
AWS in [STAGING_AWS.md](STAGING_AWS.md). The steps below are the minimal
single-domain path.

1. A Linux server with Docker Engine 26+ and Compose 2.24+, 2 vCPU / 4 GB RAM
   at least (the default container limits add up to about 3.7 GB), and a
   DNS name pointing at it.
2. In `.env`:

   ```dotenv
   SITE_ADDRESS=messora.example.com
   PUBLIC_APP_URL=https://messora.example.com
   APP_ENV=production
   ```

   Caddy obtains and renews a Let's Encrypt certificate automatically
   (ports 80 and 443 must be reachable from the internet).
3. `docker compose up -d --build`, then open the platform admin bootstrap
   link printed by `docker compose logs messora-migrate`
   (`https://admin.<TENANT_BASE_DOMAIN>/bootstrap?token=…`, valid 24 hours) or
   run `docker compose exec -T messora-api messora admin create --email you@example.com --password-stdin`.
   Platform admins must set up two-factor authentication at their first
   sign-in. Companies are created in the admin panel (with an owner
   invitation) or by self sign-up on `app.<TENANT_BASE_DOMAIN>`, the shared
   app host where every company works; only Kurumsal companies also get
   their own sub-domain and custom domains (docs/PHASE-17.md §5.14).
4. Connect WhatsApp: Channels → connect account, then enter the webhook values
   from Channels → Webhook in the Meta App dashboard. See
   [WHATSAPP.md](WHATSAPP.md) — including the manual smoke test with a test
   number before messaging customers.
5. Optional: SMTP (`SMTP_*`) for invitations and password reset.

Secrets you leave empty in `.env` are generated once by `messora-init` and
kept in the `messora-secrets` volume. Values you set in `.env` win.

### Resource limits

Each service has memory and CPU limits suitable for a small server. Raise
memory with `MEM_<SERVICE>` in `.env` (e.g. `MEM_POSTGRES=4g`,
`MEM_MESSORA_WORKER=1g`) or override anything in a
`docker-compose.override.yml`. Logs rotate at 20 MB × 5 files per container.

PostgreSQL's memory follows `PG_SHARED_BUFFERS` (default 128MB),
`PG_EFFECTIVE_CACHE_SIZE` (512MB), `PG_WORK_MEM` (8MB) and
`PG_MAX_CONNECTIONS` (100); keep `shared_buffers` at about a quarter of
`MEM_POSTGRES`. Each API and worker process opens at most `DB_MAX_CONNS`
(20) connections per pool; a worker at least one per task slot + 2
(`WORKER_CONCURRENCY` + `WORKER_INTERACTIVE_CONCURRENCY` + 2, 42 by default),
so that its tasks never wait for each other's connections. Count them against
`PG_MAX_CONNECTIONS` before adding a second worker or more slots.

**8 GB / 2 vCPU host shared with Dokploy** (staging; Dokploy, its database
and Traefik take about 1.5 GB):

| Service | `MEM_*` | Notes |
|---|---|---|
| postgres | `2g` | `PG_SHARED_BUFFERS=512MB`, `PG_EFFECTIVE_CACHE_SIZE=1536MB` |
| redis | `512m` | queues and caches; `noeviction` |
| messora-api | `768m` | |
| messora-worker | `1g` | `WORKER_CONCURRENCY=20`; as many slots again for replies (`WORKER_INTERACTIVE_CONCURRENCY`) |
| messora-scheduler | `128m` | |
| messora-web | `768m` | |
| messora-docs | `384m` | the API reference (`/docs/api`) |
| centrifugo | `256m` | |
| meilisearch | `1g` | search engine; indexing memory capped at 256 MiB in its config |
| caddy | `128m` | |
| backup | `256m` | only busy while dumping |

That is about 6.8 GB of limits; actual use at rest is far lower. CPU
limits are per container (at most 2), so the host's two cores are shared
by the kernel's scheduler.

## 2. Backups

### Nightly database dump to S3 (multi-tenant / Dokploy)

The `backup` service (`deployments/backup`, Compose profile `backup`) dumps
the database every night and uploads it to S3. Enable it in `.env`:

```dotenv
COMPOSE_PROFILES=backup
BACKUP_S3_BUCKET=messora-media-ACCOUNT_ID
BACKUP_S3_PREFIX=ops/backups/postgres     # default
BACKUP_AT=02:30                           # UTC, default
BACKUP_RUN_ON_START=true                  # one dump right after each deploy
# S3_REGION (or AWS_REGION) is reused; BACKUP_S3_ENDPOINT for R2 / MinIO;
# BACKUP_AWS_ACCESS_KEY_ID / BACKUP_AWS_SECRET_ACCESS_KEY only without an
# instance role. BACKUP_S3_SSE=AES256 (default) or none.
```

Each run: `pg_dump --format=custom` into the `backup-work` volume,
`pg_restore --list` to prove the archive is readable, upload to
`s3://<bucket>/<prefix>/messora-<UTC stamp>.dump` with SSE and a `sha256`
metadata entry, then the local file is removed. A failed night is retried
the next day; the container turns **unhealthy** after 26 hours without a
successful dump (alert on it). One dump now:
`docker compose run --rm backup once`.

Retention is an S3 lifecycle rule on the prefix, e.g. expire after 30 days:

```bash
aws s3api put-bucket-lifecycle-configuration --bucket messora-media-ACCOUNT_ID \
  --lifecycle-configuration '{"Rules":[{"ID":"messora-db-backups","Status":"Enabled",
  "Filter":{"Prefix":"ops/backups/postgres/"},"Expiration":{"Days":30}}]}'
```

(This replaces the bucket's lifecycle configuration: merge it with rules
the bucket already has.) The instance role needs `s3:PutObject` on the
prefix; restores need `s3:GetObject`. A dedicated backup bucket (another
account or region, object lock) is better for production than a prefix of
the media bucket.

**Not in the dump:** the secrets (`APP_ENCRYPTION_KEY` decrypts the stored
credentials, so it must not sit next to the dumps; keep it in the Dokploy
environment and a password manager), media (in S3 already: enable bucket
versioning) and Redis.

**Restore from S3** into a running stack:

```bash
aws s3 cp s3://messora-media-ACCOUNT_ID/ops/backups/postgres/messora-<stamp>.dump /tmp/db.dump
docker compose stop messora-api messora-worker messora-scheduler
docker compose exec -T postgres sh -c 'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < /tmp/db.dump
docker compose up -d     # messora-migrate brings an older dump up to date
```

The secrets of the installation the dump came from must be in place (the
same `APP_ENCRYPTION_KEY`; the role passwords are set by `messora migrate`
on every run).

### Full backup on the host (single server)

```bash
scripts/backup.sh /srv/backups          # database + secrets + media
```

A backup directory contains:

| File | Contents |
|---|---|
| `database.dump` | `pg_dump` (custom format) taken while the stack runs |
| `secrets.tar.gz` | the `messora-secrets` volume — **includes `APP_ENCRYPTION_KEY`** |
| `media.tar.gz` | files of the local storage driver (media, imports, exports, logos); with `STORAGE_DRIVER=s3` back up the buckets instead (versioning or replication, see [STORAGE.md](STORAGE.md)) |
| `manifest.txt`, `SHA256SUMS` | version, schema version, checksums |

Without the secrets archive, encrypted data (WhatsApp tokens, TOTP secrets,
webhook signing secrets) is lost; with it, anyone can read that data. Encrypt
backups and keep a copy off the server, e.g.:

```bash
scripts/backup.sh /srv/backups && \
  tar -C /srv/backups -cz "$(ls -t /srv/backups | head -1)" | age -r <recipient> > backup.tgz.age
```

Schedule it with cron (daily) and prune old backups. Redis is not backed up:
it only holds queues, caches and rate-limit state; the reapers recreate
queued work from PostgreSQL after a restore.

### Restore

```bash
scripts/restore.sh /srv/backups/messora-20261123-101500 --yes
```

The script verifies checksums, stops the application services, replaces the
secrets and media volumes, aligns the database role's password with the
restored secrets, replaces the database, and starts everything (migrations
bring an older backup up to the running version). On a new server: clone the
repository, copy your `.env`, run `docker compose up -d --build` once, then
restore.

**Rehearsal.** `scripts/backup-restore-test.sh` installs a throw-away stack,
writes marker data, backs up, destroys every volume, installs fresh (new
secrets, empty database), restores and verifies the data, the media and the
encryption key. CI runs it on every change; run it yourself after changing
anything in the deployment.

## 3. Upgrades

```bash
scripts/backup.sh /srv/backups     # always back up first
git pull
docker compose up -d --build
docker compose ps                  # every service healthy
```

**On Dokploy** (multi-tenant), per release:

1. Read the release's CHANGELOG entry (new environment variables, manual
   steps) and add new variables to the Environment tab.
2. Take a dump: `docker compose run --rm backup once` (Dokploy terminal on
   the host, in the application's directory, with
   `-f docker-compose.dokploy.yml`).
3. Point the Compose application at the new tag or branch and **Deploy**
   (Dokploy runs `docker compose up -d --build`). The migration job runs
   first: `messora-migrate` must exit 0 before `messora-api`,
   `messora-worker` and `messora-scheduler` are recreated (they wait on
   `service_completed_successfully`); if it fails the deploy stops there.
   Its log: `docker compose logs messora-migrate`.
4. `messora-init` rewrites Centrifugo's configuration on every deploy (new
   origins after a `TENANT_BASE_DOMAIN` change); restart Centrifugo when it
   changed: `docker compose restart centrifugo`.
5. Check: every service healthy, `https://admin.<base>/login` loads, one
   company panel shows "Live", `curl -s -o /dev/null -w '%{http_code}'
   https://hooks.<base>/meta/does-not-exist` answers 404 from the API.

`messora-migrate` applies database migrations before the API, worker and
scheduler start. Migrations are forward-only in production and written to
avoid long locks; read [CHANGELOG.md](../CHANGELOG.md) before upgrading
across several releases. To roll back, restore the backup taken before the
upgrade and check out the previous release.

The worker finishes in-flight jobs on shutdown (`SHUTDOWN_TIMEOUT`, 30 s;
the container's stop grace period is 45 s). A message that was being sent
when a worker was killed is never sent twice: it becomes `unknown` and is
reconciled from Meta's status webhook.

### Search (Meilisearch)

The panel's ⌘K search and `GET /api/v1/search` use a bundled Meilisearch
(`meilisearch` service, image pinned in `docker-compose.yml`, data in the
`meili-data` volume). It is on the `internal` network only: nothing outside
the API and the worker can reach it, and the browser never talks to it.
`messora-init` generates `MEILI_MASTER_KEY` (or takes it from `.env`) and
writes the engine's config file (production mode, no telemetry, 256 MiB
indexing memory, two indexing threads).

- **Indexing:** triggers on the searchable tables (contacts, conversations,
  messages, groups, segments, tags, phone numbers, campaigns, templates,
  automations, offers, library files, AI agents, webhooks, members, quick
  replies, support tickets) queue
  changed records in `search_outbox`; the worker's search relay turns them
  into tenant-tagged `search:sync` tasks within a second.
  Campaign sends are not indexed; messages of the last six months are
  (platform setting `search.message_months`, 1–60). Of a support ticket only
  the subject and the number are indexed, and nothing of a ticket that came
  by e-mail and has no workspace.
- **Not indexed:** ready-made automations, the market's extensions and the
  help articles are matched when someone searches, so a change of the
  market's rollout or of a plan applies at once. The help articles come from
  `apps/website/src/content/help`: after a change of a title or description
  run `make help-articles` (the search package's tests fail otherwise). They
  are found only while the platform's help address is Messora's own help
  center.
- **The engine is optional at run time.** While it is down the readiness
  check reports `search: degraded` (the container stays healthy), searches
  answer contacts from PostgreSQL and the kinds that are not indexed
  (`engine: database`), and the queue waits
  in `search_outbox`; indexing resumes when the engine is back.
- **Rebuild:** `docker compose exec messora-worker messora search reindex
  [--tenant <id or slug>]`. The hourly `search_reconcile` job also rebuilds
  a workspace whose documents are missing, of an older schema version, or a
  week old, and removes messages past the window; `search_maintenance`
  reapplies the index settings and purges deleted workspaces. After a
  release with new record types the types before stay searchable: the new
  ones appear once the worker has created their indexes and the reconcile
  run has filled them (within the hour). Losing the `meili-data` volume
  loses nothing: the next reconcile run rebuilds it.
- **Switching it off:** set `MEILI_URL=` (empty) in `.env` and stop the
  service; search then covers contacts and the kinds that are not indexed.
- Metrics: `messora_search_relayed_total`, `messora_search_backlog`
  (worker).

## 4. Monitoring

- `docker compose ps` — every service has a health check.
- Platform admin panel → System health shows each component (database,
  schema, Redis, worker, scheduler, Centrifugo), queues, failed jobs and
  versions; companies no longer see infrastructure. The public status page
  is `status.<TENANT_BASE_DOMAIN>` (see "Durum sayfası" below).
- `docker compose exec messora-api messora healthcheck http://127.0.0.1:9100/status`
  checks the whole stack from inside.
- Prometheus metrics on port 9100 of `messora-api`, `messora-worker` and
  `messora-scheduler` (not published; attach a Prometheus container to the
  `internal` network to scrape them): HTTP latency and status, queue depth,
  task outcomes and durations, outbox lag, database pool, Redis status.
- Logs are JSON with secrets redacted: `docker compose logs -f messora-worker`.
- Tracing (optional): set `OTEL_EXPORTER_OTLP_ENDPOINT` (e.g.
  `http://otel-collector:4318`) and, if needed, `OTEL_EXPORTER_OTLP_HEADERS`
  and `OTEL_TRACES_SAMPLER=parentbased_traceidratio` with
  `OTEL_TRACES_SAMPLER_ARG=0.1`. The API, worker and scheduler then export
  spans for requests (named after the route), queue tasks, database queries
  (operation names only, never SQL text) and calls to Meta; log lines carry
  `trace_id`. The collector must be reachable from the `edge` network.

Alert on: unhealthy containers, growing outbox lag or queue depth, campaigns
with many `unknown` messages, WhatsApp accounts in `error` status (expired or
revoked token), and disk usage of the Docker data directory.

## Durum sayfası, izleme ve uyarılar (Faz 18 P12)

### status.<alan adı>

Herkese açık durum sayfası `status.<TENANT_BASE_DOMAIN>` (`status.messora.tech`)
adresindedir. Ayrı, küçük bir uygulamadır (`status/`, Go; aynı imaj,
`messora status-page` komutu, compose servisi `messora-status`). Veritabanına,
Redis'e veya sırlara erişimi yoktur: yalnızca uygulamanın herkese açık
`GET /api/v1/status` ve `GET /api/v1/status/history` belgelerini okur
(30 saniyede bir, ETag ile), son başarılı halini bellekte tutar ve sayfayı
sunucuda üretir. Bu belgelerde yalnızca kaba durumlar vardır (`operational`,
`degraded`, `partial_outage`, `major_outage`, `maintenance`); iç host adı,
sürüm, hata mesajı, IP veya kuyruk adı hiçbir zaman sayfaya ulaşmaz.

| Adres | İçerik |
|---|---|
| `/` (TR), `/en`, `/de`, `/fr`, `/it`, `/es` | genel durum, süren olaylar ve planlı bakımlar, altı hizmet (Panel, API, Webhook'lar (Meta), Anlık güncellemeler, E-posta, Web sitesi) ve son 90 günün çubukları, geçmiş olaylar; JavaScript gerekmez, kendini yeniler (kontrol edilirken 10 saniyede, sorun varken 60 saniyede, her şey çalışırken 5 dakikada bir) |
| `/feed.atom`, `/<dil>/feed.atom` | olay ve bakımların o dildeki Atom akışı (abonelik için) |
| `/status.json` | önbellekteki `GET /api/v1/status` (CORS `*`); API'ye ulaşılamadığında sayfayla aynı şeyi söyler. messora.tech/status güncel durumu buradan okur |
| `/robots.txt`, `/sitemap.xml` | arama motorları için: altı adres, dil karşılıklarıyla |
| `/healthz` | süreç ayakta mı (container sağlık kontrolü) |

Ortam değişkenleri (hepsi isteğe bağlı): `STATUS_ADDR` (`:8085`),
`STATUS_API_URL` (`http://messora-api:8080`), `STATUS_APP_URL` (panele
bağlantı; compose'ta `PUBLIC_APP_URL`), `STATUS_SITE_URL` (web sitesi, ör.
`https://messora.tech`; sayfa buradaki `/status` ve `/contact` sayfalarına
ziyaretçinin dilinde bağlantı verir ve paylaşım görselini buradan alır; boşsa
ikisi de görünmez), `STATUS_PUBLIC_URL` (canonical, hreflang, site haritası ve
akış bağlantılarının kökü, ör. `https://status.messora.tech`; yoksa isteğin
host'u), `STATUS_TITLE`.

**Diller:** sayfanın kendi metinleri `apps/backend/status/texts.go` içinde altı
dildedir; tarih ve yüzdeler dilin biçimindedir, saatler Türkiye saatidir.
Olay ve bakım metinleri yalnızca Türkçe ve İngilizce yazılır: diğer dillerde
İngilizcesi, doğru `lang` işaretiyle gösterilir. Ölçülmemiş günler çubuk
değil, taban çizgisinde bir noktadır ve yüzdeye katılmaz; yüzdeler yukarı
yuvarlanmaz.

**Arama:** `status.messora.tech` canlı araçtır, `messora.tech/status` ise
"Messora sistem durumu" aramasının sayfasıdır (hizmetlerin kapsamı,
duyuruların nasıl yapıldığı, destek). İçerikleri farklı olduğu için her adres
kendi kendisinin canonical'ıdır; ikisi birbirine aynı dilde bağlantı verir.

**API erişilemezse:** sayfa 5xx vermez. Son bilinen durum "durum bilgisi
şu anda güncellenemiyor" notuyla gösterilir; 2 dakikadan uzun süre hiç
yenilenemezse Panel ve API "Kesinti" (`major_outage`) olarak işaretlenir
(API'ye ulaşılamaması kesintinin kendisidir). Başlangıçta nötr bir "kontrol
ediliyor" sayfası gösterilir; veri 2 dakika içinde de alınamazsa sayfa durumun
okunamadığını söyler.

**Yayın:** Caddy `status.<alan adı>` host'unu yalnızca `messora-status:8085`'e
yönlendirir (o host'ta API ve panel yoktur). `status` platform etiketlerindedir
(`edge.PlatformLabels`: on-demand TLS izni, Traefik listesi) ve firma alt alan
adı olarak alınamaz (ayrılmış adlar). Joker DNS kaydı ve joker sertifika
kapsar; Traefik/Dokploy'da `*.<alan adı>` yönlendiricisi zaten Caddy'ye
gider, ayrı bir domain tanımı gerekmez. Caddy durum servisini yalnızca
"başlamış" olarak bekler: durum sayfası kenar vekilini hiçbir zaman
bekletmez. Bellek sınırı `MEM_MESSORA_STATUS` (varsayılan 64m).

**Sistem durumu firma panelinden kaldırıldı:** firmalar artık veritabanı,
Redis, zamanlayıcı ya da Centrifugo kartlarını görmez (`GET /system/status`
yoktur, 404). Ayrıntılı görünüm platform yöneticisindedir: **Sistem sağlığı**
(`admin.<alan adı>/system`, `GET /platform/system/health`): bileşen kontrolleri
ve ayrıntıları, kuyruklar (bekleyen/aktif/zamanlanmış/yeniden deneme/arşiv,
gecikme), bütün firmaların başarısız işleri, sürümler (uygulama, şema,
PostgreSQL, Redis, Centrifugo), izleyicinin kontrolleri ve herkese açık
bileşen durumları. Firmanın kendi başarısız işleri sayfası (`/settings/failed-jobs`)
yerinde kalır.

### İzleme

Uptime izleyicisi worker'da dakikada bir çalışan platform işidir
(`platform:status_monitor`, zamanlayıcı → kiracısız, `tenant.System`). Her
çalışmada kontrolleri paralel yapar (kontrol başına 10 sn):

| Kontrol | Ne | Herkese açık bileşene etkisi (başarısız / uyarı) |
|---|---|---|
| `postgres`, `redis` | ping | Panel, API, Webhook'lar kesinti / yavaşlama (Redis: webhook ve gerçek zamanlı kısmi) |
| `storage` | dosya deposu erişimi | Panel, API yavaşlama |
| `worker`, `scheduler` | kuyruğa bağlı worker, lider kilidi | worker: Webhook'lar, E-posta kısmi; zamanlayıcı iç |
| `centrifugo` | Info API | Gerçek zamanlı kesinti |
| `smtp` | platform göndericisine bağlanıp 220 karşılaması (gönderici yoksa atlanır) | E-posta kesinti |
| `queue_backlog` | bir kuyrukta eşikten fazla bekleyen task (uyarı) | Webhook'lar yavaşlama |
| `failed_jobs` | 15 dakikada eşik kadar yeni başarısız iş (uyarı) | iç |
| `http_app`, `http_api`, `http_hooks`, `http_website`, `http_admin` | dışarıdan GET: 5xx/zaman aşımı başarısız, 5 sn'den yavaş uyarı | ilgili bileşen kesinti (admin iç) |
| `cert:<host>` | 443'teki sertifika: geçersiz/dolmuş başarısız, `cert_warn_days` (14) içinde dolacaksa uyarı | iç |
| `backup` | yedek sidecar'ının `last-success` işareti `backup_stale_hours`'tan (26) eski: başarısız (profil kapalıysa atlanır) | iç |
| `disk` | medya diskinde boş alan `disk_free_percent`'in (10) altı uyarı, yarısının altı başarısız | iç |

Dış adresler ve sertifika host'ları varsayılan olarak kurulumun kendi
adresleridir (`app.`, `admin.`, `hooks.`, kök alan adı, `status.`) ve yalnızca
`PUBLIC_APP_URL` https iken kontrol edilir (yerel/E2E yığınları dışarıyı
kontrol etmez); Uyarılar sayfasından değiştirilir. Worker yedek sidecar'ının
çalışma volume'ünü `/var/lib/messora/backup` altına salt okunur bağlar.

**Histerezis:** bir kontrol `failure_threshold` (2) ardışık kötü sonuçtan sonra
başarısız/uyarı sayılır, `recovery_threshold` (2) ardışık iyi sonuçtan sonra
düzelir; kötüyken şiddet hemen son sonucu izler. Bileşen durumu etkilerin en
kötüsüdür; yayımlanmış süren bir olayın etkisi alt sınırdır, süren yayımlanmış
bakım "bakım" gösterir. Her çalışma her bileşenin günlük sayacına eklenir
(90 günlük çubuklar; `status_daily`, 400 gün), ham sonuçlar `status_samples`'ta
14 gün tutulur.

**Otomatik olay:** bir bileşen çalışır durumdan çıkınca izleyici taslak bir
olay açar (`auto`, yayımlanmamış, "inceleniyor"), başka bileşenler bozuldukça
genişletir, hepsi düzelince "çözüldü" güncellemesiyle kapatır. Yönetici
**Durum sayfası** (`admin.<alan adı>/status-incidents`) ekranından taslağı
düzenler ve yayımlar; elle olay açar, güncelleme yazar, bakım planlar.
Başlangıcı gelen planlı bakım "sürüyor"a, bitişi geçen "tamamlandı"ya kendiliğinden
geçer. Herkese açık sayfada yalnızca yayımlanmış olaylar görünür.

### Uyarılar

Uyarılar sunucudan e-postayla gider (Ponte üretimde yoktur): platform
göndericisiyle, markalı `ops_alert` / `ops_recovered` şablonlarıyla, alıcı bir
platform yöneticisiyse onun dilinde, değilse Türkçe. Ayarlar yönetici
panelinde **Uyarılar** (`admin.<alan adı>/alerts`, `platform_settings.alerts`):

- **Alıcılar** (en çok 20 adres); alıcı yoksa uyarı kaydedilir ama gönderilmez.
- **Kurallar:** her olay için açık/kapalı ve önem (`critical`, `warning`,
  `info`): bileşen çalışmıyor / yavaşladı / düzeldi, sertifika süresi doluyor,
  yedek eskidi, disk azaldı, kuyruk birikti, başarısız iş artışı, ödeme
  bildirimi başarısız, yeni hata, fiyat kontrolü (yayımlanan fiyat değişti ya da
  sayfa okunamadı; docs/AI.md "Price check").
- **Sessiz saatler** (saat dilimiyle, gece yarısını aşabilir): bu sürede
  yalnızca `critical` uyarılar gider.
- **Bekleme süresi** (varsayılan 30 dk): aynı konunun (`dedup_key`, ör.
  `probe:redis`) uyarısı süre içinde bir kez gönderilir.
- **Test uyarısı** sessiz saat ve bekleme süresine bakmaz.
- **Uyarı geçmişi:** her uyarı ve sonucu (`sent`, `quiet_hours`, `cooldown`,
  `disabled`, `no_recipients`, `no_sender`, `failed`) `alert_events`'te 90 gün.

Başka modüller uyarıyı `alerts.Raise(ctx, alerts.Alert{Kind, Key, Title,
TitleTR, Fields})` ile üretir (bağlı `*alerts.Service` veya API/worker
süreçlerinin varsayılanı); ödeme bildirimi hataları için `Kind:
alerts.PaymentCallbackFailed`. Gönderim eşzamanlıdır: istek yolunda bir
goroutine'den çağırın.

### Hata takibi

Üçüncü taraf servis yok: API'nin panikleri ve 500 yanıtları
(`httpx.WithReporter`), arka plan task'lerinin panikleri ve panelin
yakalanmamış tarayıcı hataları (BFF `/bff/client-errors` →
`POST /api/v1/client-errors`, yalnızca BFF sırrıyla, adres başına dakikada
30) `error_events`'e parmak iziyle gruplanır (kaynak, tür, kimlik ve
sayılardan arındırılmış mesaj, satır numarasız ilk çerçeveler). Mesaj ve
yığın saklanmadan önce temizlenir: e-posta, telefon, IP, parola/token/anahtar
alanları, Bearer başlıkları, JWT'ler, URL sorgu dizgeleri ve uzun gizli
değerler. Yönetici panelinde **Hatalar** (`admin.<alan adı>/errors`): sayı,
ilk/son görülme, sürüm, son örnek; çözüldü / yok sayıldı / yeniden aç.
Yeni grup ya da çözülmüşken tekrar görülen grup `error_new` uyarısı üretir.
30 gündür görülmeyen gruplar silinir.

### The admin panel's first page and a company's page

- **Overview** (`GET /platform/overview/*`; each card is a read of its own): a
  chosen period (default the last 30 days) against the same number of days
  before (money received per currency, new companies, companies with
  messages, messages, not delivered); what waits for the team, by urgency
  (failed card payments, tickets past their deadline, open errors, late
  payments, data requests, transfers, invoices, trials ending…), each row
  with its list; the companies by subscription status, those with the most
  messages and those that paid the most; the system's state; the latest
  events. The platform's own workspace is not counted. The period and the
  comparison are in the address (`?period=7d`, `?from=…&to=…`,
  `?compare=off`). Messages come from `tenant_activity_daily`, which the
  worker fills every 15 minutes.
- **Revenue** (`/billing`, `GET /platform/billing/revenue`): the money
  received in a period by card and bank transfer, what it was for, who paid
  and what was refunded to cards, against the period before; below it what
  recurs and what waits as of now. Dollars and lira are never added up.
- **A company** (`/tenants/<id>`, sections in `?tab=`): what stands out, its
  messages and limits, WhatsApp accounts and numbers, members, plan and
  billing, tickets, support sessions, data requests, settings, audit log.
  `GET /platform/tenants/{id}/insight` answers counts and states only: no
  message, no customer of the company, of a webhook only the host. To see
  more, open a support session (recorded in the company's audit log).

### Missing setup

`GET /platform/overview/setup` lists what is not set up, by kind and never
with a value: `backup_check` (no result of the backup probe), `backup_overdue`
(the last backup is too old), `alert_recipients`, `ai_key` (no usable
platform key for the default AI provider) and `company_details` (name, tax
number, address or e-mail of the seller). While the list is not empty the
overview shows it with links instead of "Everything works"; a component that
is down is shown as well.

### One person's data

Owners export what their company keeps about one contact in **Settings → Data
and privacy** (`/privacy/contact-exports`, `privacy.manage`, after confirming
the password): profile, custom fields, tags, notes, consent history, orders,
tickets, campaigns and messages with their files. The job builds a ZIP with
`report.html`, `data.json` and `files/`; it is not encrypted, because the
person must be able to open it, and it holds the team's notes, so the owner
reviews it first. One export per contact at a time. The link works as long as
that of a company export (`export_link_days`); then the file is deleted, also
when the contact is deleted before. While the contact is in the trash, no
export can be made and a finished one cannot be downloaded. The request and each download are in the
audit log (`contact.data_export`, `contact.data_export_download`).

## 5. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `read-only file system` from Docker | The disk holding Docker's data (or Docker Desktop's virtual disk) is full. Free space, then restart Docker. `docker builder prune` removes build cache only. |
| Webhooks rejected with 401 | The workspace has no account with an app secret, or the app secret belongs to another app: replace it on the account (Channels → Edit). Settings → WhatsApp / Meta counts rejected signatures. |
| Webhooks answered 404 | The webhook key in the callback URL is unknown or its grace period after a rotation is over: copy the current callback URL from Settings → WhatsApp / Meta. |
| Meta webhook verification fails | The callback URL is not public HTTPS (`hooks.<TENANT_BASE_DOMAIN>` needs DNS and TLS, or set `HOOKS_PUBLIC_URL`), or the verify token in the Meta dashboard differs from Settings → WhatsApp / Meta. |
| Account shows `error` | Meta refused the token (expired, revoked or missing permission). Rotate the token in Channels; a successful sync clears the error. |
| Messages stay `unknown` | The send outcome was ambiguous (timeout, dropped connection). They are never re-sent; Meta's status webhook reconciles them. Check that webhooks arrive. |
| Campaign slower than expected | Meta's throughput error (130429) halves the per-number rate; it recovers automatically. |
| Panel shows "Live" but nothing updates | Check `docker compose logs centrifugo`; `PUBLIC_APP_URL` must match the URL in the browser exactly. |
| Realtime never connects on one host | Caddy answers 403 when the WebSocket's `Origin` is not the page's own host. For company sub-domains Centrifugo also checks `https://*.<TENANT_BASE_DOMAIN>`: after changing the base domain, redeploy (messora-init rewrites the list) and restart Centrifugo. |
| No certificate for a company sub-domain | Behind Traefik: the DNS-01 resolver (`letsencrypt-dns`) or Traefik's `NAMECOM_*` environment is missing; see Traefik's log. `EDGE_MODE=caddy`: `docker compose logs caddy` (name.com user and token). |
| No certificate for a custom domain | The domain is not verified, its company is suspended, or its DNS does not reach this server yet. `docker compose exec messora-api messora healthcheck "http://127.0.0.1:9100/internal/tls/allow?domain=<host>"` exits 0 when it is allowed; behind Traefik `docker compose exec caddy wget -qO- http://messora-api:9100/internal/edge/traefik` must list it and Traefik's HTTP provider must be configured. |
| Every page says there is no workspace at this address | The host is not a company address: `TENANT_BASE_DOMAIN` differs from the DNS name, or a proxy in front rewrites `Host` (Traefik must keep `passHostHeader`). |
| Search answers "limited search": contacts, but no conversations or campaigns | The search engine is down or unreachable (`docker compose ps meilisearch`, `docker compose logs meilisearch`). It catches up by itself once it is back; `messora search reindex` rebuilds it if the volume was lost. |
| Lost the owner's second factor | Use a recovery code. If all are lost, another owner can reset it; with a single owner, contact your operator to reset `users.totp_*` in the database. |

## Behind an existing reverse proxy (Traefik, Dokploy)

When another proxy already owns ports 80 and 443 — for example a server
managed with Dokploy — Messora must not bind them. Use the proxy override
(on Dokploy `docker-compose.dokploy.yml`, which includes it):

```sh
# .env
TENANT_BASE_DOMAIN=messora.example.com
PUBLIC_APP_URL=https://app.messora.example.com
TRUSTED_PROXIES=10.0.1.0/24       # the proxy network's subnet
PROXY_ROUTER=messora              # unique name on that proxy
# PROXY_NETWORK=dokploy-network  PROXY_ENTRYPOINT=websecure  PROXY_HTTP_ENTRYPOINT=web
# PROXY_DNS_CERTRESOLVER=letsencrypt-dns

docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d --build
```

Caddy then publishes no ports, runs `EDGE_MODE=proxy`, joins the proxy's
network (alias `<PROXY_ROUTER>-edge`) and carries Traefik labels for the
base domain and its sub-domains (wildcard certificate from the DNS-01
resolver, HTTP to HTTPS redirect). Custom domains come from Traefik's HTTP
provider ([INSTALL.md](INSTALL.md#3-multi-tenant-on-dokploy-traefik-in-front)).
Caddy believes `X-Forwarded-For` / `X-Forwarded-Proto` only from
`TRUSTED_PROXIES` (default `private_ranges` in this mode; set the subnet,
since other applications on a shared proxy network have private addresses
too), so client addresses in audit logs and rate limits stay correct and
the realtime connection uses `wss://`. Use the same `-f` pair for every
later `docker compose` command, or set
`COMPOSE_FILE=docker-compose.yml:docker-compose.proxy.yml` in `.env`.

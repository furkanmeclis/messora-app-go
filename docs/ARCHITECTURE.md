| Uptime izleyici: kontroller, durum sayfası, otomatik olaylar, uyarılar (docs/OPERATIONS.md) | `platform:status_monitor` | 1 dk |
# Messora Mimarisi

> Son güncelleme: 2026-11-22 (Phase 1 sonrası)
> İlgili: [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) · [`SECURITY.md`](SECURITY.md) · [`FEATURE_MATRIX.md`](FEATURE_MATRIX.md) · [`ROADMAP.md`](ROADMAP.md)

## 1. İlkeler

1. **Mesaj kaybı ve duplicate gönderim, hızdan önce gelir.** PostgreSQL tek doğruluk kaynağıdır. Redis yalnızca kuyruk, cache, lock ve rate limit için kullanılır.
2. **Modüler monolith.** Tek Go binary'si `api`, `worker`, `scheduler` ve `migrate` alt komutlarıyla ayrı process'ler olarak çalışır. Mikroservis yok.
3. **HTTP isteğinde ağır iş yapılmaz.** Kampanya, import, webhook işleme ve otomasyon worker'da çalışır.
4. **Tek işletme.** `tenant_id` kullanılmaz. Modül sınırları ileride tenant eklemeyi lokal bir değişiklik olarak bırakacak şekilde çizilir.
5. **Dağıtık transaction varmış gibi davranılmaz.** Meta API çağrısı ile DB yazımı atomik değildir. Bu durum açıkça bir durum makinesiyle modellenir (§6).

## 2. Bileşenler

```text
                         İnternet
                            │
                   ┌────────▼────────┐
                   │  caddy (edge)   │  otomatik HTTPS (domain varsa), tek giriş noktası
                   └─┬──────┬──────┬─┘
     /webhooks/*     │      │      │  /connection/*  (WebSocket)
     /api/v1/* (API key)    │      └──────────────┐
          ┌──────────▼┐  ┌──▼─────────────┐  ┌────▼───────────┐
          │ messora-  │  │ messora-web    │  │ centrifugo v6  │
          │ api (Go)  │◄─┤ Next.js 16 BFF │  │ (realtime)     │
          └─┬───┬─────┘  │ session cookie │  └────▲───────────┘
            │   │ iç ağ  └────────────────┘       │ HTTP API publish
            │   │                                 │
   ┌────────▼┐ ┌▼──────────────┐  ┌────────────────┴─┐
   │postgres │ │ redis (AOF)   │◄─┤ messora-worker    │── Meta Graph API
   │  18     │ │ asynq/lock/RL │  │ (asynq server)    │── giden webhook'lar
   └────▲────┘ └──────▲────────┘  └───────────────────┘
        │             │           ┌───────────────────┐
        └─────────────┴───────────┤ messora-scheduler │ (leader lock)
                                  └───────────────────┘
   messora-init (tek seferlik): secret üretimi → messora-migrate (tek seferlik): goose up
```

| Servis | İmaj | Görev |
|---|---|---|
| `caddy` | `caddy:2.11.9` | TLS, yönlendirme. Panel → web, `/api/v1` ve `/webhooks` → api, `/connection` → centrifugo, `/docs` (`/docs/api`, `/docs/partner`) → docs |
| `messora-web` | Node 26 LTS + Next.js 16.4 standalone | Panel UI ve BFF. Browser oturum cookie'sinin sahibi |
| `messora-docs` | Node 26 LTS + Next.js 16.4 standalone (Fumadocs) | Public API başvuruları (`/docs/api` ve Partner API için `/docs/partner`, her uygulama host'unda). Secret tutmaz; API'nin `/api/v1/openapi.json` ve `/api/v1/partner/openapi.json` belgelerini host'a göre okur, birkaç dakika önbellekler |
| `messora-api` | distroless, non-root | REST API, Meta webhook alımı |
| `messora-worker` | aynı binary | Asynq kuyrukları, outbox relay |
| `messora-scheduler` | aynı binary | Periyodik işler (leader lock ile) |
| `messora-migrate` | aynı binary | `goose up`, ardından çıkar |
| `messora-init` | aynı binary | İlk çalıştırmada secret üretir (§11), ardından çıkar |
| `postgres` | `postgres:18` | Kalıcı veri |
| `redis` | `redis:8` | AOF açık, `noeviction` |
| `centrifugo` | `centrifugo/centrifugo:v6.10.3` | WebSocket |
| `messora-extensions` | ayrı binary (`cmd/extensions`), distroless, non-root; isteğe bağlı (Compose profili `extensions`) | Eklenti kaydını (`extensions/`, imaja kopyalanır) doğrular, `extension_versions` tablosuna yayımlar (yeni sürümler taslak), sonra yalnızca `/healthz` ve `/readyz` sunar. Yalnızca `messora_app` rolüyle bağlanır. Ayrıntı: `docs/EXTENSIONS.md` |

> **caddy**, **init** ve **migrate** neden ayrı servis: Caddy olmadan Meta webhook'u (HTTPS zorunlu), Centrifugo WebSocket'i ve panel aynı origin altında toplanamaz. Ayrıca bir self-host kullanıcısına ayrı bir reverse proxy kurdurmak "tek komutla kurulum" hedefini bozar. Kullanıcının kendi proxy'si varsa `caddy` servisi Compose profiliyle kapatılabilir.

## 3. Frontend: Next.js BFF

Frontend **Next.js 16 (App Router, `output: 'standalone'`)** ile yazılır ve BFF (backend-for-frontend) görevi görür.

**Gerekçe:**
- Oturum token'ı ve Centrifugo secret'ları tarayıcı JS'ine hiç ulaşmaz.
- Sayfa verisi Server Components ile sunucuda çekilir, interaktif parçalar `'use client'` bileşenleridir.
- Go API yalnızca iç ağdan veya API key ile erişilebilir kalır.

**Yapı taşları:**

| Konu | Yaklaşım |
|---|---|
| UI bileşenleri | shadcn/ui (Radix tabanı, `radix-nova` stili), CLI ile üretilir (`components.json`) |
| Tema | Tek, sabit Messora görünümü: tasarım token'ları `globals.css`'te (nötr yüzeyler, indigo marka rengi), çalışma zamanında tema enjeksiyonu yok; kişi `next-themes` ile light/dark/system seçer. Firmaya özgü olan yalnızca ad ve logo. |
| Veri okuma | Server Component → `lib/server/api.ts` (server-only, BFF secret + oturum token'ı ekler) |
| Veri yazma | Server Action + `useActionState`. Doğrulama hataları API'nin `details[]` alanından forma eşlenir |
| Bildirimler | Server Action sonucu ve realtime event'ler → `sonner` |
| Tipler | OpenAPI 3.1 spec'ten üretilir (`openapi-typescript`) |
| Gerçek zamanlı | Centrifugo JS SDK, tek merkezi bağlantı (Phase 6) |

### 3.1 Güven sınırı (Next ↔ Go)

- **Yetki merkezi Go'dur.** Next hiçbir yetki kararı vermez, yalnızca UI'da gizleme yapar. Her istek Go'da izin kontrolünden geçer.
- Oturum token'ı: 32 byte rastgele değer, opak. Go yalnızca `sha256(token)` saklar (`user_sessions`). Tarayıcıda `__Host-messora_session` cookie'sinde durur (`HttpOnly; Secure; SameSite=Lax; Path=/`).
- Next her Go çağrısında `Authorization: Bearer <session_token>`, `X-Request-ID`, `X-Forwarded-For` (gerçek istemci IP'si) ve `X-Messora-BFF: <BFF_SHARED_SECRET>` gönderir.
- Next her çağrıda tarayıcının açtığı alan adını `X-Messora-Tenant-Host` ile iletir. Go isteğin kiracısını (firmayı) bu alan adından çözer; başlığa yalnızca BFF sırrıyla birlikte güvenir, aksi hâlde `Host`'u kullanır. Her bağlantı o kiracıyla açılır ve PostgreSQL row-level security'si başka kiracının satırlarını gizler (Phase 17 WP1, `SECURITY.md` §3a).
- Go, **session token'larını yalnızca geçerli `X-Messora-BFF` başlığı taşıyan isteklerde kabul eder.** Caddy üzerinden doğrudan `/api/v1`'e gelen dış istekler yalnızca API key ile doğrulanabilir. Böylece sızan bir session token'ı dışarıdan tek başına kullanılamaz. İstemci IP'si de yalnızca BFF'den gelirse güvenilir sayılır (brute-force koruması ve audit log için).
- **CSRF:** Tarayıcı yalnızca Next ile konuşur. Server Action'lar Next'in yerleşik Origin/Host kontrolüne sahip. Route Handler'larda (`/bff/*`: upload, inbox gönderimi) `Origin` ve `Sec-Fetch-Site` kontrol edilir, cookie `SameSite=Lax`. Go API cookie ile doğrulamadığı için CSRF yüzeyi yok.
- Centrifugo connection ve subscription token'larını **Go** üretir (HMAC secret yalnızca Go'da ve Centrifugo'da). Next bunları kendi oturumu üzerinden Go'dan alıp tarayıcıya verir.

## 4. Go uygulama yapısı

```text
messora-app-go/
├── apps/
│   ├── backend/                 # Go modülü (go.mod, sqlc.yaml, oapi-codegen.yaml, Dockerfile)
│   │   ├── cmd/messora/main.go  # alt komutlar: api | worker | scheduler | migrate | init | setup | version
│   │   ├── internal/
│   │   │   ├── app/                     # bağımlılıkları kuran composition root (process başına)
│   │   │   ├── config/                  # env + secrets dosyası yükleme, doğrulama
│   │   │   ├── platform/
│   │   │   │   ├── database/            # pgxpool, tx helper, goose embed
│   │   │   │   ├── redis/
│   │   │   │   ├── queue/               # asynq client/server sarmalayıcı, task tipleri, retry politikası
│   │   │   │   ├── outbox/              # transactional outbox yazıcı + relay
│   │   │   │   ├── centrifugo/          # gocent HTTP API istemcisi (publish, info)
│   │   │   │   ├── crypto/              # AES-256-GCM (anahtar sürümlü), argon2id, token üretimi
│   │   │   │   ├── httpx/               # chi middleware: request id, recover, log, auth, rate limit, idempotency
│   │   │   │   ├── logger/              # slog JSON, hassas alan redaction
│   │   │   │   ├── metrics/             # prometheus registry
│   │   │   │   ├── ratelimit/           # Redis GCRA (Lua)
│   │   │   │   ├── lock/                # Redis lease lock (scheduler leader)
│   │   │   │   ├── mailer/              # SMTP
│   │   │   │   ├── netguard/            # SSRF korumalı HTTP client
│   │   │   │   └── storage/             # local disk (varsayılan) | S3 uyumlu
│   │   │   ├── api/                     # OpenAPI'den üretilen tipler + chi sunucu arayüzü
│   │   │   ├── db/                      # sqlc ile üretilen uygulama sorguları
│   │   │   ├── modules/
│   │   │   │   ├── identity/            # kurulum, login, oturum, 2FA, parola, kullanıcı, davet, rol, API key
│   │   │   │   ├── settings/
│   │   │   │   ├── audit/
│   │   │   │   ├── system/              # kurulum durumu
│   │   │   │   ├── whatsapp/            # Meta Graph client (DB'siz adaptör) + inbound webhook alımı + imza doğrulama
│   │   │   │   ├── channels/            # whatsapp_accounts / phone_numbers kayıtları, token şifreleme
│   │   │   │   ├── templates/
│   │   │   │   ├── media/
│   │   │   │   ├── contacts/            # contacts, tags, groups, notes, custom fields, import/export
│   │   │   │   ├── segments/            # kural AST + güvenli SQL derleyici
│   │   │   │   ├── messaging/           # giden mesaj durum makinesi, dispatcher, rate limit, uzlaştırma
│   │   │   │   ├── campaigns/
│   │   │   │   ├── conversations/       # inbox, atama, 24h pencere
│   │   │   │   ├── automation/
│   │   │   │   ├── webhooks/            # giden webhook abonelikleri + teslimat
│   │   │   │   ├── notifications/
│   │   │   │   └── realtime/            # kanal yetkilendirme, token endpoint'leri, event yayınlama
│   │   │   └── shared/                  # ortak tipler (ID, sayfalama, hata), phone (E.164)
│   │   ├── migrations/          # goose SQL migration'ları
│   │   ├── queries/<module>/*.sql # sqlc sorguları
│   │   └── status/              # durum sayfası (status.messora.tech)
│   ├── web/                     # Next.js panel + BFF + platform admin
│   ├── website/                 # Astro pazarlama sitesi (messora.tech)
│   └── mobile/                  # Expo uygulaması (Android, iOS)
├── packages/openapi/openapi.yaml # OpenAPI 3.1 — tek kaynak (spec-first)
├── deployments/{caddy,backup,dokploy}/
├── scripts/                     # e2e, içerik, yedek, test shard'ları
└── docs/
```

**Notlar:**
- auth, users, roles ve api_keys tek bir `identity` modülünde birleştirildi. Ortak tablolara ve kurallara (ör. "son owner kaldırılamaz") bağlılar; ayrı modüller döngüsel bağımlılık doğururdu.
- Yetkilendirme spec'te tanımlıdır. `platform/apiguard`, her isteği gömülü spec'teki operasyonla eşleştirir ve operasyonun `security` gereksinimini uygular (`panel`, `session[izinler]`, `apiKey[scope'lar]`). Spec'te açık `security` alanı olmayan operasyon varsa API hiç başlamaz.
- İstek gövdeleri spec'e göre doğrulanır (kin-openapi). Integration testleri her yanıtı spec'e karşı doğrular (contract test).
- `channels` modülü eklendi. Böylece `whatsapp` saf bir Meta adaptörü kalır (DB'ye dokunmaz, mock'lanması kolay), hesap ve numara kayıtları ayrı bir modülde durur.
- `media`, `notifications`, `realtime` eklendi.
- `packages/openapi/openapi.yaml` eklendi.

**Modül içi düzen:** `handler.go` (HTTP), `service.go` (iş kuralları), `store/` (sqlc üretimi), `tasks.go` (asynq handler'ları), `*_test.go`. Modüller birbirinin `store`'una dokunmaz, yalnızca servis arayüzlerini çağırır.

**Veri erişimi:** sqlc + pgx v5. Dinamik sorgular (segment, liste filtreleme ve sıralama) için küçük, whitelist tabanlı bir query builder kullanılır. Değerler her zaman `$n` parametresi olarak geçer. ORM yok.

**OpenAPI:** Spec-first. `oapi-codegen` chi için strict server arayüzü ve tipleri üretir. Böylece spec ile kod derleme zamanında uyuşmak zorunda kalır. Frontend tipleri aynı spec'ten `openapi-typescript` ile üretilir.

## 5. API standartları

- Base path `/api/v1`. Webhook'lar `/webhooks/whatsapp` altında (versiyonsuz, Meta'ya verilen sabit URL).
- Başarılı yanıt formatı: `{"data": …, "meta": {"request_id": "…", "next_cursor": "…"}}`
- Hata formatı: `{"error": {"code": "VALIDATION_ERROR", "message": "…", "details": [{"field": "phone", "code": "invalid_e164"}]}, "meta": {"request_id": "…"}}`
- **Pagination:** Büyük tablolarda (contacts, messages, recipients, audit) cursor tabanlı (keyset). Küçük listelerde `page`/`per_page`.
- **Filtreleme ve sıralama:** Whitelist edilmiş alanlar, `sort=-created_at`.
- **Idempotency-Key:** Tüm POST'larda opsiyonel, mesaj gönderen endpoint'lerde (`/messages`, `/campaigns/{id}/start`) önerilir. `(key, principal)` ikilisi ile 24 saat saklanır. Aynı key ve farklı body gelirse `409`.
- **Rate limit:** Principal başına (session veya API key) Redis GCRA. `429` + `Retry-After`.
- **Request ID:** `X-Request-ID` header'ı (gelmezse UUIDv7 üretilir) yanıta, loglara ve job payload'larına yazılır.
- **Auth:** Session (yalnızca BFF üzerinden) veya `Authorization: Bearer msk_live_…` API key. API key'ler scope taşır. Scope'lar izin adlarıyla aynıdır (`messages.send`, `contacts.read`, …).

## 6. Giden mesaj güvenilirliği (çekirdek tasarım)

Inbox yanıtı, API, otomasyon ve kampanya dahil **her giden mesaj** aynı boru hattından geçer: `messaging.Dispatcher`.

### 6.1 Durum makinesi

```text
             ┌──────────── cancel/pause ────────────┐
             ▼                                      │
 queued ──claim──► sending ──2xx+wamid──► accepted ──webhook──► sent ─► delivered ─► read
   ▲                 │                                  │
   │ retry_wait ◄────┤ kesin "gönderilmedi" (dial hatası, 429/130429, kalıcı olmayan 4xx-öncesi)
   │ (backoff)       │
   │                 ├──kalıcı hata (131026, 131050, 132xxx, 131047…)──► failed (failure_class)
   │                 ├──131049 (ekosistem limiti)──► deferred ──next_attempt_at (≥24 sa)──► sending
   │                 │      (kampanya mesajı: failed; alıcı planına göre yeni mesaj alır, §7)
   │                 ├──izin engeli (gönderim anında)──► skipped
   │                 │
   │                 └──belirsiz (timeout, EOF, bağlantı yanıt öncesi koptu)──► unknown
   │                                                                │
   └─────── operatör "yine de tekrar gönder" (bilinçli onay) ◄──────┤ webhook gelirse ► sent/delivered/read/failed
                                                                    └ süre aşımı ► unknown (kalıcı, UI'da işaretli)
 held: kampanya duraklatıldığında claim edilmiş ama gönderilmemiş mesajlar
```

### 6.2 Kurallar

1. **Tek kazanan claim:** `UPDATE messages SET state='sending', attempts=attempts+1, lease_until=now()+$lease WHERE id=$1 AND state IN ('queued','retry_wait') RETURNING …`. Aynı task iki worker'da çalışsa bile yalnızca biri gönderir. Asynq task ID'si `msg:<message_id>` olduğu için aynı mesaj kuyruğa iki kez giremez.
2. **Hata sınıflandırması** (`whatsapp/errors.go`), Meta hata kodu ve ağ hatası tipine göre yapılır:
   - *Kesin gönderilmedi:* DNS/dial/TLS handshake hatası, istek yazılmadan oluşan iptal, HTTP 429, Meta `130429` (throughput), `131056` (pair rate), `80007`. Sonuç: `retry_wait` ve exponential backoff (taban 2 sn, çarpan 2, ±%20 jitter, üst sınır 10 dk, en fazla 8 deneme). Sonrasında `failed` (dead letter).
   - *Kalıcı:* Geçersiz alıcı, template parametre hatası, 24h pencere dışı (`131047`), izin veya token hatası (`190`, `10`, `200` → ayrıca hesap `needs_attention` olur ve kampanya otomatik duraklatılır). Sonuç: `failed` + `error_code` + `error_detail`.
   - *Belirsiz:* İstek gönderildikten sonra timeout, yanıt okunurken bağlantı kopması, gövdesiz 5xx. Sonuç: **`unknown`. Otomatik olarak asla tekrar gönderilmez.**
3. **Uzlaştırma:** Her gönderimde `biz_opaque_callback_data = "m:<message_id>"` alanı geçilir. Meta bu değeri durum webhook'unda geri döndürür. `unknown` durumundaki bir mesaj için webhook gelirse `wamid` bağlanır ve durum ilerletilir. `MESSAGE_UNKNOWN_TIMEOUT` (varsayılan 30 dk) içinde webhook gelmezse mesaj `unknown` olarak kalır. UI'da "teslim durumu belirsiz" olarak işaretlenir, operatör bilinçli olarak yeniden gönderebilir veya `failed` olarak kapatabilir. *(Meta'nın bu alanı durum webhook'larında döndürdüğü Phase 3'te resmî dokümandan ve mock testlerinden doğrulanacak. Meta'nın `/messages` için idempotency anahtarı sunmadığı varsayılıyor; bu da aynı fazda doğrulanacak.)*
4. **Worker çökmesi:** Lease süresi dolmuş `sending` kayıtlarını scheduler'daki reaper **`unknown`** durumuna taşır, `queued`'ya değil. İsteğin Meta'ya gidip gitmediği bilinemez. Gerçek sonuç, 3. maddedeki callback data ile kendiliğinden uzlaşır.
5. **Graceful shutdown:** SIGTERM gelince asynq yeni task almayı bırakır, devam eden HTTP çağrılarının bitmesi için `SHUTDOWN_TIMEOUT` (varsayılan 30 sn, Meta client timeout'u 20 sn) beklenir. Bitmeyenler asynq tarafından kuyruğa iade edilir. Bu task'ler tekrar çalıştığında 1. maddedeki claim, durumu `sending` görüp çakışmayı engeller. Lease bitince 4. madde devreye girer.
6. **Durum webhook'ları monoton işlenir:** Sıralama `accepted(1) < sent(2) < delivered(3) < read(4)`. Güncelleme yalnızca `rank` artıyorsa yapılır. `failed`, ancak `delivered` öncesindeyse uygulanır. Her event `message_status_events` tablosuna `(message_id, status)` unique olarak yazılır. Sayaçlar yalnızca gerçek bir geçiş olduğunda artırılır. Bu, sıra dışı gelen durum güncellemelerini ve sayaç yarışlarını çözer.
7. **İzin kontrolü gönderimden hemen önce bir kez daha yapılır.** İzin kategori bazlıdır (pazarlama / servis) ve kuralları tek yerdedir (`consent.Decide`, ayrıntı [`CONSENT.md`](CONSENT.md)): kuyruğa alırken (API, gelen kutusu, otomasyon), kampanya alıcıları oluşturulurken ve Meta çağrılmadan hemen önce uygulanır. Kuyruğa alındıktan sonra izni kalkan alıcının mesajı `skipped` olur (`failure_class = blocked_by_consent`, sebep `error_code`'da). Kesin engeller (çıkış, WhatsApp'ta pazarlamayı durdurma, ulaşılamayan numara) hiçbir ayarla aşılamaz.
8. **24h pencere:** Serbest metin ve medya mesajları (template olmayanlar) yalnızca konuşmanın `customer_window_expires_at > now()` olduğu durumda gönderilir. Aksi halde istek API'de `422 SESSION_WINDOW_CLOSED` ile reddedilir (Meta'ya hiç gitmez). Kampanyada bu alıcılar `skipped_no_session` olur.

### 6.3 Gönderim zamanlayıcısı ve rate limiting (Phase 16C P2)

Numara başına **merkezi gönderim zamanlayıcısı** (`messaging/scheduler.go`, `campaigns/engine.go`). Hız sınırı gönderim anında, kampanyanın uçuştaki miktarı ve portföy limiti dispatcher tick'inde uygulanır.

- **Kapasite:** numaranın tavanı `phone_numbers.throughput_mps` (Meta'dan okunur; bilinmiyorsa 80). Güncel hız R, AIMD ile tavanın altında tutulur: 130429/429 yarıya indirir, her başarılı saniye 1 mps geri ekler.
- **Üç GCRA kovası, tek Lua çağrısı:** her gönderim numara kovasından (R) token alır. Kampanya mesajı ayrıca numaranın *kampanya şeridinden* (R × (1 − ayrılmış pay)) ve kendi kampanya kovasından (adil payı) token alır. Kovaların hepsi izin verirse hepsinden alınır, biri vermezse hiçbirinden alınmaz (boşa token yok). Anahtarlar kiracının önekindedir (`messora:t:{<kiracı>}:send:pn:<id>…`, §10.2); hash tag kiracı kimliği olduğundan bir gönderimin bütün kovaları aynı slot'tadır, Redis Cluster'da da çalışır. Redis yoksa gönderim sürer; Meta'nın kendi sınırı retryable hata olarak işlenir.
- **Kiracı kovası (Phase 17 WP3):** kampanya mesajı ayrıca kiracının bütün kampanyalarının ortak kovasından token alır (`fairness.tenant_campaign_mps`, varsayılan 200 mesaj/sn, 0 = kapalı; §10.1). Böylece çok numaralı bir kiracı tek başına worker'ları ve Redis'i doldurmaz. Gelen kutusu, API ve otomasyon mesajları bu kovaya bakmaz.
- **Ayrılmış pay:** `CAMPAIGN_RESERVED_PERCENT` (varsayılan %20, 5–90). Kampanyalar en fazla şeridi kullanır, gelen kutusu, API ve otomasyon mesajları yalnızca numara kovasına bakar; kampanyalar ne yaparsa yapsın R'nin en az ayrılmış payı onlara kalır. Kampanya yokken bu mesajlar R'nin tamamını kullanabilir (aç kalmazlar, kampanyalar onları bekletmez). Ayrıca ayrı `critical` kuyruğundadırlar (§10).
- **Ağırlıklı adil paylaşım:** aynı numarada `running` olup gönderecek alıcısı kalan kampanyalar şeridi öncelik ağırlığıyla böler (`high` 4, `normal` 2, `low` 1; `campaigns.priority`, çalışırken `PATCH /campaigns/{id}/settings` ile değişir). Kampanyanın isteğe bağlı hız tavanı (`max_mps`) uygulanır, kullanmadığı pay diğerlerine dağılır (water-filling, `messaging.FairShares`). Düşük öncelik aç kalmaz: payı ağırlığı oranında her zaman > 0'dır. Dispatcher her tick'te payları yeniden hesaplar ve kendi payını Redis'e 15 sn TTL ile yazar; payı olmayan (yeni başlamış ya da Redis yeniden başlamış) kampanya şeridin tamamını kullanır, yine de şeritle sınırlıdır.
- **Uçuştaki miktar:** dispatcher bir kampanyanın en fazla `pay × 10 sn` (en az 20) mesajını kuyrukta tutar; eski sabit 800'lük pencere hız mekanizması değildir artık. `window_size` > 0 ise bu üst sınırın yerine geçer (elle sınır).
- **Pacing gecikmesi:** token alamayan task `RetryAfterError` ile istenen süre sonra aynı kuyrukta tekrar dener (deneme sayılmaz). asynq'in ertelenmiş task kontrolü 1 sn'ye indirildi (`DelayedTaskCheckInterval`), yoksa 5 sn'lik aralık kapasiteyi boşa harcardı.
- **Kullanıcı başı hız (131056):** yalnızca o mesaj `4^n` sn sonra tekrar dener; diğer alıcılar beklemez.
- **Portföy mesajlaşma limiti (R3):** Meta'nın kabul ettiği ve müşteri hizmet penceresi *kapalıyken* gönderilen her şablon, müşteriyi `portfolio_reach(account_id, contact_id, last_at)` tablosuna yazar (kaynak fark etmez: kampanya, API, otomasyon). Son 24 saatteki tekil müşteri sayısı `last_at > now() − 24 sa` olanlardır: bir müşteri 24 saatte bir kez sayılır, açık pencere içindeki mesaj sayılmaz. Tier (`TIER_250`, `TIER_2K`, `TIER_10K`, `TIER_100K`) sınırlıysa dispatcher, hesap başına advisory lock altında *kullanılan + uçuştaki kampanya mesajları* kadarını düşer ve yalnızca kalan bütçe kadar **yeni** müşteri kuyruğa alır (penceresi açık ya da son 24 saatte zaten sayılmış müşteri bütçe harcamaz). Bütçe biter ve uçuşta mesaj kalmazsa kampanya `paused_limit` olur (sebep `messaging_limit`, `resume_at` = en eski sayılan müşterinin düştüğü an). `campaign:start_due` işi her dakika vadesi gelen `resume_at`'leri devam ettirir; limit hâlâ doluysa kampanya hemen yeniden bekler. `paused_limit` sırasında zaten kuyruğa alınmış mesajlar gider (limit içindeydiler). Tier `TIER_UNLIMITED` ise üst sınır yoktur. Meta limiti hiç bildirmediyse (boş) ya da değer okunamıyorsa (`TIER_NOT_SET` gibi) önce aynı hesabın başka bir numarasının bilinen limiti (farklıysa en düşüğü), o da yoksa günde 250 kişi geçerlidir (`whatsapp.CampaignLimitOf`, `DefaultCampaignLimit`); işleyiş `TIER_250` ile aynıdır. Varsayılan veritabanına yazılmaz, API'de `assumed: true` ile işaretlenir; Meta bir değer bildirdiğinde sonraki tick onu kullanır, zaten `paused_limit`'te bekleyen kampanya ise `resume_at`'ine kadar bekler (elle devam ettirilebilir). Bu sınır yalnızca kampanyalaradır; API, partner ve otomasyon gönderimleri sayılır ama sınırlanmaz. Not: Meta'nın portföyü birden fazla WABA'yı kapsayabilir; Messora yalnızca bağlı hesabı (WABA) sayar.
- **Kuyruk görünümü:** `GET /campaigns/queue` numara başına tavan, güncel hız, ayrılmış pay, kampanya kapasitesi, portföy limiti ve kampanyaları (öncelik, ağırlık, pay, ölçülen hız, kalan, ETA) verir (P9 operasyon merkezi).

## 7. Kampanya motoru

```text
POST /campaigns/{id}/start
  └─ TX: status draft|scheduled → preparing ; outbox(campaign.materialize)
worker campaign:materialize        (resumable: campaigns.materialize_cursor)
  └─ hedef kitle keyset sayfalarıyla (1000'er) çözülür: segment SQL | grup | yüklenen liste
     INSERT campaign_recipients … ON CONFLICT (campaign_id, phone_e164) DO NOTHING   ← dedupe
     opt-out / geçersiz numara → skipped_* olarak yazılır (görünür ve sayılır)
  └─ TX: status → running ; outbox(campaign.dispatch)
worker campaign:dispatch           (task id: camp:<id>:dispatch — kampanya başına tek)
  └─ döngü: status running mi? değilse çık
     uçuştaki (queued+sending) < pencere ise:
       SELECT … FROM campaign_recipients WHERE campaign_id=$1 AND state='pending'
         ORDER BY id LIMIT $n FOR UPDATE SKIP LOCKED
       TX: messages INSERT (queued) + recipient → queued + message_id bağla ; outbox(message.send ×n)
     kendini ProcessIn(1s) ile yeniden planla ; hepsi bitti → finalize
worker message:send  → §6
```

- **Ertelenen kişiler pencerede yer tutmaz:** Meta'nın 131049 ile geri çevirdiği alıcı `retry` durumunda bekler ve uçuştaki sayıma girmez; dispatcher diğer alıcılarla pencereyi doldurmaya devam eder. Kampanya, bekleyenler yeniden denenene ya da vazgeçilene kadar `running` kalır (bu sürede dakikada bir tık).
- **Redis şişmez:** Tüm alıcılar asla kuyruğa basılmaz. Kuyrukta en fazla kampanyanın uçuştaki miktarı kadar (adil payı × 10 sn, §6.3) task bulunur. 100k alıcılı kampanya Redis'te birkaç yüz küçük task'tir (payload yalnızca ID).
- **Pause:** `running → paused` (ya da `paused_limit`, §6.3; ileride eklenen duraklatma türleri de `paused` önekiyle genel olarak işlenir). Dispatcher durur. Claim anında kampanyası duraklatılmış olan mesaj `held` olur (`paused_limit` hariç). Her duraklatma `paused_reason` (`manual`, `messaging_limit`, `offer_expired`, `contact_limit` (planın kişi sınırı doldu; yer açılana kadar devam ettirilemez, docs/ENTITLEMENTS.md), `system` …; eski lisans kontrolünün duraklattığı kampanyalarda `license_restricted` kalır), `paused_at`, `paused_by`, varsa `resume_at` ve o anki sayımların anlık görüntüsüyle (`recipients_*`, mesaj durumları, `class_*`) `campaign_pauses` tablosuna yazılır. **Resume:** `paused* → running` + dispatch; `POST /campaigns/{id}/resume-preview` önce kalan alıcıları, izinlerinin şimdiki kararını, şu anki payla tahmini süreyi ve kalan portföy limitini gösterir. Devam ederken ad, öncelik ve hız tavanı değiştirilebilir, `resume_at` ile ileri bir zamana planlanabilir; değişiklikler duraklatma kaydına yazılır. Dispatcher önce `held` mesajları yeniden kuyruğa alır; bunlar aynı mesaj kimliğini korur, gönderilmiş alıcı `pending` olmadığından asla yeniden gönderilmez. **Cancel:** `→ cancelled`. `pending`, `retry` alıcılar ve `pending`/`held` mesajlar `cancelled` olur. Başlat/duraklat/devam/iptal ve öncelik değişikliği audit log'a yazılır (`campaign.started`, `campaign.paused`, `campaign.paused_limit`, `campaign.resumed`, `campaign.cancelled`, `campaign.priority_change`).
- **131049 ve yeniden deneme planı:** Meta bir kampanya mesajını isteğin cevabında ya da kabul ettikten sonra durum webhook'uyla ekosistem sağlığı için geri çevirirse mesaj `failed / ecosystem_limit` olur; kampanya `running`/`paused*` iken ve planı izin veriyorsa alıcı `retry` olur ve en az 24 saat sonra **yeni bir mesaj** alır (`messages.retry_of` eski mesajı gösterir, mesaj başına tek tekrar `UNIQUE`). Ne zaman, kaç kez (1 ya da 2) ve hangi son tarihe kadar deneneceğini kampanyanın planı söyler (`campaigns.resend_*`; varsayılan: otomatik, 24 saat sonra, en çok 2 deneme): [`CAMPAIGN_ANALYTICS.md`](CAMPAIGN_ANALYTICS.md#planning-the-later-tries). İzin ve İYS o anda yeniden kontrol edilir. Bitmiş kampanyadaki alıcı `failed / ecosystem_limit` kalır ve "önceki kampanyada ulaşılamayanlar" kitlesiyle hedeflenebilir.
- **Önceki kampanyada ulaşılamayanlar:** `audience.previous_campaign = {campaign_id, classes}`. Sınıf (`campaign_recipient_class` SQL fonksiyonu) alıcı durumu + son mesaj durumu + `failure_class`'tan çıkar: `temporary`, `rejected_by_meta`, `ecosystem_limit`, `undeliverable`, `permanent`, `never_sent` seçilebilir; `user_stopped_marketing` ve `blocked_by_consent` kesin engel olduğu için seçilemez. Kaynak kampanya bitmiş olmalıdır. Kitle başlatılırken hesaplanır, kişi başına tek alıcı; izin kuralları her kitlede olduğu gibi uygulanır. Ön kontrol (`POST /campaigns/preflight`) sınıf bazlı sayımı `by_failure_class` ile verir.
- **Canlı ilerleme:** dispatcher her tick'te kuyruğa aldığını sayar, 2 sn'de bir ölçülen hızı (`send_rate`) günceller. `campaign.progress` olayı (sayımlar, hız, `eta_seconds`) kampanya başına en fazla 2 sn'de bir yayınlanır; durum değişiklikleri `campaign.updated` ile hemen gider.
- **Planlanmış kampanya:** Scheduler her dakika `UPDATE … SET status='preparing' WHERE status='scheduled' AND scheduled_at <= now() RETURNING id` çalıştırır ve outbox'a yazar.
- **İstatistik (Phase 16C P3):** alıcı satırı mesajının durumunu, zamanlarını, hatasını ve maliyetini `messages` üzerindeki tetikleyiciyle aynı transaction'da yansıtır; sayaçlar (alıcı durumları, sonuçlar, mesaj durumları, cevap/dönüş/çıkış, 131048/131049/131050, maliyet) artımlıdır: `campaign_recipients` ve `messages` tetikleyicileri her değişikliğin farkını `campaign_counter_deltas`'a ekler (ortak satır kilidi yok), `campaign_counter_totals` görünümü bunları `campaign_counters` satırıyla toplar, farklar her dispatcher turunda ve dakikada bir `campaign_reaper` ile satıra aktarılır. Webhook başına COUNT sorgusu yok. `campaign:analytics_reconcile` (5 dk) aktif ve yakın zamanda biten kampanyaların sayaçlarını satırlardan yeniden hesaplayıp kaymayı onarır. Tanımlar ve atama: [`CAMPAIGN_ANALYTICS.md`](CAMPAIGN_ANALYTICS.md).
- **Event log:** `campaign_events` (started, paused, resumed, cancelled, completed, auto_paused + sebep, kullanıcı).

## 8. Webhook alımı (Meta → Messora)

```text
POST /webhooks/whatsapp
 1. Body'yi ham haliyle oku (üst sınır 2 MiB)
 2. X-Hub-Signature-256 doğrula (app secret: DB'de şifreli, bellekte 60 sn cache) — geçersizse 401
 3. INSERT whatsapp_webhook_events(payload jsonb, body_sha256 UNIQUE, received_at) ON CONFLICT DO NOTHING
 4. asynq enqueue webhook:process (task id = event id) — Redis down ise sorun değil (adım 6)
 5. 200 OK  (hedef < 50 ms; DB yazılamazsa 500 → Meta tekrar dener)
 6. reaper: processed_at IS NULL AND received_at < now()-1m olanları yeniden kuyruğa alır
worker webhook:process (idempotent):
  - mesaj: INSERT messages … ON CONFLICT (wamid) DO NOTHING RETURNING id
      → yalnızca yeni satır oluştuysa aynı TX'te: konuşma upsert, 24h pencere güncellemesi,
        outbox(automation.evaluate, webhook.deliver, realtime.publish, media.download)   ← yan etkiler yalnızca yeni mesajda
  - durum: §6.2 madde 6 ; biz_opaque_callback_data ile unknown uzlaştırma
  - template durum güncellemesi, numara kalite güncellemesi, hesap event'leri
  - STOP / opt-out anahtar kelimeleri → kategori bazlı izin değişikliği + consent_events + `subscription_request` tetikleyicisi (listeler firma ayarı; CONSENT.md)
  - `user_preferences` (WhatsApp'ta pazarlamayı Durdur/Devam) → kişinin `meta_marketing_stopped_at` bayrağı
```

- **Adresler (Phase 17 WP5):** her firmanın kendi anahtarlı adresi `https://hooks.<TENANT_BASE_DOMAIN>/meta/<webhook anahtarı>` (aynısı `/webhooks/meta/<anahtar>` altında da) ve firmanın kendi alan adındaki `/webhooks/whatsapp` (`/webhooks/meta`). Anahtarlı adreste kiracı, anahtarın SHA-256'sı ile platform yönlendirme tablosundan (`meta_webhook_keys`) **kiracının altında hiçbir şey okunmadan önce** çözülür; alan adlı adreste alan adı ara katmanı çözer. Sonrası iki yolda aynıdır.
- `GET`: `hub.mode=subscribe` **ve** `hub.verify_token` değeri **o kiracının** doğrulama belirteciyle sabit zamanlı karşılaştırmada eşleşirse `hub.challenge` döner, aksi halde 403.
- `POST`: imza yalnızca o kiracının hesaplarının app secret'larıyla denenir; `entry[].id` kiracıda bağlı olmayan WABA'ya aitse o girdi atılır ve sayılır. Ayrıntı: SECURITY.md "Meta webhook'ları".

## 9. Outbox

`outbox_events(id, topic, payload, available_at, published_at, attempts)` tablosu, iş durumu değişikliğiyle **aynı transaction'da** yazılır. Worker'daki relay:

- `LISTEN outbox` ile uyanır, ayrıca 1 sn'lik yedek polling yapar.
- `SELECT … WHERE published_at IS NULL AND available_at <= now() ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED` ile kayıtları alır.
- İki sıra ayrı ayrı boşaltılır: `task:*` olayları ve gerisi (realtime). Task Redis'e milisaniyenin altında yazılır, realtime olayları Centrifugo'ya HTTP isteğiyle gider; yavaşlayan Centrifugo ya da kampanyanın olay yığını bir yanıtın kuyruğa girmesini bekletmez. Task sırası `id` sırasıyla ilerler. Olaylar `id` sırasıyla, bir istekte en çok 100 tanesi (toplam en çok 512 KB) birlikte gider (Centrifugo batch API; komutları sırayla işler, her komutun sonucu ayrı okunur, idempotency key her olayda kalır). İstek içindeki bir şey yüzünden bütünüyle reddedilirse olayları tek tek gönderilir. Gönderilemeyen olay kendi kanalının sonrakilerini yeniden denenene kadar (en çok 5 deneme, ~30 sn) bekletir, öteki kanalları bekletmez; `campaign:*` kanalları tek sıra sayılır, çünkü uygulamalar bir kampanyayı iki kanaldan dinler. Sınırı: Centrifugo batch'i ilk hatada durdurmaz, bu yüzden tek komutu düşen olayın aynı istekteki sonrakileri ondan önce gitmiş olur; bir kampanyanın alıcıları hep birden cevap verince yeni mesajın duyurusu diğer olayları beklemez.
- Asynq'e `TaskID = outbox:<id>` ile basar (tekrar basılırsa `ErrTaskIDConflict` → zaten yayınlanmış sayılır) veya Centrifugo'ya publish eder, ardından `published_at` set edilir.
- Teslim garantisi en az bir kezdir (at-least-once), tüm tüketiciler idempotent. Yayınlanmış kayıtlar 7 gün sonra silinir.

*Değerlendirilen alternatif:* Centrifugo v6'nın yerleşik PostgreSQL outbox consumer'ı. Yalnızca realtime için işe yarıyor ve Centrifugo'ya DB erişimi gerektiriyor. Tek bir relay hem kuyruk hem realtime için yeterli olduğundan tercih edilmedi.

## 10. Kuyruklar ve worker

| Kuyruk | Öncelik (varsayılan) | Task'ler |
|---|---|---|
| `critical` (kendi yuvaları) | 6 | Etkileşimli işler: `whatsapp:webhook` (müşteri mesajı), `whatsapp:send` (inbox/API/otomasyon kaynaklı), `automation:evaluate`, `automation:run` (müşterinin başlattığı) |
| `campaigns` | 3 | `campaign:materialize`, `campaign:dispatch`, `whatsapp:send` (kampanya mesajı), `whatsapp:webhook` (yalnız durum bildirimi), `automation:evaluate` (kampanya mesajının durumu) |
| `default` | 3 | `automation:run` (gerisi), `automation:resume`, `webhook:fanout`, `webhook:deliver`, `whatsapp:media_download`, zamanlanmış işler (§11) |
| `ai` | 2 | Henüz task yok; Phase 16C'deki AI işleri için ayrıldı |
| `bulk` | 1 | `contacts:import`, `campaign:export`, `whatsapp:history_import`, `whatsapp:history_media`, `whatsapp:webhook_cleanup`, `whatsapp:past_opt_out_requests` |
| `extensions` | — | `extensions:*`; yalnızca `messora-extensions` tüketir (ana worker dinlemez), docs/EXTENSIONS.md §13 |

- **Yönlendirme** `apps/backend/internal/platform/queue` içindeki tablodadır (`PolicyFor`). `whatsapp:send` payload'ı `campaign_id` taşıyorsa (`messaging.SendPayload`) `campaigns` kuyruğuna, taşımıyorsa `critical`'a gider (`RouteTask`). Böylece inbox yanıtları kampanya yükünün arkasında beklemez. İki kuyruk da aynı numara başı hız sınırlayıcısını paylaşır.
- **Durum bildirimi mi, müşteri mesajı mı:** webhook kaydedilirken belirlenir (`messaging.onlyStatuses`). Gövdede yalnızca `messages` alanının `statuses` listesi varsa task'e `"kind":"statuses"` yazılır ve `campaigns`'e gider: bir kampanya mesajı iki üç bildirim olarak geri döner. Mesaj da taşıyan, tanınmayan ya da okunamayan gövde `critical`'da kalır. Bildirimlerin sırası önemli değildir; durum yalnız ileri gider (§6.2).
- **Otomasyonlar:** müşterinin mesajı, tepkisi, kampanya cevabı ya da AI devri koşuyu başlattıysa `automation:run` `"reply":"yes"` taşır ve `critical`'da çalışır; diğer koşular `default`'tadır.
- **Etkileşimli işlerin yuvaları ayrıdır** (`queue.NewWorkers`): öncelik ağırlığı yalnızca bekleyenleri sıralar, dolu yuvayı boşaltmaz. Bu yüzden worker process'i iki asynq sunucusu çalıştırır: biri yalnız `critical`'ı `WORKER_INTERACTIVE_CONCURRENCY` yuvayla (varsayılan `WORKER_CONCURRENCY` kadar), diğeri `WORKER_QUEUES`'taki öbür kuyrukları `WORKER_CONCURRENCY` yuvayla işler. `critical` boşken 100 ms'de bir yoklanır (asynq varsayılanı 1 sn). Yeni kuyruk adı yoktur: eski sürümün worker'ı bütün task'leri tanır, iki sürüm yan yana çalışırken ve geri dönüşte iş kaybolmaz.
- **Ertelemeler kuyruğu değiştirmez:** hız sınırı (`RetryAfterError`) asynq'in aynı task'i aynı kuyrukta yeniden planlamasıyla yapılır ve deneme hakkından düşmez (`IsFailure`).
- Tek worker process'i tüm kuyrukları dinler. Öncelikler `WORKER_QUEUES` ile değiştirilir (varsayılan `critical=6,campaigns=3,default=3,ai=2,bulk=1`, eşzamanlılık `WORKER_CONCURRENCY=20`). Ölçeklemek için aynı imaj farklı `WORKER_QUEUES` değerleriyle çoğaltılır. `WORKER_QUEUES`'tan çıkarılan kuyruk hiç işlenmez; `critical` ya da `campaigns` hiçbir worker'da yoksa sistem sağlığı `worker` bileşenini hatalı gösterir (`unserved_queues`).
- **Retry:** exponential backoff (2 sn taban, ×2, ±%20 jitter, en fazla 10 dk). `RetryAfterError` istenen gecikmeyi kullanır. Kalıcı hatalar `asynq.SkipRetry` ile hemen arşivlenir. Deneme bütçesi task tipine göre aşağıdaki tablodadır (`queue.PolicyFor`; tabloda olmayan tipler `default` kuyruğu ve 10 deneme alır). Değer, ilk denemeden sonraki *başarısız* tekrar sayısıdır.

| Task | Kuyruk | MaxRetry | Neden |
|---|---|---|---|
| `whatsapp:send` | `critical` / `campaigns` | 10 | Meta'ya yapılan denemeler mesajda sayılır ve 8'de `failed` olur (`maxSendAttempts`); geçici Meta hataları erteleme olarak tekrar edilir. Bu bütçe yalnızca altyapı hatalarını (DB/Redis) kapsar. |
| `whatsapp:webhook` | `critical` / `campaigns` | 20 | Son denemede olay `failed` işaretlenir (handler bütçeyi `GetMaxRetry` ile okur). Eşleşmeyen durumlar erteleme olarak 15 dk beklenir. |
| `whatsapp:media_download` | `default` | 8 | |
| `whatsapp:history_media` (telefondan aktarılan geçmişin dosyaları) | `bulk` | 8 | `whatsapp:media_download` ile aynı iş; canlı dosyaları bekletmez. |
| `whatsapp:media_delete` (telefonda silinen mesajın dosyası) | `default` | 8 | Dosya, silme işlemi kaydedildikten sonra silinir. |
| `whatsapp:webhook_cleanup` (ham webhook'ların saklama süresi, silinen kişilerin ham webhook'lardan çıkarılması; docs/DATABASE_DESIGN.md §9) | `bulk` | 2 | Bir sonraki çalışmada kalanlara devam eder. |
| `whatsapp:history_import` (telefonda kalan numaranın rehberi ve geçmişi, docs/WHATSAPP.md "Phone app data") | `bulk` | 3 | Numara başına tek çalışma (`coexistence_imports` satırı kilitlenir); küçük parçalarla ilerler, 20 saniyede bir sıraya yeniden girer; kaybolanı `whatsapp:coexistence_sweep` başlatır. |
| `whatsapp:past_opt_out_requests` (eskiden yazılmış "bana yazmayın" istekleri, docs/CONSENT.md) | `bulk` | 3 | Çalışma alanı başına bir kez, migration 00406 kuyruğa koyar; kişiler 500'lük sayfalarla okunur, kişi satırı kilitlenip yeniden bakılır, ikinci çalışma bir şey değiştirmez |
| `whatsapp:coexistence_sweep` (kaybolan ya da yeniden denenecek aktarımlar, 30 günü geçen ham veriler) | `default` | 2 | Her dakika çalışır. |
| `whatsapp:link_preview` (mesajdaki bağlantının önizlemesi, docs/WHATSAPP.md "Link previews") | `default` | 2 | Sayfa bir kez okunur, sonucu saklanır; okunamayan sayfa hata sayılmaz. |
| `whatsapp:mark_read` (okundu bilgisi, docs/WHATSAPP.md "Read receipts") | `default` | 2 | Müşterinin son mesajı işaretlenir; Meta hatası günlüğe yazılır, tekrar denenmez. |
| `automation:evaluate`, `automation:run`, `automation:resume` | `critical` / `campaigns` / `default` | 10 | Ayrıca `automation_reaper` takılan koşuları yeniden başlatır. |
| `campaign:materialize`, `campaign:dispatch` | `campaigns` | 10 | Kaldığı yerden devam eder (cursor); `campaign_reaper` boşta kalan kampanyayı yeniden tetikler. |
| `webhook:fanout`, `webhook:deliver` | `default` | 10 | Teslim denemeleri ve backoff `webhook_deliveries` tablosundadır; bu bütçe yalnızca kayıt yazılamadığında harcanır. |
| `contacts:import` | `bulk` | 3 | |
| `campaign:export` (büyük alıcı dışa aktarmaları ve rapor XLSX/PDF) | `bulk` | 3 | Dosya 7 gün saklanır; takılan iş 30 dk sonra `failed` olur. |
| Zamanlanmış işler (`maintenance:*`, `campaign:start_due`, `campaign:reaper`, `offers:tick`, `automation:reaper`, `automation:scan`, `webhook:cleanup`, `channels:token_check`) | `default` | 2 | Bir sonraki dilimde zaten yeniden çalışır. |
| `contacts:import_retention` (eski içe aktarmaların dosyaları ve satırları, 30 gün) | `bulk` | 2 | Bir sonraki çalışmada kalanlara devam eder. |
| `platform:tenant_fanout` (zamanlanmış işin bir dilimini aktif her kiracı için kuyruğa alır, §11) | `critical` | 5 | Kaybolursa bütün kiracılar o dilimi kaçırır; kiracı başına task ID'si tekrarda kimseyi iki kez kuyruğa almaz. |
| `ai:reply` (sohbette bir AI turu, bkz. docs/AI.md "Sohbet devri") | `ai` | 3 | Gelen mesaj başına en fazla bir kez gönderir veya devreder (`ai_handled_message_id`); tekrar güvenlidir. |
| `ai:held_reply` (gönderme zamanını bekleyen AI yanıtı, bkz. docs/AI.md "Natural reply speed") | `critical` | 10 | Mesaj başına en fazla bir kez gönderir |
| `autoreply:recheck` (bekletilen müşteri mesajının süresi doldu, bkz. docs/AUTO_REPLIES.md) | `critical` | 10 | Mesaj hâlâ bekletiliyorsa karar verir; karar verilmişse hiçbir şey yapmaz. |
| `autoreply:settle` (otomatik yanıt olabilecek mesaja yeniden bakış) | `default` | 10 | İletildi bilgisi gelince. Bekletilen mesajı erken bırakabilir, en geç `autoreply:recheck` bırakır; kampanya cevapları yığılınca müşteri mesajlarının `critical` yerlerini tutmaz. |
| `autoreply:ai` (kararsız mesaj için AI görüşü) | `ai` | 3 | Mesaj başına AI'a en fazla bir kez sorar (`ai_state`); hata gerçek mesaj sayılır. |
| `autoreply:sweep` (dakikada bir, çalışma alanı başına) | `default` | 2 | Görevi kaybolan bekleyen mesajları serbest bırakır. |
| `ai:classify` (kampanya cevabının AI sınıflandırması, bkz. docs/AI.md "Maliyet ve kullanım") | `ai` | 5 | Kampanya ve kişi başına bir kayıt (`campaign_reply_classifications`, `pending` iken çalışır); sağlayıcı 429'u `Retry-After` ile tekrar denenir, diğer hatalar `failed` olarak saklanır. |
| `ai:attribution_reconcile` (AI kullanımının kampanyaya atanması, saatlik) | `ai` | 2 | Yalnızca kampanyası boş satırları doldurur; bir sonraki saatte tekrar çalışır. |
| `knowledge:read` (AI bilgi bankasının bir kaynağını okuma, docs/KNOWLEDGE.md) | `bulk` | 3 | Üç dakikalık parçalarla ilerler, okunmamış sayfalardan devam eder; okunamayan sayfa hata sayılmaz, kaynağa yazılır. |
| `assistant:read_file` (asistana verilen bir dosyayı okuma, docs/ASSISTANT.md) | `default` | 3 | Dosya başına bir sonuç; okunamayan dosya hata sayılmaz, nedeni dosyaya yazılır. |
| `assistant:files_tick` (asistan dosyalarının temizliği, takılan işler) | `default` | 2 | 15 dakikada bir çalışır. |
| `colleagues:look` (meslektaşa sorunun hatırlatması ve süresinin dolması, docs/ASSISTANT.md) | `default` | 5 | Soru kilitlenip yeniden bakılır; bir kez hatırlatır, bitmiş soruda bir şey yapmaz. |
| `colleagues:sweep` (zamanı gelen ama görevi kaybolan sorular, eski sorular) | `default` | 2 | Saatte bir çalışır. |
| `knowledge:tick` (zamanı gelen yenilemeler, kaybolan okumalar) | `default` | 2 | Beş dakikada bir çalışır. |
| `knowledge:delete_files` (silinen kaynakların dosyaları) | `bulk` | 10 | Silinmiş dosya hata sayılmaz; tekrar güvenlidir. |
| `search:sync` (değişen kayıtların arama dokümanları, docs/PHASE-18.md §P5) | `default` | 10 | Kaydı o anki haliyle okur: varsa ekler/günceller, yoksa siler; tekrar güvenlidir. |
| `search:reindex`, `search:reconcile` (kiracının dokümanlarını yeniden kurma, saatlik uzlaştırma) | `bulk` | 3 / 2 | Bitince yazmadığı dokümanları (`rev`) siler; bir sonraki çalışma tamamlar. |
| `search:maintenance` (platform: indeks ayarları, silinmiş kiracıların dokümanları) | `default` | 2 | Platform task'i (`tenant.System`); arama motoru kapalıyken iş yapmaz. |
| `privacy:tick` (platform: firma veri talepleri, docs/PHASE-19.md P1) | `default` | 2 | Her dakika çalışır: vadesi gelen işleri başlatır, süresi dolan dışa aktarmaları siler, KVKK süresini uyarır. |
| `privacy:run` (platform: bir dışa aktarma ya da silme/anonimleştirme) | `bulk` | 2 | Hata talebe `failed` olarak yazılır; kaybolan iş 3 saat sonra `privacy:tick` ile en fazla 3 kez yeniden başlar. Deneme başına ayrı task ID'si. |
| `privacy:purge` (platform: bir firmanın ya da hesabın kalıcı silinmesi, docs/PURGE.md) | `default` | 1 | Sonuç `purge_runs` satırına yazılır; kuyruğa giremeyen iş `privacy:tick` ile başlar, 1 saatte bitmeyen iş `failed` olur. |
| `platform:price_check` (platform: Meta kartının ve AI fiyatlarının resmî sayfalarla karşılaştırılması, docs/AI.md "Price check") | `bulk` | 1 | Hiçbir fiyatı değiştirmez. Okunamayan sayfa saatte bir yeniden denenir; üst üste üçüncü hata `price_check` uyarısını gönderir. |
| `partners:expire` (platform: sağlayıcı kredilerinin süre dolumu, docs/PARTNERS.md) | `default` | 2 | Süresi geçmiş kredisi kalan firmaları platform rolüyle bulur, her müşterinin lotlarını o firmanın kendi transaction'ında kilitleyip `expire` kaydıyla sıfırlar; tekrar güvenlidir. |
| `google:index_tick` (platform: sitenin sayfalarının dizin durumu, docs/GOOGLE.md) | `bulk` | 1 | Her dakika çalışır; çalışma `google_index_state` satırında sahiplenilir. Site haritalarını okur, süresi gelen sayfaları günlük kota içinde denetler. Kaybolan çalışma 15 dakika sonra yeniden başlar. |
| `google:data_tick` (platform: Search Console ve Analytics verilerinin kaydı, docs/GOOGLE.md) | `bulk` | 1 | Her dakika çalışır; kaynak başına `google_sync_state` satırında sahiplenilir. 00:00 UTC'de son günleri (Search Console 5, Analytics 4) yeniden çeker, geçmişi parça parça günlük çağrı bütçesi içinde doldurur. Kaybolan çalışma 5 dakika sonra devralınır. |
| `extensions:connect`, `extensions:check`, `extensions:disconnect`, `extensions:delivery`, `extensions:action`, `extensions:runtime` (kurulu entegrasyonlar, docs/EXTENSIONS.md §13); `extensions:store_sync`, `extensions:store_lookup` (mağazalar, docs/COMMERCE.md) | `extensions` | 12 | `messora-extensions` işler; kalıcı hatalar ve son deneme kaydedilip bitirilir (`failed`), oran sınırı `Retry-After` ile beklenir. Sağlık kontrolleri ve temizlik servisin kendi dakikalık döngüsündedir (zamanlayıcı kullanılmaz: servis kapalıyken Redis'te iş birikmez). |
| `platform:tenant_activity` (platform: firmaların günlük mesaj sayıları, DATABASE_DESIGN.md §6) | `bulk` | 1 | 15 dakikada bir, sistem havuzunda tek sorgu. Kaybolan çalışmanın günlerini sonraki yeniden sayar. |

- **Ölü mektup (dead letter):** Bütçesi biten veya `SkipRetry` dönen task asynq "archived" kümesine geçer (asynq kuyruk başına en fazla 10.000 kaydı 90 gün tutar). Kuyruklar bütün kiracılarındır; panel yalnızca **isteğin kiracısının** task'lerini gösterir (task başlığındaki `messora-tenant`, `system.TenantScope`): liste, sayılar, tekrar deneme ve silme. Başka kiracının task'i `404`'tür. Bütün kiracıları ve kiracısız task'leri gösteren görünüm platform yönetici paneli içindir (`system.PlatformScope`, WP2). Kiracı sayısı kuyruk başına en yeni ~1000 arşiv kaydından sayılır. Panelde **Ayarlar → Başarısız işler** (`GET /system/failed-jobs`, `settings.read`) bu kayıtları en yeniden eskiye listeler: tip, kuyruk, son hata (kimlik bilgileri maskelenir), başarısızlık zamanı, deneme sayısı ve payload'dan yalnızca `_id` ile biten alanlar. Payload'ın kendisi asla döndürülmez. `POST /system/failed-jobs/{queue}/{id}/retry` task'i tekrar kuyruğa alır (bütçesi bittiği için yeniden başarısız olursa hemen arşive döner), `DELETE …/{queue}/{id}` siler. İkisi `settings.update` ister ve audit log'a yazılır (`failed_job.retry`, `failed_job.delete`). Toplam sayı `/system/status` yanıtındaki `failed_jobs` alanında ve genel bakış sayfasında uyarı olarak görünür. Mesajlar için asıl kayıt yine DB'deki `failed` durumudur.
- **Kiracı bağlamı (Phase 17):** her task kiracısını `messora-tenant` başlığında taşır (outbox satırından ya da zamanlayıcının dağıtımından). Worker ara katmanı (`queue.TenantMiddleware`) işleyiciyi o kiracı olarak çalıştırır. Başlığı olmayan task yalnızca kısa bir platform listesindeyse (`queue.IsPlatformTask`: `platform:tenant_fanout`, `maintenance:outbox_cleanup`, `search:maintenance`) `tenant.System` olarak çalışır; diğerleri çalıştırılmadan `SkipRetry` ile ölü mektuba düşer (`ErrNoTaskTenant`).
- **Kiracı bağlamı (Phase 17):** her task kiracısını `messora-tenant` başlığında taşır (outbox satırından ya da zamanlayıcının dağıtımından). Worker ara katmanı (`queue.TenantMiddleware`) işleyiciyi o kiracı olarak çalıştırır. Başlığı olmayan task yalnızca kısa bir platform listesindeyse (`queue.IsPlatformTask`: `platform:tenant_fanout`, `maintenance:outbox_cleanup`, `platform:status_monitor`) `tenant.System` olarak çalışır; diğerleri çalıştırılmadan `SkipRetry` ile ölü mektuba düşer (`ErrNoTaskTenant`).
- **Asynq notu:** v0.26 (1.0 öncesi). Sürüm `go.mod`'da sabit, asynq'e özgü kod `apps/backend/internal/platform/queue` arkasında. Böylece gerekirse değiştirilebilir. Asynq Redis'te `noeviction` gerektirir.

### 10.1 Kiracılar arası adillik (Phase 17 WP3)

Bir kiracının yükü (10.000 mesajlık kampanya, binlerce durum webhook'u, yavaş bir webhook uç noktası) diğer kiracıları bekletmemeli. Model üç katmanlıdır:

1. **Kuyruk ağırlıkları** (`WORKER_QUEUES`): gelen kutusu, webhook ve otomasyon `critical`'da, kampanya `campaigns`'te, toplu işler `bulk`'ta. Ağırlıklar kiracıdan bağımsızdır; bir kiracının kampanyası başka kiracının gelen kutusunu değil, en çok kendi kuyruğundaki işleri geciktirebilir.
2. **Kiracı başına worker payı** (`queue.TenantLimiter`): bir worker process'inde tek kiracı eşzamanlılığın `fairness.tenant_share` kadarını (varsayılan 0,5; `WORKER_CONCURRENCY=20` ile 10 slot) her zaman kullanabilir. Payın üstüne, worker'da **boşta pay dışı slotların yarısı (headroom, 20'de 5) kaldığı sürece** yine çalışır: sakin bir worker'da yalnız çalışan kiracı hiç yavaşlamaz, testler ve düşük yük hiçbir erteleme gecikmesi ödemez. Worker o kadar doluysa payın üstündeki task çalıştırılmaz, ertelenir ve kiracının kendi yuvaları boşaldıkça **sırayla** döner (`queue.line`: her saniyeye, kiracının task'lerinin ortalama süresine göre yuvaların kaldırabileceği kadar task; en çok ~5 sn). Hepsi aynı anda dönseydi birkaç yuva dolu bulunur, yuvalar sonraki dalgaya kadar boş kalırdı. Erteleme `RetryAfterError` iledir (deneme hakkı harcanmaz, ölü mektuba gitmez; son denemedeki task ertelenmez çünkü asynq onu arşivlerdi). Boşalan slot sıradaki task'i, genelde başka kiracınınkini alır; yeni gelen kiracı headroom'daki boş slotu hemen bulur. Sınır process başınadır; bellekte sayıldığı için Redis turu eklemez ve ölen process slot sızdırmaz. Platform task'leri sınırlanmaz. Etkileşimli ve ortak yuvalar **ayrı sayılır** (`queue.Limiters`): kiracının kampanyası kendi yanıtlarının payını tüketmez, etkileşimli yuvalarda da aynı pay geçerlidir (API'den binlerce mesaj yağdıran kiracı diğerlerine yer bırakır; erteleme orada 0,2–0,5 sn). Ortak yuvalardaki `ai:reply` yalnız kiracının diğer AI turlarına göre ölçülür; `campaign:dispatch` ve kampanya durum bildirimleri (`whatsapp:webhook`) da kendi türlerine göre: kampanyanın sıradaki mesajlarını kuyruğa koyan iş, kendi koyduğu mesajların arkasında beklemez. Ertelemeler `messora_tasks_tenant_deferred_total{slots="interactive"|"shared"}` ile izlenir. **Sınır:** B'nin işi, A'nın kuyrukta önde bekleyen task'lerinin headroom slotlarınca atlanması kadar bekler (task başına bir dequeue + erteleme, ~1–2 ms), A'nın kampanyasının gönderilmesi kadar değil. Deterministik model testi (`TestFairShareBoundsTheWaitBehindANoisyTenant`, sahte saat): 10.000 × 100 ms'lik A kuyruğunun arkasındaki B mesajı sınırsız 50 sn, sınırla ~4 sn bekler; gerçek asynq testi (`TestFairShareOnARealWorker`) 400 task'lik backlog'da B'nin 3 sn içinde çalıştığını ve A'nın 4 slotun en fazla 3'ünü (pay 2 + headroom dışı 1) tuttuğunu doğrular.
3. **Kiracı başına kampanya hızı** (§6.3): kiracının bütün kampanya gönderimleri ortak bir GCRA kovasından geçer (`fairness.tenant_campaign_mps`, varsayılan 200/sn).

Ayarlar `platform_settings` tablosunda `fairness` anahtarındadır (`{"tenant_share": 0.5, "tenant_campaign_mps": 200}`; eksik alan varsayılanı korur, aralık dışı değer varsayılana döner), 30 sn önbelleklenir (`apps/backend/internal/platform/fairness`). Platform paneli (WP2) gelene kadar SQL ile değiştirilir. Plan bazlı farklı sınırlar WP8'de.

### 10.2 Redis anahtarları (Phase 17 WP3)

- **Kiracıya ait her anahtar** kiracının önekindedir: `messora:t:{<tenant_id>}:<anahtar>` (`tenant.RedisKey`). Hash tag kiracı kimliğidir; bir kiracının anahtarları Redis Cluster'da aynı slot'tadır (gönderim zamanlayıcısının çok anahtarlı Lua çağrısı için gerekli). Kiracısız işin öneki `messora:t:{-}:`'dir, hiçbir kiracıyla çakışmaz.
  - `rl:api:<principal>`: API hız sınırı, oturum ve API anahtarı başına (apiguard).
  - `send:pn:<numara>`, `send:pn:<numara>:campaigns`, `send:pn:<numara>:c:<kampanya>`, `send:campaigns`, `share:pn:<numara>:<kampanya>`: gönderim zamanlayıcısının kovaları ve payları (§6.3).
  - `aimd:<numara>` (+`:cool`, `:inc`): numaranın AIMD hızı.
- **Kişi ve platform genelinde kalanlar** (`tenant.GlobalRedisKey`, `messora:<anahtar>`): anonim API isteği sınırı IP başına (`rl:api:anon:<ip>`: alan adı değiştirmek fazladan bütçe vermez), giriş kilidi e-posta başına, 2FA challenge'ı ve TOTP tekrar koruması (`rl:login:*`, `rl:reset:*`, `rl:reauth:*`, `rl:password:*`, `mfa:*`, `totp:used:*`; WP2 global kullanıcıda kişi başına sayılmaları gerekir) ve zamanlayıcının lider kilidi (`scheduler:leader`). asynq kendi `asynq:` anahtarlarını kullanır; kiracı task başlığındadır.
- Idempotency anahtarları PostgreSQL'dedir (`idempotency_keys`, birincil anahtar `(tenant_id, principal, key)`); advisory lock'lar kiracıyı anahtarlarında taşır (`messora.owner_changes:<kiracı>`, `messora.portfolio:<kiracı>:<hesap>`).

## 11. Scheduler

- Asynq Scheduler birden fazla instance'ta duplicate üretir. Bu yüzden scheduler process'i Redis lease lock (`SET NX PX` + yenileme) ile **leader** seçer, yalnızca leader tick atar.
- İkinci güvenlik katmanı: her tick task'inin ID'si zaman dilimini içerir (`sched:<iş>:<dilimin unix zamanı>`, ör. `sched:campaigns_due:1795640700`), bu da duplicate'i asynq'te engeller.
- Üçüncü katman: işler DB'de atomik claim ile yapılır.
- **Kiracı başına dağıtım (Phase 17 WP3):** platform işi dışındaki her iş aktif her kiracı için ayrı çalışır. Zamanlayıcı veritabanına bağlanmaz: dilimi tek bir `platform:tenant_fanout` task'i olarak kuyruğa alır (`sched:<iş>:<dilim>`). Worker bu task'te aktif kiracıları sistem havuzundan (`messora_system`, `tenant.ListActive`; askıdaki ve silinen kiracılar hariç) okur ve işi her kiracı için `messora-tenant` başlığıyla, `sched:<iş>:<dilim>:<kiracı>` task ID'siyle kuyruğa alır; tekrar çalışan dağıtım kimseyi iki kez kuyruğa almaz. Kiracı işleri RLS altında yalnızca kendi verisini görür, böylece eski "bütün veriyi tara" işleri değişmeden kiracı başına çalışır. Platform işleri (`Platform: true`: `maintenance:outbox_cleanup` ve Faz 18 P12 uptime izleyicisi `platform:status_monitor`) bir kez, kiracısız çalışır; `scheduler.New` platform bayrağıyla task tipinin platform listesinde olmasının uyuştuğunu denetler. Maliyet: dakikalık 6 iş × N kiracı task/dk; 1000 kiracıda ~100 task/sn, kısa ve çoğu boş.

| İş (`apps/backend/internal/app/scheduler.go`) | Task | Periyot |
|---|---|---|
| Vadesi gelmiş planlı kampanyaları başlat | `campaign:start_due` | 1 dk |
| Kampanya sayaçlarının uzlaştırılması, kampanya koruması (spam eşikleri) ve süresi dolan dışa aktarma dosyalarının silinmesi | `campaign:analytics_reconcile` | 5 dk |
| Kampanya/gönderim reaper'ı: `sending`'de kalan mesajlar `unknown` olur, kuyruğu kaybolmuş `pending` mesajlar yeniden kuyruğa alınır, boşta kalan kampanya dispatcher'ı yeniden tetiklenir | `campaign:reaper` | 1 dk |
| Süreli teklifler: `scheduled` → `active` → `expired`; biten teklifin kampanyaları `offer_expired` ile duraklar, `offer.updated` yayınlanır | `offers:tick` | 1 dk |
| Otomasyon reaper'ı: süresi dolan beklemeler ve takılan koşular | `automation:reaper` | 1 dk |
| Zamana bağlı otomasyon tetikleyicileri (`window_closing`, `no_reply`; docs/AUTOMATIONS.md) | `automation:scan` | 1 dk |
| Yayınlanmış outbox kayıtlarının temizliği (7 gün) | `maintenance:outbox_cleanup` | 1 sa |
| Süresi dolmuş oturum ve idempotency anahtarı temizliği | `maintenance:identity_cleanup` | 1 sa |
| Giden webhook olay/teslim kayıtlarının temizliği | `webhook:cleanup` | 6 sa |
| Meta'dan gelen ham webhook'ların temizliği ve silinen kişilerin bunlardan çıkarılması | `whatsapp:webhook_cleanup` | 6 sa |
| WhatsApp erişim token'ı kontrolü | `channels:token_check` | 6 sa |
| AI kullanımı kampanya ataması uzlaştırması (son atama penceresi + 1 gün, kampanyası boş satırlar) | `ai:attribution_reconcile` | 1 sa |
| 30 günden eski içe aktarmaların (bitmiş ya da hiç başlatılmamış) dosyası, hata raporu ve satırı | `contacts:import_retention` | 6 sa |
| Asistan dosyaları: silinen sohbetlerin, hiç gönderilmeyen ve süresi dolan dosyaların silinmesi, yarıda kalan işler | `assistant:files_tick` | 15 dk |
| Meslektaşa sorular: zamanı gelenler ve 180 günden eskiler | `colleagues:sweep` | 1 sa |
| Arama: eski sürüm ya da bir haftalık dokümanları yeniden kurma, pencere dışı mesajları silme, üye dokümanları | `search:reconcile` | 1 sa |
| Arama motoru bakımı (platform): indeks ayarları, silinmiş kiracıların dokümanları | `search:maintenance` | 1 sa |
| Firma veri talepleri (platform): onaylı dışa aktarmalar ve cayma süresi biten silme/anonimleştirme başlar, süresi dolan dışa aktarma dosyaları silinir, KVKK 30 gün süresi 5 gün kala uyarır | `privacy:tick` | 1 dk |
| Sağlayıcı kredileri (platform): süresi geçen lotların kalanı `expire` kaydıyla silinir (docs/PARTNERS.md) | `partners:expire` | 5 dk |
| Google dizin durumu (platform): istenen ya da bir saati geçen denetim başlar (docs/GOOGLE.md) | `google:index_tick` | 1 dk |
| Google verileri (platform): her gece 00:00 UTC, istendiğinde ya da geçmiş doldurulurken (docs/GOOGLE.md) | `google:data_tick` | 1 dk |
| Firmaların günlük mesaj sayıları (platform): 15 dakikada bir, dün ve bugün yeniden sayılır | `platform:tenant_activity` |
| Numara bilgisi senkronu (`throughput`, `quality_rating`, portföy mesajlaşma limiti) | — | *Planlandı: Phase 16C P0* |

- Meta webhook olayları alındıkları transaction'da outbox'a yazıldığı için ayrı bir webhook event reaper'ı yoktur. Outbox relay'i yayınlanamayan kaydı kendisi tekrar dener.
- Template'ler hesap bağlanırken ve panelden elle yenilenince senkronlanır, durum değişiklikleri `message_template_status_update` webhook'uyla gelir. Periyodik template senkron işi yoktur.
- `unknown` mesajlar için zaman aşımı işi yoktur: mesaj, Meta'dan durum webhook'u gelene kadar `unknown` kalır (§6.2).

## 12. Gerçek zamanlı (Centrifugo v6)

- Centrifugo config'ini `messora init` üretir (`provision.CentrifugoConfig`): token ve subscription token HMAC secret'ı, `allowed_origins` = `PUBLIC_APP_URL`, kapalı admin UI, tek namespace `tenant`. Client publish yoktur; token'sız abonelik yoktur (`allow_subscribe_for_client` kapalı), kullanıcıya sınırlı (`#`) kanal da yoktur: kanal adı tek başına hiçbir şey açmaz.
- **Kiracı öneki (Phase 17 WP3):** her kanal bir kiracınındır. Kod aşağıdaki mantıksal adlarla yayınlar ve yetki verir; Centrifugo'da, token'larda ve `/realtime/sync`'te ad kiracı önekini taşır: `tenant:<tenant_id>:<mantıksal ad>` (ör. `tenant:0191…:inbox:all`; `realtime.TenantChannel`). Centrifugo namespace adı en az iki karakter istediği için önek `t:` değil `tenant:`'dır. Yayıncı öneki her zaman outbox satırının kiracısından alır (topic'ten değil); kiracısız olay yayınlanmaz. Token'lar yalnızca oturumun kiracısının kanalları için verilir, istek alan adının kiracısı da oturumunkiyle aynı olmalıdır. Centrifugo kullanıcısı `<tenant_id>:<user_id>`'dir (`realtime.ConnectionUser`): bir kişinin bir kiracıdaki oturumuyla aldığı abonelik token'ı, başka kiracı için açılmış bağlantıda geçmez. Bağlantı token'ı yanıtı `channel_prefix` alanını taşır.
- **Token'lar:** `POST /api/v1/realtime/connection-token` ve `POST /api/v1/realtime/subscription-token` (yalnızca `session` şeması, API key'ler reddedilir). Go, gocent'in `token` paketiyle HS256 JWT üretir, ömür 10 dakika. SDK süresi dolmadan yenisini ister; devre dışı bırakılan kullanıcı veya geri alınan yetki en geç bu sürede erişimini kaybeder.
- **Kanallar ve izinler** (`apps/backend/internal/modules/realtime/channels.go`, tek kaynak):
  - `personal:#<user_id>`, `user:<user_id>` (bildirim merkezi, Phase 18 P6; abonelik token'ı ve yeniden senkron yalnızca o kullanıcıya, bkz. docs/NOTIFICATIONS.md) ve `system:notifications`: connection token'ın `subs` claim'i ile sunucu tarafı abonelik.
  - `inbox:all`: yalnızca `conversations.read_all` (tüm konuşmaların kimliklerini taşır).
  - `inbox:unassigned`: `conversations.read` veya `conversations.read_all`; atanmamış konuşmaların olayları. Departman modunda (Departmanlar eklentisi) `read_all` olmayanlardan yalnızca hiçbir departmanı olmayanlar.
  - `inbox:department:<id>`: `conversations.read_all` veya, `conversations.read` ile, departmanın üyesi (Departmanlar eklentisi; kontrol `departments.Service.MemberOf`).
  - `conversation:<id>`: `conversations.read_all` veya, `conversations.read` ile, kendisine atanmış ya da atanmamış konuşmalar (kontrol `conversations.Service.CanRead`, token verilirken).
  - `campaign:all` ve `campaign:<id>`: `campaigns.read`.
  - `system:ops`: operasyon merkezinin bölüm ipuçları; operasyon bölümlerinden birini okuyabilen herkes (`campaigns.read`, `conversations.read(_all)`, `automations.read`, `settings.read`; `realtime.OpsPermissions`). Mevcut Centrifugo yapılandırmaları yeni namespace gerektirmesin diye `system` namespace'inde, abonelik token'ıyla.
  - `support:tickets`: çalışma alanının destek taleplerindeki değişiklikler; oturum açmış her üye (abonelik token'ı). Bkz. docs/SUPPORT.md "Realtime".
  - Platform yönetim panelinin kendi bağlantısı vardır: `POST /api/v1/platform/realtime/connection-token` (yalnızca `platform` şeması) `tenant:platform:support:tickets` kanalını `subs` claim'iyle açar; abonelik token'ı yoktur. `platform` bir UUID olmadığından çalışma alanı oturumlarına bu önek için token verilmez; aynı namespace kullanıldığı için Centrifugo yapılandırması değişmez.
  - Bilinmeyen veya bozuk her kanal `403 CHANNEL_FORBIDDEN`. Centrifugo token'daki `sub` ve `channel`'ı ayrıca doğrular: başka kullanıcının ya da başka kanalın token'ı reddedilir.
- **Yönlendirme (görünürlüğe göre):** Konuşma ve mesaj olayları `realtime.ConversationChannels` ile dağıtılır: her zaman `inbox:all` ve `conversation:<id>`; ayrıca konuşma atanmamışsa `inbox:unassigned`, atanmışsa atanan kişinin `personal:#<id>` kanalı. Böylece yalnızca `conversations.read` yetkisi olan temsilci, göremediği konuşmaların kimliğini ya da durumunu hiçbir kanalda almaz. Atama değişince (`PublishConversationChange`) önceki kitle de (önceki atanan ya da atanmamış havuzu) yeni durumu bir kez alır, istemci konuşmayı listeden düşürür. Konuşması olmayan mesaj olayları yalnızca `inbox:all`'a gider. Departman modunda (`realtime.ConversationChannelsFor`; mod ve salt-okunur erişim sahipleri yayınlayan transaction içinde `realtime.SetAudience` ile kurulan `departments.Service.Audience`'tan okunur) yönlendirmesi süren konuşma yalnızca `inbox:all`'a (ve kendi kanalına, atanmışsa atanana) gider; diğerleri atanana, departmanın `inbox:department:<id>` kanalına (atanmış olsa da), departmanı da atananı da yoksa `inbox:unassigned`'a ve salt-okunur erişimi olanların `personal:#<id>` kanalına. Departman değişince önceki departman da yeni durumu bir kez alır. `conversation.updated` olayı `department_id` ve `routing_state` taşır.
- **Yayınlama:** Üretici, iş değişikliğiyle aynı transaction'da `realtime.Publish(ctx, tx, kanal, event)` (birden çok kanal için `PublishAll`) çağırır. Bu, `rt:<kanal>` topic'li bir outbox satırıdır. Worker'daki relay `rt:` prefix'ini Centrifugo publish API'sine yönlendirir, idempotency key `outbox:<id>`'dir (tekrar eden publish client'a iki kez ulaşmaz). Platform kanallarının topic'i `platform-rt:<kanal>`'dır (`realtime.PlatformPublisher`).
- **Event zarfı:** Her event `realtime.Envelope` gömer: `type`, `v` (sürüm, şu an 1), `id` (event başına benzersiz UUIDv7; aynı event birden çok kanala yayınlansa da tek `id` taşır, client tekrarı eler), `ts` (üretim anı, UTC). Alanlar eklemek sürüm artırmaz; anlam değişirse `v` artar. Event'ler yalnızca ID ve durum taşır, mesaj gövdesi taşımaz. Client ayrıntıyı API'den kendi yetkisiyle çeker.
- **Adlandırma:** `<alan>.<olay>`; alan iş nesnesidir (`message`, `conversation`, `campaign`, `automation.run`, `ai`, `notification`), olay geçmiş zaman fiili (`created`, `updated`) ya da durum akışı için isim (`status`, `progress`, `activity`). Client bilmediği türleri yok sayar. Ayrılmış (tanımlı, henüz yayınlanmayan) tür: `campaign.progress`.
  - `message.created`: gelen mesaj (webhook) veya kuyruğa alınan giden mesaj. `message_id`, `contact_id`, `phone_number_id`, `direction`, `message_type`, `status`, `at`.
  - `message.status`: gönderim sonucu (sent / failed / unknown) veya webhook'tan gelen gerçek bir durum değişikliği. Değişmeyen (eski sıradaki) status yayınlanmaz.
  - `message.updated`: mesajda teslim durumu dışında görünen bir şey değişti; `changed` neyin değiştiğini söyler. `reactions`: mesaja gelen tepki eklendi, değişti, kaldırıldı ya da gönderilemedi (`message_id` tepki verilen mesajdır); `media`: mesajın dosyası indirildi, artık gösterilebilir; `link_preview`: mesajdaki bağlantının önizlemesi hazır. Alanlar `message.created` ile aynıdır.
  - `conversation.updated`: konuşmaya mesaj geldi/gitti, atama, durum veya okunmamış sayısı değişti. `conversation_id` olmadan gelirse birçok konuşma birden değişmiştir (toplu okundu işaretleme): istemci listeyi yeniden okur. Yukarıdaki yönlendirmeyle yayınlanır. Mesaj event'leri de aynı kanallara gider ve `conversation_id` taşır.
  - `campaign.updated`: kampanya durumu veya sayaçları değişti; `campaign:all` ve `campaign:<id>`'ye yayınlanır.
  - `conversation.updated` ayrıca `owner_type`, `ai_mode`, `ai_status` ve `pending_handoff` (bekleyen escalation) taşır (16C P6).
  - `conversation.handoff`: sorumlu veya AI modu değişti (AI'a devir, insana devir, escalation, devralma). `conversation_id`, `handoff_id`, `owner_type`, `ai_mode`, `reason`, `pending`, `assignee_id`; `ConversationChannels` ile.
  - `conversation.activity`: sohbetin aktivite zaman çizelgesine kayıt eklendi (`activity_id`, `kind`); yalnızca `conversation:<id>`. İstemci kaydı `GET /conversations/{id}/activity` ile çeker.
  - `ai.status`: AI'ın sohbetteki durumu (`thinking`, `idle`, `error` + `detail`); yalnızca `conversation:<id>`.
  - `automation.run.updated`: sohbete bağlı bir otomasyon koşusu başladı, ilerledi veya bitti (`run_id`, `automation_id`, `status`, `started_by`, `steps_done`, `finished_at`); yalnızca `conversation:<id>`.
  - `ops.updated`: operasyon merkezinin bir bölümü başka hiçbir olayın göstermediği biçimde değişti (`section`: `automations` | `alerts`); yalnızca `system:ops`, kimlik taşımaz. Bkz. "Operasyon merkezi".
  - `support.ticket.updated`: bir destek talebi açıldı ya da değişti (`ticket_id`); firmanın görebildiği değişikliklerde `support:tickets`, her değişiklikte platform kanalı. Yeniden senkron yoktur, boşluktan sonra sayfa kendini yeniden okur.
  - `notification.created`: kişiye özel bildirim (`kind`, `conversation_id`, `contact_id`) `personal:#<id>` kanalında. Türler: `consent.opt_out_requested`, `conversation.escalated` (AI insana devretti), `conversation.handed_over` (bir kişi sohbeti devretti). Atanmamış sohbet için konuşmaları okuyabilen herkese, atanmış sohbet için yalnızca atanana gider.
- Event'ler kalıcı veri değildir. `tenant` namespace'inde history 200 kayıt / 10 dk, `force_recovery` açık (Phase 17'den önce kanal türü başına namespace vardı; `messora init` yapılandırmayı her çalışmada yeniden yazar, yükseltmede Centrifugo yeniden başlatılmalıdır).
- **Yeniden senkron:** `GET /api/v1/realtime/sync?channel=<kanal>&since=<RFC3339>` (yalnızca `session`, kanal yetkisi abonelik token'ıyla aynı) kanalın `since`'ten beri duyuracağı şeylerin güncel halini, o kanalın event'leri biçiminde döner: inbox/personal/conversation kanalları için `since`'ten beri değişen ve çağıranın görebildiği konuşmalar (`conversation.updated`, en çok 200), kampanya kanalları için değişen ve aktif kampanyalar (`campaign.updated`, en çok 50). Fazlası varsa `has_more: true`.
- **Frontend:** `RealtimeProvider` (`apps/web/src/components/realtime.tsx`) panel layout'unda tek bağlantı açar: `wss://<origin>/connection/websocket` (Caddy `/connection/*` → centrifugo). Sayfalar mantıksal kanal adlarıyla çalışır; sağlayıcı ilk bağlantı token'ını aboneliklerden önce alır, `channel_prefix`'i abone olurken ekler, gelen olaylardan ve konumlardan siler. Token'lar Server Action'larla BFF üzerinden alınır, session token ve secret'lar tarayıcıya ulaşmaz. SDK kopmada backoff ile kendiliğinden yeniden bağlanır. Client her event'i `id` ile tekrar eler (sınırlı LRU, `lib/realtime-sync.ts`), kanal başına son offset/epoch'u ve kanalın en son güncel olduğu anı tutar (bağlıyken 30 sn'de bir işaretlenir; cihaz uyurken zamanlayıcı durduğundan boşluğu doğru sınırlar). Abonelik `wasRecovering && !recovered` ile gelirse (history dolmuş, Centrifugo yeniden başlamış) önce `/realtime/sync` çağrılır; dönen anlık görüntüler normal event olarak (`synced: true`) dinleyicilere verilir, ardından client tarafı `realtime.resynced` event'i gelir. `loading.tsx` arkasındaki bir sayfa layout'tan sonra hydrate olur; bu arada olay ya da sinyal gelen her kanal için geç bağlanan dinleyiciye bir kez `realtime.resynced` verilir (yalnızca ilk sayfa yüklemesinde, panel içi gezinmede değil). Boşluk 1 saatten uzunsa, an bilinmiyorsa ya da `has_more` ise `router.refresh()` yapılır. Gelen kutusu (`lib/inbox-live.ts`) sayfayı yenilemez: olayın adını verdiği satırları ve açık konuşmanın değişen parçalarını okur (bkz. INBOX.md "How the panel stays current"). `<RealtimeRefresh channel types>` sayfalara polling'siz yenileme sağlar. CSP `connect-src` yalnızca aynı origin'in `ws(s)://` adresine izin verir.
- **Operasyon merkezi (16C P9):** genel bakış sayfası (`/`) `GET /api/v1/ops/overview` (yalnızca `session`) ile tek çağrıda ilgilenilmesi gerekenleri okur; sistem sağlığı `/?tab=system` sekmesinde (`settings.read`). Bölümler yetkiye göre süzülür (`apps/backend/internal/modules/ops`, `ops.Resolve`): `campaigns` (`campaigns.read`: duruma göre sayılar — bugün tamamlanan/başarısız `tz`'ye göre —, gönderen/duran/zamanlanmış en çok 30 kampanya ilerleme sayaçları, ölçülen hız, ETA, `a_cost_micros` gerçekleşen maliyet ve hesap para birimi, 131048 sayısı (Meta gönderimi sınırladı), ayrıca P2 gönderim sırası), `conversations` (`conversations.read` veya `read_all`, `ListConversations` görünürlük kuralıyla: kabul edilmemiş escalation'lar sebep ve yaşla, atanmamış ve AI'da olmayan bekleyenler, son mesajı müşteriden olan açık sohbetler, AI'daki açık sohbet sayısı, son 24 saatin gelen/giden son 20 mesajı — konuşması olmayan mesajlar yalnızca `read_all` ile, gerçek zamanlı olaylarıyla aynı), `activity` (`read_all`: son 24 saatin saatlik gelen/giden sayısı), `automations` (`automations.read`: çalışan koşular ve son 24 saatte hata verenler `error_code`/`attempt` ile; sohbet bağlantısı yalnızca kullanıcı o sohbeti açabiliyorsa), `alerts` (`settings.read`: ölü iş sayısı, hata/devre dışı ya da token uyarılı hesaplar, RED/YELLOW numaralar, son 7 günün Meta hesap olayları, aşılmış AI bütçesi), `pulse` (`conversations.read_all` veya `campaigns.read`: kayan 7×24 saatlik pencere ve ondan önceki 7×24 saat; gelen mesaj, medyan ilk yanıt süresi, yalnızca AI'ın yanıtladığı ve kapanan sohbetler `read_all` ile, kampanya mesajlarının okunma oranı `campaigns.read` ile; okunamayan ya da ölçecek bir şeyi olmayan rakam, hiç rakam kalmazsa bölüm düşer). `sections=` ile yalnızca istenen bölümler döner; bölümler paralel okunur. Listeler sınırlıdır, `*_total` hepsini sayar. Mesaj sorguları UUIDv7 birincil anahtarı üzerinden zamana göre sınırlanır (`ops.SinceID`), yeni indeks gerekmez; koşu listeleri için kısmi indeksler (00022), `pulse`'un kapanan sohbet sayısı için `conversation_activity (tenant_id, created_at) WHERE kind = 'closed'` (00126).
  - **Canlılık, polling yok:** sayfa mevcut olayları dinler — `campaign:all` üzerindeki `campaign.updated`/`campaign.progress` satırı yerinde günceller (durum değişince bölümü yeniden okur), gelen kutusu kanallarındaki (`inbox:all`, `inbox:unassigned`, `personal:#<id>`) `conversation.updated`, `conversation.handoff`, `message.created`, `notification.created` konuşma bölümünü yeniden okutur. Sayaçların istemcide türetilemediği yerler için `ops.updated` ipucu: `automation_runs` ekleme ve bitiş durumuna geçiş, `whatsapp_account_events` eklemesi (numara kalite değişimi dahil, 00019 tetikleyicisi) ve hesabın durum/token uyarısı değişimi veritabanı tetikleyicileriyle (`ops_hint()`, değişiklikle aynı transaction'da outbox'a) yazılır — böylece P8 dahil her kod yolu kapsanır; ölü mektuba düşen iş worker'ın asynq hata işleyicisinden (`queue.ServerOptions.OnArchived`) yazılır. İstemci ipuçlarını 800 ms'de gruplayıp yalnızca ilgili bölümleri ister; `system:ops` geri kazanılamazsa `realtime.resynced` ile tüm bölümleri yeniden okur. Hızlı aksiyonlar mevcut uçlarla: durdur, devam (P2 devam önizleme penceresi), devral (P6 takeover), bana ata, ilgili sayfalara bağlantılar. Açık: AI bütçesinin aşılması ipucu üretmez (uyarılar bölümü bir sonraki ipucu ya da yeniden senkronda güncellenir).
- Centrifugo memory engine ile tek node çalışır. Çok node gerekirse Redis engine'e geçilir (roadmap).

## 13. Gözlemlenebilirlik

- **Log:** `log/slog` JSON. Alanlar: `request_id`, `user_id`, `op`, `duration_ms`, `err`, `job_id`, `task_type`. Redaction katmanı `token`, `secret`, `password`, `authorization`, mesaj `body` ve telefon numarasını (son 4 hane hariç) maskeler.
- **Metrikler:** `:9100/metrics` (iç port, Caddy'den dışarı açılmaz). İçerik: HTTP istek sayısı ve gecikmesi (route şablonu etiketiyle), asynq kuyruk boyutları (`asynq/x/metrics`), task başarı/başarısızlık sayıları, Meta API hataları (koda göre), kampanya ilerlemesi, webhook işleme süresi ve gecikmesi, pgxpool istatistikleri, Redis ping durumu, outbox birikimi.
- **Health:** `/healthz` (process ayakta mı), `/readyz` (Postgres, Redis, migration sürümü). Worker ve scheduler için `:9100/healthz` (asynq ve DB bağlantısı dahil).
- **Tracing:** OpenTelemetry SDK. `OTEL_EXPORTER_OTLP_ENDPOINT` set edilmemişse kapalıdır (no-op). Trace context, asynq task header'larında taşınır.

## 14. Yapılandırma ve secret'lar

- Kaynak sırası: ortam değişkenleri → `MESSORA_SECRETS_FILE` (init'in ürettiği dosya, yalnızca boş kalan değişkenleri doldurur). Başlangıçta doğrulanır, eksik zorunlu değer varsa process açık bir hata mesajıyla çıkar.
- **İlk çalıştırma** (`messora-init`): `messora-secrets` volume'unda `secrets.env` yoksa üretir. İçerik: `APP_ENCRYPTION_KEY` (32 byte), `BFF_SHARED_SECRET`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `CENTRIFUGO_API_KEY`, `CENTRIFUGO_HMAC_SECRET` (eski kurulumların dosyasındaki `META_VERIFY_TOKEN` artık okunmaz). Bunlara ek olarak Centrifugo config dosyası üretilir. Postgres `POSTGRES_PASSWORD_FILE` ile okur. Kullanıcı `.env`'de bir değer verirse o değer kullanılır.
- `APP_ENCRYPTION_KEY` kaybedilirse şifreli Meta token'ları açılamaz. Yedekleme dokümanında bu açıkça belirtilecek.
- Meta kimlik bilgileri firma başınadır ve yalnızca panelden (Ayarlar → WhatsApp / Meta) girilir; DB'de şifreli saklanır. Platform genelinde Meta uygulaması, token'ı ya da doğrulama belirteci yoktur (`META_APP_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_ACCESS_TOKEN`, `META_WABA_ID` yok sayılır, API açılışta uyarır). Platform düzeyinde yalnızca `META_GRAPH_API_VERSION`, `META_GRAPH_BASE_URL`, `META_DRY_RUN` ve `HOOKS_PUBLIC_URL` kalır.

## 15. Test stratejisi (özet)

- **Unit:** Servisler; dış bağımlılıklar arayüzlerle soyutlanır.
- **Integration:** testcontainers-go ile gerçek Postgres 18 ve Redis 8 kullanılır.
- **Meta mock:** `apps/backend/internal/modules/whatsapp/whatsapptest` paketi. Programlanabilir yanıtlar (başarı, hata kodları, gecikme ve timeout, imzalı webhook üretimi) içerir. `META_GRAPH_BASE_URL` ile yönlendirilir. `APP_ENV=test` veya `MESSAGING_DRY_RUN=true` iken gerçek Graph host'una istek **kod seviyesinde engellenir**.
- **E2E:** Compose stack + Playwright (ilk kurulum, login, contact ekleme, CSV import, segment, template sync, kampanya oluşturma/başlatma, webhook ile durum, pause/resume).
- **Yük testi:** 100k alıcılı kampanya mock Meta'ya karşı çalıştırılır. Ölçülenler: duplicate sayısı (hedef 0), kayıp sayısı (hedef 0), worker kill/restart sırasında belirsiz kalan mesaj sayısı.

## 16. Sabitlenmiş sürümler (2026-11-22 itibarıyla doğrulandı; Phase 1'de güncellendi)

| Bileşen | Sürüm | Kaynak / not |
|---|---|---|
| Go | **1.27.5** | go.dev/dl (yerel makinede 1.26.4 var, güncellenmeli; build Docker'da 1.27.5 ile yapılır) |
| chi | v5.5.0 | GitHub release 2026-10-14 |
| pgx | **v5.13.0** | 2026-11-11. Güvenlik düzeltmesi içeriyor (GHSA-w9rp-vfrh-q8vv). Phase 0'da GitHub "latest release" v5.11.0 gösteriyordu; Go modülleri için kaynak artık modül proxy'si (`go list -m -versions`). |
| sqlc | v1.31.1 | 2026-04-22 |
| goose | v3.30.1 | 2026-11-12. Seçim gerekçesi: SQL dosyaları, embed, sqlc'nin goose formatını doğrudan okuması. golang-migrate v4.20.1 da değerlendirildi. |
| asynq | v0.26.0 | 2026-02-03, son commit 2026-11-11 |
| go-redis | v9.23.0 | 2026-10-05 |
| gocent | v4.0.0 | 2026-11-06 |
| Centrifugo | v6.10.3 | 2026-11-08 |
| centrifuge-js | 5.8.0 | 2026-10-20 |
| oapi-codegen | v2.9.0 | 2026-11-21 (bir günlük; P1'de bir önceki patch ile karşılaştırılacak) |
| prometheus/client_golang | v1.25.0 | |
| OpenTelemetry Go | v1.47.0 | |
| nyaruka/phonenumbers | v1.8.1 | libphonenumber portu |
| excelize | v2.11.1 | streaming reader/writer |
| pquerna/otp | v1.5.0 | Son push 2025-08. Küçük ve stabil bir kütüphane, P2'de güvenlik bildirimleri kontrol edilecek. |
| go-webauthn | v0.18.2 | passkey (P10) |
| testcontainers-go | v0.45.0 | |
| PostgreSQL | **18** (18.7) | 19.0 yeni çıktı; olgunlaşması için 18 seçildi (EOL 2030-11). Yerleşik `uuidv7()` desteği var. |
| Redis | **8.10.3** | 8.12.0 bugün çıktı ama Docker Hub'da henüz imajı yok; Hub'daki en yeni kararlı sürüm sabitlendi. Lisans: AGPLv3 seçeneği OSI onaylı. Valkey 9.2 (BSD) uyumlu alternatif. |
| Next.js | **16.4.6** | 2026-11-09 |
| React | 19.3.1 | |
| TypeScript | **6.0.3** | 7.0.2 mevcut, ama Go ile yazılmış yeni derleyicinin paketi klasik JS derleyici API'sini sunmuyor (yalnızca `unstable/*` export'ları var). Next.js'in build-time tip kontrolü ve typescript-eslint bu API'ye ihtiyaç duyuyor. 6.x ile kalındı. |
| Tailwind CSS | 4.3.5 | |
| ESLint | 10.15.0 + eslint-config-next 16.4.6 | |
| lucide-react | 1.77.0 | |
| shadcn (CLI) | 4.23.0 | `radix-ui` 1.8.1, `cn` 0.5.2, `next-themes` 0.4.6 |
| Node.js | **26 LTS** (Lithium, 26.13.1) | |
| golangci-lint | v2.15.0 | Docker'da çalışır |
| govulncheck | v1.10.0 | |
| gitleaks | v8.30.1 | Docker'da çalışır |
| GitHub Actions | checkout/setup-go/setup-node v7 | |
| Caddy | 2.11.9 | |
| Meta Graph API | **v26.0** (varsayılan, `META_GRAPH_API_VERSION` ile değiştirilebilir) | Resmî sürüm tablosu: v26.0 yayın tarihi 2026-07-29, bitiş TBD |

Tüm sürümler `go.mod`, `package.json`, lockfile'lar ve Dockerfile/Compose imaj etiketlerinde sabitlenir. Docker imajları P1'de digest ile sabitlenir.

## 17. Karar kaydı

| # | Karar | Durum |
|---|---|---|
| D1 | Modüler monolith, tek binary + alt komutlar | Kabul |
| D2 | Next.js 16 BFF + shadcn/ui | Kabul |
| D3 | Opak session token + `X-Messora-BFF` güven sınırı | Önerildi |
| D4 | Tek `/api/v1`. Session yalnızca BFF'den, API key dışarıdan | Önerildi |
| D5 | Mesaj durum makinesi + `unknown` durumu + `biz_opaque_callback_data` uzlaştırması | Önerildi (P3'te Meta davranışı doğrulanacak) |
| D6 | Transactional outbox (kendi relay'imiz) | Önerildi |
| D7 | Pencereli kampanya dispatcher'ı, tüm alıcıları kuyruğa basmamak | Önerildi |
| D8 | Scheduler leader lock + zaman dilimli task ID + DB claim | Önerildi |
| D9 | goose + sqlc + pgx, ORM yok | Önerildi |
| D10 | Spec-first OpenAPI (oapi-codegen) | Önerildi |
| D11 | Caddy edge + init + migrate servisleri | Önerildi |
| D12 | PostgreSQL 18, UUIDv7 birincil anahtarlar | Önerildi |
| D13 | Açık kayıt kaldırılır, ilk kurulum token'ı + davet sistemi | Önerildi |
| D14 | Embedded Signup ve passkey sonraya ertelenir | Önerildi |
| D15 | Outbox ve zaman karşılaştırmalarında tek saat kaynağı PostgreSQL `now()` | **Uygulandı (P1).** Integration testinde host ile container arasındaki milisaniyelik saat farkı event'leri gizledi. Gecikmeler artık DB tarafında `now() + interval` olarak yazılıyor. |
| D16 | Secret'lar servis başına ayrı dosyada (Compose `volume.subpath`), her dosya yalnızca tüketicisinin UID'si tarafından okunabilir | **Uygulandı (P1)** |
| D17 | Ağlar ayrıldı: `internal` (internet yok; postgres, redis) ve `edge` | **Uygulandı (P1)** |
| D18 | Phase 1'deki kurulum durumu sayfası kimlik doğrulama olmadan açık | **Geçici.** Yalnızca bileşen sağlığını gösteriyor, secret göstermiyor. Phase 2'de ilk kurulum ve login akışının arkasına alınacak. |
| D19 | Eklenti kaydı ayrı servis ve imajda (`messora-extensions`, ayrı binary, aynı Go modülü); API kaydı dosyadan değil veritabanından okur | **Uygulandı (00098).** Kayıt değişikliği yalnızca bu imajı yeniden derler; API imajı kaydı içermez. `docs/EXTENSIONS.md` §3 |

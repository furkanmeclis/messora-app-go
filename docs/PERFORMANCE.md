# Performans, kapasite ve darboğaz el kitabı

Bu belge Messora'nın tek bir küçük sunucuda (staging: AWS m7i-flex.large,
2 vCPU, 8 GB, Dokploy ile paylaşımlı) ne kadar yük taşıdığını, darboğazın
nerede olduğunu ve yük arttığında sırasıyla ne yapılacağını anlatır.
Ölçümler tekrarlanabilir: `loadtest/k6/public.js`.

## Ölçümler (2026-12-03, staging)

İstanbul'dan, internet üzerinden, 4,5 dakikalık rampa (1 → 200 eşzamanlı
kullanıcı). İstemci bant genişliği (~50 Mbps) bazı testlerde tavandır; bu
yüzden sonuçlar sunucunun alt sınırıdır.

| Yüzey | Ne ölçüldü | İstek/sn | p95 | Darboğaz |
| --- | --- | --- | --- | --- |
| Panel `/login` (Next.js, sunucu tarafı çizim) | 200 kullanıcı | **42** | 3,1 sn | `messora-web` tek çekirdek %100 |
| API, kimliksiz istek (401) | guard + Caddy + Traefik | 737 | 181 ms | istemci / ağ; API %32, Caddy %51 |
| Webhook, geçersiz anahtar (404) | ingress reddi | 751 | 173 ms | istemci / ağ; API %33, Postgres %15 |
| Web sitesi (Astro statik, br) | 5 sayfa dönüşümlü | 423 | 433 ms | istemci bant genişliği; sunucu yükü 1,8 |
| Kampanya gönderimi | 100.000 alıcı, sahte Meta (her gece, `load.yml`) | ~170 mesaj/sn | — | GitHub runner; kayıp ve tekrar yok |

Panelde istek başına CPU (sunucu içinden, sıralı 200 istek, cgroup
`usage_usec` farkı): `/login` **23 ms**, `/forgot-password` 23 ms, statik
`/favicon.ico` 5 ms. Aynı imaj Apple M serisi bir çekirdekte `/login` için
~8 ms harcıyor. CPU profili tek bir sıcak nokta göstermiyor: süre React/Next
sunucu çiziminin geneline yayılmış (Next çalışma zamanı %40, uygulama
kodu %17, GC %5). Yani bu sayfa başına maliyet "hata" değil, App Router
çiziminin bu işlemcideki doğal maliyeti.

### Ne anlama geliyor

- **Panel**, aynı anda gezinen birkaç yüz kullanıcıyı rahat taşır; sayfa
  başına ~23 ms ve tek çekirdekle tavan ~42 sayfa/sn'dir. İlk sınır budur.
- **API ve webhook girişi** bu sunucuda istemcinin üretebildiğinden fazlasını
  taşıyor; Go süreci ve Postgres rahat. Meta'nın numara başına gönderim
  sınırı (varsayılan 80 mesaj/sn) kampanya hızının gerçek sınırıdır.
- **Web sitesi** statik ve sıkıştırılmış; sorun değil. CDN (CloudFront)
  açılınca sunucudan tamamen çıkar.

## Yapılan iyileştirmeler

1. **Panel replikaları** (`WEB_REPLICAS`, varsayılan 1): Node bir çekirdek
   kullanır; ikinci replika ikinci çekirdeği kullanır. Caddy tüm replikaları
   servis adının DNS kaydından bulur (`dynamic a`, 5 sn) ve en az bağlantılı
   olana gönderir. Staging için `WEB_REPLICAS=2`.
2. **Deploy sırasında 502 yerine bekleme**: Caddy, yeniden başlayan API ya
   da panel konteynerine ulaşamazsa isteği 15 sn boyunca 250 ms aralıkla
   yeniden dener (yalnız hiç ulaşmamış istekler; gönderilmiş bir istek
   tekrarlanmaz).
3. **Hazır imajlar** (`.github/workflows/staging-images.yml`): main'deki
   her değişiklikte imajlar GitHub'da derlenip
   `ghcr.io/<owner>/<imaj>:main-<sha>` olarak yayımlanır. Sunucu derlemek
   yerine çeker; deploy sırasında CPU'nun %100'e çıkması ve dakikalarca
   süren derleme kalkar. Sunucunun bu imajları çekmesi için GHCR okuma
   anahtarı gerekir (bkz. "Deploy").

## Gelen kutusu

Kampanya yanıtları yağarken okunmamış konuşmaları art arda açmak ne kadar
sürüyor (2026-12-28, yerel yığın, gerçek tarayıcı; 600 konuşma, saniyede 4
yanıt, uydurma veriler). Süre, tıklamadan sohbetin ekranda görünmesine
kadardır.

| Koşul | | p50 | p95 | API isteği | 429 |
| --- | --- | --- | --- | --- | --- |
| Tek sekme, 20 konuşma | önce | 392 ms | 18.934 ms | 3.507 | 1.595 |
| | sonra | 130 ms | 157 ms | 308 | 0 |
| Üç sekme | önce (5 konuşma) | 204 ms | 414 ms | 393 | 0 |
| | sonra (20 konuşma) | 115 ms | 147 ms | 357 | 0 |
| 4 Mbit/s, 80 ms gecikme, 12 konuşma | önce | 11.902 ms | 16.841 ms | 3.390 | 1.874 |
| | sonra | 163 ms | 184 ms | 195 | 0 |
| Aynı hat, 1,8 MB başlık görseli | önce | 13.679 ms | 18.642 ms | 4.108 | 2.259 |
| | sonra | 186 ms | 253 ms | 188 | 0 |

- **Neden:** tarayıcı ya da veritabanı değil, üyenin dakikada 600 isteklik
  sınırı (bütün sekmeleri ve cihazları ortak kullanır). Sayfanın her okunuşu yaklaşık 20 API isteğiydi ve her tıklamada,
  her okundu işaretinde ve canlı olaylarda en çok 2,5 saniyede bir
  yineleniyordu. Bütçe bitince panel gizlice bekleyip yeniden deniyordu.
- **Şimdi** açılan konuşma başına yaklaşık 15 istek gidiyor, canlı olaylar
  saniyede en çok bir liste isteği. 60 konuşma art arda açıldığında süre
  artmadı (p95 147 ms, 429 yok). Hızlı geçişte (150 ms arayla 10 tıklama) son
  sohbet 40 sn yerine 0,2 sn'de görünüyor.
- **Üç sekme, önce:** yalnızca ilk 5 konuşma ölçüldü (5 saniyede 393 istek).
  Hemen ardından gelen 10 hızlı tıklamada son sohbet 60 saniyede açılmadı;
  şimdi 0,2 sn'de açılıyor.
- **Menüdeki okunmamış sayısı** ölçüme dahil: sekme başına dakikada en çok 20
  istek (gizli sekmede 6).
- **Bellek** 20 konuşmadan sonra 25 MB dolayında, büyümüyor (önce 21,7'den
  28,3'e çıkıyordu).
  Konuşmalar artık gerçekten açıldığı için 50 ile 100 ms arası kısa işler
  görülüyor (20 konuşmada 24 tane); önce yoktu.
- **Büyük görsel ayrı bir etki:** yavaş hatta görseller hattı doldurunca
  sohbet onları bekliyor. İstek sayısıyla ilgisi yok: yalnızca bu bölümdeki
  değişikliklerle p95 7.916 ms idi, küçük önizlemelerle birlikte 253 ms.
- **Sınır yine dolarsa** ekrandakiler kalır, panel bekleyip kendi devam eder
  ([INBOX.md](INBOX.md) "How the panel stays current").

Yeniden ölçmek için (atılacak bir yığında; komut deneme verisi ekler):

```
KEEP_STACK=1 scripts/e2e.sh identity.spec.ts
node loadtest/inbox/measure.mjs                   # tek sekme
TABS=3 node loadtest/inbox/measure.mjs            # üç sekme
MBIT=4 OPENS=12 node loadtest/inbox/measure.mjs   # yavaş hat
MBIT=4 IMAGE=1 OPENS=12 node loadtest/inbox/measure.mjs
```
4. **Küçük görseller ve tarayıcı önbelleği** (docs/STORAGE.md "Image
   previews", "Browser caching"): sohbetler, şablon önizlemeleri ve formlar
   özgün dosya yerine 640 piksellik kopyayı yükler; aynı görsel bir kez iner.
   Yerel ölçüm, ortak hat 4 Mbit/sn ve 80 ms, art arda 16 sohbet, 2 MB'lık
   kampanya görseli (2048 × 2048 PNG):

   | | Önce p50 / p95 | Sonra p50 / p95 | Sohbet başına inen (önce → sonra) |
   |---|---|---|---|
   | Kampanya görseli | 813 / 876 ms | 185 / 255 ms | 917 → 10 KB |
   | Müşteri fotoğrafı (her sohbette ayrı) | 708 / 776 ms | 176 / 225 ms | 870 → 46 KB |
   | Kampanya görseli, 1 Mbit/sn | 2184 / 2979 ms | 234 / 309 ms | 400 → 10 KB |

   Görsel tümüyle engellendiğinde 4 Mbit/sn'de p50 / p95 217 / 263 ms idi:
   bekleme görselden geliyordu.

## Darboğaz el kitabı

Belirtiye göre, ucuzdan pahalıya sırayla:

### Panel yavaş, `messora-web` CPU %100

1. `WEB_REPLICAS=2` (boş çekirdek varsa). Ölç: `k6 run -e TARGET=web`.
2. Sunucuyu büyüt (m7i-flex.xlarge, 4 vCPU) ve `WEB_REPLICAS=3`.
3. Paneli ayrı bir sunucuya taşı (Caddy yalnız adres değiştirir).

### API yavaş, `messora-api` CPU yüksek ya da Postgres bekliyor

1. `docker stats` ve `/metrics` (`messora_db_pool_*`): havuz doluysa (`acquire`
   bekliyor) `DB_MAX_CONNS` artır (Postgres `max_connections` sınırına dikkat). Worker havuzu her durumda en az çalıştırdığı yuva sayısı + 2 bağlantıdır (`WORKER_CONCURRENCY` + `WORKER_INTERACTIVE_CONCURRENCY` + 2, varsayılan 42); yoksa işler birbirinin bağlantısını bekleyip kalabilir.
2. Yavaş sorgu: `pg_stat_statements` ilk 10; eksik dizin ekle.
3. Postgres belleği: `MEM_POSTGRES`, `PG_SHARED_BUFFERS` (RAM'in ~%25'i).

### Kuyruk birikiyor (kampanya, webhook işleme)

Webhook'lar önce Postgres'e ve outbox'a yazılır, sonra kuyruğa gider:
kuyruk birikse de olay kaybolmaz, yalnız gecikir.

1. Kuyruk boyları: `/metrics` (`messora_queue_tasks`, `messora_queue_latency_seconds`), yönetim panelinde
   başarısız işler.
2. `WORKER_CONCURRENCY` artır (varsayılan 20; `critical` dışındaki kuyruklar) ve öncelikleri
   `WORKER_QUEUES` ile ayarla (`critical=6,campaigns=3,default=3,ai=2,bulk=1`).
3. İkinci bir `messora-worker` (aynı imaj); asynq işleri paylaştırır.
4. Gönderim Meta'nın 80 mesaj/sn sınırına dayandıysa çözüm Meta tarafında
   (numara için throughput yükseltmesi).

### Yanıtlar geç gidiyor

Temsilci yanıtı, API ve otomasyon cevabı ile müşteri mesajı `critical`
kuyruğundadır ve kendi yuvalarında çalışır; kampanya onları bekletmemelidir
(docs/ARCHITECTURE.md §10).

1. `messora_send_wait_seconds` (kayıt → Meta'ya ilk istek, `source` etiketli):
   hedef, `campaign` dışındaki kaynaklarda p95 < 2 sn.
2. `messora_queue_latency_seconds{queue="critical"}` yüksekse yuvalar dolu:
   `WORKER_INTERACTIVE_CONCURRENCY` artır.
3. `messora_tasks_tenant_deferred_total{slots="interactive"}` artıyorsa tek bir
   kiracı kendi payını dolduruyordur (ör. API'den toplu gönderim).
4. `messora_db_pool_*` beklemesi varsa `DB_MAX_CONNS` artır; iki yuva
   takımı aynı havuzu kullanır.

Ölçüm: `TestRepliesDoNotWaitForACampaign` (`apps/backend/internal/app`)
gerçek worker'da kampanya, durum bildirimleri, yanıtlar ve müşteri
mesajlarını birlikte çalıştırır ve bekleyişi aşamalara böler. Büyütmek için
`MESSORA_REPLY_RECIPIENTS` ve `MESSORA_REPLY_SECONDS`.

3.000 alıcı, 60 sn boyunca saniyede 4 yanıt ve 4 müşteri mesajı, Meta
yanıtı 250–550 ms, tek worker (`WORKER_CONCURRENCY=20`, `DB_MAX_CONNS=20`),
2026-12-28:

| | Önce p50 / p95 / en çok | Sonra p50 / p95 / en çok |
|---|---|---|
| Yanıt: kayıt → Meta isteği | 35,6 sn / 81,8 sn / 102,5 sn | 73 ms / 151 ms / 177 ms |
| – outbox | 9 / 30 / 75 ms | 11 / 24 / 46 ms |
| – kuyruk | 0,5 / 1,2 / 1,4 sn | 52 / 123 / 143 ms |
| – kiracı payı ertelemesi | 34,9 / 81,1 / 102,5 sn | 0 |
| – numara hız sınırı | 0 | 0 |
| – denetimler ve veritabanı | 12 / 24 / 39 ms | 7 / 18 / 31 ms |
| Müşteri mesajı: webhook → gelen kutusu | 28,6 / 86,6 / 99,5 sn | 82 / 154 / 212 ms |
| Kampanyanın bitişi | 6 dk 13 sn | 4 dk 24 sn |

### Kampanya numaranın hızına ulaşamıyor

Tek kiracı, ortak yuvaların payını ve boşta kalan headroom'u kullanır
(`WORKER_CONCURRENCY=20` ile 15 yuva; docs/ARCHITECTURE.md §10.1). Meta bir
isteğe ~0,4 sn'de cevap verirse tavan saniyede ~35 mesajdır; numaranın
80 mesaj/sn sınırı değil, yuvalar belirler. Daha hızlısı için ikinci bir
`messora-worker` ya da daha yüksek `WORKER_CONCURRENCY` (Postgres
bağlantılarıyla birlikte, `DB_MAX_CONNS`).

Ölçüm: tek kiracı, tek worker (20 yuva), Meta yanıtı 250–550 ms, mesaj
başına 3 durum bildirimi, 60 sn, 2026-12-31:

| | Önce | Sonra |
|---|---|---|
| Gönderilen mesaj / dk | 818 | 1.294 |
| Sıradaki mesajları kuyruğa koyan iş (`campaign:dispatch`) | 41 sn çalışamadı | saniyede bir |
| Ertelenen durum bildirimi | 5.235 | 301 |

Önce her partiden (640 mesaj) sonra yeni parti ancak eskisi bitince
geliyordu, çünkü `campaign:dispatch` kiracının payı dolu diye hep ertelendi;
ertelenen işler de dalga dalga dönüyordu. Pay değişmedi. Aynı worker'da bir
kampanya sürerken saniyede 10 mesaj gönderen ikinci kiracının bekleyişi
(yalnız kuyruk, iki sürüm yan yana): önce p50 / p95 174 / 423 ms, sonra
128 / 314 ms. `TestRepliesDoNotWaitForACampaign`: yanıtlar p95 140 ms.

### Redis kesildi

- Webhook'lar kaybolmaz (Postgres + outbox); Redis dönünce kuyruğa geçer.
- Hız sınırı ve API kotası **açık başarısız olur** (istekler sınırsız
  geçer; bilerek seçildi: Redis kesintisi müşteriyi kesmesin). Kesinti
  uzarsa kötüye kullanım riski artar; Redis'i önce ayağa kaldır.
- Gerçek zamanlı bildirimler (Centrifugo) ve oturum önbelleği etkilenir.

**Tatbikat (2026-12-03, staging):** Redis 30 sn durduruldu, her saniye
panel `/login`, API ve webhook girişi yoklandı (70 yoklama).

- Dışarıya hiç hata dönmedi: panel 200, API 401, webhook 404.
- Kesintinin ilk ~10 sn'sinde panel sayfaları ~2,2 sn'ye yavaşladı
  (Redis bağlantı zaman aşımları), sonra normale döndü.
- Worker kesinti boyunca kuyruğa ulaşamadı (63 hata satırı); Redis
  döndüğü saniye hatalar kesildi, yeniden başlatma gerekmedi.
- Outbox'ta bekleyen olay kalmadı; hiçbir konteyner yeniden başlamadı.
- Konteyner sağlık kontrolleri (`/readyz`) Redis kesintisinde "healthy"
  kalıyor (bilerek: Redis'siz de hizmet veriliyor). Kesintiyi durum
  sayfasının yoklaması yakalar ("Redis: çalışmıyor" uyarısı), ama dakikada
  bir yokladığı için 30 sn'lik bu kesinti iki yoklamanın arasına düştü ve
  kaydedilmedi. Bir dakikayı aşan kesintiler uyarı üretir.

### Postgres kesildi

API 503 döner, webhook'lar 503 alır ve **Meta yeniden dener** (24 saate
kadar). Yedekten dönüş: her gece 02:30 UTC `ops/backups/postgres/` (S3).

**Tatbikat: yedekten tam geri dönüş (2026-12-03, staging).**

1. Uygulama servisleri durduruldu (veritabanı sabit kalsın diye) ve
   veritabanının parmak izi alındı: her tablonun tam satır sayısı,
   `tenants` ve `users` içerik özeti, şema sürümü (156 tablo, 114.714
   satır, şema 92).
2. `docker exec <backup> messora-backup once`: dump (1,9 MB) S3'e yüklendi.
3. Dump S3'ten **geri indirildi**, ayrı bir veritabanına (`messora_drill`)
   açıldı: parmak izi birebir aynı.
4. Canlı veritabanı **silindi** (`dropdb`), boş oluşturuldu ve aynı
   dump'tan geri yüklendi: **4 sn**, parmak izi birebir aynı; 113 tabloda
   RLS (zorunlu) ve 145 politika yerinde, `messora_app` yetkileri tamam.
5. Servisler başlatıldı: 11 sn'de hepsi sağlıklı, API ve worker'da hata
   yok, zamanlayıcı yazmaya devam etti.

Toplam kesinti 48 sn'ydi (çoğu el ile yapılan adımlar). Komutlar:

```bash
P=<compose proje adı>   # ör. messora-staging-7ffulu
docker stop $P-messora-{web,api,worker,scheduler,status}-1
docker exec $P-backup-1 sh -c 'aws s3 cp s3://$BACKUP_S3_BUCKET/$BACKUP_S3_PREFIX/<dump> /work/db.dump'
docker cp $P-backup-1:/work/db.dump /tmp/db.dump && docker cp /tmp/db.dump $P-postgres-1:/tmp/db.dump
docker exec $P-postgres-1 sh -c 'dropdb -U "$POSTGRES_USER" messora && createdb -U "$POSTGRES_USER" -O "$POSTGRES_USER" messora && pg_restore --no-owner -U "$POSTGRES_USER" -d messora /tmp/db.dump'
docker start $P-messora-{api,worker,scheduler,status,web}-1
```

Dump yalnız veritabanıdır: aynı `APP_ENCRYPTION_KEY` (secrets volume /
Dokploy ortamı) olmadan şifreli alanlar (WhatsApp anahtarları, TOTP)
okunamaz. Medya S3'te ayrı durur.

### Deploy sırasında hata

Yeni sürüm sağlıklı açılmazsa deploy durur ve eski kopya hizmet vermeye
devam eder (bkz. "Deploy"). Geri almak için `MESSORA_VERSION` değerini
bir önceki `main-<sha>` yap ve yeniden deploy et.

## Soğuk başlatma: sunucu çöktü, açılırken istek yağıyor

**Tatbikat (2026-12-03, staging):** `loadtest/k6/storm.js` saniyede ~150
istek gönderirken (%20 panel, %40 API, %40 webhook; her istek en çok
10 sn bekler) EC2 sunucusu yeniden başlatıldı.

| Zaman | Olan |
| --- | --- |
| 0 sn | Yeniden başlatma; kapanırken panel 17 kez 502, API 1 kez 503 |
| 0–35 sn | Sunucu kapalı: bağlantı kurulamıyor |
| 30 sn | SSH geri geldi; konteynerler `restart: unless-stopped` ile kendiliğinden başladı |
| 35–45 sn | Traefik ayakta ama Messora'nın yönlendirmesi henüz yok: API ve panel **404** |
| 45 sn | Her şey sağlıklı; istek yağmuru altında açılışta takılan, tekrar tekrar çöken servis yok |

Toplam 89.387 isteğin 84.330'u doğru yanıt aldı; kayıplar yalnız bu
45 sn'lik pencerede. Webhook'larda kayıp yok: Meta 2xx almadığı her
teslimatı 24 saate kadar yeniden dener.

**Bu senaryoyu nasıl karşılıyoruz:**

1. **Sunucu kendiliğinden kalkar.** Donanım arızasında EC2 otomatik
   kurtarma (varsayılan açık); işletim sistemi kilitlenirse CloudWatch
   alarmı `messora-staging-instance-check-reboot` 3 dakika yanıt
   alınamayınca sunucuyu yeniden başlatır.
2. **Servisler sırayla ve kendiliğinden başlar** (`restart: unless-stopped`,
   sağlık kontrolleri); açılışta veri tabanı göçü çalışmaz, beklenmez.
3. **"Yok" denmez, beklenir.** Messora'nın yönlendirmesi Traefik'in kendi
   dosyasında da durur (`deployments/dokploy/traefik-messora.yml`); Caddy
   henüz açılmamışken Traefik 404 dönmek yerine ~15 sn yeniden dener.
4. **Konteyner yeniden başlarken bekleme:** Caddy, ulaşamadığı API/panel
   isteğini 15 sn boyunca yeniden dener (502 yerine).
5. **Webhook'lar kaybolmaz:** Meta yeniden dener; gelenler önce Postgres'e
   yazılır.
6. **Açılışta yük:** Go API ve Postgres açılışta 150 istek/sn'yi rahat
   karşıladı (yük ortalaması 4,3). Daha büyük yağmurlarda ilk dolan yer
   panel (`WEB_REPLICAS`); gerekirse Traefik'te IP başına hız sınırı.

## Deploy (hazır imajlarla, kesintisiz)

`staging-images.yml` main'deki her değişiklikte imajları yayımlar. Derleme
klasörü değişmeyen imaj yeniden derlenmez, aynı içerik yeni etiketi alır;
`:main` çeken sunucuda o konteyner yeniden oluşturulmaz (Caddy gibi).

Dokploy ortamında:

```
MESSORA_IMAGE=ghcr.io/<owner>/messora
MESSORA_WEB_IMAGE=ghcr.io/<owner>/messora-web
MESSORA_DOCS_IMAGE=ghcr.io/<owner>/messora-docs
MESSORA_CADDY_IMAGE=ghcr.io/<owner>/messora-caddy
MESSORA_BACKUP_IMAGE=ghcr.io/<owner>/messora-backup
MESSORA_VERSION=main
MESSORA_PULL=always
MESSORA_INIT_PULL=always
```

Düz bir `docker compose up -d` eski konteynerlerin hepsini durdurup
yenilerini sırayla açar: staging'de ölçülen kesinti **29 sn** (10 sn 502,
18 sn 404). Kesintisiz deploy bunun yerine yedek kopyalarla ilerler
(`messora-api-standby`, `messora-web-standby`; `standby` profili, düz bir
`up` ile başlamaz):

```bash
C="docker compose -p <proje> --env-file .env -f ./docker-compose.dokploy.yml"
$C --profile standby pull -q
$C up -d --no-build --wait messora-api-standby messora-web-standby  # yeni sürüm, eskisinin yanında
$C up -d --no-build --wait messora-api messora-web                  # trafiği yedekler taşır
$C up -d --no-build --wait caddy                                    # yalnız değiştiyse yenilenir
$C up -d --no-build --remove-orphans                                # worker, scheduler, docs …
$C --profile standby rm -sf messora-api-standby messora-web-standby
```

- Dokploy'da bu adımlar uygulamanın **Command** alanına `&&` ile tek satır
  yazılır (ilk komut `docker` olmadan `compose …` ile başlar). Bir adım
  başarısız olursa zincir durur ve yedekler hizmet vermeye devam eder.
- Veritabanı göçü ilk adımda, eski sürüm çalışırken uygulanır: göçler bir
  önceki sürümle uyumlu olmalıdır (sütun silme ayrı bir sürümde).
- Yedekler kalıcı değildir: API'nin ayar önbellekleri kopya başınadır ve
  sürekli iki kopyada yeni kaydedilen bir ayar birkaç saniye eski görünür.
- Traefik'teki dosya yönlendirmesi (`traefik-messora.yml`) Caddy'nin
  yenilendiği nadir deploy'ları karşılar.
- **Geri alma:** `MESSORA_VERSION=main-<eski sha>` ve yeniden deploy.

Staging'de ölçülen (4 Aralık 2026, `storm.js`, saniyede 20 istek, k6 sunucuda,
genel adres üzerinden):

| Deploy | Süre | Yanlış cevap | En yavaş istek |
| --- | --- | --- | --- |
| Eski yöntem (düz `up -d`) | 46 sn | 29 sn kesinti | – |
| Yedekli, bütün imajlar değişti (Caddy dahil) | 68 sn | 0 / 7.188 | 4,1 sn |
| Yedekli, yalnız panel değişti | 46 sn | 0 / 4.803 | 1,3 sn |

`storm.js` oturumsuz istek gönderir: API'den 401, webhook'tan 404 beklenen
cevaptır, k6 bunları yine de `http_req_failed` sayar.

## Testi yeniden çalıştırmak

```
brew install k6
k6 run -e TARGET=web   loadtest/k6/public.js   # panel
k6 run -e TARGET=api   loadtest/k6/public.js   # API guard
k6 run -e TARGET=hooks loadtest/k6/public.js   # webhook girişi
k6 run -e TARGET=site  loadtest/k6/public.js   # web sitesi
```

`PEAK` en yüksek eşzamanlı kullanıcıyı (varsayılan 200), `APP`, `SITE`,
`HOOKS` hedefleri değiştirir. Yalnız kendi kurulumunuza karşı çalıştırın.
Testi sunucuya yakın bir makineden (aynı bölge) çalıştırmak istemci bant
genişliği sınırını kaldırır.

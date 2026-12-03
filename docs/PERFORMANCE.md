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

## Darboğaz el kitabı

Belirtiye göre, ucuzdan pahalıya sırayla:

### Panel yavaş, `messora-web` CPU %100

1. `WEB_REPLICAS=2` (boş çekirdek varsa). Ölç: `k6 run -e TARGET=web`.
2. Sunucuyu büyüt (m7i-flex.xlarge, 4 vCPU) ve `WEB_REPLICAS=3`.
3. Paneli ayrı bir sunucuya taşı (Caddy yalnız adres değiştirir).

### API yavaş, `messora-api` CPU yüksek ya da Postgres bekliyor

1. `docker stats` ve `/metrics` (`messora_db_pool_*`): havuz doluysa (`acquire`
   bekliyor) `DB_MAX_CONNS` artır (Postgres `max_connections` sınırına dikkat).
2. Yavaş sorgu: `pg_stat_statements` ilk 10; eksik dizin ekle.
3. Postgres belleği: `MEM_POSTGRES`, `PG_SHARED_BUFFERS` (RAM'in ~%25'i).

### Kuyruk birikiyor (kampanya, webhook işleme)

Webhook'lar önce Postgres'e ve outbox'a yazılır, sonra kuyruğa gider:
kuyruk birikse de olay kaybolmaz, yalnız gecikir.

1. Kuyruk boyları: `/metrics` (`messora_queue_tasks`, `messora_queue_latency_seconds`), yönetim panelinde
   başarısız işler.
2. `WORKER_CONCURRENCY` artır (varsayılan 20) ve öncelikleri
   `WORKER_QUEUES` ile ayarla (`critical=6,campaigns=3,default=3,ai=2,bulk=1`).
3. İkinci bir `messora-worker` (aynı imaj); asynq işleri paylaştırır.
4. Gönderim Meta'nın 80 mesaj/sn sınırına dayandıysa çözüm Meta tarafında
   (numara için throughput yükseltmesi).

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

### Deploy sırasında hata

Hazır imajlarla deploy yalnız `pull` + yeniden başlatmadır; Caddy kısa
kesintiyi bekleyerek karşılar. Geri almak için `MESSORA_VERSION` değerini
bir önceki `main-<sha>` yap ve yeniden deploy et.

## Deploy (hazır imajlarla)

Dokploy ortamında:

```
MESSORA_IMAGE=ghcr.io/<owner>/messora
MESSORA_WEB_IMAGE=ghcr.io/<owner>/messora-web
MESSORA_DOCS_IMAGE=ghcr.io/<owner>/messora-docs
MESSORA_CADDY_IMAGE=ghcr.io/<owner>/messora-caddy
MESSORA_BACKUP_IMAGE=ghcr.io/<owner>/messora-backup
MESSORA_VERSION=main-<sha>
MESSORA_PULL=always
MESSORA_INIT_PULL=always
```

GHCR paketleri gizliyse sunucu, yalnız `read:packages` izinli bir anahtarla
`ghcr.io`'ya giriş yapmış olmalıdır (Dokploy → Registry).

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

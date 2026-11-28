# Faz 18 — Ürünleşme: ödeme, arama, bildirim, MCP ve yapay zekâ asistanı

Durum: planlandı (2026-11-28). Temel: `main` = v0.13.0. Dal: `phase-18`.

## 1. Kararlar (sahip, kesin)

- **URL'ler İngilizce:** herkese açık hiçbir adres Türkçe olmaz (`/legal/privacy-policy`, `/help`, `/pricing`, `/data-request`…). Eski Türkçe adresler 301 ile yenilerine yönlenir. Meta'ya verilecek veri silme adresi buna göre güncellenir.
- **Kırık link yok:** web sitesi ve uygulama için (giriş, kayıt formlarındaki koşul/gizlilik bağlantıları dahil) otomatik link denetimi CI'da çalışır.
- **Kartla ödeme (PayTR):** kart saklama ve **otomatik yenileme** dahil. Havale kalır. PayTR ayarları, bildirim (webhook/callback) kayıtları ve yeniden deneme admin panelinden yönetilir.
- **Kişi sayısı aralıkları:** her planın kişi aralıkları ve fiyat çarpanları admin panelinden yönetilir. Aralık dolunca **yeni kişi eklenemez**. Silip yeniden yükleme hilesine karşı sayım, dönem içinde **oluşturulan/ulaşılan benzersiz kişi** üzerinden yapılır; silinen kişiler o dönemin kotasından düşmez.
- **Uyarılar:** sunucudan e-posta ile; alıcılar ve kurallar adminde yönetilir (Ponte üretimde yok).
- **Dinamik olmayan ayar kalmaz:** ortam değişkenlerinde yalnızca sunucu sırları kalır; SMTP, AI anahtarları, PayTR, OAuth, uyarılar, Meta, kur, arama vb. admin panelinden.
- **Yardım merkezi:** `messora.tech/help` (EN: `/en/help`), ekran görüntüleri yerelde, TR ve EN.
- **e-Fatura:** bu fazda yok.
- **GitHub/Google ile giriş:** altyapı + admin ayarı, varsayılan kapalı.
- **Şablon mesajlarının render edilmesi:** devam eder (dal `worktree-agent-a54cf384bc660557c`, commit 7244a54).

## 2. İş paketleri

| # | Paket | Kapsam |
|---|---|---|
| P0 | Şablon render | Gönderilen şablonun anlık kaydı, WhatsApp benzeri balon, eski mesajlar için yedek görünüm (devam eden iş) |
| P1 | Ödeme | PayTR iFrame + kart saklama + otomatik yenileme, callback/webhook doğrulama ve admin kayıtları; TCMB günlük kur; kişi aralıklı fiyatlandırma ve dönem bazlı benzersiz kişi kotası |
| P2 | Admin paneli | Her listede DataTable, gerçek Messora logosu, plan yönetimi yeniden tasarım (limit, özellik, fiyat, kişi aralıkları), Tech Provider onboarding takibi, tüm ayarların panelden yönetimi, uyarı alıcıları |
| P3 | Firma paneli düzeni | Ayarlar kendi kenar çubuğuyla bölümlere ayrılır; webhook formu yeniden (gruplu olaylar, Türkçe açıklama, örnek veri, test); plan dışı modüllere kilit + tanıtım penceresi; sistem durumu sayfası firmadan kaldırılır |
| P4 | Kurulum sihirbazı | Dillerde bayrak (her yerde), sektör seçimi ve sektöre göre şablon/otomasyon örnekleri (rehber), e-posta adımı yalnız `custom_smtp` planında, Tech Provider açıksa "Meta ile bağlan" |
| P5 | Arama | Meilisearch (kendi sunucumuz), firma bazlı yalıtım, olay akışıyla anlık indeksleme; Algolia benzeri komut paleti: kişi, konuşma, mesaj, kampanya, şablon, otomasyon, sayfa + hızlı aksiyonlar |
| P6 | Bildirim ve realtime | Gelen kutusu Centrifugo abonelik hatası; bildirim merkezi (uygulama içi, web push, e-posta), kullanıcı bazlı tercih |
| P7 | Giriş | Passkey (WebAuthn) kayıt/giriş; GitHub ve Google OAuth altyapısı, admin ayarı, kapalı |
| P8 | Destek | Geri bildirim + destek talebi (TR/EN), dosya eki, admin tarafında yanıt/takip, bildirimler |
| P9 | Medya kütüphanesi | Firma ortak kütüphanesi; yükleme bileşenlerinde "kütüphaneye kaydet / ekiple paylaş", kütüphaneden seçim |
| P10 | MCP sunucusu | Tek MCP uç noktası (streamable HTTP), OAuth 2.1 (dinamik istemci kaydı), istemci logolu şık onay ekranı (Claude, ChatGPT, Cursor…), kullanıcının rolü kadar yetki, kritik işlemler hariç A–Z araçlar (otomasyon oluştur/etkinleştir, mesaj/şablon gönder, webhook yapılandır…), araçlar kategorili ve planlara paket paket bağlı |
| P11 | AI asistan modülü | Panel içinde assistant-ui tabanlı sohbet; aynı MCP araçlarını kullanır, platform AI anahtarları + AI kredisi, plana bağlı |
| P12 | Operasyon | status.messora.tech (monorepo, ayrı küçük uygulama, herkese açık özet durum API'si, iç bilgi yok), dakikalık uptime + hata takibi, adminde yönetilen e-posta uyarıları |
| P13 | Pazarlama | UTM/gclid/referans: messora.tech → kayıt, ilk/son temas, admin raporu; tüm public URL'lerin İngilizceye çevrilmesi + 301; link denetimi |
| P14 | İçerik | Yardım merkezi (TR/EN, ekran görüntülü); Meta App Review videoları (TR/EN, sahte Meta ile), CloudFront açılana kadar messora.tech üzerinden |

Kritik işlemler (MCP ve AI asistanında kapalı): firma/hesap silme, sahiplik devri, rol ve yetki değişikliği, API anahtarı ve oturum yönetimi, ödeme/fatura işlemleri, toplu silme, güvenlik ayarları.

## 3. Sıra

1. P0, P13 (URL + link), P1, P2 — paralel
2. P5, P6, P7, P12
3. P3, P4, P8, P9
4. P10, P11
5. P14

## 4. Durum

| Paket | Durum |
|---|---|
| P12 | tamamlandı (dal: P12 worktree; birleştirmede migration 00038 yeniden numaralanır) |
| Diğerleri | planlandı |

## 5. P12 — durum sayfası, izleme, uyarılar, hata takibi

Ayrıntı: docs/OPERATIONS.md "Durum sayfası, izleme ve uyarılar".

- **Firma panelinden kaldırılan:** genel bakıştaki "Sistem" sekmesi (PostgreSQL,
  şema, Redis, worker, zamanlayıcı, Centrifugo kartları ve sürüm) ve
  `GET /system/status` (artık 404). Firmanın kendi başarısız işleri sayfası
  kalır. Ayrıntılı görünüm platform yöneticisinde **Sistem sağlığı**
  (`GET /platform/system/health`).
- **status.<alan adı>:** monorepo'da `status/` (Go, gömülü şablon, sunucuda
  üretilen sayfa, JS yok); aynı imajın `messora status-page` komutu, compose
  servisi `messora-status`. Neden ayrı bir imaj değil: yayın hattı ve
  imaj taraması değişmeden, API'den bağımsız ayrı bir süreç. Yalnızca herkese
  açık durum API'sini okur; API düşerse son bilinen durumu gösterir, 2
  dakikadan sonra Panel ve API'yi kesinti sayar. Abonelik: Atom akışı
  (e-posta aboneliği yok).
- **Herkese açık durum API'si:** `GET /status` ve `GET /status/history`,
  `/plans` ile aynı desen (x-messora-public, her host, CORS `*`, adres başına
  dakikada 60, ETag; 30/60 sn önbellek, süreç içi 10 sn). Yalnızca altı
  bileşenin kaba durumu ve yayımlanmış olaylar; testler iç host adı, sürüm,
  IP, kuyruk ve hata metni sızmadığını doğrular. Giriş sayfası hizmet
  çalışır durumda değilken bant gösterir.
- **İzleyici:** dakikalık platform işi `platform:status_monitor`
  (platform task listesi üçe çıktı). Kontroller iç bileşenler + dışarıdan HTTP
  + sertifika + yedek + disk + kuyruk birikmesi + başarısız iş artışı.
  Histerezis 2 kötü / 2 iyi sonuç (ayarlanabilir). Dış kontroller varsayılan
  olarak yalnızca https kurulumlarında. Otomatik olaylar taslak açılır;
  yönetici yayımlar.
- **Uyarılar (sahip kararı):** e-posta, platform göndericisi, `ops_alert` /
  `ops_recovered` şablonları; alıcılar, olay başına kural ve önem, sessiz
  saatler (yalnız kritik geçer), konu başına bekleme süresi, test uyarısı,
  geçmiş — hepsi adminde (`platform_settings.alerts`; izleme hedefleri ve
  eşikleri de burada, ortam değişkeni yok). P1 için `alerts.Raise` (paket
  düzeyi varsayılan API/worker süreçlerinde kurulu) ve
  `alerts.PaymentCallbackFailed`.
- **Hata takibi:** kendi tablomuz `error_events`; parmak izi = kaynak + tür +
  normalize mesaj + satır numarasız ilk 5 çerçeve. Saklamadan önce
  temizleme (e-posta, telefon, IP, parola/token/anahtar, Bearer, JWT, sorgu
  dizgesi, uzun gizli değerler). Tarayıcı hataları BFF üzerinden, spec dışı
  `POST /api/v1/client-errors` (yalnızca BFF sırrıyla). 30 gün saklama.
- **Yönetici menüsü:** Sistem sağlığı, Durum sayfası, Hatalar (Operasyon
  grubunda) ve Uyarılar (Platform ayarları altında; P2 menüyü yeniden
  düzenlerken bu girişleri kendi yapısına taşır).
- **Yayın:** Caddy `status.` host'unu durum servisine yönlendirir; `status`
  platform etiketlerinde ve ayrılmış adlarda; joker DNS ve sertifika kapsar.
  Worker yedek volume'ünü salt okunur bağlar. Canlıya alma yapılmadı.

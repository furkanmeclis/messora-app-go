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
- **Şablon mesajlarının render edilmesi:** P0 olarak tamamlandı.

## 2. İş paketleri

| # | Paket | Kapsam |
|---|---|---|
| P0 | Şablon render | Gönderilen şablonun anlık kaydı, WhatsApp benzeri balon, eski mesajlar için yedek görünüm |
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
| P0 | tamamlandı (2026-11-28): her şablon mesajıyla gönderim anında anlık kayıt (`messages.template_snapshot`, migration 00038; gelen kutusu, API, kampanya, otomasyon, AI adımı), mesaj API'sinde `InboxMessage.template`, eski mesajlar için güncel tanımdan yeniden çizim (`{{n}}` çipleri) ve "şablon içeriği bulunamadı" kartı, şablon oluşturucunun önizlemesiyle ortak WhatsApp benzeri balon; konuşma listesi ve operasyon merkezinde `[template] ad` yerine okunur özet. Ayrıntı: docs/WHATSAPP.md "Sent templates in the inbox" |
| P1–P14 | planlandı |
| P6 | tamamlandı (2026-11-29): gelen kutusu realtime hataları (firma değiştirme, ilk abonelik boşluğu, Server Action token'ları), bildirim merkezi (uygulama içi, web push, e-posta), kullanıcı ve firma tercihleri, migration 00040. Ayrıntı: §6, docs/NOTIFICATIONS.md |
| P13 | tamamlandı (2026-11-29): İngilizce adresler + 301, link denetimi (site + uygulama, CI), UTM/ilk-son temas, admin Edinim sayfası; site yayında |
| Diğerleri | planlandı |

## 5. P13 kararları (uygulama)

- **Adres şeması:** Türkçe sayfalar kökte, İngilizceleri `/en` altında **aynı İngilizce slug** ile (`/legal/terms` ↔ `/en/legal/terms`). hreflang çiftleri bu eşlemeden üretilir. İngilizce yasal sluglar da sadeleşti (`terms-of-service` → `terms`, `privacy-notice` → `kvkk-notice`, `pre-contract-information` → `pre-information-form`, `cancellation-and-refunds` → `cancellation-refund`, `data-processing-agreement` → `dpa`); eskileri 301.
- **301'ler** sunucuda (`website/server/redirects.mjs`), tek adımda (sondaki `/` da aynı adımda), sorgu korunur. Parçalar (`#…`) sunucuya gelmez: yeni sayfada eski kimlikler takma ad olarak durur (`/data-request` üzerinde `#veri-silme`, `#user-data-deletion`; `/pricing` üzerinde `#meta-ucretleri`). Meta veri silme adresi: `https://messora.tech/data-request#data-deletion`. Markdown başlıklarından üretilen sayfa içi çapalar (içindekiler) içerik dilinde kalır; bunlar ayrı adres değildir.
- **Google Ads görüntülenen yol** alanları (`Path 1/2`, ör. `toplu-mesaj`) yalnızca reklam metnidir, gerçek adres değildir; son URL'ler İngilizce.
- **`/help`** P14'e ayrıldı; e-posta altbilgisindeki yardım bağlantısı o zamana kadar `/contact`.
- **Link denetimi:** site derlemesi (`dist/`) iç bağlantı, çapa, hreflang karşılıklılığı, canonical, yönlendirme hedefi ve Türkçe yol kelimesi denetler; tarama sunucunun arkasında 200 ve her eski adres için 301 ister; dış bağlantılar uyarıdır (CI'da `continue-on-error`; kvkk.gov.tr'nin sertifika zinciri Node'da eksik görünüyor). Uygulama: kaynak koddaki her iç bağlantı App Router rotalarına, her messora.tech bağlantısı (frontend, Go, docs) derlenmiş siteye karşı denetlenir; E2E giriş ekranlarındaki her bağlantıyı izler.
- **Atıf (KVKK):** `msr_attr` birinci taraf, **işlevsel** çerez (90 gün): yalnızca utm_* değerleri, giriş yolu, yönlendiren alan adı ve zaman. Kimlik içermez, siteler arası izleme yapmaz, üçüncü tarafa gitmez; yalnızca kullanıcı kayıt bağlantısına tıklayınca kendi uygulamamıza geçer. Dayanak: talep edilen hesabın açılmasıyla doğrudan ilgili meşru menfaat (KVKK 5/2-f). **Reklam tıklama kimlikleri** (gclid, gbraid, wbraid, fbclid) kişiyi bir reklam etkileşimine bağlayabildiği için **yalnızca pazarlama onayıyla** saklanır. "Tümünü reddet" seçilirse çerez silinir ve yazılmaz. Çerez politikası (TR/EN) güncellendi.
- **İlk/son temas:** ilk temas 90 gün korunur; son temas her yeni pazarlama temasında (kampanya parametresi, tıklama kimliği ya da başka siteden gelme) değişir. Kayıt bağlantısı son teması `utm_*`, `lp`, `ref`, `at` olarak, farklıysa ilk teması `ft_*` olarak taşır. Doğrudan `/signup?utm_…` reklamında giriş sayfası `/signup` olur.
- **Saklama:** `tenant_attribution` (migration 00039) platform tablosudur: `messora_app` rolünün hiçbir yetkisi yok, yalnızca `messora_platform` okur/yazar; firma kendi satırını da göremez. Her self kayıtta satır yazılır (atıf yoksa boş: "(direct)"); admin panelinden açılan firmalarda satır yok: "(admin)". E-posta doğrulaması `verified_at` yazar. **Ödeyen** = en az bir ödeme kaydı (`billing_payments`) olan firma; P1 kart ödemeleri de bu tabloya yazılırsa rapor kendiliğinden kapsar.
- **Kaynak gösterimi:** utm_source; yoksa Google tıklama kimliği → `google/cpc`, fbclid → `facebook/social`, yönlendiren alan adı → `referral`, hiçbiri → `(direct)`.
- **API:** `GET /platform/acquisition?from&to` (varsayılan son 30 gün, en çok 2 yıl, 5000 satır), `GET /platform/acquisition/export` (CSV, formül enjeksiyonuna karşı korumalı, platform denetim kaydına `acquisition.export`). Herkese açık API belgesinde yok.

## 6. P6 kararları (uygulama)

- **Realtime kök nedenleri:** (1) `app.`'de firma değiştirme yeni oturumu Server Action yönlendirmesiyle açar; panel layout'u bağlı kalır ve mantıksal kanal listesi aynı olduğundan `RealtimeProvider` eski firmanın bağlantısını, önekini ve aboneliklerini (üst çubuk da sayaçlarını) token süresi dolana kadar tutuyordu. Sağlayıcı artık `<firma>:<kullanıcı>` ile anahtarlı; yenilenen bağlantı token'ı başka bir önek taşırsa bağlantı baştan kurulur. (2) Sunucu render'ı ile ilk abonelik arasında yayınlanan olaylar hiç gelmiyordu: her kanalın ilk aboneliğinden sonra render anından beri değişenler `/realtime/sync` ile çekilir (sync-after-subscribe). (3) Token ve senkron çağrıları Server Action'dı: Next.js bunları sırayla çalıştırır ve sayfayı üreten derlemeye bağlar; yenilemeler başka işlemlerin arkasında bekliyor, deploy'dan sonra kalıcı olarak başarısız oluyordu. Artık BFF rotası (`/bff/realtime`). Sekme görünür olunca ya da ağ dönünce hemen yeniden bağlanılır.
- **Kullanıcı kanalı:** `tenant:<firma>:user:<kullanıcı>`, bağlantı token'ında sunucu tarafı abonelik; abonelik token'ı ve senkron yalnızca o kullanıcıya. Olaylar yalnızca kimlik ve sayı taşır (`notification.created`, `notification.read`); metin API'den okunur.
- **Teslim:** `notify.Send(ctx, tx, Event)` üreticinin transaction'ında outbox'a `notify:deliver` yazar (kiracısız bağlam reddedilir). Kişi başına makbuz (`notification_receipts`) tekrarı engeller; aynı nesne için okunmamış bildirim pencere içinde birleşir (`count`), yalnızca yeni bildirim push/e-posta üretir. Birleştirme penceresi veritabanı saatine göre.
- **Tercihler:** katalog ← firma varsayılanı ← kişi; yalnızca bir üst seviyeden farklı olan saklanır. Güvenlik bildirimi panelde kapatılamaz; e-postası zaten identity'den (`login_alert`) gittiği için kanal kapalı başlar. Sessiz saatler push'u ve anında e-postayı tutar, panel etkilenmez. Özet 15 dakikada bir kiracı başına çalışır.
- **Web push:** VAPID anahtarı platform ayarında mühürlü, admin panelinden; kendi RFC 8291/8292 uygulamamız (RFC test vektörüyle doğrulandı, yeni bağımlılık yok); uç noktalar SSRF korumalı istemciden. PWA geri gelmedi: yalnızca push için, hiçbir sayfayı kontrol etmeyen `/push/` kapsamlı servis çalışanı; PWA temizliği onu silmez; CSP'ye `worker-src 'self'`.
- **Bahsetme:** iç notta `@ad` (e-posta yerel kısmı, ilk ad, boşluksuz tam ad); konuşmayı açamayan temsilci bildirim almaz.
- **P1/P8 için:** `plan.limit_*`, `billing.payment_*`, `support.reply` katalogda; çağrı yerleri o paketlerde.
- **Testler:** `TestNotifications`, `TestWebPushDevices` (Go entegrasyon), `internal/modules/notify` ve `internal/platform/webpush` birim testleri, panelde `notifications.test.ts`, `realtime-sync.test.ts`; E2E `notifications.spec.ts` (iki temsilci canlı gelen kutusu + Centrifugo yeniden başlatma, zil, tercihler, `app.`'de firma değiştirme).


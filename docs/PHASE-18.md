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
| P6 | tamamlandı (2026-11-29): gelen kutusu realtime hataları (firma değiştirme, ilk abonelik boşluğu, Server Action token'ları), bildirim merkezi (uygulama içi, web push, e-posta), kullanıcı ve firma tercihleri, migration 00044. Ayrıntı: §6, docs/NOTIFICATIONS.md |
| P1 — ödeme | ✅ tamamlandı (2026-11-29); migrasyon 00042, PayTR iFrame + bildirim + kart saklama + otomatik yenileme + iade + durum sorgu, TCMB günlük kur, kişi aralıkları ve dönem bazlı benzersiz kişi kotası; kurallar docs/BILLING.md ve docs/ENTITLEMENTS.md (kararlar §5.1) |
| P13 | tamamlandı (2026-11-29): İngilizce adresler + 301, link denetimi (site + uygulama, CI), UTM/ilk-son temas, admin Edinim sayfası; site yayında |
| P12 | tamamlandı (2026-11-29): status.messora.tech, herkese açık durum API'si, dakikalık uptime izleme, adminde yönetilen e-posta uyarıları, hata takibi; firma panelinden sistem durumu kaldırıldı (migration 00041) |
| P7 | tamamlandı (2026-11-29): passkey (WebAuthn) kayıt/giriş firma kullanıcıları ve platform yöneticileri için; GitHub ve Google ile giriş altyapısı, admin panelinden yönetilir, varsayılan kapalı (§6) |
| P2 | tamamlandı (2026-11-29): admin paneli yeniden — gerçek logo, tek navigasyon, her listede DataTable, plan düzenleyici, Tech Provider takibi, çalışma zamanı ayarları (migrasyon 00043); kararlar §9 |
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

## 6. P1 kararları (uygulama) — ödeme, kur ve kişi aralıkları (2026-11-29)

- **Kaynaklar:** dev.paytr.com bu oturumda erişilemedi (Cloudflare 503); hash formülleri ve alan adları PayTR'nin kendi GitHub depolarından birebir alındı (`paytr/paytr-postman` koleksiyonu, `paytr/paytr-whmcs` ve `paytr/magento2-payment` eklentileri) ve dev.paytr.com sayfalarının arama özetleriyle karşılaştırıldı. Resmî bir hash örneği (anahtar + tuz + beklenen değer) yayımlanmadığından birim testlerindeki vektörler PayTR'nin PHP referans koduyla aynı yöntemle (Python `hmac`) bağımsız hesaplandı. **Canlıya almadan önce doğrulanması gerekenler:** iFrame'de kart saklama (`store_card`/`utoken` iFrame API'de belgelenmemiş; bildirimde `utoken` alanı adı), kayıtlı kartla tekrarlayan ödemede alan adı (`recurring_payment` — Postman koleksiyonunda `recurring` geçiyor), bildirim gönderen IP aralıkları (belgelenmiş liste bulunamadı; allowlist boşsa her adres kabul edilir, hash her zaman kontrol edilir).
- **Ayarlar panelde:** `platform_settings.paytr` (mağaza no, anahtar ve tuz `Sealer` ile şifreli ve yalnız yazılır, test modu, anahtar, bildirim IP allowlist'i, otomatik yenileme günü 3, yeniden deneme 1/3/5 gün). Ortamda yalnızca adresler (`PAYTR_BASE_URL`, `PAYTR_IFRAME_BASE_URL`, `TCMB_RATES_URL`) — sahte sunucular için.
- **Ödeme yolu tek:** kartla başarılı ödeme havale onayıyla aynı `pay → fulfil` yolundan geçer (dönem, plan, kişi aralığı, kredi, bakiye, fatura kaydı, `payment_received` yöntem "kart"). Proformanın artık ihtiyacı yoksa (arada ödendi/iptal) tutar hesap alacağı olur (neden `card`).
- **Bildirim:** `/webhooks/paytr` (her host, guard dışı). Her bildirim önce `paytr_callbacks`'e yazılır (form; kart anahtarları maskelenip ayrı şifreli). Yanlış hash 400, allowlist dışı 403 (`rejected`); `merchant_oid` başına bir kez uygulanır (`duplicate`), bilinmeyen sipariş `OK` ile kapanır; işleme hatası 500 döner (PayTR tekrar gönderir) ve yönetici **yeniden işle**yebilir (idempotent; reddedilen işlenemez).
- **Kart saklama:** yalnızca PayTR anahtarları saklanır (müşteri `utoken` abonelikte, kart `ctoken` `saved_cards`'ta, ikisi de şifreli); son 4 hane, marka, banka, son kullanma. Kart numarası ve CVV hiçbir zaman.
- **Otomatik yenileme:** billing işi açık yenilemeyi vadeden 3 gün önce varsayılan karttan çeker (Direkt API, `non_3d` + tekrarlayan + `sync_mode`); deneme işlem içinde kaydedilir, çekim commit'ten sonra; senkron yanıt sonucu belirler, ardından gelen bildirim `duplicate`. Başarısız deneme 1/3/5 gün sonra tekrarlanır, her başarısızlıkta yeni şablon `card_payment_failed` (TR/EN, golden testli); son denemeden sonra WP9 akışı (hatırlatma → ek süre → salt okunur) olduğu gibi işler.
- **İade:** yalnızca panelden, PayTR iade API'si, iki denetim kaydı; ödemenin sağladıkları otomatik geri alınmaz (yönetici firma işlemleriyle düzeltir).
- **Dönüş sayfaları İngilizce:** PayTR çerçeveyi herkese açık `/payment/return?status=…&order=…` sayfasına gönderir (yalnızca kendi çerçevemizde açılabilir, `frame-ancestors 'self'`); bu sayfa pencereyi oturumlu `/settings/billing/payment-success` ya da `/payment-failed` sayfasına taşır (çerçeve içinde oturum çerezi gönderilmeyebilir). Sonuç adresten değil Messora'dan (bildirim) okunur. PayTR çerçevesi yalnızca faturalama sayfalarında (`frame-src`).
- **TCMB kuru:** `billing:fx_fetch` saatlik **platform işi** (kiracı başına değil; platform görev listesi üçe çıktı). **ForexSelling (döviz satış)** varsayılan: Messora Meta'ya ödediği doları havaleyle alır, maliyeti döviz satış kurudur; efektif satış seçilebilir. Bülten kendi tarihiyle bir kez saklanır (USD ve EUR, bütün alanlar); hafta sonu/tatilde today.xml son bülteni verdiği için değişiklik olmaz; alım başarısızsa son kur geçerli kalır ve hata panelde görünür. Elle girilen kur hemen uygulanır ve geçmişte tutulur; günlük kur açıkken sonraki bülten onun yerini alır. `billing.TCMBSource` `FXSource`'u uygular.
- **Kişi aralıkları:** `plans.contact_tiers` (anahtar, üst sınır, aylık/yıllık fiyat); "çarpan" yerine **plan fiyatına eklenen tutar** (iş tanımı böyle istedi; bir çarpan istenen fiyatı girerek ifade edilir). Firmanın aralığı `subscriptions.contact_tier` (yoksa ilk aralık); aralığın üst sınırı planın kişi limiti (firmaya özel üst yazım yine kazanır). Plan değişikliğinde `contact_tier` seçilir; yükseltme plan yükseltmesi gibi orantılı, düşürme bir sonraki yenilemeye planlanır (`pending_contact_tier`). Proformada aralık ayrı satır. Genel `GET /api/v1/plans` `contact_tiers` ekler (alan ekleyici).
- **Kota (sahibin kötüye kullanım örneği):** limit **dönemin benzersiz kişileri**dir (dönem başında var olanlar + dönem içinde oluşturulanlar, silinse de); aynı numara tekrar eklenirse bir kez sayılır (telefonun sha256'sı). Dönem: ödenmiş fatura dönemi, yoksa takvim ayı (İstanbul). `contact_quota_periods` + `contact_quota_members`; `contacts` üzerindeki tetikleyici her yoldan oluşan kişiyi sayar. Reddedilenler: kişi oluşturma, içe aktarma (sınırı aşan yeni satırlar hatalı + `last_error` açıklaması), yeni numaraya gönderim (API/otomasyon), kota aşılmışken kampanya başlatma. **Gelen müşteri asla reddedilmez** (sayılır).
- **Testler:** birim (PayTR hash'leri, sepet kodlaması, kuruş/TL, sahte PayTR'ye karşı istemci; TCMB XML örnekleri, birim 100, boş alanlar; kişi aralığı fiyatı; şablon golden'ları; panel `paytr.test.ts`), entegrasyon `payments_integration_test.go` (`TestCardPaymentsPaytr`, `TestTCMBExchangeRate`, `TestContactTiersAndQuota`), E2E `card-payments.spec.ts` (sahte PayTR iFrame'iyle test modunda ödeme, kart kaydı, bildirim kaydı).
## 7. P12 — durum sayfası, izleme, uyarılar, hata takibi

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
## 8. P7 kararları (uygulama)

- **Kütüphaneler:** `github.com/go-webauthn/webauthn` v0.18.2 (Go module proxy'deki en güncel), `golang.org/x/oauth2` v0.38.0, `github.com/coreos/go-oidc/v3` v3.21.0. Tablolar (migration 00040, birleştirmede yeniden numaralanır): `webauthn_credentials` ve `user_identities`; ikisi de **global** (hesaba ait, parola ve TOTP gibi; RLS yok, `messora_platform`'a DML).
- **RP ID = taban alan adı** (`TENANT_BASE_DOMAIN`, ör. `messora.tech`). Tek passkey `app.<base>`, `admin.<base>` ve her Kurumsal `<slug>.<base>` adresinde çalışır. Her tören başladığı **tek origin'e** bağlıdır (istek host'u + `PUBLIC_APP_URL`'in şeması/portu); bir host'ta başlayan tören başka host'ta bitmez.
- **Özel alan adları:** taban alan adının alt alanı olmadıkları için RP ID'yi kullanamazlar; orada passkey sunulmaz (`404 PASSKEYS_UNAVAILABLE`, `capabilities.passkeys=false`), parola + TOTP kalır; GitHub/Google girişi paylaşılan host üzerinden çalışır. **WebAuthn Related Origin Requests** (`/.well-known/webauthn`) değerlendirildi, kullanılmadı: tarayıcılar listeyi 5 kayıtlı alan adıyla sınırlıyor (müşteri sayısıyla ölçeklenmez) ve Firefox desteklemiyor.
- **Törenler:** sunucuda, Redis'te `tenant.GlobalRedisKey("webauthn:<sha256>")`, 5 dakika, ilk denemede tükenir (`GETDEL`, sonuç ne olursa olsun); kapsam (firma / paylaşılan / platform) ve origin eşleşmeli. Yeniden oynatılan yanıt `422`, eski yanıt yeni törenle `401 PASSKEY_INVALID`. Sayaç geri giderse (klon uyarısı) giriş reddedilir.
- **Passkey ve MFA:** kullanıcı doğrulaması (UV) zorunlu: passkey girişi iki faktör sayılır, TOTP sorulmaz. TOTP kurtarma yolu olarak kalır: 2FA zorunlu roller ve **her platform yöneticisi TOTP kurmak zorunda**; platform panelinde passkey yalnızca TOTP kurulduktan sonra eklenir (zorunlu kayıt aşamasındaki oturum passkey uçlarına giremez) ve passkey girişi TOTP'si olmayan yöneticiyi kabul etmez. Platform panelinde yeniden doğrulama adımı olmadığından passkey ekleme/silme güncel TOTP koduyla onaylanır; firma panelinde 10 dakikalık yeniden doğrulama.
- **Kullanıcı adsız giriş:** keşfedilebilir kimlik (resident key) zorunlu; giriş sayfasında `autocomplete="username webauthn"` ile otomatik doldurma (conditional UI) ve "Passkey ile giriş" düğmesi. Paylaşılan host'ta açılacak firma parolalı girişteki gibi seçilir (bağlantının adlandırdığı, yoksa en son). Üyesi olmadığı firmanın adresinde `401 INVALID_CREDENTIALS`.
- **Bildirim ve denetim:** passkey ekleme `login_alert` e-postasını yeni "giriş yöntemi eklendi" biçimiyle gönderir (aynı şablon, `Added` alanı); passkey ile giriş yeni IP'den geldiyse olağan `login_alert`. Denetim: `user.passkey_add|rename|delete|login`, `platform.passkey_login`.
- **GitHub/Google:** ayarlar `platform_settings.oauth` (client secret mühürlü, salt yazılır; sağlayıcı başına açık/kapalı; "sağlayıcıyla kayda izin ver" varsayılan kapalı), admin panelinde "Giriş yöntemleri" sayfası (`GET/PATCH /platform/settings/sign-in`). Açmak için client ID + secret şart. Kapalı sağlayıcının uçları `404 OAUTH_PROVIDER_DISABLED`, düğmeleri görünmez. Google OIDC (keşif, imza, audience, issuer, **nonce**), GitHub OAuth2 (`/user` + `/user/emails` → birincil ve doğrulanmış adres). İkisi de **PKCE S256** + tek kullanımlık **state** (Redis, 10 dk).
- **Callback** her zaman paylaşılan host'ta: `https://app.<base>/auth/oauth/callback/<sağlayıcı>` (sağlayıcıya kaydedilecek tek adres; admin sayfası gösterir). Kurumsal adresten başlayan giriş, callback'ten sonra o adrese mevcut hand-over token'ıyla döner; TOTP'li kişide doğrulama adımı Kurumsal adreste sürer (`/auth/oauth/continue`, firma kapsamlı MFA token).
- **Hesap bağlama:** sağlayıcı kimliği `(provider, subject)` ile tutulur, e-postayla değil. İlk girişte yalnızca **sağlayıcı adresi doğrulanmışsa ve Messora hesabının adresi de doğrulanmışsa** bağlanır (`403 OAUTH_EMAIL_UNVERIFIED`, `403 OAUTH_ACCOUNT_UNVERIFIED`; hesap ele geçirme önlemi). Hesabı yoksa ve kayıt izni kapalıysa `403 OAUTH_NO_ACCOUNT`; açıksa 30 dakikalık kayıt bileti (`signup_required`) — kayıt formu adresi kilitli doldurur, hesap doğrulanmış açılır ve kimlik bağlanır. Hesap → Güvenlik'ten bağlama/kaldırma yeniden doğrulama ister; başka hesaba bağlı kimlik `409 OAUTH_IDENTITY_TAKEN`. Sağlayıcı girişi tek faktördür: TOTP'li kişiye kod sorulur. Platform yöneticileri için sağlayıcı girişi yok.
- **Testler:** `TestPasskeys` (yazılım doğrulayıcısı `internal/testutil/passkeytest`: kayıt, UV'siz ve başka origin'li yanıt reddi, paylaşılan host'ta kullanıcı adsız giriş, tören tekrarının reddi, host/origin bağlılığı, başka firmanın Kurumsal adresi, kendi Kurumsal adresi, yeniden adlandırma/silme, platform yöneticisi), `TestOAuthSignIn` (sahte GitHub + Google/OIDC: varsayılan kapalı, admin ayarı, doğrulanmış adresle bağlama, state tekrarı, PKCE, doğrulama kuralları, kayıt bileti, nonce, bağlama/kaldırma, TOTP, Kurumsal hand-over, kapatınca 404), `TestLoginAlertForAddedSignInMethod`, birim `passkeytest` ve panelde `passkey.test.ts`. E2E `passkeys.spec.ts` Chromium sanal doğrulayıcısıyla (CDP `WebAuthn.addVirtualAuthenticator`) kayıt + giriş, firma ve admin.

## 9. P2 uygulama kararları (2026-11-29)

- **Tek navigasyon yapılandırması:** `frontend/src/app/platform-admin/(console)/nav.ts` kenar çubuğunu, breadcrumb'ları, `G` + tuş kısayollarını (`?` listeler) ve Platform ayarları alt menüsünü (`SETTINGS_NAV`) besler. Yeni sayfa yalnızca buraya bir öğe ekler. Birleştirmede paralel paketlerin sayfaları buraya alındı: P13 Edinim; P1 kart ödemeleri, PayTR bildirim kaydı ve kur (Faturalama), PayTR ayarları (`/settings/paytr`); P7 giriş yöntemleri (`/settings/sign-in`) ve Güvenliğim (`/account`); P12 sistem sağlığı, durum sayfası ve hatalar (Sistem) ile uyarılar (`/settings/alerts`, İzleme grubu; uyarı modeli ve sayfası P12'nin). Eski adresler (`/alerts`, `/paytr`, `/sign-in`) kalıcı yönlendirme. P1'in kişi aralıkları düzenleyicisi plan düzenleyicinin "Kişi aralıkları" sekmesinde, planla birlikte kaydedilir. Tech Provider takip sayfası yalnızca Tech Provider açıkken görünür (`when: 'techProvider'`).
- **Kabuk:** kenar çubuğunda gerçek Messora işareti + wordmark ve "Platform yönetimi" alt başlığı (`MessoraMark`, firma paneliyle aynı kavram A); üst çubukta breadcrumb, kısayol listesi, dil (TR/EN, `messora_locale` çerezi) ve tema (açık/koyu/sistem). Sayfa başlığı bileşeni `Heading` API'si korunarak kaldı (paralel paketler kullanıyor).
- **Listeler:** hepsi firma panelinin `DataTable`'ı. Sınırsız büyüyen listeler (firmalar, hesaplar, denetim kaydı, Tech Provider bağlantıları, hatalı işler) sunucuda sayfalanır: URL'de `page`, `limit`, `sort`, API `meta.total` döner. Sınırlı listeler (destek oturumları ≤500, plan talepleri ≤200, ödemeler/proformalar/faturalar ≤500, abonelikler ≤1000, planlar, AI anahtarları, alan adları) `ClientDataTable` ile tarayıcıda sıralanır ve aranır, filtreler yine sunucuya gider. Ortak araçlar `admin-table.tsx`: URL'ye bağlı arama, durum çipleri, tarih aralığı, filtre seçimi, CSV dışa aktarma (BOM, formül enjeksiyonuna karşı kaçış, `lib/csv.ts`), boş durum, ayrıntı çekmecesi. Toplu işlemler yalnızca zararsız olanlar: destek oturumlarını sonlandırma ve hatalı işleri yeniden deneme.
- **Liste API'leri (yalnızca platform kapsamı):** `/platform/tenants` (`q`, `status`, `plan` — `none` plansız —, `subscription_status`, `from`, `to`, `sort` = newest/oldest/name_asc/name_desc/members_desc/trial_ends, `page`), `/platform/users` (`status`, `platform_admin`, `mfa`, `sort` = newest/oldest/email_asc/email_desc/last_login, `page`), `/platform/audit-logs` (`action` tam ya da noktayla biten önek, `entity_type`, `plan_key`, `q`, tarih, `page`), destek oturumları (`status` active/ended, tarih), plan talepleri, abonelikler (`plan`, `q`), proformalar, havaleler, faturalar (`q`, tarih). Cursor sayfalaması değişmeden çalışır; `sort` ya da `page` verilince sayfa numaralı olur. Sorgular sqlc ORDER BY değiştiremediği için Go'da kuruluyor; her değer bağlı parametre, ORDER BY sabit bir tablodan.
- **Plan düzenleyici:** kartlar (fiyat, firma sayısı, görünürlük, ana limitler) + karşılaştırma tablosu; düzenleyici `/plans/<anahtar>` (yeni: `/plans/new`) sekmeli: genel (TR/EN ad ve açıklama, aktif, herkese açık, sıra), fiyat (aylık/yıllık, teklifle fiyat, yıllık > 12 ay uyarısı), limitler (katalogdaki gruplar, birimler, "sınırsız" anahtarı, depolama GiB), özellikler, kişi aralıkları (P1'in dolduracağı `ContactTiers` bileşeni), herkese açık fiyat kartı önizlemesi (TR/EN) ve geçmiş (`audit-logs?plan_key=`). Doğrulama ve yalnızca değişen alanları gönderen PATCH `lib/plan-editor.ts`'te (birim testli); kaydedilmemiş değişiklikte sekme kapatma ve panel içi bağlantı onay ister.
- **Özellik kataloğu veriye dayalı:** `GET /platform/entitlements/catalogue` (`entitlements.FeatureCatalogue`, `LimitCatalogue`): her özellik grubuyla, planlananlar (`mcp_server` P10, `ai_assistant` P11) "yakında" olarak kilitli. `PlanFeatures`/`PlanFeaturesInput` şemaları `additionalProperties: boolean` aldı: katalogdaki yeni bir özellik panel değişikliği olmadan görünür ve kaydedilir; katalogda olmayan ya da planlanan özellik `422`. Katalog testi her plan alanının ve özelliğin katalogda olduğunu denetler.
- **Tech Provider takibi:** `GET /platform/tech-provider/onboardings` (durum, firma, arama, tarih, sayfa), `…/onboarding-stats`, `…/{id}` (beş adımlı zaman çizelgesi: done/running/failed/pending/skipped), `POST …/{id}/retry` ve `…/abandon`. Platform rolü `meta_onboardings`'i yalnızca okur (migrasyon 00043, `platform_access` SELECT politikası); yeniden deneme ve vazgeçme firmanın bağlamında (`tenant.Enter`) firmanın kendi kod yoluyla çalışır, böylece kilitler, Meta çağrıları ve firmanın denetim kaydı aynı kalır; ayrıca `platform_audit_logs`'a `tech_provider.onboarding_retry|abandon`. Kod takası adımında kalan bağlantı platformdan yeniden denenemez (Meta kodu tek kullanımlık): `409 ONBOARDING_CODE_REQUIRED`.
- **Çalışma zamanı ayarları:** `internal/platform/platformcfg` (her bölüm bir `platform_settings` satırı, varsayılanlar boş tabloda eski davranış, 30 sn süreç önbelleği, yazan replikada anında geçersizleme). `GET/PATCH /platform/runtime-settings` bölüm bölüm değiştirir, her bölüm ayrı `platform.settings_update` denetim kaydı. Tüketiciler: deneme süresi (kayıt ve panelden firma açma), e-posta markası (`templates.Renderer.WithBrand`, şablonlar yeniden ayrıştırılmaz), giriş ekranlarının yasal bağlantıları (`/auth/capabilities` `links`), kişi içe aktarma, logo ve saklanan müşteri dosyası limitleri (yalnızca daraltır; Meta'nın ve API'nin tavanları üst sınır), adillik (mevcut `fairness` satırı). Özellik anahtarları (`feature_flags`) katalogla birlikte geldi, hepsi kapalı; P5–P12 kendi anahtarlarını okur (`Source.Flag`).
- **Platform ayarları bölümü:** `/settings` altında kendi menüsüyle: kayıt ve adresler (+ deneme süresi), özellik anahtarları, e-posta gönderici, Meta Tech Provider, AI anahtarları, faturalama, marka ve destek, yasal sayfalar, adil kullanım, dosya ve medya. Eski adresler (`/email`, `/tech-provider`, `/ai-keys`, `/billing-settings`) kalıcı yönlendirme; SMTP test e-postasındaki ayar bağlantısı `/settings/email`.
- **Varsayılan adresler P13'ün şemasıyla:** `https://messora.tech/legal/privacy-policy`, `/legal/terms`, `/legal/cookie-policy`, `/data-request`, destek `/contact`, yardım merkezi boş (P14 `/help`'i açınca girilir). Panel bir messora.tech adresini ekranın diline göre gösterir (`localizedSiteLink`: İngilizcede `/en` öneki, P13'ün `legalLinks` kuralı); başka sitelerin adresleri olduğu gibi kalır. API'ye ulaşılamazsa `legalLinks` yedektir.

### 9.1 Ayar envanteri (ne taşındı, ne kaldı)

| Ayar | Önce | Şimdi |
|---|---|---|
| Kayıt açık/kapalı, yanıt adresi | platform ayarı (WP2) | aynı, Platform ayarları → Kayıt ve adresler |
| Deneme süresi (14 gün) | kod sabiti (`identity`, `platform`) | `signup.trial_days` |
| Adillik (worker payı, kampanya hızı) | `platform_settings.fairness`, panelsiz | aynı satır, Adil kullanım sayfası |
| İçe aktarma 50 MB, logo 2 MB, müşteri dosyası 100 MB | kod sabitleri | `media_limits` (yalnızca daraltır) |
| E-posta markası (ürün adı, unvan, adres, site, destek) | `templates.DefaultBrand` sabiti | `branding` |
| Yasal sayfalar (gizlilik, koşullar, çerez, veri talebi) | panel sabiti `LEGAL_LINKS` | `legal_links` (sabit yalnızca API'ye ulaşılamazken yedek) |
| Özellik anahtarları | yok | `feature_flags` |
| E-posta gönderici (SMTP) | panel (WP8), `SMTP_*` yedek | aynı; `SMTP_*` ilk kurulum yedeği olarak ortamda |
| AI anahtarları, kredi dönüşümü, varsayılan model | panel (WP8) | aynı, Platform ayarları → AI anahtarları |
| Tech Provider (App ID/secret, config ID, Graph sürümü) | panel (WP6) | aynı; `META_GRAPH_API_VERSION` yalnızca varsayılan |
| Satıcı, banka hesapları, fiyatlar, KDV, kur | panel (WP9) | aynı, Platform ayarları → Faturalama (PayTR ve TCMB P1) |
| Uyarı alıcıları ve kuralları | yok | P12 |

Ortamda kalanlar (sır ya da altyapı): `DATABASE_*`/`POSTGRES_*`, `DB_*_CONNS`, `REDIS_*`, `CENTRIFUGO_*`, `BFF_SHARED_SECRET`, `APP_ENCRYPTION_KEY`, `MEDIA_SIGNING_KEY`, `STORAGE_*`/`S3_*`/`PUBLIC_ASSET_BASE_URL`, `TENANT_BASE_DOMAIN`, `PUBLIC_APP_URL`, `HOOKS_PUBLIC_URL`, dinleyiciler ve süreler (`API_ADDR`, `INTERNAL_ADDR`, `SHUTDOWN_TIMEOUT`), gözlemlenebilirlik (`LOG_*`, `OTEL_SERVICE_NAME`), `APP_ENV`, süreç boyutlandırma (`WORKER_CONCURRENCY`, `WORKER_QUEUES`, `CAMPAIGN_RESERVED_PERCENT`), operatör güvenlik listesi `WEBHOOK_ALLOWED_CIDRS`, geliştirme/test anahtarları (`META_GRAPH_BASE_URL`, `META_DRY_RUN`, `AI_FAKE_PROVIDER`), `SMTP_*` (yedek gönderici, parolası sır) ve 1 numaralı kiracının kendi kendine barındırma kilitleri `APP_*` (WP2'den beri yalnızca o kiracı).

### 9.2 Testler

`platform_p2_integration_test.go` (liste filtreleri, sıralama, sayfa ve cursor, plan geçmişi, faturalama listelerinde arama/tarih; çalışma zamanı ayarlarının doğrulaması, anında uygulanması ve denetimi, deneme süresi, içe aktarma limiti, giriş bağlantıları; katalog ve katalog dışı özelliğin reddi; Tech Provider takibi: liste, zaman çizelgesi, platformdan yeniden deneme → tamamlandı, kod gereken adım `409`, vazgeçme ve firmanın denetim kaydı; firma oturumunun bu uçlara erişememesi), birim testleri (`platformcfg`, `templates.WithBrand`, katalog, `lib/csv`, `lib/plan-editor`). E2E: `admin-panel.spec.ts` (kabuk, kısayollar, dil, liste filtreleri, sıralama, CSV, çekmece, ayarlar menüsü, yönlendirme, özellik anahtarı, yasal bağlantının giriş ekranına ulaşması), `plan-editor.spec.ts`, `tech-provider.spec.ts`'e takip testi, `plans.spec.ts` yeni düzenleyiciye göre; `visual-admin.spec.ts` (`E2E_SCREENSHOTS=<dizin>` ile her admin sayfasının açık/koyu, 1440/390 ekran görüntüsü).

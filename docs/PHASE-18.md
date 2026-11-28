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
| P1 — ödeme | ✅ tamamlandı (2026-11-29); migrasyon 00040, PayTR iFrame + bildirim + kart saklama + otomatik yenileme + iade + durum sorgu, TCMB günlük kur, kişi aralıkları ve dönem bazlı benzersiz kişi kotası; kurallar docs/BILLING.md ve docs/ENTITLEMENTS.md (kararlar §5.1) |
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

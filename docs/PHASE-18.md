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
| P13 | tamamlandı (2026-11-29): İngilizce adresler + 301, link denetimi (site + uygulama, CI), UTM/ilk-son temas, admin Edinim sayfası; site yayında |
| P3 | tamamlandı (2026-11-29): ayarlar kendi gruplu gezintisiyle (masaüstünde ray, mobilde seçim), yönetim sayfaları /settings altına taşındı (308), sayfa başlıkları, yapışkan kaydet çubuğu ve kaydedilmemiş değişiklik uyarısı; adımlı webhook formu (gruplu olaylar, TR/EN açıklama, örnek veri, test gönderimi sonucu); plan dışı modüllerde kilit + tanıtım penceresi ve tam sayfa tanıtım. Ayrıntı §6 |
| P4 | tamamlandı (2026-11-29): sektör adımı + sektör rehberi (şablon taslakları, sektöre göre ön ayarlı otomasyonlar, ipuçları; /recommendations ve panodan), e-posta adımı yalnız `custom_smtp` ile, Tech Provider açıksa "Meta ile bağlan", dillerde bayrak; migration 00040. Ayrıntı §6 |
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

## 6. P3 + P4 kararları (uygulama)

- **Ayarların adres haritası** (hepsi İngilizce): Çalışma alanı — `/settings` (genel: ad, logo), `/settings/regional` (dil, saat dilimi, tarih/saat biçimi; eskiden Genel'in içindeydi), `/settings/team` (eski `/users`), `/settings/plan`, `/settings/billing`; Kanallar — `/settings/meta` (WhatsApp bağlantısı), `/settings/phone-numbers` (eski `/channels`), `/settings/meta-rates`; Mesajlaşma — `/settings/consent`, `/settings/campaign-protection`; Yapay zekâ — `/settings/ai`, `/ai-profiles`, `/settings/ai/providers`, `/settings/ai/models`, `/settings/ai/usage`; Geliştirici — `/settings/api-keys` (eski `/api-keys`), `/settings/webhooks`, `/docs/api`; E-posta — `/settings/email`; Güvenlik — `/settings/security`, `/settings/audit-log` (eski `/audit`); Bildirimler — `/settings/notifications` (yer tutucu; tercihler kişi bazında, P6 hesap sayfasına ekler). Yeni sayfa: `/recommendations` (sektör rehberi).
- **Eski adresler** firma adreslerinde `308` ile yeni yerine gider (alt yollar ve sorgu korunur); yönlendirme Next yapılandırmasında değil `proxy.ts`'te, çünkü yönetici adresinin kendi `/users` ve `/audit` sayfaları var. Uygulama içindeki bütün bağlantılar yeni adreslere çevrildi (link denetimi eski adresi rota saymaz); hoş geldin e-postasındaki "WhatsApp'ı bağla" bağlantısı da.
- **Tek eşleme:** `lib/feature-gates.ts` `MODULE_FEATURE` modül kimliğini (kenar çubuğu ve ayar rayı aynı kimlikleri kullanır) plan özelliğine bağlar: `api-keys` → `public_api`, `webhooks` → `webhooks`, `ai-profiles` → `ai_agents`, `ai-providers` → `byo_ai_keys`; `mcp` ve `ai-assistant` paketleri hazır (P10/P11 menü öğesini bu kimlikle ekler; katalogda olmayan özellik "Yakında ek paket" gösterir). Plan bilgisi yoksa kilit yok (API yine karar verir).
- **Kilitli modül:** kenar çubuğunda kilit simgesi, tıklayınca tanıtım penceresi (simge, ne işe yarar, üç madde, özelliği içeren planlar `/plan/catalog`'tan, "Planı yükselt" → `/settings/plan`, "Daha fazla bilgi" → messora.tech özellik sayfası, İngilizce adres). Sayfanın adresine doğrudan gidilirse aynı tanıtım tam sayfa; **düşürülmüş planda** eskiden kurulmuş kayıt varsa (anahtar, uç nokta, ajan) tanıtım yerine üstte bir uyarı ve kayıtlar görünür kalır (ENTITLEMENTS: liste, okuma ve silme açık).
- **E-posta sayfası** her planda görünür: gönderen ve yanıt adresi her planın ayarı. Yalnızca kendi SMTP sunucusu bölümü `custom_smtp` ister (bölüm kilit notu gösterir). Görevdeki "yalnız `custom_smtp` ise" maddesi sayfayı gizlemek yerine böyle uygulandı; aksi halde gönderen ayarına ulaşılamazdı.
- **Ertelenenler:** "şablon varsayılanları" ve "sessiz saatler" için arka uçta bir ayar yok; sessiz saatler kampanya ve otomasyon zamanlamasına uygulanmalı (yalnız bir form yetmez). Ray şimdilik var olan sayfaları gösterir; ikisi ayrı iş paketi olarak eklenmeli.
- **Kaydet çubuğu:** değişiklik varken bölümün altındaki çubuk ekranın altına yapışır; ayarlar alanında kaydedilmemiş değişiklik varken sekme kapatma tarayıcı uyarısı, panel içi bağlantı panelin onay penceresini açar.
- **Webhook formu:** sağdan açılan geniş pencere, üç adım (adres, olaylar, özet), düzenlemede adımlar serbest. Olay grupları ön ekten (message/conversation/campaign/contact; bilinmeyen yeni türler "Diğer"), açıklamalar i18n'de (yoksa API'nin İngilizce açıklaması), örnek veriler docs/WEBHOOKS.md'deki şekillerle `lib/webhook-events.ts`'te. Test gönderimi kuyruğa alınan teslimatı en çok 30 sn izler; durum kodu, süre ve yanıtın ilk kısmı ya da hata gösterilir. `http://` üretimde reddedildiği için uyarı verir ama geliştirme kurulumunu engellemez; özel ağ adresine ipucu (WEBHOOK_ALLOWED_CIDRS).
- **Sektör:** `tenants.industry` (migration 00040; `ecommerce, retail, health, education, travel, realestate, services, other` — sitenin çözüm sayfası anahtarları). Kayıt defteri platform tablosu olduğu için ayarlar işleyicisi yazmayı istek sahibi firmanın kimliğiyle sınırlı bir platform işlemiyle yapar; okuma uygulama rolüyle. `GET/PATCH /settings` `industry` alanını taşır, değişiklik denetim kaydına girer. Platform yöneticisi panelinde (P2) gösterilebilir.
- **Sektör rehberi** içeriği sitenin çözüm sayfalarından kopyalandı (`lib/sector-content.ts`; site değişince elle güncellenir, uygulama siteyi çekmez). Kimlik doğrulama şablonları dışarıda (metnini Meta belirler). Otomasyonlar 11 hazır akıştan sektöre göre seçilir; karşılama akışının ilk mesajı sektöre göre yazılır (`POST /automations/presets/{key}/install` gövdesi: isteğe bağlı `name`, `values` — yalnızca `reply` adımının `text`'i ve `add_tag` adımının `tag`'i).
- **"Bunları oluştur"**: şablon örnekleri **şablon taslağı** olur (`template_drafts`, firma bazlı RLS, en çok 200; `GET/POST /template-drafts`, `GET/DELETE /template-drafts/{id}`, yalnız oturum). Taslak şablon sayfasında listelenir, oluşturucuda `?draft=` ile açılır, Meta'ya gönderilince silinir. Otomasyonlar kapalı kurulur. WhatsApp bağlı değilken düğme kapalıdır ve seçim ayarlara kaydedilir (`setup.suggestions`, "kuyrukta"); bağlandıktan sonra `/recommendations` ya da sihirbaz düğmeyi açar, oluşturunca kuyruk boşalır.
- **Sihirbaz adımları** `lib/wizard-steps.ts`'te plandan hesaplanır: e-posta adımı yalnız `custom_smtp` ile (adım sayısı ona göre); başka planda daha önce tamamlanmış adım ilerlemeyi engellemez. Tech Provider açıksa (`/channels/meta-connection` → `tech_provider_enabled`) WhatsApp adımı "Meta ile bağlan (önerilen)" ile açılır, "Kendi Meta uygulamam" ikinci seçenek; süren bir onboarding varsa gösterilir. Embedded Signup'ın CSP'si artık `/welcome`'da da açık; sihirbaz yeniden kimlik doğrulama sağlayıcısını da içerir.
- **Bayraklar:** `components/language-option.tsx` (SVG, dekoratif; dilin kendi dilindeki adı yanında) — çalışma alanı ve hesap dil alanı, sihirbaz, kenar çubuğundaki dil menüsü, giriş ekranı altbilgisi.

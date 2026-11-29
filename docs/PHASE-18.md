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
| P5 | tamamlandı (2026-11-29): Meilisearch (iç ağ), API üzerinden firma filtreli arama (`GET /search`), tetikleyici + `search_outbox` ile anlık indeksleme, `messora search reindex`, saatlik uzlaştırma, veritabanı yedeği; Algolia benzeri ⌘K paleti, hızlı ve bağlamsal aksiyonlar. Ayrıntı: §6 |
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

## 6. P5 kararları (uygulama) — arama

- **Yalıtım: sunucu tarafı vekil (proxy), kiracı token'ı değil.** Tarayıcı ve API istemcileri yalnızca `GET /api/v1/search`'ü çağırır; Meilisearch'e yalnızca API ve worker iç ağdan erişir, hiçbir anahtar sunucudan çıkmaz. Her sorguya filtre **sunucuda** eklenir: `tenant_id = "<oturumun ya da anahtarın kiracısı>"` (UUID, kaçırılamaz) ve gerekiyorsa görünürlük filtresi; arama metni hiçbir zaman filtreye girmez. Dönen her hit'in `tenant_id`'si ayrıca kontrol edilir (derinlemesine savunma). Neden token değil: (1) tarayıcıya giden kiracı token'ı arama motorunun bütün özelliklerini (filtre, facet, sıralama, istenen alanlar) kullanıcıya açar; zorlanan filtre doğru olsa bile görünürlük kuralları, izinler ve plan kilidi sunucuda tekrar uygulanamaz, alan sızıntısı (ör. webhook adresi, e-posta) yalnızca indeks ayarına kalır; (2) arama motorunun genel ağa açılması (Caddy rotası, CORS, oran sınırı) gerekir; (3) token'ın imza anahtarı (search key) ve süresi yönetilmeli, iptal edilemez; (4) motor kapalıyken veritabanı yedeği ve API anahtarıyla aynı uç nokta ancak vekille mümkün. Bedeli bir ağ adımı (iç ağ, <5 ms). API ve worker ana anahtarı (`MEILI_MASTER_KEY`, `messora init`) kullanır; motor yalnızca `internal` ağında.
- **İndeksler:** tür başına bir indeks (`messora_contacts`, `…_conversations`, `…_messages`, `…_campaigns`, `…_templates`, `…_automations`, `…_offers`, `…_ai_profiles`, `…_webhooks`, `…_users`), her dokümanda `tenant_id` ve `rev` filtrelenebilir. Üyeler global olduğu için üye dokümanı kimliği `<kiracı>_<kişi>`. Webhook adresi kimlik bilgisi ve sorgu dizesi olmadan indekslenir.
- **İzinler:** uç nokta `search.read` ister (migration 00040, bütün rollere verildi; API anahtarı kapsamı olarak da seçilebilir); her tür ayrıca kendi okuma iznini ister (kişiler `contacts.read`, konuşma/mesaj `conversations.read|read_all`, kampanya `campaigns.read`, şablon ve teklif `templates.read`, otomasyon `automations.read`, AI ajanı `ai.read` + `ai_agents` özelliği, webhook `webhooks.manage` + `webhooks` özelliği, ekip `users.manage`). İzni olmayan tür sessizce atlanır. Konuşmalar ve mesajlar gelen kutusu kuralını izler: `read_all` yoksa `assignee IN ["none", "<kişi>"]`. Mesaj dokümanı konuşmasının atananını taşır; atanan değişince (tetikleyicinin `conversation_acl` kaydı) o konuşmanın mesajları yeniden yazılır.
- **Anlık indeksleme:** `search_outbox` (kiracı, tür, kayıt; birincil anahtar = birleştirme) tablosuna, değişikliğin transaction'ında **deyim düzeyi tetikleyiciler** (geçiş tabloları) yazar: kişiler (+ etiket bağı, etiket adı), konuşmalar, mesajlar (kampanya gönderimleri hariç; şablon mesajları P0 anlık kaydındaki metinle), kampanyalar, şablonlar, otomasyonlar, teklifler, AI profilleri, webhook'lar, üyelikler, kişi adı/e-postası. Güncellemelerde yalnızca izlenen sütun değiştiyse kayıt düşer (mesaj durum güncellemeleri, okunmamış sayacı vb. indekslemeyi tetiklemez). Genel `outbox_events` kullanılmadı: aynı kaydın yüz değişikliği tek satır olur, toplu içe aktarma tek `INSERT … SELECT`, mevcut outbox akışı ve testleri değişmez. Worker'daki arama relay'i (sistem havuzu) satırları `FOR UPDATE SKIP LOCKED` ile alıp kiracı başlıklı `search:sync` görevlerine (200 kayıt) çevirir; görev kaydı o anki haliyle RLS altında okur, varsa ekler, yoksa siler (idempotent). WP3 adil payı (`TenantLimiter`) bu görevlere de uygulanır; motor kapalıyken relay kuyruğa dokunmaz, satırlar birikir ve motor dönünce işlenir.
- **Yeniden kurma:** `messora search reindex [--tenant <id|slug>]`, saatlik kiracı başına `search:reconcile` (doküman yoksa, şema sürümü (`search.SchemaVersion`) eskiyse ya da bir haftalıksa yeniden kurar; değilse pencere dışı mesajları siler ve üye dokümanlarını yeniler) ve saatlik platform işi `search:maintenance` (indeks ayarları, silinmiş kiracıların bütün dokümanları). Yeniden kurma dokümanları `rev` ile damgalar, bitince `rev`'i eski olanları siler (silinmiş kayıtlar, pencere dışı mesajlar). Durum `search_index_state`'te.
- **Mesaj penceresi:** son 6 ay (`platform_settings.search.message_months`, 1–60; yönetim paneli ekranı P2'de).
- **Türkçe:** Meilisearch aksanları kaldırır (ğ/ş/ö/ü/ç); `ı`/`İ` için her dokümanda katlanmış bir `folded` alanı var (`search.Fold`), "isik" "Işık"ı bulur. Yazım hatası toleransı 4/8 harf, telefon ve e-postada kapalı. Telefon, yazıldığı biçimlerle (`905551234567`, `5551234567`, `05551234567`) önek aranır. Vurgular (`highlights`) UTF-16 aralıkları olarak döner; motorun işaretleri yoksa katlanmış karşılaştırmayla hesaplanır. Eş anlamlılar şimdilik yok.
- **Motor kapalıyken:** hazır olma kontrolü `search: degraded` (servis hazır kalır), arama kişileri PostgreSQL'den getirir (`engine: database`; ad, profil adı, e-posta Türkçe katlanmış, telefon rakamları), palet "sınırlı arama" notu gösterir.
- **Hızlı aksiyonlar** sunucuda izin ve plana göre süzülür (kilitli olanlar `locked` + `feature`), TR/EN anahtar kelimelerle eşleşir; yalnızca oturuma döner (API anahtarına değil). Panel tema, dil ve çıkışı kendisi ekler. "Dosya yükle" medya kütüphanesi (P9) gelince eklenecek; şimdilik "kişileri içe aktar" dosya yükleme kelimeleriyle bulunur.
- **Oran sınırı:** oturum/anahtar başına dakikada 240 arama (API bütçesine ek); palet 120 ms bekler ve eski istekleri iptal eder.
- **Kaynak:** 8 GB sunucu için `MEM_MEILISEARCH=1g`, indeksleme belleği 256 MiB, 2 iş parçacığı (OPERATIONS.md "Search").
- **Açık kalanlar:** şablon/teklif/webhook/üye hit'leri liste sayfasını açar (kaydı seçmez); kişinin başka firmadaki ad değişikliği o firmada saatlik uzlaştırmada güncellenir.

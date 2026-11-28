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
| P2 — Admin paneli | ✅ tamamlandı (2026-11-29); migrasyon 00040, kararlar §5 |
| Diğerleri | planlandı |

## 5. P2 uygulama kararları (2026-11-29)

- **Tek navigasyon yapılandırması:** `frontend/src/app/platform-admin/(console)/nav.ts` kenar çubuğunu, breadcrumb'ları, `G` + tuş kısayollarını (`?` listeler) ve Platform ayarları alt menüsünü (`SETTINGS_NAV`) besler. Yeni sayfa yalnızca buraya bir öğe ekler. P1 (PayTR, callback kaydı, kur) ve P13 (Edinim) sayfaları buraya eklenir; P12 için `alerts` grubu boş bir yer tutucudur (kapsam değişikliği: uyarı alıcıları ve kuralları P12'de, P2 model ya da sayfa yapmadı). Tech Provider takip sayfası yalnızca Tech Provider açıkken görünür (`when: 'techProvider'`).
- **Kabuk:** kenar çubuğunda gerçek Messora işareti + wordmark ve "Platform yönetimi" alt başlığı (`MessoraMark`, firma paneliyle aynı kavram A); üst çubukta breadcrumb, kısayol listesi, dil (TR/EN, `messora_locale` çerezi) ve tema (açık/koyu/sistem). Sayfa başlığı bileşeni `Heading` API'si korunarak kaldı (paralel paketler kullanıyor).
- **Listeler:** hepsi firma panelinin `DataTable`'ı. Sınırsız büyüyen listeler (firmalar, hesaplar, denetim kaydı, Tech Provider bağlantıları, hatalı işler) sunucuda sayfalanır: URL'de `page`, `limit`, `sort`, API `meta.total` döner. Sınırlı listeler (destek oturumları ≤500, plan talepleri ≤200, ödemeler/proformalar/faturalar ≤500, abonelikler ≤1000, planlar, AI anahtarları, alan adları) `ClientDataTable` ile tarayıcıda sıralanır ve aranır, filtreler yine sunucuya gider. Ortak araçlar `admin-table.tsx`: URL'ye bağlı arama, durum çipleri, tarih aralığı, filtre seçimi, CSV dışa aktarma (BOM, formül enjeksiyonuna karşı kaçış, `lib/csv.ts`), boş durum, ayrıntı çekmecesi. Toplu işlemler yalnızca zararsız olanlar: destek oturumlarını sonlandırma ve hatalı işleri yeniden deneme.
- **Liste API'leri (yalnızca platform kapsamı):** `/platform/tenants` (`q`, `status`, `plan` — `none` plansız —, `subscription_status`, `from`, `to`, `sort` = newest/oldest/name_asc/name_desc/members_desc/trial_ends, `page`), `/platform/users` (`status`, `platform_admin`, `mfa`, `sort` = newest/oldest/email_asc/email_desc/last_login, `page`), `/platform/audit-logs` (`action` tam ya da noktayla biten önek, `entity_type`, `plan_key`, `q`, tarih, `page`), destek oturumları (`status` active/ended, tarih), plan talepleri, abonelikler (`plan`, `q`), proformalar, havaleler, faturalar (`q`, tarih). Cursor sayfalaması değişmeden çalışır; `sort` ya da `page` verilince sayfa numaralı olur. Sorgular sqlc ORDER BY değiştiremediği için Go'da kuruluyor; her değer bağlı parametre, ORDER BY sabit bir tablodan.
- **Plan düzenleyici:** kartlar (fiyat, firma sayısı, görünürlük, ana limitler) + karşılaştırma tablosu; düzenleyici `/plans/<anahtar>` (yeni: `/plans/new`) sekmeli: genel (TR/EN ad ve açıklama, aktif, herkese açık, sıra), fiyat (aylık/yıllık, teklifle fiyat, yıllık > 12 ay uyarısı), limitler (katalogdaki gruplar, birimler, "sınırsız" anahtarı, depolama GiB), özellikler, kişi aralıkları (P1'in dolduracağı `ContactTiers` bileşeni), herkese açık fiyat kartı önizlemesi (TR/EN) ve geçmiş (`audit-logs?plan_key=`). Doğrulama ve yalnızca değişen alanları gönderen PATCH `lib/plan-editor.ts`'te (birim testli); kaydedilmemiş değişiklikte sekme kapatma ve panel içi bağlantı onay ister.
- **Özellik kataloğu veriye dayalı:** `GET /platform/entitlements/catalogue` (`entitlements.FeatureCatalogue`, `LimitCatalogue`): her özellik grubuyla, planlananlar (`mcp_server` P10, `ai_assistant` P11) "yakında" olarak kilitli. `PlanFeatures`/`PlanFeaturesInput` şemaları `additionalProperties: boolean` aldı: katalogdaki yeni bir özellik panel değişikliği olmadan görünür ve kaydedilir; katalogda olmayan ya da planlanan özellik `422`. Katalog testi her plan alanının ve özelliğin katalogda olduğunu denetler.
- **Tech Provider takibi:** `GET /platform/tech-provider/onboardings` (durum, firma, arama, tarih, sayfa), `…/onboarding-stats`, `…/{id}` (beş adımlı zaman çizelgesi: done/running/failed/pending/skipped), `POST …/{id}/retry` ve `…/abandon`. Platform rolü `meta_onboardings`'i yalnızca okur (migrasyon 00040, `platform_access` SELECT politikası); yeniden deneme ve vazgeçme firmanın bağlamında (`tenant.Enter`) firmanın kendi kod yoluyla çalışır, böylece kilitler, Meta çağrıları ve firmanın denetim kaydı aynı kalır; ayrıca `platform_audit_logs`'a `tech_provider.onboarding_retry|abandon`. Kod takası adımında kalan bağlantı platformdan yeniden denenemez (Meta kodu tek kullanımlık): `409 ONBOARDING_CODE_REQUIRED`.
- **Çalışma zamanı ayarları:** `internal/platform/platformcfg` (her bölüm bir `platform_settings` satırı, varsayılanlar boş tabloda eski davranış, 30 sn süreç önbelleği, yazan replikada anında geçersizleme). `GET/PATCH /platform/runtime-settings` bölüm bölüm değiştirir, her bölüm ayrı `platform.settings_update` denetim kaydı. Tüketiciler: deneme süresi (kayıt ve panelden firma açma), e-posta markası (`templates.Renderer.WithBrand`, şablonlar yeniden ayrıştırılmaz), giriş ekranlarının yasal bağlantıları (`/auth/capabilities` `links`), kişi içe aktarma, logo ve saklanan müşteri dosyası limitleri (yalnızca daraltır; Meta'nın ve API'nin tavanları üst sınır), adillik (mevcut `fairness` satırı). Özellik anahtarları (`feature_flags`) katalogla birlikte geldi, hepsi kapalı; P5–P12 kendi anahtarlarını okur (`Source.Flag`).
- **Platform ayarları bölümü:** `/settings` altında kendi menüsüyle: kayıt ve adresler (+ deneme süresi), özellik anahtarları, e-posta gönderici, Meta Tech Provider, AI anahtarları, faturalama, marka ve destek, yasal sayfalar, adil kullanım, dosya ve medya. Eski adresler (`/email`, `/tech-provider`, `/ai-keys`, `/billing-settings`) kalıcı yönlendirme; SMTP test e-postasındaki ayar bağlantısı `/settings/email`.
- **Varsayılan herkese açık adresler İngilizce:** `https://messora.tech/legal/privacy-policy`, `/legal/terms-of-service`, `/legal/cookie-policy`, `/data-request`, destek ve yardım `/help`. P13 site adreslerini kesinleştirdiğinde varsayılanlar (`platformcfg.Defaults`) ona göre güncellenmeli; admin panelinden her zaman değiştirilebilir.

### 5.1 Ayar envanteri (ne taşındı, ne kaldı)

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

### 5.2 Testler

`platform_p2_integration_test.go` (liste filtreleri, sıralama, sayfa ve cursor, plan geçmişi, faturalama listelerinde arama/tarih; çalışma zamanı ayarlarının doğrulaması, anında uygulanması ve denetimi, deneme süresi, içe aktarma limiti, giriş bağlantıları; katalog ve katalog dışı özelliğin reddi; Tech Provider takibi: liste, zaman çizelgesi, platformdan yeniden deneme → tamamlandı, kod gereken adım `409`, vazgeçme ve firmanın denetim kaydı; firma oturumunun bu uçlara erişememesi), birim testleri (`platformcfg`, `templates.WithBrand`, katalog, `lib/csv`, `lib/plan-editor`). E2E: `admin-panel.spec.ts` (kabuk, kısayollar, dil, liste filtreleri, sıralama, CSV, çekmece, ayarlar menüsü, yönlendirme, özellik anahtarı, yasal bağlantının giriş ekranına ulaşması), `plan-editor.spec.ts`, `tech-provider.spec.ts`'e takip testi, `plans.spec.ts` yeni düzenleyiciye göre; `visual-admin.spec.ts` (`E2E_SCREENSHOTS=<dizin>` ile her admin sayfasının açık/koyu, 1440/390 ekran görüntüsü).

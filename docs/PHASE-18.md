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
| P13 | tamamlandı (2026-11-29): İngilizce adresler + 301, link denetimi (site + uygulama, CI), UTM/ilk-son temas, admin Edinim sayfası; site yayında |
| P12 | tamamlandı (2026-11-29): status.messora.tech, herkese açık durum API'si, dakikalık uptime izleme, adminde yönetilen e-posta uyarıları, hata takibi; firma panelinden sistem durumu kaldırıldı (migration 00041) |
| P7 | tamamlandı (2026-11-29): passkey (WebAuthn) kayıt/giriş firma kullanıcıları ve platform yöneticileri için; GitHub ve Google ile giriş altyapısı, admin panelinden yönetilir, varsayılan kapalı (§6) |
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

## 6. P12 — durum sayfası, izleme, uyarılar, hata takibi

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
## 6. P7 kararları (uygulama)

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

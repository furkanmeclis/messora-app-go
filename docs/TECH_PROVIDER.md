# Messora'yı Meta Tech Provider olarak açma (platform yöneticisi)

Bu belge platform yöneticisi içindir: Messora'nın Meta'ya **Tech Provider** olarak başvurması, onaydan sonra gereken ayarlar ve özelliğin açılması. Firmalar için rehber: [META_SETUP.md](META_SETUP.md) "Messora üzerinden bağlanma". Tasarım: [PHASE-17.md](PHASE-17.md) §3.2, §5.9; güvenlik: [SECURITY.md](SECURITY.md) "Tech Provider webhook'u".

**Durum:** kod ve testler hazır, özellik **kapalı** (`platform_settings.tech_provider.enabled = false`). Kapalıyken firma panelinde "Meta ile bağlan" kartı "Yakında" olarak devre dışıdır, Tech Provider uç noktaları ve `/meta/tp` webhook adresi `404` döner.

## 1. Meta'da hazırlık

Messora'nın kendi işletme hesabında (Meta Business Portfolio) yapılır.

1. **İşletme doğrulaması:** Business Settings → Security Center → **Start verification**. Tech Provider olmak ve App Review için zorunludur (resmî şirket belgeleri, alan adı doğrulaması `messora.tech`).
2. **Uygulama:** [developers.facebook.com/apps](https://developers.facebook.com/apps) → **Create app** → türü **Business**, Messora'nın portföyüne bağlı. **Add product → WhatsApp**.
3. **Uygulama ayarları (App settings → Basic):** uygulama simgesi, kategori, **App domains: `messora.tech`** ve şu adresler (hepsi İngilizce yol; Türkçe eski adresler 301 ile yönlenir):
   - **Privacy Policy URL:** `https://messora.tech/legal/privacy-policy`
   - **Terms of Service URL:** `https://messora.tech/legal/terms`
   - **User data deletion → Data deletion instructions URL:** `https://messora.tech/data-request#data-deletion`

   App ID ve App secret'ı not edin.
4. **Facebook Login for Business** ürününü ekleyin → Settings:
   - **Allowed domains for the JavaScript SDK:** firmaların panel adresleri. Alt alan adları için `messora.tech` ve kullanılan özel alan adları (Meta joker kabul etmiyorsa her firma alan adı ayrı eklenir; bkz. "Riskler").
   - **Valid OAuth Redirect URIs:** aynı alan adları (`https://<firma>.messora.tech/`). Embedded Signup kodu sunucuda `redirect_uri` olmadan takas edilir, ama Meta alan adının listede olmasını ister.
   - HTTPS zorunlu.
5. **Tech Provider başvurusu:** App Dashboard → WhatsApp → **Become a Tech Provider** (ya da Partner Center üzerinden) adımlarını izleyin; Meta işletme doğrulamasını, uygulama incelemesini ve erişim doğrulamasını (access verification) ister.

## 2. App Review: istenecek izinler

**Advanced access** istenir; her biri için ekran kaydı ve kullanım açıklaması gerekir (Embedded Signup akışını ve paneldeki kullanımı gösteren bir video yeterlidir).

| İzin | Neden |
|---|---|
| `whatsapp_business_management` | Firmanın WABA'sını yönetmek: numaralar, şablonlar, `subscribed_apps`, numara kaydı, sağlık sinyalleri. |
| `whatsapp_business_messaging` | Firmanın numarasından mesaj göndermek ve almak. |
| `business_management` | Embedded Signup'ta firmanın seçtiği işletme portföyünü okumak (yalnızca paylaştığı varlıklar). |

İnceleme sırasında Meta'nın test kullanıcısı akışı gerçekten çalıştırabilmelidir. Anahtar platform genelidir (bir firmada açılıp diğerlerinde kapalı kalamaz); bu yüzden inceleme için ayrı bir hazırlık ortamı (staging) kullanın ve özelliği orada açın.

## 3. Embedded Signup yapılandırması (configuration ID)

1. App Dashboard → **Facebook Login for Business → Configurations → Create configuration**.
2. **Login variation:** WhatsApp Embedded Signup.
3. **Access token:** Meta'nın sunduğu "business integration system user" token'ı; süre seçeneği varsa **Never**.
4. **Assets:** WhatsApp accounts. **Permissions:** `whatsapp_business_management`, `whatsapp_business_messaging` (ve `business_management`).
5. Oluşan **Configuration ID**'yi not edin.
6. Embedded Signup sürümü: Meta v2/v3'ü 15 Ekim 2026'da kaldırdı; yapılandırma **v4** olmalı. Panel `FB.login` çağrısında `extras: { setup: {} }` gönderir (v4 biçimi).

## 4. Webhook

1. App Dashboard → **WhatsApp → Configuration → Webhook**:
   - **Callback URL:** `https://hooks.messora.tech/meta/tp` (alt alan adı TLS'i yoksa `https://<PUBLIC_APP_URL>/webhooks/meta/tp`).
   - **Verify token:** `messora tech-provider show` çıktısındaki değer (aşağıda).
   - **Verify and save**, sonra alanlara abone olun: en az `messages`; ayrıca `message_template_status_update`, `message_template_quality_update`, `message_template_components_update`, `template_category_update`, `phone_number_quality_update`, `phone_number_name_update`, `account_update`, `business_capability_update`, `user_preferences`. Telefonda kalan numaralar (8. bölüm) için ayrıca `history`, `smb_app_state_sync` ve `smb_message_echoes`.
2. Firmaların WABA'ları bu uygulamaya `subscribed_apps` ile Messora tarafından abone edilir; bütün olaylar bu tek adrese gelir ve WABA kimliğiyle firmaya yönlendirilir.

## 5. System user token

Messora'nın kendi işletmesinde: Business Settings → System users → **Add** (Admin) → uygulamayı atayın → **Generate new token**, **Never**, izinler: `whatsapp_business_management`, `whatsapp_business_messaging`, `business_management`. Bu token yapılandırma testinde (`debug_token`) ve Messora'nın kendi varlıklarını yönetmekte kullanılır; firmaların işleri onların Embedded Signup'ta verdiği business token'la yapılır. Tek istisna aşağıdaki numaralardır.

### Kendi işletmemizin numarasını bağlama

Messora'nın Meta uygulamasının sahibi olan işletme portföyündeki bir numarayı Meta penceresi kabul etmez ("app already installed"). Böyle bir numarayı firmaya platform yöneticisi, system user token'ıyla bağlar:

1. **Meta'da:** Business Settings → Users → System users → Messora'nın sistem kullanıcısı → **Assign assets** → **WhatsApp accounts** → hesabı seçin, tam denetim (**Full control**) verin.
2. **Yönetici panelinde:** Firmalar → firma → WhatsApp → **İşletmemizin numarasını bağla**. Hesabı ve numarayı seçin. Liste, ayarlardaki **İşletme portföyü kimliği** ile dolar (6. adım): Meta, uygulamanın sahibi olan işletmeyi söylemez ve bazı sistem kullanıcılarına işletme listesini boş verir. Hesap yine de listede yoksa WABA kimliğini yazıp **Bul** deyin.
3. Numara telefondaki WhatsApp Business uygulamasındaysa ya da Messora dışında bağlıysa panel uyarır ve onay ister; onaysız kayıt yapılmaz. Numaranın bilinmeyen bir iki adımlı doğrulama PIN'i varsa kayıt adımı hata verir; PIN'i yazıp yeniden deneyin.

Bilinmesi gerekenler:

- Sonuç normal bir `tech_provider` hesabıdır (webhook, izleme sayfası, yeniden deneme, bağlantıyı kesme aynıdır). Hesaptaki bütün numaralar firmanın panelinde görünür.
- Hesap kendi token'ını saklamaz, her zaman ayarlardaki system user token'ını kullanır. Token değiştirilince bağlı hesaplar yenisiyle çalışır; yeni token'ın da bu WhatsApp hesaplarına atanmış olması gerekir. Hesaplar bağlıyken token silinemez (`409 SYSTEM_TOKEN_IN_USE`).
- Bağlantısı kesilen hesabı firma kendi panelinden **Yeniden bağla** ile bağlar; Meta penceresi açılmaz.
- Yetki, Tech Provider ayarlarını değiştirme yetkisiyle aynıdır. İşlem hem platformun hem firmanın denetim kaydına yazılır (`tech_provider.number_connect`).

## 6. Messora'ya girme ve açma

**Yönetici paneli:** admin.<domain> → Katalog → **Meta Tech Provider**. App ID, configuration ID, işletme portföyü kimliği (Meta Business Settings → Business info), App secret ve system user token'ı girip **Kaydet** (sırlar bir daha gösterilmez; boş bırakılan sır değişmez). Callback URL ile doğrulama belirtecini kopyalayıp Meta'ya girin (4. adım), **Test et** ile kontrol edin, sonra anahtarı açın. Her değişiklik platform denetim kaydına yazılır.

**Komut satırı** (aynı ayarlar; panele erişim yoksa): komut `messora migrate` gibi veritabanı sahibi olarak yazar, denetim kaydı yerine loglar. Sırlar ortamdan okunur, komut satırına yazılmaz:

```sh
# Değerleri girin (henüz kapalı):
docker compose exec -T \
  -e MESSORA_TP_APP_SECRET='<App secret>' \
  -e MESSORA_TP_SYSTEM_USER_TOKEN='<system user token>' \
  messora-api messora tech-provider set \
  -app-id <App ID> -configuration-id <Configuration ID>
# İsteğe bağlı: -business-id <işletme portföyü kimliği> (kendi hesaplarımızı listeler)
# İsteğe bağlı: -graph-api-version v26.0 (boş: META_GRAPH_API_VERSION)

# Callback URL ve verify token'ı görün; Meta'ya girin (4. adım):
docker compose exec messora-api messora tech-provider show

# Meta ile test edin: app kimlik bilgileri, system user token'ı ve izinleri,
# yapılandırma kimliği, uygulamanın webhook aboneliği (adres /meta/tp olmalı):
docker compose exec messora-api messora tech-provider test

# Açın (bütün firmalarda "Meta ile bağlan" görünür):
docker compose exec messora-api messora tech-provider set -enable

# Kapatın (yeni bağlantılar durur, /meta/tp 404 olur; bağlı hesapların
# olayları da kabul edilmez):
docker compose exec messora-api messora tech-provider set -disable
```

Diğer seçenekler: `-rotate-verify-token` (yeni doğrulama belirteci; Meta'da da değiştirip yeniden doğrulayın), `-app-secret-stdin` (App secret'ı standart girdiden okur). Açmak için App ID, App secret ve configuration ID gerekir; eksikse komut reddeder.

Dokploy/AWS: aynı komut uygulama konteynerinde çalıştırılır (Dokploy → servis → Terminal ya da `docker exec`).

### Kendi Meta uygulamasıyla bağlanma (varsayılan: kapalı)

Firmalar yalnızca Messora üzerinden (Embedded Signup) bağlanır. Firmanın kendi Meta uygulamasını elle girmesi platform ayarıdır: `platform_settings.tech_provider.own_app_enabled` (yönetici API'si `PATCH /platform/meta/tech-provider` ya da `messora tech-provider set -own-app=true|false`). Ayar `enabled` anahtarından bağımsızdır. Kapalıyken:

- `POST /channels/accounts`, hesabın token, App secret ya da App ID'sini değiştiren `PATCH`, `POST /channels/meta-connection/webhook-key` ve `/verify-token` `403 OWN_META_APP_DISABLED` döner; panel bu alanları göstermez.
- Daha önce kendi uygulamasıyla bağlanmış numaralar çalışmaya devam eder; yeniden adlandırma, devre dışı bırakma, eşitleme ve test çalışır. Token'ı biten bir hesap önce devre dışı bırakılır, sonra **Meta ile bağlan** ile Messora'nın uygulamasına geçer (geçmişi korunur).

## 7. Açtıktan sonra kontrol listesi (gerçek uçtan uca test)

Sahte Meta ile yazılmış testler (`apps/backend/internal/app/tech_provider_integration_test.go`, `apps/web/e2e/tech-provider.spec.ts`) bütün adımları kapsar; onaydan sonra gerçek Meta ile bir kez:

1. `messora tech-provider test` → bütün satırlar OK.
2. Bir test firmasında Ayarlar → WhatsApp / Meta → **Meta ile bağlan**; Meta penceresinde test işletmesi, WABA ve numara; PIN Messora'ya bırakılsın.
3. Başarı kartında PIN bir kez görünür; Kanallar'da hesap "aktif".
4. Başka bir telefondan numaraya yazın → gelen kutusunda görünür (webhook `/meta/tp` → doğru firma).
5. Yanıt gönderin → teslim/okundu durumları gelir.
6. **Bağlantıyı kes** → WhatsApp Manager'da uygulama listeden kalkar; yeni mesaj Messora'ya düşmez.
7. **Meta ücretlerini firma kendisi öder** (sahip kararı, 2026-12-08): Messora kredi sağlayıcısı değildir, Solution Partner kredi hattı yoktur ve Meta'ya firma adına ödeme yapmaz. Meta, konuşma ve mesaj ücretlerini doğrudan firmanın WhatsApp Business hesabına (WABA) faturalar; firma WhatsApp Manager → **Add payment method** ile kendi ödeme yöntemini ekler. Panel bunu Meta ile bağlan sayfasında ve başarı kartında söyler; Messora bunu denetlemez ve hiçbir bakiyeden Meta ücreti düşmez (bkz. [BILLING.md](BILLING.md) → Meta message fees). Testte test WABA'sına ödeme yöntemi ekleyip ücretli bir şablon gönderin: mesaj teslim edilmeli ve ücret Meta'da WABA'nın faturasında görünmeli; Messora'da hiçbir bakiye ya da kayıt değişmemeli.

## 8. Telefonda kalan numaralar (coexistence)

Firma, WhatsApp Business uygulamasındaki numarasını telefondan ayırmadan bağlar. Özellik **kapalı gelir**.

### Canlı deneme: GEÇİLMEDİ, henüz yapılmadı

Her şey Meta'nın belgelerindeki örneklerle ve sahte Meta'yla test edildi; gerçek bir numara hiç bağlanmadı. Aşağıdaki deneme gerçek bir Türkiye numarasıyla başarılı olana kadar **anahtar müşteriler için kapalı kalır**: kapsam "Tüm çalışma alanları" yapılmaz, seçili alanlara yalnızca deneme alanı yazılır. Yardım ve tanıtım sayfaları da özelliği o zamana kadar duyurmaz.

Gerekenler: WhatsApp Business uygulaması 2.24.17 veya yenisi, Türkiye numarası, numaranın WABA'sında başka numara olmaması, yazışmak için ikinci bir telefon.

1. Aşağıdaki **Açma** adımlarını deneme çalışma alanı için yapın.
2. O çalışma alanında Ayarlar → WhatsApp / Meta → **Hem telefonda hem Messora'da**; onay kutusunu işaretleyip bağlanın.
3. Meta'nın penceresinde giriş yapıp WhatsApp Business uygulamasını bağlamayı seçin, telefonda onaylayın ve geçmişi paylaşmayı kabul edin. Uygulamayı açık tutun.
4. 15 dakika sonra: ikinci telefondan numaraya yazın, telefondaki uygulamadan yanıtlayın, sonra Messora'dan yanıtlayın.

Beklenen: bağlantı tamamlanır; telefondan verilen yanıt gelen kutusunda **bir kez** ve "Telefondan gönderildi" işaretiyle görünür; Messora'nın yanıtı telefonda da görünür; Kanallar sayfasındaki kart rehberi ve geçmişi gösterir. Meta penceresi `3441042` dönerse Türkiye numaralarına izin yoktur: durun ve not edin. Sonucu tarihiyle bu başlığın altına yazın.

**Yalnızca gerçek numarayla doğrulanabilenler:**

- Bağlanma: Meta'nın Türkiye numaralarını kabul etmesi; pencerenin v4 yapılandırmasıyla bu yolu açması ve yalnızca `waba_id` bildirmesi; `/register` olmadan mesaj gönderilebilmesi; saniyede 20 mesaj sınırı.
- Aktarım istekleri: abonelikten hemen sonra, `is_on_biz_app` henüz bilinmezken de kabul edilmeleri; ikinci isteğin `2593107` döndürüp yeni bir şey başlatmaması.
- Webhook'ların gerçek biçimi; mesajların ve geçmiş parçalarının sırası; geçmişi olmayan numarada Meta'nın bir şey gönderip göndermediği (Meta'nın belgesi göndermeyeceğini söyler; kart o zaman istek süresi dolunca "telefondan bir şey gelmedi" der); sonradan gelen dosyaların yer tutucunun mesaj kimliğini kullanması; 180 günlük gerçek bir aktarımın süresi ve yükü.
- Telefondan yazılan mesajlar: teslim durumlarının gelip gelmediği; API'den gönderilen mesajın ayrıca `smb_message_echoes` ile gelmemesi; bağlanmadan önceki bir mesajın gerçekten 24 saatlik pencere açmaması.
- Panelde söylenenler: ilerleme yüzdesinin ve "paylaşılmadı" durumunun gerçek aktarımda doğru görünmesi; düzenlenen ve silinen mesajlar; "WhatsApp'ta açın" yer tutucularının telefonda karşılığının olması; bağlı cihazların çıkarılıp yeniden bağlanabilmesi; telefondaki menü yolu (Ayarlar → Hesap → Business Platform); uygulama 14 gün açılmayınca bağlantının kesilmesi.

### Nasıl çalışır

**Açma** (yalnızca platform yöneticisi; platform denetim kaydına yazılır):

1. Meta App Dashboard → WhatsApp → Configuration → Webhook'ta `account_update`, `history`, `smb_app_state_sync` ve `smb_message_echoes` alanlarına abone olun.
2. admin.<domain> → **Meta Tech Provider** → **Test et**: "Telefonda kalan numaralar" satırı Tamam olmalı.
3. Aynı sayfada **Telefonda kalan numaralar (coexistence)**: kapsam "Seçili çalışma alanları" kalsın, deneme çalışma alanının kimliğini yazıp kaydedin, sonra anahtarı açın. Çalışma alanı seçilmezse anahtar açık olsa da kimse görmez.

**Akış:** firma "Hem telefonda hem Messora'da"yı seçer ve veri koruma onayını işaretler (zaman ve kullanıcı `meta_onboardings.kvkk_confirmed_at/_by`'da; onaysız istek 422). Adımlar `exchange → claim → subscribe → sync_contacts → sync_history → finish`; numara `/register` ile **kaydedilmez**. Meta penceresi numarayı bildirmez: WABA'da tek numara varsa o, yeniden bağlamada hesabın kayıtlı numarası alınır; birden çoksa `phone_ambiguous`. Bitmemiş bir bağlantının yerine yapılan yeni kayıt yeni bir satırdır: kendi onayı, numarası ve 24 saati vardır; eskisinin bekleyen istekleri ve yoldaki verileri sürer. Araya yanlışlıkla giren olağan bir kayıt da bunu bozmaz: WABA'nın aboneliği, yönlendirmesi ve hesabı, numaranın bir kaydı tamamlanana ya da bir kişi iptal edene kadar kalır. İptal yoldaki veriyi kaybettirecekse API `cancel_loses_data: true` döner ve panel önce sorar.

**Telefondaki numara yanlış yoldan bağlanamaz:** olağan bağlantıda Meta numaranın uygulamada olduğunu söylerse (`is_on_biz_app`) hesap ayrılmadan `coexistence_required` ile durulur. Numara, `/register` öncesinde bir kez daha okunur; okunamazsa `number_check_failed` (yeniden denenebilir), kayıt yapılmaz.

**Uygulamadan ayrılan numara:** daha önce bu yolla bağlanmış bir numara olağan yolla bağlanırken Meta `is_on_biz_app: false` ve `platform_type: CLOUD_API` derse işaret ve hız sınırı kalkar, numara kaydedilir. Meta net yanıt vermezse `left_app_unconfirmed`: kişi numaranın artık uygulamada kullanılmadığını onaylar (`left_app_confirmed_at/_by`), sonra devam edilir.

**Aktarım istekleri:** Meta her isteği numara başına bir kez ve 24 saat içinde kabul eder. Deneme çağrıdan önce, Meta'nın `request_id`'si sonra saklanır. Yanıtı kaybolan istek yinelenir: Meta kabul etmişse `2593107` döner ve iş tamam sayılır; Messora hiç istememişken dönen `2593107` verinin başka bir bağlantıyla istendiği anlamına gelir (`requested_elsewhere`, panel ne yapılacağını söyler). Numara daha önce bağlanmışken alınan veri yeniden istenmez (`transferred_earlier`). Tek istisna, işletmenin paylaşmayı reddettiği geçmiştir (aktarım `declined` bitmiştir): Meta bu durumda numarayı ayırıp yeniden bağlamayı söyler, bu yüzden numaranın bundan sonra başlayan yeni bağlantısı geçmişi bir kez daha ister, rehberi istemez. Meta buna `2593107` derse `requested_elsewhere` gösterilir. `2593108` sürenin dolduğu anlamına gelir. Başarısız istekleri `channels:smb_sync_watchdog` beş dakikada bir yineler, süre dolunca kanal yöneticilerine `channel.sync_failed` bildirimi gider. Bu, son adımları bitmemiş (başarısız ya da süreci ölmüş) bağlantılar için de geçerlidir; süreci ölen bağlantı, iki istek de kabul edilmiş olsa bile, tamamlanır. Geçmiş rehberi bekler; rehber hep reddedilirse son üç saatte geçmiş yine de istenir (Meta'nın belgesi sırayı verir, rehberin başarılı olmasını şart koşmaz). Gelen veriler (nasıl işlendikleri: [WHATSAPP.md](WHATSAPP.md) "Phone app data") işlenene kadar `coexistence_events` tablosunda ham saklanır; yalnızca bu yolla bağlı numaralar ve bu yolla bağlantısı süren numaralar için (numarası henüz bilinmeyen bağlantıda WABA'nın bütün numaraları), gerisi sayılıp atılır.

**Yerine yenisi yapılan bağlantılar:** saklı token, iki istek de kabul edilince ve WABA aboneliğini geri almak için artık gerekmeyince silinir. Satırın kendisi oluşturulduktan **8 gün** sonra kapanır: istekler 24 saat içinde yapılır, Meta teslim edemediği webhook'u 7 gün boyunca yineler; o zamana kadar geç gelen geçmiş parçaları da alınır. Temizliği `channels:smb_sync_watchdog` yapar, yöntem kapalıyken de.

**Hız:** bu numaralarda sınır saniyede 20 mesajdır (`phone_numbers.throughput_cap_mps`); Meta'dan okunan hız bunu değiştirmez. Aynı WABA'nın telefondaki uygulamada olan öteki numaralarında da (`is_on_biz_app`) aynı sınır uygulanır; bu yolla bağlanmadıkça `coexistence` işaretini almazlar.

**Kapatma:** yeni bağlantılar durur; daha önce bu yolla bağlanmış bir numara kendi hesabından yeniden bağlanabilir (veri koruma onayı yine gerekir); bağlı numaralar çalışmaya, bekleyen aktarım istekleri yinelenmeye devam eder. Numara panelden Meta'dan tamamen ayrılamaz: telefondaki uygulamada Ayarlar → Hesap → Business Platform'dan kesilir.

**Panelde:** Kanallar sayfasındaki "Telefonda da kullanılan numaralar" kartı rehberin ve geçmişin durumunu gösterir (`coexistence_sync` ve `history_import`, `GET /channels/phone-numbers`); geçmiş gelirken sayfa 5 saniyede bir, ilk parça beklenirken 30 saniyede bir yenilenir; her şey bitince, on dakika değişiklik olmayınca ya da istek süresi (`coexistence_sync.until`) geçince durur. Süre geçtiği halde hiçbir parça gelmediyse kart "telefondan bir şey gelmedi" der; sonradan gelen parça yine işlenir ve gösterilir. Gelen kutusundaki işaretler: [WHATSAPP.md](WHATSAPP.md) "Phone app data".

**Yarım kalan bağlantıyı kapatmak:** platform yöneticisinin **Vazgeçildi olarak işaretle**'si firmanın iptaliyle aynıdır. Telefondan gelmekte olan kişi ve sohbetler kaybolacaksa ayrıntı sayfası (`cancel_loses_data`) ve onay penceresi (açılırken durumu yeniden okur) bunu söyler; numara için yeniden istenemezler. Bağlantının tamamlanması isteniyorsa kapatmak yerine **Hatalı adımdan yeniden dene**'yi kullanın.

**Meta'nın numarada değiştirdikleri** (karttaki yardımın kaynağı: [Meta, onboarding business app users](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users), 2026-12-15'te okundu): bağlı cihazların hepsi çıkarılır, sonra yeniden bağlanır; Windows için WhatsApp ve Wear OS desteklenmez; grup sohbetleri eşitlenmez, aramalar desteklenmez; birebir sohbetlerde süreli mesaj, tek seferlik görüntüleme ve canlı konum kapanır; toplu mesaj listeleri yalnızca okunur; dosyalar son 14 gün için gelir. Aktarım sürerken uygulamanın açık tutulmasını Meta önerir (aynı sayfa, "Step 3: Surface Embedded Signup to customers"). Meta "uygulamayı şu sıklıkta açın" demez, ama telefon yaklaşık 14 gün kullanılmazsa bağlantıyı `PRIMARY_INACTIVITY` ile keser. Geçmişi paylaşmayan firmanın (`2593109`) yeniden istemesi için Meta bağlantıyı telefondan kesip kaydı baştan yapmayı ister; Messora yeni bağlantıda geçmişi bir kez daha ister (yukarıda "Aktarım istekleri") ve karttaki "telefonda paylaşılmadı" açıklaması bu yolu söyler. Geçmişin gerçekten geldiği gerçek bir numarayla doğrulanmadı.

## Riskler ve bilinen sınırlar

- **JS SDK alan adları:** Facebook Login for Business "Allowed domains" joker alt alan adını kabul etmezse her firma alan adının eklenmesi gerekir; çok firmalı kurulumda bu bir operasyon yükü. Alternatif: Embedded Signup'ı tek bir adresten (ör. `app.messora.tech/connect-meta`) açıp sonucu firmaya aktarmak (sonraki iş).
- **Business token ömrü:** Embedded Signup'ın business integration token'ı Meta'nın politikasına göre süreli olabilir; token sağlığı (`debug_token`) her gün kontrol edilir, süresi yaklaşınca sahipler uyarılır ve firma "Meta ile yeniden bağlan" der.
- **Coexistence** (telefonda kalan numaralar) kapalı gelir (8. bölüm). Meta'nın Türkiye numaralarına izin verip vermediği belgelenmemiştir; izin yoksa Meta penceresi `3441042` döner ve panel bunu açıklar.
- **Sayaç:** bilinmeyen WABA'ya gelen olaylar süreç başına sayılır (`unrouted_entries`, platform API'si) ve loglanır; kalıcı değil.
- Anahtar platform genelidir; plan ya da firma bazında yöntem izni WP8'le gelecek.

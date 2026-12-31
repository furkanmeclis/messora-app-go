import type { Messages } from '../en';

const errors: Messages['errors'] = {
    ENTRY_NOT_RETRYABLE: 'Bu kayıt yeniden denenemez.',
    WORKSPACE_ADDRESS_MISSING:
        'Çalışma alanının adresi yok; bağlantı kurulamadı.',
    ACCOUNT_DELETION_OPEN: 'Hesabınız zaten silinmek üzere planlandı.',
    LAST_PLATFORM_ADMIN: 'Platformda en az bir etkin yönetici olmalı.',
    PLATFORM_ADMIN:
        'Platform yöneticileri kendi hesaplarını silemez. Önce yönetici erişimini kaldırın.',
    MEMBER_UNAVAILABLE:
        'Seçilen üye artık sahip olamıyor. Sayfayı yenileyip yeniden seçin.',
    ACCOUNT_DISABLED: 'Bu hesap devre dışı.',
    ACCOUNT_EXISTS: 'Bu WhatsApp hesabı zaten bağlı.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Bu hesabın hâlâ kampanyaları var. Önce onları silin veya taşıyın.',
    ACCOUNT_HAS_MESSAGES: 'Bu hesabın mesaj geçmişi var, kaldırılamaz.',
    ACCOUNT_LOCKED: 'Çok fazla başarısız deneme. Daha sonra tekrar deneyin.',
    API_KEY_INVALID: 'API anahtarı geçersiz.',
    CAMPAIGN_ACTIVE: 'Kampanya çalışıyor. Önce duraklatın.',
    CAMPAIGN_APPROVED:
        'Kampanya zaten zamanlanmış ya da başlatılmış. Değiştirmek için kampanya başlatma yetkisi gerekir.',
    CAMPAIGN_CHANGED:
        'Siz bakarken başka biri bu kampanyayı değiştirdi. Sayfayı yenileyip yeni halini kontrol edin; hiçbir şey gönderilmedi.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta şablonun kategorisini değiştirdi. Yeni kategoriyi ve tahmini maliyeti kontrol edip yeniden onaylayın; hiçbir şey gönderilmedi.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Şablonun kategorisi şu anda Meta’dan okunamıyor, bu yüzden gönderim başlatılmadı. Biraz sonra yeniden deneyin.',
    CAMPAIGN_STARTED: 'Kampanya zaten başladı.',
    CAPTCHA_FAILED: 'İnsan olduğunuzu doğrulayamadık. Lütfen tekrar deneyin.',
    CHANNEL_FORBIDDEN: 'Bu kanalı kullanamazsınız.',
    CONFLICT:
        'Bu işlem mevcut durumla çakışıyor. Sayfayı yenileyip tekrar deneyin.',
    CONTACT_EXISTS: 'Bu telefon numarasına sahip bir kişi zaten var.',
    CONTACT_IN_TRASH:
        'Bu telefon numarası silinmiş bir kişiye ait. Önce o kişiyi çöp kutusundan geri yükleyin ya da kalıcı olarak silin.',
    AUTO_REPLIES_OFF: 'Bu numarada otomatik yanıt tanıma kapalı.',
    NOT_AN_AUTO_REPLY:
        'Bu mesaj otomatik yanıt olamaz: düğme ve liste cevapları, tepkiler, medya, alıntılı cevaplar ve abonelikten çıkışlar hiçbir zaman otomatik sayılmaz.',
    AUTO_REPLIES_NOT_APPLIED:
        'Otomatik yanıtlar şu an kampanya cevabı sayılıyor. Önce bu etkiyi açın.',
    NOT_WAITING: 'Bu konuşmada yanıt bekleyen kimse yok.',
    CONTACT_NOT_REACHABLE:
        'Bu kişi telefon numarasını gizliyor ve bu WhatsApp numarasından ona henüz ulaşılamıyor. Bu numaraya yazmasını bekleyin ya da yazdığı numaradan gönderin.',
    CREDIT_EXPIRY_REQUIRED:
        'Krediler için ileri bir son kullanma tarihi gerekli.',
    DATA_REQUEST_OPEN: 'Bu türden açık bir veri talebiniz zaten var.',
    DELIVERY_IN_PROGRESS: 'Bir gönderim sürüyor. Birazdan tekrar deneyin.',
    EMAIL_NOT_CONFIGURED: 'E-posta yapılandırılmamış.',
    FORBIDDEN: 'Bunu yapma yetkiniz yok.',
    GROUP_EXISTS: 'Bu adda bir grup zaten var.',
    IDEMPOTENCY_IN_PROGRESS: 'Aynı istek hâlâ işleniyor.',
    IDEMPOTENCY_KEY_REUSED: 'Bu istek daha önce farklı içerikle gönderildi.',
    IMPORT_FINISHED: 'Bu içe aktarma zaten tamamlandı.',
    IMPORT_STARTED: 'Bu içe aktarma zaten başladı.',
    INSUFFICIENT_CREDITS: 'Müşterinin yeterli kredisi yok.',
    INSUFFICIENT_ROLE: 'Rolünüz buna izin vermiyor.',
    INTERNAL_ERROR: 'Sunucuda bir sorun oluştu. Tekrar deneyin.',
    INVALID_CREDENTIALS: 'E-posta adresi veya şifre hatalı.',
    INVALID_TRANSITION: 'Bu işlem mevcut durumda yapılamaz.',
    INVITATION_EXISTS: 'Bu kişinin bekleyen bir daveti zaten var.',
    INVITATION_INVALID: 'Bu davet geçersiz veya süresi dolmuş.',
    LAST_OWNER: 'Çalışma alanında en az bir sahip olmalı.',
    MAIL_UNAVAILABLE: 'E-posta ayarlarına şu an erişilemiyor.',
    MEDIA_NOT_STORED: 'Bu dosya artık saklanmıyor.',
    META_DRY_RUN: "Bu sunucuda Meta'ya istekler kapalı (deneme modu).",
    META_UNREACHABLE: "Meta'ya ulaşılamadı. Tekrar deneyin.",
    METHOD_NOT_ALLOWED: 'Bu işlem desteklenmiyor.',
    MFA_ALREADY_ENABLED: 'İki adımlı doğrulama zaten açık.',
    EMAIL_CODE_INVALID: 'Kod hatalı. E-postadaki son kodu girin.',
    EMAIL_CODE_EXPIRED: 'Kodun süresi doldu. Yeni bir kod isteyin.',
    EMAIL_SIGN_IN_EXPIRED: 'Giriş denemesi sona erdi. Yeniden giriş yapın.',
    EMAIL_CODE_COOLDOWN:
        'Az önce bir kod gönderdik. Yenisini istemeden önce biraz bekleyin.',
    EMAIL_CODE_LIMIT:
        'Çok fazla kod istendi. Daha sonra yeniden deneyin ya da başka bir yöntemle giriş yapın.',
    SIGN_IN_TO_CONTINUE: 'Firmaya katıldınız. Devam etmek için giriş yapın.',
    UPDATE_REQUIRED: 'Bu cihazda giriş yapmak için uygulamayı güncelleyin.',
    MFA_EXPIRED: 'Giriş adımının süresi doldu. Yeniden giriş yapın.',
    MFA_INVALID: 'Kod hatalı veya süresi dolmuş.',
    MFA_NOT_ENABLED: 'İki adımlı doğrulama açık değil.',
    MFA_NOT_STARTED: 'Önce iki adımlı doğrulama kurulumunu başlatın.',
    MFA_REQUIRED_BY_POLICY: 'Rolünüz iki adımlı doğrulamayı zorunlu kılıyor.',
    MFA_SETUP_REQUIRED: 'Devam etmek için iki adımlı doğrulamayı kurun.',
    ASSET_IN_USE:
        'Bu dosya hâlâ kampanya, otomasyon ya da tekliflerde kullanılıyor.',
    LIBRARY_ASSET_DELETED: 'Bu mesajın kütüphane dosyası silinmiş.',
    NOT_FOUND: 'Bulunamadı. Silinmiş olabilir.',
    NO_PHONE_NUMBER: 'Önce bir WhatsApp numarası bağlayın.',
    NUMBER_OWNED_ELSEWHERE: 'Bu numara başka bir hesaba ait.',
    OWNER_ONLY: 'Bunu yalnızca sistem sahibi yapabilir.',
    PAYLOAD_TOO_LARGE: 'Dosya veya istek çok büyük.',
    SOURCE_MAP_TOO_LARGE: 'Kaynak haritası çok büyük (en fazla 64 MB).',
    PARTNER_APPLICATION_DECIDED:
        'Bu başvuru için zaten karar verildi. Sayfayı yenileyin.',
    PARTNER_CUSTOMER_SUSPENDED: 'Bu müşteri askıya alındı; mesaj gönderemez.',
    PARTNER_DAILY_LIMIT:
        'Bu müşteri günlük mesaj sınırına ulaştı. Yarın tekrar deneyin.',
    PARTNER_NOT_ENABLED: 'Sağlayıcı programı bu çalışma alanında etkin değil.',
    PARTNER_RESERVATION_SETTLED:
        'Bu krediler zaten tahsil edildi ya da iade edildi.',
    PLATFORM_ADMIN_ACCOUNT_DISABLED: 'Bu hesap devre dışı. Önce etkinleştirin.',
    PLATFORM_ADMIN_EXISTS: 'Bu hesap zaten platform yöneticisi.',
    PLATFORM_ADMIN_NO_ACCOUNT:
        'Bu adresi kullanan bir hesap yok. Kişi önce kayıt olur, sonra onu buradan eklersiniz.',
    CONTACT_OPTED_OUT:
        'Bu kişi bu tür mesajları almak istemediğini bildirdi; mesaj gönderilemez.',
    MARKETING_STOPPED:
        'Müşteri, işletmenizin pazarlama mesajlarını WhatsApp’ta durdurdu.',
    CONTACT_UNDELIVERABLE:
        'Meta bu numaraya mesaj iletemedi. Müşteri yeniden yazana kadar mesaj gönderilmez.',
    OPT_OUT_REQUESTED:
        'Müşteri mesaj almak istemediğini yazdı. Önce bu isteği onaylayın ya da kaldırın.',
    CONSENT_UNKNOWN:
        'Bu kişinin pazarlama izni bilinmiyor. Pazarlama mesajları yalnızca izni kayıtlı kişilere gider; izni bilinmeyenler ancak özellikle dahil edilirse ve izin ayarları buna izin verirse alır.',
    CAMPAIGN_TEST_LIMIT:
        'Saatte en çok 20 test mesajı gönderebilirsiniz. Daha sonra yeniden deneyin.',
    BLOCKED_BY_CONSENT:
        'Kişinin izin durumu bu mesajın gönderilmesine izin vermiyor.',
    RATE_LIMITED: 'Çok fazla istek. Biraz bekleyip tekrar deneyin.',
    RECIPIENT_OPTED_OUT: 'Alıcı bu müşterinin mesajlarını almayı reddetti.',
    REAUTH_REQUIRED: 'Devam etmek için şifrenizi doğrulayın.',
    RESET_TOKEN_INVALID: 'Bu sıfırlama bağlantısı geçersiz veya süresi dolmuş.',
    SCOPE_NOT_ALLOWED: 'Bu API anahtarı kapsamına izin verilmiyor.',
    SEGMENT_EXISTS: 'Bu adda bir segment zaten var.',
    SELF_MODIFICATION: 'Kendi rolünüzü veya durumunuzu değiştiremezsiniz.',
    SERVICE_UNAVAILABLE: 'Servis geçici olarak kullanılamıyor.',
    SESSION_INVALID: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
    SETTING_MANAGED_BY_ENV: 'Bu ayar bir ortam değişkeniyle yönetiliyor.',
    SETUP_COMPLETE: 'Kurulum zaten tamamlandı.',
    SETUP_TOKEN_INVALID: 'Kurulum anahtarı geçersiz veya süresi dolmuş.',
    SMTP_MANAGED_BY_ENV: 'E-posta ortam değişkenleriyle yapılandırılmış.',
    LABEL_LIMIT: 'Bir çalışma alanında en çok 500 kampanya etiketi olabilir.',
    LABEL_EXISTS: 'Bu adda başka bir etiket var.',
    COMPARE_TOO_SLOW:
        'Bu karşılaştırma çok uzun sürüyor. Biraz sonra yeniden deneyin ya da daha az kampanya veya daha kısa bir dönem seçin.',
    COMPARE_TOO_LARGE:
        'Bu etiketleri 500’den çok kampanya taşıyor. Daha kısa bir dönem seçin.',
    COMPARE_EMPTY: 'Seçilen kampanyaların hiçbiri henüz başlamadı.',
    TAG_EXISTS: 'Bu adda bir etiket zaten var.',
    UNAUTHORIZED: 'Devam etmek için giriş yapın.',
    USER_EXISTS: 'Bu e-posta adresine sahip bir kullanıcı zaten var.',
    EMAIL_TAKEN: 'Bu e-posta adresiyle bir hesap zaten var. Giriş yapın.',
    SLUG_TAKEN: 'Bu panel adresi kullanımda.',
    SLUG_RESERVED: 'Bu panel adresi ayrılmış. Başka bir adres deneyin.',
    SIGNUP_DISABLED: 'Kayıtlar şu anda kapalı.',
    VERIFICATION_TOKEN_EXPIRED: 'Bu doğrulama bağlantısının süresi dolmuş.',
    VERIFICATION_TOKEN_INVALID:
        'Bu doğrulama bağlantısı geçersiz ya da daha önce kullanılmış.',
    EMAIL_ALREADY_VERIFIED: 'Bu e-posta adresi zaten doğrulanmış.',
    VALIDATION_ERROR: 'Girilen bilgileri kontrol edin: {detail}',
    WEBHOOK_LIMIT: 'Webhook sınırına ulaşıldı.',
    PLAN_LIMIT_REACHED: 'Planınızın sınırına ulaşıldı.',
    FEATURE_NOT_IN_PLAN: 'Bu özellik planınızda yok.',
    PLAN_UNAVAILABLE:
        'Çalışma alanının planı şu anda okunamıyor. Biraz sonra tekrar deneyin.',
    TEMPLATE_NEEDS_PHONE:
        'Tek kullanımlık kod şablonları yalnızca telefon numarasına gönderilebilir; bu kişi numarasını gizliyor. Başka türde bir şablon kullanın.',
    TENANT_HOST_NOT_IN_PLAN:
        'Bu adres Kurumsal plandaki çalışma alanları içindir. Ortak adresi kullanın.',
    QUOTA_EXCEEDED: 'Çalışma alanının aylık API kotası doldu.',
    AI_UNAVAILABLE: 'AI bu konuşmada kullanılamıyor: {detail}',
    DRAFT_DECIDED: 'Bu taslak için zaten karar verildi.',
    AI_DISABLED:
        'Yapay zekâ firma genelinde kapalı. Ayarlar → Yapay zekâ bölümünden açın.',
    AI_NOT_CONFIGURED:
        'Messora AI şu anda yanıt veremiyor. Daha sonra yeniden deneyin; sürerse desteğe yazın.',
    AI_RATE_LIMITED:
        'Yapay zekâ sağlayıcısı istekleri sınırlıyor. Biraz sonra tekrar deneyin.',
    AI_QUOTA_EXCEEDED:
        'Yapay zekâ sağlayıcı hesabında kredi yok veya harcama sınırına ulaşıldı.',
    AI_AUTH_FAILED: 'Yapay zekâ sağlayıcısı API anahtarını reddetti.',
    AI_PROVIDER_UNAVAILABLE:
        'Yapay zekâ sağlayıcısına ulaşılamıyor veya aşırı yüklü. Biraz sonra tekrar deneyin.',
    AI_BAD_REQUEST: 'Yapay zekâ sağlayıcısı isteği reddetti: {detail}',
    AI_REFUSED: 'Model yanıt vermeyi reddetti.',
    AI_INVALID_OUTPUT: 'Modelin yanıtı beklenen biçime uymadı.',
    AI_PROVIDER_ERROR: 'Yapay zekâ sağlayıcısı isteği başarısız: {detail}',
    NETWORK: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.',
    TECH_PROVIDER_DISABLED:
        "Messora'nın Meta uygulaması üzerinden bağlanma kullanılamıyor.",
    OWN_META_APP_DISABLED:
        'WhatsApp hesapları Messora üzerinden bağlanır; Meta ile bağlan’ı kullanın.',
    AI_SETTINGS_NOT_EDITOR:
        'Yapay zekâ ayarlarını yalnızca sahip ve seçtiği kişiler değiştirebilir.',
    AI_SETTINGS_OWNER_ONLY:
        'Bu ayarları kimlerin değiştirebileceğini yalnızca sahip seçer.',
    ONBOARDING_RUNNING: 'Bu hesap zaten bağlanıyor; biraz bekleyin.',
    ONBOARDING_FINISHED: 'Bu bağlantı tamamlandı; yeni bir bağlantı başlatın.',
    TECH_PROVIDER_OFF: 'Önce Tech Provider ayarlarını tamamlayıp açın.',
    SYSTEM_TOKEN_MISSING:
        'Tech Provider ayarlarında sistem kullanıcısı anahtarı kayıtlı değil.',
    SYSTEM_TOKEN_INVALID:
        'Meta sistem kullanıcısı anahtarını kabul etmiyor: geçersiz, başka bir uygulamaya ait ya da whatsapp_business_management ve whatsapp_business_messaging izinlerinden biri eksik.',
    SYSTEM_TOKEN_IN_USE:
        'Bağlı WhatsApp hesapları bu anahtarı kullanıyor. Yenisiyle değiştirin ya da önce o hesapların bağlantısını kesin.',
    WABA_NOT_REACHABLE:
        'Sistem kullanıcısının bu WhatsApp hesabına erişimi yok. Hesabı Meta Business Ayarları’nda sistem kullanıcısına atayın.',
    PHONE_NOT_IN_WABA: 'Bu numara seçilen WhatsApp hesabına ait değil.',
    WABA_IN_USE: 'Bu WhatsApp hesabı başka bir çalışma alanına bağlı.',
    NUMBER_IN_USE: 'Bu hesabın bir numarası başka bir çalışma alanına bağlı.',
    WABA_CONNECTED_OWN_APP:
        'Bu WhatsApp hesabı firmanın kendi Meta uygulamasıyla bağlı; önce o hesabı kapatın.',
    NUMBER_ALREADY_CONNECTED: 'Bu numara bu firmaya zaten bağlı.',
    TAKEOVER_CONFIRMATION_REQUIRED:
        'Numara şu an başka yerde kullanılıyor. Messora’ya geçeceğini onaylayın.',
    NUMBER_MANAGED_BY_MESSORA:
        'Bu numarayı sizin için Messora bağladı; Meta penceresine gerek yok.',
    NOT_MANAGED_BY_MESSORA: 'Bu hesabı Meta ile yeniden bağlayın.',
    MANAGED_BY_MESSORA:
        "Bu hesap Messora'nın Meta uygulamasıyla bağlı; bilgilerini Messora yönetir.",
    TECH_PROVIDER_DISCONNECTED:
        'Bu hesabın Messora bağlantısı kesildi; Meta ile yeniden bağlayın.',
    WABA_CONNECTED_TECH_PROVIDER:
        "Bu WhatsApp Business hesabı Messora'nın Meta uygulamasıyla bağlı; önce oradan bağlantıyı kesin.",
    NOT_TECH_PROVIDER: 'Bu hesap kendi Meta uygulamanızla bağlı.',
    PLATFORM_WRITE_DENIED:
        "Messora'nın Tech Provider ayarlarını yalnızca platform yöneticisi değiştirebilir.",
    PLAN_REQUEST_OPEN: 'Açık bir plan değişikliği talebiniz zaten var.',
    AI_CREDITS_EXHAUSTED: 'Bu ayın AI kredisi bitti.',
    SUBSCRIPTION_ENDING:
        'Abonelik iptal edildi. Plan değiştirmek için önce iptali geri alın.',
    CONTRACT_CONSENT_REQUIRED:
        'Önce ön bilgilendirme formunu ve mesafeli satış sözleşmesini okuyup onaylayın.',
    CONTRACT_TEXT_CHANGED:
        'Sözleşmeler size gösterildikten sonra değişti. Lütfen yeniden okuyup onaylayın.',
    CONTRACT_CONSENT_PERSON_ONLY:
        'Sözleşmeleri yalnızca panelde oturum açmış bir şirket üyesi onaylayıp sipariş verebilir.',
    SUBSCRIPTION_OWNER_ONLY:
        'Aboneliği yalnızca çalışma alanının sahibi iptal edebilir veya iptali geri alabilir.',
    SUBSCRIPTION_NOT_RUNNING: 'İptal edilecek etkin bir abonelik yok.',
    SUBSCRIPTION_NOT_ENDING: 'Geri alınacak bir iptal yok.',
    CARD_CHARGE_RUNNING:
        'Şu anda bir kart ödemesi işleniyor. Birkaç dakika sonra yeniden deneyin.',
    CONTACT_EXPORT_OPEN: 'Bu kişinin verileri zaten hazırlanıyor.',
    TWO_FACTOR_RESET_NOT_ALLOWED:
        'İki adımlı doğrulamayı sıfırlama izniniz yok.',
    MFA_CODE_REQUIRED:
        'Doğrulama uygulamanızdaki kodu ya da bir kurtarma kodunu girin.',
    PASSWORD_SIGN_IN_REQUIRED:
        'İki adımlı doğrulamayı yeniden kurmak için önce şifrenizle giriş yapın.',
    TWO_FACTOR_RESET_NEW_ADDRESS:
        'Hesabın e-posta adresi son 14 gün içinde değişti; iki adımlı doğrulama şu anda sıfırlanamaz.',
    TWO_FACTOR_RESET_MAIL_FAILED:
        'İki adımlı doğrulama sıfırlandı ancak e-posta gönderilemedi. Yeni şifre isteyerek bağlantıyı yeniden gönderin.',
    TWO_FACTOR_RESET_ADMIN:
        'Platform yöneticilerinin iki adımlı doğrulaması buradan sıfırlanamaz.',
    NO_ACTIVE_WORKSPACE:
        'Kişinin giriş yapabileceği etkin bir çalışma alanı yok.',
    SUBSCRIPTION_READ_ONLY:
        'Çalışma alanı abonelik ödenene kadar salt okunur: görüntüleme ve dışa aktarma çalışır, gönderim ve yeni kayıt oluşturma çalışmaz.',
    TRY_RATE_REQUIRED:
        'TL fiyatlar şu anda hesaplanamıyor. Lütfen biraz sonra yeniden deneyin.',
    TRY_RATE_IN_EFFECT:
        'Bu kur yürürlüğe girdiği için değiştirilemez ya da silinemez. Bunun yerine yeni bir kur girin.',
    TCMB_RATE_MISSING:
        'Henüz kayıtlı TCMB bülteni yok. Kuru elle girin ya da önce TCMB kurlarını çekin.',
    REGION_LOCKED:
        'Bölge faturalandırmayı belirler ve bu firmanın fatura belgeleri var; değiştirmek için Messora desteğine yazın.',
    BILLING_COUNTRY_MISMATCH:
        'Fatura ülkesi firmanın bölgesi olmalı. Önce Ayarlar › Dil ve saat bölümünden bölgeyi değiştirin.',
    BILLING_PROFILE_REQUIRED: 'Önce fatura bilgilerini girin.',
    CURRENCY_MISMATCH:
        'Havale ile proforma farklı para birimlerinde. Havaleyi firmayla eşleştirin; tutar kendi para biriminde alacak olarak kaydedilir.',
    NO_TRY_CREDIT: 'Bu firmanın TL alacağı yok.',
    TAX_RATE_OVERLAP:
        'Bu tarihlerin bir kısmında aynı ülke için ya da varsayılan olarak başka bir oran geçerli. Önce o oranı sonlandırın.',
    TAX_RATE_REQUIRED:
        'Geçerli bir vergi oranı yok. Satış yapılabilmesi için geçerli bir varsayılan oran olmalı.',
    BILLING_NOT_CONFIGURED: 'Ödeme altyapısı henüz hazır değil.',
    PLAN_NOT_SELF_SERVE:
        'Bu plan teklifle fiyatlandırılır; Messora’dan teklif isteyin.',
    RENEWAL_DUE: 'Önce açık yenilemeyi ödeyin; plan sonra değiştirilebilir.',
    CODE_NOT_FOUND: 'Böyle bir kod yok. Yazımı kontrol edin.',
    CODE_INACTIVE: 'Bu kod artık geçerli değil.',
    CODE_NOT_STARTED: 'Bu kod henüz geçerli değil.',
    CODE_EXPIRED: 'Bu kodun süresi doldu.',
    CODE_LIMIT_REACHED: 'Bu kodun kullanım hakkı doldu.',
    CODE_ALREADY_USED: 'Bu çalışma alanı bu kodu zaten kullandı.',
    CODE_NOT_APPLICABLE:
        'Bu kod burada geçerli değil (plan, ödeme dönemi, ilk satın alma veya deneme süresi kuralları).',
    CODE_NOT_STACKABLE:
        'Bu çalışma alanında zaten geçerli bir indirim var; indirimler birleştirilmez.',
    CODE_EXISTS: 'Bu kod zaten var.',
    REDEMPTION_RELEASED: 'Bu kullanım zaten serbest bırakıldı.',
    PROFORMA_OPEN:
        'Üzerinde ödeme olan açık bir proforma var; önce tamamını ödeyin.',
    PROFORMA_NOT_OPEN:
        'Yalnızca hiç ödeme yapılmamış açık bir proforma iptal edilebilir.',
    INVOICE_PDF_PENDING: 'Resmî fatura PDF’i henüz eklenmedi.',
    TRANSFER_NOT_UNMATCHED: 'Bu havale zaten eşleştirildi ya da yok sayıldı.',
    PERIOD_ENDING: 'Dönem bugün bitiyor; bir sonraki dönemin planını seçin.',
    GOOGLE_ADS_CONVERSIONS_OFF:
        'Google Ads dönüşümleri kapalı. Dosyaları indirmek için Platform ayarları → Google bölümünden açın.',
    GOOGLE_NOT_CONFIGURED:
        'Bu Google hizmeti bağlı değil; Platform ayarları → Google sayfasından ekleyin.',
    GOOGLE_KEY_INVALID: 'Hizmet hesabının anahtarı kullanılamıyor: {detail}',
    GOOGLE_AUTH_FAILED:
        'Google, hizmet hesabının anahtarını kabul etmedi. Silinmiş veya kapatılmış olabilir; yeni bir anahtar ekleyin.',
    GOOGLE_ACCESS_DENIED:
        'Hizmet hesabının oraya erişimi yok. Adresine ilgili Google ürününde erişim verin.',
    GOOGLE_API_DISABLED:
        'API, hizmet hesabının Google Cloud projesinde kapalı: {detail}',
    GOOGLE_NOT_FOUND:
        'Google bu kimliği bilmiyor veya hizmet hesabı göremiyor. Bağlantı ayarlarını kontrol edin.',
    GOOGLE_QUOTA:
        'Google’ın istek sınırına ulaşıldı. Daha sonra yeniden deneyin.',
    GOOGLE_REJECTED: 'Google isteği reddetti: {detail}',
    GOOGLE_UNAVAILABLE: 'Google yanıt vermedi. Birazdan yeniden deneyin.',
    GOOGLE_WORKSPACE_GONE:
        'Bu çalışma alanı artık yok. Kapsayıcıyı yeniden okuyun.',
    GOOGLE_TAG_EXISTS: 'Bu etiket çalışma alanında zaten var: {detail}',
    GOOGLE_CHANGES_OUTDATED:
        'Siz sayfayı açtıktan sonra çalışma alanı değişti. Yayınlamadan önce değişikliklere yeniden bakın.',
    GOOGLE_NOTHING_TO_PUBLISH: 'Çalışma alanında yayınlanacak değişiklik yok.',
    GOOGLE_TAG_CONFLICTS:
        'Çalışma alanı daha yeni bir sürümle çakışıyor. Önce çakışmaları Tag Manager’da çözün.',
    GOOGLE_COMPILER_ERROR:
        'Tag Manager kapsayıcıyı derleyemedi. Hangi etiketin hatalı olduğunu görmek için orada açın.',
    GOOGLE_VERSION_NOT_PUBLISHED:
        'Sürüm oluşturuldu ama yayınlanmadı. Tag Manager’da Sürümler altından yayınlayın. {detail}',
    ACCESS_TOKEN_EXPIRED: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
    API_UNREACHABLE: 'Messora’ya şu an ulaşılamıyor. Birazdan tekrar deneyin.',
    AI_BUDGET_EXCEEDED: 'Çalışma alanının aylık AI bütçesi doldu.',
    ASSISTANT_TOO_MANY_FILES:
        'Gönderilmeyi bekleyen çok fazla dosya var. Önce birkaçını gönderin ya da kaldırın.',
    ASSISTANT_FILE_READING: 'Bir dosya hâlâ okunuyor. Biraz bekleyin.',
    ASSISTANT_FILE_NOT_READY: 'Dosya hazır değil ya da indirme süresi doldu.',
    ASSISTANT_BUSY: 'Ora bu sohbette hâlâ yanıt veriyor.',
    ASSISTANT_NOT_CONFIGURED: 'Ora için henüz bir AI modeli seçilmedi.',
    ASSISTANT_QUESTION_CLOSED: 'Bu soru artık yanıtlanamıyor.',
    ASSISTANT_NOT_PENDING: 'Bu işlem için zaten karar verildi.',
    ASSISTANT_RATE_LIMITED:
        'Bir dakikada çok fazla soru soruldu. Biraz bekleyin.',
    ASSISTANT_SUPPORT_SESSION: 'Ora destek oturumlarında kullanılamaz.',
    BATCH_FAILED: 'Benzersiz kodlar üretilemedi. Başka bir ön ek deneyin.',
    BOOTSTRAP_COMPLETE: 'Platformun zaten bir yöneticisi var.',
    BOOTSTRAP_TOKEN_INVALID:
        'Bu bağlantı geçersiz veya süresi dolmuş. `messora admin create` ile yenisini oluşturun.',
    CALLBACK_NOT_VERIFIED: 'Bu bildirimin hash değeri eşleşmedi; işlenemez.',
    CAMPAIGN_FINISHED: 'Biten bir kampanya değiştirilemez.',
    CARD_CHECKOUT_FAILED:
        'PayTR ödeme sayfasını açmadı. Tekrar deneyin ya da havale ile ödeyin.',
    CARD_DELETE_FAILED: 'PayTR kartı silmedi. Daha sonra tekrar deneyin.',
    CARD_PAYMENTS_DISABLED: 'Kartla ödeme kullanılamıyor.',
    CARD_PAYMENT_NOT_PAID: 'Yalnızca ödenmiş bir kart ödemesi iade edilebilir.',
    CARD_REFUND_FAILED: 'PayTR iadeyi reddetti: {detail}',
    CREDITS_UNAVAILABLE: 'AI kredileri kullanılamıyor.',
    DATA_REQUEST_DECIDED: 'Talep artık karar beklemiyor.',
    DATA_REQUEST_NOT_CANCELLABLE: 'Talep artık iptal edilemez.',
    DECLARATIONS_CHANGED: 'Beyanlar değişti. Yeniden okuyun.',
    DOMAIN_NOT_VERIFIED: 'Önce alan adını doğrulayın.',
    DOMAIN_REQUIRED: 'İlk firmanın ana adresi kaldırılamaz.',
    COMPANY_ACTIVE: 'Firma etkin. Önce firmayı askıya alın.',
    PURGE_REFUSED: 'Bu kayıt kalıcı olarak silinemez.',
    DELETION_NOT_DUE:
        'Çalışma alanı yeniden etkin ya da silinme tarihi henüz gelmedi.',
    PURGE_RUNNING: 'Bu kayıt için bir silme işlemi zaten sürüyor.',
    DOMAIN_TAKEN: 'Bu alan adı zaten kullanılıyor.',
    EMAIL_CHANGE_INVALID: 'Bu onay bağlantısı geçersiz veya süresi dolmuş.',
    EMAIL_NOT_VERIFIED:
        'Önce e-posta adresinizi doğrulayın: gönderdiğimiz bağlantıyı açın ya da yenisini isteyin.',
    EXPORTS_UNAVAILABLE: 'Dışa aktarma kullanılamıyor.',
    EXPORT_NOT_READY:
        'Dışa aktarma hazır değil ya da bağlantısının süresi dolmuş.',
    EXPORT_TOO_LARGE:
        'Bu dışa aktarma doğrudan indirmek için çok büyük; rapor olarak oluşturun.',
    FEEDBACK_LISTING_EXISTS: 'Firmanız zaten müşteri listesinde.',
    FEEDBACK_NOT_PUBLISHED: 'Bu metin hiç yayınlanmadı.',
    FEEDBACK_OFF: 'Bu form şu anda sunulmuyor.',
    FEEDBACK_PERMISSION_ENDED: 'İzin geri alındı; bu metin yayınlanamaz.',
    FEEDBACK_SET_CHANGED:
        'Bu metinleri bu arada başkası değiştirdi. Sayfayı yenileyin.',
    FEEDBACK_CONVERTED: 'Bu geri bildirim zaten bir talebe dönüştürüldü.',
    HANDOFF_INVALID:
        'Bu giriş bağlantısı geçersiz veya süresi dolmuş. Yeniden giriş yapın.',
    META_API_ERROR: 'Meta isteği reddetti: {detail}',
    MOBILE_PUSH_UNAVAILABLE: 'Mobil bildirimler burada ayarlanamaz.',
    NO_BASE_DOMAIN:
        'Çalışma alanı adresleri ayarlanmamış (TENANT_BASE_DOMAIN).',
    NO_SAVED_CARD: 'Kayıtlı kart yok.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Önce şifrenizle giriş yapıp Messora e-posta adresinizi doğrulayın, sonra bu hesabı bağlayın.',
    OAUTH_ALREADY_LINKED:
        'Bu sağlayıcıdan bir hesap zaten bağlı. Önce onun bağlantısını kaldırın.',
    OAUTH_EMAIL_UNVERIFIED:
        'Sağlayıcıda bu hesabın doğrulanmış e-posta adresi yok. Önce orada doğrulayın.',
    OAUTH_FAILED: 'Sağlayıcı girişi onaylamadı. Tekrar deneyin.',
    OAUTH_IDENTITY_TAKEN: 'Bu hesap zaten başka bir Messora hesabına bağlı.',
    OAUTH_NONCE_INVALID: 'Bu giriş denemesinin süresi doldu. Baştan başlayın.',
    OAUTH_NO_ACCOUNT:
        'Bu adresle bir Messora hesabı yok. Şifrenizle giriş yapın ya da davet isteyin.',
    APPLE_NOTIFICATION_INVALID: 'Apple’ın bildirimi doğrulanamadı.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple e-posta adresinizi gizlediği için Messora, adresin ait olduğu hesabı ya da daveti bulamıyor. Davet edildiğiniz adresle giriş yapın, sonra Hesap → Güvenlik bölümünden Apple’ı bağlayın.',
    OAUTH_PROVIDER_DISABLED: 'Bu giriş yöntemi kullanılamıyor.',
    OAUTH_STATE_INVALID:
        'Bu giriş denemesinin süresi doldu ya da zaten kullanıldı. Baştan başlayın.',
    LAST_DATE_PASSED:
        'Kampanyanın son tarihi, devam edeceği zamandan önce. Önce yeniden deneme planını değiştirin.',
    OFFER_EXPIRED:
        'Teklifin süresi doldu. Süren bir teklif seçin ya da yenisini oluşturun.',
    QUICK_REPLY_SHORTCUT_TAKEN:
        'Başka bir hazır yanıt bu kısayolu zaten kullanıyor.',
    ONBOARDING_CODE_REQUIRED:
        'Kod değişimi başarısız: firma kendi panelinden Meta ile yeniden bağlanmalı.',
    channel_disconnected:
        'WhatsApp hesabının bağlantısı kesik. Önce hesabı yeniden bağlayın.',
    COEXISTENCE_DISABLED:
        'Telefondaki WhatsApp Business uygulamasında kalan bir numarayı bağlamak bu çalışma alanında henüz açık değil.',
    RECONNECT_OTHER_NUMBER:
        'Meta penceresinde bu hesaba ait olmayan bir numara seçildi. Hiçbir şey değiştirilmedi; yeniden deneyip bağlantısı kesilen numarayı seçin.',
    RECONNECT_OTHER_WABA:
        'Meta penceresinde başka bir WhatsApp Business hesabı seçildi. Hiçbir şey değiştirilmedi; yeniden deneyip aynı hesabı seçin. Diğer hesabı eklemek için Meta ile bağlan’ı kullanın.',
    OUTSIDE_SERVICE_WINDOW:
        'Müşteri son 24 saatte bu numaraya yazmadı; yalnızca onaylı şablonlar gönderilebilir.',
    PARTNERS_UNAVAILABLE: 'Onaylama kullanılamıyor.',
    PASSKEYS_UNAVAILABLE:
        'Passkey bu adreste kullanılamıyor. Şifrenizle giriş yapın.',
    PASSKEY_EXISTS: 'Bu passkey zaten kayıtlı.',
    PASSKEY_INVALID:
        'Bu passkey doğrulanamadı. Tekrar deneyin ya da şifrenizle giriş yapın.',
    PASSKEY_LIMIT: 'Passkey sınırına ulaştınız. Önce birini kaldırın.',
    PASSWORD_RESET_REQUIRED:
        'Devam etmek için “Şifremi unuttum” ile yeni bir şifre belirleyin.',
    PAYTR_UNAVAILABLE: 'PayTR yanıt vermedi. Daha sonra tekrar deneyin.',
    PLAN_EXISTS: 'Bu anahtara sahip bir plan zaten var.',
    TEMPLATE_EXISTS: 'Bu adda bir şablon zaten var.',
    TEMPLATE_NOT_EDITABLE:
        'Yalnızca onaylı, reddedilmiş ve duraklatılmış şablonlar düzenlenebilir.',
    TEMPLATE_IN_CAMPAIGN:
        'Bu şablonu planlanmış, süren ya da duraklatılmış bir kampanya kullanıyor.',
    TEMPLATE_EDIT_LIMIT:
        'Meta, onaylı bir şablonun 24 saatte bir, 30 günde 10 kez düzenlenmesine izin verir.',
    TEMPLATE_TAG_EXISTS: 'Bu adda başka bir şablon etiketi var.',
    TOO_MANY_TAGS: 'Önce bazı şablon etiketlerini silin (en fazla 200).',
    PRICE_CHECK_CHANGED:
        'Sayfayı açtığınızdan beri bu fiyat değişti. Yeniden bakın.',
    PRICE_HELD: 'Bu fiyat olağan dışı; ayrıca onaylamanız gerekir.',
    PLAN_REQUEST_CLOSED: 'Talep zaten kapatıldı.',
    PROVIDER_EXISTS:
        'Messora’nın bu sağlayıcı için zaten bir anahtarı var; onu düzenleyin.',
    REFERRAL_DECIDED:
        'Bu davet için zaten karar verildi; sayılan bir daveti geri alabilirsiniz.',
    REFERRAL_NOT_IN_REVIEW:
        'Yalnızca inceleme bekleyen bir davet onaylanabilir.',
    REFERRAL_NOT_QUALIFIED: 'Yalnızca sayılan bir davet geri alınabilir.',
    REWARD_REVOKED: 'Bu ödül zaten geri alındı.',
    SEALER_UNAVAILABLE: 'Gizli bilgiler saklanamıyor.',
    STORAGE_UNAVAILABLE: 'Dosya depolama kullanılamıyor.',
    SUPPORT_ACCESS_UNAVAILABLE: 'Destek erişimi kullanılamıyor.',
    SUPPORT_READ_ONLY: 'Bu destek oturumu salt okunur.',
    SUPPORT_SESSION: 'Bu işlem destek oturumunda yapılamaz.',
    SUPPORT_SESSION_NOT_ALLOWED: 'Bu işlem destek oturumunda yapılamaz.',
    SUPPORT_TICKET_MERGED:
        'Bu talep başka bir taleple birleştirildi; oradan devam edin.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Talep çözüldüğünde ya da kapandığında puanlanabilir.',
    TENANT_NOT_ACTIVE: 'Firma etkin değil.',
    TENANT_NOT_FOUND: 'Bu adreste bir Messora çalışma alanı yok.',
    TENANT_NOT_SUSPENDED: 'Firma askıda değil.',
    TENANT_SUSPENDED: 'Bu çalışma alanı askıya alındı.',
    PRIVACY_DECLARATION_CHANGED:
        'Gizlilik beyanı değişti; kurmadan önce yeniden okuyun.',
    ALREADY_INSTALLING: 'Eklenti şu anda kuruluyor; birazdan yeniden deneyin.',
    NOT_INSTALLED: 'Önce eklentiyi kurun.',
    CONNECTIONS_UNAVAILABLE: 'Bu kurulumda bağlantılar kullanılamıyor.',
    CONNECTION_EXISTS: 'Bu adres zaten bağlı.',
    SINGLE_CONNECTION:
        'Bu eklenti tek bir hesap bağlar; önce mevcut bağlantıyı kaldırın.',
    STORE_NOT_CONNECTED:
        'Mağazanın bağlantısı etkin değil. Önce bağlantıyı denetleyin.',
    CONNECTION_PENDING: 'Bağlantı, diğer hizmette onay bekliyor.',
    TOO_MANY_DRAFTS: 'Önce bazı şablon taslaklarını silin (en fazla 200).',
    UNEXPECTED_RESPONSE:
        'Sunucudan beklenmeyen bir yanıt geldi. Tekrar deneyin.',
    WEB_PUSH_DISABLED: 'Tarayıcı bildirimleri kullanılamıyor.',
    WEB_PUSH_UNAVAILABLE: 'Tarayıcı bildirimleri burada ayarlanamaz.',
    EXTENSION_NOT_ACTIVE: 'Bu eklenti çalışma alanınızda etkin değil.',
    EXTENSION_NOT_OFFERED: 'Planınız bu eklentiyi sunmuyor.',
    EXTENSION_REQUIRES: 'Önce bu eklentinin ihtiyaç duyduğu eklentileri kurun.',
    EXTENSION_NEEDS_PERIOD:
        'Önce planı ödeyin; eklentiler ödenmiş bir dönem için satın alınır.',
    EXTENSION_NOT_PURCHASABLE:
        'Planınız bu eklentiyi satmıyor: plana dahil, sunulmuyor ya da ücretsiz.',
    EXTENSION_TRIAL_USED: 'Bu çalışma alanı bu eklentiyi zaten denedi.',
    EXTENSION_NO_TRIAL: 'Bu eklentinin ücretsiz deneme süresi yok.',
    EXTENSION_NOT_PRICED: "Bu eklentinin henüz fiyatı yok; Messora'ya sorun.",
    EXTENSION_OWNED:
        'Bu eklenti zaten sizde ya da ilk plan proformasında bekliyor.',
    EXTENSION_NOT_SUBSCRIBED: 'Bu eklentinin satın alınmış bir aboneliği yok.',
    EXTENSION_PURCHASE_REQUIRED:
        'Bu eklenti planınızda ücretli; önce Market’ten satın alın.',
    EXTENSION_HAS_DEPENDENTS:
        'Kurulu başka eklentiler buna ihtiyaç duyuyor; önce onları kaldırın.',
    REQUESTER_GONE: 'İsteyen üye artık çalışma alanında işlem yapamıyor.',
    DEPARTMENT_LEAD_NOT_ALLOWED:
        'Departman liderleri bunu değiştiremez; bir sahip ya da yönetici değiştirebilir.',
    DEPARTMENT_LAST_LEAD: 'Bir departmanın en az bir lideri kalmalıdır.',
    DEPARTMENT_CODE_TAKEN: 'Bu kodu başka bir departman kullanıyor.',
    DEPARTMENT_IS_DEFAULT:
        'Varsayılan departman arşivlenemez; önce başka birini varsayılan yapın.',
    DEPARTMENT_HAS_OPEN_CONVERSATIONS:
        'Departmanın hâlâ açık konuşmaları var; önce onları aktarın ya da kapatın.',
    DEPARTMENT_ARCHIVED: 'Bu departman arşivlenmiş; önce geri yükleyin.',
    DEPARTMENT_DEFAULT_REQUIRED:
        'Kurulumu bitirmeden önce bir varsayılan departman seçin.',
    CONVERSATION_READ_ONLY:
        'Bu konuşmayı okuyabilirsiniz ama üzerinde işlem yapamazsınız: başka bir departmana aktarıldı.',
    ROUTING_NOT_PENDING: 'Konuşma artık yönlendirme beklemiyor.',
    DEPARTMENTS_MODE_OFF: 'Önce departman kurulumunu tamamlayın.',
    CONVERSATION_TAKEN: 'Bu konuşmayı başka biri aldı.',
    DEPARTMENT_IN_USE:
        'Departman konuşma ya da talep barındırdı; bunun yerine arşivleyin.',
    IYS_EXTENSION_REQUIRED:
        'Türkiye (+90) numaralarına pazarlama şablonu için İYS eklentisi ya da kayıtlı pazarlama izni gerekir. İYS’yi (ücretsiz) kurun ya da yalnızca izin verenlere gönderin.',
    KNOWLEDGE_READING: 'Bu kaynak zaten okunuyor.',
    IYS_REFUSED: 'İYS’ye göre bu numara pazarlama mesajlarını reddetmiş (RET).',
    IYS_UNAVAILABLE:
        'İYS’ye ulaşılamadığı için pazarlama mesajı gönderilmedi. Biraz sonra yeniden deneyin.',
    IYS_NOT_CONFIGURED: 'Önce İYS entegratörünüzü seçip bilgilerini girin.',
    IYS_NOT_EXEMPT: 'Bu şirket İYS zorunluluğundan muaf değil.',
    IYS_REPORT_STATE: 'Bu İYS bildirimi artık değiştirilemez.',
    AUTOMATION_CHANGED:
        'Bu otomasyon siz düzenlerken başka biri tarafından ya da başka bir sekmede değiştirildi. Değişiklikleriniz kaydedilmedi; sayfayı yenileyip yeniden yapın.',
    number_in_use: 'Bu numara başka bir ClickFix bağlantısına açık.',
    CONNECT_REQUEST_EXPIRED:
        'Bu bağlantı isteğinin süresi doldu. ClickFix’te yeniden başlayın.',
    CONNECT_INVALID_CLIENT: 'Bu uygulama Messora’da kayıtlı değil.',
    CONNECT_INVALID_REDIRECT_URI:
        'Dönüş adresi kayıtlı adres değil. Hiçbir şey bağlanmadı.',
    CONNECT_INVALID_REQUEST:
        'Bağlantı isteği eksik. ClickFix’te yeniden başlayın.',
    CONNECT_CLIENT_NOT_ALLOWED:
        'Bu deneme uygulaması yalnızca Messora’nın deneme çalışma alanlarında çalışır.',
    CONNECTION_ENDPOINT_EXISTS: 'Bu bağlantının webhook uçları zaten var.',
    CONNECTION_NOT_ACTIVE: 'Bağlantı henüz etkin değil.',
    CONNECTION_NOT_ALLOWED: 'Bu işlem bir bağlantıya açık değil.',
    NOT_A_CONNECTION: 'Bu API anahtarı bir bağlantıya ait değil.',
    AUTOMATIC_REPLIES_NOT_OWNED:
        'Bu numaranın otomatik cevaplarını Messora vermiyor. ClickFix bağlantısının ayarlarından değiştirebilirsiniz.',
    AUTOMATIC_REPLIES_PAUSED: 'Bu konuşmanın otomatik cevapları durduruldu.',
    NUMBER_NOT_CONNECTED: 'Konuşmanın numarası ClickFix’e açık değil.',
    SENDER_REQUIRED: 'Mesajı kimin yazdığı belirtilmemiş.',
    CONVERSATION_ADVANCED:
        'Bu arada başkası müşteriye yazdı. Mesajınız gönderilmedi.',
    ANSWER_WARNINGS:
        'Yanıtta fiyat, tarih ya da kişisel bilgi görünüyor. Kontrol edip onaylayın.',
    ANSWER_WAITING:
        'Bu soru için onay bekleyen bir yanıt var. Önce ona karar verilmeli.',
    ANSWER_DECIDED: 'Bu yanıta zaten karar verildi.',
    QUESTION_CLOSED: 'Bu soru kapatılmış. Önce yeniden açın.',
    TEAM_QUESTION_CLOSED: 'Bu soru zaten halledildi.',
    TEAM_QUESTION_CLAIMED: 'Bu soruya bir ekip arkadaşınız bakıyor.',
    TEAM_QUESTION_NOT_CLAIMED: 'Önce soruyu üstlenin.',
    TEAM_QUESTION_EXTENDED: 'Süre zaten bir kez uzatıldı.',
    TEAM_QUESTION_NOT_ANSWERED: 'Önce soruyu yanıtlayın.',
    CUSTOMER_WROTE_AGAIN:
        'Müşteri bu arada yeniden yazdı. Hiçbir şey gönderilmedi.',
    CONVERSATION_CLOSED: 'Konuşma kapalı.',
    ANSWER_REVIEWS_UNAVAILABLE:
        'Yanıt değerlendirmeleri henüz kullanıma açılmadı.',
    ANSWER_REVIEWS_REGION: 'Bölgenizde önce Messora’nın izin vermesi gerekir.',
    ANSWER_REVIEW_OBJECTED: 'Bu değerlendirmeye zaten itiraz ettiniz.',
    ANSWER_REVIEW_DECIDED: 'Bu itirazı bir başkası zaten sonuçlandırdı.',
    ANSWER_REVIEW_OWN: 'Kendi değerlendirmenizin kararını bir başkası verir.',
    ROUTINE_NOT_ALLOWED: 'Rolünüz buna izin vermiyor.',
    ROUTINE_EXISTS: 'Bu zaten var. Yenisini eklemek yerine onu değiştirin.',
    ROUTINES_FULL: 'On işiniz var. Önce birini silin.',
    ROUTINE_RUNNING: 'Bu zaten çalışıyor.',
    MEMORY_OFF: 'Hafıza kapalı. Ora ayarlarından açabilirsiniz.',
    MEMORY_FULL: 'Elli şey hatırlanıyor. Önce birini silin.',
    MEMORY_SENSITIVE:
        'Bu hafızaya yazılmaz: müşteri bilgisi, parola, kişiyi belli eden numara ve adres, sağlık gibi hassas veriler tutulmaz.',
    SUGGESTION_DECIDED: 'Bu öneriye zaten karar verildi.',
    AI_PROFILE_CHANGED:
        'AI profilinin talimatları bu arada değişti. Öneriye yeniden bakın.',
    COLLEAGUE_TAKES_NO_QUESTIONS: 'Bu kişi Ora üzerinden soru almıyor.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'Bu kişi müşteriyi göremez. Ona yalnızca sorunuz gidebilir.',
    COLLEAGUE_QUESTIONS_FULL:
        'Çok sayıda sorunuz bekliyor. Önce birini geri çekin.',
    COLLEAGUE_QUESTION_CLOSED: 'Bu soru artık yanıt beklemiyor.',
    COLLEAGUE_NOBODY_NAMED: 'Meslektaşınız başka birini önermedi.',
    NOT_THE_MEMBERS_WORDS:
        'Meslektaşa soru yalnızca sizin yazdığınız sözlerle gider.',
};
export default errors;

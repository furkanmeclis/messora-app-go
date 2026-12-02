import type { Messages } from '../en';

const errors: Messages['errors'] = {
    ACCOUNT_DISABLED: 'Bu hesap devre dışı.',
    ACCOUNT_EXISTS: 'Bu WhatsApp hesabı zaten bağlı.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Bu hesabın hâlâ kampanyaları var. Önce onları silin veya taşıyın.',
    ACCOUNT_HAS_MESSAGES: 'Bu hesabın mesaj geçmişi var, kaldırılamaz.',
    ACCOUNT_LOCKED: 'Çok fazla başarısız deneme. Daha sonra tekrar deneyin.',
    API_KEY_INVALID: 'API anahtarı geçersiz.',
    CAMPAIGN_ACTIVE: 'Kampanya çalışıyor. Önce duraklatın.',
    CAMPAIGN_STARTED: 'Kampanya zaten başladı.',
    CHANNEL_FORBIDDEN: 'Bu kanalı kullanamazsınız.',
    CONFLICT:
        'Bu işlem mevcut durumla çakışıyor. Sayfayı yenileyip tekrar deneyin.',
    CONTACT_EXISTS: 'Bu telefon numarasına sahip bir kişi zaten var.',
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
    PARTNER_APPLICATION_DECIDED:
        'Bu başvuru için zaten karar verildi. Sayfayı yenileyin.',
    PARTNER_CUSTOMER_SUSPENDED: 'Bu müşteri askıya alındı; mesaj gönderemez.',
    PARTNER_DAILY_LIMIT:
        'Bu müşteri günlük mesaj sınırına ulaştı. Yarın tekrar deneyin.',
    PARTNER_NOT_ENABLED: 'Sağlayıcı programı bu çalışma alanında etkin değil.',
    PARTNER_RESERVATION_SETTLED:
        'Bu krediler zaten tahsil edildi ya da iade edildi.',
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
    TENANT_HOST_NOT_IN_PLAN:
        'Bu adres Kurumsal plandaki çalışma alanları içindir. Ortak adresi kullanın.',
    QUOTA_EXCEEDED: 'Çalışma alanının aylık API kotası doldu.',
    AI_UNAVAILABLE: 'AI bu sohbette kullanılamıyor: {detail}',
    DRAFT_DECIDED: 'Bu taslak için zaten karar verildi.',
    AI_DISABLED:
        'Yapay zekâ firma genelinde kapalı. Ayarlar → Yapay zekâ bölümünden açın.',
    AI_NOT_CONFIGURED: 'Yapay zekâ ayarlanmamış: {detail}',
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
    ONBOARDING_RUNNING: 'Bu hesap zaten bağlanıyor; biraz bekleyin.',
    ONBOARDING_FINISHED: 'Bu bağlantı tamamlandı; yeni bir bağlantı başlatın.',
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
    SUBSCRIPTION_READ_ONLY:
        'Çalışma alanı abonelik ödenene kadar salt okunur: görüntüleme ve dışa aktarma çalışır, gönderim ve yeni kayıt oluşturma çalışmaz.',
    MESSAGE_BALANCE_EXHAUSTED:
        'Mesaj bakiyesi bitti; şablon göndermek için Faturalama’dan bakiye yükleyin.',
    BILLING_PROFILE_REQUIRED: 'Önce fatura bilgilerini girin.',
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
};
export default errors;

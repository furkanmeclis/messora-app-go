import type { Messages } from '../en';

const errors: Messages['errors'] = {
    IYS_EXTENSION_REQUIRED:
        'Türkiye (+90) numaralarına pazarlama şablonu için İYS eklentisi ya da kayıtlı izin gerekir.',
    IYS_REFUSED: 'İYS’ye göre bu numara pazarlama mesajlarını reddetmiş.',
    IYS_UNAVAILABLE: 'İYS’ye ulaşılamadı. Biraz sonra yeniden deneyin.',
    generic: 'Bir sorun oluştu. Tekrar deneyin.',
    secureStorage:
        'Messora oturumunuzu bu cihaza kaydedemedi. Cihazın kilidini açıp tekrar deneyin.',
    network: 'Bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.',
    INVALID_CREDENTIALS: 'E-posta adresi ya da şifre hatalı.',
    ACCOUNT_LOCKED:
        'Çok fazla deneme yapıldı. Hesabınız bir süreliğine kilitlendi; daha sonra tekrar deneyin.',
    RATE_LIMITED: 'Çok fazla istek gönderildi. Biraz bekleyip tekrar deneyin.',
    ACCOUNT_DELETION_OPEN: 'Hesabınız zaten silinmek üzere planlandı.',
    PLATFORM_ADMIN:
        'Platform yöneticileri kendi hesaplarını silemez. Önce yönetici erişimini kaldırın.',
    MEMBER_UNAVAILABLE:
        'Seçilen üye artık sahip olamıyor. Sayfayı yenileyip yeniden seçin.',
    ACCOUNT_DISABLED: 'Bu çalışma alanına erişiminiz kapatıldı.',
    TENANT_SUSPENDED: 'Bu çalışma alanı askıya alındı.',
    MFA_INVALID: 'Kod çalışmadı. Kontrol edip tekrar deneyin.',
    MFA_EXPIRED: 'Giriş çok uzun sürdü. Baştan başlayın.',
    MFA_SETUP_REQUIRED:
        'Rolünüz iki adımlı doğrulama gerektiriyor. Önce web panelinden kurun, sonra buradan giriş yapın.',
    EMAIL_NOT_VERIFIED:
        'Önce e-posta adresinizi doğrulayın (size gönderdiğimiz e-postaya bakın).',
    PASSWORD_RESET_REQUIRED:
        'Şifrenizi değiştirmeniz gerekiyor. Web panelinden sıfırlayıp giriş yapın.',
    OAUTH_NO_ACCOUNT:
        'Bu adresi kullanan bir Messora hesabı yok. Çalışma alanınızdan davet isteyin.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple e-posta adresinizi gizlediği için Messora hesabınızı bulamıyor. Davet edildiğiniz adresle giriş yapın, sonra web panelinde Hesap → Güvenlik bölümünden Apple’ı bağlayın.',
    OAUTH_EMAIL_UNVERIFIED: 'Bu e-posta adresi sağlayıcıda doğrulanmamış.',
    OAUTH_ACCOUNT_UNVERIFIED: 'Önce Messora e-posta adresinizi doğrulayın.',
    OAUTH_NONCE_INVALID: 'Bu giriş denemesinin süresi doldu. Baştan başlayın.',
    REFRESH_INVALID: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
    SESSION_INVALID: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
    FORBIDDEN: 'Rolünüz buna izin vermiyor.',
    INSUFFICIENT_ROLE: 'Rolünüz buna izin vermiyor.',
    MOBILE_NOT_AVAILABLE: 'Bu henüz uygulamada yok.',
    NOT_FOUND: 'Artık mevcut değil.',
    CONTACT_EXISTS: 'Bu telefon numarasıyla bir kişi zaten var.',
    CONTACT_IN_TRASH:
        'Bu telefon numarası silinmiş bir kişiye ait. Önce o kişiyi çöp kutusundan geri yükleyin ya da kalıcı olarak silin.',
    AUTO_REPLIES_OFF: 'Bu numarada otomatik yanıt tanıma kapalı.',
    NOT_AN_AUTO_REPLY:
        'Bu mesaj otomatik yanıt olamaz: düğme ve liste cevapları, tepkiler, medya, alıntılı cevaplar ve abonelikten çıkışlar hiçbir zaman otomatik sayılmaz.',
    NOT_WAITING: 'Bu konuşmada yanıt bekleyen kimse yok.',
    channel_disconnected:
        'WhatsApp hesabının bağlantısı kesik. Önce hesabı yeniden bağlayın.',
    CONTACT_OPTED_OUT:
        'Bu kişi mesajları almayı bıraktı. Önce sizin size yazması gerekiyor.',
    CONTACT_NOT_REACHABLE:
        'Bu kişi telefon numarasını gizliyor ve bu WhatsApp numarasından ona henüz ulaşılamıyor. Bu numaraya yazmasını bekleyin ya da yazdığı numaradan gönderin.',
    TEMPLATE_NOT_EDITABLE:
        'Yalnızca onaylanmış, reddedilmiş ve duraklatılmış şablonlar düzenlenebilir.',
    TEMPLATE_IN_CAMPAIGN:
        'Planlanmış, süren veya duraklatılmış bir kampanya bu şablonu kullanıyor.',
    TEMPLATE_EDIT_LIMIT:
        'Meta, onaylı bir şablonun 24 saatte 1, 30 günde 10 kez düzenlenmesine izin verir. Daha sonra tekrar deneyin.',
    TEMPLATE_TAG_EXISTS: 'Bu adda bir etiket zaten var.',
    TOO_MANY_TAGS: 'Çok fazla etiket var. Artık gerekmeyen birini silin.',
    TEMPLATE_NEEDS_PHONE:
        'Tek kullanımlık kod şablonları yalnızca telefon numarasına gönderilebilir; bu kişi numarasını gizliyor. Başka türde bir şablon kullanın.',
    INVALID_TRANSITION: 'Bu arada değişti. Yenileyip tekrar deneyin.',
    NO_PHONE_NUMBER: 'Önce web panelinden bir WhatsApp numarası bağlayın.',
    META_UNREACHABLE:
        'WhatsApp şu anda yanıt vermiyor. Biraz sonra tekrar deneyin.',
    AI_CREDITS_EXHAUSTED: 'Bu ayın AI kredisi bitti.',
    AI_DISABLED:
        'Yapay zekâ firma genelinde kapalı. Ayarlar → Yapay zekâ bölümünden açın.',
    AI_RATE_LIMITED:
        'Yapay zekâ sağlayıcısı istekleri sınırlıyor. Biraz sonra tekrar deneyin.',
    ASSISTANT_NOT_PENDING: 'Bu işlem için zaten karar verildi.',
    CAMPAIGN_ACTIVE: 'Kampanya çalışıyor. Önce duraklatın.',
    CAMPAIGN_FINISHED: 'Biten bir kampanya değiştirilemez.',
    CAMPAIGN_APPROVED:
        'Kampanya zaten zamanlanmış ya da başlatılmış. Değiştirmek için kampanya başlatma yetkisi gerekir.',
    CAMPAIGN_CHANGED:
        'Siz bakarken başka biri bu kampanyayı değiştirdi. Sayfayı yenileyip yeni halini kontrol edin; hiçbir şey gönderilmedi.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta şablonun kategorisini değiştirdi. Yeni kategoriyi ve tahmini maliyeti kontrol edip yeniden onaylayın; hiçbir şey gönderilmedi.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Şablonun kategorisi şu anda Meta’dan okunamıyor, bu yüzden gönderim başlatılmadı. Biraz sonra yeniden deneyin.',
    CAMPAIGN_STARTED: 'Kampanya zaten başladı.',
    EXPORTS_UNAVAILABLE: 'Dışa aktarma kullanılamıyor.',
    EXPORT_NOT_READY:
        'Dışa aktarma hazır değil ya da bağlantısının süresi dolmuş.',
    EXPORT_TOO_LARGE:
        'Bu dışa aktarma doğrudan indirmek için çok büyük; rapor olarak oluşturun.',
    LAST_DATE_PASSED:
        'Kampanyanın son tarihi, devam edeceği zamandan önce. Önce yeniden deneme planını değiştirin.',
    OFFER_EXPIRED:
        'Teklifin süresi doldu. Süren bir teklif seçin ya da yenisini oluşturun.',
    ACCOUNT_EXISTS: 'Bu WhatsApp hesabı zaten bağlı.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Bu hesabın hâlâ kampanyaları var. Önce onları silin veya taşıyın.',
    ACCOUNT_HAS_MESSAGES: 'Bu hesabın mesaj geçmişi var, kaldırılamaz.',
    NUMBER_OWNED_ELSEWHERE: 'Bu numara başka bir hesaba ait.',
    PLATFORM_WRITE_DENIED:
        "Messora'nın Tech Provider ayarlarını yalnızca platform yöneticisi değiştirebilir.",
    TOO_MANY_DRAFTS: 'Önce bazı şablon taslaklarını silin (en fazla 200).',
    GROUP_EXISTS: 'Bu adda bir grup zaten var.',
    IMPORT_FINISHED: 'Bu içe aktarma zaten tamamlandı.',
    IMPORT_STARTED: 'Bu içe aktarma zaten başladı.',
    SEGMENT_EXISTS: 'Bu adda bir segment zaten var.',
    TAG_EXISTS: 'Bu adda bir etiket zaten var.',
    DRAFT_DECIDED: 'Bu taslak için zaten karar verildi.',
    MEDIA_NOT_STORED: 'Bu dosya artık saklanmıyor.',
    EMAIL_TAKEN: 'Bu e-posta adresiyle bir hesap zaten var. Giriş yapın.',
    EMAIL_ALREADY_VERIFIED: 'Bu e-posta adresi zaten doğrulanmış.',
    EMAIL_NOT_CONFIGURED: 'E-posta yapılandırılmamış.',
    INVITATION_EXISTS: 'Bu kişinin bekleyen bir daveti zaten var.',
    LAST_OWNER: 'Çalışma alanında en az bir sahip olmalı.',
    MFA_ALREADY_ENABLED: 'İki adımlı doğrulama zaten açık.',
    MFA_NOT_ENABLED: 'İki adımlı doğrulama açık değil.',
    MFA_NOT_STARTED: 'Önce iki adımlı doğrulama kurulumunu başlatın.',
    MFA_REQUIRED_BY_POLICY: 'Rolünüz iki adımlı doğrulamayı zorunlu kılıyor.',
    OAUTH_ALREADY_LINKED:
        'Bu sağlayıcıdan bir hesap zaten bağlı. Önce onun bağlantısını kaldırın.',
    OAUTH_IDENTITY_TAKEN: 'Bu hesap zaten başka bir Messora hesabına bağlı.',
    PASSKEY_EXISTS: 'Bu passkey zaten kayıtlı.',
    PASSKEY_LIMIT: 'Passkey sınırına ulaştınız. Önce birini kaldırın.',
    SCOPE_NOT_ALLOWED: 'Bu API anahtarı kapsamına izin verilmiyor.',
    SELF_MODIFICATION: 'Kendi rolünüzü veya durumunuzu değiştiremezsiniz.',
    USER_EXISTS: 'Bu e-posta adresine sahip bir kullanıcı zaten var.',
    MAIL_UNAVAILABLE: 'E-posta ayarlarına şu an erişilemiyor.',
    STORAGE_UNAVAILABLE: 'Dosya depolama kullanılamıyor.',
    SUPPORT_TICKET_MERGED:
        'Bu talep başka bir taleple birleştirildi; oradan devam edin.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Talep çözüldüğünde ya da kapandığında puanlanabilir.',
    DELIVERY_IN_PROGRESS: 'Bir gönderim sürüyor. Birazdan tekrar deneyin.',
    ASSET_IN_USE:
        'Bu dosya hâlâ kampanya, otomasyon ya da tekliflerde kullanılıyor.',
    VALIDATION_FAILED: 'İşaretli alanları kontrol edin.',
    rejected: 'Girilen bilgiler kabul edilmedi. Ayrıntı: {message}',
    conflict: 'Bu işlem şu anda yapılamıyor. Ayrıntı: {message}',
    contactLimit:
        'Çalışma alanınız kişi sınırına ulaştı ({used} / {limit}). Yeni kişi eklemeden önce bir çalışma alanı sahibinden yer açmasını isteyin.',
    contactLimitShort: 'Çalışma alanı kişi sınırına ulaştı.',
    planLimit: 'Çalışma alanınız planının bir sınırına ulaştı.',
    featureLocked: 'Bu, çalışma alanınızın planında yok.',
    EXTENSION_NOT_ACTIVE: 'Bu eklenti çalışma alanınızda etkin değil.',
    EXTENSION_NOT_OFFERED: 'Bu eklenti çalışma alanınızın planına dahil değil.',
    EXTENSION_REQUIRES: 'Önce bu eklentinin ihtiyaç duyduğu eklentileri kurun.',
    EXTENSION_PURCHASE_REQUIRED:
        'Bu eklenti çalışma alanınızın planına dahil değil.',
    EXTENSION_HAS_DEPENDENTS:
        'Kurulu başka eklentiler buna ihtiyaç duyuyor; önce onları kaldırın.',
    extensionNotInstalled:
        'Bu eklenti kurulu değil. Bir yönetici web panelindeki Market’ten kurabilir.',
    extensionNotEntitled: 'Bu eklenti çalışma alanınızın planına dahil değil.',
    extensionPaused:
        'Bu eklenti duraklatılmış. Bir yönetici web panelinden devam ettirebilir.',
    extensionRequiresInactive:
        'Bu eklenti etkin olmayan başka bir eklentiye ihtiyaç duyuyor.',
    ANSWER_WARNINGS:
        'Yanıtta fiyat, tarih ya da kişisel bilgi görünüyor. Kontrol edip onaylayın.',
    ANSWER_WAITING:
        'Bu soru için onay bekleyen bir yanıt var. Önce ona karar verilmeli.',
    ANSWER_DECIDED: 'Bu yanıta zaten karar verildi.',
    QUESTION_CLOSED: 'Bu soru kapatılmış. Önce yeniden açın.',
    CONVERSATION_READ_ONLY:
        'Bu konuşmayı okuyabilirsiniz ama üzerinde işlem yapamazsınız: başka bir departmana aktarıldı.',
    DEPARTMENTS_MODE_OFF: 'Önce departman kurulumunu tamamlayın.',
    CONVERSATION_TAKEN: 'Bu görüşmeyi başka biri aldı.',
    PASSWORD_SIGN_IN_REQUIRED:
        'İki adımlı doğrulamayı yeniden kurmak için önce şifrenizle giriş yapın.',
    EMAIL_CODE_INVALID: 'Kod hatalı. E-postadaki son kodu girin.',
    EMAIL_CODE_EXPIRED: 'Kodun süresi doldu. Yeni bir kod isteyin.',
    EMAIL_SIGN_IN_EXPIRED: 'Giriş denemesi sona erdi. Yeniden giriş yapın.',
    EMAIL_CODE_COOLDOWN:
        'Az önce bir kod gönderdik. Yenisini istemeden önce biraz bekleyin.',
    EMAIL_CODE_LIMIT:
        'Çok fazla kod istendi. Daha sonra yeniden deneyin ya da başka bir yöntemle giriş yapın.',
    PASSKEYS_UNAVAILABLE:
        'Passkey bu adreste kullanılamıyor. Şifrenizle giriş yapın.',
    PASSKEY_INVALID:
        'Bu passkey doğrulanamadı. Tekrar deneyin ya da şifrenizle giriş yapın.',
    REAUTH_REQUIRED: 'Devam etmek için şifrenizi doğrulayın.',
    passkey: {
        none: 'Bu telefonda Messora için passkey yok. Şifrenizle girin, sonra Ayarlar › Güvenlik’ten ekleyebilirsiniz.',
        exists: 'Bu passkey zaten kayıtlı.',
        unsupported:
            'Bu telefon şu anda passkey kaydedemiyor. Ekran kilidini ve şifre yöneticisini açıp yeniden deneyin.',
        failed: 'Passkey kullanılamadı. Yeniden deneyin ya da şifrenizle girin.',
    },
    LABEL_LIMIT: 'Bir çalışma alanında en çok 500 kampanya etiketi olabilir.',
    LABEL_EXISTS: 'Bu adda başka bir etiket var.',
    COMPARE_TOO_SLOW:
        'Bu karşılaştırma çok uzun sürüyor. Biraz sonra yeniden deneyin ya da daha az kampanya veya daha kısa bir dönem seçin.',
    COMPARE_TOO_LARGE:
        'Bu etiketleri 500’den çok kampanya taşıyor. Daha kısa bir dönem seçin.',
    COMPARE_EMPTY: 'Seçilen kampanyaların hiçbiri henüz başlamadı.',
    TEAM_QUESTION_CLOSED: 'Bu soru zaten halledildi.',
    TEAM_QUESTION_CLAIMED: 'Bu soruya bir ekip arkadaşınız bakıyor.',
    TEAM_QUESTION_NOT_CLAIMED: 'Önce soruyu üstlenin.',
    TEAM_QUESTION_EXTENDED: 'Süre zaten bir kez uzatıldı.',
    TEAM_QUESTION_NOT_ANSWERED: 'Önce soruyu yanıtlayın.',
    CUSTOMER_WROTE_AGAIN:
        'Müşteri bu arada yeniden yazdı. Hiçbir şey gönderilmedi.',
    CONVERSATION_CLOSED: 'Konuşma kapalı.',
    ANSWER_REVIEWS_UNAVAILABLE:
        'Yanıt değerlendirmeleri henüz kullanıma açık değil.',
    ANSWER_REVIEWS_REGION:
        'Bölgenizde önce Messora’nın şirketinize izin vermesi gerekir.',
    ANSWER_REVIEW_OBJECTED: 'Bu değerlendirmeye zaten itiraz ettiniz.',
    ANSWER_REVIEW_DECIDED: 'Bu itiraza zaten karar verildi.',
    ANSWER_REVIEW_OWN: 'Kendi değerlendirmenize başka biri karar verir.',
    COLLEAGUE_TAKES_NO_QUESTIONS: 'Bu kişi Ora üzerinden soru almıyor.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'Bu kişi müşteriyi göremez. Ona yalnızca sorunuz gidebilir.',
    COLLEAGUE_QUESTIONS_FULL:
        'Çok sayıda sorunuz bekliyor. Önce birini geri çekin.',
    COLLEAGUE_QUESTION_CLOSED: 'Bu soru artık yanıt beklemiyor.',
    COLLEAGUE_NOBODY_NAMED: 'Meslektaşınız başka birini önermedi.',
    NOT_THE_MEMBERS_WORDS:
        'Meslektaşa soru yalnızca sizin yazdığınız sözlerle gider.',
    ROUTINE_NOT_ALLOWED: 'Rolünüz buna izin vermiyor.',
    ROUTINE_EXISTS: 'Bu zaten var. Yenisini eklemek yerine onu değiştirin.',
    ROUTINES_FULL: 'En çok on işiniz olabilir. Önce birini silin.',
    ROUTINE_RUNNING: 'Bu zaten çalışıyor.',
    MEMORY_OFF: 'Hafıza kapalı. Ora ayarlarından açabilirsiniz.',
    MEMORY_FULL: 'En çok elli tercih hatırlanır. Önce birini silin.',
    MEMORY_SENSITIVE:
        'Bu hatırlanmaz: müşteri bilgisi, parola, kişisel numara ve sağlık gibi hassas veri hafızaya yazılmaz.',
    SUGGESTION_DECIDED: 'Bu öneriye zaten karar verilmiş.',
    AI_PROFILE_CHANGED:
        'AI profilinin metni bu arada değişti. Öneriye yeniden bakın.',
};
export default errors;

import type { Messages } from '../en';

const errors: Messages['errors'] = {
    generic: 'Bir sorun oluştu. Tekrar deneyin.',
    network: 'Bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.',
    INVALID_CREDENTIALS: 'E-posta adresi ya da parola hatalı.',
    ACCOUNT_LOCKED:
        'Çok fazla deneme yapıldı. Hesabınız bir süreliğine kilitlendi; daha sonra tekrar deneyin.',
    RATE_LIMITED: 'Çok fazla istek gönderildi. Biraz bekleyip tekrar deneyin.',
    ACCOUNT_DISABLED: 'Bu çalışma alanına erişiminiz kapatıldı.',
    TENANT_SUSPENDED: 'Bu çalışma alanı askıya alındı.',
    MFA_INVALID: 'Kod çalışmadı. Kontrol edip tekrar deneyin.',
    MFA_EXPIRED: 'Giriş çok uzun sürdü. Baştan başlayın.',
    MFA_SETUP_REQUIRED:
        'Rolünüz iki adımlı doğrulama gerektiriyor. Önce web panelinden kurun, sonra buradan giriş yapın.',
    EMAIL_NOT_VERIFIED:
        'Önce e-posta adresinizi doğrulayın (size gönderdiğimiz iletiye bakın).',
    PASSWORD_RESET_REQUIRED:
        'Parolanızı değiştirmeniz gerekiyor. Web panelinden sıfırlayıp giriş yapın.',
    OAUTH_NO_ACCOUNT:
        'Bu Google adresini kullanan bir Messora hesabı yok. Çalışma alanınızdan davet isteyin.',
    OAUTH_EMAIL_UNVERIFIED: 'Google bu e-posta adresini doğrulamamış.',
    OAUTH_ACCOUNT_UNVERIFIED: 'Önce Messora e-posta adresinizi doğrulayın.',
    OAUTH_NONCE_INVALID: 'Bu giriş denemesinin süresi doldu. Baştan başlayın.',
    REFRESH_INVALID: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
    SESSION_INVALID: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
    FORBIDDEN: 'Rolünüz buna izin vermiyor.',
    INSUFFICIENT_ROLE: 'Rolünüz buna izin vermiyor.',
    MOBILE_NOT_AVAILABLE: 'Bu henüz uygulamada yok.',
    NOT_FOUND: 'Artık mevcut değil.',
    CONTACT_EXISTS: 'Bu telefon numarasıyla bir kişi zaten var.',
    CONTACT_OPTED_OUT:
        'Bu kişi iletileri almayı bıraktı. Önce sizin size yazması gerekiyor.',
    INVALID_TRANSITION: 'Bu arada değişti. Yenileyip tekrar deneyin.',
    NO_PHONE_NUMBER: 'Önce web panelinden bir WhatsApp numarası bağlayın.',
    META_UNREACHABLE:
        'WhatsApp şu anda yanıt vermiyor. Biraz sonra tekrar deneyin.',
    VALIDATION_FAILED: 'İşaretli alanları kontrol edin.',
    contactLimit:
        'Çalışma alanınız kişi sınırına ulaştı ({used} / {limit}). Yeni kişi eklemeden önce bir çalışma alanı sahibinden yer açmasını isteyin.',
    contactLimitShort: 'Çalışma alanı kişi sınırına ulaştı.',
    planLimit: 'Çalışma alanınız planının bir sınırına ulaştı.',
    featureLocked: 'Bu, çalışma alanınızın planında yok.',
};
export default errors;

import type { Messages } from '../en';

const signin: Messages['signin'] = {
    passkey: {
        button: 'Passkey ile giriş',
        or: 'ya da',
        unsupported: 'Bu tarayıcı passkey kullanamıyor.',
        cancelled: 'Passkey penceresi kapatıldı. Tekrar deneyin.',
        failed: 'Bu passkey doğrulanamadı. Tekrar deneyin ya da şifrenizle girin.',
    },
    oauth: {
        continueWith: '{provider} ile devam et',
        signupWith: '{provider} ile kaydol',
        errors: {
            OAUTH_PROVIDER_DISABLED: 'Bu giriş yöntemi kullanılamıyor.',
            OAUTH_STATE_INVALID:
                'Giriş denemesinin süresi doldu ya da zaten kullanıldı. Baştan başlayın.',
            OAUTH_FAILED: 'Sağlayıcı girişi onaylamadı. Tekrar deneyin.',
            OAUTH_EMAIL_UNVERIFIED:
                'Oradaki hesabınızda doğrulanmış bir e-posta adresi yok. Önce sağlayıcıda doğrulayın.',
            OAUTH_NO_ACCOUNT:
                'Bu adresle bir Messora hesabı yok. Şifrenizle girin ya da davet isteyin.',
            OAUTH_ACCOUNT_UNVERIFIED:
                'Önce Messora e-posta adresinizi doğrulayın, sonra bu hesabı bağlayın.',
            OAUTH_IDENTITY_TAKEN: 'Bu hesap başka bir Messora hesabına bağlı.',
            OAUTH_ALREADY_LINKED:
                'Bu sağlayıcıdan bir hesap zaten bağlı. Önce bağlantısını kaldırın.',
            INVALID_CREDENTIALS: 'Hesabınızın bu firmaya erişimi yok.',
            denied: 'Giriş sağlayıcıda iptal edildi.',
            generic: 'Giriş yapılamadı. Tekrar deneyin.',
        },
        signupNotice:
            '{provider}, {email} adresini doğruladı. Bitirmek için bir şifre seçin ve firmanızın adını yazın.',
    },
    passkeys: {
        title: 'Passkey’ler',
        description:
            'Parmak iziniz, yüzünüz ya da cihaz PIN’inizle girin — şifre ve kod yok. Passkey iki adımlı doğrulama yerine geçer.',
        add: 'Passkey ekle',
        name: 'Cihaz adı',
        namePlaceholder: 'ör. MacBook, iPhone',
        save: 'Kaydet',
        none: 'Henüz passkey yok.',
        created: '{date} tarihinde eklendi',
        lastUsed: 'Son kullanım {date}',
        neverUsed: 'Henüz kullanılmadı',
        synced: 'Senkronize',
        rename: 'Yeniden adlandır',
        remove: 'Kaldır',
        removeTitle: 'Bu passkey kaldırılsın mı?',
        removeBody: 'Artık onunla giriş yapamazsınız.',
        added: 'Passkey eklendi.',
        renamed: 'Passkey yeniden adlandırıldı.',
        removed: 'Passkey kaldırıldı.',
        unavailable:
            'Passkey’ler Messora adreslerinde (app.{base} ve firmanızın kendi alt alan adı) çalışır; özel alan adlarında çalışmaz.',
        unsupported: 'Bu tarayıcı passkey oluşturamıyor.',
        totpCode: 'Doğrulama kodu',
        totpHint:
            'Passkey eklemek ya da kaldırmak için doğrulama uygulamanızdaki kodu girin.',
    },
    linked: {
        title: 'Bağlı hesaplar',
        description:
            'GitHub ya da Google ile girin. Bağlamak ve kaldırmak için kimliğinizi yeniden doğrulamanız gerekir.',
        link: 'Bağla',
        unlink: 'Bağlantıyı kaldır',
        unlinkTitle: '{provider} bağlantısı kaldırılsın mı?',
        unlinkBody:
            'Artık onunla giriş yapamazsınız. Şifreniz çalışmaya devam eder.',
        linkedAs: '{email} olarak bağlı',
        notLinked: 'Bağlı değil',
        linkedDone: '{provider} hesabı bağlandı.',
        unlinked: '{provider} hesabının bağlantısı kaldırıldı.',
    },
    admin: {
        nav: 'Giriş yöntemleri',
        accountNav: 'Güvenliğim',
        title: 'Giriş yöntemleri',
        description:
            'Firma kullanıcıları için GitHub ve Google ile giriş. İstemciyi ekleyip açana kadar ikisi de kapalıdır.',
        allowSignup: 'GitHub ya da Google ile kayda izin ver',
        allowSignupHint:
            'Hesabı olmayan biri kayda bir sağlayıcıyla başlayabilir (doğrulanmış adresi kullanılır).',
        enabled: 'Kullanıma aç',
        clientId: 'Client ID',
        clientSecret: 'Client secret',
        secretSet: 'Kayıtlı — değiştirmek için yenisini girin',
        secretUnset: 'Girilmedi',
        callbackUrl: 'Callback URL',
        callbackHint: 'Bu yönlendirme adresini sağlayıcıya kaydedin.',
        mobileTitle: 'Mobil uygulama',
        mobileHint:
            'Messora uygulamasının OAuth istemci kimlikleri (Google Cloud → Credentials, Android ya da iOS türü). Birden fazlasını virgülle ayırın. Kimlik girilmezse uygulama Google ile girişi göstermez.',
        androidClientIds: 'Android istemci kimlikleri',
        iosClientIds: 'iOS istemci kimlikleri',
        saved: 'Giriş ayarları kaydedildi.',
        save: 'Kaydet',
        clearSecret: 'Secret’ı sil',
        accountTitle: 'Güvenliğim',
        accountDescription:
            'Yönetim paneli için passkey’ler. İki adımlı doğrulama kurtarma yolu olarak açık kalır.',
    },
};
export default signin;

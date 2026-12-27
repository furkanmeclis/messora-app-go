import type { Messages } from '../en';

const signin: Messages['signin'] = {
    passkey: {
        button: 'Passkey ile giriş',
        signingIn: 'Giriş yapılıyor…',
        or: 'ya da',
        unsupported: 'Bu tarayıcı passkey kullanamıyor.',
        cancelled: 'Passkey penceresi kapatıldı. Tekrar deneyin.',
        failed: 'Bu passkey doğrulanamadı. Tekrar deneyin ya da şifrenizle girin.',
    },
    oauth: {
        continueWith: '{provider} ile devam et',
        signupWith: '{provider} ile kaydol',
        appleContinue: 'Apple ile Devam Et',
        appleSignup: 'Apple ile Kaydol',
        moveOn: 'Devam et',
        errors: {
            OAUTH_PROVIDER_DISABLED: 'Bu giriş yöntemi kullanılamıyor.',
            OAUTH_STATE_INVALID:
                'Giriş denemesinin süresi doldu ya da zaten kullanıldı. Baştan başlayın.',
            OAUTH_FAILED: 'Sağlayıcı girişi onaylamadı. Tekrar deneyin.',
            OAUTH_EMAIL_UNVERIFIED:
                'Oradaki hesabınızda doğrulanmış bir e-posta adresi yok. Önce sağlayıcıda doğrulayın.',
            OAUTH_NO_ACCOUNT:
                'Bu adresle bir Messora hesabı yok. Şifrenizle girin ya da davet isteyin.',
            OAUTH_RELAY_NO_ACCOUNT:
                'Apple e-posta adresinizi gizlediği için Messora, adresin ait olduğu hesabı ya da daveti bulamıyor. Davet edildiğiniz adresle giriş yapın, sonra Hesap → Güvenlik bölümünden Apple’ı bağlayın.',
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
        relayNotice:
            'Apple kendi adresinizi gizliyor: bu adrese gelen iletiler size yönlendirilir. Başka bir adreste hesabınız ya da davetiniz varsa o adresle giriş yapın ve Hesap → Güvenlik bölümünden Apple’ı bağlayın.',
    },
    offer: {
        title: 'Bir dahaki sefere şifresiz girin',
        body: 'Bu cihaza bir passkey ekleyin: parmak iziniz, yüzünüz ya da cihaz PIN’iniz yeter, şifre ve kod gerekmez.',
        add: 'Passkey ekle',
        later: 'Şimdi değil',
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
        addHint:
            'Kod onayından sonra tarayıcı parmak iziniz, yüzünüz ya da PIN’inizi sorar.',
        addedBody:
            'Bir sonraki girişinizde “{name}” ile şifre ve kod yazmadan girebilirsiniz.',
        removedBody: '“{name}” ile artık giriş yapılamaz.',
        cancelled: 'Tarayıcıdaki pencere kapatıldı ya da süresi doldu.',
    },
    linked: {
        title: 'Bağlı hesaplar',
        description:
            'GitHub, Google ya da Apple ile girin. Bağlamak ve kaldırmak için kimliğinizi yeniden doğrulamanız gerekir.',
        link: 'Bağla',
        unlink: 'Bağlantıyı kaldır',
        unlinkTitle: '{provider} bağlantısı kaldırılsın mı?',
        unlinkBody:
            'Artık onunla giriş yapamazsınız. Şifreniz çalışmaya devam eder.',
        linkedAs: '{email} olarak bağlı',
        relay: 'Apple adresinizi gizliyor ve bu adrese gelen iletileri size yönlendiriyor.',
        relayOff:
            'Apple’da bu adresin yönlendirmesini kapattınız: bu adrese gönderilen iletiler size ulaşmaz.',
        notLinked: 'Bağlı değil',
        linkedDone: '{provider} hesabı bağlandı.',
        unlinked: '{provider} hesabının bağlantısı kaldırıldı.',
    },
    admin: {
        nav: 'Giriş yöntemleri',
        accountNav: 'Hesabım',
        title: 'Giriş yöntemleri',
        description:
            'Firma kullanıcıları için GitHub, Google ve Apple ile giriş. Her biri, bilgilerini ekleyip açana kadar kapalıdır.',
        allowSignup: 'GitHub, Google ya da Apple ile kayda izin ver',
        allowSignupHint:
            'Hesabı olmayan biri kayda bir sağlayıcıyla başlayabilir (doğrulanmış adresi kullanılır).',
        emailCode: 'Yeni cihazda e-posta kodu iste',
        emailCodeHint:
            'İki adımlı doğrulaması kapalı olanlar, tanınmayan bir cihazda şifreden sonra e-postayla gelen kodu girer. Açmadan önce platform ayarlarından bir deneme e-postası gönderin.',
        mailMissing:
            'Platformun e-posta göndericisi ayarlı değil; bu yüzden açılamaz.',
        olderApps: 'Eski uygulama sürümlerine izin ver',
        olderAppsHint:
            '{version} öncesi sürümler kod adımını bilmez ve şimdilik kodsuz girer. {version} mağazalarda yayınlanınca bunu kapatın ya da en düşük uygulama sürümünü {version} yapın.',
        olderOpen: 'Şu an kodsuz girebilen eski sürümler: {platforms}',
        olderClosed: 'Şu an hiçbir eski sürüm kodsuz giremez.',
        appPasskeys: 'Mobil uygulamada passkey',
        appPasskeysHint:
            'Açılırken sunucu, ana alan adındaki iki bağlantı dosyasını denetler.',
        appPasskeysMissing:
            'Önce sunucuda uygulama kimliklerini ayarlayın. Eksik: {missing}',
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
        apple: {
            keySet: 'Özel anahtar kayıtlı — değiştirmek için yenisini yapıştırın',
            keyUnset: 'Özel anahtar girilmedi',
            servicesId: 'Services ID',
            teamId: 'Team ID',
            keyId: 'Key ID',
            key: 'Özel anahtar (.p8)',
            keyHint:
                '.p8 dosyasının tüm içeriğini yapıştırın. Apple dosyayı yalnızca bir kez indirtir; Messora anahtarı şifreli saklar ve bir daha göstermez.',
            returnUrl: 'Return URL',
            returnUrlHint:
                'Bu adresi Services ID’ye, alan adı olarak {domain} ile birlikte kaydedin.',
            notificationUrl: 'Bildirim adresi',
            notificationHint:
                'Uygulamanın birincil App ID’sine kaydedin (Server-to-Server Notification Endpoint). Biri bağlantıyı sonlandırdığında Apple buraya bildirir.',
            bundleId: 'iOS bundle ID',
            bundleHint:
                'Girilmezse iOS uygulaması Apple ile girişi, App Store kuralı gereği Google ile girişi de göstermez.',
            test: 'Anahtarı sına',
            notSigned:
                'Kayıtlı anahtar imza atamıyor. .p8 dosyasını yeniden yapıştırın.',
            removeKey: 'Anahtarı sil',
            check: {
                accepted: 'Apple, {id} için anahtarı kabul ediyor.',
                refused:
                    'Apple, {id} için anahtarı reddediyor. Kimlikleri ve anahtarın bu uygulama için “Sign in with Apple” yetkisi olduğunu kontrol edin.',
                unknown:
                    'Apple {id} için yanıt vermedi. Daha sonra yeniden deneyin.',
            },
        },
        accountTitle: 'Hesabım',
        accountDescription:
            'Bilgileriniz, panelin görünümü ve bu panele nasıl girdiğiniz.',
        accountProfile: 'Bilgilerim',
        accountName: 'Ad',
        accountEmail: 'E-posta',
        accountMfa: 'İki adımlı doğrulama',
        accountSessionEnds: 'Bu oturumun bitişi',
        accountAppearance: 'Dil ve görünüm',
        accountAppearanceHint:
            'Seçince hemen uygulanır, yalnızca bu tarayıcıda geçerlidir.',
    },
};
export default signin;

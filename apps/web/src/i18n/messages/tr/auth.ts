import type { Messages } from '../en';

const auth: Messages['auth'] = {
    brokenLink:
        'Bağlantı eksik ya da bozuk. E-postadaki bağlantının tamamını açın.',
    email: 'E-posta',
    password: 'Şifre',
    newPassword: 'Yeni şifre',
    yourName: 'Adınız',
    passwordHint:
        'En az 12 karakter. Yaygın şifrelerden ve e-posta adresinizden kaçının.',
    shell: {
        tagline: 'Konuşmak, satmanın en kısa yolu.',
        intro: 'WhatsApp’taki satış, destek ve kampanyalarınız tek panelde. Yapay zekâ ekibinizin yanında çalışır, emin olmadığında size devreder.',
        chatCustomer: 'Merhaba, 42 numara siyah bot stokta var mı?',
        chatReply:
            'Var! Bugün sipariş verirseniz yarın kargoda. Bağlantıyı göndereyim mi?',
        aiChip: 'AI cevapladı · 2 sn',
        conversation: 'Örnek WhatsApp konuşması',
        value1: 'Tüm sohbetler, kampanyalar ve kişiler tek yerde',
        value2: 'Cevaplayan, emin olmadığında devreden yapay zekâ',
        value3: 'WhatsApp Cloud API ile izne saygılı kampanyalar',
        privacy: 'Gizlilik',
        terms: 'Koşullar',
        language: 'Dil',
        legal: 'Yasal',
        home: 'Messora ana sayfa',
    },
    passwordField: {
        show: 'Şifreyi göster',
        hide: 'Şifreyi gizle',
        capsLock: 'Caps Lock açık.',
        strength: 'Güç: {label}',
        weak: 'zayıf',
        fair: 'orta',
        good: 'iyi',
        strong: 'güçlü',
        tooShort: '{count} karakter daha|{count} karakter daha',
        tipWeak:
            'Uzatın: kısa bir cümle hem akılda kalır hem tahmin edilmesi zordur.',
        tipPersonal:
            'Adınızı, e-postanızı ya da şirketinizin adını içeriyor; bunlar kolay tahmin edilir. Başka kelimeler ekleyin.',
        tipCommon:
            'Çok kullanılan bir kelime içeriyor. Başka kelimeler ekleyin.',
        tipFair:
            'Az kaldı: birkaç kelime ya da sembol daha tahmini çok zorlaştırır.',
        tipGood: 'İyi. Daha uzunu daha da iyi.',
        tipStrong: 'Harika bir şifre.',
    },
    offline:
        'Bağlantı kurulamadı, bir şey gönderilmedi. İnternetinizi kontrol edip yeniden deneyin.',
    validation: {
        required: 'Bu alanı doldurun.',
        email: 'Geçerli bir e-posta adresi girin; örneğin ad@firma.com.',
        passwordMin: 'En az 12 karakter kullanın.',
        terms: 'Devam etmek için koşulları kabul edin.',
        code: '6 haneli kodu girin.',
        summary:
            'Devam etmeden önce {count} alanı kontrol edin:|Devam etmeden önce {count} alanı kontrol edin:',
    },
    slug: {
        required: 'Paneliniz için bir adres seçin.',
        too_short: 'En az 3 karakter kullanın.',
        too_long: 'En fazla 30 karakter kullanın.',
        invalid_chars: 'Yalnızca küçük harf, rakam ve tire kullanın.',
        edge_hyphen: 'Adres tireyle başlayamaz ya da bitemez.',
        double_hyphen: 'Yan yana iki tire kullanmayın.',
        reserved: 'Bu adres ayrılmış. Başka bir adres deneyin.',
        taken: 'Bu adres kullanımda.',
        available: 'Kullanılabilir.',
        checking: 'Kontrol ediliyor…',
    },
    login: {
        title: 'Giriş yap',
        titleTenant: '{name} paneline giriş',
        description: 'Messora’ya tekrar hoş geldiniz.',
        descriptionTenant: 'Tekrar hoş geldiniz. İş e-postanızla giriş yapın.',
        submit: 'Giriş yap',
        forgot: 'Şifrenizi mi unuttunuz?',
        remember: 'Beni hatırla',
        passwordChanged: 'Şifreniz değiştirildi. Yeni şifrenizle giriş yapın.',
        accountDeleted:
            'Hesabınız silinmek üzere planlandı ve tüm cihazlardaki oturumlarınız kapatıldı. E-postadaki tarihten önce yeniden giriş yaparsanız silme iptal edilir.',
        expired: 'Giriş denemesinin süresi doldu. Lütfen yeniden giriş yapın.',
        joined: 'Firmaya katıldınız. Devam etmek için giriş yapın.',
        verified: 'E-posta adresiniz doğrulandı. Şimdi giriş yapabilirsiniz.',
        noAccount: 'Messora’da yeni misiniz?',
        signup: 'Hesap oluşturun',
        notVerifiedTitle: 'Önce e-posta adresinizi doğrulayın',
        notVerifiedBody:
            'Kayıt olurken gönderdiğimiz bağlantıyı açın ya da yenisini isteyin.',
        resetRequiredTitle: 'Yeni bir şifre belirleyin',
        resetRequiredBody:
            'Güvenliğiniz için yeni bir şifre gerekiyor. Size bir sıfırlama bağlantısı gönderdik; şimdi de isteyebilirsiniz.',
        resetRequiredLink: 'Şifremi sıfırla',
    },
    verify: {
        title: 'İki adımlı doğrulama',
        description: 'Doğrulama uygulamanızdaki 6 haneli kodu girin.',
        recoveryDescription:
            'İki adımlı doğrulamayı açarken kaydettiğiniz kurtarma kodlarından birini girin.',
        recoveryCode: 'Kurtarma kodu',
        authenticatorCode: 'Doğrulama kodu',
        digit: '{total} haneden {n}. hane',
        submit: 'Doğrula',
        useApp: 'Bunun yerine doğrulama uygulamasını kullan',
        useRecovery: 'Bunun yerine kurtarma kodu kullan',
        backToSignIn: 'Başka bir hesapla giriş yap',
    },
    emailCode: {
        title: 'E-postanıza gelen kod',
        sentTo: 'Bu cihazı ilk kez kullanıyorsunuz. {email} adresine 6 haneli bir kod gönderdik; 10 dakika geçerlidir.',
        spam: 'Kod gelmediyse gereksiz (spam) klasörüne bakın.',
        notSentTitle: 'Kod gönderilemedi',
        notSent:
            'E-posta şu anda gönderilemiyor. Yeniden gönderin ya da geri dönüp başka bir yöntemle giriş yapın.',
        label: 'E-postadaki kod',
        submit: 'Giriş yap',
        resend: 'Kodu yeniden gönder',
        resendIn: '{seconds} sn sonra yeniden gönder',
        resent: 'Yeni bir kod gönderdik. Önceki kod artık geçmez.',
        back: 'Başka bir yöntemle giriş yap',
    },
    signup: {
        metaTitle: 'Hesap oluştur',
        title: 'Messora ile başlayın',
        description:
            '14 gün ücretsiz, kart gerekmez. Paneliniz bir dakikada hazır.',
        name: 'Ad soyad',
        email: 'İş e-postası',
        emailHint: 'Doğrulama bağlantısını bu adrese göndereceğiz.',
        password: 'Şifre',
        company: 'Firma adı',
        companyPlaceholder: 'Örn. Easy Trade',
        terms: '{terms} ve {privacy} kabul ediyorum.',
        termsField: 'Kullanım koşulları',
        termsLink: 'Kullanım koşullarını',
        privacyLink: 'aydınlatma metnini',
        country: 'Firmanın ülkesi',
        countryPlaceholder: 'Ülke seçin',
        countryHint: 'Faturalarınızın para birimini ve vergisini belirler.',
        countryBillingTry:
            'Faturalandırma Türk lirası ile, KDV ayrıca eklenir.',
        countryBillingUsd: 'Faturalandırma ABD doları ile.',
        kvkkLink: 'KVKK aydınlatma metni',
        submit: 'Hesap oluştur',
        haveAccount: 'Zaten hesabınız var mı?',
        signin: 'Giriş yapın',
        soonTitle: 'Kayıt şu anda kapalı',
        soonBody:
            'Şu an yeni çalışma alanı açılamıyor. Bize yazın, sizinkini biz kuralım.',
        soonContact: 'Bize yazın',
        soonBack: 'Girişe dön',
    },
    verifyEmail: {
        sentMetaTitle: 'E-postanızı kontrol edin',
        sentTitle: 'E-postanızı kontrol edin',
        sentBody:
            '{email} adresine bir doğrulama bağlantısı gönderdik. Hesabınızı etkinleştirmek için bağlantıyı açın.',
        sentBodyGeneric:
            'Size bir doğrulama bağlantısı gönderdik. Hesabınızı etkinleştirmek için bağlantıyı açın.',
        sentHint:
            'Gelmesi bir dakika sürebilir. Göremiyorsanız istenmeyen klasörüne bakın.',
        resend: 'Bağlantıyı yeniden gönder',
        resendIn: '{seconds} sn sonra yeniden gönder',
        resent: 'Yeni bağlantı yolda.',
        emailLabel: 'E-posta adresi',
        wrongEmail: 'Adres yanlış mı? Yeniden kaydolun',
        metaTitle: 'E-posta doğrulama',
        successTitle: 'E-postanız doğrulandı',
        successBody:
            '{workspace} paneliniz hazır. Devam etmek için giriş yapın.',
        successBodyGeneric: 'Hesabınız hazır. Devam etmek için giriş yapın.',
        continue: 'Girişe devam et',
        expiredTitle: 'Bu bağlantının süresi doldu',
        expiredBody:
            'Doğrulama bağlantıları 24 saat geçerlidir. Aşağıdan yenisini isteyin.',
        invalidTitle: 'Bu bağlantı çalışmıyor',
        invalidBody:
            'Daha önce kullanılmış ya da eksik kopyalanmış olabilir. Aşağıdan yenisini isteyin.',
        alreadyTitle: 'Zaten doğrulanmış',
        alreadyBody: 'Bu adres zaten doğrulanmış. Giriş yapabilirsiniz.',
    },
    invite: {
        code: 'Kod (doğrulama uygulaması ya da kurtarma kodu)',
        metaTitle: 'Daveti kabul et',
        title: 'Messora’ya katılın',
        titleWorkspace: '{workspace} ekibine katılın',
        invitedAs: '{role} rolüyle davet edildiniz.',
        invitedBy: '{name} sizi davet etti',
        workspace: 'Çalışma alanı',
        role: 'Rol',
        expires: 'Son geçerlilik',
        accept: 'Davetinizi kabul edin.',
        incomplete: 'Bu davet bağlantısı eksik.',
        invalidTitle: 'Bu davet çalışmıyor',
        askAdmin: 'Bir yöneticiden yeni bir davet isteyin.',
        submit: 'Katıl',
        existingAccount:
            'Zaten bir Messora hesabınız var. Bu çalışma alanına katılmak için hesabınızın şifresini girin.',
        submitExisting: 'Giriş yap ve katıl',
    },
    forgot: {
        metaTitle: 'Şifre sıfırlama',
        title: 'Şifrenizi sıfırlayın',
        description:
            'Yeni bir şifre belirlemeniz için size e-postayla bir bağlantı göndereceğiz.',
        submit: 'Sıfırlama bağlantısı gönder',
        noEmail:
            'Bu kurulumda e-posta yapılandırılmamış. Erişiminizi sıfırlaması için bir sahibe ya da yöneticiye başvurun.',
        backToSignIn: 'Girişe dön',
        sent: 'Bu adrese ait bir hesap varsa şifre sıfırlama bağlantısı gönderdik. Gelen kutunuzu kontrol edin.',
        sentTitle: 'Gelen kutunuzu kontrol edin',
        sentBody:
            '{email} adresine ait bir hesap varsa sıfırlama bağlantısı yolda. Bağlantı 30 dakika geçerlidir.',
        tryAgain: 'Başka bir adres kullan',
    },
    reset: {
        title: 'Yeni şifre belirleyin',
        description: 'Tüm cihazlardaki oturumlarınız kapatılacak.',
        submit: 'Yeni şifreyi kaydet',
        expiredTitle: 'Bu sıfırlama bağlantısının süresi doldu',
        expiredBody:
            'Sıfırlama bağlantıları bir saat ve yalnızca bir kez geçerlidir. Yenisini isteyin ve en son e-postadaki bağlantıyı kullanın.',
        requestNew: 'Yeni bağlantı iste',
    },
    workspace: {
        metaTitle: 'Çalışma alanı seçin',
        title: 'Çalışma alanı seçin',
        description:
            'Birden fazla çalışma alanının üyesisiniz. Hangisine geçmek istersiniz?',
        current: 'Şu anki',
        open: '{name} panelini aç',
        role: 'Rol: {role}',
        unavailableTitle: 'Tek çalışma alanı',
        unavailableBody:
            'Tek bir çalışma alanının üyesisiniz. Panelinize devam edin.',
        continue: 'Panele devam et',
        signOut: 'Çıkış yap',
    },
    suspended: {
        title: 'Bu çalışma alanı askıya alındı',
        body: 'Şu anda giriş yapılamıyor. Messora destek ekibine ya da çalışma alanının sahibine başvurun.',
    },
    confirmEmail: {
        metaTitle: 'Yeni adresinizi doğrulayın',
        title: 'Yeni e-posta adresinizi doğrulayın',
        submit: 'Adresi doğrula',
        successTitle: 'E-posta adresiniz değişti',
        successBody: 'Yeni adresinizle yeniden giriş yapın.',
        invalidTitle: 'Bu bağlantı çalışmıyor',
        invalidBody:
            'Süresi dolmuş ya da daha önce kullanılmış olabilir. Değişikliği profilinizden yeniden isteyin.',
        continue: 'Girişe devam et',
    },
};
export default auth;

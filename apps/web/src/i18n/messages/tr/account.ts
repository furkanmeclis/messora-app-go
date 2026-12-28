import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Profil',
        description: 'Ekibinize nasıl göründüğünüz.',
        personalDetails: 'Kişisel bilgiler',
        name: 'Ad soyad',
        role: 'Rol',
        timezone: 'Saat dilimi',
        language: 'Dil',
        saved: 'Profil kaydedildi.',
        email: 'E-posta adresi',
        emailHint: 'Tüm çalışma alanlarındaki giriş adresiniz.',
        regional: 'Dil ve bölge',
        regionalHint: 'Paneldeki tarih ve saatler bunlara göre gösterilir.',
        localTime: 'Yerel saatiniz: {time}',
        country: 'Bölgeniz',
        countryPlaceholder: 'Ülke seçin',
        countryHint:
            'Diliniz ve saat diliminiz için öneri sunar, hangi yasal metinleri göreceğinizi belirler. Faturalandırma firmanın bölgesine göredir.',
        useRegionDefaults: '{language} ve {timezone} saati de kullanılsın mı?',
        useRegionDefaultsAction: 'Kullan',
        memberSince: '{date} tarihinden beri üye',
        personalTheme: 'Renk düzeniniz',
        personalThemeHint: 'Yalnızca sizin için, bu cihazda.',
    },
    emailChange: {
        open: 'E-posta adresini değiştir',
        title: 'E-posta adresinizi değiştirin',
        description:
            'Tüm çalışma alanlarında {current} ile giriş yapıyorsunuz. Yeni adrese bir doğrulama bağlantısı göndeririz; bağlantıyı açtığınızda değişiklik uygulanır.',
        newEmail: 'Yeni e-posta adresi',
        submit: 'Doğrulama bağlantısı gönder',
        sent: '{email} adresini kontrol edin: değişikliği oradaki bağlantıyla onaylayın.',
    },
    security: {
        title: 'Güvenlik',
        description: 'Şifre, iki adımlı doğrulama ve açık oturumlar.',
        signedIn: 'Açık oturumlar',
        mfaRequiredTitle: 'İki adımlı doğrulama zorunlu',
        mfaRequiredBody:
            'Rolünüz bir doğrulayıcı uygulama kullanmanızı gerektiriyor. Panele devam etmek için aşağıdan kurulumu tamamlayın.',
    },
    password: {
        title: 'Şifre',
        description:
            'Şifrenizi değiştirdiğinizde diğer tüm cihazlardan çıkış yapılır.',
        current: 'Mevcut şifre',
        new: 'Yeni şifre',
        newHint: 'En az 12 karakter.',
        show: 'Şifreyi göster',
        hide: 'Şifreyi gizle',
        strength: { weak: 'Zayıf', fair: 'Orta', good: 'İyi', strong: 'Güçlü' },
        submit: 'Şifreyi değiştir',
        changed: 'Şifre değiştirildi. Diğer oturumlar kapatıldı.',
    },
    sessions: {
        title: 'Cihazlar ve oturumlar',
        description:
            'Telefon ve tabletlerinizdeki Messora mobil uygulaması ve hesabınızda oturumu açık tarayıcılar.',
        browsers: 'Tarayıcılar',
        thisDevice: 'Bu cihaz',
        unknownAddress: 'Bilinmeyen adres',
        lastActive: '{ip} · son etkinlik {time}',
        signOut: 'Çıkış yap',
        signOutOthers: 'Diğer tüm oturumları kapat',
        unknownDevice: 'Bilinmeyen cihaz',
        browser: 'Tarayıcı',
        browserOn: '{os} üzerinde {browser}',
        ended: 'Oturum kapatıldı.',
        othersEnded: 'Diğer tüm oturumlar kapatıldı.',
        signOutOthersTitle: 'Diğer tüm oturumlar kapatılsın mı?',
        signOutOthersText:
            'Bu cihazda oturumunuz açık kalır. Diğer tüm cihazlarda yeniden giriş yapmak gerekir. Tanınan cihazların hepsi unutulur.',
    },
    devices: {
        title: 'Mobil uygulama',
        app: 'Messora uygulaması {version}',
        platform: {
            android: 'Android',
            ios: 'iOS',
        },
        unnamed: 'Telefon ya da tablet',
        push: 'Bildirimler açık',
        lastActive: 'Son etkinlik {time}',
        signOut: 'Çıkış yap',
        confirmTitle: '{name} cihazından çıkış yapılsın mı?',
        confirmBody:
            'Bu cihazdaki uygulamanın oturumu hemen kapanır ve artık bildirim almaz. Yeniden giriş için şifreniz gerekir.',
        ended: 'Cihazın oturumu kapatıldı.',
    },
    recognized: {
        title: 'Tanınan cihazlar',
        description:
            'İki adımlı doğrulama kapalıyken bu cihazlarda giriş için şifreniz yeterlidir. Diğerlerinde e-postanıza bir kod gönderilir.',
        thisDevice: 'Bu cihaz',
        app: 'Mobil uygulama',
        lastUsed: 'Son giriş {time}, {until} tarihine kadar tanınır',
        forget: 'Unut',
        forgotten: 'Cihaz unutuldu. Bir sonraki girişte kod istenecek.',
    },
    twoFactor: {
        title: 'İki adımlı doğrulama',
        description:
            'Girişte, 1Password, Google Authenticator veya Aegis gibi bir doğrulayıcı uygulamadan alınan kod da istenir.',
        on: 'Açık',
        off: 'Kapalı',
        qrAlt: 'Doğrulayıcı uygulamanız için QR kod',
        scan: 'QR kodu okutun ya da bu anahtarı elle girin:',
        code: 'Uygulamadaki kod',
        turnOn: 'Aç',
        turnOff: 'Kapat',
        setUpNow: 'Şimdi kur',
        newCodes: 'Yeni kurtarma kodları',
        turnedOff: 'İki adımlı doğrulama kapatıldı.',
        recoveryIntro:
            'Bu kurtarma kodlarını güvenli bir yerde saklayın. Telefonunuzu kaybederseniz her biri bir kez kullanılabilir.',
        recoveryWarning: 'Bu kodlar bir daha gösterilmeyecek.',
        recoveryCopied: 'Kurtarma kodları kopyalandı',
        savedThem: 'Kaydettim',
        enterCode: 'Uygulamanın şu an gösterdiği kodu girin:',
        newCodesTitle: 'Yeni kurtarma kodları oluşturulsun mu?',
        newCodesText:
            'Daha önce kaydettiğiniz kodlar hemen geçersiz olur. Yeni kodları hemen saklayın; yalnızca bir kez gösterilir.',
        turnOffTitle: 'İki adımlı doğrulama kapatılsın mı?',
        turnOffText:
            'Bundan sonra giriş için yalnızca şifreniz yeterli olur. Firmanız iki adımlı doğrulamayı zorunlu tutuyorsa hemen yeniden kurmanız gerekir.',
        recoveryTitle: 'İki adımlı doğrulama açık. Kurtarma kodlarınız',
    },
    reauth: {
        title: 'Kimliğinizi doğrulayın',
        description:
            'Bu işlem için yeniden doğrulama gerekiyor. Doğrulama 10 dakika geçerli kalır.',
        password: 'Şifre',
        code: '…ya da doğrulayıcı uygulamadaki kod',
        confirm: 'Onayla',
    },
    deletion: {
        title: 'Hesabı sil',
        intro: 'Hesabınız, talep ettiğiniz günden {days} gün sonra silinir. Bu süre içinde yeniden giriş yaparsanız silme iptal edilir. Süre dolduktan sonra işlem geri alınamaz.',
        cancelled:
            '{date} tarihinde yeniden giriş yaptığınız için hesap silme talebiniz iptal edildi. Hesabınız olduğu gibi duruyor.',
        whatSessions: 'Tüm cihazlardaki oturumlarınız hemen kapatılır.',
        whatErase:
            '{days} gün sonra profiliniz, giriş yöntemleriniz, geçiş anahtarlarınız, cihazlarınız, bildirim ayarlarınız ve oluşturduğunuz API anahtarları silinir.',
        whatWorkspaces:
            'Başka bir sahiple paylaştığınız çalışma alanları sizsiz devam eder. Tek sahibi olduğunuz bir çalışma alanı için seçim sizin: başka bir üyeye devredin ya da hesabınızla birlikte silin.',
        whatKept:
            'Yasaların gerektirdiği faturalar ve diğer fatura kayıtları iletişim bilgileriniz olmadan saklanır. Denetim kayıtlarında yalnızca anonim bir kimlik kalır. Yedekler {backupDays} gün içinde üzerine yazılır.',
        button: 'Hesabımı sil…',
        notAllowed:
            'Platform yöneticileri hesaplarını buradan silemez. Önce başka bir yöneticiden yönetici erişiminizi kaldırmasını isteyin.',
        dialogTitle: 'Hesabınız silinsin mi?',
        dialogDescription:
            'Şifrenizle onaylayın. {days} gün içinde yeniden giriş yaparak iptal edebilirsiniz.',
        workspaces: 'Çalışma alanlarınız',
        workspacesHint:
            'Tek sahibi olduğunuz her çalışma alanına ne olacağını seçin.',
        actions: {
            leave: 'Ayrıl',
            transfer: 'Devret',
            delete: 'Çalışma alanını sil',
        },
        actionHints: {
            leave: 'Bu çalışma alanından ayrılırsınız; diğer sahipleriyle devam eder.',
            transfer:
                'Seçtiğiniz üye hemen sahip olur. Silmeyi iptal etseniz de bu değişiklik kalır.',
            delete: 'Hesabınızla birlikte silinir: WhatsApp numaralarının bağlantısı kesilir, kampanyalar ve otomasyonlar durur, abonelik sona erer ve çalışma alanının verileri silinir.',
        },
        newOwner: 'Yeni sahip',
        password: 'Şifre',
        code: 'Doğrulayıcı uygulama veya kurtarma kodu',
        codeHint: 'Hesabınızda iki adımlı doğrulama açık.',
        reason: 'Neden ayrılıyorsunuz? (isteğe bağlı)',
        confirm:
            'Bu süre dolmadan yeniden giriş yapmazsam hesabımın {days} gün sonra kalıcı olarak silineceğini anlıyorum.',
        confirmWithWorkspaces:
            'Bu süre dolmadan yeniden giriş yapmazsam hesabımın ve {workspaces} çalışma alanlarının {days} gün sonra kalıcı olarak silineceğini anlıyorum.',
        submit: 'Hesabımı sil',
        wrongPassword: 'Şifre yanlış.',
    },
};
export default account;

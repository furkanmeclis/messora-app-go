import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Kanallar',
    description: 'Bağlı WhatsApp hesaplarınız ve telefon numaralarınız.',
    loading: 'Yükleniyor',
    accounts: {
        title: 'WhatsApp hesapları',
        description:
            'Numaralarınızın bağlı olduğu WhatsApp Business hesapları.',
        label: 'WhatsApp hesapları',
        empty: 'Bağlı WhatsApp hesabı yok',
        emptyManage:
            'Mesaj, şablon ve kampanya göndermek için bir WhatsApp Business hesabı bağlayın.',
        emptyAsk:
            'Bir WhatsApp Business hesabı bağlaması için yöneticinize başvurun.',
        statuses: {
            active: 'Etkin',
            error: 'Hata',
            disabled: 'Devre dışı',
            disconnected: 'Bağlantı kesik',
        },
        disconnected: {
            reconnect: 'Yeniden bağla',
            reconnectHint:
                'Meta penceresinde aynı WhatsApp Business hesabını ve numarayı seçin. Bekleyen yanıtlar gönderilir, duraklatılan kampanyalar kaldığı yerden devam eder.',
            reconnectManaged: 'Yeniden bağla',
            reconnectManagedHint:
                'Bu numarayı sizin için Messora bağladı; Meta penceresi açılmaz. Bekleyen yanıtlar gönderilir, duraklatılan kampanyalar kaldığı yerden devam eder.',
            reconnectOwnHint:
                'Yeni bir erişim anahtarı girin. Bekleyen yanıtlar gönderilir, duraklatılan kampanyalar kaldığı yerden devam eder.',
            since: '{when} tarihinden beri mesaj gönderilmiyor. Gelen kutusundan yazılanlar bekliyor, kampanyalar duraklatıldı.',
            reasons: {
                partner_removed:
                    'Bağlantı, WhatsApp Business uygulamasından ya da Business Manager’dan kaldırılmış.',
                app_uninstalled:
                    'Messora uygulaması WhatsApp Business hesabından kaldırılmış.',
                offboarded:
                    'WhatsApp bu numaranın bağlantısını sonlandırmış. WhatsApp Business uygulaması uzun süre açılmadığında ya da başka bir telefona taşındığında olabilir.',
                token_lost: 'Meta, hesabın erişim iznini artık kabul etmiyor.',
            },
        },
        noAppSecret: 'Uygulama gizli anahtarı yok',
        wabaId: 'WABA ID',
        appId: 'Uygulama ID',
        lastSynced: 'Son eşitleme',
        connected: 'Bağlanma',
        sync: 'Eşitle',
        synced: '{numbers} telefon numarası ve {templates} şablon eşitlendi.',
        enable: 'Etkinleştir',
        disable: 'Devre dışı bırak',
        lastErrorHint:
            'Bağlantı düzelene kadar gönderimler hemen başarısız olur.',
        viewTemplates: 'Şablonları görüntüle',
    },
    connect: {
        open: 'Hesap bağla',
        title: 'WhatsApp Business hesabı bağlayın',
        description:
            'whatsapp_business_messaging ve whatsapp_business_management izinlerine sahip, süresiz bir sistem kullanıcısı token’ı kullanın. Messora bir şey kaydetmeden önce token’ı Meta ile doğrular.',
        name: 'Ad',
        namePlaceholder: 'Ana marka',
        wabaId: 'WhatsApp Business Hesap ID',
        digitsOnly: 'Yalnızca rakam',
        wabaIdHint:
            'Yalnızca rakam; Meta Business Suite → WhatsApp hesapları bölümünde bulunur.',
        accessToken: 'Erişim token’ı',
        accessTokenHint: 'Şifrelenerek saklanır; bir daha gösterilmez.',
        appId: 'Uygulama ID (App ID)',
        appIdHint: 'Meta uygulamanız: App settings → Basic.',
        appSecret: 'Uygulama gizli anahtarı (App secret)',
        appSecretHint:
            "App ID ile aynı sayfada. Uygulamanızın gönderdiği her webhook'un imzasını doğrular; şifrelenerek saklanır, bir daha gösterilmez.",
        submit: 'Bağla',
        done: 'Hesap bağlandı. Telefon numaraları ve şablonlar içe aktarıldı.',
    },
    edit: {
        open: 'Düzenle / token değiştir',
        title: '{name} hesabını düzenle',
        description:
            'Mevcut gizli bilgiyi korumak için alanı boş bırakın. Yeni token önce Meta ile doğrulanır.',
        nameHint: 'Bu ad yalnızca Messora’da görünür.',
        name: 'Ad',
        accessToken: 'Yeni erişim token’ı',
        accessTokenHint:
            'Önce Meta ile kontrol edilir (geçerlilik, izinler, süre). Çalışan bir token hesabı hemen yeniden etkinleştirir.',
        appIdHint:
            "App ID ve gizli anahtar girilirse Messora token'ın bitiş tarihini okuyabilir ve kısa ömürlü kullanıcı token'larını 60 günlük token'a çevirir.",
        appSecret: 'Yeni uygulama gizli anahtarı',
        secretConfigured: 'Uygulama gizli anahtarı tanımlı.',
        noSecret:
            "Henüz uygulama gizli anahtarı yok: eklenene kadar webhook'lar reddedilir.",
        disabled: 'Hesap devre dışı bırakıldı.',
        enabled: 'Hesap etkinleştirildi.',
        credentialsUpdated: 'Kimlik bilgileri güncellendi.',
        updated: 'Hesap güncellendi.',
    },
    token: {
        permanent: 'Kalıcı token',
        until: '{date} tarihine kadar geçerli',
        expired: "Token'ın süresi doldu",
        unknown: 'Token kontrol edilmedi',
        systemUser: 'System User token',
        type: '{type} token',
        checkedAt: 'Kontrol: {date}',
        neverChecked: 'Hiç kontrol edilmedi',
        check: 'Bağlantıyı kontrol et',
        checkOk: 'Bağlantı çalışıyor.',
        checkFailed: "Meta token'ı reddetti; hesaba bakın.",
        replace: "Token'ı değiştir",
        code: 'Kod {code}',
        metaSays: 'Meta’nın mesajı: {text}',
        problemHint:
            'Bağlantı yenilenene kadar bu hesaptan gönderim yapılamaz. Sıradaki mesajlar bu sebeple başarısız olur.',
    },
    guide: {
        title: 'Süresi hiç dolmayan token alın',
        why: "Uygulama panelinden veya Graph Explorer'dan kopyalanan token'lar birkaç saat ya da gün içinde dolar ve hesap gönderimi durdurur. System User token'ının süresi dolmaz.",
        step1: 'Meta İşletme Ayarları → Kullanıcılar → Sistem kullanıcıları bölümünü açın ve Yönetici rolüyle bir sistem kullanıcısı ekleyin.',
        step2: 'Varlık atayın: WhatsApp hesabınız (Tam kontrol) ve Meta uygulamanız.',
        step3: '"Yeni token oluştur"a tıklayın, uygulamanızı seçin ve token süresini "Hiçbir zaman" yapın.',
        step4: 'whatsapp_business_messaging ve whatsapp_business_management izinlerini işaretleyin.',
        step5: "Token'ı kopyalayıp buraya yapıştırın. Messora kaydetmeden önce Meta ile kontrol eder.",
        open: 'İşletme Ayarları → Sistem kullanıcılarını aç',
    },
    disconnect: {
        open: 'Bağlantıyı kes',
        title: '{name} bağlantısı kesilsin mi?',
        blockedTitle: 'Bu hesap kaldırılamaz',
        description:
            "Hesabın telefon numaraları ve şablonları Messora'dan kaldırılır. Mesaj geçmişi olan hesaplar kaldırılamaz; bunun yerine devre dışı bırakın.",
        blockedDescription:
            '{reason} Konuşmalar ve teslim geçmişi bu hesabın numaralarına bağlı olduğundan hesap kalır; devre dışı bir hesap hiçbir şey göndermez ve daha sonra yeniden etkinleştirilebilir.',
        disableInstead: 'Bunun yerine devre dışı bırak',
        confirm: 'Bağlantıyı kes',
        done: 'Hesabın bağlantısı kesildi.',
    },
    phoneApp: {
        title: 'Telefonda da kullanılan numaralar',
        description:
            'Bu numaralar telefondaki WhatsApp Business uygulamasında da açık. İki taraftan yazılan mesajlar hem telefonda hem gelen kutusunda görünür.',
        limit: 'Saniyede en fazla {mps} mesaj gönderilir. Bu sınırı Meta koyar.',
        contacts: 'Telefon rehberi',
        history: 'Sohbet geçmişi',
        counts: '{messages} mesaj ve {contacts} yeni kişi aktarıldı.',
        contactStates: {
            pending: 'Meta henüz kabul etmedi, kendiliğinden yeniden denenir',
            requested: 'istendi; gelenler Kişiler’de görünür',
            transferred_earlier: 'daha önce istendi, yeniden istenmez',
            requested_elsewhere:
                'başka bir bağlantı üzerinden istenmiş, Messora’ya gelmez',
            failed: 'aktarılamadı, süresi doldu',
        },
        historyStates: {
            pending: 'Meta henüz kabul etmedi, kendiliğinden yeniden denenir',
            waiting: 'Meta’nın telefondan göndermesi bekleniyor',
            nothing: 'telefondan bir şey gelmedi',
            running: 'aktarılıyor, %{progress}',
            done: 'aktarıldı',
            declined: 'telefonda paylaşılmadı',
            transferred_earlier: 'daha önce istendi, yeniden istenmez',
            requested_elsewhere:
                'başka bir bağlantı üzerinden istenmiş, Messora’ya gelmez',
            failed: 'aktarılamadı, süresi doldu',
        },
        historyHints: {
            running:
                'Meta, aktarım sürerken telefondaki uygulamayı açık tutmanızı öneriyor.',
            nothing:
                'Şu ana kadar telefondan eski sohbet gelmedi. Telefonda eski sohbet yoksa Meta bir şey göndermez. Sonradan gelirse burada görünür.',
            declined:
                'Paylaşmak isterseniz telefondaki uygulamada bağlantıyı kesin ve numarayı yeniden bağlayın; geçmiş bir kez daha istenir.',
            failed: 'Eski sohbetler gelmedi. Yeni mesajlar ve telefondan yazdıklarınız gelmeye devam eder.',
        },
        help: {
            title: 'Telefonla birlikte kullanırken bilmeniz gerekenler',
            devices:
                'Bağlanırken Meta, telefona bağlı bilgisayar ve tabletleri çıkarır; sonra telefondan yeniden bağlayın. Windows için WhatsApp ve Wear OS desteklenmez.',
            open: 'Telefondaki uygulama yaklaşık 14 gün kullanılmazsa Meta bağlantıyı kesebilir.',
            notSynced:
                'Grup sohbetleri ile sesli ve görüntülü aramalar yalnızca telefonda kalır.',
            turnedOff:
                'Birebir sohbetlerde süreli mesajlar, tek seferlik görüntüleme ve canlı konum kapanır. Toplu mesaj listeleri kullanılamaz, eskileri yalnızca okunur.',
            media: 'Fotoğraf ve dosyalar yalnızca bağlanmadan önceki son 14 gün için gelir. Daha eskilerini telefondaki WhatsApp’ta açın.',
            disconnect:
                'Bağlantıyı kaldırmak için telefondaki uygulamada Ayarlar → Hesap → Business Platform bölümünü açıp bağlantıyı kesin.',
            gap: 'Sohbet geçmişi bir kez aktarılır. Bağlantıyı kesip numarayı yeniden bağlarsanız, aradaki sürede telefonda yazılan ve gelen mesajlar Messora’ya aktarılmaz; onları telefondaki WhatsApp’ta görürsünüz.',
        },
    },
    capacity: {
        title: 'Numara başına gönderim kapasitesi',
        description:
            'Kampanyası gönderen ya da bekleyen numaralar: Meta’nın üst sınırına göre anlık hız, kampanyalara kalan pay ve mesajlaşma limiti.',
        line: 'Hız {rate}/{ceiling} mesaj/sn · kampanyalara {capacity}',
        limit: '24 saatte mesajlaşma limiti {used}/{limit}',
        noLimit: 'Mesajlaşma limiti yok',
    },
    numbers: {
        title: 'Telefon numaraları',
        description:
            'Bir istek veya kampanya gönderen belirtmediğinde varsayılan numara kullanılır.',
        empty: 'Henüz telefon numarası yok. Numaralar bir hesap bağlandığında veya eşitlendiğinde içe aktarılır.',
        number: 'Numara',
        verifiedName: 'Doğrulanmış ad',
        account: 'Hesap',
        quality: 'Kalite',
        messagingLimit: 'Mesajlaşma limiti',
        throughput: 'Hız: {level}',
        throughputs: { STANDARD: 'standart', HIGH: 'yüksek' },
        perDay: '24 saatte {count} kişi',
        unlimited: 'Sınırsız',
        limitAssumed:
            'Meta mesajlaşma limitini henüz bildirmedi. Bildirene kadar kampanyalar günde en fazla {count} kişiye gider.',
        throughputMps: 'Gönderim hızı',
        coexistence: 'Telefonda da kullanılıyor',
        capWarning:
            'Bu numara WhatsApp Business uygulamasında da kullanıldığından Meta saniyede en fazla {mps} mesaja izin veriyor. Büyük kampanyalar daha uzun sürer.',
        perSecond: '{mps} mesaj/sn',

        nameStatus: {
            PENDING_REVIEW: 'Görünen ad incelemede',
            DECLINED: 'Görünen ad reddedildi',
            EXPIRED: 'Görünen adın süresi doldu',
        },
        newNameStatus: {
            PENDING_REVIEW: 'Yeni ad incelemede',
            DECLINED: 'Yeni ad reddedildi',
        },
        nameProblem: {
            pending_review:
                'Meta numaranın görünen adını hâlâ inceliyor. Onaylanana kadar mesajların çoğunu reddeder; bu kampanya için bekleyin. Durum WhatsApp Manager’da Hesap araçları, Telefon numaraları altındadır.',
            declined:
                'Meta numaranın görünen adını reddetti ve mesajlarını kabul etmiyor. Adı WhatsApp Manager’da Hesap araçları, Telefon numaraları altında değiştirin.',
            expired:
                'Numaranın görünen ad onayının süresi doldu ve Meta mesajlarını kabul etmiyor. Adı WhatsApp Manager’da Hesap araçları, Telefon numaraları altında yeniden gönderin.',
        },
        signalsChecked: 'Meta’dan okundu: {when}',
        default: 'Varsayılan',
        setDefault: 'Varsayılan yap',
        defaultChanged: 'Varsayılan numara değiştirildi.',
        notificationMode: 'Bildirim modu',
        notificationOnly: 'Yalnızca bildirim',
        notificationOffLabel: 'Gelen kutusu',
        notificationOn: 'Bildirim modu açıldı.',
        notificationOff:
            'Bildirim modu kapatıldı; numara yeniden gelen kutusunda.',
        notificationConfirmTitle:
            '{number} yalnızca bildirim için mi kullanılsın?',
        notificationConfirmBody:
            'Bu numaranın konuşmaları gelen kutusundan çıkar; Ora, otomasyonlar ve otomatik yanıtlar bu numarada yanıt vermez. Cevaplar yine kaydedilir ve webhook’larınıza gider (reply.received); İPTAL veya STOP gibi bir durdurma kelimesi alıcının iznini iptal eder.',
        notificationConfirm: 'Aç',
        qualities: {
            unknown: 'Bilinmiyor',
            high: 'Yüksek',
            medium: 'Orta',
            low: 'Düşük',
        },
    },
    webhook: {
        title: 'Webhook kurulumu',
        description:
            'Bu değerleri Meta App panelinde WhatsApp → Configuration bölümüne girin. Geri çağırma adresine herkese açık HTTPS üzerinden erişilebilmelidir.',
        signatureOff: 'İmza doğrulaması kapalı',
        signatureOffHint:
            "Hiçbir hesapta uygulama gizli anahtarı olmadığından Meta'dan gelen tüm webhook'lar reddediliyor: gelen mesaj ve teslim bilgisi alınmaz. Bir hesaba uygulama gizli anahtarını ekleyin (Düzenle / token değiştir).",
        callbackUrl: 'Geri çağırma adresi (Callback URL)',
        verifyToken: 'Doğrulama token’ı (Verify token)',
        copyCallbackUrl: 'Geri çağırma adresini kopyala',
        copyVerifyToken: 'Doğrulama token’ını kopyala',
        copied: '{label} kopyalandı',
        copyFailed:
            'Burada kopyalamaya izin verilmiyor; metni seçip kopyalayın.',
        fields: 'Abone olunacak alanlar',
    },
    meta: {
        tab: 'WhatsApp / Meta',
        title: 'WhatsApp / Meta bağlantısı',
        unavailable: {
            title: 'Yeni bağlantı şu anda kapalı',
            body: 'Bağlı numaralarınız çalışmaya devam eder. Yeni bir numara bağlamak için destek ekibimize yazın.',
            support: 'Destek talebi aç',
        },
        description:
            "Firmanızın kendi Meta uygulamasını bağlayın. Messora yalnızca sizin bilgilerinizi kullanır: Meta'nın webhook'ları size özel adrese gelir ve uygulama gizli anahtarınızla doğrulanır.",
        method: {
            title: 'Bağlantı yöntemi',
            ownApp: 'Kendi Meta uygulamanız',
            ownAppHint:
                "Bir Meta uygulaması oluşturup WhatsApp ürününü eklersiniz; App ID, App secret ve System User token'ını buraya girersiniz. Tam kontrol; şimdi kullanılabilir.",
            techProvider: 'Messora Tech Provider',
            soon: 'Yakında',
            techProviderHint:
                'Uygulama oluşturmadan, birkaç tıklamayla "Meta ile bağla". Meta, Messora\'yı Tech Provider olarak onayladığında açılacak.',
            techProviderHintOn:
                "Uygulama oluşturmadan, Messora'nın Meta uygulamasıyla birkaç tıklamada bağlanın.",
        },
        steps: {
            title: 'Kendi Meta uygulamanızı bağlayın',
            description: 'Adımları sırayla izleyin.',
            app: {
                title: 'Meta uygulaması oluşturun',
                body: 'Meta for Developers → My Apps → Create app ile Business türünde bir uygulama oluşturun ve WhatsApp ürününü ekleyin. App ID ve App secret, App settings → Basic sayfasındadır.',
                link: "Meta for Developers'ı aç",
            },
            token: {
                title: "System User token'ı oluşturun",
                body: 'Business Settings → System users bölümünde Admin rolünde bir sistem kullanıcısı ekleyin, ona uygulamanızı ve WhatsApp hesabınızı atayın; whatsapp_business_messaging ve whatsapp_business_management izinleriyle süresi dolmayan bir token üretin.',
            },
            account: {
                title: 'Bilgileri girin',
                body: "App ID, App secret, System User token'ı ve WhatsApp Business Hesap ID'niz. Messora bunları kaydetmeden önce Meta ile doğrular; gizli bilgiler şifrelenerek saklanır ve bir daha gösterilmez.",
                connect: 'Hesap bağla',
                another: 'Başka bir hesap bağla',
                manage: 'Bilgileri değiştirmek ve numaraları yönetmek için Kanallar sayfasına gidin.',
            },
            webhook: {
                title: "Uygulamanızda webhook'u ayarlayın",
                body: 'Uygulamanızda WhatsApp → Configuration → Webhook → Edit\'i açın, aşağıdaki geri çağırma adresini ve doğrulama token’ını yapıştırıp "Verify and save"e tıklayın. Ardından şu alanlara abone olun:',
            },
            test: {
                title: 'Bağlantıyı test edin',
                body: "Messora token'ı, telefon numaralarını ve uygulamanızın WhatsApp hesabındaki webhook aboneliğini kontrol eder (eksikse abone eder), ardından webhook gelip gelmediğini gösterir.",
            },
        },
        hostUrl: 'Alternatif adres',
        hostUrlHint:
            "Çalışma alanınızın kendi adresi de aynı webhook'ları kabul eder (mevcut kurulumlar için). Yukarıdaki geri çağırma adresini tercih edin: alan adınız değişse de değişmez.",
        rotate: {
            open: 'Yeni adres',
            title: 'Yeni webhook adresi oluşturulsun mu?',
            description:
                'Adres sızdıysa kullanın. Yeni geri çağırma adresini Meta uygulamanıza girin; eski adres seçtiğiniz süre boyunca çalışmaya devam eder.',
            grace: 'Eski adres',
            graceNone: 'hemen kapansın',
            graceDay: '24 saat çalışsın',
            grace3: '3 gün çalışsın',
            graceWeek: '7 gün çalışsın',
            confirm: 'Yeni adres oluştur',
            done: 'Yeni webhook adresi oluşturuldu. Meta uygulamanıza girin.',
            previousUntil: 'Önceki adres {date} tarihine kadar çalışır.',
        },
        verify: {
            open: 'Yeni doğrulama token’ı',
            title: 'Doğrulama token’ı yenilensin mi?',
            description:
                'Meta bunu yalnızca geri çağırma adresi doğrulanırken ister. Eski token hemen geçersiz olur; yeniden doğrularken yenisini girin.',
            confirm: 'Yenile',
            done: 'Doğrulama token’ı yenilendi.',
        },
        health: {
            title: 'Bağlantı durumu',
            description:
                "Uygulamanızın gönderdiği webhook'lardan Messora'nın gördükleri.",
            lastWebhook: 'Son webhook',
            never: 'Henüz yok',
            signatureFailures: 'Reddedilen imzalar',
            lastAt: 'son: {date}',
            mismatches: 'Bağlı olmayan hesaplara gelen olaylar',
            noSecret:
                "Henüz hiçbir hesapta uygulama gizli anahtarı yok; Meta'dan gelen tüm webhook'lar reddediliyor.",
            signatureHint:
                "Son webhook'ların imzası hatalıydı. App secret'ın, webhook'u buraya yönlendiren uygulamaya ait olduğunu kontrol edin.",
            mismatchHint:
                'Uygulamanız burada bağlı olmayan {waba} WhatsApp hesabı için olay gönderdi; bunlar işlenmedi. O hesabı bağlayın ya da uygulamanızda aboneliğini kaldırın.',
            tokens: "Erişim token'ları",
        },
        test: {
            button: 'Bağlantıyı test et',
            ok: 'Bağlantı çalışıyor.',
            failed: 'Test bir sorun buldu.',
            none: 'Önce bir hesap bağlayın; test hesap başına çalışır.',
            keys: {
                app_secret: 'Uygulama bilgileri',
                token: 'Erişim token’ı',
                phone_numbers: 'Telefon numaraları',
                subscription: 'Webhook aboneliği',
                webhook_target: 'Webhook adresi',
                webhook: "Gelen webhook'lar",
                inbound: 'Müşteri mesajları',
            },
            codes: {
                app_secret_missing:
                    "Uygulama gizli anahtarı kayıtlı değil; bu hesabın webhook'ları reddediliyor. Düzenle / token değiştir ile ekleyin.",
                app_id_missing:
                    'App ID kayıtlı değil; token uygulamanızla doğrulanamaz ve medyalı şablon oluşturulamaz.',
                app_ok: 'App ID ve App secret kayıtlı.',
                token_invalid: "Meta token'ı reddetti: {detail}",
                token_unchecked:
                    "Meta token'ın bitiş tarihini bildirmedi. App ID ile App secret'ın aynı uygulamaya ait olduğunu kontrol edin ya da System User token'ı kullanın.",
                token_other_app:
                    "Token {token_app} uygulamasına ait, {app_id} App ID'sine değil. Aynı uygulamanın System User token'ını kullanın.",
                token_expires:
                    "Token'ın süresi {expires_at} tarihinde doluyor. Süresi dolmayan bir System User token'ıyla değiştirin.",
                token_ok: 'Geçerli ve süresi dolmuyor.',
                numbers_error:
                    'Meta telefon numaralarını listelemeyi reddetti: {detail}',
                numbers_none:
                    'WhatsApp hesabında henüz telefon numarası yok; WhatsApp Manager’dan ekleyin.',
                numbers_ok: '{count} telefon numarası bulundu.',
                subscription_error:
                    'Webhook aboneliği okunamadı ya da oluşturulamadı: {detail}',
                subscribed_now:
                    "Uygulamanız hesabın webhook'larına abone değildi; Messora şimdi abone etti.",
                subscribed: "Uygulamanız hesabın webhook'larına abone.",
                not_subscribed:
                    "Uygulamanız hâlâ hesabın webhook'larına abone değil.",
                webhook_none:
                    'Henüz webhook gelmedi. Uygulamanızdaki geri çağırma adresini, doğrulama token’ını ve abone olunan alanları kontrol edin; ilk olay bir sonraki mesaj ya da durum bildirimiyle gelir.',
                webhook_unknown: 'Webhook durumu okunamadı.',
                webhook_signature:
                    "Webhook'lar geliyor ama sonuncusunun ({at}) imzası hatalıydı. App secret'ı kontrol edin.",
                webhook_ok: 'Son webhook {at} geldi.',
                target_ok:
                    "Meta, numaraların mesaj webhook'larını Messora'ya gönderiyor.",
                target_waba_elsewhere:
                    "WhatsApp hesabı, uygulamanızın mesaj webhook'larını Messora yerine {url} adresine gönderiyor (alternatif callback URL). Bu yönlendirmeyi kaldırın ya da Messora'nın callback URL'sine çevirin.",
                target_number_elsewhere:
                    "Meta, {number} numarasının mesaj webhook'larını Messora yerine {url} adresine gönderiyor (numaranın alternatif callback URL'si). Bu yönlendirmeyi kaldırın ya da Messora'nın callback URL'sine çevirin.",
                target_app_elsewhere:
                    "Uygulamanızın callback URL'si Messora'nınki değil: {url}. Uygulamada (WhatsApp → Yapılandırma) Messora'nın callback URL'sini girin.",
                target_unchecked:
                    "Meta, numaraların webhook'larını nereye gönderdiğini bildirmedi ({detail}); bu kontrol atlandı.",
                target_unreported:
                    "Meta, numaraların webhook'larını nereye gönderdiğini bildirmedi; bu kontrol atlandı.",
                inbound_none:
                    'Meta, {number} numarasından gönderdiğiniz mesajları iletildi olarak bildiriyor ama hiç müşteri mesajı gelmedi ({days} gün içinde bakıldı). Müşteriler bu numaraya yazıyorsa Meta mesajlarını başka bir işletmeye ya da uygulamaya yönlendiriyor olabilir: Meta İşletme Ayarları → Hesaplar → WhatsApp hesapları → hesap → numara → Konuşma yönlendirme bölümünü açıp Messora uygulamanızı seçin.',
                inbound_silent:
                    'Meta, {number} numarasından gönderdiğiniz mesajları iletildi olarak bildiriyor ama {days} gündür müşteri mesajı gelmedi (sonuncusu {at}). Müşteriler bu numaraya yazıyorsa Meta mesajlarını başka bir işletmeye ya da uygulamaya yönlendiriyor olabilir: Meta İşletme Ayarları → Hesaplar → WhatsApp hesapları → hesap → numara → Konuşma yönlendirme bölümünü açıp Messora uygulamanızı seçin.',
                inbound_ok: 'Müşteri mesajları geliyor; sonuncusu {at}.',
                inbound_quiet:
                    'Son {days} günde müşteri mesajlarının gelip gelmediğini anlamaya yetecek kadar mesaj yok.',
                inbound_unknown:
                    'Numaraların son mesajları okunamadı; bu kontrol atlandı.',
            },
        },
        explain: {
            where: 'Nerede düzeltilir',
            details: 'Ayrıntılar',
            code: 'Meta kodu',
            raw: "Meta'nın kendi metni",
            trace: 'İz kimliği (destek için)',
        },
        tp: {
            numberTitle:
                'Bu numara şu an bir telefonda WhatsApp’ta mı kullanılıyor?',
            numberBody:
                'Bağlamadan önce uygulamadaki hesabı silmeniz gerekir. Silince numara uygulamada çalışmaz; WhatsApp telefondaki sohbetleri ve yedeğini de siler. Size gereken sohbetleri önce dışa aktarın ya da ikinci bir numara kullanın: SMS ya da arama alabilen herhangi bir hat, sabit hat da olur.',
            more: 'Ücretler, izinler ve PIN',
            connectAnother: 'Başka bir numara bağla',
            askSupport: 'Destek ekibimize yazın',
            successNumber:
                '{phone} numarasına yazılan mesajlar artık gelen kutunuza düşer.',
            paymentMethodLink: 'WhatsApp Manager’ı aç',
            title: 'Meta ile bağlan',
            description:
                'WhatsApp numaranızı Meta’nın kendi penceresinde bağlayın: Facebook ile giriş yapın, işletmenizi ve numaranızı seçin, gelen kodu girin.',
            permissionsTitle: "Messora'ya verdiğiniz izinler",
            scopes: {
                whatsapp_business_management:
                    'seçtiğiniz WhatsApp Business hesabını yönetmek: numaralar, şablonlar, ayarlar ve webhook’lar',
                whatsapp_business_messaging:
                    'numaralarından mesaj gönderip almak',
                business_management:
                    'pencerede seçtiğiniz işletme portföyünü, yalnızca paylaştığınız varlıklarla sınırlı olarak okumak',
            },
            revoke: "Messora'nın erişimini istediğiniz zaman kaldırabilirsiniz: burada Bağlantıyı kes ile ya da Meta İşletme Ayarları → Entegrasyonlar'dan.",
            billingTitle: 'Mesaj ücretlerini Meta size faturalar',
            billingHint:
                'WhatsApp konuşma ve mesaj ücretlerini Messora değil Meta, kendi WhatsApp Business hesabınıza keser; Messora üzerinden bağlandığınızda da böyledir. Meta penceresinde ya da hemen sonrasında WhatsApp Manager’da kendi ödeme yönteminizi ekleyin (Ödeme yöntemi ekle): ödeme yöntemi olmadan Meta, pazarlama ve hizmet şablonları gibi ücretli mesajları iletmez.',
            pinTitle: 'İki adımlı doğrulama PIN’i',
            pinHint:
                'Meta numarayı 6 haneli bir PIN ile kaydeder. Numaranın zaten bir PIN’i varsa onu girin.',
            pinAuto: 'Messora seçsin (sonrasında bir kez gösterilir)',
            pinOwn: 'Kendi PIN’imi kullanayım',
            pinLabel: '6 haneli PIN',
            pinInvalid: 'PIN 6 hanedir.',
            pinShown:
                'Numaranızın PIN’i. Numarayı ileride başka bir yere taşırsanız gerekir ve yalnızca şimdi gösterilir: lütfen kaydedin.',
            pinCopy: 'PIN’i kopyala',
            pinCopied: 'PIN kopyalandı',
            connect: 'Meta ile bağlan',
            sdkLoading: 'Meta penceresi yükleniyor…',
            sdkFailed:
                "Meta penceresi yüklenemedi. Tarayıcının facebook.com'u engellemediğinden emin olup tekrar deneyin.",
            popupOpen: 'Meta penceresindeki adımları tamamlayın…',
            cancelledByUser:
                'Meta penceresi kapandı, hiçbir şey bağlanmadı. İstediğiniz zaman yeniden deneyebilirsiniz. Takıldığınız bir yer mi var?',
            noNumber: 'Meta’nın penceresinde telefon numarası seçilmedi.',
            metaError: 'Meta bir hata bildirdi: {message}',
            coexistence:
                'WhatsApp Business uygulamasında kalan numaralar (coexistence) henüz desteklenmiyor; Cloud API için bir numara seçin.',
            kindTitle: 'Numara nasıl kullanılacak?',
            kindCloud: 'Yalnızca Messora’da',
            kindCloudHint:
                'Yeni bir numara ya da telefondaki WhatsApp’tan ayıracağınız bir numara.',
            kindApp: 'Hem telefonda hem Messora’da',
            kindAppHint:
                'Numara telefondaki WhatsApp Business uygulamasında kalır.',
            app: {
                once: 'Rehberiniz ve son 6 ayın sohbet geçmişi Messora’ya bir kez aktarılır. Aktarım bitene kadar telefonda WhatsApp Business uygulamasını açık tutun.',
                speed: 'Bu numaradan saniyede en fazla 20 mesaj gönderilir. Bu sınırı Meta koyar.',
                devices:
                    'Bağlı bilgisayarlar ve tabletler WhatsApp’tan çıkar; sonra telefondan yeniden bağlayabilirsiniz.',
                controller:
                    'Kişilerinizin ve sohbetlerinizin veri sorumlusu işletmenizdir. Messora bu verileri sizin adınıza, veri işleyen olarak işler.',
                dpa: 'Veri işleme sözleşmesi',
                confirm:
                    'Müşterilerimi aydınlattım ve rehberimi ile son 6 ay sohbet geçmişimi aktarmak için hukuki dayanağım var',
                confirmFirst:
                    'Bu hesabın numarası telefonda da kullanılıyor. Yeniden bağlamak için önce yukarıda “Hem telefonda hem Messora’da” seçeneğini seçip onay kutusunu işaretleyin.',
                chooseFirst:
                    'Meta penceresinde WhatsApp Business uygulamasındaki bir numara seçildi. Hiçbir şey bağlanmadı. Bu numarayı bağlamak için yukarıda “Hem telefonda hem Messora’da” seçeneğini seçip yeniden deneyin.',
                region: 'Meta, bu ülkenin numaralarını WhatsApp Business uygulamasından ayırmadan bağlamaya henüz izin vermiyor. Numarayı yalnızca Messora’da kullanmayı seçebilirsiniz.',
                update: 'Telefonunuzdaki WhatsApp Business uygulaması eski. Uygulamayı güncelleyip yeniden deneyin.',
                disconnect:
                    'Bu numara telefondaki WhatsApp Business uygulamasında kalır. Meta bağlantısını tamamen kaldırmak telefondan yapılır: uygulamada Ayarlar → Hesap → Business Platform bölümünden bağlantıyı kesin.',
                elsewhereHint:
                    'Aktarmak için telefondaki uygulamada Ayarlar → Hesap → Business Platform bölümünden eski bağlantıyı kesin, sonra numarayı buradan yeniden bağlayın.',
                reconnectOnly:
                    'Telefonda kalan yeni bir numara şu anda bağlanamıyor. Bu seçenekle yalnızca daha önce bu şekilde bağladığınız numarayı, aşağıdaki hesabından yeniden bağlayabilirsiniz.',
                leftConfirm:
                    'Bu numara artık WhatsApp Business uygulamasında kullanılmıyor',
                cancelTitle: 'Bağlantı iptal edilsin mi?',
                cancelBody:
                    'Telefondaki veriler Messora’ya gönderilmek üzere istendi ve Meta bunu yalnızca bir kez kabul ediyor. Şimdi iptal ederseniz yoldaki veriler kaybolabilir ve aynı numara için yeniden istenemez. Bağlantıyı tamamlamak için iptal etmeden “Yeniden dene”yi kullanın ya da numarayı yeniden bağlayın.',
                syncTitle: 'Telefondan aktarım',
                contacts: 'Rehber',
                history: 'Sohbet geçmişi',
                states: {
                    pending:
                        'Meta henüz kabul etmedi, kendiliğinden yeniden denenecek',
                    requested: 'istendi, telefondan geliyor',
                    transferred_earlier:
                        'daha önce istendi, yeniden istenmez; hâlâ geliyor olabilir',
                    requested_elsewhere:
                        'Meta, bu verilerin daha önce başka bir bağlantıyla istendiğini bildirdi; Messora’ya gelmeyecek',
                    failed: 'aktarılamadı, süre doldu',
                },
            },
            running: 'Bağlanıyor…',
            steps: {
                exchange: "Meta'nın verdiği izinleri kontrol et",
                claim: 'Hesabı bu çalışma alanına ayır',
                subscribe: 'Hesabın webhook’larını almaya başla',
                register: 'Numarayı kaydet',
                sync_contacts: 'Rehberi telefondan iste',
                sync_history: 'Sohbet geçmişini telefondan iste',
                finish: 'Hesabı etkinleştir',
            },
            success: '{name} bağlandı.',
            paymentMethod:
                'Mesaj şablonu göndermek için WhatsApp Manager’da ödeme yönteminizi ekleyin; bu ücretleri Messora değil Meta faturalar.',
            failed: 'Bağlantı "{step}" adımında durdu.',
            retry: 'Tekrar dene',
            retryWithMeta: 'Meta ile yeniden bağlan',
            cancel: 'Vazgeç',
            cancelled: 'Yarım kalan bağlantıdan vazgeçildi.',
            unfinished: 'Yarım kalan bağlantılar',
            accountsTitle: "Messora'nın Meta uygulamasıyla bağlı hesaplar",
            disconnect: 'Bağlantıyı kes',
            disconnectTitle: "{name} Messora'dan ayrılsın mı?",
            disconnectBody:
                "Messora'nın uygulaması bu hesabın olaylarını almayı bırakır ve hesaptan artık gönderim yapılmaz. Konuşmalar ve geçmiş kalır. Hesabı yeniden Meta ile bağlayabilirsiniz.",
            disconnected: "Messora'nın Meta uygulamasıyla bağlantı kesildi.",
            errors: {
                code_required:
                    'Meta penceresinden gelen kod kullanılmış ya da süresi dolmuş (beş dakika geçerli). Meta ile yeniden bağlanın.',
                code_invalid:
                    'Meta, penceresinden gelen kodu kabul etmedi. Meta ile yeniden bağlanın.',
                token_check_failed:
                    'Meta verilen izinleri doğrulayamadı. Biraz sonra tekrar deneyin.',
                token_invalid:
                    'Meta, verdiği erişimin artık geçerli olmadığını söylüyor. Meta ile yeniden bağlanın.',
                token_other_app: 'Erişim başka bir Meta uygulamasına ait.',
                waba_not_granted:
                    'Meta penceresinde bu WhatsApp Business hesabı Messora ile paylaşılmadı. Yeniden bağlanıp hesabı seçin.',
                phone_not_in_waba:
                    'Numara seçilen WhatsApp Business hesabına ait değil.',
                phone_ambiguous:
                    'Seçilen WhatsApp Business hesabında birden çok numara var ve Meta hangisinin seçildiğini bildirmiyor. Meta ile yeniden bağlanıp bu numara için yeni bir hesap oluşturun ya da tek numaralı bir hesap seçin.',
                reconnect_other_number:
                    'Meta penceresinde bu hesaba ait olmayan bir numara seçildi. Hiçbir şey değiştirilmedi. Yeniden bağlanıp bağlantısı kesilen numarayı seçin.',
                coexistence_required:
                    'Bu numara telefondaki WhatsApp Business uygulamasında kullanılıyor. Hiçbir şey değiştirilmedi. Yukarıda “Hem telefonda hem Messora’da” seçeneğiyle yeniden bağlanın.',
                coexistence_disabled:
                    'Telefonda kalan yeni numaralar bu çalışma alanında henüz bağlanamıyor. Meta penceresinde daha önce bağladığınız numarayı seçin.',
                system_token_invalid:
                    'Messora’nın Meta erişimi şu anda çalışmıyor. Destek ekibimize yazın.',
                system_token_no_access:
                    'Messora’nın bu WhatsApp Business hesabına erişimi yok. Destek ekibimize yazın.',
                takeover_unconfirmed:
                    'Numara telefondaki WhatsApp Business uygulamasında; ona dokunulmadı. Uygulamadan çıkmasını istiyorsanız destek ekibimize yazın.',
                left_app_unconfirmed:
                    'Bu numara daha önce telefondaki uygulamayla birlikte bağlanmıştı ve Meta hâlâ orada olup olmadığını söylemiyor. Artık kullanılmıyorsa onaylayıp yeniden deneyin.',
                number_check_failed:
                    'Meta, numaranın telefondaki uygulamada kullanılıp kullanılmadığını söylemedi; numaraya dokunulmadı. Birkaç dakika sonra yeniden deneyin.',
                number_limit:
                    'Planınız daha fazla numara bağlamaya izin vermiyor. Planınızı yükseltin ya da kullanmadığınız bir numaranın bağlantısını kesin.',
                waba_in_use:
                    'Bu WhatsApp Business hesabı başka bir Messora çalışma alanına bağlı.',
                waba_connected_own_app:
                    'Bu WhatsApp Business hesabı kendi Meta uygulamanızla bağlı. Kanallar’da o hesabı devre dışı bırakın (geçmişi korunur), sonra tekrar deneyin.',
                subscribe_failed:
                    "Messora'nın uygulaması hesabın webhook’larına abone olamadı. Tekrar deneyin.",
                register_failed:
                    'Meta numarayı kaydetmedi. Numaranın zaten bir iki adımlı doğrulama PIN’i varsa o PIN’i girip tekrar deneyin.',
                finish_failed: "Hesap Meta'dan okunamadı. Tekrar deneyin.",
                number_in_use: 'Bu numara bağlı başka bir hesaba ait.',
                internal: 'Messora bu adımı tamamlayamadı. Tekrar deneyin.',
            },
        },
    },
};
export default channels;

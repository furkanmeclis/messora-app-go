import type { Messages } from '../en';

const admin: Messages['admin'] = {
    shell: {
        home: 'Platform yönetimi ana sayfası',
        detail: 'Ayrıntı',
        shortcuts: 'Klavye kısayolları',
        language: 'Dil',
        light: 'Açık',
        dark: 'Koyu',
        system: 'Sistem',
    },
    nav: {
        failedJobs: 'Başarısız işler',
        onboardings: 'Tech Provider bağlantıları',
    },
    table: {
        all: 'Tümü',
        status: 'Durum',
        dates: 'Tarih',
        from: 'Başlangıç',
        to: 'Bitiş',
        clearDates: 'Tarihleri temizle',
        clearFilters: 'Filtreleri temizle',
        filters: 'Filtreler',
        reasonHint: 'En az {min} karakter yazın.',
        csv: 'CSV',
        open: 'Aç',
        details: 'Ayrıntılar',
        copyId: 'Kimliği kopyala',
        emptyHint: 'Başka bir arama deneyin ya da filtreleri temizleyin.',
    },
    tenants: {
        allPlans: 'Tüm planlar',
        allSubscriptions: 'Tüm abonelikler',
        noPlan: 'Plansız (varsayılan)',
        visit: 'Firmanın panelini aç',
    },
    users: {
        anyMfa: '2FA fark etmez',
        mfaOn: '2FA açık',
        mfaOff: '2FA kapalı',
        anyRole: 'Rol fark etmez',
        notAdmin: 'Platform yöneticisi değil',
        copyEmail: 'E-posta adresini kopyala',
    },
    audit: {
        search: 'Yönetici, işlem ya da değişiklik ara',
        allAreas: 'Tüm alanlar',
        filterAction: 'Yalnızca bu işlem',
        entity: 'Kayıt',
        areas: {
            tenant: 'Firmalar',
            domain: 'Alan adları',
            support: 'Destek',
            user: 'Hesaplar',
            plan: 'Planlar',
            billing: 'Faturalama',
            platform: 'Platform ayarları',
            tech_provider: 'Tech Provider',
        },
    },
    support: {
        ended: 'Bitti',
        endSelected: 'Seçilenleri sonlandır',
        opened: 'Açıldı',
        expires: 'Bitiş',
    },
    requests: { search: 'Firma ya da talep eden ara' },
    payments: {
        search: 'Gönderen, açıklama ya da referans ara',
        amount: 'Tutar',
        received: 'Geliş',
        sender: 'Gönderen',
        description: 'Açıklama',
        match: 'Eşleşme',
        candidates: '{count} aday|{count} aday',
        matchManually: 'Elle eşleştir',
    },
    proformas: {
        search: 'Numara, referans ya da firma ara',
        due: 'Vade',
        copyReference: 'Ödeme referansını kopyala',
    },
    invoices: {
        search: 'Numara ya da firma ara',
        proforma: 'Proforma',
    },
    aiKeys: { models: 'Model', checked: 'Son kontrol' },
    domains: {
        empty: 'Henüz adres yok.',
        kind: 'Tür',
        checked: 'Son kontrol',
        noAction: 'Yapılacak bir şey yok: adres doğrulandı.',
    },
    jobs: { platform: 'Platform' },
    onboardings: {
        title: 'Tech Provider bağlantıları',
        description:
            'Firmaların Messora’nın Meta uygulamasıyla yaptığı Embedded Signup bağlantıları: hangi adımda, ne hata verdi, kaç kez denendi.',
        detailHint: 'Embedded Signup’ın {count} adımı ve her adımda ne olduğu.',
        search: 'Firma, WABA, numara ya da ad ara',
        empty: 'Henüz bağlantı yok.',
        emptyHint:
            'Bir firma WhatsApp’ı Messora üzerinden bağladığında burada görünür.',
        disabled: 'Tech Provider kapalı',
        disabledHint:
            'Firmalar yalnızca kendi Meta uygulamalarını bağlıyor. Bağlantıları buradan izlemek için (Meta onayından sonra) Tech Provider’ı açın.',
        status: {
            running: 'Sürüyor',
            failed: 'Başarısız',
            completed: 'Tamamlandı',
            cancelled: 'Vazgeçildi',
        },
        columns: {
            company: 'Firma',
            phone: 'Numara kimliği',
            step: 'Adım',
            status: 'Durum',
            error: 'Hata',
            attempts: 'Deneme',
            updated: 'Güncellendi',
        },
        done: 'Bitti',
        steps: {
            exchange: {
                name: 'Kod takası',
                hint: 'Meta’nın tek kullanımlık kodu işletme token’ına çevrilir; WABA ve numara token’la doğrulanır.',
            },
            claim: {
                name: 'Sahiplenme',
                hint: 'WABA firmaya yönlendirilir, hesap kaydedilir (sona kadar kapalı).',
            },
            subscribe: {
                name: 'Webhook aboneliği',
                hint: 'Messora’nın uygulaması WABA’nın webhook’larına abone olur.',
            },
            register: {
                name: 'Numara kaydı',
                hint: 'Numara iki adımlı PIN’iyle Cloud API’ye kaydedilir.',
            },
            sync_contacts: {
                name: 'Rehberi telefondan iste',
                hint: 'WhatsApp Business uygulamasından rehber istenir. Meta bunu numara başına bir kez, 24 saat içinde kabul eder.',
            },
            sync_history: {
                name: 'Sohbet geçmişini telefondan iste',
                hint: 'WhatsApp Business uygulamasından son 6 ayın sohbetleri istenir. Kabul edilmezse 24 saat boyunca yeniden denenir.',
            },
            finish: {
                name: 'Tamamlama',
                hint: 'Numaralar ve token sağlığı okunur, hesap açılır.',
            },
        },
        timeline: 'Adımlar',
        actions: 'İşlemler',
        business: 'İşletme kimliği',
        pin: 'PIN',
        pinGenerated: 'Messora üretti',
        pinOwn: 'Firma seçti',
        started: 'Başladı',
        completed: 'Tamamlandı',
        openCompany: 'Firmayı aç',
        retry: 'Hatalı adımdan yeniden dene',
        retried: 'Bağlantı yeniden çalıştırıldı.',
        abandon: 'Vazgeçildi olarak işaretle',
        abandoned: 'Bağlantı vazgeçildi olarak işaretlendi.',
        abandonTitle: 'Bu bağlantı vazgeçildi olarak işaretlensin mi?',
        abandonBody:
            'Firmanın kendisi iptal etmiş gibi kapatılır: Messora’nın uygulaması WABA’dan çıkar, yönlendirme ve geçmişi olmayan hesap silinir.',
        losesData:
            'Telefondan aktarılan kişi ve sohbetlerin bir kısmı hâlâ yolda olabilir. Vazgeçildi olarak işaretlerseniz gelmekte olanlar kaybolur ve bu numara için yeniden istenemez.',
        reason: 'Gerekçe (denetim kaydı, isteğe bağlı)',
        codeRequired:
            'Kod takası başarısız: Meta’nın kodu tek kullanımlık, firmanın kendi panelinden Meta ile yeniden bağlanması gerekiyor.',
    },
    plans: {
        month: 'ay',
        tenantCount: '{count} firma|{count} firma',
        compare: 'Tüm planlar yan yana',
        visibility: 'Görünürlük',
        showTenants: 'Bu plandaki firmalar',
        empty: 'Henüz plan yok.',
        editHint:
            'Anahtar {key} · {count} firma bu planda. Değişiklikler 30 saniye içinde onlara ulaşır.',
        saved: 'Tüm değişiklikler kaydedildi',
        fixErrors: 'Önce işaretli alanları düzeltin.',
        publicHint:
            'Fiyatlar sayfasında ve firmaların plan karşılaştırmasında listelenir.',
        customPricingHint:
            '“Teklifle” olarak gösterilir; aşağıdaki fiyatlar referans olarak kalır.',
        yearlyHint: 'Yıllık fiyat yoksa bir yıl on ay fiyatına.',
        yearlyWarning: 'Yıllık fiyat on iki aylık ödemeden fazla.',
        planned: 'Yakında',
        previewHint: 'Planın herkese açık fiyatlar sayfasında görünüşü.',
        previewHidden: 'Herkese açık değil: fiyatlar sayfasında gizli',
        previewStart: 'Ücretsiz denemeyi başlat',
        previewContact: 'Satışla görüşün',
        tabs: {
            general: 'Genel',
            pricing: 'Fiyat',
            limits: 'Limitler',
            features: 'Özellikler',
            extensions: 'Eklentiler',
            tiers: 'Kişi aralıkları',
            preview: 'Önizleme',
            history: 'Geçmiş',
        },
        sections: {
            identity: 'Ad ve açıklama',
            identityHint:
                'Firmalara ve fiyatlar sayfasında kendi dillerinde gösterilir.',
            visibility: 'Kullanılabilirlik',
            pricing: 'Liste fiyatları',
            pricingHint:
                'ABD doları olarak. Vergi dahil olup olmadığı Faturalama ayarlarından belirlenir. Boş bırakılırsa plan gösterilmez ve satılmaz.',
        },
        limitGroups: {
            workspace: 'Çalışma alanı',
            messaging: 'Mesajlaşma',
            ai: 'Yapay zekâ',
            api: 'API ve webhook',
        },
        featureGroups: {
            messaging: 'Mesajlaşma',
            ai: 'Yapay zekâ',
            integrations: 'Entegrasyonlar',
            workspace: 'Çalışma alanı',
            mcp: 'MCP araç paketleri',
            automation: 'Otomasyon',
        },
        marketExtension: 'Market eklentisi: {key}',
        featureNames: {
            mcp_server: 'MCP sunucusu',
            ai_assistant: 'AI asistanı',
        },
        featureHints: {
            mcp_server:
                'Claude, ChatGPT, Cursor gibi AI istemcileri çalışma alanında MCP ile çalışır (araç paketleri plana göre).',
            ai_assistant:
                'Aynı araçları Messora’nın AI anahtarları ve kredisiyle çalıştıran panel içi asistan.',
        },
        units: {
            count: 'adet',
            per_second: '/ saniye',
            per_minute: '/ dakika',
            per_month: '/ ay',
            bytes: 'GiB',
            credits: 'kredi / ay',
        },
        errors: {
            key: 'Küçük harf, rakam, - ve _; harfle başlayan 2–31 karakter.',
            required: 'Zorunlu.',
            tooLong: 'Çok uzun.',
            price: '29 ya da 29.50 gibi bir fiyat.',
            limit: '0 ya da daha büyük bir tam sayı.',
        },
        tiers: {
            title: 'Kişi aralıkları',
            placeholder:
                'Kişi aralıkları ve fiyat çarpanları kartla ödeme açıldığında buradan yönetilir.',
        },
    },
    admins: {
        nav: 'Platform yöneticileri',
        title: 'Platform yöneticileri',
        description:
            'Bu yönetim paneline giriş yapabilen kişiler. Eklemek ve çıkarmak için neden ve doğrulama kodu istenir.',
        listTitle: 'Yöneticiler',
        name: 'Ad',
        email: 'E-posta',
        mfa: 'İki adımlı doğrulama',
        mfaOn: 'Açık',
        mfaOff: 'Henüz kurulmadı',
        lastLogin: 'Son giriş',
        since: 'Yönetici olduğu tarih',
        never: 'Hiç',
        you: 'Siz',
        disabled: 'Devre dışı',
        addTitle: 'Yönetici ekle',
        addDescription:
            'Kişinin bir Messora hesabı olmalı. Davet gönderilmez: hesabı yoksa önce kayıt olur.',
        emailPlaceholder: 'ad@ornek.com',
        add: 'Yönetici ekle',
        remove: 'Çıkar',
        removeTitle: '{email} platform yöneticiliğinden çıkarılsın mı?',
        removeBody:
            'Yönetim paneli oturumları hemen sona erer. Hesabı ve çalışma alanları olduğu gibi kalır.',
        selfHint: 'Kendinizi çıkaramazsınız.',
        lastHint: 'Son etkin yönetici çıkarılamaz.',
        addReason: 'Örn. destek ekibine katıldı',
        removeReason: 'Örn. ekipten ayrıldı',
        addSummary:
            '{email} yönetim panelindeki her şeyi görebilecek ve değiştirebilecek.',
        addedTitle: 'Yönetici eklendi',
        addedReady:
            '{email} artık bu panele kendi şifresi ve doğrulama koduyla girebilir.',
        addedSetup:
            '{email} artık bu panele girebilir. İlk girişinde iki adımlı doğrulamayı kurması istenir.',
        removedTitle: 'Yönetici çıkarıldı',
        removedBody:
            '{email} artık bu panele giremez. Açık oturumları kapatıldı.',
    },
    stepUp: {
        step: 'Adım {n} / 2',
        reason: 'Neden',
        reasonHint: 'En az 3 karakter. Denetim kaydına yazılır.',
        code: 'Doğrulama uygulamanızdaki kod',
        codeHint: 'Altı haneli kod. İşlem ancak bundan sonra yapılır.',
        codeRetry:
            'İşlem yapılmadı. Aynı kod iki kez kullanılamaz; uygulamadaki yeni kodu bekleyip girin.',
    },
    settings: {
        saved: 'Ayarlar kaydedildi.',
        unsaved: 'Kaydedilmemiş değişiklik',
        reset: 'Vazgeç',
        leaveUnsaved:
            'Kaydedilmemiş değişiklikler var. Yine de sayfadan çıkılsın mı?',
        leave: 'Kaydetmeden çık',
        groups: {
            access: 'Erişim',
            messaging: 'Mesajlaşma ve AI',
            billing: 'Faturalama',
            website: 'Marka ve web sitesi',
            platform: 'Platform',
            alerts: 'İzleme',
        },
        nav: {
            general: 'Kayıt ve adresler',
            flags: 'Özellik anahtarları',
            branding: 'Marka ve destek',
            legal: 'Yasal sayfalar',
            limits: 'Adil kullanım',
            media: 'Dosya ve medya',
            alerts: 'Uyarılar',
        },
        signup: {
            title: 'Deneme süresi',
            description:
                'Yeni çalışma alanlarının Messora’yı ne kadar deneyeceği (kayıt ve buradan açılan firmalar).',
            trialDays: 'Deneme günü',
            trialDaysHint:
                '1–90 gün. Denemedeki firmaların bitiş tarihi değişmez.',
        },
        branding: {
            pageTitle: 'Marka ve yasal bilgiler',
            pageDescription:
                'Messora’nın adı, web sitesi ve destek bağlantıları ile yasal sayfaları. E-postalarda ve giriş ekranlarında görünür.',
            description:
                'E-posta başlık ve alt bilgileri bunları kullanır; firmaların e-postaları yine firmanın adıyla gider.',
            identity: 'Ad ve unvan',
            links: 'Web sitesi ve destek',
            product_name: 'Ürün adı',
            company_name: 'Yasal unvan',
            company_nameHint: 'Her e-postanın alt bilgisinde.',
            company_address: 'Posta adresi (isteğe bağlı)',
            website_url: 'Web sitesi',
            support_url: 'Destek sayfası',
            support_urlHint: 'Her e-postadaki “Yardım mı lazım?” bağlantısı.',
            help_url: 'Yardım merkezi',
            help_urlHint: 'Giriş ekranlarından bağlanır. Boş: destek sayfası.',
            status_url: 'Durum sayfası (isteğe bağlı)',
            support_email: 'Destek e-postası (isteğe bağlı)',
        },
        legal: {
            description:
                'Giriş ve kayıt ekranlarıyla e-postaların bağlandığı sayfalar. Yalnızca https adresleri.',
            privacy_url: 'Gizlilik politikası',
            terms_url: 'Kullanım koşulları',
            cookies_url: 'Çerez politikası (isteğe bağlı)',
            data_request_url: 'Veri talep formu (isteğe bağlı)',
            kvkk_url: 'KVKK aydınlatma metni (isteğe bağlı)',
            kvkk_urlHint:
                'Bölgesi Türkiye olan kişilere gösterilir; boş bırakılırsa bağlantı gizlenir.',
            data_request_urlHint: 'Meta’ya verilen veri silme adresi de budur.',
        },
        fairness: {
            pageTitle: 'Adil kullanım',
            pageDescription:
                'Bütün firmalar aynı sunucuyu paylaşır. Bu iki sınır, bir firmanın yoğunluğu yüzünden diğerlerinin beklemesini önler.',
            title: 'Firma başına limitler',
            description:
                'Her firma için aynıdır. Kaydedince yarım dakika içinde geçerli olur.',
            share: 'Yoğun anda bir firmanın payı',
            shareHint: '%5–100. Varsayılan %50.',
            mps: 'Saniyede en çok kampanya mesajı',
            mpsHint:
                'Firmanın bütün kampanyaları birlikte. Varsayılan 200; 0 sınırı kaldırır.',
            shareExample:
                'Örnek: sunucu aynı anda 20 iş yapabiliyorsa, yoğun anda bir firma en çok {n} iş yaptırır.',
            mpsExample:
                'Örnek: 10.000 kişilik bir kampanya yaklaşık {time} veya daha uzun sürer.',
            mpsNone:
                'Sınır yok: yalnızca planın ve Meta’nın hız sınırları geçerli.',
            guide: {
                title: 'Nasıl çalışır?',
                shareTitle: 'Pay',
                share: 'Mesaj gönderme, içe aktarma ve otomasyon gibi arka plan işlerinin tümünü kapsar. Yalnızca sunucu doluyken devreye girer; boş yer varken firma payının üstüne çıkabilir.',
                mpsTitle: 'Kampanya hızı',
                mps: 'Her zaman geçerlidir ve yalnızca kampanyaları yavaşlatır. Gelen kutusundan yazılan yanıtları etkilemez.',
                waitTitle: 'Sınıra gelince',
                wait: 'Hiçbir iş silinmez, hata da vermez. Kısa bir süre bekler ve sırası gelince yapılır.',
                orderTitle: 'Diğer sınırlar',
                order: 'Firmanın planında daha düşük bir kampanya hızı varsa o geçerlidir. Meta’nın her numara için kendi hız sınırı da ayrıca uygulanır.',
                whenTitle: 'Ne zaman değiştirmeli?',
                when: 'Büyük bir kampanya sırasında diğer firmaların mesajları gecikiyorsa düşürün. Sunucu boşken kampanyalar yavaş kalıyorsa kampanya hızını artırın.',
            },
        },
        media: {
            pageTitle: 'Dosya ve medya',
            pageDescription:
                'Sunucunun kendi tavanlarının altında yükleme limitleri (Meta’nın ve API’nin limitleri üst sınır kalır).',
            title: 'Yükleme limitleri',
            description: 'Yalnızca yerleşik limitleri daraltabilir.',
            import_max_mb: 'Kişi içe aktarma dosyası',
            logo_max_kb: 'Çalışma alanı logosu',
            inbound_max_mb: 'Saklanan müşteri dosyası',
            range: '{min}–{max} {unit}',
        },
        flags: {
            pageTitle: 'Özellik anahtarları',
            pageDescription:
                'Kademeli açılan yeteneklerin platform genelindeki anahtarları. Özelliği kimin alacağına plan, var olup olmayacağına anahtar karar verir.',
            title: 'Anahtarlar',
            description:
                'Kapalı bir anahtar özelliği bütün platformda gizler; açıldığında planı uygun olan çalışma alanlarında görünür.',
            items: {
                oauth_github: {
                    name: 'GitHub ile giriş',
                    hint: 'GitHub OAuth uygulaması gerekir.',
                },
                oauth_google: {
                    name: 'Google ile giriş',
                    hint: 'Google OAuth istemcisi gerekir.',
                },
                passkeys: {
                    name: 'Passkey',
                    hint: 'WebAuthn ile şifresiz giriş.',
                },
                global_search: {
                    name: 'Genel arama',
                    hint: 'Kişi, konuşma ve daha fazlasında komut paleti.',
                },
                web_push: {
                    name: 'Web push bildirimleri',
                    hint: 'E-posta ve uygulama içinin yanında tarayıcı bildirimleri.',
                },
                support_tickets: {
                    name: 'Destek talepleri',
                    hint: 'Panelden geri bildirim ve destek talebi.',
                },
                media_library: {
                    name: 'Medya kütüphanesi',
                    hint: 'Firmanın ortak dosya kütüphanesi.',
                },
                mcp_server: {
                    name: 'MCP sunucusu',
                    hint: 'AI istemcileri için OAuth’lu tek MCP uç noktası.',
                },
                ai_assistant: {
                    name: 'AI asistanı',
                    hint: 'Panel içi asistan.',
                },
                status_page: {
                    name: 'Durum sayfası',
                    hint: 'Herkese açık özetiyle status.messora.tech.',
                },
            },
        },
    },
};
export default admin;

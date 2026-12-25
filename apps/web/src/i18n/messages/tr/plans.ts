import type { Messages } from '../en';

const plans: Messages['plans'] = {
    tab: 'Plan ve kullanım',
    title: 'Plan ve kullanım',
    description:
        'Planınız, plana dahil olanlar ve çalışma alanının ne kadarını kullandığı.',
    current: 'Mevcut plan',
    defaultPlan: 'Varsayılan plan',
    trialUntil: '{date} tarihine kadar deneme',
    overridden: 'Özel limitler',
    overriddenHint: 'Messora bu çalışma alanı için özel limitler tanımladı.',
    status: {
        trial: 'Deneme',
        active: 'Aktif',
        past_due: 'Ödeme bekliyor',
        read_only: 'Salt okunur',
        canceled: 'İptal edildi',
    },
    usageTitle: 'Kullanım',
    usageHint:
        'API çağrıları ve AI kredisi her ay (UTC) yeniden başlar. Limite ulaşınca mevcut olanlar çalışmaya devam eder, yalnızca yenisi eklenemez. Aylık API çağrısı ya da AI kredisi bitince API istekleri ve AI yanıtları sonraki aya kadar durur.',
    unlimited: 'Sınırsız',
    fairUse: 'Sınırsız (adil kullanım)',
    of: '{used} / {limit}',
    overLimit:
        'Limit aşıldı: mevcut olanlar çalışmaya devam eder, ama yenisi eklenemez.',
    resources: {
        users: 'Kullanıcılar',
        phone_numbers: 'WhatsApp numaraları',
        ai_agents: 'AI ajanları',
        automation_flows: 'Aktif otomasyon akışları',
        storage_bytes: 'Depolama',
        knowledge_sources: 'Bilgi bankası kaynakları',
        knowledge_pages: 'Bilgi bankası web sayfaları',
        knowledge_text_bytes: 'Bilgi bankası metni',
        webhook_endpoints: 'Webhook uç noktaları',
        contacts: 'Kişiler',
    },
    limits: {
        users: 'Kullanıcı',
        phone_numbers: 'WhatsApp numarası',
        ai_agents: 'AI ajanı',
        automation_flows: 'Aktif otomasyon akışı',
        ai_credits_per_month: 'AI kredisi / ay',
        api_calls_per_month: 'API çağrısı / ay',
        storage_bytes: 'Depolama',
        knowledge_sources: 'Bilgi bankası kaynakları',
        knowledge_pages: 'Bilgi bankası web sayfaları',
        knowledge_text_bytes: 'Bilgi bankası metni',
        webhook_endpoints: 'Webhook uç noktası',
        webhook_deliveries_per_minute: 'Webhook teslimi / dakika',
        campaign_messages_per_second: 'Kampanya mesajı / saniye',
        contacts: 'Kişi',
        session_requests_per_minute: 'Panel isteği / dakika',
        api_key_requests_per_minute: 'API anahtarı isteği / dakika',
    },
    apiCalls: 'Bu ayki API çağrıları',
    apiCallsNone: 'Public API bu plana dahil değil.',
    credits: {
        title: 'Bu ayki AI kredisi',
        hint: 'Her yapay zekâ isteği kredi harcar; uzun konuşmalar daha çok harcar. Kredi bitince AI yanıtları durur, konuşmalar ekibinize geçer.',
        remaining: '{granted} krediden {remaining} kredi kaldı',
        usedThisMonth: 'Bu ay {used} kredi kullanıldı',
        resets: '{date} tarihinde yenilenir',
        unlimited: 'Ölçülüyor, bu planda sınır yok',
        exhausted:
            'Bu ayın AI kredisi bitti: Messora anahtarlarıyla çalışan AI yanıtları ve AI adımları {date} tarihine kadar duraklatıldı.',
    },
    featuresTitle: 'Özellikler',
    partnerActive: {
        title: 'Sağlayıcı programı',
        badge: 'Etkin',
        description:
            'Çalışma alanınız bir bildirim sağlayıcısı: alt müşterilerinizi, kredilerini ve her şablonun kredi değerini partner kapsamlı bir API anahtarıyla Partner API üzerinden yönetin.',
        docs: 'Partner API belgeleri',
    },
    included: 'Dahil',
    notIncluded: 'Dahil değil',
    features: {
        custom_smtp: {
            name: 'Kendi SMTP sunucunuz',
            hint: 'E-postaları firmanızın kendi posta sunucusundan gönderin.',
        },
        byo_ai_keys: {
            name: 'Kendi AI anahtarlarınız',
            hint: 'Kendi OpenAI, Anthropic, Gemini veya DeepSeek anahtarlarınız; kredi harcanmaz.',
        },
        custom_domain: {
            name: 'Özel alan adı',
            hint: 'Panel ve API kendi alan adınızda açılır.',
        },
        public_api: {
            name: 'Public API',
            hint: 'Kendi sistemleriniz için API anahtarları.',
        },
        webhooks: {
            name: "Webhook'lar",
            hint: 'Sistemlerinize imzalı olay bildirimleri.',
        },
        ai_agents: {
            name: 'AI ajanları',
            hint: 'AI yanıtları, taslaklar ve otomasyonlardaki AI adımları.',
        },
        mcp_server: {
            name: 'MCP sunucusu',
            hint: 'Claude, ChatGPT, Cursor ve diğer yapay zekâ uygulamaları MCP ile çalışma alanında çalışır.',
        },
        ai_assistant: {
            name: 'AI asistanı',
            hint: 'Panelde verilerinizle çalışan asistan; değişiklikler onayınızla yapılır.',
        },
        mcp_contacts: {
            name: 'MCP: kişiler',
            hint: 'Yapay zekâ uygulamaları kişileri, etiketleri ve grupları arar ve düzenler.',
        },
        mcp_inbox: {
            name: 'MCP: gelen kutusu',
            hint: 'Yapay zekâ uygulamaları konuşmaları okur, yanıtlar ve atar.',
        },
        mcp_messaging: {
            name: 'MCP: mesajlar',
            hint: 'Yapay zekâ uygulamaları mesaj ve şablon gönderir.',
        },
        mcp_templates: {
            name: 'MCP: şablonlar ve teklifler',
            hint: 'Yapay zekâ uygulamaları şablon taslağı ve teklif oluşturur.',
        },
        mcp_campaigns: {
            name: 'MCP: kampanyalar',
            hint: 'Yapay zekâ uygulamaları kampanya taslağı hazırlar, zamanlar ve analiz eder.',
        },
        mcp_automations: {
            name: 'MCP: otomasyonlar',
            hint: 'Yapay zekâ uygulamaları otomasyon oluşturur, açıp kapatır.',
        },
        mcp_webhooks: {
            name: 'MCP: webhook’lar',
            hint: 'Yapay zekâ uygulamaları webhook uç noktalarını yapılandırır.',
        },
        mcp_library: {
            name: 'MCP: medya kütüphanesi',
            hint: 'Yapay zekâ uygulamaları medya kütüphanesini listeler.',
        },
        mcp_insights: {
            name: 'MCP: arama ve analiz',
            hint: 'Yapay zekâ uygulamaları arama yapar ve analizleri okur.',
        },
        mcp_market: {
            name: 'MCP: Market',
            hint: 'Yapay zekâ uygulamaları Market’i okur; kurulum Market’te ve asistanda kalır.',
        },
        mcp_ai_profiles: {
            name: 'MCP: AI profilleri',
            hint: 'Yapay zekâ uygulamaları AI profillerini okur ve değiştirir (planda AI ajanları varsa).',
        },
        mcp_support: {
            name: 'MCP: destek',
            hint: 'Yapay zekâ uygulamaları çalışma alanının destek taleplerini okur, açar ve yanıtlar.',
        },
        partner: {
            name: 'Sağlayıcı programı (Partner API)',
            hint: 'Partner API ile alt müşteriler, son kullanma tarihli krediler ve şablon başına kredi tarifesi.',
        },
    },
    compareTitle: 'Planları karşılaştırın',
    compareHint:
        'Fiyatlar firmanızın para birimindedir (Türkiye’de TL, yurt dışında ABD doları); vergi dahil toplamı Faturalama sayfasında görürsünüz. Yıllık ödemede 12 ay, 10 ay fiyatına.',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    perMonth: '{price} / ay',
    perYear: '{price} / yıl',
    customPricing: 'Teklifle',
    fromPrice: "{price}'den başlar",
    yourPlan: 'Planınız',
    change: {
        button: 'Planı değiştir',
        title: 'Plan değişikliği talebi',
        description:
            'Hangi planı istediğinizi ya da neye ihtiyacınız olduğunu yazın, size dönüş yapalım. Planı Faturalama sayfasından kendiniz seçip ödeyebilirsiniz de.',
        plan: 'Plan',
        cycle: 'Ödeme dönemi',
        message: 'Mesaj (isteğe bağlı)',
        messagePlaceholder:
            'Ör. ne zaman geçmek istediğiniz ya da ihtiyacınız.',
        submit: 'Talebi gönder',
        sent: 'Talebiniz alındı. En kısa sürede dönüş yapacağız.',
        open: 'Plan değişikliği talep edildi: {plan} ({cycle}), {date}. En kısa sürede dönüş yapacağız.',
        ask: 'Talep gönder',
    },
    upgrade: {
        title: 'Planınıza dahil değil',
        hint: '{feature} planınıza dahil değil.',
        link: 'Planları gör',
        limit: 'Planınızın sınırına ulaştınız ({resource}: {current}/{limit}).',
        limitAdded: 'Bu kampanyada {added} yeni kişi var.',
        limitShort: 'Planınızın {resource} sınırına ulaşıldı.',
        market: 'Market’ten kurun',
        marketTitle: 'Market eklentisi',
        extension: {
            not_installed:
                '{feature} bir Market eklentisi; kullanmak için Market’ten kurun.',
            not_entitled:
                '{feature} planınıza dahil değil; Market’ten edinebilirsiniz.',
            paused: '{feature} duraklatılmış; Market’ten devam ettirebilirsiniz.',
            requires_inactive:
                '{feature} etkin olmayan başka bir eklentiye ihtiyaç duyuyor.',
            inactive: '{feature} çalışma alanınızda etkin değil.',
        },
    },
    banner: {
        credits: 'Bu ayın AI kredisi bitti; AI yanıtları duraklatıldı.',
        link: 'Plan ve kullanım',
    },
    email: {
        senderTitle: 'Gönderici',
        senderHint:
            'E-postalar Messora’nın göndericisinden, gönderen adı olarak firmanızın adıyla gider. Yanıtlar yanıt adresinize gelir.',
        from: 'Gönderen adresi',
        displayName: 'Gönderen adı',
        replyTo: 'Yanıt adresi',
        replyToHint:
            'E-postalarınıza verilen yanıtların gideceği adres. Boş: Messora’nın adresi.',
        notConfigured: 'Messora’nın göndericisi henüz yapılandırılmadı.',
        mode: {
            platform: 'Messora göndericisi',
            custom: 'Kendi SMTP sunucunuz',
        },
        customTitle: 'Kendi SMTP sunucunuz',
        customHint:
            'Kurumsal planda e-postalar firmanızın kendi posta sunucusundan gidebilir. Sunucu hata verirse e-posta Messora’nın göndericisinden gider ve burada uyarı görünür.',
        customLocked:
            'Kendi SMTP sunucunuzdan gönderim Kurumsal plana dahildir.',
        lastFailure:
            'SMTP sunucunuz {date} tarihinde hata verdi ({error}); e-posta Messora’nın göndericisinden gönderildi.',
        saved: 'E-posta ayarları kaydedildi.',
        replyToInvalid:
            'Tam bir e-posta adresi girin, örneğin info@example.com.',
    },
    ai: {
        storedUnused:
            'Bu çalışma alanında kayıtlı kendi anahtarlarınız var. Saklanıyor ama bu planda kullanılmıyor; isterseniz silebilirsiniz.',
        ownLocked:
            'Kendi AI anahtarlarınız Kurumsal plana dahildir. O zamana kadar Messora AI ve planınızın AI kredisi kullanılır.',
        ownFallback:
            'Kendi anahtarlarınızdan biri seçili değilse ya da seçili anahtar kapalıysa Messora AI kullanılır ve AI kredisi sayılır.',
    },
    gate: {
        apiKeys:
            'Public API planınıza dahil değil. API anahtarları için Büyüme ya da üstü bir plan gerekir.',
        webhooks: "Webhook'lar planınıza dahil değil.",
    },
    admin: {
        nav: {
            plans: 'Planlar',
            planRequests: 'Plan talepleri',
            aiKeys: 'AI anahtarları',
        },
        plans: {
            title: 'Planlar',
            description:
                'Planların limitleri, özellikleri ve liste fiyatları. Değişiklikler o plandaki tüm firmalara 30 saniye içinde uygulanır.',
            add: 'Plan ekle',
            edit: 'Düzenle',
            key: 'Anahtar',
            name: 'Ad',
            nameTr: 'Ad (Türkçe)',
            nameEn: 'Ad (İngilizce)',
            descriptionTr: 'Açıklama (Türkçe)',
            descriptionEn: 'Açıklama (İngilizce)',
            sort: 'Sıra',
            tenants: 'Firmalar',
            prices: 'Fiyatlar',
            priceMonthly: 'Aylık fiyat',
            priceYearly: 'Yıllık fiyat',
            customPricing: 'Teklifle fiyatlandırılır',
            active: 'Aktif',
            activeHint: 'Firmalara atanabilir.',
            public: 'Herkese açık',
            publicHint: 'Çalışma alanlarının plan karşılaştırmasında görünür.',
            hidden: 'Gizli',
            inactive: 'Pasif',
            limitsTitle: 'Limitler',
            limitsHint: '0 sınırsız demektir.',
            featuresTitle: 'Özellikler',
            saved: 'Plan kaydedildi.',
            created: 'Plan eklendi.',
            keyHint: 'Küçük harf, rakam, - ve _ (sonradan değiştirilemez).',
        },
        tenant: {
            title: 'Plan',
            description: 'Firmanın planı, kullanımı ve AI kredisi.',
            plan: 'Plan',
            assign: 'Planı kaydet',
            assigned: 'Plan kaydedildi.',
            downgradeHint:
                'Plan düşürüldüğünde hiçbir şey silinmez: limitin üstündekiler çalışmaya devam eder, yalnızca yenisi eklenemez.',
            lots: 'Kredi kalemleri',
            lotsEmpty: 'Henüz kredi kalemi yok.',
            source: { plan: 'Plan', grant: 'Hediye', purchase: 'Satın alma' },
            granted: 'Verilen',
            used: 'Kullanılan',
            remaining: 'Kalan',
            expires: 'Bitiş',
            never: 'Süresiz',
            note: 'Not',
            grant: 'AI kredisi ver',
            grantHint:
                'Planın aylık kredisine eklenir; iki denetim kaydına da yazılır.',
            credits: 'Kredi',
            expiresAt: 'Bitiş (isteğe bağlı)',
            grantNote: 'Gerekçe',
            granted_: 'Kredi verildi.',
            submitGrant: 'Ver',
            assignTitle: 'Plan {from} yerine {to} olsun mu?',
            assignText:
                'Yeni limitler ve özellikler hemen geçerli olur. Mevcut dönem, süren deneme ve açık proformalar değişmez; yeni fiyat bir sonraki proformadan itibaren uygulanır. Değişiklik firmanın denetim kaydına yazılır.',
        },
        limits: {
            title: 'Özel limitler',
            description:
                'Bu firma için planın yerine geçen limitler ve özellikler.',
            none: 'Özel limit yok. Plandaki değerler geçerli.',
            edit: 'Düzenle',
            dialogHint:
                'Açtığınız satır plandaki değerin yerine geçer. Kapalı satırda planın değeri geçerlidir.',
            limitsTab: 'Limitler',
            template: 'Şablon',
            pickTemplate: 'Şablondan doldur',
            noTemplates: 'Henüz şablon yok',
            templateName: 'Şablon adı',
            saveTemplate: 'Şablon olarak kaydet',
            updateTemplate: 'Şablonu güncelle',
            deleteTemplate: 'Şablonu sil',
            deleteConfirm:
                '{name} silinsin mi? Bu şablonla doldurulan firmaların limitleri değişmez.',
            templateHint:
                'Şablon firmaya kopyalanır. Şablonu sonradan değiştirmek firmaları etkilemez.',
            templateSaved: 'Şablon kaydedildi.',
            templateDeleted: 'Şablon silindi.',
            planValue: 'Planda: {value}',
            useOwn: '{name}: özel değer',
            asPlanOn: 'Planda: açık',
            asPlanOff: 'Planda: kapalı',
            plan: 'Plan',
            on: 'Açık',
            off: 'Kapalı',
            clear: 'Hepsini plana döndür',
            save: 'Limitleri kaydet',
            saved: 'Özel limitler kaydedildi.',
            count: '{count} özel değer',
            needPlan: 'Önce firmaya bir plan verin.',
        },
        tenants: { plan: 'Plan' },
        aiKeys: {
            title: 'AI anahtarları',
            description:
                'Messora’nın sağlayıcı anahtarları. Bütün firmaların yapay zekâsı her zaman bu anahtarlarla çalışır; ücret AI kredisinden düşer.',
            alwaysTitle: 'Yapay zekâ her zaman platform anahtarıyla çalışır',
            alwaysHint:
                'Firmalar sağlayıcı, model veya anahtar seçemez ve kendi anahtarını bağlayamaz. Kullanılan anahtar, aşağıda seçilen varsayılan anahtardır.',
            add: 'Anahtar ekle',
            kind: 'Sağlayıcı',
            name: 'Ad',
            apiKey: 'API anahtarı',
            apiKeyKeep: 'Kayıtlı anahtarı korumak için boş bırakın.',
            baseUrl: 'Uç nokta (isteğe bağlı)',
            enabled: 'Etkin',
            models: '{count} model',
            test: 'Test et',
            tested: 'Kontrol edildi: {status}',
            remove: 'Kaldır',
            removeConfirm:
                'Messora’nın {name} anahtarı kaldırılsın mı? Bu anahtarla çalışan yapay zekâ, başka bir varsayılan anahtar seçilene kadar durur.',
            removed: 'Anahtar kaldırıldı.',
            saved: 'Anahtar kaydedildi.',
            empty: 'Henüz anahtar yok.',
            lastCheck: 'Son kontrol {date}',
            kindsHint:
                'DeepSeek kullanılamaz: yayımlanan alt işleyen listesi platform anahtarı için buna izin vermiyor.',
            refusedTitle: 'DeepSeek anahtarları Messora AI’da kullanılamaz',
            refusedHint:
                '{name}: yayımlanan alt işleyen listesi platform anahtarı için DeepSeek’e izin vermediğinden bu anahtar hiç kullanılmaz. Anahtarı kaldırın; varsayılan anahtar buysa başka bir anahtar seçin.',
            creditsTitle: 'AI kredisi ve varsayılan model',
            creditsHint:
                'İstek başı düşülen kredi = platform fiyat tablosundaki maliyet (USD) × kâr çarpanı ÷ kredi başı USD, 0,001 krediye yukarı yuvarlanır. Fiyatı olmayan model başarılı istek başına sabit kredi harcar.',
            usdPerCredit: 'Kredi başı USD',
            markup: 'Kâr çarpanı',
            unpriced: 'Fiyatsız istek başı kredi',
            defaultProvider: 'Varsayılan anahtar',
            defaultModel: 'Varsayılan model',
            defaultHint:
                'Bütün çalışma alanları bu anahtar ve modelle çalışır. Seçilmezse yapay zekâ çalışmaz. Çalışma alanları hangileri olduğunu görmez.',
            none: 'Yok',
            settingsSaved: 'AI ayarları kaydedildi.',
            example: 'Örnek: 0,002 $ tutan bir istek = {credits} kredi.',
            noneWarning:
                'Varsayılan sağlayıcı seçilmezse yapay zekâ yanıtları hiçbir firmada çalışmaz.',
        },
        email: {
            title: 'E-posta gönderici',
            description:
                'Platformun tüm e-postaları gönderdiği adres (SMTP üzerinden Resend). Çalışma alanlarının e-postaları buradan, firmanın adıyla gider.',
            source: {
                panel: 'Burada ayarlandı',
                env: 'Ortamdan (SMTP_*)',
                none: 'Yapılandırılmadı',
            },
            resendHint:
                'Resend: sunucu smtp.resend.com, port 465, TLS “tls”, kullanıcı “resend”, şifre = Resend API anahtarı; gönderen adresi Resend’de doğrulanmış bir alan adında olmalı.',
            envTitle: 'Ortam',
            envHint: 'Burada gönderici yoksa ortamdaki SMTP_* kullanılır.',
            host: 'Sunucu',
            port: 'Port',
            username: 'Kullanıcı',
            password: 'Şifre',
            passwordKeep: 'Kayıtlı şifreyi korumak için boş bırakın.',
            from: 'Gönderen',
            tls: 'TLS',
            save: 'Göndericiyi kaydet',
            clear: 'Ortamdakini kullan',
            saved: 'Gönderici kaydedildi.',
            testTo: 'Test e-postasının gideceği adres',
            test: 'Test gönder',
            testSent: 'Test e-postası gönderildi.',
        },
        requests: {
            title: 'Plan talepleri',
            description: 'Başka bir plan isteyen firmalar.',
            empty: 'Talep yok.',
            all: 'Tümü',
            status: {
                open: 'Açık',
                done: 'Tamamlandı',
                declined: 'Reddedildi',
            },
            company: 'Firma',
            from: 'Mevcut',
            to: 'İstenen',
            cycle: 'Dönem',
            message: 'Mesaj',
            requestedBy: 'Talep eden',
            created: 'Tarih',
            resolve: 'Sonuçlandır',
            resolveTitle: 'Talebi sonuçlandır',
            outcome: 'Sonuç',
            note: 'Not',
            apply: 'İstenen planı şimdi ata',
            resolved: 'Talep kapatıldı.',
        },
    },
    installable: 'Dahil, kurulu değil',
    installLink: 'Market’ten kurun',
    apiCallsNotInstalled:
        'Public API planınıza dahil. Kullanmak için Market’ten kurun.',
};

export default plans;

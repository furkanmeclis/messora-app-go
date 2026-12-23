import type { Messages } from '../en';

const google: Messages['google'] = {
    nav: {
        analytics: 'Analytics',
        conversions: 'Dönüşümler',
        search: 'Search Console',
        tags: 'Tag Manager',
        settings: 'Google',
    },
    common: {
        breakdown: 'Neye göre',
        refresh: 'Yeniden oku',
        updated: 'Google’dan alındı: {time}',
        settings: 'Bağlantı ayarları',
        all: 'Tümünü göster ({count})',
        less: 'Daha az göster',
        filter: 'Filtrele',
        noMatch: 'Eşleşen yok.',
        none: 'Bu dönemde veri yok.',
        asTable: 'Tablo olarak göster',
        day: 'Gün',
        presets: 'Dönem',
        lastDays: '{count} gün',
        before: 'Önceki {count} günde {value}',
        noBefore: 'Önceki {count} günde yok',
        synced: 'Kayıtlı veriler, son eşitleme {time}',
        notSynced: 'Kayıtlı veriler, henüz eşitlenmedi',
        syncNow: 'Google ile şimdi eşitle',
        syncRequested: 'Eşitleme bir dakika içinde başlar.',
        allTime: 'Tümü',
    },
    notConnected: {
        title: 'Google henüz bağlı değil',
        analytics:
            'Siteyi kimlerin ziyaret ettiğini görmek için hizmet hesabını ve GA4 mülk kimliğini ekleyin.',
        search_console:
            'Sitenin Google Arama’daki durumunu görmek için hizmet hesabını ve Search Console mülkünü ekleyin.',
        tag_manager:
            'Sitenin etiketlerini görmek ve değiştirmek için hizmet hesabını ve Tag Manager kapsayıcısını ekleyin.',
        action: 'Google’ı bağla',
    },
    failed: {
        title: 'Google veriyi vermedi',
    },
    analytics: {
        title: 'Analytics',
        description:
            'Google Analytics’ten, tanıtım sitesinin ziyaretçileri. Paneller izlenmez.',
        visitors: 'Ziyaretçi',
        newVisitors: '{value} kişi ilk kez geldi',
        sessions: 'Oturum',
        pageViews: 'Sayfa görüntüleme',
        keyEvents: 'Önemli etkinlik',
        engagement: 'Etkileşimli oturum',
        engagementInfo:
            '10 saniyeden uzun süren, önemli etkinlik içeren veya en az iki sayfa görüntülenen oturumlar.',
        duration: 'Ortalama oturum',
        perDay: 'Günlük: {metric}',
        zone: 'Günler {zone} saat dilimine göre.',
        today: 'Bugünün rakamları eksiktir; Google gün içinde tamamlar.',
        thresholded:
            'Google çok az kişiyle ilgili satırları gizler; bu yüzden listeler toplamdan kısa olabilir.',
        since: {
            title: 'Analytics {date} tarihinden beri sayıyor',
            description:
                'Bağlantı çalışıyor. Veri olan gün sayısı: {count}. Önceki dönemle karşılaştırma, yeterince gün biriktiğinde görünür.',
        },
        sources: 'Kaynaklar',
        source: 'Kaynak / ortam',
        campaigns: 'Kampanyalar',
        campaign: 'Kampanya',
        noCampaigns:
            'Kampanyadan gelen ziyaret yok. Reklam ve paylaşım bağlantılarınıza utm_campaign ekleyin.',
        pages: 'Sayfalar',
        page: 'Sayfa',
        events: 'Etkinlikler',
        event: 'Etkinlik',
        count: 'Sayı',
        keyEvent: 'Önemli etkinlik',
        channels: 'Kanallar',
        channel: 'Kanal',
        landingPages: 'Giriş sayfaları',
        landingPage: 'Giriş sayfası',
        countries: 'Ülkeler',
        country: 'Ülke',
        devices: 'Cihazlar',
        device: 'Cihaz',
        visitorsSummed:
            'Her günün ziyaretçileri toplanır: iki gün gelen biri iki kez sayılır.',
        empty: {
            title: 'Bağlantı çalışıyor, ama bu dönem için veri yok',
            description:
                'Ziyaretler, site etiketi yüklendiğinde ve ziyaretçi analiz çerezlerini kabul ettiğinde sayılır. Google raporlara birkaç saat sonra, yeni bir mülkte bir iki gün sonra yazar; son 30 dakika yukarıda hemen görünür.',
            live: 'Sitede şu anda ziyaretçi var. Google onları raporlara birkaç saat sonra, yeni bir mülkte bir iki gün sonra yazar.',
        },
        live: {
            title: 'Şu an',
            visitors: 'son 30 dakikadaki ziyaretçi',
            minutes: 'Son 30 dakikada dakika başına ziyaretçi',
            ago: '{count} dk önce',
            now: 'şimdi',
            pages: 'Bulundukları sayfalar',
            countries: 'Ülkeler',
            events: 'Etkinlikler',
            nobody: 'Şu anda sitede kimse yok.',
            failed: 'Canlı rakamlar okunamadı.',
        },
    },
    conversions: {
        title: 'Dönüşümler',
        description:
            'Hangi kampanyalar kayıt ve ilk ödeme getiriyor. Google’dan değil, Messora’nın kendi kayıtlarından.',
        signups: 'Kayıt',
        payments: 'İlk ödeme',
        value: 'İlk ödeme tutarı',
        touch: {
            label: 'Hangi ziyaret sayılsın',
            last: 'Son ziyaret',
            first: 'İlk ziyaret',
        },
        campaigns: 'Kampanyalar',
        campaign: 'Kampanya ve kaynak',
        noCampaign: 'Kampanyasız',
        empty: 'Bu dönemde kayıt veya ilk ödeme yok.',
        note: 'Kayıt, e-posta adresi onaylanınca sayılır ve kaydın gününe yazılır; ilk ödeme, ödendiği güne yazılır. Tutarlara KDV dahil değildir. Test ödemeleri, tamamen iade edilen kart ödemeleri ve yöneticilerin açtığı firmalar sayılmaz. Günler İstanbul saatine göredir.',
        switches: {
            title: 'Anahtarlar',
            description:
                'Dönüşüm ölçümünün bir bölümünü yayın gerekmeden hemen kapatın. Her değişiklik denetim kaydına yazılır.',
            ads: 'Google Ads dönüşümleri',
            adsText:
                'Kayıtlar, pazarlama çerezlerine onay veren ziyaretçilerin reklam tıklama kimliğini (gclid, gbraid, wbraid, fbclid) saklar ve aşağıdaki dosyalar indirilebilir. Kapalıyken yeni tıklama kimliği saklanmaz ve dosyalar verilmez; kampanya ve kaynak yine kaydedilir.',
            events: 'Google Analytics’e kayıt etkinliği',
            eventsText:
                'Kayıtlar, analiz çerezlerine onay veren ziyaretçilerin Analytics kimliklerini saklar ve sunucu bir sign_up etkinliği gönderir. Kapalıyken yeni kimlik saklanmaz ve hiçbir şey gönderilmez; saklanmış kimlikler yine 48 saat sonra silinir.',
        },
        ads: {
            title: 'Google Ads’e aktarma',
            description:
                'Yalnızca sitede pazarlama çerezlerine onay veren, son 90 gün içinde bir Google reklamına tıklamış kişilerin dönüşümleri. Dosyada kişi veya firma bilgisi yoktur.',
            signups: 'Dosyadaki kayıt: {count}',
            first_payments: 'Dosyadaki ilk ödeme: {count}',
            name: 'Google Ads’teki dönüşüm işleminin adı: {name}',
            download: 'CSV indir',
            hint: 'Google Ads’te bu adlarla iki dönüşüm işlemi oluşturun ve dosyayı Veri Yöneticisi’nden yükleyin. Aynı dönüşüm ikinci kez yüklenirse Google onu bir daha saymaz. Her indirme denetim kaydına yazılır.',
            switchedOff:
                'Kapalı: dosya indirilemez ve yeni tıklama kimliği saklanmaz.',
        },
        analytics: {
            title: 'Google Analytics’e kayıt etkinliği',
            sent: 'Bu dönemdeki {total} kaydın {count} tanesi Analytics’e gönderildi.',
            off: 'Gönderilmiyor: ölçüm kimliği veya API gizli anahtarı eksik.',
            hint: 'Tamamlanan her kayıt için sunucudan bir sign_up etkinliği gider; yalnızca sitede analiz çerezlerine onay verenler için. Bu yüzden Analytics’teki sayı buradakinden düşüktür.',
            switchedOff: 'Kapalı: Analytics’e hiçbir şey gönderilmez.',
        },
    },
    search: {
        title: 'Search Console',
        description:
            '{site} Google Arama’da nasıl görünüyor ve hangi sayfaları dizinde.',
        descriptionShort:
            'Site Google Arama’da nasıl görünüyor ve hangi sayfaları dizinde.',
        tabs: {
            results: 'Arama sonuçları',
            index: 'Dizin durumu',
        },
        clicks: 'Tıklama',
        impressions: 'Gösterim',
        ctr: 'Tıklama oranı',
        position: 'Ortalama konum',
        positionInfo:
            'Sonuçlardaki sıra; 1 en üsttür, düşük olması daha iyidir.',
        perDay: 'Günlük: {metric}',
        positionPerDay: 'Günlük ortalama konum (1 en üstte)',
        incomplete: '{date} ve sonrasının rakamları henüz kesinleşmedi.',
        queries: 'Sorgular',
        query: 'Sorgu',
        pages: 'Sayfalar',
        page: 'Sayfa',
        hidden: 'Google nadir sorguları göstermez; bu yüzden listenin toplamı genel toplamdan azdır.',
        empty: {
            title: 'Bu dönemde Google Arama’da görünmedi',
            description:
                'Google verileri bir iki gün sonra bildirir. Daha uzun bir dönem seçin veya Dizin durumu’ndan sayfaların dizinde olup olmadığına bakın.',
        },
        countries: 'Ülkeler',
        country: 'Ülke',
        devices: 'Cihazlar',
        device: 'Cihaz',
        deviceNames: {
            desktop: 'Masaüstü',
            mobile: 'Mobil',
            tablet: 'Tablet',
        },
        openDetail: 'Geçmişini göster',
        openPage: 'Sayfayı aç',
        detail: {
            query: 'Arama sorgusu',
            page: 'Aramadaki sayfa',
            back: 'Arama sonuçları',
            queryDescription:
                '“{query}” sorgusunun Google Arama’daki seyri, kayıtlı günlerden.',
            pageDescription:
                '{page} sayfasının Google Arama’daki seyri, kayıtlı günlerden.',
            rankingPages: 'Bu sorguda gösterilen sayfalar',
            queries: 'Sayfanın gösterildiği sorgular',
            notStored: {
                title: 'Henüz kayıtlı veri yok',
                description:
                    'Arama verileri her gece 00:00 UTC’de kaydedilir; ilk eşitleme bağlantıdan sonraki bir dakika içinde başlar. Birkaç dakika sonra yeniden bakın.',
            },
            empty: {
                title: 'Bu dönemde gösterim yok',
                description:
                    'Daha uzun bir dönem seçin ya da kayıtlı bütün günler için “Tümü”nü seçin.',
            },
        },
        sitemaps: {
            title: 'Site haritaları',
            none: 'Gönderilmiş site haritası yok. Göndermek, Google’ın sayfaları bulmasına yardımcı olur.',
            address: 'Site haritası adresi',
            submit: 'Gönder',
            again: 'Yeniden gönder',
            submitted: 'Site haritası gönderildi. Google yakında okur.',
            confirm: 'Site haritası Google’a gönderilsin mi?',
            confirmText:
                'Google Search Console’a {site} mülkü için {url} gönderilir.',
            pending: 'Google bekleniyor',
            read: 'Okundu',
            errors: '{count} hata',
            warnings: '{count} uyarı',
            urls: '{count} sayfa',
            submittedAt: 'Gönderildi: {date}',
            readAt: 'Google okudu: {date}',
            notRead: 'Google henüz okumadı',
        },
        index: {
            title: 'Sayfaların dizin durumu',
            description:
                'Site haritasındaki sayfalar ve Google’ın her biri için söylediği. Google günde {limit} denetime izin verir; her sayfa günde bir denetlenir.',
            refresh: 'Şimdi denetle',
            requested:
                'Denetim bir dakika içinde başlar. Son bir saatte denetlenen sayfalar atlanır.',
            queued: 'Denetim bir dakika içinde başlar.',
            running: 'Sayfalar denetleniyor.',
            finished: 'Son denetim: {date}',
            quota: 'Bugün {limit} denetimin {used} tanesi kullanıldı',
            failed: 'Son denetim yarıda kaldı',
            indexed: 'Dizinde',
            not_indexed: 'Dizinde değil',
            problem: 'Hata',
            waiting: 'Denetlenmedi',
            page: 'Sayfa',
            status: 'Durum',
            reason: 'Google’a göre',
            crawled: 'Son tarama',
            checked: 'Denetim',
            never: 'Hiç',
            inspect: 'Bu sayfayı denetle',
            inspected: 'Sayfa denetlendi.',
            open: 'Search Console’da aç',
            canonical: 'Google bunun yerine {url} adresini gösteriyor',
            none: 'Henüz sayfa yok. İlk denetim site haritasını okuyunca burada görünürler.',
        },
        reasons: {
            indexed: 'Gönderildi ve dizine eklendi',
            indexedUnsubmitted: 'Dizinde, site haritasında yok',
            indexedBlocked: 'robots.txt engellese de dizinde',
            unknown: 'Google sayfayı henüz bilmiyor',
            discovered: 'Bulundu, henüz taranmadı',
            crawled: 'Tarandı, şimdilik dizine eklenmedi',
            redirect: 'Başka bir sayfaya yönlendiriyor',
            notFound: 'Bulunamadı (404)',
            soft404: 'Boş sayfa gibi görünüyor (soft 404)',
            serverError: 'Sunucu hatası (5xx)',
            redirectError: 'Yönlendirme hatası',
            noindex: 'Bilerek dışarıda bırakıldı (noindex)',
            robots: 'robots.txt engelliyor',
            alternate: 'Dizindeki bir sayfanın başka sürümü',
            duplicate: 'Kopya; ana sayfa seçilmemiş',
            otherCanonical: 'Kopya; Google başka bir ana sayfa seçti',
        },
    },
    tags: {
        title: 'Tag Manager',
        description:
            'Tanıtım sitesinin piksel kapsayıcısı. Değişiklikler taslağa gider, yayınladığınızda siteye yansır.',
        container: 'Kapsayıcı',
        live: 'Yayındaki sürüm',
        version: 'Sürüm {id}',
        nothingLive: 'Henüz yayınlanan yok',
        workspace: 'Çalışma alanı',
        open: 'Tag Manager’da aç',
        pending: 'Yayınlanmayı bekleyenler',
        pendingNone: 'Değişiklik yok. Aşağıdakiler yayında.',
        pendingSome:
            'Bu değişiklikler yalnızca taslakta; site henüz yüklemiyor.',
        guide: {
            title: 'Nasıl çalışır',
            intro: 'Tag Manager, reklam ağlarının küçük kodlarını (piksel) tanıtım sitesine yükler. Ziyaretler burada değil, Analytics’te sayılır.',
            done: 'Tamam',
            todo: 'Yapılacak',
            check: 'Kendiniz bakın',
            steps: {
                connected: {
                    title: 'Kapsayıcıyı bağlayın',
                    text: 'Bu panel {name} ({id}) kapsayıcısını okur ve değiştirir.',
                },
                website: {
                    title: 'Siteye yükletin',
                    text: 'Sitenin sunucusunda GTM_ID değeri {id} olmalı; panel bunu göremez. Kapsayıcı yalnızca pazarlama çerezlerini kabul eden ziyaretçilerde yüklenir.',
                },
                tag: {
                    title: 'Piksel ekleyin',
                    text: 'Reklam verdiğiniz ağın pikselini ekleyin. Kimliği o ağın reklam hesabında yazar.',
                },
                published: {
                    title: 'Yayınlayın',
                    text: 'Yeni etiket, siz Yayınla’ya basana kadar taslakta bekler. Google dışındaki ağlarda önce sitenin yazılımcısı ağa izin vermeli ve çerez politikasına eklemeli.',
                },
            },
            blocked:
                'Şu etiketler sitede çalışmaz, çünkü site ziyaretleri kendi Google etiketiyle sayar: {names}. Tag Manager’da kaldırabilirsiniz.',
            tags: 'Sitede çalışan kod.',
            triggers:
                'Etiketin ne zaman çalışacağı; örneğin iletişim formu gönderilince.',
            variables:
                'Etiket ve tetikleyicilerin kullandığı değerler; örneğin sayfa adresi.',
            connect: {
                title: 'Google’da yapılacaklar',
                account:
                    'Google Cloud’da Tag Manager API’yi açın, bir hizmet hesabı oluşturup JSON anahtarını indirin.',
                container:
                    'Tag Manager’da tanıtım sitesi için “Web” türünde bir kapsayıcı oluşturun.',
                access: 'Tag Manager → Yönetici → Kullanıcı yönetimi’nde hizmet hesabının adresini kapsayıcıda “Yayınla” izniyle ekleyin.',
                ids: 'Anahtarı, hesap ve kapsayıcı numaralarını Platform ayarları → Google’a girin. Bunlar Tag Manager adresindeki iki sayıdır, GTM-… değildir.',
            },
        },
        conflicts:
            'Çalışma alanı daha yeni bir sürümle çakışıyor. Çakışmaları Tag Manager’da çözüp sonra yayınlayın.',
        list: 'Etiketler',
        triggers: 'Tetikleyiciler',
        variables: 'Değişkenler',
        name: 'Ad',
        type: 'Tür',
        firesOn: 'Ne zaman çalışır',
        paused: 'Duraklatıldı',
        noTags: 'Henüz etiket yok. Başlamak için bir piksel ekleyin.',
        noTriggers:
            'Kendi tetikleyiciniz yok. “All Pages” ve izin tetikleyicileri hazır gelir.',
        noVariables: 'Değişken yok.',
        change: {
            added: 'Yeni',
            updated: 'Değişti',
            deleted: 'Kaldırıldı',
        },
        kind: {
            tag: 'Etiket',
            trigger: 'Tetikleyici',
            variable: 'Değişken',
            folder: 'Klasör',
            misc: 'Diğer',
        },
        types: {
            googtag: 'Google etiketi',
            gaawe: 'GA4 etkinliği',
            awct: 'Google Ads dönüşümü',
            sp: 'Google Ads yeniden pazarlama',
            gclidw: 'Dönüşüm bağlayıcı',
            html: 'Özel HTML',
            img: 'Özel resim',
            built_in: 'Hazır',
            v: 'Siteden gelen değer',
            customEvent: 'Site etkinliği',
        },
        add: {
            button: 'Piksel ekle',
            title: 'Piksel ekle',
            description:
                'Etiket {container} taslağına eklenir. Site, siz yayınladıktan sonra yükler.',
            added: 'Etiket taslakta. Siteye yansıması için yayınlayın.',
            template: 'Şablon',
            templates: {
                ga4: 'Google Analytics 4',
                google_ads: 'Google Ads dönüşümü',
                meta_pixel: 'Meta Pixel',
                linkedin: 'LinkedIn Insight',
                tiktok: 'TikTok Pixel',
            },
            hints: {
                ga4: 'Her sayfadaki ziyaretleri sayar.',
                google_ads: 'Reklamlarınıza dönüşüm bildirir.',
                meta_pixel: 'Facebook ve Instagram reklamları.',
                linkedin: 'LinkedIn reklamları.',
                tiktok: 'TikTok reklamları.',
            },
            ids: {
                ga4: 'Ölçüm kimliği',
                google_ads: 'Dönüşüm kimliği',
                meta_pixel: 'Piksel kimliği',
                linkedin: 'Partner kimliği',
                tiktok: 'Piksel kimliği',
            },
            ga4Warning:
                'Messora sitesi ziyaretleri kendi etiketiyle sayar ve kapsayıcıdaki GA4 etiketlerini engeller; bu etiket orada çalışmaz.',
            label: 'Dönüşüm etiketi',
            value: 'Değer (isteğe bağlı)',
            currency: 'Para birimi',
            event: 'Site etkinliği',
            eventOptional: 'Site etkinliği (isteğe bağlı)',
            eventHint:
                'Etkinliğin dataLayer’daki adı. Site generate_lead (iletişim formu) ve sign_up_click gönderir.',
            eventHintOptional:
                'Her sayfada çalışması için boş bırakın. Site generate_lead (iletişim formu) ve sign_up_click gönderir.',
            pixelEvent: {
                meta_pixel: 'Meta etkinliği',
                tiktok: 'TikTok etkinliği',
                linkedin: 'LinkedIn dönüşüm kimliği',
            },
            name: 'Etiket adı (isteğe bağlı)',
            consent:
                'Piksel, ziyaretçinin pazarlama çerezi onayını bekler. Yayınlamadan önce site, ağın adreslerine izin vermeli (server/tags.mjs) ve çerez politikasında ağı anmalıdır.',
            consentGoogle:
                'Etiket ziyaretçinin çerez seçimine uyar (Consent Mode). Site, Google Ads dönüşümlerini kendisi de bildirebilir; ikisinden birini kullanın, yoksa iki kez sayılır.',
            submit: 'Taslağa ekle',
            errors: {
                required: 'Bu alan gerekli.',
                format: 'Biçimi doğru görünmüyor. Örnek: {example}',
                formatPlain: 'Biçimi doğru görünmüyor.',
            },
        },
        publish: {
            button: 'Yayınla',
            title: 'Siteye yayınlansın mı?',
            description:
                'Bu değişiklikler sitenin tüm ziyaretçilerine hemen gider. Önceki bir sürüm Tag Manager’da yeniden yayınlanabilir.',
            name: 'Sürüm adı (isteğe bağlı)',
            notes: 'Notlar (isteğe bağlı)',
            confirm: 'Onaylamak için {id} yazın',
            submit: 'Şimdi yayınla',
            published: 'Sürüm {version} yayında.',
        },
    },
    settings: {
        title: 'Google',
        description:
            'Tanıtım sitesinin Google hesapları: Analytics, Search Console ve Tag Manager. Üçünü de tek bir hizmet hesabı okur.',
        saved: 'Google ayarları kaydedildi.',
        save: 'Kaydet',
        account: 'Hizmet hesabı',
        accountNone:
            'Henüz hizmet hesabı yok. Google Cloud’da oluşturun, JSON anahtarını indirin ve adresine aşağıdaki her üründe erişim verin.',
        accountPanel: 'Burada, şifreli olarak kayıtlı.',
        accountEnvironment: 'Sunucunun ortam değişkenlerinden geliyor.',
        accountBroken: 'Anahtar kullanılamıyor: {detail}',
        project: 'Proje: {id}',
        key: 'JSON anahtarı',
        keyReplace: 'JSON anahtarını değiştir',
        keyHint:
            'Dosyanın tamamını yapıştırın veya dosyayı seçin. Şifreli saklanır ve bir daha gösterilmez.',
        keyPlaceholder: 'Anahtar dosyasının içeriğini yapıştırın',
        keyInvalid: 'Bu, bir hizmet hesabının JSON anahtarı değil.',
        remove: 'Anahtarı kaldır',
        removeText:
            'Sunucunun ortam değişkenlerinde anahtar yoksa sayfalar çalışmaz.',
        source: {
            panel: 'Burada kayıtlı',
            environment: 'Ortam değişkeni',
            none: 'Ayarlanmadı',
        },
        environmentHint:
            'Bunu sunucunun ortam değişkeni belirliyor; buraya yazılan değer onun önüne geçer. Geri dönmek için alanı boşaltın.',
        property: 'GA4 mülk kimliği',
        propertyHint:
            'Yönetici → Mülk ayrıntıları altındaki sayı. Hizmet hesabına Görüntüleyici rolü verin.',
        measurement: 'Ölçüm kimliği',
        measurementHint:
            'G-…, veri akışından. Kayıt etkinliği için gerekir ve etiket eklerken önerilir; raporlar için gerekmez.',
        signups: 'Analytics’e kayıt etkinliği',
        signupsText:
            'Tamamlanan kayıtları Analytics’e sign_up etkinliği olarak gönderir; yalnızca sitede analiz çerezlerine onay verenler için ve kişi veya firma bilgisi olmadan. Yukarıdaki ölçüm kimliği de gerekir.',
        secret: 'API gizli anahtarı',
        secretReplace: 'API gizli anahtarını değiştir',
        secretHint:
            'Analytics → Yönetici → Veri akışları → site akışı → Measurement Protocol API gizli anahtarları. Şifreli saklanır ve bir daha gösterilmez. Google yanlış anahtarı da kabul etmiş görünür; etkinliğin geldiğini Analytics’te kontrol edin.',
        secretRemove: 'Gizli anahtarı kaldır',
        secretRemoveText:
            'Sunucunun ortam değişkenlerinde de yoksa kayıtlar Analytics’e gönderilmez.',
        site: 'Mülk',
        siteHint:
            'Alan adı için sc-domain:example.com, adres için https://example.com/. Site haritası göndermek için hizmet hesabına tam erişim verin.',
        gtmAccount: 'Hesap kimliği',
        gtmContainer: 'Kapsayıcı kimliği',
        gtmHint:
            'Tag Manager adresindeki iki sayı: accounts/…/containers/… (GTM-… değil). Hizmet hesabına Yayınlama izni verin.',
        test: 'Bağlantıyı dene',
        testOk: 'Bağlandı: {detail}',
        testFailed: 'Bağlanamadı',
        unsaved: 'Önce kaydedin; deneme kayıtlı değerlerle yapılır.',
        ready: 'Ayarlandı, denenmedi',
        verified: 'Bağlantı çalışıyor',
        broken: 'Bağlantı hatası',
        checkedAt: 'Son yanıt: {time}',
        answered: 'Google yanıt verdi.',
        notReady: 'Eksik',
    },
};
export default google;

import type { Messages } from '../en';

const campaigns: Messages['campaigns'] = {
    title: 'Kampanyalar',
    create: 'Yeni kampanya',
    filter: 'Durum',
    emptyTitle: 'Henüz kampanya yok',
    emptyBody: 'Onaylı bir şablonu bir etikete, gruba ya da segmente gönderin.',
    emptyFiltered: 'Bu filtrede kampanya yok',
    selectOne: 'İlerlemesini görmek için bir kampanya seçin.',
    search: 'Kampanya ara',
    noResults: 'Aramayla eşleşen kampanya yok.',
    open: 'Aç',
    more: 'Kampanya işlemleri',
    status: {
        draft: 'Taslak',
        scheduled: 'Zamanlandı',
        preparing: 'Hazırlanıyor',
        running: 'Gönderiliyor',
        paused: 'Duraklatıldı',
        paused_limit: 'Limit bekleniyor',
        completed: 'Tamamlandı',
        cancelled: 'İptal edildi',
        failed: 'Başarısız',
    },
    resends: {
        status: 'Gönderim bitti, yeniden denenecekler var',
        count: '{count} kişi daha sonra yeniden denenecek',
        next: 'sonraki deneme {at}',
        why: 'Meta, bir kişinin alabileceği pazarlama mesajı sayısını sınırlar. Bu kişilere kendiliğinden yeniden gönderilir.',
        plan: {
            title: 'Meta’nın erteledikleri',
            intro: 'Meta, bir kişinin alabileceği pazarlama mesajı sayısını sınırlar ve bazı mesajları erteler. Bu kişiler ne zaman yeniden denensin?',
            auto: 'Otomatik',
            autoHint: 'Ertelendikten 24 saat sonra',
            at: 'Tarih ve saat seç',
            atHint: 'En erken 24 saat sonra',
            off: 'Yeniden denenmesin',
            offHint: 'Gönderim bitince kampanya biter',
            when: 'Sonraki deneme',
            attempts: 'En çok kaç deneme daha?',
            attemptsValue: '{count} deneme',
            attemptsHint:
                'Meta yine ertelerse ikinci deneme bir gün sonra yapılır.',
            until: 'Son tarih',
            untilHint:
                'Bu tarihten sonra bu kampanyadan kimse mesaj almaz; ilk mesajını bekleyenler de.',
            rules: 'Sessiz saatler, izinler ve gönderim sınırları sonraki denemelerde de geçerlidir.',
            sumAuto: 'Ertelendikten 24 saat sonra otomatik denenir',
            sumAt: 'Sonraki deneme {at}',
            sumOff: 'Yeniden denenmez',
            sumAttempts: 'en çok {count} deneme daha',
            sumUntil: 'son tarih {at}',
            change: 'Planı değiştir',
            dialogTitle: 'Sonraki denemeleri planla',
            save: 'Planı kaydet',
            saved: 'Plan kaydedildi.',
            ended: 'Kampanya bitti.',
            endNow: 'Kampanyayı bitir',
            offEnds: '{count} kişi yeniden denenmez ve kampanya hemen biter.',
            offLater:
                'Ertelenen kişiler yeniden denenmez. Kampanya, kalan kişilere gönderim bitince biter.',
            eAt: 'En erken 24 saat sonrası, en geç 30 gün sonrası seçilebilir.',
            eUntil: 'Son tarih, sonraki denemeden sonra ve en çok 31 gün içinde olmalıdır.',
        },
    },
    rowProgress: '{total} alıcının {done} tanesi işlendi',
    recipients: '{count} alıcı|{count} alıcı',
    scheduledFor: '{when} başlar',
    eta: 'Yaklaşık {time} kaldı',
    rate: 'Saniyede {rate} mesaj',
    units: {
        h: 'sa',
        min: 'dk',
        s: 'sn',
    },
    live: 'Canlı',
    progress: 'İlerleme',
    stats: {
        total: 'Alıcı',
        sent: 'Gönderildi',
        delivered: 'İletildi',
        read: 'Okundu',
        failed: 'Başarısız',
        skipped: 'Atlandı',
        pending: 'Bekliyor',
        replied: 'Yanıtladı',
    },
    suggested: {
        viaApi: 'API ile oluşturuldu',
        viaKey: 'API ile oluşturuldu: {key}',
        at: 'Önerilen gönderim: {date}',
        hint: 'Kampanya bu saatte kendiliğinden başlamaz. Kontrol edip siz zamanlayın ya da hemen başlatın.',
        passed: 'Önerilen gönderim saati geçti: {date}',
        passedHint: 'Yeni bir saat seçin ya da şimdi başlatın.',
        chosen: 'Önerilen saat seçili geldi ({date}). Değiştirebilirsiniz.',
    },
    details: 'Ayrıntılar',
    template: 'Şablon',
    number: 'Gönderen numara',
    audience: 'Hedef kitle',
    audienceAll: 'Tüm kişiler',
    audienceTag: 'Etiket',
    audienceGroup: 'Grup',
    audienceSegment: 'Segment',
    audienceContacts: 'Seçili kişiler',
    audiencePrevious: 'Önceki kampanyanın ulaşamadıkları',
    createdAt: 'Oluşturuldu',
    startedAt: 'Başladı',
    finishedAt: 'Bitti',
    endedLastDate:
        'Kampanyanın son tarihi geçti. Son tarihten önce sırası gelmeyen kişilere mesaj gönderilmedi.',
    endedOffer:
        'Kampanya bitmeden teklifin süresi doldu. Kalan kişilere gönderilmedi.',
    endedDisconnected:
        'WhatsApp bağlantısı kesikken kampanyanın süresi doldu. Teklif sona erdiği için kalan kişilere gönderilmedi.',
    pausedReason: {
        iys_unavailable: 'İYS’ye ulaşılamadı',
        manual: 'Bir ekip arkadaşı duraklattı.',
        messaging_limit:
            'Mesajlaşma limiti bekleniyor; kendiliğinden devam eder.',
        offer_expired: 'Bağlı teklifin süresi doldu.',
        channel_disconnected:
            'WhatsApp bağlantısı kesildi. Hesap yeniden bağlanınca kalan kişilere kendiliğinden devam eder.',
        template_category_changed:
            'Meta şablonun kategorisini değiştirdi, onayınız bekleniyor.',
        template_category_unverified: 'Şablonun kategorisi Meta’dan okunamadı.',
        template_unavailable:
            'WhatsApp yeniden bağlandı, ama şablon bu hesapta yok ya da onaylı değil.',
        system: 'Messora duraklattı.',
        spam_protection:
            'Kampanya koruması duraklattı (spam ve kalite sinyalleri).',
        quiet_hours:
            'Sessiz saatlerin bitmesi bekleniyor; kendiliğinden devam eder.',
        contact_limit:
            'Çalışma alanının kişi sınırı doldu ve kalanların hepsi yeni. Kendiliğinden devam etmez: yer açılınca elle devam ettirin ya da iptal edip yeni kişi içermeyen bir hedef kitleyle yeni kampanya oluşturun.',
        subscription_read_only: 'Çalışma alanı salt okunur.',
        message_balance:
            'Eski mesaj bakiyesi kontrolü nedeniyle duraklatıldı; devam ettirebilirsiniz.',
        other: 'Duraklatıldı: {reason}',
    },
    buttons: {
        title: 'Buton otomasyonları',
        question: 'Bu kampanyada çalışsın mı?',
        yes: 'Evet, çalışsın',
        no: 'Hayır',
        noneCanRun:
            'Bu otomasyonlar çalışamaz. Kampanya gönderilir, basanların mesajı gelen kutusuna düşer.',
        unread: 'Butonların otomasyonları okunamadı. Şimdi başlatırsanız bu kampanyada çalışmazlar.',
        results: 'Butonlar',
        resultsOn:
            'Bir butona ilk basış, o butonun otomasyonunu kişi başına bir kez çalıştırır.',
        resultsOff:
            'Buton otomasyonları bu kampanyada kapalı; basışlar yine de sayılır.',
        missing: 'Çalışıp çalışmayacağını seçin.',
        started: '{name}: {count} kez çalıştı',
        state: {
            inactive: 'Otomasyon kapalı: açılana kadar çalışmaz',
            deleted: 'Otomasyon silinmiş: çalışmaz',
            button_missing: 'Bu buton şablonda artık yok',
        },
    },
    category: {
        title: 'Meta şablonun kategorisini değiştirdi',
        moved: 'Kategori: {from} → {to}',
        cost: 'Tahmini maliyet: {from} → {to}',
        spent: 'Şu ana kadarki maliyet: {amount}',
        remaining: 'Kalan kişi: {count}',
        eligible: 'Bu kategoride gönderilebilecek kişi: {count}',
        remainingCost: 'Kalan tahmini maliyet: {from} → {to}',
        noCost: 'hesaplanamıyor',
        confirm: '{category} olarak gönder',
        marketingRules:
            'Pazarlama olarak devam ederse kalan herkes için pazarlama izni ve İYS yeniden kontrol edilir; izni olmayanlara gönderilmez.',
    },
    resumesAt: '{when} devam eder',
    actions: {
        start: 'Başlat',
        pause: 'Duraklat',
        resume: 'Devam ettir',
        cancel: 'Kampanyayı iptal et',
        delete: 'Sil',
    },
    confirm: {
        startTitle: 'Kampanya başlatılsın mı?',
        startBody:
            '{count} alıcı mesajı hemen alacak. Gönderim sürerken duraklatabilir veya iptal edebilirsiniz, ancak gönderilmiş mesajlar geri alınamaz.',
        cancelTitle: 'Kampanya iptal edilsin mi?',
        cancelBody:
            'Henüz gönderilmemiş alıcılar düşer. Bu işlem geri alınamaz.',
        deleteTitle: 'Kampanya silinsin mi?',
        deleteBody: 'İstatistikleri de silinir.',
        startBodyAll:
            'Tüm hedef kitle mesajı hemen alacak. Gönderim sürerken duraklatabilir veya iptal edebilirsiniz, ancak gönderilmiş mesajlar geri alınamaz.',
    },
    done: {
        start: 'Kampanya başladı',
        pause: 'Kampanya duraklatıldı',
        resume: 'Kampanya devam ediyor',
        cancel: 'Kampanya iptal edildi',
        delete: 'Kampanya silindi',
    },
    readOnly:
        'Çalışma alanı şimdilik salt okunur: kampanyalar başlatılamaz ya da devam ettirilemez.',
    showAnalytics: 'Analitik',
    wizard: {
        iys: {
            title: 'İYS (Türkiye numaraları)',
            counts: '{inScope} Türkiye (+90) numarası; {unconsented} tanesinin kayıtlı pazarlama izni yok.',
            consentedOnly: 'Yalnızca izin verenlere gönder',
            consentedOnlyHint:
                'Kayıtlı izni olmayan Türkiye numaraları atlanır; diğer herkes mesajı alır.',
            gateTitle: 'Türkiye numaraları için İYS kuralı',
            gateBody:
                'Pazarlama şablonları Türkiye (+90) numaralarına yalnızca İYS eklentisiyle ya da kayıtlı izinle gider. Yazdığınız kişilerin izninden işletmeniz sorumludur.',
            openMarket: 'İYS’yi Market’te aç',
            consentedOnlySet:
                'Bu kampanyayı yalnızca izin verenler alacak. Yeniden başlatın.',
            checked:
                'İYS: {ret} ret, {unknown} kayıtsız, {unavailable} başlangıçta sorulur.',
        },
        title: 'Yeni kampanya',
        next: 'İleri',
        startShort: 'Başlat',
        scheduleShort: 'Planla',
        sendLater: 'Daha sonra gönder',
        steps: {
            basics: 'Temel bilgiler',
            audience: 'Hedef kitle',
            template: 'Şablon',
            variables: 'Değişkenler',
            review: 'Kontrol ve gönderim',
        },
        name: 'Kampanya adı',
        namePlaceholder: 'Kış indirimi',
        number: 'Gönderen',
        noNumbers:
            'Bağlı telefon numarası yok. Web panelinden bir numara bağlayın.',
        audienceKind: 'Kimlere gidecek',
        preview: 'Önizleme',
        when: 'Ne zaman',
        inAnHour: 'Bir saat içinde',
        tomorrowMorning: 'Yarın 09:00',
        eligible: 'Gönderilecek',
        estimate: 'Tahmini süre',
        finishAt: 'Yaklaşık {when} biter',
        checking: 'Hedef kitle kontrol ediliyor…',
        saveDraft: 'Taslak olarak kaydet',
        schedule: 'Kampanyayı zamanla',
        missing: {
            resendAt:
                'En erken 24 saat sonrası, en geç 30 gün sonrası seçilebilir.',
            resendUntil:
                'Son tarih, sonraki denemeden sonra ve en çok 31 gün içinde olmalıdır.',
            name: 'Kampanyaya bir ad verin.',
            number: 'Gönderen numarayı seçin.',
            audience: 'Kimlere gideceğini seçin.',
            template: 'Bir şablon seçin.',
            values: 'Bir alan seçin veya metin yazın.',
            schedule: 'Gelecekte bir zaman seçin.',
            classes: 'En az bir sebep seçin.',
            notApproved: 'Bu şablonu Meta onaylamadı. Başka bir şablon seçin.',
            file: 'Dosyayı seçin.',
            location: 'Enlem ve boylamı girin.',
            expiration: 'Teklif, kampanya başladıktan sonra bitmeli.',
        },
        reason: {
            iys_required: 'İzin yok; İYS gerekli',
            iys_ret: 'İYS’de ret',
            iys_unknown: 'İYS’de kayıt yok',
            iys_unavailable: 'İYS’ye ulaşılamadı',
            iys_no_consent: 'İzinsiz',
            opted_out: 'Abonelikten çıktı',
            meta_marketing_stopped: 'WhatsApp’ta pazarlamayı durdurdu',
            undeliverable: 'Numaraya ulaşılamıyor',
            opt_out_requested: 'Mesajları durdurmak istedi',
            consent_unknown: 'Kayıtlı izni yok',
            replied_after_opt_out: 'Çıktıktan sonra yeniden yazdı',
            authentication_needs_phone:
                'Doğrulama kodu için telefon numarası gerekiyor',
            no_whatsapp_id: 'WhatsApp’tan yazmanın yolu yok',
        },
        kinds: {
            segment: 'Bir segment',
            group: 'Bir grup',
            tag: 'Bir etiket',
            all: 'Tüm kişiler',
            previous: 'Daha önce ulaşılamayanlar',
        },
        stepHints: {
            basics: 'Kampanyaya bir ad verin ve gönderileceği numarayı seçin.',
            audience:
                'Kampanyayı kimlerin alacağı. İzni olmayan kişiler her zaman atlanır.',
            template:
                'Ne göndereceğinizi seçin. Şablonu önce Meta’nın onaylaması gerekir.',
            variables:
                'Her değişkenin yerine ne geleceğini seçin. Önizleme, hedef kitlenizden gerçek bir kişiyi gösterir.',
            review: 'Her şeyi kontrol edin; ardından taslak olarak kaydedin, hemen başlatın ya da zamanlayın.',
        },
        kindHints: {
            segment: 'Kayıtlı kurallara uyan kişiler, her zaman güncel',
            group: 'Sizin oluşturduğunuz bir kişi listesi',
            tag: 'Belirli bir etiketi olan herkes',
            all: 'Abonelikten çıkmamış herkes',
            previous:
                'Biten bir kampanyanın ulaşamadığı kişileri yeniden deneyin',
        },
        none: {
            segment: 'Henüz segment yok.',
            group: 'Henüz grup yok.',
            tag: 'Henüz etiket yok.',
        },
        noMatch: 'Aramayla eşleşen yok.',
        showAll: 'Tümünü göster ({count})',
        aboutContacts: 'Yaklaşık {count} kişi',
        skipsNote:
            'Kampanya başladığında yinelenen ve izni olmayan kişiler atlanır.',
        nameHint: 'Bu adı yalnızca ekibiniz görür.',
        continueTo: 'Devam: {step}',
        previewFor: '{name} için önizleme',
        previewNext: 'Başka bir kişiyle göster',
        previewLoading: 'Hedef kitlenizden bir kişi bulunuyor…',
        previewNobody:
            'Bu hedef kitleden gösterilecek kişi yok; alanlar boş kalır.',
        forecast: 'Göndermeden önce',
        ofTotal: 'hedef kitledeki {total} kişiden',
        newContacts:
            'Bu kitledeki {count} kişi çalışma alanınızın kişi sayısına henüz dahil değil. Onlara yazdığınızda dahil olurlar (şu an {used} / {limit}).',
        overContactLimit:
            'Bu kampanya çalışma alanınızın kişi sınırını aşıyor: sınır {limit}, kullanılan {used}, kampanyadaki yeni kişi {count}. Başlatmak için kitleyi daraltın ya da bir çalışma alanı sahibinden yer açmasını isteyin.',
        nobody: 'Bu hedef kitlede mesajı alabilecek kimse yok.',
        blockedTitle: '{count} kişi gönderim dışında kalacak',
        warnedTitle: 'Bunların {count} kişisinin kayıtlı izni yok',
        sendNow: 'Hemen gönder',
        sendNowHint: 'Onayladığınız anda başlar',
        sendLaterHint: 'Seçtiğiniz zamanda kendiliğinden başlar',
        summary: 'Seçimleriniz',
        cannotStart:
            'Taslağı kaydedebilirsiniz; kampanya başlatma yetkisi olan biri gönderir.',
        notSaved: 'Kampanya kaydedilmedi',
        draftSaved: 'Taslak kaydedildi',
        scheduled: 'Kampanya zamanlandı',
        startCampaign: 'Kampanyayı başlat',
    },
    analytics: {
        title: 'Analitik',
        pick: 'Gösterilen',
        pickTitle: 'Neye bakılacak',
        noCampaigns: 'Bir kampanya gönderildiğinde analizler burada görünür.',
        reactions: 'Tepkiler',
        breakdown: 'Gruplara göre sonuç',
        dimension: {
            tag: 'Etiket',
            group: 'Grup',
            segment: 'Segment',
            contact_type: 'Kişi türü',
        },
        noBreakdown: 'Bu kırılım için veri yok.',
        forecast: 'Tahmin ve gerçekleşen',
        forecastValue: 'Tahmin {forecast} · gerçekleşen {actual}',
        provisional: 'Hâlâ gönderiliyor: rakamlar kesin değil.',
        quality: 'Meta’daki kalite',
        metric: {
            eligible: 'Uygun',
            sent: 'Gönderildi',
            delivered: 'İletildi',
            read: 'Okundu',
            replied: 'Yanıtladı',
            positive: 'Olumlu',
            negative: 'Olumsuz',
            neutral: 'Nötr',
            opted_out: 'Ayrıldı',
        },
        all: 'Tüm kampanyalar',
        allHint: 'Bir dönemde gönderdiğiniz her şey',
        period: 'Dönem',
        days: '{count} gün',
        partOf: '{part} / {whole}',
        nothingInPeriod: 'Bu dönemde başlayan kampanya yok.',
        nothingSent: 'Henüz gönderim yok',
        comeBack: 'Mesajlar gönderilmeye başlayınca rakamlar burada görünür.',
        capped: 'Yalnızca en son oluşturulan {count} kampanya dahil.',
        sentMessages: 'Gönderilen mesaj: {count}',
        byStartDay:
            'Kampanyanın başladığı güne göre. Sayısını görmek için bir sütuna dokunun.',
        byStartWeek:
            'Kampanyanın başladığı haftaya göre. Sayısını görmek için bir sütuna dokunun.',
        inPeriod: '{count} kampanya',
        summary:
            '{recipients} alıcıdan {sent} kişiye gönderildi · {failed} başarısız',
        overTime: 'Ne zaman oldu',
        touchHint: 'Sayısını görmek için bir sütuna dokunun.',
        activity: {
            measures: 'Ölçüler',
            range: 'Dönem',
            ranges: {
                first_hour: 'İlk saat',
                first_day: 'İlk 24 saat',
                all: 'Hepsi',
                custom: 'Özel',
            },
            interval: 'Aralık',
            auto: 'Otomatik',
            autoNow: 'Otomatik ({interval})',
            intervals: {
                '1m': '1 dakika',
                '5m': '5 dakika',
                '10m': '10 dakika',
                '30m': '30 dakika',
                '1h': '1 saat',
                '1d': '1 gün',
            },
            every: {
                '1m': 'Dakika dakika',
                '5m': '5 dakikada bir',
                '10m': '10 dakikada bir',
                '30m': '30 dakikada bir',
                '1h': 'Saat saat',
                '1d': 'Gün gün',
            },
            cumulative: 'Birikimli',
            from: 'Başlangıç',
            to: 'Bitiş',
            apply: 'Göster',
            endFirst: 'Bitiş, başlangıçtan sonra olmalı.',
            tooLong: 'Bir dönem en çok 366 gün olabilir.',
            outside: 'Bu dönemin dışında: {list}',
            zone: 'Saatler çalışma alanının saat dilimindedir: {zone}.',
            touch: 'Bir aralığın sayılarını görmek için grafiğe dokunun.',
        },
        reactionsHint:
            'Şablon butonlarına verdiğiniz etiketlerden veya elle konan etiketlerden.',
        noGroup: 'Yok',
        cost: 'Maliyet',
        aiCost: 'Ora maliyeti',
        costHint:
            'Meta’nın fiyat listesine göre tahmindir. Esas olan Meta’nın faturasıdır.',
        qualityHint:
            'Düşük kalite gönderim limitinizi düşürebilir veya şablonu duraklatabilir.',
        aiCredits: '{credits} Ora kredisi',
    },
    unreached: {
        temporary: 'Geçici hata',
        rejected_by_meta: 'Meta reddetti',
        ecosystem_limit: 'Meta’nın kullanıcı başı pazarlama limiti',
        undeliverable: 'Ulaşılamayan numara',
        permanent: 'Kalıcı hata',
        never_sent: 'Hiç gönderilmedi / iptal',
        user_stopped_marketing: 'WhatsApp’ta pazarlamayı durdurdu',
        blocked_by_consent: 'İzin engeli',
    },
    unreachedHint: {
        temporary:
            'Meta geçici hata vermeye devam etti; daha sonra tekrar denemek çoğu zaman işe yarar.',
        rejected_by_meta:
            'Meta mesajı reddetti (ör. o an şablon veya numara sorunu).',
        ecosystem_limit:
            'Meta bu müşteriye pazarlama mesajını bekletti (131049). En az bir gün bekleyin.',
        undeliverable:
            'Meta numaraya teslim edemedi (131026). Tekrar denemek genelde anlamsızdır.',
        permanent:
            'Hesap, içerik veya eksik değişken sorunu; tekrar denemeden önce düzeltin.',
        never_sent: 'Kampanya bunlara gönderilmeden iptal edildi veya durdu.',
        user_stopped_marketing:
            'Müşteri WhatsApp’ta sizden pazarlamayı durdurdu — hedeflenemez.',
        blocked_by_consent:
            'İzin kuralları bu müşterileri engelliyor — hedeflenemez.',
    },
    previous: {
        classes: 'Kimler tekrar hedeflensin',
        none: 'Henüz biten kampanya yok.',
        hardBlocks:
            'WhatsApp’ta pazarlamayı durduran veya izni olmayan kişiler asla dahil edilmez.',
    },
    forecast: {
        cost: 'Tahmini Meta maliyeti',
        noCapacity: 'Numarada şu an kapasite yok.',
        failed: 'Tahmin hesaplanamadı.',
        loading: 'Tahmin hesaplanıyor…',
        windows:
            'Bugün {remaining} yeni müşteriye daha gönderilebilir: gönderim {windows} adet 24 saatlik pencere gerektirir.',
        rates: 'Beklenen performans',
        free: '{count} alıcı ücretsiz',
        notInRateCard: '{count} alıcının fiyatı bilinmiyor (dahil değil)',
        costHint:
            'Alıcıların ülkesi, şablonun kategorisi ve Meta’nın fiyat listesine göre bir tahmindir.',
        basedOn: 'Tamamlanmış {count} kampanyanıza dayanır.',
    },
    failures: {
        '130472':
            'Kişi, Meta’nın bir denemesinde olduğu için pazarlama mesajı iletilmedi.',
        '131026':
            'Mesaj iletilemedi: numara WhatsApp’ta olmayabilir ya da mesaj alamıyor.',

        '131037':
            'Gönderilmedi: Meta numaranın görünen adını onaylamadı. Durumunu WhatsApp Manager’da Hesap araçları, Telefon numaraları altında görürsünüz.',
        '131047':
            '24 saatlik yanıt süresi doldu. Yeniden yazmak için şablon gönderin.',
        '131048':
            'Meta bu numaranın gönderimini sınırladı. Meta’ya göre bunun nedeni, önceki mesajların engellenmesi ya da spam olarak işaretlenmesi olabilir.',
        '131049':
            'Meta, kişi çok sayıda pazarlama mesajı aldığı için bu mesajı iletmedi.',
        '131050': 'Kişi, pazarlama mesajı almayı WhatsApp’ta kapattı.',
        '131051': 'Bu mesaj türü desteklenmiyor.',
        '131053': 'Medya yüklenemedi. Dosya türünü ve boyutunu kontrol edin.',
        '131056':
            'Bu kişiye kısa sürede çok fazla mesaj gönderildi. Biraz sonra yeniden deneyin.',
        '131062':
            'WhatsApp, telefon numarasını gizleyen kişilere bu tür bir mesajı kabul etmiyor. Başka türde bir mesaj gönderin.',
        '132000': 'Şablondaki değişken sayısı gönderilen değerlerle uyuşmuyor.',
        '132001': 'Şablon bu dilde yok ya da henüz onaylanmadı.',
        '132015':
            'Şablon, düşük kalite nedeniyle Meta tarafından duraklatıldı.',
        '132016':
            'Şablon, düşük kalite nedeniyle Meta tarafından kalıcı olarak kapatıldı.',
        CONTACT_NOT_REACHABLE:
            'Bu kişi telefon numarasını gizliyor ve bu WhatsApp numarasından ona henüz ulaşılamıyor. Bu numaraya yazmasını bekleyin ya da yazdığı numaradan gönderin.',
        TEMPLATE_NEEDS_PHONE:
            'Tek kullanımlık kod şablonları yalnızca telefon numarasına gönderilebilir; bu kişi numarasını gizliyor. Başka türde bir şablon kullanın.',
    },
    filters: {
        all: 'Tümü',
        ongoing: 'Devam eden',
        scheduled: 'Zamanlanan',
        draft: 'Taslaklar',
        completed: 'Tamamlanan',
        stopped: 'İptal veya başarısız',
    },
    endedOn: 'Bitti: {when}',
    startedOn: 'Başladı: {when}',
    createdOn: 'Oluşturuldu: {when}',
    failedCount: '{count} mesaj gönderilemedi',
    results: 'Sonuçlar',
    shareOf: {
        sent: 'Alabilecek kişilere oranı',
        delivered: 'Gönderilen mesajlara oranı',
        read: 'İletilen mesajlara oranı; kişiler okundu bilgisini kapatabilir',
        replied: 'İletilen mesajlara oranı',
        failed: 'Alabilecek kişilere oranı',
    },
    analyticsHint: 'Saatlere göre, tepkiler, maliyet ve gruplar',
    draftHint: 'Taslak: henüz hiçbir şey gönderilmedi.',
    lastErrorTitle: 'Gönderimde bir sorun oluştu',
    deleteCampaign: 'Kampanyayı sil',
    message: 'Mesaj',
    messageFor: '{name} böyle görür',
    templateGone: 'Şablon artık yok, bu nedenle mesaj gösterilemiyor.',
    unreachedTitle: 'Ulaşılamayan: {count}',
    unreachedOther: 'İletilemedi',
    failedPeople: 'Gönderilemeyen mesajlar',
    health: {
        title: 'Gönderim sağlığı',
        footer: 'Meta hangi müşterinin işletmeyi engellediğini ya da şikâyet ettiğini bildirmez. Burada Meta’nın verdiği işaretler var.',
        stoppedTitle: 'Bir tehlike işareti kampanyayı durdurdu',
        stoppedWarning: 'Meta çok sayıda mesajı sonraya bıraktığı için durdu',
        runningTitle: 'Meta çok sayıda mesajı sonraya bırakıyor',
        running: 'Kampanya sürüyor; bu yalnızca bir uyarı.',
        rules: {
            error_131048:
                'Meta bu numaranın gönderimini sınırladı (131048). Meta’ya göre bunun nedeni, önceki mesajların engellenmesi ya da spam olarak işaretlenmesi olabilir.',
            account_restriction: 'Meta hesabı kısıtladı ({event}).',
            deferred_rate:
                'Meta, son {attempts} kişiden {count} kişiyi sonraki bir güne bıraktı (131049): oran {rate}, eşik {threshold}.',
            deferred_rate_all:
                'Meta, gönderim başladığından ya da devam ettirildiğinden beri {attempts} kişiden {count} kişiyi sonraki bir güne bıraktı (131049): oran {rate}, eşik {threshold}.',
            ecosystem_rate:
                'Son {attempts} mesajda, Meta’nın sonraya bıraktıkları ile pazarlamayı önceden kapatmış kişilerin oranı {rate} oldu (131049 ve 131050 birlikte, eski kural; eşik {threshold}).',
            opt_out_rate:
                'Son {attempts} kişiden {count} kişi bu kampanyadan sonra abonelikten çıktı: oran {rate}, eşik {threshold}.',
            opt_out_rate_all:
                'Gönderim başladığından ya da devam ettirildiğinden beri {attempts} kişiden {count} kişi bu kampanyadan sonra abonelikten çıktı: oran {rate}, eşik {threshold}.',
            number_quality: 'Numaranın kalitesi: {quality}.',
            number_quality_fell:
                'Kampanya sürerken numaranın kalitesi düştü: {from} → {quality}.',
            template_paused: 'Meta şablonu durdurdu (durum: {status}).',
            template_quality: 'Şablonun kalitesi: {quality}.',
            template_quality_fell:
                'Kampanya sürerken şablonun kalitesi düştü: {from} → {quality}.',
        },
        advice: {
            error_131048:
                'Hemen devam ettirmeyin. Hedef kitleyi ve metni gözden geçirin, yalnızca mesajınızı bekleyen kişilere yazın ve küçük bir grupla yeniden başlayın.',
            account_restriction:
                'Önce WhatsApp Manager’ı açın, neyin kısıtlandığına bakın ve sorunu orada çözün.',
            deferred_rate:
                'Bu bir ceza değil: Meta bir kişinin alacağı pazarlama mesajını sınırlar ve oran listeden listeye değişir. Messora bu kişileri en az 24 saat sonra yeniden dener.',
            opt_out_rate:
                'Devam ettirmeden önce kime, ne sıklıkla ve hangi metinle yazdığınıza bakın.',
            number_quality:
                'Kalite düzelene kadar bekleyin. Meta son 7 güne bakar, en yeni günlere daha çok önem verir.',
            template_paused:
                'Meta şu an bu şablonu göndermiyor. Yeniden etkin olmasını bekleyin ya da başka bir şablonla yeni kampanya oluşturun.',
            template_quality:
                'Devam ettirmeden önce metni iyileştirin ya da başka bir şablon seçin.',
        },
        resumeTitle: 'Tehlikeye rağmen devam edilsin mi?',
        resumeBody:
            'Bu kampanyayı bir tehlike işareti durdurdu. Sebebi gidermeden devam etmek numaranın kalitesini düşürebilir ya da hesabın kısıtlanmasına yol açabilir.',
        signals: {
            spam_limit: 'Meta’nın gönderim sınırı (131048)',
            account_restriction: 'Hesap kısıtlaması',
            template_status: 'Şablon durumu',
            number_quality: 'Numara kalitesi',
            template_quality: 'Şablon kalitesi',
            opt_out: 'Bu kampanyadan sonra çıkanlar',
            deferred: 'Meta’nın sonraya bıraktıkları (131049)',
            marketing_off: 'Pazarlamayı önceden kapatmış olanlar (131050)',
        },
        levels: {
            ok: 'Sorun yok',
            warning: 'Uyarı',
            danger: 'Tehlike',
            unknown: 'Bilinmiyor',
        },
        ofPeople: '{attempts} kişiden {count}',
        none: 'Yok',
        history:
            'Bu kampanya {rate}, önceki {campaigns} kampanyanın ortalaması {average}.',
        noHistory:
            'Karşılaştırmak için yeterli geçmiş yok: bu şablon kategorisinde, her biri en az 50 kişiye denenmiş {needed} bitmiş kampanya gerekir; şu an {campaigns} var.',
    },
};
export default campaigns;

import type { Messages } from '../en';

const departments: Messages['departments'] = {
    title: 'Departmanlar',
    description:
        'Her konuşmayı doğru ekibe yönlendirin, ekipler arasında aktarın ve kimin müsait olduğunu görün.',
    new: 'Yeni departman',
    setupTitle: 'Departmanları kur',
    setupHint:
        'Departmanlar kurulum bitince çalışmaya başlar: o zamana kadar gelen kutusu eskisi gibi çalışır.',
    openSetup: 'Kurulumu aç',
    notInstalled:
        'Departmanları kullanmak için Market’ten Departmanlar eklentisini kurun.',
    openMarket: 'Market’i aç',
    active: 'Etkin',
    archived: 'Arşivlenmiş',
    isDefault: 'Varsayılan',
    members: '{count} üye',
    noDepartments: 'Henüz departman yok.',
    fields: {
        name: 'Ad',
        code: 'Kod',
        codeHint:
            'Küçük harf, rakam, "-" ve "_"; kurallarda, bahsetmelerde (@kod) ve API’de kullanılır.',
        description: 'Açıklama',
        descriptionHint:
            'Departmanın neyle ilgilendiği. Yapay zekâ yönlendirmesi departman seçerken bunu okur.',
        assignmentMode: 'Atama',
        memberCap: 'Üye başına açık konuşma',
        memberCapHint: 'Boş: sınır yok.',
        businessHours: 'Çalışma saatleri',
        businessHoursHint:
            'SLA hedefleri yalnızca bu saatlerde sayılır. Boş: günün her saati.',
        reopenRule: 'Kapanan bir konuşma yeniden açıldığında',
        reopenDays: 'Gün',
        aiProfile: 'Yapay zekâ profili',
        aiProfileNone: 'Numaranın profili',
    },
    assignment: {
        pool: 'Ortak havuz (üyeler konuşma alır)',
        round_robin: 'Sırayla',
        least_busy: 'En az meşgul olana',
    },
    reopen: {
        same: 'Aynı departmanda kalır',
        window: 'Aşağıdaki gün içinde aynı departman, sonra yönlendirme',
        reroute: 'Yeniden yönlendirmeden geçer',
    },
    hours: {
        days: {
            mon: 'Pazartesi',
            tue: 'Salı',
            wed: 'Çarşamba',
            thu: 'Perşembe',
            fri: 'Cuma',
            sat: 'Cumartesi',
            sun: 'Pazar',
        },
        closed: 'Kapalı',
        addSpan: 'Saat ekle',
        removeSpan: 'Kaldır',
        errors: {
            badTime: 'SS:DD biçiminde saat kullanın.',
            endBeforeStart: 'Her aralık başladıktan sonra biter.',
            tooManySpans: 'Günde en fazla 3 aralık.',
            overlap: 'Bir günün aralıkları çakışıyor.',
        },
        always: 'Günün her saati',
    },
    roles: {
        member: 'Üye',
        lead: 'Lider',
    },
    membersTitle: 'Üyeler',
    membersHint:
        'Üyeler departmanın konuşmalarını görür ve yanıtlar; liderler ayrıca departmanı yönetir ve aktarımlardan haberdar olur.',
    addMember: 'Üye ekle',
    removeMember: 'Kaldır',
    saved: 'Departman kaydedildi.',
    created: 'Departman oluşturuldu.',
    membersSaved: 'Üyeler kaydedildi.',
    archive: {
        title: 'Arşivle',
        action: 'Departmanı arşivle',
        hint: 'Açık konuşmaları ve talepleri seçtiğiniz departmana taşınır; kapananlar ve raporlar onu korur.',
        target: 'Açık işleri taşı',
        targetNone: 'Taşınacak bir şey yok',
        confirm: '{name} arşivlensin mi?',
        done: '{name} arşivlendi: {conversations} konuşma ve {tickets} talep taşındı.',
        restore: 'Geri yükle',
        restored: 'Departman geri yüklendi.',
        delete: 'Sil',
        deleteHint:
            'Yalnızca hiç konuşma ya da talep barındırmamış bir departman silinebilir.',
        deleteConfirm: '{name} kalıcı olarak silinsin mi?',
        deleted: 'Departman silindi.',
        confirmTo:
            'Açık konuşmalar ve talepler {target} departmanına taşınır, sorumluları değişmez. Departmanı sonradan geri yükleyebilirsiniz; taşınanlar yeni yerinde kalır.',
        confirmEmpty:
            'Açık işlerin nereye taşınacağını seçmediniz; bu yalnızca burada açık iş yoksa çalışır. Departmanı sonradan geri yükleyebilirsiniz.',
        chooseTarget:
            'Bu departmanda hâlâ açık iş var. Düğmenin yanındaki kutudan nereye taşınacağını seçip yeniden arşivleyin.',
    },
    settingsTitle: 'Şirket ayarları',
    defaultDepartment: 'Varsayılan departman',
    defaultHint: 'Hiçbir kuralın yerleştirmediği konuşmalar buraya gelir.',
    transferVisibility: 'Aktarımdan sonra',
    visibility: {
        nobody: 'Konuşmayı yalnızca yeni departman görür',
        transferrer: 'Aktaran kişi salt okunur erişimi korur',
        old_department: 'Eski departman salt okunur erişimi korur',
    },
    settingsSaved: 'Ayarlar kaydedildi.',
    routing: {
        title: 'Yönlendirme',
        description:
            'Yeni bir konuşma açık yöntemlerden sırayla geçer; ilk eşleşme onu yerleştirir, yoksa varsayılan departman alır.',
        methods: {
            number: 'Yazılan numaraya göre',
            tag: 'Kişinin etiketlerine göre',
            ai: 'Yapay zekâ ile',
            external: 'Kendi sisteminizle',
        },
        methodHints: {
            number: 'Her numaranız bir departmana gidebilir.',
            tag: 'Listede eşleşen ilk etiket kazanır.',
            ai: 'Yapay zekâ mesajı ve departman açıklamalarını okur.',
            external: 'Servisiniz bir departman koduyla yanıt verir.',
        },
        aiUnavailable:
            'Yapay zekânın açık olması ve bir modele erişimi gerekir.',
        externalSetup: 'Kendi sisteminizi kurun',
        up: 'Yukarı taşı',
        down: 'Aşağı taşı',
        defaultLast: 'Sonra: varsayılan departman',
        numberRules: 'Numaralar',
        tagRules: 'Etiketler',
        addRule: 'Kural ekle',
        none: '—',
        threshold: 'Yapay zekâ güveni',
        thresholdHint: 'Bunun altında sıradaki yöntem karar verir.',
        saved: 'Yönlendirme kaydedildi.',
        noRules: 'Henüz kural yok: bu adım hiçbir şeyi yerleştirmez.',
    },
    classifier: {
        title: 'Kendi sisteminiz',
        description:
            'Departmanı kendi servisiniz seçsin. Örnek: Müşteri 10482 numaralı siparişi için yazar, servisiniz siparişi ERP’nizde bulup iade edildiğini görür ve konuşma İade departmanına gider.',
        setup: 'Kurulum',
        progress: '{total} adımdan {done} tanesi tamam',
        stepDone: 'Tamam',
        stepOpen: 'Yapılacak',
        paused: 'Servisiniz art arda {count} kez başarısız oldu. Yönlendirme {time} zamanına kadar onu atlıyor.',
        steps: {
            write: 'Servisi yazın',
            address: 'Adresini girin',
            secret: 'Anahtarı oluşturun',
            webhook: 'Webhook’u ve API anahtarını bağlayın',
            test: 'Deneyin',
            route: 'Yönlendirmede açın',
        },
        mode: 'Servisiniz ne zaman yanıt verir?',
        modes: {
            direct: 'Hemen',
            webhook: 'Sonra, API üzerinden',
        },
        modeHints: {
            direct: 'Messora servisinize sorar ve yanıtı en fazla 5 saniye bekler. En kolay yol budur: sisteminiz hemen yanıt verebiliyorsa bunu seçin.',
            webhook:
                'Messora bir webhook olayı gönderir, servisiniz yanıtı 10 ile 300 saniye içinde API’ye iletir. Sorgu daha uzun sürüyorsa bunu seçin.',
        },
        webhookUnavailable: 'Webhooks ve Public API eklentileri gerekir.',
        request: 'Messora ne gönderir?',
        requestHint: {
            direct: 'Bu yönlendirme adımına gelen her yeni konuşma için adresinize bir POST isteği.',
            webhook:
                'Bu yönlendirme adımına gelen her yeni konuşma için webhook’unuza {event} olayı.',
        },
        sendPhone: 'Telefon numarasını gönder',
        sendFields: 'Gönderilecek kişi alanları',
        sendFieldsHint:
            'Alan anahtarlarını virgülle ayırın. Aşağıdaki örnek ayarlarınıza göre değişir.',
        savedWithAddress: 'Bu ayarlar 2. adımdaki adresle birlikte kaydedilir.',
        exampleRequest: 'Örnek istek',
        exampleEvent: 'Örnek olay',
        fields: {
            messages:
                'Müşterinin en fazla {count} mesajı, eskiden yeniye. media_type dosyalarda dolu gelir.',
            conversation:
                'Müşterinin yazdığı numara, konuşmanın yeniden açılıp açılmadığı ve en son ne zaman kapatıldığı.',
            contact:
                'Müşteri: adı, etiketleri, dili, telefon numarası ve seçtiğiniz alanlar. Kişide olmayan alan gönderilmez.',
            previous:
                'Konuşmanın daha önce bulunduğu en fazla {count} departman, yeniden eskiye.',
            departments:
                'Etkin departmanlarınız. Yanıtınızda bunlardan birini belirtirsiniz.',
            before: 'Yanıtı bu zamandan önce gönderin.',
        },
        signature:
            'Her istekte {header} başlığı bulunur: zaman (t) ve zaman, nokta ve ham gövdenin anahtarınızla üretilen HMAC-SHA256 imzası (v1). Örnekler bu imzayı doğrular ve 5 dakikadan eski istekleri reddeder.',
        reply: 'Siz ne yanıt verirsiniz?',
        replyHint: {
            direct: '200 durum koduyla bu JSON, en fazla {size} KB.',
            webhook:
                'Bu JSON’u API anahtarınızla API’ye gönderin. Konuşmanın kimliği olayın içindedir.',
        },
        exampleAnswer: 'Örnek yanıt',
        answerFields: {
            department: 'Etkin bir departmanın kodu ya da kimliği.',
            assignee:
                'İsteğe bağlı. O departmandaki bir üyenin e-posta adresi ya da kimliği; başka biri yazılırsa dikkate alınmaz.',
            note: 'İsteğe bağlı. En fazla {count} karakterlik açıklama; yönlendirme kaydında saklanır.',
        },
        code: 'Örnek servis',
        codeHint:
            'Eksiksizdir ve hemen çalışır. Sipariş numarasını örnek verilerde arar; o bölümü kendi sorgunuzla değiştirin.',
        codeWebhook:
            'Adrese doğrudan soran bu sayfadaki denemeye de yanıt verir.',
        language: 'Programlama dili',
        start: 'Başlatın',
        curlRequest: 'Servisinizi curl ile deneyin',
        curlAnswer: 'Yanıtı curl ile gönderin',
        address: 'Adres',
        addressHint: {
            direct: 'Herkese açık bir HTTPS adresi. Yönlendirilen adresler izlenmez.',
            webhook:
                'Herkese açık bir HTTPS adresi; webhook’unuzdakiyle aynı olsun. Bu seçenekte adrese yalnızca bu sayfadaki deneme doğrudan sorar, ancak adres girilmezse yönlendirme bu adımı atlar.',
        },
        timeout: 'Yanıt için en uzun bekleme',
        seconds: '{n} sn',
        wait: 'Yanıt için en uzun bekleme (saniye)',
        failures: 'Bir sorun çıkarsa',
        failureRules: {
            next: 'Yanıt zamanında gelmezse, hata kodu dönerse, JSON geçersizse ya da departman bilinmiyorsa konuşma sıradaki yönlendirme adımıyla devam eder. Messora yeniden sormaz.',
            fallback:
                'Hiçbir adım departman bulamazsa konuşmayı varsayılan departman alır.',
            pause: 'Art arda {count} hatadan sonra yönlendirme servisinizi {minutes} dakika atlar ve departmanları yönetenlere bildirim gönderir. Bilinmeyen departman hata sayılmaz.',
            late: 'Yanıt zamanında gelmezse konuşma sıradaki yönlendirme adımıyla devam eder. Geç gelen yanıta 409 döner ve hiçbir şey değişmez.',
            unknown:
                'Departman bilinmiyorsa API 422 döner. Konuşma beklemeye devam eder, yanıtı düzeltip yeniden gönderebilirsiniz.',
            reply: 'Otomasyonlar ve yapay zekâ yanıtı departmanı en fazla {seconds} saniye bekler.',
        },
        secret: 'İmza anahtarı',
        secretHint:
            'Servisiniz, isteğin gerçekten Messora’dan geldiğini bununla doğrular.',
        secretNew:
            'Anahtarı şimdi kopyalayın, bir daha gösterilmez. Örneklerdeki adı MESSORA_SECRET.',
        create: 'Anahtar oluştur',
        rotate: 'Anahtarı yenile',
        rotateHint:
            'Eski anahtar {hours} saat daha geçerli kalır: bu sürede her istek iki anahtarın da imzasını taşır.',
        webhookHint:
            'Olay servisinize webhook ile ulaşır; yanıt için API anahtarı gerekir.',
        endpoint: '{event} olayı için webhook',
        endpointHint:
            'Aynı adresi kullanın. Webhook’un kendi anahtarı vardır; örneklerdeki adı MESSORA_WEBHOOK_SECRET.',
        openWebhooks: 'Webhook’ları aç',
        key: '{scope} yetkili API anahtarı',
        keyHint: 'Örneklerdeki adı MESSORA_API_KEY.',
        openKeys: 'API anahtarlarını aç',
        testHint:
            'Kayıtlı adrese bir deneme kişisiyle istek gönderir. Hiçbir konuşma değişmez, başarısız deneme servisinizi duraklatmaz.',
        testWebhook:
            'Deneme adrese doğrudan sorar ve yanıtı dönen cevaptan okur; olayı göndermez.',
        testDirty:
            'Kaydedilmemiş değişiklikleriniz var. Deneme kayıtlı ayarları kullanır.',
        testNeeds: 'Önce adresi girin ve anahtarı oluşturun.',
        samples: 'Örnek mesajlar',
        sampleTexts: {
            returned: '10482 numaralı siparişimi iade etmek istiyorum',
            shipped: '10517 numaralı siparişim nerede?',
            other: 'Merhaba, saat kaçta açılıyorsunuz?',
        },
        sample: 'Mesaj',
        run: 'Dene',
        testOk: 'Çalışıyor: konuşma {name} departmanına giderdi.',
        testFailed: 'Departman seçilemedi',
        duration: '{ms} ms',
        status: 'HTTP {status}',
        sent: 'Gönderilen istek',
        received: 'Gelen yanıt',
        outcomes: {
            ok: 'Departman seçildi',
            timeout: 'Zamanında yanıt yok',
            http_error: 'Hata ya da bağlantı yok',
            invalid_json: 'Geçersiz JSON',
            unknown_department: 'Bilinmeyen departman',
            breaker_open: 'Atlandı, servis duraklatıldı',
            late: 'Yanıt geç geldi',
            not_member: 'Kişi departmanda değil',
        },
        fixes: {
            timeout:
                'Servisiniz {seconds} saniye içinde yanıt vermedi. Servisi hızlandırın, 2. adımda süreyi uzatın ya da yanıtı sonra API üzerinden gönderin.',
            connection:
                'Messora adrese ulaşamadı. Servisin çalıştığını, adresin herkese açık olduğunu ve HTTPS sertifikasının geçerli olduğunu kontrol edin.',
            redirect:
                'Adres başka bir adrese yönlendirdi ({status}). Son adresi girin.',
            signature:
                'Servisiniz isteği reddetti ({status}). Güncel anahtarı kullandığını ve imzayı JSON çözülmeden önce, ham gövdeyle doğruladığını kontrol edin.',
            path: 'Adres {status} döndü. Yolun doğru olduğunu ve POST kabul ettiğini kontrol edin.',
            status: 'Servisiniz {status} döndü. Servisin hata kaydına bakın.',
            size: 'Yanıt {size} KB’tan büyük. Yalnızca 1. adımdaki JSON’u gönderin.',
            json: 'Yanıt, 1. adımdaki gibi bir JSON nesnesi değil.',
            unknown:
                '“{code}” kodlu etkin bir departman yok. Şunlardan birini kullanın: {codes}',
            empty: 'Yanıtta departman yok. Şunlardan birini kullanın: {codes}',
        },
        routeOn: 'Yönlendirme servisinize {n}. adımda sorar.',
        routeOff:
            'Yönlendirme servisinize henüz sormuyor. Orada “{step}” adımını açın ve sıradaki yerini seçin.',
        openRouting: 'Yönlendirmeyi aç',
        calls: 'Son çağrılar',
        callsHint: 'Son 20 çağrı. Çağrılar 30 gün saklanır.',
        noCalls: 'Henüz çağrı yok',
        noCallsHint:
            'Denemeler ve gerçek konuşmaların çağrıları burada görünür.',
        way: 'Yanıt yolu',
        testCall: 'Deneme',
        time: 'Zaman',
        result: 'Sonuç',
        durationHead: 'Süre',
        codes: 'Departman kodları',
        codesHint: 'Servisiniz bunlardan biriyle yanıt verir.',
        copyCode: '{code} kodunu kopyala',
        saved: 'Ayarlar kaydedildi.',
    },
    inbox: {
        all: 'Tüm departmanlarım',
        pool: 'Bekleyen: {count}',
        routing: 'Yönlendiriliyor…',
        readOnly: 'Salt okunur',
        take: 'Üstlen',
        taken: 'Konuşma artık sizde.',
        reasons: {
            sticky: 'Son departmanına döndü',
            number: 'Yazılan numaraya göre',
            tag: 'Kişi etiketine göre',
            ai: 'Yapay zekâ ile',
            external: 'Kendi sisteminizle',
            default: 'Varsayılan departman',
            manual: 'Elle yerleştirildi',
            transfer: 'Aktarıldı',
            campaign: 'Kampanya yanıtı',
            archive: 'Arşivlenen departmandan taşındı',
        },
    },
    transfer: {
        title: 'Aktar',
        department: 'Departman',
        person: 'Kişi',
        anyone: 'Departmandan herhangi biri',
        note: 'Departmana not',
        submit: 'Aktar',
        done: '{name} departmanına aktarıldı.',
        hint: '{name} ile kimin devam edeceğini seçin.',
        noTarget: 'Başka departman yok.',
    },
    status: {
        teamHint:
            'Meslektaşlarınız görür. Geri döndüğünüzde kendiliğinden müsait olursunuz; seçtiğiniz mola ve meşgul kalır.',
        title: 'Durumum',
        available: 'Müsait',
        busy: 'Meşgul',
        break: 'Molada',
        offline: 'Çevrimdışı',
        backAt: 'Dönüş',
        breakFor: 'Ne zaman dönüyorsunuz?',
        minutes: '{minutes} dk',
        until: 'Dönüş {time}',
        saved: 'Durum güncellendi.',
        hint: 'Yeni konuşmalar size yalnızca “Müsait” durumundayken otomatik atanır.',
    },
    wizard: {
        steps: {
            ai: 'Yapay zekâ yanıtı',
            departments: 'Departmanlar',
            members: 'Üyeler',
            default: 'Varsayılan',
            routing: 'Yönlendirme',
            review: 'Gözden geçir',
        },
        aiTitle: 'Yapay zekâ departmanlarda yanıt versin mi?',
        aiOn: 'Evet, her departmanın yapay zekâ profiliyle',
        aiOff: 'Hayır, yalnızca kişiler yanıtlasın',
        aiNeedsAccess: 'Yapay zekâ şirketiniz için henüz kullanılamıyor.',
        aiSettings: 'Yapay zekâ ayarları',
        departmentsTitle: 'Hangi departmanlarınız var?',
        add: 'Departman ekle',
        remove: 'Kaldır',
        membersTitle: 'Her departmanda kimler çalışıyor?',
        needsLead: 'Her departmanın bir lideri olmalı.',
        defaultTitle: 'Hiçbir kural eşleşmezse konuşmalar nereye gitsin?',
        routingTitle: 'Yeni konuşmalar departmanlarını nasıl bulsun?',
        reviewTitle: 'Hazır',
        reviewHint:
            'Bitirince departmanı olmayan açık konuşmalar numara ve etiket kurallarınıza göre, kalanlar varsayılan departmana yerleştirilir. Kapalı konuşmalar olduğu gibi kalır.',
        back: 'Geri',
        next: 'İleri',
        finish: 'Bitir ve açık konuşmaları yerleştir',
        placing: 'Açık konuşmalar yerleştiriliyor…',
        placed: '{placed} konuşma yerleştirildi.',
        byReason:
            'Numaraya göre: {number} · etikete göre: {tag} · varsayılan: {default}',
        pending: '{pending} konuşma arka planda yerleştiriliyor.',
        done: 'Departmanlar açık.',
        openDepartments: 'Departmanları aç',
        notInIt: 'Bu departmanda değil',
        missing: {
            departments:
                'Her departmana bir ad ve en az iki karakterlik bir kod verin ya da boş olanı kaldırın.',
            members: 'Devam etmek için her departmana bir lider seçin.',
            default: 'Devam etmek için varsayılan departmanı seçin.',
        },
    },
    newHint: 'Üyelerini bir sonraki adımda eklersiniz.',
    noDepartmentsHint:
        'İlkini oluşturun ve orada yanıt verecek kişileri ekleyin.',
    noArchived: 'Arşivlenmiş departman yok.',
    tabs: 'Departman sayfaları',
    tabSettings: 'Ayarlar',
    settingsHint: 'Tüm departmanlar için geçerli kurallar.',
    setupDone: 'Kurulum tamamlandı. İstediğiniz zaman yeniden açabilirsiniz.',
    assignmentShort: {
        pool: 'Ortak havuz',
        round_robin: 'Sırayla',
        least_busy: 'En az yoğun',
    },
    assignmentHint: {
        pool: 'Konuşmalar bekler, üyeler alır.',
        round_robin:
            'Her konuşma sıradaki müsait üyeye gider. “Müsait”, herkesin profil menüsünden kendisinin seçtiği durumdur; kimse müsait değilse konuşmalar ortak havuzda bekler.',
        least_busy:
            'En az açık konuşması olan müsait üyeye gider. “Müsait”, herkesin profil menüsünden kendisinin seçtiği durumdur; kimse müsait değilse konuşmalar ortak havuzda bekler.',
    },
    noMembers: 'Henüz üye yok',
    noMembersHint: 'Üye yoksa buraya gelen konuşmaları kimse görmez.',
    memberAdded: '{name} eklendi.',
    memberRemoved: '{name} çıkarıldı.',
    removeConfirm: '{name} departmandan çıkarılsın mı?',
    removeConfirmHint:
        'Departmanın konuşmalarını artık görmez. Sonra yeniden ekleyebilirsiniz.',
    removeNamed: '{name} üyesini çıkar',
    roleOf: '{name} üyesinin rolü',
    openCount: '{count} açık',
    searchPeople: 'Kişi ara',
    everyoneIn: 'Şirketinizdeki herkes zaten üye.',
    everyoneInHint:
        'Önce şirkete birini davet edin. Daveti kabul edince burada görünür.',
    everyoneInAsk:
        'Şirkete birini davet etmesi için bir sahip ya da yöneticiye söyleyin.',
    inviteTeam: 'Kullanıcıları aç',
    facts: {
        title: 'Özet',
        available: 'Şu an müsait',
        availableOf: '{total} üyeden {available}',
        open: 'Üyelerdeki açık konuşmalar',
        noLimit: 'Sınır yok',
        always: 'Günün her saati',
        change: 'Ayarları değiştir',
    },
};
export default departments;

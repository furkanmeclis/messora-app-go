import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Şablonlar',
    description:
        "Meta'nın onayladığı mesaj şablonları 24 saatlik pencerenin dışında ve kampanyalarda gönderilebilir.",
    loading: 'Yükleniyor',
    syncFromMeta: "Meta'dan eşitle",
    synced: 'Eşitlendi: {count} şablon.',
    statuses: {
        APPROVED: 'Onaylandı',
        PENDING: 'Onay bekliyor',
        REJECTED: 'Reddedildi',
        PAUSED: 'Duraklatıldı',
        DISABLED: 'Devre dışı',
    },
    categories: {
        MARKETING: 'Pazarlama',
        UTILITY: 'Hizmet',
        AUTHENTICATION: 'Kimlik doğrulama',
    },
    defaults: {
        title: 'Yeni şablonlar',
        description:
            'Şablon oluşturucu her yeni şablonda bunları doldurur; orada yine değiştirilebilir. Mevcut şablonlar değişmez.',
        language: 'Dil',
        category: 'Kategori',
        categoryHint:
            'Kimlik doğrulama şablonlarının oluşturucuda kendi türü vardır.',
        footer: 'Alt bilgi (isteğe bağlı)',
        footerHint:
            'Mesajın altında tek satır, en çok 60 karakter, değişkensiz. Boş bırakılırsa alt bilgi eklenmez.',
        footerPlaceholder: 'Abonelikten çıkmak için DUR yazın',
        saved: 'Şablon varsayılanları kaydedildi.',
        openBuilder: 'Şablon oluştur',
    },
    filters: {
        account: 'Hesap',
        allAccounts: 'Tüm hesaplar',
        status: 'Durum',
        allStatuses: 'Tüm durumlar',
        clear: 'Filtreleri temizle',
    },
    rejections: {
        ABUSIVE_CONTENT: 'içerik rahatsız edici ya da aldatıcı bulundu',
        INCORRECT_CATEGORY: 'kategori içerikle uyuşmuyor',
        INVALID_FORMAT:
            'biçim kurallara uymuyor. Sık görülen nedenler: metin bir değişkenle başlıyor ya da bitiyor, iki değişken yan yana duruyor, kısa metinde çok değişken var veya değişkenlerin numarası sırayla gitmiyor',
        PROMOTIONAL: 'içerik tanıtım amaçlı; kategoriyi Pazarlama yapın',
        SCAM: 'içerik dolandırıcılık şüphesi taşıyor',
        TAG_CONTENT_MISMATCH: 'dil ya da kategori içerikle uyuşmuyor',
    },
    list: {
        search: 'Şablon ara',
        category: 'Kategori',
        allCategories: 'Tüm kategoriler',
        language: 'Dil',
        allLanguages: 'Tüm diller',
        headerType: 'Başlık',
        allHeaders: 'Tüm başlıklar',
        mediaHeader: 'Görsel, video veya belge',
        count: '{count} şablon',
        useInCampaign: 'Kampanyada kullan',
        details: 'Ayrıntılar',
        status: 'Durum',
        parameterFormat: 'Değişkenler',
        qualityLabel: 'Kalite',
        syncedLabel: 'Eşitlendi',
        variables: 'Değişkenler ve örnekler',
        label: 'Şablonlar',
        emptyFiltered: 'Bu filtrelere uyan şablon yok',
        empty: 'Henüz şablon yok',
        emptyFilteredHint: 'Başka bir hesap veya durum deneyin.',
        emptyHint:
            "Buradan yeni bir şablon oluşturun ya da Meta Business Suite'te hazırladıklarınızı içe aktarmak için hesabı eşitleyin.",
        emptyNoAccounts:
            'Kanallar sayfasında bir WhatsApp hesabı bağlandığında şablonlar burada görünür.',
        positional: 'numaralı',
        named: 'adlandırılmış',
        rejected: 'Reddedildi: {reason}',
        synced: 'Son eşitleme {time}',
        quality: ' · kalite {score}',
        qualities: {
            HIGH: 'yüksek',
            MEDIUM: 'orta',
            LOW: 'düşük',
            GREEN: 'yeşil',
            YELLOW: 'sarı',
            RED: 'kırmızı',
        },
        copy: 'Düzeltip yeniden gönder',
    },
    delete: {
        label: '{name} ({language}) şablonunu sil',
        title: '{name} ({language}) silinsin mi?',
        description:
            "Bu dil sürümü Meta'dan da silinir. Onu kullanan kampanyalar artık başlatılamaz ve Meta bu adı 30 gün boyunca yeniden kullanmanıza izin vermez.",
        done: 'Şablon silindi.',
    },
    preview: {
        title: 'Önizleme',
        header: '{format} başlığı',
        formats: {
            IMAGE: 'Görsel',
            VIDEO: 'Video',
            DOCUMENT: 'Belge',
            LOCATION: 'Konum',
        },
        noBody: 'Gövde metni yok',
        copyCode: 'Kodu kopyala',
        autofill: 'Otomatik doldur',
        callNow: 'Şimdi ara',
        seeAll: 'Tüm seçenekleri gör',
        otpBody: 'doğrulama kodunuzdur.',
        otpSecurity: 'Güvenliğiniz için bu kodu kimseyle paylaşmayın.',
        otpExpiry: 'Bu kodun süresi {minutes} dakika sonra dolar.',
        offerHeading: 'Süreli teklif',
        offerEndsIn: 'Teklif {time} sonra bitiyor',
        offerEndsSample: 'Teklif … sonra bitiyor (gönderimde belirlenir)',
        offerEnded: 'Teklif bitti',
        daysHours: '{days} g {hours} sa',
        hoursMinutes: '{hours} sa {minutes} dk',
        minutes: '{minutes} dk',
        buttonTypes: {
            QUICK_REPLY: 'hızlı yanıt',
            URL: 'bağlantı',
            PHONE_NUMBER: 'telefon numarası',
            COPY_CODE: 'kodu kopyala',
            OTP: 'tek kullanımlık kod',
        },
    },
    create: {
        headerKinds: {
            NONE: 'Yok',
            TEXT: 'Metin',
            IMAGE: 'Görsel',
            VIDEO: 'Video',
            DOCUMENT: 'Belge',
        },
        sampleHint:
            'Meta incelemesi için örnek dosya (JPEG/PNG, MP4 veya PDF).',
        sampleUploaded: 'Örnek yüklendi: {name}',
        open: 'Yeni şablon',
        title: 'Yeni şablon',
        description:
            "Şablon incelenmesi için Meta'ya gönderilir; onaylandıktan sonra kullanılabilir.",
        account: 'Hesap',
        chooseAccount: 'Bir hesap seçin',
        name: 'Ad',
        nameHint:
            'Küçük harf (a–z), rakam ve alt çizgi; diğer harfler siz yazarken çevrilir.',
        namePlaceholder: 'siparis_durumu',
        language: 'Dil',
        category: 'Kategori',
        variables: 'Değişkenler',
        numbered: 'Numaralı: {example}',
        namedFormat: 'Adlandırılmış: {example}',
        header: 'Başlık metni (isteğe bağlı)',
        body: 'Gövde',
        bodyPlaceholderNamed:
            'Merhaba {{first_name}}, {{order_id}} numaralı siparişiniz kargoya verildi.',
        bodyPlaceholderPositional:
            'Merhaba {{1}}, {{2}} numaralı siparişiniz kargoya verildi.',
        bodyHintNamed: 'Değişkenleri {{ad}} biçiminde ekleyin.',
        bodyHintPositional:
            'Değişkenleri sırayla {{1}}, {{2}} … biçiminde ekleyin.',
        examples: 'Örnek değerler',
        examplesHint:
            'Meta şablonu bu değerlerle inceler. Müşteriye gidecek değerleri gönderirken seçersiniz.',
        exampleHeader: 'Başlık {variable}',
        exampleBody: 'Gövde {variable}',
        footer: 'Alt bilgi (isteğe bağlı)',
        footerPlaceholder: 'Abonelikten çıkmak için DUR yazın',
        buttons: 'Düğmeler (isteğe bağlı)',
        buttonType: '{n}. düğme türü',
        buttonTypes: {
            QUICK_REPLY: 'Hızlı yanıt',
            URL: 'Web sitesi',
            PHONE_NUMBER: 'Arama',
        },
        buttonText: '{n}. düğme metni',
        buttonTextPlaceholder: 'Düğme metni',
        removeButton: '{n}. düğmeyi kaldır',
        buttonAddress: '{n}. düğme adresi',
        buttonPhone: '{n}. düğme telefon numarası',
        buttonExample: '{n}. düğme örnek adresi',
        addButton: 'Düğme ekle',
        submit: 'İncelemeye gönder',
        submitted: 'Şablon incelemeye gönderildi.',
    },
    builder: {
        description:
            'Şablonu adım adım oluşturun; önizleme WhatsApp’ta nasıl görüneceğini gösterir. Meta’nın sınırları yazarken kontrol edilir.',
        fix: 'Bazı alanların düzeltilmesi gerekiyor.',
        departmentsHint: 'Bu şablonu hangi departmanlar kullanabilsin?',
        departmentsNone:
            'Hiçbirini seçmezseniz şablonu yalnızca sahip ve yöneticiler görür.',
        departmentsLater:
            'Departmanlar kaydedilmedi: şablonu açıp oradan seçin.',
        basics: 'Tür, kategori ve dil',
        basicsHint:
            'Tür, hangi bileşen ve butonların kullanılabileceğini belirler.',
        kind: 'Şablon türü',
        kinds: {
            standard: 'Standart',
            carousel: 'Carousel',
            lto: 'Süreli teklif',
            authentication: 'Tek kullanımlık şifre',
        },
        kindHints: {
            standard: 'Başlık, gövde, alt bilgi ve en fazla 10 buton.',
            carousel: 'Pazarlama: bir mesaj ve kaydırılabilir 2–10 kart.',
            lto: 'Pazarlama: teklif bitişine geri sayım ve kupon.',
            authentication:
                'Kopyalama veya otomatik doldurma butonlu doğrulama kodları.',
        },
        marketingOnly: 'Bu tür yalnızca pazarlama şablonları içindir.',
        authOnly:
            'Tek kullanımlık şifre şablonları kimlik doğrulama şablonudur.',
        header: 'Başlık',
        headerHint:
            'İsteğe bağlı: metin, görsel, video, belge veya konum haritası.',
        ltoHeaderHint: 'İsteğe bağlı: görsel veya video (metin başlık olmaz).',
        headerKinds: {
            NONE: 'Yok',
            TEXT: 'Metin',
            IMAGE: 'Görsel',
            VIDEO: 'Video',
            DOCUMENT: 'Belge',
            LOCATION: 'Konum',
        },
        headerText: 'Başlık metni',
        headerTextHint: 'En fazla 60 karakter ve bir değişken.',
        sample: 'Örnek dosya',
        locationHint:
            'Yer gönderimde seçilir (enlem, boylam, ad, adres); WhatsApp harita olarak gösterir.',
        body: 'Mesaj gövdesi',
        addVariable: 'Değişken ekle',
        ltoText: 'Teklif metni',
        ltoTextHint: 'Geri sayımın üstünde görünür, en fazla 16 karakter.',
        ltoTextPlaceholder: 'Son fırsat!',
        ltoExpiration: 'Geri sayımı göster',
        footer: 'Alt bilgi',
        footerHint:
            'Mesajın altında isteğe bağlı küçük metin; değişken içermez.',
        buttons: 'Butonlar',
        buttonsHint:
            '{count}/{max}. Yalnızca bu kategoride izin verilen türler sunulur.',
        buttonTypes: {
            QUICK_REPLY: 'Hızlı yanıt',
            URL: 'Web sitesi',
            PHONE_NUMBER: 'Numarayı ara',
            COPY_CODE: 'Kodu kopyala',
            VOICE_CALL: 'WhatsApp araması',
            FLOW: 'Flow',
        },
        buttonN: 'Buton {n} · {type}',
        valueLabels: {
            URL: 'Adres',
            PHONE_NUMBER: 'Telefon numarası',
            COPY_CODE: 'Örnek kod',
            FLOW: 'Flow kimliği veya adı',
        },
        urlHint: 'En fazla bir değişken, en sonda: https://magaza.ornek/{{1}}',
        flowHint:
            'Yayınlanmış mevcut bir Flow; sayılar Flow kimliği olarak kullanılır.',
        flowAction: 'Dokununca',
        flowActions: { navigate: 'Ekran aç', data_exchange: 'Veri alışverişi' },
        quickReplyGroup:
            'Hızlı yanıtlar bir arada durur: diğer butonlardan önce veya sonra.',
        ltoButtons: 'Kupon ve bağlantı',
        ltoButtonsHint:
            'Süreli teklifte isteğe bağlı bir kod kopyalama butonu ve bir web sitesi butonu olur.',
        couponExample: 'Örnek kupon',
        couponHint:
            'Gerçek kod gönderimde verilir (bağlı teklif doldurur), en fazla 15 karakter.',
        urlText: 'Buton metni',
        url: 'Adres',
        urlExample: 'Örnek tam adres',
        ltoNote:
            'Bitiş zamanı şablonun parçası değildir: her mesajla gönderilir (bağlı teklif doldurur). WhatsApp Web ve masaüstü teklifi göstermez.',
        cards: 'Kartlar',
        cardsHint: '{count}/{max} kart (en az 2). Tüm kartlar aynı yapıdadır.',
        cardHeader: 'Kart medyası',
        cardBody: 'Kartlarda metin olsun',
        cardBodyText: 'Kart metni',
        cardButtons: 'Kart butonları (en fazla 2)',
        identical:
            'Meta kartların aynı yapıda olmasını ister: yapı hepsine uygulanır, metin ve adresler farklı olabilir.',
        removeCard: 'Kart {n} kaldır',
        addCard: 'Kart ekle',
        urlSuffixExample: 'Değişkenin örneği',
        otp: 'Tek kullanımlık şifre',
        otpHint:
            'Mesajı (“<kod> doğrulama kodunuzdur.”) Meta şablon dilinde yazar; siz butonu seçersiniz.',
        otpType: 'Buton',
        otpTypes: {
            COPY_CODE: 'Kodu kopyala',
            ONE_TAP: 'Tek dokunuşla doldur',
            ZERO_TAP: 'Dokunmadan',
        },
        otpTypeHints: {
            COPY_CODE: 'Her yerde çalışır: kullanıcı kodu kopyalar.',
            ONE_TAP:
                'Android: kodu uygulamanıza doldurur; diğer cihazlarda kopyalama butonu çıkar.',
            ZERO_TAP:
                'Android: kod dokunmadan uygulamanıza gelir; uygulamanız ve Meta’nın şartları gerekir.',
        },
        otpSecurity: 'Güvenlik uyarısını ekle',
        otpExpiry: 'Kodun geçerlilik süresi (dakika)',
        otpExpiryHint: '1–90; mesajın altında gösterilir.',
        otpButtonText: 'Kopyalama butonu metni (isteğe bağlı)',
        otpAutofill: 'Otomatik doldurma butonu metni (isteğe bağlı)',
        otpPackage: 'Android paket adı',
        otpHash: 'Uygulama imza özeti',
        otpHashHint: '11 karakter.',
        otpTerms:
            'Meta’nın dokunmadan doğrulama şartlarını kabul ediyorum (kod uygulamaya otomatik iletilir).',
        previewNote: 'Değişkenlerin yerinde örnek değerler görünür.',
        ltoPreviewNote:
            'Geri sayım örnek bir bitiş gösterir; her mesaj gerçek bitişi taşır.',
        copied: 'Bu, reddedilen “{name}” şablonunun kopyasıdır. Meta’nın itiraz ettiği yeri düzeltip yeni adıyla gönderin; eski şablon değişmez. Örnek görsel, video veya belgeleri yeniden seçmeniz gerekir.',
        variableHint:
            'Değişken ne olsun? Buraya Meta’nın incelemesi için bir örnek yazılır; gerçek değeri şablonu gönderirken seçersiniz.',
        variableKinds: {
            customer_name: 'Müşterinin adı',
            order_number: 'Sipariş numarası',
            date: 'Tarih',
            amount: 'Tutar',
            other: 'Başka bir şey',
        },
        variableSamples: {
            customer_name: 'Ayşe',
            order_number: '48213',
            date: '25 Mart',
            amount: '1.250 TL',
        },
    },
    validation: {
        variableStart:
            'Metin değişkenle başlayamaz, Meta reddeder: {variable} öncesine birkaç kelime yazın, ör. “Merhaba”.',
        variableEnd:
            'Metin değişkenle bitemez, Meta reddeder: {variable} sonrasına birkaç kelime ya da nokta ekleyin.',
        variablesTogether:
            '{first} ile {second} yan yana duruyor, Meta bunu reddedebilir: aralarına metin yazın.',
        tooManyVariables:
            'Metin, içindeki {count} değişken için çok kısa; Meta reddeder. Metni uzatın ya da değişken sayısını azaltın.',
        nameTaken: 'Bu adda ve dilde bir şablon zaten var. Başka bir ad yazın.',
        unchanged:
            'Şablonda addan başka bir şey değişmedi; Meta aynı metni yeniden reddeder. Önce reddedilen yeri düzeltin.',
        headerText: 'Başlık metnini yazın.',
        headerSample: 'Başlık için örnek bir dosya yükleyin.',
        sampleUploading: 'Örnek dosyanın yüklenmesi bitene kadar bekleyin.',
        chooseAccount: 'Bir hesap seçin.',
        name: 'Küçük harf (a–z, Türkçe harf olmadan), rakam ve alt çizgi kullanın.',
        language: 'Bir dil seçin.',
        bodyRequired: 'Gövde metni zorunludur.',
        max1024: 'En fazla 1024 karakter.',
        max60: 'En fazla 60 karakter.',
        headerOneVariable: 'Başlıkta yalnızca bir değişken olabilir.',
        footerNoVariables: 'Alt bilgi değişken içeremez.',
        exampleRequired: 'Meta bir örnek değer istiyor.',
        buttonTextRequired: 'Düğme metni zorunludur.',
        https: 'https:// ile başlayan bir adres girin.',
        urlVariable: 'Adresin sonunda yalnızca bir {{1}} olabilir.',
        urlExample: 'Tam bir örnek adres girin.',
        phone: 'Uluslararası biçimde telefon numarası girin.',
        max: 'En fazla {max} karakter.',
        tooManyButtons: 'En fazla 10 buton.',
        quickReplyGroup:
            'Hızlı yanıtları bir arada tutun: diğer butonlardan önce veya sonra.',
        couponRequired: 'Örnek bir kod girin.',
        flowRequired: 'Flow’u belirtin (kimlik veya ad).',
        ltoText: 'Teklif metnini yazın.',
        cardCount: 'Carousel 2 ile 10 kart arasında olur.',
        cardSample: 'Kart için örnek dosya yükleyin.',
        otpExpiry: '1 ile 90 dakika arasında.',
        package: 'com.ornek.uygulama gibi bir Android paket adı.',
        signature: '11 karakter: harf, rakam, + / =.',
        zeroTapTerms:
            'Dokunmadan doğrulama için Meta’nın şartları kabul edilmeli.',
        positionalNumbers:
            'Numaralı değişkenler sayıdır: {variable} yerine {{1}}, {{2}} … kullanın.',
        positionalOrder:
            'Değişkenleri boşluk bırakmadan sırayla numaralandırın: {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Adlandırılmış değişkenlerde küçük harf, rakam ve alt çizgi kullanılır: {variable} kullanılamaz.',
    },
    fee: {
        label: 'Tahmini Meta ücreti:',
        free: 'şu an ücretsiz',
        unknown: 'bilinmiyor',
        hint: 'Bu ücreti Meta, WhatsApp hesabınızdan alır; Messora planınıza dahil değildir.',
        reasons: {
            no_country:
                'Telefon numarası olmadığı için ülke, dolayısıyla fiyat belirlenemiyor.',
            no_currency:
                'Meta, WhatsApp hesabınızın para birimini henüz bildirmedi.',
            no_rate:
                'Bu ülke ve mesaj kategorisi için henüz fiyat bilgisi yok. Meta yine de ücret alabilir.',
        },
    },
};
export default templates;

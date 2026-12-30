import type { Messages } from '../en';

const consent: Messages['consent'] = {
    statuses: {
        opted_in: 'İzin verdi',
        unknown: 'Bilinmiyor',
        opt_out_requested: 'Çıkmak istedi',
        opted_out: 'Abonelikten çıktı',
        resubscribed: 'Yeniden abone oldu',
    },
    categories: {
        marketing: 'Pazarlama',
        service: 'Hizmet',
        all: 'İkisi de',
    },
    categoryHints: {
        marketing: 'Kampanyalar, fırsatlar ve diğer pazarlama şablonları.',
        service:
            'Sipariş bildirimi, doğrulama kodu gibi hizmet ve kimlik doğrulama şablonları.',
        all: 'Pazarlama ve hizmet birlikte.',
    },
    flags: {
        metaStopped: 'WhatsApp’ta durdurdu',
        metaStoppedHint:
            'Müşteri WhatsApp’ta pazarlama mesajlarınız için “Durdur”u seçti. WhatsApp’ta “Devam et”i seçene kadar pazarlama mesajı gönderilmez.',
        undeliverable: 'Ulaşılamıyor',
        undeliverableHint:
            'Meta bu numaraya mesaj iletemedi. Müşteri yeniden yazana kadar hiçbir mesaj gönderilmez.',
        undeliverableCode: 'Meta hatası {code}',
    },
    reasons: {
        contact_deleted: 'Kişi silindi',
        iys_required: 'İzin yok; İYS gerekli',
        iys_ret: 'İYS’de ret',
        iys_unknown: 'İYS’de kayıt yok',
        iys_unavailable: 'İYS’ye ulaşılamadı',
        iys_no_consent: 'İzinsiz (yalnızca izinliler kitlesi)',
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
    reasonHelp: {
        iys_required:
            'Kayıtlı pazarlama izni olmayan bir Türkiye numarası ve platform İYS istiyor.',
        iys_ret:
            'İYS bu numaranın pazarlama mesajlarını reddettiğini gösteriyor.',
        iys_unknown: 'İYS’de numaranın kaydı yok; uyarıyla gönderilir.',
        iys_unavailable: 'İYS’ye sorulamadı; kampanya göndermek yerine bekler.',
        iys_no_consent:
            'Kampanya yalnızca izin verenlere gider ve bu Türkiye numarasının kayıtlı izni yok.',
        opted_out: 'Bu tür mesajları almak istemediğini bildirdi.',
        meta_marketing_stopped: 'WhatsApp’ta pazarlama mesajlarınızı kapattı.',
        undeliverable:
            'Meta numaraya mesaj iletemedi; müşteri yeniden yazınca yine ulaşılabilir olur.',
        opt_out_requested:
            'Mesajları durdurmak istedi. Bir temsilci çıkışı onaylayana ya da talebi kaldırana kadar pazarlama mesajı gönderilmez.',
        consent_unknown: 'Pazarlama mesajlarına izin verdiğine dair kayıt yok.',
        replied_after_opt_out:
            'Abonelikten çıktı ama yeniden yazdı; o konuşmada yanıt verilebilir.',
        authentication_needs_phone:
            'Tek kullanımlık kod şablonları yalnızca telefon numarasına gönderilebilir; bu kişiler numaralarını WhatsApp’ta gizliyor.',
        no_whatsapp_id:
            'Telefon numaraları yok ve WhatsApp, bu numaranın onlara yazması için bir yol vermedi. Bu numaraya yazdıklarında yazabilirsiniz.',
    },
    events: {
        opt_in: 'İzin verdi',
        opt_out: 'Abonelikten çıktı',
        opt_out_requested: 'Mesajları durdurmak istedi',
        resubscribed: 'Yeniden abone oldu',
        unknown: 'Bilinmiyor olarak ayarlandı',
        meta_marketing_stopped: 'WhatsApp’ta pazarlamayı durdurdu',
        meta_marketing_resumed: 'WhatsApp’ta pazarlamayı yeniden açtı',
        undeliverable: 'Meta ulaşılamıyor olarak işaretledi',
        deliverable: 'Yeniden ulaşılabilir',
    },
    sources: {
        manual: 'elle',
        bulk: 'toplu işlem',
        api: 'API',
        import: 'içe aktarma',
        keyword: 'mesajdaki anahtar kelime',
        meta_user_preferences: 'WhatsApp ayarı',
        imported_from_phone: 'telefondan içe aktarma',
        meta_error: 'Meta hatası',
        automation: 'otomasyon',
        inbound: 'müşteri mesajı',
    },
    card: {
        title: 'Abonelik ve izin',
        description:
            'Pazarlama şablonları için pazarlama izni, hizmet ve kimlik doğrulama şablonları için hizmet izni gerekir.',
        change: 'İzni değiştir',
        confirmOptOut: 'Çıkışı onayla',
        clearRequest: 'Abone kalsın',
        requestPending:
            'Mesajları durdurmak istedi. Çıkışı onaylayana ya da talebi kaldırana kadar pazarlama mesajı gönderilmez.',
        updated: '{time} tarihinde güncellendi',
        reason: 'Neden: {reason}',
    },
    dialog: {
        title: 'İzni değiştir',
        description:
            'Her değişiklik adınız ve nedeniyle birlikte izin geçmişinde saklanır.',
        category: 'Kategori',
        status: 'Yeni durum',
        reason: 'Neden',
        reasonPlaceholder: 'ör. Telefonda kampanya almak istemediğini söyledi',
        reasonRequired: 'Kişinin neden abonelikten çıktığını yazın.',
        hardNote:
            'WhatsApp’ta pazarlamayı durduran müşterilere ve Meta’nın ulaşamadığı numaralara, burada ne seçilirse seçilsin mesaj gönderilmez.',
        save: 'Kaydet',
        saved: 'İzin güncellendi.',
        permission: 'Kişi nasıl izin verdi?',
        permissionPlaceholder: 'ör. Mağazada kampanya almak istediğini söyledi',
        permissionRequired:
            'Bu kişi mesaj almak istememişti. Şimdi nasıl izin verdiğini yazın.',
    },
    history: {
        title: 'İzin geçmişi',
        empty: 'Henüz izin değişikliği yok.',
        emptyRecorded:
            'Güncel durum için geçmiş kaydı yok; örneğin kişi telefondan aktarılmış olabilir.',
        loadFailed: 'İzin geçmişi yüklenemedi.',
        by: '{name} tarafından',
        automatic: 'otomatik olarak',
        via: 'kaynak: {source}',
        both: 'ikisi de',
    },
    filters: {
        marketing: 'Pazarlama izni',
        service: 'Hizmet izni',
        reachability: 'Ulaşılabilirlik',
    },
    preflight: {
        title: 'Bu mesajı kimler alacak',
        checking: 'Kitlenin izinleri kontrol ediliyor…',
        failed: 'İzinler kontrol edilemedi: {message}',
        audience: 'Seçtiğiniz kitlede {n} kişi var',
        refused: ', bunlardan {n} kişi mesaj almak istemediğini belirtmiş.',
        blockedOnly: ', bunlardan {n} kişiye bu mesaj gönderilemez.',
        allClear: ', hepsi bu mesajı alabilir.',
        eligible: '{n} kişi alacak',
        eligibleWarned: '{n} kişi alacak, {warned} kişi için uyarıyla',
        blocked: 'Gönderilmeyecek ({n})',
        warned: 'Uyarıyla gönderilecek ({n})',
        hard: 'Her zaman engelli',
        category: {
            marketing:
                'Bu bir pazarlama şablonudur: pazarlama izni verenlere gönderilir, ret bildirenlere hiçbir zaman gönderilmez.',
            utility:
                'Bu bir hizmet şablonu: hizmet mesajı istemeyenlere gönderilmez; pazarlama izni aranmaz.',
            authentication:
                'Bu bir kimlik doğrulama şablonu: hizmet mesajı istemeyenlere gönderilmez; pazarlama izni aranmaz.',
        },
        hardNote:
            'Abonelikten çıkanlara, WhatsApp’ta pazarlamanızı durduranlara ve ulaşılamayan numaralara asla mesaj gönderilmez: hiçbir ayar, API çağrısı ya da otomasyon bunu değiştiremez.',
        unknownChoice: {
            title: 'Bu pazarlama mesajını kim alsın?',
            only: 'Yalnızca izin verenler',
            onlyHint: 'Önerilir. Kitledeki diğer kişilere gönderilmez.',
            include: 'İzni bilinmeyen {n} kişi de alsın',
            includeHint:
                'Pazarlama izni verdiklerine dair bir kayıt yok. Yalnızca izinlerini başka bir yerde aldıysanız gönderin.',
            blocked:
                'İzin ayarlarınız, izni bilinmeyen kişilere pazarlama mesajı gönderilmesine izin vermiyor.',
            confirm: 'Buna, pazarlama izni bilinmeyen {n} kişi de dahildir.',
        },
        changePolicy: 'İzin ayarlarından değiştir',
        newContacts:
            'Bu kitledeki {n} kişi planınızın kişi sayısına henüz dahil değil. Onlara yazdığınızda dahil olurlar (şu an {used} / {limit}).',
        overContactLimit:
            'Bu kampanya planınızın kişi sınırını aşıyor: sınır {limit}, kullanılan {used}, kampanyadaki yeni kişi {n}. Başlatmak için kitleyi daraltın ya da planınızı yükseltin.',
        noneEligible: 'Bu kitlede bu şablonu alabilecek kimse yok.',
    },
    settings: {
        tab: 'Abonelik ve izin',
        hardTitle: 'Her zaman engelli',
        hardBody:
            'Bir kategoriden çıkan kişiler, WhatsApp’ta pazarlamanızı durduran müşteriler ve Meta’nın ulaşamadığı numaralar bu mesajları hiçbir zaman almaz. Ayarlar, API ve otomasyonlar bunu değiştiremez.',
        unknownTitle: 'Kayıtlı izni olmayanlara pazarlama',
        unknownDescription:
            'Elle eklenen, içe aktarılan ya da size ilk kez yazan kişilerin çoğunun kayıtlı pazarlama izni yoktur.',
        unknown: {
            allow: 'Yalnızca bilinçli bir seçimle',
            allowHint:
                'Kampanya ve otomasyonlar, biri özellikle dahil etmedikçe bu kişilere gönderim yapmaz; kampanyada kaç kişi oldukları gösterilir.',
            block: 'Hiçbir zaman',
            blockHint:
                'Pazarlama mesajlarını yalnızca izin veren ya da yeniden abone olan kişiler alır.',
        },
        steps: {
            who: {
                title: 'Pazarlama mesajını kim alır?',
                description:
                    'İzin verenler alır, çıkanlar almaz. İzni kayıtlı olmayanlar için siz karar verirsiniz.',
            },
            stop: {
                title: 'Müşteri nasıl çıkar?',
                description:
                    'Müşteri size yazarak çıkar. Kesin kelimeler hemen işler, belirsiz ifadeleri ekibiniz onaylar.',
            },
            back: {
                title: 'Müşteri nasıl geri döner?',
                description:
                    'Çıkmış bir müşteri bu kelimelerden birini yazarsa yeniden abone olur.',
            },
            reply: {
                title: 'Müşteriye ne yanıt verilir?',
                description:
                    'Çıktığını ya da geri döndüğünü bildiren otomatik yanıt.',
            },
        },
        keywordsDescription:
            'Müşterilerden gelen mesajlar bu listelerle karşılaştırılır. Büyük/küçük harf ve Türkçe karakter farkı gözetilmez; her listede en fazla 50 kayıt olabilir.',
        stop: 'Durdurma kelimeleri',
        stopHint:
            'Mesaj tam olarak bunlardan biriyse kişi pazarlama mesajlarından hemen çıkarılır.',
        request: 'Çıkış talebi ifadeleri',
        requestHint:
            'Bunlardan birini içeren mesaj, bir temsilcinin onaylaması için işaretlenir; bu sırada pazarlama mesajı gönderilmez. “Bana yazmayın” gibi yaygın ifadeler altı dilde listeye eklemeden de tanınır.',
        resume: 'Yeniden abonelik kelimeleri',
        resumeHint:
            'Mesaj tam olarak bunlardan biriyse kişi pazarlama mesajlarına yeniden abone olur.',
        confirm: 'Onay yanıtı gönder',
        confirmHint:
            'Durdurma ya da yeniden abonelik kelimesinden sonra kişiye bu yanıt, şirketinizin dilinde gönderilir.',
        stopMessage: 'Durdurma kelimesinden sonra',
        resumeMessage: 'Yeniden abonelik kelimesinden sonra',
        saved: 'İzin ayarları kaydedildi.',
    },
    notification: {
        optOutRequested: 'Bir müşteri mesajları durdurmak istedi.',
        open: 'Konuşmayı aç',
    },
    statusHints: {
        opt_out_requested:
            'Mesajları durdurmak istedi, henüz onaylanmadı. Bu sırada pazarlama mesajı gönderilmez.',
        opted_out: 'Çıkış kesinleşti: bu kategoride hiç mesaj gönderilmez.',
    },
};

export default consent;

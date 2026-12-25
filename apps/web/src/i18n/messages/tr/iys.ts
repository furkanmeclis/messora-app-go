import type { Messages } from '../en';

const iys: Messages['iys'] = {
    notInstalled: {
        title: 'Önce İYS eklentisini kurun',
        body: 'İYS, Market’te ücretsiz bir eklentidir. Yalnızca Türkiye’de ve yalnızca Türkiye’deki müşterilerin (+90) telefon numaralarında geçerlidir.',
        open: 'İYS’yi Market’te aç',
    },
    scope: 'İYS kontrolleri yalnızca Türkiye (+90) numaralarına gönderilen pazarlama şablonlarına uygulanır. Diğer ülkeler ve hizmet mesajları etkilenmez.',
    requirement: {
        required:
            'Platform, +90 numaralara pazarlama için İYS ya da kayıtlı izin istiyor.',
        exempt: 'Şirketiniz İYS zorunluluğundan muaf.',
    },
    settings: {
        title: 'Bağlantı',
        description:
            'İYS entegratörünüz, İYS ve marka kodlarınız ve mesajları kimin gönderdiği.',
        provider: 'Entegratör',
        providers: {
            iletimerkezi: 'İleti Merkezi',
            netgsm: 'NetGSM',
            direct: 'Doğrudan İYS erişimi',
        },
        providerHints: {
            iletimerkezi: 'İleti Merkezi hesabınızdaki API anahtarı ve hash.',
            netgsm: 'NetGSM kullanıcı kodunuz ve şifreniz; NetGSM izin değişikliklerini de Messora’ya bildirir.',
            direct: 'Kendi İYS API kullanıcınız (doğrudan erişimi olan şirketler için).',
        },
        iysCode: 'İYS kodu',
        brandCode: 'Marka kodu',
        credentials: 'Bağlantı bilgileri',
        credentialsSet:
            'Kayıtlı ({hint} ile bitiyor). Değiştirmek için yenilerini girin.',
        credentialsSetNoHint: 'Kayıtlı. Değiştirmek için yenilerini girin.',
        clearCredentials: 'Kayıtlı bilgileri sil',
        sender: 'Gönderen',
        senderKinds: {
            company: 'Şirket',
            sole_trader: 'Şahıs işletmesi',
        },
        tradeName: 'Ticari unvan',
        mersis: 'MERSİS numarası',
        soleTraderName: 'İşletme sahibinin adı',
        soleTraderId: 'İşletme sahibinin T.C. kimlik numarası',
        soleTraderIdSet: 'Kayıtlı; yalnızca değiştirmek için yeniden girin.',
        recipientType: 'Alıcılar',
        recipientTypes: {
            BIREYSEL: 'Bireysel',
            TACIR: 'Tacir',
        },
        reportMode: 'İYS’ye ret bildirimleri',
        reportModes: {
            approval: 'Onayımdan sonra',
            automatic: 'Otomatik',
            off: 'Messora bildirmesin',
        },
        reportModeHints: {
            approval:
                'Her ret onayınızı bekler; müşterinin reddinden üç iş günü sonra süresi dolar.',
            automatic: 'Retler geldikçe İYS’ye gönderilir.',
            off: 'Retleri kendiniz bildirirsiniz; Messora yine de her birini size haber verir.',
        },
        notify: 'Kime haber verilir',
        notifyHint: 'Kimse seçilmezse: sahipler ve yöneticiler.',
        saved: 'İYS ayarları kaydedildi',
        test: 'Bağlantıyı test et',
        testOk: 'Bağlantı çalışıyor.',
        testFailed: 'Bağlantı çalışmadı: {message}',
        verified: '{date} tarihinde doğrulandı',
        notVerified: 'Henüz test edilmedi',
        webhook: 'NetGSM için adres',
        webhookHint:
            'İYS izin değişiklikleri için bu adresi NetGSM’e verin. Gizli tutun.',
        copy: 'Kopyala',
        copied: 'Kopyalandı',
        keywords: 'Ret kelimeleri',
        keywordsBody:
            'Müşteriler durdurma kelimelerinizle pazarlamayı durdurur (Ayarlar › İzin ve abonelikten çıkma). Türk müşterilerin anlaşılması için “istemiyorum” gibi ifadeler ekleyin.',
        addPhrases: 'Önerilen Türkçe ifadeleri ekle',
        phrasesAdded: 'İfadeler durdurma kelimelerinize eklendi',
        openConsent: 'İzin ayarlarını aç',
        testErrors: {
            not_configured:
                'önce İYS entegratörünüzü seçin, erişim bilgilerini girin ve kaydedin.',
            auth: 'entegratör erişim bilgilerini kabul etmedi, API erişimi kapalı ya da İYS markası etkin değil.',
            rate_limited:
                'entegratör çok sık istek aldığını bildirdi; bir dakika sonra yeniden deneyin.',
            invalid:
                'entegratör isteği kabul etmedi; İYS kodunu ve marka kodunu kontrol edin.',
            other: 'entegratöre ulaşılamadı; daha sonra yeniden deneyin.',
        },
    },
    field: {
        api_key: 'API anahtarı',
        api_hash: 'API hash',
        user_code: 'Kullanıcı kodu',
        password: 'Şifre',
        username: 'Kullanıcı adı',
        sandbox: 'Test ortamı (evet/hayır)',
    },
    reports: {
        title: 'Ret bildirimleri',
        description:
            'Türkiye numaralarının WhatsApp retleri; üç iş günü içinde İYS’ye bildirilmeli.',
        empty: 'Henüz bildirim yok.',
        all: 'Tümü',
        columns: {
            phone: 'Numara',
            consentAt: 'Ret zamanı',
            source: 'Kaynak',
            due: 'Son gün',
            state: 'Durum',
        },
        states: {
            awaiting_approval: 'Onay bekliyor',
            queued: 'Sırada',
            sent: 'Gönderildi',
            failed: 'Başarısız',
            cancelled: 'İptal edildi',
        },
        sources: {
            keyword: 'Anahtar kelime',
            manual: 'Bir üye değiştirdi',
            import: 'İçe aktarma',
            api: 'API',
            automation: 'Otomasyon',
            meta_user_preferences: 'WhatsApp’ta durdurdu',
        },
        approve: 'İYS’ye gönder',
        approved: 'İYS’ye gönderilmek üzere sıraya alındı',
        cancel: 'Gönderme',
        cancelTitle: 'Bu ret bildirilmesin mi?',
        cancelBody: 'Nedenini yazın. Neden denetim kaydında saklanır.',
        cancelReason: 'Neden',
        cancelled: 'Bildirim iptal edildi',
        overdue: 'Süresi geçti',
        attempts: '{n} deneme; son hata: {error}',
        more: 'Daha fazla göster',
    },
    templates: {
        title: 'Pazarlama şablonu kontrolleri',
        description:
            'Yalnızca ipucu: her pazarlama şablonunda İYS için eksik görünenler. Hiçbir şey engellenmez.',
        empty: 'Pazarlama şablonu yok.',
        ok: 'Eksik görünmüyor',
        findings: {
            missing_trade_name: 'Ticari unvanınız geçmiyor',
            missing_mersis: 'MERSİS numaranız geçmiyor',
            missing_opt_out: 'Ret yolu yok (ör. “İptal için RET yazın”)',
            missing_contact:
                'Size ulaşmak için telefon, adres ya da bağlantı yok',
        },
    },
    evidence: {
        title: 'İzin kanıtları',
        description:
            'Dönem içinde izni, İYS durumu ya da bildirimi değişen Türkiye numaralarının CSV dosyası (en fazla 366 gün). Bağlantı bilgileri asla yer almaz.',
        from: 'Başlangıç',
        to: 'Bitiş',
        download: 'CSV indir',
    },
    preflight: {
        title: 'İYS (Türkiye numaraları)',
        inScope: '{n} Türkiye (+90) numarası bu pazarlama şablonunu alıyor.',
        unconsented: '{n} tanesinin kayıtlı pazarlama izni yok.',
        checked:
            'İYS: {ret} ret (atlanır), {unknown} kayıtsız (uyarıyla gönderilir), {unavailable} kampanya başlarken sorulur.',
        consentedOnly: 'Yalnızca izni kayıtlı olanlara gönder',
        consentedOnlyHint:
            'İzni kayıtlı olmayan {n} Türkiye numarası atlanır. Seçmezseniz onlara da gönderilir.',
        gateNeeded:
            'Seçim yapana kadar başlatma burada durur: İYS’yi kurun ya da yalnızca izin verenlere gönderin.',
        choose: 'Seç',
        suggested:
            'Kitlenizde Türkiye numaraları var. Ücretsiz İYS eklentisi göndermeden önce onları İYS’ye sorar.',
        findings: 'Şablonda eksik görünenler:',
    },
    gate: {
        later: 'Şimdi değil',
        consentedOnlySet:
            'Bu kampanyayı yalnızca izin verenler alacak. Yeniden başlatın.',
    },
    recommend: {
        title: 'Türk müşterileriniz mi var? İYS’yi kurun (ücretsiz)',
        body: 'Kişileriniz arasında Türkiye (+90) numaraları var. İYS eklentisi pazarlama iznini İYS’ye sorar ve retleri bildirir. Yalnızca Türkiye’de geçerlidir.',
        open: 'İYS’yi Market’te aç',
    },
    openSettings: 'İYS ayarlarını aç',
};
export default iys;

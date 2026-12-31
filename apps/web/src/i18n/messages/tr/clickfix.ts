import type { Messages } from '../en';

const clickfix: Messages['clickfix'] = {
<<<<<<< HEAD
    suggest: {
        title: 'Destek taleplerini tek yerde toplamak ister misiniz?',
        line: 'Tam bir destek gelen kutusu mu gerekiyor? ClickFix, kod yazmadan Messora’ya bağlanır.',
        price: 'Bağlantı ücretsizdir; Messora paketi ücretlidir.',
        open: 'Bağlantıyı incele',
        dismiss: 'ClickFix önerisini gizle',
    },
=======
>>>>>>> origin/main
    connect: {
        metaTitle: 'ClickFix’i bağla',
        title: 'ClickFix, Messora’daki WhatsApp numaralarınıza bağlanmak istiyor',
        about: 'ClickFix; WhatsApp, e-posta, web sohbeti ve diğer kanallardan gelen müşteri taleplerini tek gelen kutusunda toplayan, yapay zekâ destekli bir müşteri destek platformudur.',
        organization: 'ClickFix organizasyonu',
        organizationHint:
            'ClickFix’in bildirdiği ad. Yalnızca bağlantıyı kendiniz başlattıysanız onaylayın.',
        workspace: 'Çalışma alanı',
        switch: 'Başka bir çalışma alanı kullan',
        test: 'Deneme',
        accessTitle: 'ClickFix’in açtığınız numaralarda yapabilecekleri',
        access: {
            read: 'Bu numaraların konuşmalarını, mesajlarını, dosyalarını ve kişilerini görür',
            write: 'Müşterilere yazar ve onaylı şablon gönderir',
            close: 'Konuşmaları kapatır ve yeniden açar; bu iki tarafta da görünür',
            never: 'Diğer numaralarınız, kampanyalarınız, ödemeleriniz ve üyeleriniz ona kapalıdır.',
        },
        replaces:
            'Bu organizasyon zaten bağlı. ClickFix kurulumu bitirince yeni bağlantı eskisinin yerine geçer.',
        planTitle: 'Planınızda bu bağlantı yok',
        planBody:
            'Bağlantı, genel API ve webhook’ları kullanır. İkisini de içeren bir plan seçin, sonra ClickFix’e dönün.',
        planButton: 'Planları gör',
        installTitle: 'Önce ClickFix eklentisini kurun',
        installBody:
            'Ücretli Messora planıyla birlikte ücretsizdir. İsteğiniz 30 dakika saklanır; kurduktan sonra buradan devam edersiniz.',
        installButton: 'Market’te ClickFix’i aç',
        noNumbers:
            'Bu çalışma alanında henüz WhatsApp numarası yok. Önce bir numara bağlayın, sonra ClickFix’te yeniden başlayın.',
        support: 'Destek oturumunda uygulama bağlanamaz.',
        approve: 'Bağla',
        approving: 'Bağlanıyor…',
        deny: 'Vazgeç',
        redirect: 'Ardından ClickFix’e (getclickfix.com) dönersiniz.',
        errorTitle: 'ClickFix bağlanamadı',
        noPermission:
            'ClickFix’i yalnızca eklentileri yönetebilen üyeler bağlayabilir. Bu çalışma alanının bir yöneticisinden isteyin.',
        toPanel: 'Panele git',
    },
    numbers: {
        title: 'ClickFix’e açık numaralar',
        hint: 'Bu numaralarda iki tarafın temsilcileri de her zaman yazabilir.',
        inUse: 'Başka bir bağlantıya açık',
        owner: 'Otomatik cevapları kim versin?',
        ownerHint:
            'Otomatik cevabı yalnızca bir taraf verir, böylece müşteri iki cevap almaz. Messora’nın gönderdiği mesajların düğmeleri her zaman Messora’da çalışır.',
        owners: { messora: 'Messora', clickfix: 'ClickFix', off: 'Hiç kimse' },
        advanced: 'Gelişmiş',
        ai: 'Yapay zekâ cevapları',
        automations: 'Otomasyonlar (karşılama, mesai dışı)',
    },
    panel: {
        title: 'Bağlantılar',
        empty: 'Henüz bağlı bir ClickFix organizasyonu yok. Bağlantıyı ClickFix’te başlatın: Kanallar → WhatsApp → Messora.',
        open: 'ClickFix’i aç',
        waiting: '{organization} bağlanmayı bekliyor.',
        continue: 'Devam et',
        since: '{date} tarihinden beri bağlı',
        save: 'Kaydet',
        saved: 'Kaydedildi. ClickFix’e bildirildi.',
        disconnect: 'Bağlantıyı kes',
        disconnectTitle: '{organization} bağlantısı kesilsin mi?',
        disconnectBody:
            'ClickFix bu numaraların konuşmalarını artık göremez ve cevaplayamaz. Konuşmalarınız ve mesajlarınız Messora’da kalır, otomatik cevapları yeniden Messora verir.',
        disconnected: 'Bağlantı kesildi.',
    },
    thread: {
        byClickfix: 'Otomatik cevaplar ClickFix’te',
        pause: 'Otomatik cevapları durdur',
        pauseHint:
            'Bu konuşmada Messora’nın ve ClickFix’in yapay zekâsı ile otomasyonları susar.',
        resume: 'Otomatik cevapları sürdür',
        resumeHint:
            'Bir temsilci yazdığı için iki tarafın otomatik cevapları durdu. Konuşma kapanıp müşteri yeniden yazınca da kendiliğinden sürer.',
        paused: 'Otomatik cevaplar durduruldu.',
        resumed: 'Otomatik cevaplar sürüyor.',
    },
    advanced: {
        title: 'Bu arada başkası cevap yazdı',
        body: 'Siz yazarken {author} müşteriye cevap gönderdi. Mesajınız gönderilmedi.',
        send: 'Yine de gönder',
        back: 'Mesajıma dön',
    },
    authors: {
        ai: 'Yapay zekâ',
        automation: 'Otomasyon',
        phone: 'WhatsApp Business uygulaması',
    },
};

export default clickfix;

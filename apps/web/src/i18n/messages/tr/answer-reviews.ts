import type { Messages } from '../en';

/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md). */
const answerReviews: Messages['answerReviews'] = {
    title: 'Yanıt değerlendirmeleri',
    description:
        'Müşterilere verilen tek tek yanıtlar için gerekçeli öneriler. Puan yok, kişi karşılaştırması yok.',
    off: 'Bu çalışma alanında yanıtlar değerlendirilmiyor.',
    offKept:
        'Yanıtlar artık değerlendirilmiyor. Önceki değerlendirmeleriniz silinene kadar burada kalır.',
    view: {
        label: 'Görünüm',
        mine: 'Değerlendirmelerim',
        topics: 'Konular',
        objections: 'İtirazlar',
        settings: 'Ayarlar',
    },
    mine: {
        empty: 'Henüz değerlendirme yok',
        emptyHint:
            'Bir müşteriye yanıt verdikten bir süre sonra değerlendirme burada görünür. Onu herkesten önce siz okursunuz.',
        new: 'Yeni',
        copy: 'Verilerimi indir',
        more: 'Daha fazla göster',
    },
    topic: {
        price: 'Fiyat',
        product: 'Ürün',
        stock: 'Stok',
        delivery: 'Teslimat',
        order: 'Sipariş',
        return: 'İade',
        payment: 'Ödeme',
        appointment: 'Randevu',
        hours: 'Çalışma saatleri',
        support: 'Destek',
        other: 'Diğer',
    },
    helped: {
        label: 'Müşterinin sorusu',
        yes: 'Yanıtlandı',
        partly: 'Kısmen yanıtlandı',
        no: 'Yanıtlanmadı',
        unknown: 'Bilinmiyor',
    },
    tone: {
        label: 'Üslup',
        fits: 'Uygun',
        adjust: 'Daha açık olabilir',
        unknown: 'Bilinmiyor',
    },
    facts: {
        label: 'Bilgi bankası',
        agrees: 'Uyuyor',
        contradicts: 'Çelişiyor',
        unknown: 'Bilinmiyor',
        none: 'Karşılaştırılacak kaynak yok, bu yüzden bir şey söylenmiyor.',
        sources: 'Kaynak: {titles}',
    },
    answer: 'Yanıtınız',
    theirAnswer: 'Yanıt',
    suggestion: 'Öneri',
    open: 'Konuşmayı aç',
    hidden: 'Bu konuşmayı artık göremiyorsunuz.',
    objection: {
        action: 'Katılmıyorum',
        title: 'Neden katılmıyorsunuz?',
        hint: 'Gerekçenizi ve bu değerlendirmeyi bir kişi okur ve karar verir. Size hak verirse değerlendirme kaldırılır.',
        reason: 'Gerekçeniz',
        send: 'Gönder',
        sent: 'Gönderildi. Kararı bir kişi verecek.',
        waiting: 'Katılmadınız. Kararı bir kişi verecek.',
        yours: 'Gerekçeniz: {text}',
        kept: 'Değerlendirme kaldı: {note}',
    },
    topics: {
        empty: 'Henüz konu yok',
        emptyHint:
            'Son 30 günde en az üç konuşmada aynı durum varsa ve yanıtı yazanlar değerlendirmelerini okuduysa konu burada görünür.',
        off: 'Konular kapalı. Sahip veya yönetici, ayarlardan açabilir.',
        incomplete: '{topic}: sorunun bir kısmı açık kalıyor',
        contradicts: '{topic}: yanıtlar bilgi bankasıyla çelişiyor',
        wording: '{topic}: anlatım daha açık olabilir',
        count: '{count} konuşma',
        look: 'Şu konuşmalara bakın:',
        privacy: 'Burada konular var. Yanıtları kimin yazdığı belirtilmez.',
    },
    objections: {
        empty: 'Bekleyen itiraz yok',
        emptyHint:
            'Bir ekip üyesi değerlendirmeye katılmazsa kararı burada siz verirsiniz.',
        reason: 'Neden katılmıyor',
        accept: 'Hak ver ve değerlendirmeyi kaldır',
        refuse: 'Değerlendirme kalsın',
        why: 'Değerlendirme neden kalıyor?',
        note: 'Gerekçeniz',
        noteHint: 'Ekip üyesi bunu okur.',
        accepted: 'Değerlendirme kaldırıldı.',
        refused: 'Değerlendirme kaldı. Ekip üyesi gerekçenizi okuyacak.',
    },
    settings: {
        enabled: 'Ekibin yanıtlarını değerlendir',
        enabledHint:
            'Kapalı gelir. Açtığınızda ekipteki herkese haber verilir. Önceki yanıtlar hiç değerlendirilmez.',
        managers: 'Yöneticilere konuları göster',
        managersHint:
            'İkinci adımdır. Yöneticiler kişileri değil konuları görür; yalnızca yazanın okuduğu değerlendirmeler sayılır. Bundan sonraki yanıtlar için geçerlidir.',
        legal: 'Çalışanların işini değerlendirmek, onları bilgilendirmek gibi ayrı yasal yükümlülükler doğurabilir. Aşağıdaki metin taslaktır. Açmadan önce hukuki görüş alın.',
        unavailable:
            'Messora yanıt değerlendirmelerini henüz kullanıma açmadı.',
        region: 'Bölgenizde önce Messora’nın şirketinize izin vermesi gerekir. Desteğe yazın.',
        credits:
            'Değerlendirmeler yapay zekâ kredisi kullanır: günde kişi başına en çok 10, şirket başına en çok 200 yanıt.',
        confirmOn: 'Açılsın ve ekibe haber verilsin mi?',
        confirmManagers:
            'Konular yöneticilere gösterilsin ve ekibe haber verilsin mi?',
        confirm: 'Aç',
        on: 'Açıldı. Ekibe haber verildi.',
        saved: 'Kaydedildi.',
    },
    about: {
        title: 'Ne, neden ve ne kadar süreyle değerlendiriliyor',
        purpose: 'Amaç: müşterilere verilen yanıtları iyileştirmek.',
        scope: 'Kapsam: değerlendirme açıldıktan sonra ekip üyelerinin müşterilere yazdığı tek tek metin yanıtları. Yapay zekâ sorunun yanıtlanıp yanıtlanmadığına, üslubun uygunluğuna ve yanıtın onaylı bilgi bankasıyla çelişip çelişmediğine bakar.',
        never: 'Yapılmayanlar: puan, yıldız, sıralama, kişi karşılaştırması, duygu ya da kişilik çıkarımı, otomatik uyarı ya da yaptırım.',
        private:
            'Kim görür: yalnızca yanıtı yazan. Bir değerlendirmeye katılmazsanız yalnızca onu, karar verecek kişiler de görür.',
        managers:
            'Kim görür: önce yanıtı yazan. Sonra yöneticiler, isim olmadan konu özetini görür.',
        keep: '{days} gün saklanır, sonra silinir. Müşteri, konuşma, üyeliğiniz ya da şirket silinince değerlendirme de silinir.',
        rights: 'Haklarınız: her değerlendirmeyi önce siz okursunuz, katılmadığınızı yazabilir ve hepsini indirebilirsiniz. İtirazınızın kararını bir insan verir.',
        since: '{date} tarihinden beri açık.',
    },
    /** The platform admin panel. */
    admin: {
        nav: 'Yanıt değerlendirmeleri',
        title: 'Yanıt değerlendirmeleri',
        description:
            'Şirketler, ekiplerinin müşterilere verdiği yanıtları yapay zekâya değerlendirtebilir mi? Hem burada hem her şirkette kapalı gelir.',
        switch: 'Bütün şirketler için',
        on: 'Açık',
        off: 'Kapalı',
        hint: 'Açık: Avrupa dışındaki bir şirket kendi değerlendirmesini açabilir. Kapalı: hiçbir yerde değerlendirme yapılmaz, yapay zekâya sorulmaz.',
        legal: 'Önce hukuki görüş alın (KVKK, GDPR, AB Yapay Zekâ Yasası). Çalışanlara gösterilen metin taslaktır.',
        turnOn: 'Aç',
        turnOff: 'Kapat',
        saved: 'Kaydedildi.',
        permits: 'Avrupa’da izni olan şirketler',
        permitsHint:
            'AB, AEA, İsviçre ya da Birleşik Krallık’taki bir şirketin ayrıca izne ihtiyacı vardır. İzin, şirketin sayfasında Ayarlar altında verilir.',
        none: 'İzni olan şirket yok.',
        tenantHint: 'Şirketin kendi anahtarları ve Avrupa’da gereken izin.',
        companyOn: 'Değerlendirme açık',
        companyOff: 'Değerlendirme kapalı',
        managers: 'Yöneticiler konuları görüyor',
        needed: 'İzin gerekir ({country})',
        notNeeded: 'İzin gerekmez ({country})',
        permitted: 'İzni var',
        give: 'İzin ver',
        end: 'İzni bitir',
        endHint: 'Değerlendirme hemen durur.',
    },
};

export default answerReviews;

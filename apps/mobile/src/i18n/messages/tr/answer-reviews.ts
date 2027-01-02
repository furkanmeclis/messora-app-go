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
        private: 'Bunları önce yalnızca siz görürsünüz.',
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
    suggestion: 'Ora’nın önerisi',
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
        incomplete: 'Sorunun bir kısmı açık kalıyor',
        contradicts: 'Yanıtlar bilgi bankasıyla çelişiyor',
        wording: 'Anlatım daha açık olabilir',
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
        pill: 'İtiraz var',
    },
    settings: {
        enabled: 'Ekibin yanıtlarını değerlendir',
        enabledHint:
            'Kapalı gelir. Açtığınızda ekipteki herkese haber verilir. Önceki yanıtlar hiç değerlendirilmez.',
        managers: 'Yöneticilere konuları göster',
        managersHint:
            'İkinci adımdır. Yöneticiler kişileri değil konuları görür; yalnızca yazanın okuduğu değerlendirmeler sayılır. Bundan sonraki yanıtlar için geçerlidir.',
        legal: 'Çalışanların işini değerlendirmek, onları bilgilendirmek gibi ayrı yasal yükümlülükler doğurabilir. Aşağıdaki metin taslaktır.',
        unavailable:
            'Messora yanıt değerlendirmelerini henüz kullanıma açmadı.',
        region: 'Bölgenizde önce Messora’nın şirketinize izin vermesi gerekir. Desteğe yazın.',
        credits:
            'Değerlendirmeler Ora kredisi kullanır: günde kişi başına en çok 10, şirket başına en çok 200 yanıt.',
        confirmOn: 'Açılsın ve ekibe haber verilsin mi?',
        confirmManagers:
            'Konular yöneticilere gösterilsin ve ekibe haber verilsin mi?',
        confirm: 'Aç',
        on: 'Açıldı. Ekibe haber verildi.',
        saved: 'Kaydedildi.',
        legalTitle: 'Açmadan önce hukuki görüş alın',
    },
    about: {
        title: 'Ne, neden ve ne kadar süreyle değerlendiriliyor',
        purpose: 'Müşterilere verilen yanıtları iyileştirmek.',
        scope: 'Değerlendirme açıldıktan sonra ekip üyelerinin müşterilere yazdığı tek tek metin yanıtları. Ora (yapay zekâ) sorunun yanıtlanıp yanıtlanmadığına, üslubun uygunluğuna ve yanıtın onaylı bilgi bankasıyla çelişip çelişmediğine bakar.',
        never: 'Puan, yıldız, sıralama, kişi karşılaştırması, duygu ya da kişilik çıkarımı, otomatik uyarı ya da yaptırım.',
        private:
            'Yalnızca yanıtı yazan. Bir değerlendirmeye katılmazsanız yalnızca onu, karar verecek kişiler de görür.',
        managers:
            'Önce yanıtı yazan. Sonra yöneticiler, isim olmadan konu özetini görür.',
        keep: '{days} gün saklanır, sonra silinir. Müşteri, konuşma, üyeliğiniz ya da şirket silinince değerlendirme de silinir.',
        rights: 'Her değerlendirmeyi önce siz okursunuz, katılmadığınızı yazabilir ve hepsini indirebilirsiniz. İtirazınızın kararını bir insan verir.',
        since: '{date} tarihinden beri açık.',
        heads: {
            keep: 'Süre',
            purpose: 'Amaç',
            scope: 'Kapsam',
            never: 'Yapılmayanlar',
            who: 'Kim görür',
            rights: 'Haklarınız',
        },
    },
};

export default answerReviews;

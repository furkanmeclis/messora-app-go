import type { Messages } from '../en';

const autoReplies: Messages['autoReplies'] = {
    notice: {
        title: 'Tanıma yanılabilir',
        text: 'WhatsApp bir mesajın otomatik gönderildiğini söylemez; Messora bunu işaretlerden tahmin eder. Gerçek bir müşteri mesajı yanlışlıkla otomatik sayılabilir ya da otomatik bir mesaj gözden kaçabilir. Ekip, sohbette her işareti tek tıkla düzeltebilir.',
    },
    scope: {
        label: 'Ayarlar kimin için',
        all: 'Tüm numaralar',
        own: 'kendi ayarı var',
        shared: 'Bu numara ortak ayarları kullanıyor. Burada bir şeyi değiştirip kaydederseniz kendi ayarları olur.',
        overridden:
            'Bu numaranın kendi ayarları var; ortak ayarlardaki değişiklikler onu etkilemez.',
        reset: 'Ortak ayarlara dön',
        resetConfirm:
            'Bu numaranın kendi ayarları silinir ve ortak ayarlar geçerli olur.',
        resetDone: 'Numara artık ortak ayarları kullanıyor',
    },
    title: 'Otomatik yanıtları tanıma',
    description:
        'Müşterilerin WhatsApp Business uygulamasının kendiliğinden gönderdiği karşılama ve uzakta mesajları için.',
    saved: 'Otomatik yanıt ayarları kaydedildi',
    mode: {
        label: 'Ne yapılsın',
        off: {
            title: 'Kapalı',
            hint: 'Hiçbir mesaj işaretlenmez.',
        },
        onlyLabel: {
            title: 'Yalnız işaretle',
            hint: 'Sohbette “Otomatik yanıt” etiketi görünür ve müşteri yanıt bekliyor sayılmaz; başka hiçbir şey değişmez.',
        },
        apply: {
            title: 'İşaretle ve etkileri uygula',
            hint: 'Aşağıda seçtiğiniz etkiler de uygulanır.',
        },
    },
    detection: {
        title: 'İşaretler',
        hint: 'Düğme ve liste cevapları, tepkiler, medya ve abonelikten çıkışlar hiçbir zaman otomatik sayılmaz.',
    },
    signals: {
        timing: {
            title: 'Hemen gelen cevap',
            hint: 'Cevap, mesajımız iletildikten bu kadar saniye sonra geldi.',
        },
        phrase: {
            title: 'Tipik ifade',
            hint: 'Mesajda aşağıdaki listeden bir ifade geçiyor.',
        },
        repeated: {
            title: 'Aynı metin yine geldi',
            hint: 'Aynı kişi aynı metni daha önce de göndermiş (en az 20 karakter).',
        },
        not_read: {
            title: 'Mesajımız henüz okunmamış',
            hint: 'Cevap iki dakika içinde, mesajımız okunmadan geldi. Okundu bilgisini kapatan kişilerde de böyle görünür.',
        },
        from: 'En az (sn)',
        to: 'En çok (sn)',
    },
    sensitivity: {
        title: 'Kaç işaret uyuşmalı',
        hint: 'Az sayı daha çok otomatik mesaj yakalar ama gerçek müşterileri de işaretleyebilir. Önerilen: 2.',
        one: 'Tek işaretle gerçek müşteri mesajlarının işaretlenme olasılığı yüksektir.',
    },
    phrases: {
        title: 'İfadeler',
        hint: 'Düz metin yazın. Büyük/küçük harf, aksan ve noktalama önemli değildir; son sözcüğün devamı değişebilir.',
        add: 'Yeni ifade',
        addButton: 'Ekle',
        exists: 'Bu ifade listede var.',
        short: 'En az 3 harf ya da rakam yazın.',
        own: 'Sizin ifadeleriniz',
        remove: '“{phrase}” ifadesini çıkar',
        removed: '{count} çıkarıldı',
        restore: 'Geri yükle',
    },
    effects: {
        title: 'Etkiler',
        hint: 'Kişinin sonraki gerçek mesajı her zaman normal sayılır.',
        unread: {
            title: 'Okunmamış sayılmaz',
            hint: 'Yanıt bekleyenler arasında da görünmez.',
        },
        notifications: {
            title: 'Bildirim göndermez',
            hint: 'Ekipten kimseye bu mesaj için bildirim gitmez.',
        },
        campaign: {
            title: 'Kampanya cevabı sayılmaz',
            hint: 'Kampanya sonuçlarında ayrı bir sayı olarak görünür.',
        },
        automation: {
            title: 'Yapay zekâ ve otomasyon cevap vermez',
            hint: 'Bu mesaj hiçbir otomasyonu başlatmaz.',
        },
        tag: {
            title: 'Kişiye etiket ekle',
            hint: 'Bir etiket seçin ya da yazarak yenisini oluşturun. Etiket yalnız bilgi ve süzme içindir; hiçbir gönderimi engellemez.',
            noAccess: 'Etiketleri görmek için kişileri görme yetkisi gerekir.',
        },
    },
    ai: {
        title: 'Kararsız kalınca yapay zekâya sor',
        enabled: 'Kararsız kalınan mesajları yapay zekâ değerlendirsin',
        notice: 'Her soru yapay zekâ kredisi harcar ve konuşmanın son birkaç mesajı yapay zekâ sağlayıcınıza gönderilir. Yalnız bazı işaretleri olan ama eşiğe ulaşmayan mesajlar sorulur. Yapay zekâ emin değilse, cevap vermezse ya da kredi yoksa mesaj gerçek sayılır.',
        limit: 'Aylık üst sınır (mesaj)',
        used: 'Bu ay {count} mesaj soruldu.',
        unavailable:
            'Çalışma alanında yapay zekâ kapalı; açılana kadar hiçbir mesaj sorulmaz.',
        settings: 'Yapay zekâ ayarları',
        shared: 'Yapay zekâ ayarı ve aylık sınır tüm numaralar için ortaktır; “Tüm numaralar” altında değiştirilir.',
    },
    preview: {
        title: 'Önizleme',
        hint: 'Ekrandaki ayarlarla son 7 günün hangi mesajları işaretlenirdi. Kaydetmeden de çalışır ve hiçbir şeyi değiştirmez.',
        run: 'Önizle',
        result: '{checked} mesajdan {marked} tanesi işaretlenirdi.',
        undecided:
            '{count} mesajda yalnız bazı işaretler var; yapay zekâ açıksa ona sorulur.',
        truncated: 'Çok mesaj olduğu için yalnız en yenilerine bakıldı.',
        stale: 'Ayarlar değişti; güncel sonuç için yeniden önizleyin.',
        hidden: 'Mesaj metinlerini görmek için tüm konuşmaları görme yetkisi gerekir.',
        open: 'Konuşmayı aç',
    },
    recount: {
        title: 'Geçmiş kampanyaları yeniden say',
        hint: 'Son 30 günün kampanya cevaplarından otomatik olanları ayırır. Yalnız iletim saatleri bilinen kampanyalar değişir; hiçbir bildirim gitmez, hiçbir otomasyon başlamaz.',
        run: 'Yeniden say',
        confirm:
            'Kampanyaların cevap sayıları değişebilir. Bu işlem topluca geri alınamaz; tek tek mesajları sohbette düzeltebilirsiniz.',
        needsEffect: 'Önce “Kampanya cevabı sayılmaz” etkisini açıp kaydedin.',
        done: '{checked} cevaba bakıldı, {changed} tanesi otomatikti ve artık sayılmıyor.',
        unreliable:
            'İletim saatleri eksik olduğu için değiştirilmeyenler: {names}',
        more: 'Daha bakılacak cevap var; yeniden başlatın.',
    },
    chat: {
        label: 'Otomatik yanıt',
        why: 'Neden işaretlendi',
        reasons: {
            timing: 'Mesajınız iletildikten {count} sn sonra geldi',
            timingPlain: 'Mesajınız iletilir iletilmez geldi',
            phrase: '“{phrase}” ifadesi geçiyor',
            phrasePlain: 'Tipik bir otomatik mesaj ifadesi geçiyor',
            repeated: 'Bu kişi aynı metni daha önce de gönderdi',
            not_read: 'Mesajınız o sırada okunmamıştı',
            ai: 'Yapay zekâ otomatik olduğunu düşündü',
            agent: 'Ekipten biri otomatik olduğunu söyledi',
            same_text: 'Ekip, bu kişinin aynı metnini daha önce otomatik saydı',
        },
        guess: 'Bu bir tahmindir ve yanlış olabilir.',
        settings: 'Otomatik yanıt ayarları',
        markReal: 'Gerçek mesaj',
        markAutomatic: 'Otomatik yanıt olarak işaretle',
        markedReal: 'Gerçek mesaj olarak düzeltildi',
        markedAutomatic: 'Otomatik yanıt olarak işaretlendi',
    },
    campaign: '{count} kişi otomatik yanıt gönderdi; cevap sayılmadı.',
};
export default autoReplies;

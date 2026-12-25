import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Teklifler',
    description:
        'Kampanyalarınızın tanıttığı süreli teklifler. Süreli teklif şablonları WhatsApp’ta bitişe kadar geri sayar.',
    nav: {
        label: 'Şablonlar ve teklifler',
        templates: 'Şablonlar',
        offers: 'Teklifler',
    },
    new: 'Yeni teklif',
    edit: 'Teklifi düzenle',
    create: 'Teklifi oluştur',
    dialogHint:
        'Teklife bağlı kampanyalar bitişini, kuponunu ve görselini kullanır; teklif bitince durur.',
    status: 'Durum',
    statuses: {
        draft: 'Taslak',
        scheduled: 'Planlandı',
        active: 'Aktif',
        expired: 'Bitti',
    },
    fields: {
        title: 'Başlık',
        discount: 'İndirim',
        discountPlaceholder: '%25 indirim',
        coupon: 'Kupon kodu',
        starts: 'Başlangıç',
        ends: 'Bitiş',
        product: 'Ürün veya hizmet',
        description: 'Açıklama',
        image: 'Görsel (https)',
        cta: 'Teklif sayfası',
        template: 'Şablon',
    },
    noTemplate: 'Şablon yok',
    ltoTag: 'geri sayım',
    publish: 'Yayınla (başlangıç ile bitiş arasında aktif)',
    preview: 'Önizleme',
    ltoNote:
        'Süreli teklif şablonu: WhatsApp bitişe kadar geri sayımı ve kuponu gösterir. WhatsApp Web ve masaüstü, teklifin orada desteklenmediğini gösterir.',
    fallbackNote:
        'WhatsApp geri sayımını yalnızca süreli teklif şablonları gösterir. Normal bir pazarlama şablonunda teklifin görseli boş görsel başlığını doldurur; {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} ve {{offer_url}} yer tutucuları gerisini taşır.',
    empty: 'Henüz teklif yok',
    emptyHint:
        'Bir teklif oluşturup kampanyaya bağlayın; teklif bitince kampanya durur.',
    editLabel: '{title} düzenle',
    endLabel: '{title} teklifini şimdi bitir',
    deleteLabel: '{title} sil',
    deleteTitle: '{title} silinsin mi?',
    deleteBody:
        'Onu kullanan kampanyalar kendi değerlerini korur; hiçbir şey yeniden gönderilmez.',
    created: 'Teklif oluşturuldu.',
    saved: 'Teklif kaydedildi.',
    ended: 'Teklif bitirildi; onu kullanan kampanyalar duraklatıldı.',
    deleted: 'Teklif silindi.',
    approval: {
        label: 'Meta onayı',
        approved: 'Onaylandı',
        pending: 'İncelemede',
        rejected: 'Reddedildi',
        paused: 'Duraklatıldı',
        none: 'Şablon yok',
    },
    startCampaign: 'Kampanya başlat',
    startCampaignLabel: '{title} ile kampanya başlat',
    guide: {
        title: 'Yeni teklif',
        description:
            'Tek ekran: teklifi anlatın, WhatsApp önizlemesine bakın ve gönderin. Messora teklifi ve WhatsApp şablonunu birlikte oluşturur.',
        back: 'Teklifler',
        offer: 'Teklif',
        offerHint:
            'Müşterilerin geri sayımın üstünde gördüğü metin ve bitiş zamanı.',
        headline: 'Teklif başlığı',
        headlineHint:
            'Geri sayımın üstünde kalın görünür, örn. "Kış indirimi" veya "Bugün %25".',
        ends: 'Bitiş',
        endsHint:
            'WhatsApp buna kadar geri sayar; geçince kampanyalar duraklar.',
        presets: {
            tonight: 'Bu gece',
            days3: '3 gün sonra',
            week: '1 hafta sonra',
            weeks2: '2 hafta sonra',
        },
        buttons: 'Kupon ve bağlantı',
        buttonsHint:
            'Kupon "Kodu kopyala" düğmesi, bağlantı web sitesi düğmesi olur.',
        coupon: 'Kupon kodu (isteğe bağlı)',
        couponHint: 'Müşteriler tek dokunuşla kopyalar.',
        recent: 'Son kullanılanlar',
        useCode: '{code} kullan',
        url: 'Web sitesi bağlantısı',
        buttonText: 'Düğme metni',
        defaultButton: 'Web sitesini ziyaret et',
        message: 'Mesaj',
        messageHint: 'WhatsApp mesajının metni.',
        modes: {
            new: 'Yeni mesaj yaz',
            newHint: 'Messora şablonu oluşturur ve onay için Meta’ya gönderir.',
            reuse: 'Onaylı bir şablon kullan',
            reuseHint: 'İnceleme gerekmez: hemen kampanya başlatın.',
        },
        template: 'Onaylı şablon',
        image: 'Görsel (isteğe bağlı)',
        imageHint: 'Mesajın en üstünde görünür.',
        removeImage: 'Görseli kaldır',
        body: 'Mesaj metni',
        defaultBody:
            'Güzel haber! Teklifimiz kısa bir süre için geçerli. Geri sayım bitmeden ödemede aşağıdaki kodu kullanın.',
        bodyHint:
            'Müşteriye göre dolan bir değer (örneğin adı) için {{1}} ekleyin ve bir örnek verin.',
        example: '{{{n}}} için örnek',
        advanced: 'Gelişmiş seçenekler',
        advancedHint: 'Şablon adı, dil, başlangıç zamanı, etiketler ve taslak.',
        account: 'WhatsApp hesabı',
        name: 'Şablon adı',
        namePlaceholder: 'Başlıktan oluşturulur: {name}',
        language: 'Şablon dili',
        starts: 'Başlangıç',
        textHeader: 'Görsel yerine metin başlık',
        headerText: 'Başlık metni',
        draft: 'Taslak olarak kaydet (henüz etkin değil)',
        fromBuilder:
            'Teklif mi hazırlıyorsunuz? Teklif ekranı teklifi ve bu şablonu kupon ve bitiş tarihiyle birlikte oluşturur.',
        openGuide: 'Teklif ekranını aç',
        builder:
            'Başka düğmeler veya karusel mi gerekiyor? Tam şablon oluşturucuyu açın.',
        preview: 'WhatsApp önizlemesi',
        previewHint:
            'Siz yazdıkça güncellenir. Geri sayım mesaj ulaştığında başlar.',
        category: 'Pazarlama şablonu · süreli teklif',
        submit: 'Onaya gönder',
        create: 'Teklif oluştur',
        confirmTitle: 'Şablon Meta’ya gönderilsin mi?',
        confirmBody:
            'Meta yeni şablonları genellikle 30 dakika içinde, en geç 48 saatte inceler. Teklif şimdi kaydedilir; şablon onaylanır onaylanmaz kampanya başlatabilirsiniz.',
        confirm: 'Gönder',
        fix: 'İşaretli alanları kontrol edin.',
        done: {
            title: 'Teklif oluşturuldu',
            pending:
                'Şablon Meta’da inceleniyor (genellikle 30 dakika ile 48 saat). Onaylanınca kampanyalarda kullanılabilir.',
            approved: 'Şablon onaylı: şimdi kampanya başlatabilirsiniz.',
            rejected: 'Meta şablonu reddetti: {reason}',
            rejectedNoReason: 'Meta şablonu reddetti.',
            check: 'Durumu yeniden kontrol et',
            startDisabled: 'Meta şablonu onaylayınca kullanılabilir.',
            another: 'Başka bir teklif oluştur',
            list: 'Tekliflere git',
        },
        problems: {
            title: 'Teklife bir başlık verin.',
            titleLong:
                'En fazla 16 karakter (WhatsApp’ın teklif başlığı sınırı).',
            ends: 'Teklif gelecekte ve başladıktan sonra bitmeli.',
            couponLong: 'Süreli teklifte en fazla 15 karakter.',
            url: 'Tam bir web adresi girin (https://…).',
            body: 'Mesajı yazın.',
            bodyLong: 'En fazla 600 karakter.',
            bodyEdges:
                'Metin bir değişkenle başlayamaz ya da bitemez; önüne ve arkasına metin yazın.',
            example: 'Bir örnek verin: Meta mesajı bununla inceler.',
            button: 'Düğme metni gerekli (en fazla 25 karakter).',
            image: 'Bir görsel seçin veya görsel başlığı kaldırın.',
            headerText:
                'Başlık metni gerekli (en fazla 60 karakter, değişken yok).',
            template: 'Bir şablon seçin.',
            account: 'WhatsApp hesabını seçin.',
        },
    },
    campaign: {
        label: 'Teklif',
        none: 'Teklif yok',
        hint: 'Bağlı teklif geri sayım bitişini, kuponu ve görseli doldurur; bitince kampanyayı duraklatır.',
        ended: 'Bu teklif bitti; kampanya bu teklifle başlatılamaz.',
    },
};
export default offers;

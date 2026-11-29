import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Teklifler',
    description:
        'Kampanyalarınızın tanıttığı süreli teklifler. Süreli teklif şablonları WhatsApp’ta bitişe geri sayar.',
    new: 'Yeni teklif',
    edit: 'Teklifi düzenle',
    create: 'Teklif oluştur',
    save: 'Teklifi kaydet',
    statuses: {
        draft: 'Taslak',
        scheduled: 'Planlandı',
        active: 'Etkin',
        expired: 'Bitti',
    },
    fields: {
        title: 'Başlık',
        discount: 'İndirim',
        discountPlaceholder: '%25 indirim',
        coupon: 'Kupon kodu',
        couponHint: 'Süreli teklif şablonlarında en fazla 15 karakter.',
        starts: 'Başlangıç',
        ends: 'Bitiş',
        product: 'Ürün ya da hizmet',
        description: 'Açıklama',
        image: 'Görsel',
        imageUrl: 'Görsel adresi (https)',
        cta: 'Teklif sayfası',
        template: 'Şablon',
    },
    chooseImage: 'Kütüphaneden seçin',
    removeImage: 'Görseli kaldır',
    libraryImage: 'Kütüphane görseli',
    noTemplate: 'Şablon yok',
    chooseTemplate: 'Şablon seçin',
    publish: 'Yayınla (başlangıç ile bitiş arasında etkin)',
    dialogHint:
        'Teklife bağlı kampanyalar bitişi, kuponu ve görseli tekliften alır; teklif bitince dururlar.',
    fallbackNote:
        'WhatsApp’ın geri sayımını yalnızca süreli teklif şablonları gösterir. Normal bir pazarlama şablonunda teklifin görseli boş görsel başlığını doldurur.',
    stepper: {
        minusDay: '1 gün önce',
        plusDay: '1 gün sonra',
        minusHour: '1 saat önce',
        plusHour: '1 saat sonra',
    },
    problems: {
        title: 'Teklife bir başlık verin.',
        ends: 'Bitiş başlangıçtan sonra olmalı.',
    },
    empty: 'Henüz teklif yok',
    emptyHint:
        'Bir teklif oluşturun, bir kampanyaya bağlayın; teklif bitince kampanya durur.',
    selectTitle: 'Görmek için bir teklif seçin.',
    period: '{start} – {end}',
    created: 'Teklif oluşturuldu.',
    saved: 'Teklif kaydedildi.',
    end: 'Şimdi bitir',
    endTitle: '{title} şimdi bitirilsin mi?',
    endBody: 'Teklifi kullanan kampanyalar duraklatılır.',
    ended: 'Teklif bitti; onu kullanan kampanyalar duraklatıldı.',
    delete: 'Sil',
    deleteTitle: '{title} silinsin mi?',
    deleteBody:
        'Teklifi kullanan kampanyalar kendi değerlerini korur; hiçbir şey yeniden gönderilmez.',
    deleted: 'Teklif silindi.',
    send: {
        action: 'Bir görüşmede gönder',
        title: '{title} gönder',
        searchLabel: 'Görüşmelerde ara',
        searchPlaceholder: 'Ad ya da telefon',
        hint: 'Açık görüşmeler. 24 saatlik pencere içinde teklif mesaj olarak gider; pencere kapalıysa görüşme şablonuyla açılır.',
        windowOpen: 'Pencere açık',
        windowClosed: 'Pencere kapalı',
        sent: 'Teklif {name} kişisine gönderildi.',
        noTemplate:
            'Pencere kapalı ve teklifin şablonu yok. Göndermek için bir şablon bağlayın.',
        openTemplate: 'Pencere kapalı: teklifin şablonunu oradan gönderin.',
        empty: 'Açık görüşme yok',
        notActive: 'Yalnızca etkin teklifler gönderilebilir.',
    },
};
export default offers;

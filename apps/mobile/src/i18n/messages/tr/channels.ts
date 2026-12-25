import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Telefon numaraları',
    refresh: 'Yenile',
    readOnly:
        'Numaralar ve WhatsApp hesapları web panelinden bağlanır ve değiştirilir.',
    empty: 'Henüz bağlı bir WhatsApp numarası yok.',
    other: 'Diğer numaralar',
    default: 'Varsayılan',
    quality: {
        label: 'Kalite',
        GREEN: 'Yüksek',
        YELLOW: 'Orta',
        RED: 'Düşük',
        UNKNOWN: 'Bilinmiyor',
        hint: {
            YELLOW: 'Son dönemde bazı müşteriler bu numarayı engelledi ya da bildirdi. Daha fazla düşmemesi için daha az ve daha isabetli mesaj gönderin.',
            RED: 'Son dönemde birçok müşteri bu numarayı engelledi ya da bildirdi. Meta, mesaj sınırının artmasını durdurabilir ya da numarayı kısıtlayabilir; pazarlama gönderimlerine bir süre ara verin.',
        },
    },
    limit: 'Mesaj limiti',
    limitValue: '24 saatte {tier} müşteri',
    unlimited: 'Sınırsız',
    unknown: 'Bilinmiyor',
    limitAssumed:
        'Meta mesajlaşma limitini henüz bildirmedi. Bildirene kadar kampanyalar günde en fazla {count} kişiye gider.',
    throughput: 'Hız',
    throughputValue: '{mps} mesaj/sn',
    nameStatus: {
        PENDING_REVIEW: 'Görünen ad incelemede',
        DECLINED: 'Görünen ad reddedildi',
        EXPIRED: 'Görünen adın süresi doldu',
    },
    newNameStatus: {
        PENDING_REVIEW: 'Yeni ad incelemede',
        DECLINED: 'Yeni ad reddedildi',
    },
    nameProblem: {
        pending_review:
            'Meta numaranın görünen adını hâlâ inceliyor. Onaylanana kadar mesajların çoğunu reddeder; bu kampanya için bekleyin. Durum WhatsApp Manager’da Hesap araçları, Telefon numaraları altındadır.',
        declined:
            'Meta numaranın görünen adını reddetti ve mesajlarını kabul etmiyor. Adı WhatsApp Manager’da Hesap araçları, Telefon numaraları altında değiştirin.',
        expired:
            'Numaranın görünen ad onayının süresi doldu ve Meta mesajlarını kabul etmiyor. Adı WhatsApp Manager’da Hesap araçları, Telefon numaraları altında yeniden gönderin.',
    },
    checked: 'Kontrol: {when}',
    account: {
        reconnectOnWeb:
            'Yeniden bağlamak için bilgisayarınızda Messora’nın web panelini açın: Ayarlar › Kanallar.',
        disconnected: {
            partner_removed:
                'Bağlantı, WhatsApp Business uygulamasından ya da Business Manager’dan kaldırılmış.',
            app_uninstalled:
                'Messora uygulaması WhatsApp Business hesabından kaldırılmış.',
            offboarded:
                'WhatsApp bu numaranın bağlantısını sonlandırmış. WhatsApp Business uygulaması uzun süre açılmadığında ya da başka bir telefona taşındığında olabilir.',
            token_lost: 'Meta, hesabın erişim iznini artık kabul etmiyor.',
        },
        status: {
            active: 'Etkin',
            error: 'Hatalı',
            disabled: 'Devre dışı',
            disconnected: 'Bağlantı kesik',
        },
        method: {
            own_app: 'Kendi Meta uygulaması',
            tech_provider: 'Messora üzerinden',
        },
        synced: 'Eşitlendi: {when}',
        never: 'Henüz eşitlenmedi',
        tokenExpires: 'Erişim anahtarının süresi {when} doluyor',
        tokenNever: 'Erişim anahtarının süresi dolmaz',
    },
    meta: {
        says: 'Meta’nın mesajı: {text}',
        code: 'Kod {code}',
    },
};
export default channels;

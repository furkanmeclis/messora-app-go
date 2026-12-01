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
    },
    limit: 'Mesaj limiti',
    limitValue: '24 saatte {tier} müşteri',
    unlimited: 'Sınırsız',
    unknown: 'Bilinmiyor',
    throughput: 'Hız',
    throughputValue: '{mps} mesaj/sn',
    checked: 'Kontrol: {when}',
    account: {
        status: {
            active: 'Etkin',
            error: 'Hatalı',
            disabled: 'Devre dışı',
        },
        method: {
            own_app: 'Kendi Meta uygulaması',
            tech_provider: 'Messora üzerinden',
        },
        synced: 'Eşitlendi: {when}',
        never: 'Henüz eşitlenmedi',
        tokenExpires: 'Erişim anahtarının süresi {when} doluyor',
        tokenNever: 'Erişim anahtarının süresi dolmaz',
        waba: 'WhatsApp Business hesabı {id}',
    },
};
export default channels;

import type { Messages } from '../en';

/** The dashboards of the platform admin panel: home and revenue. */
const dashboard: Messages['dashboard'] = {
    period: {
        label: 'Dönem',
        custom: 'Günleri seçin',
        compare: 'Önceki dönemle karşılaştır',
        before: 'Önceki dönem: {range}',
        presets: {
            today: 'Bugün',
            '7d': 'Son 7 gün',
            '30d': 'Son 30 gün',
            '90d': 'Son 90 gün',
            month: 'Bu ay',
            'last-month': 'Geçen ay',
            year: 'Bu yıl',
        },
    },
    before: 'Önceki: {value}',
    noBefore: 'Önceki dönemde yok',
    failed: 'Bu bilgiler okunamadı. Yeniden denemek için sayfayı yenileyin.',
    more: '{count} iş daha',
    total: 'Toplam',
    companies: 'firma',
    noCompanies: 'Henüz firma yok',
    trend: {
        title: 'Gidişat',
        now: 'Bu dönem',
        before: 'Önceki dönem',
        weekly: 'Her nokta yedi günün toplamıdır.',
    },
    currency: { USD: 'USD', TRY: 'TL' },
    revenueIn: {
        USD: 'Tahsilat (USD)',
        TRY: 'Tahsilat (TL)',
    },
    refundedIn: {
        USD: 'Karta iade (USD)',
        TRY: 'Karta iade (TL)',
    },
    topMessages: 'En çok mesajlaşan firmalar',
    topPayers: 'En çok ödeyen firmalar',
    revenueTrend: 'Tahsilatın gidişatı',
    kinds: 'Ne için ödendi',
    payments: 'Ödeme sayısı',
    paymentCount: '{count} ödeme',
    fromCompanies: '{count} firmadan',
    sources: {
        title: 'Nasıl ödendi',
        card: 'Kart',
        transfer: 'Havale/EFT',
    },
    now: {
        title: 'Şu anki durum',
        hint: 'Bu bilgiler seçilen döneme bağlı değildir.',
    },
};

export default dashboard;

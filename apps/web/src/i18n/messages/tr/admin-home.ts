import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    description: 'Bugün ne bekliyor, işler nasıl gidiyor.',
    attention: {
        title: 'Sizi bekleyenler',
        empty: 'Bekleyen iş yok',
        emptyHint:
            'Ödemeler, destek talepleri, hatalar ve başvurular burada görünür.',
        level: {
            critical: 'Acil',
            warning: 'Önemli',
            info: 'Sırada',
        },
        kind: {
            failed_cards: 'Başarısız kart ödemeleri',
            overdue_tickets: 'Yanıt süresi geçen destek talepleri',
            errors: 'Açık hatalar',
            failed_data_requests: 'Tamamlanamayan veri talepleri',
            read_only: 'Salt okunur firmalar (ödeme yok)',
            past_due: 'Ödemesi geciken firmalar',
            overdue_proformas: 'Vadesi geçen proformalar',
            data_requests: 'Onay bekleyen veri talepleri',
            unmatched_transfers: 'Eşleşmeyen havaleler',
            failed_onboardings: 'Başarısız numara bağlantıları',
            open_tickets: 'Açık destek talepleri',
            plan_requests: 'Plan değişikliği talepleri',
            provider_applications: 'Sağlayıcı başvuruları',
            pending_invoices: 'Kesilecek faturalar',
            trials_ending: '7 gün içinde biten denemeler',
            feedback: 'Okunmamış geri bildirimler',
        },
        nextDue: 'İlki: {time}',
        lastSeen: 'Son görülme: {time}',
    },
    business: {
        title: 'Son {count} gün',
        revenue: 'Tahsilat',
        signups: 'Yeni firmalar',
        messages: 'Mesajlar',
        companies: 'Mesajlaşan firmalar',
        perDay: {
            revenue: 'Günlük tahsilat',
            signups: 'Günlük yeni firma',
            messages: 'Günlük mesajlar',
        },
        inbound: 'Gelen',
        outbound: 'Giden',
        failed: 'İletilemeyen',
        failedNote: 'İletilemeyen: {count}',
        of: 'Toplam firma: {count}',
        empty: {
            revenue: 'Bu dönemde tahsilat yok',
            signups: 'Bu dönemde yeni firma yok',
            messages: 'Bu dönemde mesaj yok',
        },
        emptyHint: 'İlk kayıtla birlikte grafik burada çizilir.',
        counted: 'Mesajlar 15 dakikada bir sayılır.',
    },
    companies: {
        title: 'Firmalar',
        total: 'Toplam',
        mrr: 'Aylık yinelenen gelir',
        suspended: 'Askıda',
        users: 'Hesaplar',
        sessions: 'Açık destek oturumları',
    },
    system: {
        title: 'Sistem',
        ok: 'Her şey çalışıyor',
        problem: 'Sorun var: {names}',
        unknown: 'Sistem durumu okunamadı',
        failedJobs: 'Başarısız işler: {count}',
        version: 'Sürüm {version}',
    },
    recent: {
        title: 'Son olaylar',
        empty: 'Henüz olay yok',
        kind: {
            company_created: 'Yeni firma',
            payment: 'Ödeme alındı',
            card_failed: 'Kart ödemesi başarısız',
            ticket: 'Destek talebi',
            plan_request: 'Plan değişikliği talebi',
            data_request: 'Veri talebi',
            provider_application: 'Sağlayıcı başvurusu',
            number_connected: 'Numara bağlandı',
        },
    },
};

export default adminHome;

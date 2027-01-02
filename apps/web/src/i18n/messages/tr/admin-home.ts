import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} iş sizi bekliyor',
        calm: 'Sizi bekleyen bir iş yok',
    },
    attention: {
        emptyHint:
            'Ödemeler, destek talepleri, hatalar ve başvurular burada görünür.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Başarısız kart ödemeleri',
            overdue_tickets: 'Yanıt süresi geçen destek talepleri',
            errors: 'Açık hatalar',
            failed_data_requests: 'Tamamlanamayan veri talepleri',
            workspace_deletions: 'Silinme zamanı gelen çalışma alanları',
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
            feedback_answers: 'Okunmamış form yanıtları',
            feedback_to_remove: 'Siteden kaldırılacak yayın metinleri',
            my_tickets: 'Size atanan açık destek talepleri',
            mobile_errors: 'Açık mobil uygulama hataları',
        },
        nextDue: 'İlki: {time}',
        lastSeen: 'Son görülme: {time}',
    },
    actions: {
        tickets: 'Taleplere git',
        errors: 'Hatalara git',
        payments: 'Ödemelere git',
        subscriptions: 'Aboneliklere git',
        review: 'İncele',
    },
    figures: {
        signups: 'Yeni firmalar',
        messages: 'Mesajlar',
        companies: 'Mesajlaşan firmalar',
    },
    daily: {
        failed: 'İletilemeyen',
        empty: {
            revenue: 'Bu dönemde tahsilat yok',
            messages: 'Bu dönemde mesaj yok',
            signups: 'Bu dönemde yeni firma yok',
        },
        counted: 'Mesajlar 15 dakikada bir sayılır.',
    },
    business: {
        inbound: 'Gelen',
        outbound: 'Giden',
        failed: 'İletilemeyen',
    },
    setup: {
        title: 'Kurulum henüz tamamlanmadı',
        ai_key: {
            title: 'Varsayılan Ora anahtarı eksik',
            hint: 'Anahtar girilene kadar hiçbir firmada Ora çalışmaz.',
        },
        alert_recipients: {
            title: 'Uyarı alıcısı yok',
            hint: 'Bir sorun olduğunda kimseye e-posta gitmez.',
        },
        backup_check: {
            title: 'Yedekleme denetlenmiyor',
            hint: 'Son yedeğin ne zaman alındığı bilinmiyor.',
        },
        backup_overdue: {
            title: 'Yedekleme gecikti',
            hint: 'Son yedek olması gerekenden eski.',
        },
        company_details: {
            title: 'Şirket bilgileri eksik',
            hint: 'Proformalarda satıcı bilgileri eksik görünür.',
        },
    },
    system: {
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

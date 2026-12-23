import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Talepler',
    empty: 'Talep yok',
    emptyBody: 'Departmanlarınızın talepleri burada görünür.',
    number: '#{number}',
    unassigned: 'Atanmamış',
    statuses: {
        open: 'Açık',
        waiting_customer: 'Müşteri bekleniyor',
        waiting_internal: 'İçeride bekliyor',
        resolved: 'Çözüldü',
        closed: 'Kapatıldı',
    },
    priorities: {
        low: 'Düşük',
        normal: 'Normal',
        high: 'Yüksek',
        urgent: 'Acil',
    },
    changeStatus: 'Durumu değiştir',
    statusChanged: 'Durum değiştirildi.',
    write: 'Müşteriye yaz',
    writePlaceholder: 'Mesaj',
    send: 'Gönder',
    sent: 'Müşteriye gönderildi.',
    windowClosed: '24 saatlik pencere kapalı: onaylı bir şablon gönderin.',
    chooseTemplate: 'Şablon seçin',
    openConversation: 'Konuşmayı aç',
    notes: 'Notlar',
    addNote: 'Not ekle',
    noteAdded: 'Not eklendi.',
    sla: {
        due: 'Son: {time}',
        breached: 'SLA aşıldı',
        paused: 'SLA duraklatıldı',
        met: 'SLA karşılandı',
    },
    window: {
        open: 'Pencere açık',
        closed: 'Pencere kapalı',
    },
    approvals: {
        title: 'Şablon isteklerim',
        pending: 'Onay bekliyor',
        approved: 'Onaylandı',
        rejected: 'Reddedildi',
        cancelled: 'İptal edildi',
        expired: 'Süresi doldu',
        reason: 'Gerekçe: {reason}',
        decideOnWeb: 'İstekler web panelinde karara bağlanır.',
    },
};

export default tickets;

import type { Messages } from '../en';

const sla: Messages['sla'] = {
    title: 'SLA',
    policies: 'Hizmet hedefleri',
    policiesHint: 'Çalışma saatleri içinde dakika. Boş: hedef yok.',
    conversations: 'Konuşmalar ve her öncelik',
    firstResponse: 'İlk yanıt',
    nextResponse: 'Sonraki yanıt',
    resolution: 'Çözüm',
    warnBefore: 'Önce uyar',
    addPriority: 'Öncelik ekle',
    saved: 'Hedefler kaydedildi.',
    report: 'İhlaller',
    reportHint: 'Son 30 günün ihlalleri, güne ve üyeye göre.',
    noBreaches: 'İhlal yok.',
    day: 'Gün',
    member: 'Üye',
    breaches: 'İhlaller',
    due: '{kind} {due}',
    breached: '{kind} ihlal edildi',
    paused: '{kind} duraklatıldı',
    window: 'Pencere {when} kapanır',
    windowClosed: 'Pencere kapalı',
    open: 'SLA hedefleri',
};
export default sla;

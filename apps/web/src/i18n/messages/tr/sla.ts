import type { Messages } from '../en';

const sla: Messages['sla'] = {
    title: 'Hizmet hedefleri',
    policies: 'Hedefler',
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
    open: 'Hizmet hedefleri',
    whoIsTold:
        'Hedef dolmadan önce konuşmanın ya da talebin sorumlusuna, beş dakika sonra departman liderlerine haber verilir. Hedef aşılınca ikisine de bildirilir; sorumlu yoksa yalnızca liderlere. Hedefler, siz belirledikten sonra gelen mesaj ve talepler için sayılır.',
};
export default sla;

import type { Messages } from '../en';

const approvals: Messages['approvals'] = {
    title: 'Onaylar',
    description:
        'Yönetici ve liderlerin oluşturduğu şablonlar, sahip ya da yönetici onaylayana kadar burada bekler.',
    pending: 'Bekleyen',
    decided: 'Karara bağlanan',
    empty: 'Burada bir şey yok.',
    approve: 'Onayla',
    reject: 'Reddet',
    reason: 'Gerekçe (talep edene gösterilir)',
    approved: 'Onaylandı: şablon Meta’ya gönderildi.',
    rejected: 'Reddedildi.',
    awaiting: 'Onaya gönderildi: bir sahip ya da yönetici karar verecek.',
    requestedBy: '{name}, {when} istedi',
    statuses: {
        pending: 'Bekliyor',
        approved: 'Onaylandı',
        rejected: 'Reddedildi',
        cancelled: 'İptal edildi',
        failed: 'Başarısız',
    },
    always: 'Her zaman izin ver',
    alwaysHint: 'Bu kişiler ve roller onay beklemeden şablon oluşturur.',
    addPerson: 'Kişi ekle',
    addRole: 'Rol ekle',
    remove: 'Kaldır',
    mine: 'Taleplerim',
    templateDepartments: 'Departmanlar',
    templateDepartmentsHint:
        'Departmanlar modunda üyeler yalnızca departmanlarına açılan şablonları görür.',
    templateDepartmentsSaved: 'Departmanlar kaydedildi.',
    replyDepartment: 'Yanıtlar şuraya gider',
    replyDepartmentNone: 'Her zamanki yönlendirme',
    replyWindow: 'Süre (saat)',
};
export default approvals;

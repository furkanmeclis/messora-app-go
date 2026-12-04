import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Denetim kaydı',
    description:
        'Güvenlikle ilgili her işlem, en yenisi önce. Kayıtlar değiştirilemez ve silinemez.',
    entry: 'Denetim kaydı',
    actionFilter: 'İşlem',
    actionPlaceholder: 'ör. user.login ya da campaign.',
    everyone: 'Herkes',
    filteredBy: 'Yalnızca {action}',
    clearFilter: 'Filtreyi temizle',
    filterBy: 'Yalnızca bu işlemi göster',
    filterActor: 'Yalnızca bu kişiyi göster',
    empty: 'Kayıt yok.',
    system: 'Sistem',
    unknown: 'Bilinmiyor',
    apiKey: 'API anahtarı',
    assistant: 'AI asistan',
    when: 'Zaman',
    who: 'Kim',
    action: 'İşlem',
    entity: 'Öğe',
    ip: 'IP adresi',
    request: 'İstek',
    changes: 'Değişiklikler',
};
export default audit;

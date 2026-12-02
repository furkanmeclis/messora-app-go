import type { Messages } from '../en';

const search: Messages['search'] = {
    title: 'Arama',
    label: 'Çalışma alanında ara',
    placeholder: 'Kişiler, konuşmalar, mesajlar…',
    clear: 'Aramayı temizle',
    hintTitle: 'Her şeyi bulun',
    hintBody:
        'Kişilerde, konuşmalarda, mesajlarda, şablonlarda, tekliflerde ve daha fazlasında arayın.',
    minChars: 'En az {count} karakter yazın.',
    searching: 'Aranıyor…',
    recent: 'Son aramalar',
    clearRecent: 'Temizle',
    removeRecent: '{query} son aramalardan kaldırılsın',
    noResults: '“{query}” için bir şey bulunamadı',
    noResultsBody: 'Yazımı kontrol edin ya da daha az kelime deneyin.',
    offlineTitle: 'Arama için bağlantı gerekiyor',
    offlineBody: 'Çevrimdışısınız. Son aramalarınız burada duruyor.',
    quickActions: 'Hızlı işlemler',
    locked: 'Çalışma alanınızın planında yok',
    results: '{count} sonuç|{count} sonuç',
    showing: '{shown} / {total}',
    openWeb: 'Web panelinde açılır',
    actions: {
        message: 'Mesaj gönder',
        profile: 'Profil',
        web: 'Web panelinde aç',
    },
    groups: {
        contacts: 'Kişiler',
        conversations: 'Konuşmalar',
        messages: 'Mesajlar',
        campaigns: 'Kampanyalar',
        templates: 'Şablonlar',
        automations: 'Otomasyonlar',
        offers: 'Teklifler',
        ai_profiles: 'AI ajanları',
        webhooks: 'Webhook’lar',
        users: 'Ekip',
        library: 'Medya kütüphanesi',
    },
};
export default search;

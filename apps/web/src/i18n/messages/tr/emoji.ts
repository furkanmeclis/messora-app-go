import type { Messages } from '../en';

const emoji: Messages['emoji'] = {
    picker: 'Emoji seçici',
    open: 'Emoji',
    more: 'Daha fazla emoji',
    search: 'Emoji ara',
    loading: 'Emojiler yükleniyor…',
    empty: '“{search}” için emoji bulunamadı',
    recent: 'Son kullanılanlar',
    skinTone: 'Ten rengi',
    skinTones: {
        none: 'Varsayılan',
        light: 'Açık',
        'medium-light': 'Orta açık',
        medium: 'Orta',
        'medium-dark': 'Orta koyu',
        dark: 'Koyu',
    },
    categories: {
        'smileys-emotion': 'Yüz ifadeleri ve duygular',
        'people-body': 'İnsanlar ve vücut',
        'animals-nature': 'Hayvanlar ve doğa',
        'food-drink': 'Yiyecek ve içecek',
        'travel-places': 'Seyahat ve yerler',
        activities: 'Etkinlikler',
        objects: 'Nesneler',
        symbols: 'Semboller',
        flags: 'Bayraklar',
    },
};

export default emoji;

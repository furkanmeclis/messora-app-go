import type { Messages } from '../en';

const emoji: Messages['emoji'] = {
    picker: 'Emoji-Auswahl',
    open: 'Emoji',
    more: 'Weitere Emojis',
    search: 'Emojis suchen',
    loading: 'Emojis werden geladen…',
    empty: 'Kein Emoji für „{search}“ gefunden',
    recent: 'Zuletzt verwendet',
    skinTone: 'Hautfarbe',
    skinTones: {
        none: 'Standard',
        light: 'Hell',
        'medium-light': 'Mittelhell',
        medium: 'Mittel',
        'medium-dark': 'Mitteldunkel',
        dark: 'Dunkel',
    },
    categories: {
        'smileys-emotion': 'Smileys & Emotionen',
        'people-body': 'Menschen & Körper',
        'animals-nature': 'Tiere & Natur',
        'food-drink': 'Essen & Trinken',
        'travel-places': 'Reisen & Orte',
        activities: 'Aktivitäten',
        objects: 'Objekte',
        symbols: 'Symbole',
        flags: 'Flaggen',
    },
};

export default emoji;

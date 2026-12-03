import type { Messages } from '../en';

const emoji: Messages['emoji'] = {
    picker: 'Selettore emoji',
    open: 'Emoji',
    more: 'Altre emoji',
    search: 'Cerca emoji',
    loading: 'Caricamento emoji…',
    empty: 'Nessuna emoji trovata per “{search}”',
    recent: 'Usate di recente',
    skinTone: 'Tonalità della pelle',
    skinTones: {
        none: 'Predefinita',
        light: 'Chiara',
        'medium-light': 'Medio-chiara',
        medium: 'Media',
        'medium-dark': 'Medio-scura',
        dark: 'Scura',
    },
    categories: {
        'smileys-emotion': 'Faccine ed emozioni',
        'people-body': 'Persone e corpo',
        'animals-nature': 'Animali e natura',
        'food-drink': 'Cibo e bevande',
        'travel-places': 'Viaggi e luoghi',
        activities: 'Attività',
        objects: 'Oggetti',
        symbols: 'Simboli',
        flags: 'Bandiere',
    },
};

export default emoji;

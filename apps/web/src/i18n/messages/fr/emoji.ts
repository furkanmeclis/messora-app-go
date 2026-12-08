import type { Messages } from '../en';

const emoji: Messages['emoji'] = {
    picker: 'Sélecteur d’emojis',
    open: 'Emoji',
    more: 'Plus d’emojis',
    search: 'Rechercher des emojis',
    loading: 'Chargement des emojis…',
    empty: 'Aucun emoji trouvé pour « {search} »',
    recent: 'Utilisés récemment',
    skinTone: 'Teint',
    skinTones: {
        none: 'Par défaut',
        light: 'Clair',
        'medium-light': 'Moyennement clair',
        medium: 'Moyen',
        'medium-dark': 'Moyennement foncé',
        dark: 'Foncé',
    },
    categories: {
        'smileys-emotion': 'Smileys et émotions',
        'people-body': 'Personnes et corps',
        'animals-nature': 'Animaux et nature',
        'food-drink': 'Nourriture et boissons',
        'travel-places': 'Voyages et lieux',
        activities: 'Activités',
        objects: 'Objets',
        symbols: 'Symboles',
        flags: 'Drapeaux',
    },
};

export default emoji;

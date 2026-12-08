import type { Messages } from '../en';

const emoji: Messages['emoji'] = {
    picker: 'Selector de emojis',
    open: 'Emoji',
    more: 'Más emojis',
    search: 'Buscar emojis',
    loading: 'Cargando emojis…',
    empty: 'No se ha encontrado ningún emoji para «{search}»',
    recent: 'Usados recientemente',
    skinTone: 'Tono de piel',
    skinTones: {
        none: 'Predeterminado',
        light: 'Claro',
        'medium-light': 'Medio claro',
        medium: 'Medio',
        'medium-dark': 'Medio oscuro',
        dark: 'Oscuro',
    },
    categories: {
        'smileys-emotion': 'Caras y emociones',
        'people-body': 'Personas y cuerpo',
        'animals-nature': 'Animales y naturaleza',
        'food-drink': 'Comida y bebida',
        'travel-places': 'Viajes y lugares',
        activities: 'Actividades',
        objects: 'Objetos',
        symbols: 'Símbolos',
        flags: 'Banderas',
    },
};

export default emoji;

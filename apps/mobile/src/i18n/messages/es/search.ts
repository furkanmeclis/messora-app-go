import type { Messages } from '../en';

const search: Messages['search'] = {
    title: 'Buscar',
    label: 'Buscar en el espacio de trabajo',
    placeholder: 'Personas, conversaciones, mensajes…',
    clear: 'Borrar la búsqueda',
    hintTitle: 'Encuentre lo que necesite',
    hintBody:
        'Busque contactos, conversaciones, mensajes, plantillas, ofertas y más.',
    minChars: 'Escriba al menos {count} caracteres.',
    searching: 'Buscando…',
    recent: 'Búsquedas recientes',
    clearRecent: 'Borrar',
    removeRecent: 'Quitar {query} de las búsquedas recientes',
    noResults: 'No se ha encontrado nada para «{query}»',
    noResultsBody: 'Revise la ortografía o pruebe con menos palabras.',
    offlineTitle: 'La búsqueda necesita conexión',
    offlineBody:
        'Está sin conexión. Las búsquedas recientes se quedan aquí para más tarde.',
    quickActions: 'Acciones rápidas',
    locked: 'No incluido en el plan de su espacio de trabajo',
    results: '{count} resultado|{count} resultados',
    showing: '{shown} de {total}',
    openWeb: 'Se abre en el panel web',
    actions: {
        message: 'Mensaje',
        profile: 'Perfil',
        web: 'Abrir en el panel web',
    },
    groups: {
        contacts: 'Contactos',
        conversations: 'Conversaciones',
        messages: 'Mensajes',
        campaigns: 'Campañas',
        templates: 'Plantillas',
        automations: 'Automatizaciones',
        offers: 'Ofertas',
        ai_profiles: 'Agentes de IA',
        webhooks: 'Webhooks',
        users: 'Equipo',
        library: 'Biblioteca multimedia',
    },
};
export default search;

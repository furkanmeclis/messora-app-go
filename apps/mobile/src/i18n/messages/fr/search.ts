import type { Messages } from '../en';
const search: Messages['search'] = {
    title: 'Recherche',
    label: 'Rechercher dans l’espace de travail',
    placeholder: 'Personnes, conversations, messages…',
    clear: 'Effacer la recherche',
    hintTitle: 'Trouvez tout',
    hintBody:
        'Recherchez des contacts, conversations, messages, modèles, offres et plus encore.',
    minChars: 'Saisissez au moins {count} caractères.',
    searching: 'Recherche…',
    recent: 'Recherches récentes',
    clearRecent: 'Effacer',
    removeRecent: 'Retirer {query} des recherches récentes',
    noResults: 'Aucun résultat pour « {query} »',
    noResultsBody: 'Vérifiez l’orthographe ou essayez avec moins de mots.',
    offlineTitle: 'La recherche nécessite une connexion',
    offlineBody:
        'Vous êtes hors ligne. Vos recherches récentes restent ici pour plus tard.',
    quickActions: 'Actions rapides',
    locked: 'Non inclus dans le forfait de votre espace de travail',
    results: '{count} résultat|{count} résultats',
    showing: '{shown} sur {total}',
    openWeb: 'S’ouvre dans le panneau web',
    actions: {
        message: 'Message',
        profile: 'Profil',
        web: 'Ouvrir dans le panneau web',
    },
    groups: {
        contacts: 'Contacts',
        conversations: 'Conversations',
        messages: 'Messages',
        campaigns: 'Campagnes',
        templates: 'Modèles',
        automations: 'Automatisations',
        offers: 'Offres',
        ai_profiles: 'Agents IA',
        webhooks: 'Webhooks',
        users: 'Équipe',
        library: 'Médiathèque',
    },
};
export default search;

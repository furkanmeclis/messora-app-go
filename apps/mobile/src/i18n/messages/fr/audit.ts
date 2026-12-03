import type { Messages } from '../en';
const audit: Messages['audit'] = {
    title: 'Journal d’audit',
    description:
        'Toutes les actions liées à la sécurité, des plus récentes aux plus anciennes. Les entrées ne peuvent être ni modifiées ni supprimées.',
    actionFilter: 'Action',
    actionPlaceholder: 'ex. user.login ou campaign.',
    everyone: 'Tout le monde',
    filteredBy: 'Uniquement {action}',
    clearFilter: 'Effacer le filtre',
    filterBy: 'Afficher uniquement cette action',
    filterActor: 'Afficher uniquement cette personne',
    empty: 'Aucune entrée.',
    system: 'Système',
    unknown: 'Inconnu',
    apiKey: 'Clé API',
    assistant: 'Assistant IA',
    when: 'Quand',
    who: 'Qui',
    action: 'Action',
    entity: 'Élément',
    ip: 'Adresse IP',
    request: 'Requête',
    changes: 'Modifications',
    noChanges: 'Aucun détail enregistré.',
};
export default audit;

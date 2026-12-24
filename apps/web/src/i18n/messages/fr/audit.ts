import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Journal d’audit',
    description:
        'Toutes les actions liées à la sécurité, des plus récentes aux plus anciennes. Les entrées ne peuvent être ni modifiées ni supprimées.',
    filteredBy: 'Filtré par',
    clearFilter: 'Effacer le filtre',
    filterBy: 'Afficher uniquement « {action} »',
    columns: {
        when: 'Date',
        who: 'Auteur',
        action: 'Action',
        details: 'Détails',
    },
    support: {
        title: 'Accès du support Messora',
        description:
            'Les fois où le support Messora a ouvert cet espace de travail, toujours pour une durée limitée et avec un motif.',
        when: 'Date',
        who: 'Auteur',
        reason: 'Motif',
        access: 'Accès',
        active: 'En cours',
    },
    detail: {
        open: 'Ouvrir les détails',
        changes: 'Ce qui a changé',
        noChanges: 'Cette entrée n’a pas d’autres détails.',
        before: 'Avant',
        after: 'Après',
        ip: 'Adresse IP',
        record: 'Élément',
        request: 'ID de requête',
        filter: 'Afficher uniquement cette action',
        person: 'Personne concernée',
    },
    empty: 'Aucune entrée.',
    system: 'Système',
    unknown: 'Inconnu',
    anyone: 'Tout le monde',
};
export default audit;

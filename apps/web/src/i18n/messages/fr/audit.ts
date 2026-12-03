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
    empty: 'Aucune entrée.',
    system: 'Système',
    unknown: 'Inconnu',
};
export default audit;

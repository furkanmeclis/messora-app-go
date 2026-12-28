import type { Messages } from '../en';

const approvals: Messages['approvals'] = {
    title: 'Approbations',
    description:
        'Les modèles de message créés par les managers attendent ici l’approbation d’un propriétaire ou d’un administrateur. Rien d’autre ne demande d’approbation.',
    pending: 'En attente',
    decided: 'Traitées',
    nonePending: 'Aucune demande en attente',
    noneDecided: 'Aucune demande traitée',
    columns: {
        request: 'Demande',
        who: 'Demandé par',
        when: 'Date',
        status: 'Statut',
    },
    decidedBy: 'Décidé par',
    decidedAt: 'Décidé le',
    reasonShort: 'Motif',
    templateRequest: 'Demande de nouveau modèle',
    templateEditRequest: 'Modification d’un modèle',
    approve: 'Approuver',
    reject: 'Refuser',
    reason: 'Motif (affiché au demandeur)',
    approved: 'Approuvé : le modèle est parti chez Meta.',
    rejected: 'Refusé.',
    awaiting: 'Envoyé pour approbation : un propriétaire ou un admin décidera.',
    requestedBy: '{name} a demandé {when}',
    statuses: {
        pending: 'En attente',
        approved: 'Approuvée',
        rejected: 'Refusée',
        cancelled: 'Annulée',
        failed: 'Échouée',
    },
    always: 'Toujours autoriser',
    alwaysHint:
        'Ces personnes et rôles créent des modèles sans attendre d’approbation.',
    alwaysNone: 'Personne pour l’instant : chaque demande attend une décision.',
    addPerson: 'Ajouter une personne',
    addRole: 'Ajouter un rôle',
    remove: 'Retirer',
    mine: 'Mes demandes',
    templateDepartments: 'Services',
    templateDepartmentsHint:
        'En mode Services, les membres ne voient que les modèles ouverts à leur service.',
    templateDepartmentsSaved: 'Services enregistrés.',
    replyDepartment: 'Les réponses vont à',
    replyDepartmentNone: 'Routage habituel',
    replyWindow: 'Pendant (heures)',
};
export default approvals;

import type { Messages } from '../en';

const approvals: Messages['approvals'] = {
    title: 'Approbations',
    description:
        'Les modèles créés par les managers et responsables attendent ici l’approbation d’un propriétaire ou d’un admin.',
    pending: 'En attente',
    decided: 'Traitées',
    empty: 'Rien ici.',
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

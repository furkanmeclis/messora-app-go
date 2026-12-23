import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Tickets',
    empty: 'Aucun ticket',
    emptyBody: 'Les tickets de vos services apparaissent ici.',
    number: '#{number}',
    unassigned: 'Non attribué',
    statuses: {
        open: 'Ouvert',
        waiting_customer: 'En attente du client',
        waiting_internal: 'En attente interne',
        resolved: 'Résolu',
        closed: 'Fermé',
    },
    priorities: {
        low: 'Basse',
        normal: 'Normale',
        high: 'Haute',
        urgent: 'Urgente',
    },
    changeStatus: 'Changer le statut',
    statusChanged: 'Statut modifié.',
    write: 'Écrire au client',
    writePlaceholder: 'Message',
    send: 'Envoyer',
    sent: 'Envoyé au client.',
    windowClosed:
        'La fenêtre de 24 heures est fermée : envoyez un modèle approuvé.',
    chooseTemplate: 'Choisir un modèle',
    openConversation: 'Ouvrir la conversation',
    notes: 'Notes',
    addNote: 'Ajouter une note',
    noteAdded: 'Note ajoutée.',
    sla: {
        due: 'Échéance {time}',
        breached: 'SLA dépassé',
        paused: 'SLA en pause',
        met: 'SLA respecté',
    },
    window: {
        open: 'Fenêtre ouverte',
        closed: 'Fenêtre fermée',
    },
    approvals: {
        title: 'Mes demandes de modèles',
        pending: 'En attente d’approbation',
        approved: 'Approuvée',
        rejected: 'Refusée',
        cancelled: 'Annulée',
        expired: 'Expirée',
        reason: 'Motif : {reason}',
        decideOnWeb: 'Les demandes sont tranchées dans le panneau web.',
    },
};

export default tickets;

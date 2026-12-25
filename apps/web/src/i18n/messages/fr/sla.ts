import type { Messages } from '../en';

const sla: Messages['sla'] = {
    title: 'SLA',
    policies: 'Objectifs de service',
    policiesHint: 'Minutes en heures d’ouverture. Vide : aucun objectif.',
    conversations: 'Conversations et toute priorité',
    firstResponse: 'Première réponse',
    nextResponse: 'Réponse suivante',
    resolution: 'Résolution',
    warnBefore: 'Avertir avant',
    addPriority: 'Ajouter une priorité',
    saved: 'Objectifs enregistrés.',
    report: 'Dépassements',
    reportHint: 'Dépassements des 30 derniers jours, par jour et membre.',
    noBreaches: 'Aucun dépassement.',
    day: 'Jour',
    member: 'Membre',
    breaches: 'Dépassements',
    due: '{kind} {due}',
    breached: '{kind} dépassée',
    paused: '{kind} en pause',
    window: 'La fenêtre se ferme {when}',
    windowClosed: 'Fenêtre fermée',
    open: 'Objectifs SLA',
    whoIsTold:
        'La personne responsable est prévenue avant l’échéance, les responsables du service cinq minutes plus tard. Les deux le sont en cas de dépassement ; sans personne responsable, seuls les responsables du service. Les objectifs valent pour les messages et tickets reçus après leur définition.',
};
export default sla;

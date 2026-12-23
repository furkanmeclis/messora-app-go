import type { Messages } from '../en';

const approvals: Messages['approvals'] = {
    title: 'Freigaben',
    description:
        'Vorlagen von Managern und Leitungen warten hier, bis ein Inhaber oder Admin sie freigibt.',
    pending: 'Offen',
    decided: 'Entschieden',
    empty: 'Hier ist nichts.',
    approve: 'Freigeben',
    reject: 'Ablehnen',
    reason: 'Begründung (wird dem Anfragenden angezeigt)',
    approved: 'Freigegeben: die Vorlage ging an Meta.',
    rejected: 'Abgelehnt.',
    awaiting: 'Zur Freigabe gesendet: ein Inhaber oder Admin entscheidet.',
    requestedBy: '{name} hat {when} angefragt',
    statuses: {
        pending: 'Offen',
        approved: 'Freigegeben',
        rejected: 'Abgelehnt',
        cancelled: 'Storniert',
        failed: 'Fehlgeschlagen',
    },
    always: 'Immer erlauben',
    alwaysHint: 'Diese Personen und Rollen erstellen Vorlagen ohne Freigabe.',
    addPerson: 'Person hinzufügen',
    addRole: 'Rolle hinzufügen',
    remove: 'Entfernen',
    mine: 'Meine Anfragen',
    templateDepartments: 'Abteilungen',
    templateDepartmentsHint:
        'Im Abteilungsmodus sehen Mitglieder nur die für ihre Abteilung freigegebenen Vorlagen.',
    templateDepartmentsSaved: 'Abteilungen gespeichert.',
    replyDepartment: 'Antworten gehen an',
    replyDepartmentNone: 'Weiterleitung wie üblich',
    replyWindow: 'Für (Stunden)',
};
export default approvals;

import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Tickets',
    empty: 'Keine Tickets',
    emptyBody: 'Hier erscheinen die Tickets Ihrer Abteilungen.',
    number: '#{number}',
    unassigned: 'Nicht zugewiesen',
    statuses: {
        open: 'Offen',
        waiting_customer: 'Wartet auf den Kunden',
        waiting_internal: 'Wartet intern',
        resolved: 'Gelöst',
        closed: 'Geschlossen',
    },
    priorities: {
        low: 'Niedrig',
        normal: 'Normal',
        high: 'Hoch',
        urgent: 'Dringend',
    },
    changeStatus: 'Status ändern',
    statusChanged: 'Status geändert.',
    write: 'Dem Kunden schreiben',
    writePlaceholder: 'Nachricht',
    send: 'Senden',
    sent: 'An den Kunden gesendet.',
    windowClosed:
        'Das 24-Stunden-Fenster ist geschlossen: Senden Sie eine genehmigte Vorlage.',
    chooseTemplate: 'Vorlage wählen',
    openConversation: 'Gespräch öffnen',
    notes: 'Notizen',
    addNote: 'Notiz hinzufügen',
    noteAdded: 'Notiz hinzugefügt.',
    sla: {
        due: 'Fällig {time}',
        breached: 'SLA verletzt',
        paused: 'SLA pausiert',
        met: 'SLA erfüllt',
    },
    window: {
        open: 'Fenster offen',
        closed: 'Fenster geschlossen',
    },
    approvals: {
        title: 'Meine Vorlagenanfragen',
        pending: 'Wartet auf Freigabe',
        approved: 'Freigegeben',
        rejected: 'Abgelehnt',
        cancelled: 'Abgebrochen',
        failed: 'Fehlgeschlagen',
        reason: 'Grund: {reason}',
        decideOnWeb: 'Über Anfragen wird im Web-Panel entschieden.',
    },
};

export default tickets;

import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Tickets',
    description:
        'Anliegen, die nachverfolgt werden müssen, mit oder ohne Gespräch.',
    notInstalled:
        'Installieren Sie die Erweiterung Tickets im Market, um Tickets zu nutzen.',
    empty: 'Keine Tickets.',
    new: 'Ticket öffnen',
    created: 'Ticket #{number} geöffnet.',
    saved: 'Ticket gespeichert.',
    ofConversation: 'Tickets dieses Gesprächs',
    all: 'Alle',
    mine: 'Meine',
    fields: {
        number: 'Nr.',
        subject: 'Betreff',
        status: 'Status',
        priority: 'Priorität',
        department: 'Abteilung',
        assignee: 'Zuständig',
        contact: 'Kunde',
        updated: 'Aktualisiert',
        nobody: 'Niemand',
        noDepartment: 'Keine Abteilung',
    },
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
    write: {
        title: 'Dem Kunden schreiben',
        text: 'Nachricht',
        template: 'Vorlage (außerhalb des 24-Stunden-Fensters)',
        number: 'Von Nummer',
        send: 'Senden',
        sent: 'Nachricht gesendet.',
        windowClosed:
            'Das 24-Stunden-Fenster ist geschlossen: nur eine Vorlage kann gesendet werden.',
    },
    notes: {
        title: 'Notizen',
        add: 'Notiz hinzufügen',
        empty: 'Noch keine Notizen.',
    },
    events: {
        title: 'Verlauf',
        created: 'hat das Ticket geöffnet',
        status_changed: 'hat den Status geändert',
        priority_changed: 'hat die Priorität geändert',
        assignee_changed: 'hat die Zuständigkeit geändert',
        department_changed: 'hat das Ticket verschoben',
        subject_changed: 'hat den Betreff geändert',
        messages_linked: 'hat Nachrichten verknüpft',
        message_sent: 'hat dem Kunden geschrieben',
        note_added: 'hat eine Notiz hinzugefügt',
        archive_moved: 'aus einer archivierten Abteilung verschoben',
        system: 'Messora',
    },
};
export default tickets;

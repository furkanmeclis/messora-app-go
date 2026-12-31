import type { Messages } from '../en';

const departments: Messages['departments'] = {
    picker: {
        label: 'Abteilung',
        all: 'Alle meine Abteilungen',
    },
    inbox: {
        take: 'Übernehmen',
        taken: 'Das Gespräch gehört jetzt Ihnen.',
        routing: 'Wird zugeordnet…',
        readOnly: 'Nur lesen',
    },
    status: {
        teamHint:
            'Ihr Team sieht ihn. Wenn Sie zurückkommen, sind Sie wieder verfügbar; eine gewählte Pause oder „Beschäftigt“ bleibt.',
        title: 'Mein Status',
        available: 'Verfügbar',
        busy: 'Beschäftigt',
        break: 'In der Pause',
        offline: 'Offline',
        breakFor: '{minutes} Min. Pause',
        backAt: 'Zurück um {time}',
        saved: 'Status aktualisiert.',
    },
    transfer: {
        title: 'Übergeben',
        action: 'An eine Abteilung übergeben',
        department: 'Abteilung',
        person: 'Person',
        anyone: 'Jemand aus der Abteilung',
        note: 'Notiz für die Abteilung',
        submit: 'Übergeben',
        done: 'An {name} übergeben.',
        errors: {
            sameDepartment: 'Das Gespräch ist bereits in dieser Abteilung.',
            departmentArchived: 'Die Abteilung ist archiviert.',
            departmentNotFound: 'Die Abteilung wurde nicht gefunden.',
            assigneeNotMember: 'Die Person ist kein Mitglied dieser Abteilung.',
            notActive: 'Die Erweiterung Abteilungen ist nicht aktiv.',
            conflict:
                'Jemand anderes hat das Gespräch geändert; bitte erneut versuchen.',
            generic: 'Die Übergabe ist fehlgeschlagen.',
        },
    },
};

export default departments;

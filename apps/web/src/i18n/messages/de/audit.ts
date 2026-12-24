import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Audit-Log',
    description:
        'Alle sicherheitsrelevanten Aktionen, neueste zuerst. Einträge können weder geändert noch gelöscht werden.',
    filteredBy: 'Gefiltert nach',
    clearFilter: 'Filter entfernen',
    filterBy: 'Nur „{action}“ anzeigen',
    columns: {
        when: 'Wann',
        who: 'Wer',
        action: 'Aktion',
        details: 'Details',
    },
    support: {
        title: 'Zugriff durch den Messora-Support',
        description:
            'Zeitpunkte, zu denen der Messora-Support diesen Workspace geöffnet hat – immer befristet und mit Begründung.',
        when: 'Wann',
        who: 'Wer',
        reason: 'Grund',
        access: 'Zugriff',
        active: 'Jetzt',
    },
    detail: {
        open: 'Details öffnen',
        changes: 'Was sich geändert hat',
        noChanges: 'Dieser Eintrag hat keine weiteren Details.',
        before: 'Vorher',
        after: 'Nachher',
        ip: 'IP-Adresse',
        record: 'Datensatz',
        request: 'Anfrage-ID',
        filter: 'Nur diese Aktion anzeigen',
        person: 'Betroffene Person',
    },
    empty: 'Keine Einträge.',
    system: 'System',
    unknown: 'Unbekannt',
    anyone: 'Alle',
};
export default audit;

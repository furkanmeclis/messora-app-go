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
    empty: 'Keine Einträge.',
    system: 'System',
    unknown: 'Unbekannt',
};
export default audit;

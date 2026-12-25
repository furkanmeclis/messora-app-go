import type { Messages } from '../en';

const insights: Messages['insights'] = {
    tabs: { insights: 'Einblicke', definition: 'Definition' },
    kpi: {
        contacts: 'Kontakte',
        newThisMonth: '+{count} in 30 Tagen',
        active: 'Aktiv (30 Tage)',
        active7: '{count} diese Woche',
        delivery: 'Zustellrate',
        readRate: 'Leserate',
        replyRate: 'Antwortrate',
        ofSent: 'von {count} gesendeten',
        ofDelivered: 'von {count} zugestellten',
        ofMessaged: '{count} von {total} Kontakten',
        marketing: 'Darf Marketing erhalten',
        refused: '{count} haben Marketing abgelehnt',
    },
    activity: {
        title: 'Aktivität',
        description:
            'Nachrichten mit diesen Kontakten in den letzten 30 Tagen.',
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        inbound: 'Empfangen',
    },
    funnel: {
        title: 'Nachrichten-Funnel',
        description: 'Die letzten 90 Tage, alle Nachrichten an diese Kontakte.',
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        replied: 'Geantwortet (Kontakte)',
        failed: '{count} fehlgeschlagen',
        fromCampaigns: '{count} aus Kampagnen',
    },
    campaigns: {
        title: 'Kampagnen, die sie erreicht haben',
        description:
            'Alle Kampagnen, die mindestens einen dieser Kontakte angeschrieben haben – nur auf diese Kontakte bezogen gemessen.',
        empty: 'Noch keine Kampagne hat diese Kontakte erreicht.',
        name: 'Kampagne',
        reach: 'Erreicht',
        reachOf: '{reached} von {total}',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        replied: 'Geantwortet',
        failed: 'Fehlgeschlagen',
        optOuts: 'Danach abgemeldet',
        started: 'Gestartet',
        targeted: 'Gezielt',
        targetedHint: 'An diese Zielgruppe gesendet',
        indirect: 'Überschneidung',
        indirectHint:
            'An eine andere Zielgruppe gesendet, die einige dieser Kontakte enthält',
        compare: 'Leserate nach Kampagne',
    },
    engaged: {
        title: 'Am aktivsten',
        description: 'Wer in den letzten 30 Tagen am meisten geschrieben hat.',
        empty: 'In den letzten 30 Tagen hat niemand geschrieben.',
        messages: '1 Nachricht|{count} Nachrichten',
    },
    group: {
        notFound: 'Gruppe nicht gefunden',
        back: 'Zurück zu den Gruppen',
        summary: '1 Mitglied|{count} Mitglieder',
    },
    tag: {
        notFound: 'Tag nicht gefunden',
        back: 'Zurück zu den Tags',
        summary: '1 Kontakt mit Tag|{count} Kontakte mit Tag',
    },
    viewContacts: 'Kontakte anzeigen',
    noAccess:
        'Für Einblicke ist die Berechtigung zum Lesen von Kampagnen erforderlich.',
};

export default insights;

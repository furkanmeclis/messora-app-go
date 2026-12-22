import type { Messages } from '../en';

const acquisition: Messages['acquisition'] = {
    nav: 'Akquise',
    title: 'Akquise',
    description:
        'Woher neue Unternehmen kommen: der erste Marketing-Kontaktpunkt jeder Registrierung, die E-Mail-Bestätigung und die Umwandlung in zahlende Kunden.',
    from: 'Von',
    to: 'Bis',
    export: 'CSV exportieren',
    truncated:
        'Nur die neuesten {count} Registrierungen werden angezeigt. Wählen Sie einen kürzeren Zeitraum.',
    cards: {
        signups: 'Registrierungen',
        verified: 'E-Mail bestätigt',
        paying: 'Zahlend',
        conversion: 'Umwandlung in zahlend',
        ofSignups: '{value} der Registrierungen',
    },
    bySource: 'Nach Quelle',
    byMedium: 'Nach Medium',
    byCampaign: 'Nach Kampagne',
    bucket: {
        key: 'Name',
        signups: 'Registrierungen',
        paying: 'Zahlend',
        rate: 'Quote',
    },
    columns: {
        date: 'Datum',
        company: 'Unternehmen',
        source: 'Quelle',
        medium: 'Medium',
        campaign: 'Kampagne',
        landing: 'Landingpage',
        lastTouch: 'Letzter Kontakt',
        plan: 'Tarif',
        status: 'Status',
        verified: 'E-Mail',
        paying: 'Zahlend',
    },
    yes: 'Ja',
    no: 'Nein',
    verifiedYes: 'Bestätigt',
    verifiedNo: 'Ausstehend',
    admin: 'Von Admin eröffnet',
    direct: 'Direkt',
    none: 'Keine',
    empty: 'In diesem Zeitraum wurde kein Unternehmen eröffnet.',
    invalidRange:
        'Das Startdatum darf nicht nach dem Enddatum liegen, und der Zeitraum darf höchstens zwei Jahre umfassen. Der Standardzeitraum wird angezeigt.',
};

export default acquisition;

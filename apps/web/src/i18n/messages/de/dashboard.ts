import type { Messages } from '../en';

/** The dashboards of the platform admin panel: home and revenue. */
const dashboard: Messages['dashboard'] = {
    period: {
        label: 'Zeitraum',
        custom: 'Tage wählen',
        compare: 'Mit dem vorherigen Zeitraum vergleichen',
        before: 'Davor: {range}',
        presets: {
            today: 'Heute',
            '7d': 'Letzte 7 Tage',
            '30d': 'Letzte 30 Tage',
            '90d': 'Letzte 90 Tage',
            month: 'Dieser Monat',
            'last-month': 'Letzter Monat',
            year: 'Dieses Jahr',
        },
    },
    before: 'Davor: {value}',
    noBefore: 'Davor keine',
    failed: 'Diese Zahlen konnten nicht gelesen werden. Laden Sie die Seite neu, um es erneut zu versuchen.',
    more: '{count} weitere',
    total: 'Gesamt',
    companies: 'Unternehmen',
    noCompanies: 'Noch keine Unternehmen',
    trend: {
        title: 'Verlauf',
        now: 'Dieser Zeitraum',
        before: 'Vorheriger Zeitraum',
        weekly: 'Jeder Punkt steht für sieben Tage.',
    },
    currency: { USD: 'USD', TRY: 'TRY' },
    revenueIn: {
        USD: 'Zahlungseingänge (USD)',
        TRY: 'Zahlungseingänge (TRY)',
    },
    refundedIn: {
        USD: 'Kartenerstattungen (USD)',
        TRY: 'Kartenerstattungen (TRY)',
    },
    topMessages: 'Unternehmen mit den meisten Nachrichten',
    topPayers: 'Unternehmen mit den höchsten Zahlungen',
    revenueTrend: 'Zahlungseingänge im Verlauf',
    kinds: 'Wofür gezahlt wurde',
    payments: 'Zahlungen',
    paymentCount: '{count} Zahlung|{count} Zahlungen',
    fromCompanies: 'Von {count} Unternehmen|Von {count} Unternehmen',
    sources: {
        title: 'Zahlungsweg',
        card: 'Karte',
        transfer: 'Überweisung',
    },
    now: {
        title: 'Aktueller Stand',
        hint: 'Diese Zahlen hängen nicht vom gewählten Zeitraum ab.',
    },
};

export default dashboard;

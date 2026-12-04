import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    description: 'Was heute ansteht und wie sich das Geschäft entwickelt.',
    attention: {
        title: 'Wartet auf Sie',
        empty: 'Nichts steht an',
        emptyHint:
            'Zahlungen, Support-Anfragen, Fehler und Anträge erscheinen hier.',
        level: {
            critical: 'Dringend',
            warning: 'Wichtig',
            info: 'In der Warteschlange',
        },
        kind: {
            failed_cards: 'Fehlgeschlagene Kartenzahlungen',
            overdue_tickets: 'Support-Anfragen über der Frist',
            errors: 'Offene Fehler',
            failed_data_requests: 'Fehlgeschlagene Datenanfragen',
            read_only: 'Schreibgeschützte Unternehmen (unbezahlt)',
            past_due: 'Unternehmen im Zahlungsverzug',
            overdue_proformas: 'Überfällige Proformarechnungen',
            data_requests: 'Datenanfragen zur Freigabe',
            unmatched_transfers: 'Nicht zugeordnete Überweisungen',
            failed_onboardings: 'Fehlgeschlagene Nummernverbindungen',
            open_tickets: 'Offene Support-Anfragen',
            plan_requests: 'Anfragen zum Tarifwechsel',
            provider_applications: 'Anbieterbewerbungen',
            pending_invoices: 'Auszustellende Rechnungen',
            trials_ending: 'Testphasen, die in 7 Tagen enden',
            feedback: 'Ungelesenes Feedback',
        },
        nextDue: 'Erste: {time}',
        lastSeen: 'Zuletzt: {time}',
    },
    business: {
        title: 'Letzte {count} Tage',
        revenue: 'Zahlungseingänge',
        signups: 'Neue Unternehmen',
        messages: 'Nachrichten',
        companies: 'Unternehmen mit Nachrichten',
        perDay: {
            revenue: 'Zahlungseingänge pro Tag',
            signups: 'Neue Unternehmen pro Tag',
            messages: 'Nachrichten pro Tag',
        },
        inbound: 'Empfangen',
        outbound: 'Gesendet',
        failed: 'Nicht zugestellt',
        failedNote: 'Nicht zugestellt: {count}',
        of: 'Unternehmen insgesamt: {count}',
        empty: {
            revenue: 'Keine Zahlungseingänge in diesem Zeitraum',
            signups: 'Keine neuen Unternehmen in diesem Zeitraum',
            messages: 'Keine Nachrichten in diesem Zeitraum',
        },
        emptyHint: 'Das Diagramm erscheint mit dem ersten Eintrag.',
        counted: 'Nachrichten werden alle 15 Minuten gezählt.',
    },
    companies: {
        title: 'Unternehmen',
        total: 'Insgesamt',
        mrr: 'Monatlich wiederkehrender Umsatz',
        suspended: 'Gesperrt',
        users: 'Konten',
        sessions: 'Offene Support-Sitzungen',
    },
    system: {
        title: 'System',
        ok: 'Alles funktioniert',
        problem: 'Problem: {names}',
        unknown: 'Der Systemzustand konnte nicht gelesen werden',
        failedJobs: 'Fehlgeschlagene Aufgaben: {count}',
        version: 'Version {version}',
    },
    recent: {
        title: 'Zuletzt passiert',
        empty: 'Noch keine Ereignisse',
        kind: {
            company_created: 'Neues Unternehmen',
            payment: 'Zahlung eingegangen',
            card_failed: 'Kartenzahlung fehlgeschlagen',
            ticket: 'Support-Anfrage',
            plan_request: 'Anfrage zum Tarifwechsel',
            data_request: 'Datenanfrage',
            provider_application: 'Anbieterbewerbung',
            number_connected: 'Nummer verbunden',
        },
    },
};

export default adminHome;

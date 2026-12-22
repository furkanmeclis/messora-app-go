import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} Sache wartet auf Sie|{count} Dinge warten auf Sie',
        calm: 'Nichts wartet auf Sie',
    },
    summary: {
        overdueTickets:
            '{count} Support-Anfrage nach Ablauf der Frist wartet auf Ihre Antwort.|{count} Support-Anfragen nach Ablauf der Frist warten auf Ihre Antwort.',
        failedCards:
            '{count} fehlgeschlagene Kartenzahlung wartet auf Sie.|{count} fehlgeschlagene Kartenzahlungen warten auf Sie.',
        errors: '{count} offener Fehler wartet auf Sie.|{count} offene Fehler warten auf Sie.',
    },
    attention: {
        title: 'Wartet auf Sie',
        empty: 'Nichts steht an',
        emptyHint:
            'Zahlungen, Support-Anfragen, Fehler und Anträge erscheinen hier.',
        row: '{label}: {count}',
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
            my_tickets: 'Ihnen zugewiesene offene Tickets',
            mobile_errors: 'Offene Fehler der mobilen App',
        },
        nextDue: 'Erste: {time}',
        lastSeen: 'Zuletzt: {time}',
    },
    actions: {
        tickets: 'Anfragen öffnen',
        errors: 'Fehler öffnen',
        payments: 'Zahlungen öffnen',
        subscriptions: 'Abonnements öffnen',
        review: 'Prüfen',
    },
    figures: {
        title: 'Letzte {count} Tage',
        compare: 'Im Vergleich zu den {count} Tagen davor',
        signups: 'Neue Unternehmen',
        revenue: 'Zahlungseingänge',
        messages: 'Nachrichten',
        companies: 'Unternehmen mit Nachrichten',
    },
    daily: {
        title: 'Tägliche Aktivität',
        period: 'Letzte {count} Tage, im Vergleich zu den {count} Tagen davor',
        revenue: 'Zahlungseingänge',
        messages: 'Nachrichten',
        signups: 'Neue Unternehmen',
        failed: 'Nicht zugestellt',
        perDay: {
            revenue: 'Zahlungseingänge pro Tag',
            messages: 'Nachrichten pro Tag',
            signups: 'Neue Unternehmen pro Tag',
        },
        empty: {
            revenue: 'Keine Zahlungseingänge in diesem Zeitraum',
            messages: 'Keine Nachrichten in diesem Zeitraum',
            signups: 'Keine neuen Unternehmen in diesem Zeitraum',
        },
        emptyHint: 'Das Diagramm erscheint mit dem ersten Eintrag.',
        counted: 'Nachrichten werden alle 15 Minuten gezählt.',
    },
    business: {
        inbound: 'Empfangen',
        outbound: 'Gesendet',
        failed: 'Nicht zugestellt',
    },
    system: {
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

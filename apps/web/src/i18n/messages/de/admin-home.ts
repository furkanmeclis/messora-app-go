import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} Sache wartet auf Sie|{count} Dinge warten auf Sie',
        calm: 'Nichts wartet auf Sie',
    },
    attention: {
        emptyHint:
            'Zahlungen, Support-Anfragen, Fehler und Anträge erscheinen hier.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Fehlgeschlagene Kartenzahlungen',
            overdue_tickets: 'Support-Anfragen über der Frist',
            errors: 'Offene Fehler',
            failed_data_requests: 'Fehlgeschlagene Datenanfragen',
            workspace_deletions: 'Zur Löschung fällige Workspaces',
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
            feedback_answers: 'Ungelesene Formularantworten',
            feedback_to_remove: 'Texte, die von der Website müssen',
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
        signups: 'Neue Unternehmen',
        messages: 'Nachrichten',
        companies: 'Unternehmen mit Nachrichten',
    },
    daily: {
        failed: 'Nicht zugestellt',
        empty: {
            revenue: 'Keine Zahlungseingänge in diesem Zeitraum',
            messages: 'Keine Nachrichten in diesem Zeitraum',
            signups: 'Keine neuen Unternehmen in diesem Zeitraum',
        },
        counted: 'Nachrichten werden alle 15 Minuten gezählt.',
    },
    business: {
        inbound: 'Empfangen',
        outbound: 'Gesendet',
        failed: 'Nicht zugestellt',
    },
    setup: {
        title: 'Die Einrichtung ist noch nicht vollständig',
        ai_key: {
            title: 'Der Standard-KI-Schlüssel fehlt',
            hint: 'Bis der Schlüssel hinterlegt ist, funktioniert die KI für kein Unternehmen.',
        },
        alert_recipients: {
            title: 'Niemand erhält Warnungen',
            hint: 'Bei einer Störung wird niemand per E-Mail informiert.',
        },
        backup_check: {
            title: 'Backups werden nicht geprüft',
            hint: 'Es ist nicht bekannt, wann das letzte Backup erstellt wurde.',
        },
        backup_overdue: {
            title: 'Das Backup ist überfällig',
            hint: 'Das letzte Backup ist älter, als es sein sollte.',
        },
        company_details: {
            title: 'Die Unternehmensdaten sind unvollständig',
            hint: 'Proformarechnungen enthalten keine vollständigen Verkäuferangaben.',
        },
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

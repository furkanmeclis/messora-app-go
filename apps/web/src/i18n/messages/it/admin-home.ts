import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} cosa La aspetta|{count} cose La aspettano',
        calm: 'Nulla La aspetta',
    },
    summary: {
        overdueTickets:
            '{count} ticket scaduto attende la Sua risposta.|{count} ticket scaduti attendono la Sua risposta.',
        failedCards:
            '{count} pagamento con carta non riuscito La aspetta.|{count} pagamenti con carta non riusciti La aspettano.',
        errors: '{count} errore aperto La aspetta.|{count} errori aperti La aspettano.',
    },
    attention: {
        title: 'Da gestire',
        empty: 'Nulla in sospeso',
        emptyHint: 'Pagamenti, ticket, errori e richieste compaiono qui.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Pagamenti con carta non riusciti',
            overdue_tickets: 'Ticket oltre la scadenza',
            errors: 'Errori aperti',
            failed_data_requests: 'Richieste sui dati non riuscite',
            read_only: 'Aziende in sola lettura (non pagato)',
            past_due: 'Aziende con pagamento in ritardo',
            overdue_proformas: 'Proforma scadute',
            data_requests: 'Richieste sui dati da approvare',
            unmatched_transfers: 'Bonifici non abbinati',
            failed_onboardings: 'Collegamenti di numeri non riusciti',
            open_tickets: 'Ticket di assistenza aperti',
            plan_requests: 'Richieste di cambio piano',
            provider_applications: 'Candidature dei fornitori',
            pending_invoices: 'Fatture da emettere',
            trials_ending: 'Prove in scadenza entro 7 giorni',
            feedback: 'Feedback non letti',
            my_tickets: 'Ticket aperti assegnati a Lei',
            mobile_errors: "Errori aperti dell'app mobile",
        },
        nextDue: 'Prima scadenza: {time}',
        lastSeen: 'Ultima volta: {time}',
    },
    actions: {
        tickets: 'Apri i ticket',
        errors: 'Apri gli errori',
        payments: 'Apri i pagamenti',
        subscriptions: 'Apri gli abbonamenti',
        review: 'Esamina',
    },
    figures: {
        title: 'Ultimi {count} giorni',
        compare: 'Rispetto ai {count} giorni precedenti',
        signups: 'Nuove aziende',
        revenue: 'Incassi',
        messages: 'Messaggi',
        companies: 'Aziende con messaggi',
    },
    daily: {
        title: 'Attività giornaliera',
        period: 'Ultimi {count} giorni, rispetto ai {count} giorni precedenti',
        revenue: 'Incassi',
        messages: 'Messaggi',
        signups: 'Nuove aziende',
        failed: 'Non consegnati',
        perDay: {
            revenue: 'Incassi al giorno',
            messages: 'Messaggi al giorno',
            signups: 'Nuove aziende al giorno',
        },
        empty: {
            revenue: 'Nessun incasso in questo periodo',
            messages: 'Nessun messaggio in questo periodo',
            signups: 'Nessuna nuova azienda in questo periodo',
        },
        emptyHint: 'Il grafico compare con il primo dato.',
        counted: 'I messaggi vengono contati ogni 15 minuti.',
    },
    business: {
        inbound: 'Ricevuti',
        outbound: 'Inviati',
        failed: 'Non consegnati',
    },
    system: {
        ok: 'Tutto funziona',
        problem: 'Problema: {names}',
        unknown: 'Impossibile leggere lo stato del sistema',
        failedJobs: 'Attività non riuscite: {count}',
        version: 'Versione {version}',
    },
    recent: {
        title: 'Ultimi eventi',
        empty: 'Ancora nessun evento',
        kind: {
            company_created: 'Nuova azienda',
            payment: 'Pagamento ricevuto',
            card_failed: 'Pagamento con carta non riuscito',
            ticket: 'Ticket di assistenza',
            plan_request: 'Richiesta di cambio piano',
            data_request: 'Richiesta sui dati',
            provider_application: 'Candidatura di fornitore',
            number_connected: 'Numero collegato',
        },
    },
};

export default adminHome;

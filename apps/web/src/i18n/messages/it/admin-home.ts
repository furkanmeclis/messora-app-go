import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} cosa La aspetta|{count} cose La aspettano',
        calm: 'Nulla La aspetta',
    },
    attention: {
        emptyHint: 'Pagamenti, ticket, errori e richieste compaiono qui.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Pagamenti con carta non riusciti',
            overdue_tickets: 'Ticket oltre la scadenza',
            errors: 'Errori aperti',
            failed_data_requests: 'Richieste sui dati non riuscite',
            workspace_deletions: 'Spazi di lavoro da eliminare',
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
            feedback_answers: 'Risposte ai moduli non lette',
            feedback_to_remove: 'Testi da togliere dal sito',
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
        signups: 'Nuove aziende',
        messages: 'Messaggi',
        companies: 'Aziende con messaggi',
    },
    daily: {
        failed: 'Non consegnati',
        empty: {
            revenue: 'Nessun incasso in questo periodo',
            messages: 'Nessun messaggio in questo periodo',
            signups: 'Nessuna nuova azienda in questo periodo',
        },
        counted: 'I messaggi vengono contati ogni 15 minuti.',
    },
    business: {
        inbound: 'Ricevuti',
        outbound: 'Inviati',
        failed: 'Non consegnati',
    },
    setup: {
        title: 'La configurazione non è completa',
        ai_key: {
            title: 'Manca la chiave Ora predefinita',
            hint: 'L’assistente Ora non funziona per nessuna azienda finché la chiave non è impostata.',
        },
        alert_recipients: {
            title: 'Nessuno riceve gli avvisi',
            hint: 'In caso di guasto nessuno riceve un’e-mail.',
        },
        backup_check: {
            title: 'I backup non vengono controllati',
            hint: 'Non si sa quando è stato fatto l’ultimo backup.',
        },
        backup_overdue: {
            title: 'Il backup è in ritardo',
            hint: 'L’ultimo backup è più vecchio del previsto.',
        },
        company_details: {
            title: 'I dati dell’azienda sono incompleti',
            hint: 'Le proforma vengono emesse senza i dati completi del venditore.',
        },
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

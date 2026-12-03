import type { Messages } from '../en';

const privacy: Messages['privacy'] = {
    intro: {
        title: 'Come funzionano le richieste sui dati',
        export: 'Esportazione: tutti i record dello spazio di lavoro come file JSON e CSV, con i file multimediali archiviati, in un file ZIP cifrato con AES-256. La password viene mostrata solo qui, dopo aver reinserito la password del Suo account. Il link di download è valido per {days} giorni e ogni download viene registrato.',
        exportAuto:
            'Le esportazioni partono subito; non attendono l’approvazione.',
        exportApproval:
            'Le esportazioni partono dopo l’approvazione di Messora.',
        erase: 'Anonimizzazione ed eliminazione richiedono sempre l’approvazione di Messora. Dopo l’approvazione inizia un periodo di ripensamento di {days} giorni; fino alla sua fine può annullare la richiesta. In seguito lo spazio di lavoro viene chiuso e la modifica non può essere annullata.',
        invoices:
            'Fatture, proforma e pagamenti non vengono mai eliminati: sono conservati in forma anonimizzata per 10 anni, come previsto dalla normativa fiscale.',
        backups:
            'I dati eliminati o anonimizzati restano nei backup cifrati fino al termine della rotazione dei backup di {days} giorni.',
        deadline:
            'Alle richieste viene data risposta entro {days} giorni al più tardi.',
    },
    kinds: {
        export: 'Esporta tutti i dati',
        anonymize: 'Anonimizza',
        delete: 'Elimina',
    },
    kindHints: {
        export: 'Un file ZIP cifrato con tutti i record e i file dello spazio di lavoro.',
        anonymize:
            'I dati personali vengono mascherati in modo definitivo; le statistiche aggregate restano. Lo spazio di lavoro viene chiuso.',
        delete: 'I dati dello spazio di lavoro vengono rimossi in modo definitivo. Lo spazio di lavoro viene chiuso.',
    },
    statuses: {
        pending_approval: 'In attesa di approvazione',
        queued: 'In coda',
        running: 'In corso',
        cooling_off: 'Periodo di ripensamento',
        ready: 'Pronto per il download',
        completed: 'Completata',
        rejected: 'Rifiutata',
        cancelled: 'Annullata',
        failed: 'Non riuscita',
        expired: 'Scaduta',
    },
    events: {
        requested: 'Richiesta',
        approved: 'Approvata',
        auto_approved: 'Approvata automaticamente',
        rejected: 'Rifiutata',
        started: 'Avviata',
        export_ready: 'Esportazione pronta',
        cooling_off_started: 'Periodo di ripensamento iniziato',
        cancelled: 'Annullata',
        completed: 'Completata',
        failed: 'Non riuscita',
        expired: 'Link di download scaduto',
        downloaded: 'Scaricata',
        password_viewed: 'Password mostrata',
        retried: 'Riprovata',
    },
    actors: {
        customer: 'La Sua azienda',
        admin: 'Messora',
        system: 'Sistema',
    },
    list: {
        title: 'Richieste',
        empty: 'Ancora nessuna richiesta sui dati',
        emptyHint: 'Le richieste che effettua compaiono qui con il loro stato.',
        requested: 'Richiesta il',
        due: 'Scadenza',
        overdue: 'Scaduta',
        coolingOffEnds: 'Fine del ripensamento',
        expires: 'Scadenza del link',
        completed: 'Completata',
        downloads: 'Download',
        size: 'Dimensione del file',
        timeline: 'Cronologia',
        note: 'La Sua nota',
        reason: 'Motivo',
        error: 'Errore',
        by: 'Richiesta da',
        declarations: 'Dichiarazioni accettate',
    },
    new: {
        button: 'Nuova richiesta',
        title: 'Nuova richiesta sui dati',
        description:
            'Scelga cosa desidera, accetti le dichiarazioni e confermi con la password del Suo account.',
        kind: 'Richiesta',
        declarations: 'Dichiarazioni',
        declarationsHint: 'Accetti tutte le dichiarazioni per continuare.',
        password: 'Password dell’account',
        code: 'Codice a due fattori',
        codeHint: 'Il codice della Sua app di autenticazione.',
        note: 'Nota (facoltativa)',
        submit: 'Invia richiesta',
        sent: 'La Sua richiesta è stata ricevuta.',
        allRequired: 'Accetti tutte le dichiarazioni.',
        wrongPassword: 'La password non è corretta.',
    },
    password: {
        button: 'Mostra password',
        title: 'Password del file ZIP',
        description:
            'Inserisca la password del Suo account per vedere la password del file ZIP dell’esportazione. Ogni visualizzazione viene registrata.',
        accountPassword: 'Password dell’account',
        show: 'Mostra',
        value: 'Password ZIP',
        copy: 'Copia',
        copied: 'Password copiata',
        warning:
            'La conservi in un luogo sicuro. Chiunque abbia sia il file sia questa password può leggere i dati della Sua azienda.',
    },
    download: 'Scarica',
    cancel: {
        button: 'Annulla richiesta',
        title: 'Annullare questa richiesta?',
        description:
            'Non viene modificato nulla. Potrà effettuare una nuova richiesta in seguito.',
        done: 'La richiesta è stata annullata.',
    },
    admin: {
        nav: 'Richieste sui dati',
        title: 'Richieste sui dati',
        description:
            'Richieste di esportazione, anonimizzazione ed eliminazione delle aziende, le loro dichiarazioni e la scadenza legale.',
        all: 'Tutte',
        allKinds: 'Tutti i tipi',
        empty: 'Nessuna richiesta sui dati.',
        columns: {
            company: 'Azienda',
            kind: 'Richiesta',
            status: 'Stato',
            requested: 'Richiesta il',
            due: 'Scadenza',
            coolingOff: 'Fine del ripensamento',
        },
        detail: {
            title: 'Richiesta sui dati',
            requester: 'Richiedente',
            ip: 'Indirizzo IP',
            declaredAt: 'Dichiarato il',
            version: 'Versione della dichiarazione',
            autoApproved: 'Approvata automaticamente',
        },
        approve: {
            button: 'Approva',
            title: 'Approvare questa richiesta?',
            description:
                'Un’esportazione parte subito; anonimizzazione ed eliminazione avviano il periodo di ripensamento.',
            note: 'Nota (facoltativa)',
            done: 'La richiesta è stata approvata.',
        },
        reject: {
            button: 'Rifiuta',
            title: 'Rifiuta questa richiesta',
            description: 'L’azienda vede il motivo e lo riceve via e-mail.',
            reason: 'Motivo',
            done: 'La richiesta è stata rifiutata.',
        },
        settings: {
            title: 'Impostazioni',
            description: 'Si applica alle nuove richieste di tutte le aziende.',
            autoApprove: 'Approva automaticamente le esportazioni',
            autoApproveHint:
                'Le esportazioni partono senza approvazione. Anonimizzazione ed eliminazione richiedono sempre l’approvazione.',
            coolingOff: 'Periodo di ripensamento (giorni)',
            coolingOffHint: '1–90 giorni',
            linkDays: 'Validità del link di esportazione (giorni)',
            linkDaysHint: '1–30 giorni',
            save: 'Salva',
            saved: 'Impostazioni salvate.',
        },
    },
};
export default privacy;

import type { Messages } from '../en';

const consent: Messages['consent'] = {
    statuses: {
        opted_in: 'Iscritto',
        unknown: 'Sconosciuto',
        opt_out_requested: 'Disiscrizione richiesta',
        opted_out: 'Disiscritto',
        resubscribed: 'Iscritto di nuovo',
    },
    categories: {
        marketing: 'Marketing',
        service: 'Servizio',
        all: 'Entrambi',
    },
    categoryHints: {
        marketing: 'Campagne, offerte e altri modelli di marketing.',
        service:
            'Modelli di utilità e di autenticazione, come aggiornamenti sugli ordini e codici.',
        all: 'Marketing e servizio insieme.',
    },
    flags: {
        metaStopped: 'Interrotto in WhatsApp',
        metaStoppedHint:
            'Il cliente ha scelto “Interrompi” per i Suoi messaggi di marketing in WhatsApp. Il marketing resta bloccato finché non sceglie “Riprendi” lì.',
        undeliverable: 'Non recapitabile',
        undeliverableHint:
            'Meta non è riuscita a recapitare a questo numero. Non viene inviato nulla finché il cliente non scrive di nuovo.',
        undeliverableCode: 'Errore Meta {code}',
    },
    reasons: {
        contact_deleted: 'Contatto eliminato',
        iys_required: 'Nessun consenso; İYS richiesto',
        iys_ret: 'Rifiutato in İYS',
        iys_unknown: 'Nessuna registrazione in İYS',
        iys_unavailable: 'İYS non raggiungibile',
        iys_no_consent: 'Senza consenso (solo con consenso)',
        opted_out: 'Disiscritto',
        meta_marketing_stopped: 'Marketing interrotto in WhatsApp',
        undeliverable: 'Numero non recapitabile',
        opt_out_requested: 'Ha chiesto di interrompere',
        consent_unknown: 'Nessun consenso registrato',
        replied_after_opt_out: 'Ha scritto di nuovo dopo la disiscrizione',
        authentication_needs_phone:
            'I codici monouso richiedono un numero di telefono',
        no_whatsapp_id: 'Non raggiungibile su WhatsApp',
    },
    reasonHelp: {
        iys_required:
            'Un numero turco senza consenso marketing registrato, e la piattaforma richiede İYS.',
        iys_ret:
            'İYS registra che questo numero ha rifiutato i messaggi di marketing.',
        iys_unknown:
            'İYS non ha registrazioni per il numero; viene inviato con un avviso.',
        iys_unavailable:
            'Non è stato possibile consultare İYS; la campagna attende invece di inviare.',
        iys_no_consent:
            'La campagna va solo a chi ha dato il consenso e questo numero turco non ha un consenso registrato.',
        opted_out: 'Si è disiscritto da questo tipo di messaggi.',
        meta_marketing_stopped:
            'Ha disattivato i Suoi messaggi di marketing in WhatsApp.',
        undeliverable:
            'Meta non è riuscita a recapitare al numero; torna raggiungibile quando il cliente scrive.',
        opt_out_requested:
            'Ha chiesto di interrompere. Il marketing resta in attesa finché un agente non conferma la disiscrizione o annulla la richiesta.',
        consent_unknown: 'Non risulta che abbia acconsentito al marketing.',
        replied_after_opt_out:
            'Si è disiscritto ma ha scritto di nuovo, quindi è consentita una risposta in quella conversazione.',
        authentication_needs_phone:
            'I modelli con codici monouso si inviano solo a numeri di telefono, e queste persone nascondono il proprio in WhatsApp.',
        no_whatsapp_id:
            'Non hanno un numero di telefono e WhatsApp non ha dato a questo numero un modo per scrivere loro. Cambia non appena gli scrivono.',
    },
    events: {
        opt_in: 'Iscritto',
        opt_out: 'Disiscritto',
        opt_out_requested: 'Ha chiesto di interrompere',
        resubscribed: 'Iscritto di nuovo',
        unknown: 'Impostato su sconosciuto',
        meta_marketing_stopped: 'Marketing interrotto in WhatsApp',
        meta_marketing_resumed: 'Marketing ripreso in WhatsApp',
        undeliverable: 'Segnato come non recapitabile da Meta',
        deliverable: 'Di nuovo raggiungibile',
    },
    sources: {
        manual: 'manualmente',
        bulk: 'azione di massa',
        api: 'API',
        import: 'importazione',
        keyword: 'parola chiave in un messaggio',
        meta_user_preferences: 'impostazione WhatsApp',
        imported_from_phone: 'importazione dal telefono',
        meta_error: 'errore Meta',
        automation: 'automazione',
        inbound: 'messaggio del cliente',
    },
    card: {
        title: 'Iscrizione e consenso',
        description:
            'I modelli di marketing richiedono il consenso al marketing; i modelli di utilità e di autenticazione richiedono il consenso al servizio.',
        change: 'Modifica consenso',
        confirmOptOut: 'Conferma disiscrizione',
        clearRequest: 'Mantieni iscritto',
        requestPending:
            'Ha chiesto di non ricevere più messaggi. Il marketing è in pausa finché non conferma la disiscrizione o annulla la richiesta.',
        updated: 'aggiornato {time}',
        reason: 'Motivo: {reason}',
    },
    dialog: {
        title: 'Modifica consenso',
        description:
            'Ogni modifica viene conservata nello storico dei consensi con il Suo nome e il motivo.',
        category: 'Categoria',
        status: 'Nuovo stato',
        reason: 'Motivo',
        reasonPlaceholder:
            'es. Ha chiesto al telefono di non ricevere più offerte',
        reasonRequired: 'Indichi perché il contatto si è disiscritto.',
        hardNote:
            'Un cliente che ha interrotto il marketing in WhatsApp, o un numero a cui Meta non riesce a recapitare, resta bloccato qualunque cosa si scelga qui.',
        save: 'Salva',
        saved: 'Consenso aggiornato.',
        permission: 'Come ha dato il permesso?',
        permissionPlaceholder: 'ad es. Ha chiesto le offerte in negozio',
        permissionRequired:
            'Questa persona aveva rifiutato i messaggi. Scriva come ha dato ora il permesso.',
    },
    history: {
        title: 'Storico dei consensi',
        empty: 'Ancora nessuna modifica al consenso.',
        emptyRecorded:
            'Lo stato attuale non ha una voce nella cronologia; il contatto potrebbe essere stato importato da un telefono, per esempio.',
        loadFailed: 'Impossibile caricare lo storico dei consensi.',
        by: 'da {name}',
        automatic: 'automaticamente',
        via: 'tramite {source}',
        both: 'entrambi',
    },
    filters: {
        marketing: 'Consenso al marketing',
        service: 'Consenso al servizio',
        reachability: 'Raggiungibilità',
    },
    preflight: {
        title: 'Chi riceve questo messaggio',
        checking: 'Verifica del consenso per il pubblico…',
        failed: 'Impossibile verificare il consenso: {message}',
        audience:
            'Il Suo pubblico conta {n} persona|Il Suo pubblico conta {n} persone',
        refused: '; {n} hanno detto di non volere messaggi.',
        blockedOnly: '; {n} non possono ricevere questo messaggio.',
        allClear: '; tutti possono ricevere questo messaggio.',
        eligible: '{n} lo riceveranno',
        eligibleWarned: '{n} lo riceveranno, {warned} di loro con un avviso',
        blocked: 'Non inviati ({n})',
        warned: 'Inviati con un avviso ({n})',
        hard: 'Sempre bloccati',
        category: {
            marketing:
                'È un modello di marketing: va a chi ha dato il consenso al marketing, mai a chi ha rifiutato.',
            utility:
                'Questo è un modello di utilità: chi ha rifiutato i messaggi di servizio non lo riceve; il consenso al marketing non conta.',
            authentication:
                'Questo è un modello di autenticazione: chi ha rifiutato i messaggi di servizio non lo riceve; il consenso al marketing non conta.',
        },
        hardNote:
            'Ai contatti disiscritti, ai clienti che hanno interrotto il Suo marketing in WhatsApp e ai numeri non recapitabili non si può mai inviare: nessuna impostazione, chiamata API o automazione può cambiarlo.',
        unknownChoice: {
            title: 'Chi riceve questo messaggio di marketing?',
            only: 'Solo chi ha dato il consenso',
            onlyHint: 'Consigliato. Il resto del pubblico viene escluso.',
            include:
                'Anche {n} persona con consenso sconosciuto|Anche {n} persone con consenso sconosciuto',
            includeHint:
                'Nulla indica che abbiano accettato il marketing. Scriva loro solo se ha ottenuto il consenso altrove.',
            blocked:
                'Le Sue impostazioni del consenso non consentono mai il marketing a persone con consenso sconosciuto.',
            confirm:
                'È inclusa {n} persona con consenso al marketing sconosciuto.|Sono incluse {n} persone con consenso al marketing sconosciuto.',
        },
        changePolicy: 'Modifica nelle impostazioni del consenso',
        newContacts:
            'Nuovi contatti in questo pubblico: {n}. Non contano ancora nel Suo piano; conteranno quando scriverà loro (ora {used} di {limit}).',
        overContactLimit:
            'Questa campagna supera il limite di contatti del Suo piano: il limite è {limit}, ne sono usati {used} e {n} sarebbero nuovi. Riduca il pubblico o passi a un piano superiore per avviarla.',
        noneEligible: 'Nessuno in questo pubblico può ricevere questo modello.',
    },
    settings: {
        tab: 'Iscrizione e consenso',
        hardTitle: 'Sempre bloccati',
        hardBody:
            'I contatti disiscritti da una categoria, i clienti che hanno interrotto il Suo marketing in WhatsApp e i numeri a cui Meta non è riuscita a recapitare non ricevono mai quei messaggi. Impostazioni, API e automazioni non possono cambiarlo.',
        unknownTitle: 'Marketing senza consenso registrato',
        unknownDescription:
            'I contatti aggiunti manualmente, importati o che hanno scritto per primi spesso non hanno un consenso al marketing registrato.',
        unknown: {
            allow: 'Solo per scelta consapevole',
            allowHint:
                'Campagne e automazioni li escludono, a meno che qualcuno non li includa di proposito; la campagna mostra quanti sono.',
            block: 'Mai',
            blockHint:
                'Ricevono marketing solo i contatti iscritti o iscritti di nuovo.',
        },
        steps: {
            who: {
                title: 'Chi riceve i messaggi di marketing?',
                description:
                    'Li riceve chi ha acconsentito, non chi si è disiscritto. Per chi non ha un consenso registrato decide Lei.',
            },
            stop: {
                title: 'Come si disiscrive un cliente?',
                description:
                    'Scrivendole. Le parole esatte agiscono subito; le frasi incerte le conferma il Suo team.',
            },
            back: {
                title: 'Come può tornare?',
                description:
                    'Un cliente disiscritto si riscrive inviando una di queste parole.',
            },
            reply: {
                title: 'Che risposta riceve?',
                description:
                    'La risposta automatica che conferma la disiscrizione o il ritorno.',
            },
        },
        keywordsDescription:
            'I messaggi dei clienti vengono confrontati con questi elenchi. Maiuscole, minuscole e accenti vengono ignorati; fino a 50 voci per elenco.',
        stop: 'Parole di stop',
        stopHint:
            'Un messaggio che corrisponde esattamente a una di queste disiscrive subito il contatto dal marketing.',
        request: 'Frasi di richiesta di disiscrizione',
        requestHint:
            'Un messaggio che contiene una di queste viene segnalato a un agente per la conferma; nel frattempo il marketing è in pausa. Le frasi comuni come “non scrivetemi più” sono riconosciute in sei lingue senza aggiungerle.',
        resume: 'Parole di reiscrizione',
        resumeHint:
            'Un messaggio che corrisponde esattamente a una di queste iscrive di nuovo il contatto al marketing.',
        confirm: 'Rispondi con una conferma',
        confirmHint:
            'Dopo una parola di stop o di reiscrizione, il contatto riceve questa risposta nella lingua dell’azienda.',
        stopMessage: 'Dopo una parola di stop',
        resumeMessage: 'Dopo una parola di reiscrizione',
        saved: 'Impostazioni del consenso salvate.',
    },
    notification: {
        optOutRequested: 'Un cliente ha chiesto di non ricevere più messaggi.',
        open: 'Apri conversazione',
    },
    statusHints: {
        opt_out_requested:
            'Ha chiesto di smettere, non ancora confermato. Nel frattempo non viene inviato marketing.',
        opted_out:
            'Definitivo: non vengono inviati messaggi di questa categoria.',
    },
};
export default consent;

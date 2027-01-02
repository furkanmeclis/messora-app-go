import type { Messages } from '../en';

const platform: Messages['platform'] = {
    iys: {
        nav: 'İYS',
        title: 'Obbligo İYS',
        description:
            'Se i modelli di marketing verso numeri turchi (+90) richiedono l’estensione İYS o un consenso registrato e quali aziende sono esentate.',
        requirement: 'Obbligo',
        requirementHint:
            'Attivo: un’azienda senza l’estensione İYS invia modelli di marketing a numeri +90 solo a chi ha un consenso registrato. Disattivato per impostazione predefinita.',
        on: 'Attivo',
        off: 'Disattivato',
        turnOn: 'Attiva l’obbligo',
        turnOff: 'Disattiva l’obbligo',
        turnOnWarning:
            'Il marketing verso numeri +90 senza consenso registrato si ferma subito per ogni azienda senza estensione İYS né esenzione.',
        exemptCount: '{n} aziende sono esentate.',
        saved: 'Obbligo İYS modificato',
        exemptions: 'Aziende esentate',
        exemptionsHint:
            'Esenta un’azienda dalla sua pagina (scheda Impostazioni).',
        noExemptions: 'Nessuna azienda è esentata.',
        tenantTitle: 'İYS',
        tenantHint:
            'Se questa azienda ha bisogno dell’estensione İYS per i messaggi di marketing.',
        required: 'İYS richiesto',
        notRequired: 'İYS non richiesto',
        exempt: 'Esentata',
        configured: 'Connessione provata',
        extension: 'Estensione: {state}',
        states: {
            active: 'attiva',
            not_installed: 'non installata',
            not_entitled: 'non inclusa',
            paused: 'in pausa',
            requires_inactive: 'richiede un’altra estensione',
            none: 'nessuna',
        },
        reason: 'Motivo: {reason}',
        exemptAction: 'Esenta da İYS',
        unexempt: 'Rimuovi l’esenzione',
        exemptHint:
            'Registrato nei registri di controllo della piattaforma e dell’azienda.',
        exempted: 'Azienda esentata da İYS',
        unexempted: 'Esenzione rimossa',
    },
    name: 'Amministrazione piattaforma',
    nav: {
        techProvider: 'Meta Tech Provider',
        overview: 'Panoramica',
        tenants: 'Aziende',
        users: 'Account',
        settings: 'Impostazioni piattaforma',
        metaRates: 'Listino Meta',
        aiPrices: 'Prezzi Ora',
        audit: 'Registro di controllo',
        signOut: 'Esci',
        sections: {
            today: 'Oggi',
            customers: 'Clienti',
            support: 'Assistenza',
            revenue: 'Ricavi',
            growth: 'Crescita',
            product: 'Prodotto',
            health: 'Stato',
            settings: 'Impostazioni',
        },
        account: 'Il mio account',
        userMenu: 'Menu dell’account',
        privacy: 'Privacy',
        supportAccess: 'Registro degli accessi di assistenza',
        collections: 'Incassi',
        documents: 'Documenti',
        promotions: 'Promozioni',
        acquisition: 'Acquisizione',
        visitors: 'Visitatori',
        prices: 'Prezzi',
        mobileApp: 'App mobile',
        systemStatus: 'Stato del sistema',
        mcp: 'MCP',
        fxRate: 'Cambio della banca centrale',
        revenueSummary: 'Riepilogo',
        tabs: {
            transfer: 'Bonifico',
            card: 'Carta',
            paytr: 'Registri PayTR',
            sources: 'Fonti',
            server: 'Server',
            mobile: 'Mobile',
        },
    },
    login: {
        metaTitle: 'Accesso amministratore della piattaforma',
        title: 'Amministratore della piattaforma',
        description:
            'Acceda per gestire le aziende e le impostazioni di Messora.',
        submit: 'Accedi',
        verifyTitle: 'Autenticazione a due fattori',
        verifyDescription:
            'Inserisca il codice di 6 cifre dell’app di autenticazione o un codice di recupero.',
        verifySubmit: 'Verifica',
        useRecovery: 'Usa un codice di recupero',
        useApp: 'Usa l’app di autenticazione',
        bootstrapHint:
            'Non esiste ancora un amministratore della piattaforma. Apra il link stampato da `messora migrate` o esegua `messora admin create`.',
    },
    bootstrap: {
        metaTitle: 'Crea l’amministratore della piattaforma',
        title: 'Crea il primo amministratore della piattaforma',
        description:
            'Questo link monouso crea l’account che gestisce la piattaforma. Subito dopo si configura l’autenticazione a due fattori.',
        submit: 'Crea amministratore',
        missing:
            'Questo link è incompleto. Usi il link completo dal log della migrazione.',
        done: 'Esiste già un amministratore della piattaforma. Acceda.',
    },
    enroll: {
        metaTitle: 'Configura l’autenticazione a due fattori',
        title: 'Configura l’autenticazione a due fattori',
        description:
            'Gli amministratori della piattaforma devono usare un’app di autenticazione. Scansioni il codice, poi inserisca il codice di 6 cifre mostrato.',
        start: 'Mostra il codice QR',
        secret: 'Oppure inserisca questa chiave: {secret}',
        code: 'Codice dell’app',
        confirm: 'Attiva',
        codesTitle: 'Salvi i codici di recupero',
        codesBody:
            'Ogni codice consente un accesso se perde il telefono. Vengono mostrati solo ora.',
        continue: 'Vai al pannello',
    },
    overview: {
        title: 'Panoramica',
    },
    tenants: {
        title: 'Aziende',
        description:
            'Ogni spazio di lavoro della piattaforma, dal più recente.',
        search: 'Cerca per nome, indirizzo o dominio',
        allStatuses: 'Tutti gli stati',
        region: {
            source: {
                owner: 'scelta dal titolare',
                signup: 'scelta alla registrazione',
                derived: 'dedotta dalla lingua',
                admin: 'impostata da un admin',
                backfill: 'compilata automaticamente',
            },
            allRegions: 'Tutte le regioni',
            allSources: 'Qualsiasi origine',
            needsReview: 'Da verificare',
            change: 'Modifica',
            confirm: 'Conferma',
            title: 'Modifica la regione dell’azienda',
            warning:
                'La regione determina valuta e imposta. I documenti esistenti mantengono la loro valuta; le nuove fatture proforma usano valuta e imposta della nuova regione. Entrambi i registri di audit registrano la modifica e il motivo.',
            country: 'Paese',
            reason: 'Motivo',
            save: 'Modifica regione',
        },
        create: 'Nuova azienda',
        empty: 'Nessuna azienda corrispondente.',
        more: 'Carica altro',
        columns: {
            name: 'Azienda',
            address: 'Indirizzo',
            status: 'Stato',
            subscription: 'Abbonamento',
            members: 'Membri',
            created: 'Creata',
            region: 'Regione',
        },
        status: {
            active: 'Attiva',
            suspended: 'Sospesa',
            deleted: 'Eliminata',
        },
        subscription: {
            trial: 'Prova',
            active: 'Attivo',
            past_due: 'Scaduto',
            read_only: 'Sola lettura',
            canceled: 'Annullato',
        },
        trialEnds: 'La prova termina il {date}',
        createTitle: 'Nuova azienda',
        createDescription:
            'Apre lo spazio di lavoro sul proprio sottodominio. Con un indirizzo del proprietario, l’invito parte subito.',
        name: 'Nome dell’azienda',
        slug: 'Indirizzo',
        ownerEmail: 'E-mail del proprietario (facoltativa)',
        trialDays: 'Giorni di prova',
        trialDaysHint: '0 avvia senza prova.',
        language: 'Lingua dello spazio di lavoro',
        created: 'Azienda creata.',
        acceptLink: 'Link di invito (mostrato una volta)',
        acceptLinkHint:
            'È stato inviato per e-mail se l’e-mail è configurata. Altrimenti lo condivida.',
        copy: 'Copia',
        copied: 'Copiato.',
    },
    tenant: {
        back: 'Tutte le aziende',
        open: 'Apri il pannello',
        details: 'Dettagli',
        detailsHint: 'Nome, stato dell’abbonamento e prova dell’azienda.',
        rename: 'Rinomina',
        save: 'Salva',
        saved: 'Salvato.',
        trialEnd: 'Fine della prova',
        clearTrial: 'Cancella',
        noTrial: 'Nessuna fine della prova',
        subscription: 'Abbonamento',
        suspend: 'Sospendi',
        unsuspend: 'Revoca sospensione',
        suspendTitle: 'Sospendere {name}?',
        suspendBody:
            'Ogni indirizzo dell’azienda risponde "sospeso" finché non revoca la sospensione. I dati restano.',
        reason: 'Motivo',
        suspended: 'Sospesa: {reason}',
        unsuspended: 'Sospensione revocata.',
        inviteOwner: 'Invita proprietario',
        inviteTitle: 'Invita un proprietario',
        invited: 'Invito creato.',
        domains: 'Domini',
        addDomain: 'Aggiungi dominio personalizzato',
        domainName: 'Dominio',
        domainHint: 'ad es. panel.example.com',
        verify: 'Verifica ora',
        makePrimary: 'Imposta come indirizzo principale',
        remove: 'Rimuovi',
        removeTitle: 'Rimuovere {domain}?',
        removeBody: 'L’azienda smette di rispondere a questo indirizzo.',
        removeAddress: 'Rimuovi indirizzo',
        removeMain:
            'È l’indirizzo principale: link ed e-mail useranno l’indirizzo rimasto dell’azienda o quello condiviso.',
        dnsRecords: 'Record DNS',
        primary: 'Principale',
        verified: 'Verificato',
        pending: 'In attesa del DNS',
        subdomain: 'Sottodominio',
        notServing: 'Non risponde (piano)',
        hosting: 'Indirizzi',
        addressesHint:
            'L’azienda funziona all’indirizzo condiviso e ai propri indirizzi. Ognuno dei propri può essere rimosso.',
        sharedHint: 'Aperto a tutte le aziende, non si può rimuovere.',
        ownHosts: 'Indirizzi propri (Enterprise)',
        sharedOnly: 'Solo indirizzo condiviso',
        sharedUrl: 'Indirizzo condiviso',
        linksUrl: 'Link ed e-mail',
        subdomainSlug: 'Nome del sottodominio',
        subdomainEnable: 'Attiva sottodominio',
        subdomainRename: 'Rinomina sottodominio',
        subdomainSaved: 'Sottodominio salvato.',
        ownHostsKurumsal:
            'Gli indirizzi propri (sottodominio e domini personalizzati) sono riservati al piano Enterprise. Questa azienda lavora sull’indirizzo condiviso.',
        ownHostsPaused:
            'Il piano non include più indirizzi propri: vengono conservati ma non rispondono, e tornano attivi con il piano Enterprise.',
        custom: 'Personalizzato',
        dns: {
            intro: 'Aggiunga questi due record nel pannello DNS del dominio (Spaceship, GoDaddy, Cloudflare, …).',
            routing: '1. Instradamento',
            routingHint: 'Indirizza i visitatori a Messora.',
            verification: '2. Verifica della proprietà',
            verificationHint:
                'Dimostra che il dominio è Suo. Una volta aggiunto, prema “Verifica ora”.',
            type: 'Tipo',
            host: 'Nome (Host)',
            value: 'Valore',
            fullName: 'Nome completo: {name}',
            hostWarning:
                'Inserisca solo il nome breve. La maggior parte dei pannelli aggiunge {zone} automaticamente; il nome completo creerebbe il record con il nome sbagliato.',
            apex: 'Questo è un dominio radice: la maggior parte dei pannelli rifiuta un CNAME su @. Usi un record ALIAS/ANAME se il Suo provider lo offre, oppure aggiunga un sottoindirizzo come www.',
            lastCheck: 'Ultima verifica {time}: {error}',
            verified:
                'Proprietà verificata. L’indirizzo funziona finché il record di instradamento resta configurato.',
        },
        txtHint:
            'Aggiunga questo record TXT presso il provider DNS del dominio, poi prema "Verifica ora":',
        support: 'Accesso di assistenza',
        supportTitle: 'Apri il pannello dell’azienda',
        supportBody:
            'Una sessione a tempo limitato registrata nel registro di controllo dell’azienda; il suo pannello mostra un banner per tutta la durata.',
        supportReason: 'Motivo (mostrato all’azienda)',
        supportMinutes: 'Minuti',
        supportWrite: 'Consenti modifiche (altrimenti sola lettura)',
        supportStart: 'Apri pannello',
        supportStarted: 'Sessione di assistenza aperta in una nuova scheda.',
        members: '{count} membro|{count} membri',
    },
    users: {
        region: 'Regione',
        title: 'Account',
        description: 'Le persone di tutte le aziende.',
        search: 'Cerca per e-mail o nome',
        empty: 'Nessun account corrispondente.',
        columns: {
            name: 'Nome',
            email: 'E-mail',
            status: 'Stato',
            memberships: 'Aziende',
            lastLogin: 'Ultimo accesso',
        },
        admin: 'Amministratore della piattaforma',
        unverified: 'Non verificato',
        resetRequired: 'Nuova password richiesta',
        mfa: '2FA',
        locked: 'Bloccato',
        active: 'Attivo',
        disabled: 'Disattivato',
        never: 'Mai',
    },
    purge: {
        button: 'Elimina definitivamente',
        section: 'Eliminazione definitiva',
        sectionHint: 'Per test e prove. Non si può annullare.',
        suspendFirst: 'Per eliminarla, sospendi prima l’azienda.',
        title: 'Eliminare definitivamente {name}?',
        companyBody:
            'Vengono eliminati tutti i record, i file e i dati di ricerca dell’azienda. Nessuno riceve e-mail o notifiche. Non si può annullare.',
        endedBody:
            'Elimina i contatti, le conversazioni e i file dello spazio di lavoro e gli account che appartengono solo a esso. La data e i pagamenti vengono controllati di nuovo subito prima dell’eliminazione. L’operazione è irreversibile.',
        keepsRecords:
            'Fatture, pagamenti e contratti accettati che la legge impone di conservare restano.',
        accountBody:
            'Vengono eliminati l’account e tutto ciò che vi è collegato. Quanto scritto dalla persona nelle aziende resta senza nome. Non si può annullare.',
        checking: 'Conteggio di ciò che verrebbe eliminato…',
        checkFailed: 'Conteggio non riuscito. Riprova.',
        again: 'Riprova',
        rows: 'Record',
        files: 'File',
        search: 'Dati di ricerca',
        accounts: 'Account',
        tables: 'Mostra {count} tabella|Mostra {count} tabelle',
        includeAccounts:
            'Elimina anche {count} account presente solo in questa azienda|Elimina anche {count} account presenti solo in questa azienda',
        includeAccountsHint:
            'Se disattivato, questi account restano senza azienda.',
        type: 'Digita {value} per confermare',
        running: 'Eliminazione…',
        done: '{name} è stato eliminato definitivamente.',
        failed: 'L’eliminazione non è terminata. Puoi avviarla di nuovo.',
        blocked: 'Impossibile eliminare',
        blockers: {
            first_company: 'È l’azienda della piattaforma stessa.',
            company_active: 'L’azienda è attiva. Sospendila prima.',
            issued_invoices:
                'Ha {count} fattura emessa.|Ha {count} fatture emesse.',
            received_payments:
                'Ha {count} pagamento ricevuto.|Ha {count} pagamenti ricevuti.',
            platform_admin:
                'L’account è un amministratore della piattaforma. Rimuovi prima l’accesso.',
            sole_owner:
                'Unico proprietario di {count} azienda. Nomina un altro proprietario o elimina prima quell’azienda.|Unico proprietario di {count} aziende. Nomina altri proprietari o elimina prima quelle aziende.',
            not_due:
                'Lo spazio di lavoro è di nuovo attivo o la sua data non è arrivata.',
            payment_pending:
                'Un pagamento di questa azienda è in elaborazione. Lo concluda prima.',
        },
    },
    user: {
        back: 'Tutti gli account',
        memberships: 'Appartenenze',
        none: 'Non è membro di alcuna azienda.',
        companies: 'Aziende',
        twoFactor: 'Due fattori',
        sessions: 'Sessioni aperte',
        sessionsHint: 'Dove la persona è connessa ora.',
        noSessions: 'Nessuna sessione aperta.',
        mobileApp: 'App mobile',
        devices: 'Dispositivi con l’app',
        joined: 'Entrato il {date}',
        account: 'Account',
        number: 'Numero account',
        signIn: 'Metodi di accesso',
        password: 'Password',
        passwordSet: 'Impostata',
        linked: 'Account collegati',
        history: 'Azioni degli amministratori',
        historyHint:
            'Ciò che il team della piattaforma ha fatto su questo account.',
        noHistory: 'Nessuna azione su questo account.',
        disable: 'Disattiva account',
        enable: 'Attiva account',
        disableTitle: 'Disattivare {email}?',
        disableBody:
            'La persona viene disconnessa ovunque e non può accedere ad alcuna azienda finché non riattiva l’account.',
        resetMfa: 'Reimposta l’autenticazione a due fattori',
        resetMfaTitle: 'Reimpostare l’autenticazione a due fattori di {email}?',
        resetMfaBody:
            'Solo per chi ha perso il dispositivo e i codici di recupero. Prima verifichi l’identità, con un canale diverso da quello della richiesta.',
        resetMfaCheck: 'Come è stata verificata l’identità?',
        resetMfaCheckExample:
            'Ad es. richiamata al numero registrato dell’azienda, partita IVA confrontata',
        resetMfaCheckHint:
            'Almeno 10 caratteri. Visibile solo nel registro di audit della piattaforma. Non scriva numeri di documento né il contenuto di documenti.',
        resetMfaReasonExample: 'Ad es. telefono e codici di recupero persi',
        resetMfaReasonHint:
            'Almeno 10 caratteri. Lo vede anche l’azienda della persona nel registro di audit.',
        resetMfaSummary:
            '{email}: tutte le sessioni terminano, la persona riceve via e-mail un link per una nuova password e riconfigura l’autenticazione a due fattori al prossimo accesso.',
        resetMfaDoneTitle: 'Autenticazione a due fattori reimpostata',
        resetMfaDone:
            'È stata inviata un’e-mail a {email}. Con il link la persona imposta una nuova password e accede.',
        forceReset: 'Richiedi una nuova password',
        forceResetTitle: 'Richiedere una nuova password?',
        forceResetBody:
            'Tutte le sessioni terminano e la persona riceve un link di ripristino. L’accesso torna a funzionare con la nuova password. L’autenticazione a due fattori resta attiva: non aiuta chi ha perso il dispositivo di autenticazione.',
        done: 'Fatto.',
    },
    support: {
        title: 'Sessioni di assistenza',
        description:
            'Ogni volta che un amministratore della piattaforma ha aperto il pannello di un’azienda.',
        empty: 'Ancora nessuna sessione di assistenza.',
        columns: {
            company: 'Azienda',
            admin: 'Amministratore',
            reason: 'Motivo',
            access: 'Accesso',
            window: 'Periodo',
        },
        end: 'Termina ora',
        ended: 'Terminata.',
        active: 'Attiva',
        readOnly: 'Sola lettura',
        write: 'Modifiche consentite',
    },
    settings: {
        title: 'Impostazioni piattaforma',
        description: 'Impostazioni valide per l’intera piattaforma.',
        signup: 'Registrazione autonoma',
        signupHint:
            'Chiunque può aprire un’azienda (prova di 14 giorni) sull’indirizzo della piattaforma.',
        addresses: 'Indirizzi',
        baseDomain: 'Dominio di base',
        adminUrl: 'Pannello di amministrazione',
        platformUrl: 'Indirizzo di registrazione',
        configured: 'Configurato',
        notConfigured: 'Non configurato',
        replyTo: 'Indirizzo di risposta',
        replyToHint:
            'Dove arrivano le risposte alle e-mail della piattaforma (facoltativo).',
        saved: 'Impostazioni salvate.',
        notSet: 'Non impostato',
    },
    metaRates: {
        title: 'Listino Meta',
        description:
            'Un unico listino per l’intera piattaforma; ogni azienda calcola il prezzo dei propri messaggi con esso.',
    },
    aiPrices: {
        title: 'Prezzi Ora',
        description:
            'Un’unica tabella prezzi per l’intera piattaforma; da essa si calcolano i costi Ora di ogni azienda.',
    },
    audit: {
        title: 'Registro di controllo',
        description:
            'Cosa hanno fatto gli amministratori della piattaforma, dal più recente.',
        empty: 'Nessuna voce.',
        columns: {
            when: 'Quando',
            who: 'Chi',
            action: 'Azione',
            company: 'Azienda',
            details: 'Dettagli',
        },
        more: 'Carica altro',
    },
    techProvider: {
        statuses: { ok: 'OK', warning: 'Avviso', error: 'Errore' },
        title: 'Meta Tech Provider',
        description:
            'L’app Meta di Messora, con cui le aziende collegano WhatsApp tramite Embedded Signup (“Collega con Meta”).',
        switch: 'Collega con Meta',
        ownApp: 'App Meta dell’azienda',
        ownAppHint:
            'Se attivo, le aziende possono collegarsi anche manualmente con una propria app Meta. Se disattivo, i nuovi numeri si collegano solo tramite Meta; i numeri già collegati continuano a funzionare.',
        switchHint:
            'Quando è attivo, ogni azienda vede “Collega con Meta”. Lo attivi solo dopo che Meta ha approvato Messora come Tech Provider. Disattivandolo si fermano anche gli eventi delle aziende collegate in questo modo.',
        ready: 'Configurato',
        incomplete: 'Incompleto',
        app: 'App Meta di Messora',
        appHint:
            'ID app e segreto dell’app (Impostazioni app → Di base), la configurazione di Embedded Signup (Facebook Login for Business → Configurazioni) e un token utente di sistema del business di Messora. I segreti vengono memorizzati in forma crittografata e non vengono mai mostrati.',
        appId: 'ID app',
        configurationId: 'ID configurazione Embedded Signup',
        businessId: 'ID del portfolio business',
        businessIdHint:
            'L’azienda Meta di Messora. I nostri numeri vengono elencati dai suoi account WhatsApp.',
        appSecret: 'Segreto dell’app',
        systemToken: 'Token utente di sistema',
        secretPlaceholder: 'Lasci vuoto per mantenere',
        version: 'Versione Graph API',
        scopes: 'L’App Review deve concedere: {scopes}.',
        saved: 'Impostazioni Tech Provider salvate.',
        webhook: 'Webhook',
        webhookHint:
            'Inserisca questi valori in WhatsApp → Configurazione dell’app e sottoscriva i campi (almeno messages). Ogni azienda collegata tramite Messora usa questo unico indirizzo.',
        callbackUrl: 'URL di callback',
        verifyToken: 'Token di verifica',
        rotate: 'Nuovo token di verifica',
        unrouted: 'Eventi per account sconosciuti dall’avvio dell’API: {count}',
        test: 'Verifica con Meta',
        testHint:
            'Verifica le credenziali dell’app e il token utente di sistema (debug_token), l’ID configurazione e l’iscrizione ai webhook dell’app.',
        testButton: 'Verifica',
        coexistence: {
            title: 'Numeri che restano sul telefono (coesistenza)',
            hint: 'Le aziende possono collegare un numero e continuare a usarlo nell’app WhatsApp Business. Non lo attivi per i clienti finché una prova con un vero numero turco non è riuscita. La disattivazione non tocca i numeri collegati.',
            nobody: 'Attivo, ma nessuno spazio di lavoro è scelto; nessuno lo vede.',
        },
        keys: {
            coexistence: 'Numeri che restano sul telefono',
            app: 'App',
            configuration: 'Configurazione',
            system_user_token: 'Token utente di sistema',
            webhook: 'Webhook',
        },
        codes: {
            tp_coexistence_ok:
                'L’app è iscritta a tutti i campi webhook necessari per questi numeri.',
            tp_coexistence_fields:
                'Per questi numeri, iscriva il webhook anche a: {missing}.',
            tp_app_ok: 'Meta ha accettato ID app e segreto dell’app.',
            tp_app_missing:
                'Inserisca ID app e segreto dell’app dell’app Meta di Messora.',
            tp_app_invalid:
                'Meta ha rifiutato le credenziali dell’app: {detail}',
            tp_configuration_ok:
                'Un ID configurazione Embedded Signup è impostato.',
            tp_configuration_missing:
                'Crei una configurazione Embedded Signup e ne inserisca l’ID.',
            tp_system_token_ok:
                'Il token utente di sistema è valido con tutte le autorizzazioni.',
            tp_system_token_missing:
                'Nessun token utente di sistema del business di Messora memorizzato.',
            tp_system_token_invalid:
                'Secondo Meta il token utente di sistema non è valido: {detail}',
            tp_system_token_other_app:
                'Il token utente di sistema appartiene all’app {token_app}, non a {app_id}.',
            tp_system_token_scopes:
                'Al token utente di sistema manca {missing}.',
            tp_subscription_ok:
                'Il webhook dell’app punta all’indirizzo Tech Provider di Messora.',
            tp_subscription_missing:
                'L’app non ha un webhook per gli account WhatsApp Business; inserisca {callback_url} con il token di verifica.',
            tp_subscription_url:
                'Il webhook dell’app punta a {current}, non a {callback_url}.',
            tp_subscription_inactive:
                'Il webhook WhatsApp dell’app non è attivo.',
            tp_subscription_fields:
                'Il webhook dell’app non sottoscrive il campo messages.',
            tp_subscription_error:
                'Meta non ha restituito le iscrizioni ai webhook dell’app: {detail}',
        },
    },
};
export default platform;

import type { Messages } from '../en';

/** The platform admin panel's shell, lists and settings. */
const admin: Messages['admin'] = {
    shell: {
        home: 'Home amministrazione piattaforma',
        detail: 'Dettagli',
        shortcuts: 'Scorciatoie da tastiera',
        language: 'Lingua',
        light: 'Chiaro',
        dark: 'Scuro',
        system: 'Sistema',
    },
    nav: {
        failedJobs: 'Job non riusciti',
        onboardings: 'Onboarding Tech Provider',
    },
    table: {
        all: 'Tutti',
        status: 'Stato',
        dates: 'Date',
        from: 'Dal',
        to: 'Al',
        clearDates: 'Cancella date',
        clearFilters: 'Rimuovi filtri',
        filters: 'Filtri',
        reasonHint: 'Scriva almeno {min} caratteri.',
        csv: 'CSV',
        open: 'Apri',
        details: 'Dettagli',
        copyId: 'Copia ID',
        emptyHint: 'Provi un’altra ricerca o rimuova i filtri.',
    },
    tenants: {
        allPlans: 'Tutti i piani',
        allSubscriptions: 'Tutti gli abbonamenti',
        noPlan: 'Nessun piano (predefinito)',
        visit: 'Apri il pannello dell’azienda',
    },
    users: {
        anyMfa: 'Qualsiasi 2FA',
        mfaOn: '2FA attiva',
        mfaOff: '2FA disattivata',
        anyRole: 'Qualsiasi ruolo',
        notAdmin: 'Non amministratore della piattaforma',
        copyEmail: 'Copia indirizzo e-mail',
    },
    audit: {
        search: 'Cerca amministratore, azione o modifiche',
        allAreas: 'Tutte le aree',
        filterAction: 'Solo questa azione',
        entity: 'Record',
        areas: {
            tenant: 'Aziende',
            domain: 'Domini',
            support: 'Supporto',
            user: 'Account',
            plan: 'Piani',
            billing: 'Fatturazione',
            platform: 'Impostazioni della piattaforma',
            tech_provider: 'Tech Provider',
        },
    },
    support: {
        ended: 'Terminato',
        endSelected: 'Termina selezionati',
        opened: 'Aperto',
        expires: 'Scade',
    },
    requests: { search: 'Cerca azienda o richiedente' },
    payments: {
        search: 'Cerca mittente, descrizione o riferimento',
        amount: 'Importo',
        received: 'Ricevuto',
        sender: 'Mittente',
        description: 'Descrizione',
        match: 'Abbina',
        candidates: '{count} candidato|{count} candidati',
        matchManually: 'Abbina manualmente',
    },
    proformas: {
        search: 'Cerca numero, riferimento o azienda',
        due: 'Scadenza',
        copyReference: 'Copia riferimento di pagamento',
    },
    invoices: {
        search: 'Cerca numero o azienda',
        proforma: 'Proforma',
    },
    aiKeys: { models: 'Modelli', checked: 'Ultimo controllo' },
    domains: {
        empty: 'Ancora nessun indirizzo.',
        kind: 'Tipo',
        checked: 'Ultimo controllo',
        noAction: 'Nulla da fare: l’indirizzo è verificato.',
    },
    jobs: { platform: 'Piattaforma' },
    onboardings: {
        title: 'Onboarding Tech Provider',
        description:
            'L’Embedded Signup di ogni azienda con l’app Meta di Messora: a che punto è, cosa non è riuscito e quante volte è stato tentato.',
        detailHint:
            'I {count} passaggi dell’Embedded Signup e cosa è successo in ciascuno.',
        search: 'Cerca azienda, WABA, numero o nome',
        empty: 'Ancora nessun onboarding.',
        emptyHint:
            'Compaiono qui quando un’azienda connette WhatsApp tramite Messora.',
        disabled: 'Tech Provider è disattivato',
        disabledHint:
            'Le aziende connettono solo le proprie app Meta. Attivi Tech Provider (dopo l’approvazione di Meta) per seguire qui gli onboarding.',
        status: {
            running: 'In corso',
            failed: 'Non riuscito',
            completed: 'Completato',
            cancelled: 'Abbandonato',
        },
        columns: {
            company: 'Azienda',
            phone: 'ID numero di telefono',
            step: 'Passaggio',
            status: 'Stato',
            error: 'Errore',
            attempts: 'Tentativi',
            updated: 'Aggiornato',
        },
        done: 'Fatto',
        steps: {
            exchange: {
                name: 'Scambio del codice',
                hint: 'Il codice monouso di Meta diventa il token aziendale; WABA e numero vengono verificati con esso.',
            },
            claim: {
                name: 'Acquisizione',
                hint: 'La WABA viene instradata all’azienda e il suo account salvato (disattivato fino alla fine).',
            },
            subscribe: {
                name: 'Iscrizione ai webhook',
                hint: 'L’app di Messora si iscrive ai webhook della WABA.',
            },
            register: {
                name: 'Registrazione del numero',
                hint: 'Il numero viene registrato per la Cloud API con il suo PIN di verifica in due passaggi.',
            },
            sync_contacts: {
                name: 'Richiesta dei contatti al telefono',
                hint: 'Richiede i contatti all’app WhatsApp Business. Meta lo accetta una volta per numero, entro 24 ore.',
            },
            sync_history: {
                name: 'Richiesta della cronologia delle chat al telefono',
                hint: 'Richiede all’app WhatsApp Business le chat degli ultimi 6 mesi. Se rifiutato, si riprova per 24 ore.',
            },
            finish: {
                name: 'Completamento',
                hint: 'Vengono letti i numeri e lo stato del token e l’account diventa operativo.',
            },
        },
        timeline: 'Passaggi',
        actions: 'Azioni',
        business: 'ID business',
        pin: 'PIN',
        pinGenerated: 'Generato da Messora',
        pinOwn: 'Scelto dall’azienda',
        started: 'Avviato',
        completed: 'Completato',
        openCompany: 'Apri l’azienda',
        retry: 'Riprova dal passaggio non riuscito',
        retried: 'Onboarding eseguito di nuovo.',
        abandon: 'Segna come abbandonato',
        abandoned: 'Onboarding segnato come abbandonato.',
        abandonTitle: 'Segnare questo onboarding come abbandonato?',
        abandonBody:
            'Viene annullato come farebbe l’azienda: l’app di Messora lascia la WABA, l’instradamento viene rimosso e un account senza cronologia viene eliminato.',
        losesData:
            'Contatti e chat dal telefono potrebbero essere ancora in arrivo. Se contrassegna questa connessione come abbandonata, ciò che è in arrivo va perso e non può essere richiesto di nuovo per questo numero.',
        reason: 'Motivo (registro di controllo, facoltativo)',
        codeRequired:
            'Lo scambio del codice non è riuscito: il codice di Meta funziona una sola volta, quindi l’azienda deve connettersi di nuovo con Meta dal proprio pannello.',
    },
    plans: {
        month: 'mese',
        tenantCount: '{count} azienda|{count} aziende',
        compare: 'Tutti i piani a confronto',
        visibility: 'Visibilità',
        showTenants: 'Aziende con questo piano',
        empty: 'Ancora nessun piano.',
        editHint:
            'Chiave {key} · 1 azienda con questo piano. Le modifiche arrivano entro 30 secondi.|Chiave {key} · {count} aziende con questo piano. Le modifiche arrivano entro 30 secondi.',
        saved: 'Tutte le modifiche salvate',
        fixErrors: 'Correggi prima i campi evidenziati.',
        publicHint:
            'Elencato nella pagina dei prezzi e nel confronto dei piani degli spazi di lavoro.',
        customPricingHint:
            'Mostrato come “su offerta”; i prezzi qui sotto restano come riferimento.',
        yearlyHint: 'Senza un prezzo annuale, un anno costa dieci mesi.',
        yearlyWarning: 'Il prezzo annuale supera dodici pagamenti mensili.',
        planned: 'In arrivo',
        previewHint: 'Come appare il piano nella pagina pubblica dei prezzi.',
        previewHidden: 'Non pubblico: nascosto nella pagina dei prezzi',
        previewStart: 'Inizia la prova gratuita',
        previewContact: 'Contatta le vendite',
        tabs: {
            general: 'Generale',
            pricing: 'Prezzi',
            limits: 'Limiti',
            features: 'Funzionalità',
            extensions: 'Estensioni',
            tiers: 'Fasce di contatti',
            preview: 'Anteprima',
            history: 'Cronologia',
        },
        sections: {
            identity: 'Nome e descrizione',
            identityHint:
                'Mostrati alle aziende e nella pagina dei prezzi nella loro lingua.',
            visibility: 'Disponibilità',
            pricing: 'Prezzi di listino',
            pricingHint:
                'In dollari statunitensi. Le impostazioni di fatturazione stabiliscono se l’imposta è inclusa. Vuoto: non mostrato e non venduto.',
        },
        limitGroups: {
            workspace: 'Spazio di lavoro',
            messaging: 'Messaggistica',
            ai: 'IA',
            api: 'API e webhook',
        },
        featureGroups: {
            messaging: 'Messaggistica',
            ai: 'IA',
            integrations: 'Integrazioni',
            workspace: 'Spazio di lavoro',
            mcp: 'Pacchetti di strumenti MCP',
            automation: 'Automazione',
        },
        marketExtension: 'Estensione del Market: {key}',
        featureNames: {
            mcp_server: 'Server MCP',
            ai_assistant: 'Assistente IA',
        },
        featureHints: {
            mcp_server:
                'Claude, ChatGPT, Cursor e altri client IA lavorano con lo spazio di lavoro tramite MCP (pacchetti di strumenti in base al piano).',
            ai_assistant:
                'L’assistente nel pannello che esegue gli stessi strumenti con le chiavi IA e i crediti di Messora.',
        },
        units: {
            count: 'elementi',
            per_second: '/ secondo',
            per_minute: '/ minuto',
            per_month: '/ mese',
            bytes: 'GiB',
            credits: 'crediti / mese',
        },
        errors: {
            key: 'Lettere minuscole, cifre, - e _; 2–31 caratteri, iniziando con una lettera.',
            required: 'Obbligatorio.',
            tooLong: 'Troppo lungo.',
            price: 'Un prezzo come 29 o 29.50.',
            limit: 'Un numero intero, 0 o superiore.',
        },
        tiers: {
            title: 'Fasce di contatti',
            placeholder:
                'Le fasce di contatti con i relativi moltiplicatori di prezzo si gestiscono qui quando saranno attivati i pagamenti con carta.',
        },
    },
    admins: {
        nav: 'Amministratori della piattaforma',
        title: 'Amministratori della piattaforma',
        description:
            'Le persone che possono accedere a questo pannello. Per aggiungerne o rimuoverne una servono un motivo e un codice di autenticazione.',
        listTitle: 'Amministratori',
        name: 'Nome',
        email: 'E-mail',
        mfa: 'Doppio fattore',
        mfaOn: 'Attivo',
        mfaOff: 'Non ancora configurato',
        lastLogin: 'Ultimo accesso',
        since: 'Amministratore dal',
        never: 'Mai',
        you: 'Lei',
        disabled: 'Disattivato',
        addTitle: 'Aggiungi un amministratore',
        addDescription:
            'La persona deve avere un account Messora. Non viene inviato alcun invito: chi non ha un account si registra prima.',
        emailPlaceholder: 'nome@esempio.it',
        add: 'Aggiungi amministratore',
        remove: 'Rimuovi',
        removeTitle:
            'Rimuovere {email} dagli amministratori della piattaforma?',
        removeBody:
            'Le sue sessioni del pannello di amministrazione terminano subito. Account e spazi di lavoro restano invariati.',
        selfHint: 'Non può rimuovere sé stesso.',
        lastHint: 'L’ultimo amministratore attivo non può essere rimosso.',
        addReason: 'ad es. entra nel team di supporto',
        removeReason: 'ad es. ha lasciato il team',
        addSummary:
            '{email} potrà vedere e modificare tutto nel pannello di amministrazione.',
        addedTitle: 'Amministratore aggiunto',
        addedReady:
            '{email} ora può accedere qui con la propria password e il proprio codice di autenticazione.',
        addedSetup:
            '{email} ora può accedere qui. Al primo accesso configurerà la verifica in due passaggi.',
        removedTitle: 'Amministratore rimosso',
        removedBody:
            '{email} non può più accedere qui. Le sessioni aperte sono state chiuse.',
    },
    stepUp: {
        step: 'Passaggio {n} di 2',
        reason: 'Motivo',
        reasonHint: 'Almeno 3 caratteri. Resta nel registro di controllo.',
        code: 'Codice dell’app di autenticazione',
        codeHint:
            'Il codice di sei cifre. Non succede nulla finché non conferma con esso.',
        codeRetry:
            'Non è stato modificato nulla. Ogni codice vale una sola volta: attenda il successivo nell’app e lo inserisca.',
    },
    settings: {
        saved: 'Impostazioni salvate.',
        unsaved: 'Modifiche non salvate',
        reset: 'Annulla modifiche',
        leaveUnsaved:
            'Ci sono modifiche non salvate. Lasciare comunque la pagina?',
        leave: 'Esci senza salvare',
        groups: {
            access: 'Accesso',
            messaging: 'Messaggistica e IA',
            billing: 'Fatturazione',
            website: 'Brand e sito web',
            platform: 'Piattaforma',
            alerts: 'Monitoraggio',
        },
        nav: {
            general: 'Registrazione e indirizzi',
            flags: 'Feature flag',
            branding: 'Brand e supporto',
            legal: 'Pagine legali',
            limits: 'Uso equo',
            media: 'File e contenuti multimediali',
            alerts: 'Avvisi',
        },
        signup: {
            title: 'Prova',
            description:
                'Per quanto tempo i nuovi spazi di lavoro provano Messora (registrazione e aziende create qui).',
            trialDays: 'Giorni di prova',
            trialDaysHint:
                '1–90 giorni. Le aziende già in prova mantengono la loro data di fine.',
        },
        branding: {
            pageTitle: 'Brand e aspetti legali',
            pageDescription:
                'Il nome di Messora, i link al sito e al supporto e le pagine legali. Compaiono nelle e-mail e nelle schermate di accesso.',
            description:
                'Intestazioni e piè di pagina delle e-mail usano questi dati; le e-mail degli spazi di lavoro mostrano comunque il nome dell’azienda.',
            identity: 'Nome e azienda',
            links: 'Sito web e supporto',
            product_name: 'Nome del prodotto',
            company_name: 'Ragione sociale',
            company_nameHint: 'Nel piè di pagina di ogni e-mail.',
            company_address: 'Indirizzo postale (facoltativo)',
            website_url: 'Sito web',
            support_url: 'Pagina di supporto',
            support_urlHint: 'Il link “Serve aiuto?” di ogni e-mail.',
            help_url: 'Centro assistenza',
            help_urlHint:
                'Collegato dalle schermate di accesso. Vuoto: la pagina di supporto.',
            status_url: 'Pagina di stato (facoltativa)',
            support_email: 'E-mail di supporto (facoltativa)',
        },
        legal: {
            description:
                'Le pagine a cui rimandano le schermate di accesso e registrazione e le e-mail. Solo indirizzi https.',
            privacy_url: 'Informativa sulla privacy',
            terms_url: 'Termini di servizio',
            cookies_url: 'Cookie policy (facoltativa)',
            data_request_url: 'Modulo di richiesta dati (facoltativo)',
            kvkk_url: 'Informativa KVKK (facoltativa)',
            kvkk_urlHint:
                'Mostrata alle persone con regione Turchia; se vuota il link è nascosto.',
            data_request_urlHint:
                'È anche l’indirizzo per la cancellazione dei dati comunicato a Meta.',
        },
        fairness: {
            pageTitle: 'Uso equo',
            pageDescription:
                'Tutte le aziende condividono gli stessi server. Questi due limiti evitano che un’azienda molto attiva faccia aspettare le altre.',
            title: 'Limiti per azienda',
            description:
                'Uguali per ogni azienda. Una modifica salvata si applica entro mezzo minuto.',
            share: 'Quota di un’azienda nei momenti di carico',
            shareHint: '5–100%. Predefinito 50%.',
            mps: 'Massimo di messaggi di campagna al secondo',
            mpsHint:
                'Tutte le campagne dell’azienda insieme. Predefinito 200; 0 toglie il limite.',
            shareExample:
                'Esempio: se il server può svolgere 20 lavori insieme, nei momenti di carico un’azienda ne occupa al massimo {n}.',
            mpsExample:
                'Esempio: una campagna a 10.000 persone dura circa {time} o più.',
            mpsNone: 'Nessun limite: valgono solo quelli del piano e di Meta.',
            guide: {
                title: 'Come funziona',
                shareTitle: 'Quota',
                share: 'Riguarda tutto il lavoro in background: invii, importazioni, automazioni. Vale solo quando il server è pieno; finché c’è spazio un’azienda può superarla.',
                mpsTitle: 'Velocità delle campagne',
                mps: 'Vale sempre e rallenta solo le campagne. Le risposte dalla posta in arrivo non ne risentono.',
                waitTitle: 'Al limite',
                wait: 'Nulla va perso e nulla fallisce. Il lavoro attende un momento e parte quando è il suo turno.',
                orderTitle: 'Altri limiti',
                order: 'Se il piano dell’azienda prevede una velocità più bassa, vale quella. Si applica anche il limite di Meta per numero.',
                whenTitle: 'Quando cambiarli',
                when: 'Li abbassi se i messaggi di altre aziende ritardano durante una grande campagna. Alzi la velocità se le campagne sono lente con il server libero.',
            },
        },
        media: {
            pageTitle: 'File e contenuti multimediali',
            pageDescription:
                'Limiti di caricamento al di sotto dei limiti del server (i limiti di Meta e dell’API restano il massimo).',
            title: 'Limiti di caricamento',
            description: 'Possono solo restringere i limiti integrati.',
            import_max_mb: 'File di importazione contatti',
            logo_max_kb: 'Logo dello spazio di lavoro',
            inbound_max_mb: 'File del cliente salvato',
            range: '{min}–{max} {unit}',
        },
        flags: {
            pageTitle: 'Feature flag',
            pageDescription:
                'Interruttori a livello di piattaforma per funzionalità in fase di rilascio. I piani decidono chi ottiene una funzionalità; un flag decide se esiste del tutto.',
            title: 'Flag',
            description:
                'Un flag disattivato nasconde la funzionalità in tutta la piattaforma; una volta attivo, compare negli spazi di lavoro il cui piano la include.',
            items: {
                oauth_github: {
                    name: 'Accesso con GitHub',
                    hint: 'Richiede l’app OAuth di GitHub.',
                },
                oauth_google: {
                    name: 'Accesso con Google',
                    hint: 'Richiede il client OAuth di Google.',
                },
                passkeys: {
                    name: 'Passkey',
                    hint: 'Accesso senza password con WebAuthn.',
                },
                global_search: {
                    name: 'Ricerca globale',
                    hint: 'La palette dei comandi su contatti, conversazioni e altro.',
                },
                web_push: {
                    name: 'Notifiche web push',
                    hint: 'Notifiche del browser oltre a e-mail e notifiche in-app.',
                },
                support_tickets: {
                    name: 'Richieste di assistenza',
                    hint: 'Feedback e richieste di supporto dal pannello.',
                },
                media_library: {
                    name: 'Libreria multimediale',
                    hint: 'La libreria di file condivisa dell’azienda.',
                },
                mcp_server: {
                    name: 'Server MCP',
                    hint: 'Un unico endpoint MCP con OAuth per i client IA.',
                },
                ai_assistant: {
                    name: 'Assistente IA',
                    hint: 'L’assistente nel pannello.',
                },
                status_page: {
                    name: 'Pagina di stato',
                    hint: 'status.messora.tech con il riepilogo pubblico.',
                },
            },
        },
    },
};
export default admin;

import type { Messages } from '../en';

/** Plans, usage and gated features. */
const plans: Messages['plans'] = {
    tab: 'Piano e utilizzo',
    title: 'Piano e utilizzo',
    description:
        'Il Suo piano, cosa include e quanto ne utilizza lo spazio di lavoro.',
    current: 'Piano attuale',
    defaultPlan: 'Piano predefinito',
    trialUntil:
        'La Sua prova termina il {date} (ancora {count} giorno).|La Sua prova termina il {date} (ancora {count} giorni).',
    trialEnd:
        'Senza un piano pagato lo spazio di lavoro diventa poi di sola lettura: potrà ancora vedere ed esportare i Suoi dati, ma gli invii si fermano.',
    overridden: 'Limiti personalizzati',
    overriddenHint:
        'Messora ha impostato limiti specifici per questo spazio di lavoro.',
    status: {
        trial: 'Prova',
        active: 'Attivo',
        past_due: 'Pagamento dovuto',
        read_only: 'Sola lettura',
        canceled: 'Annullato',
    },
    usageTitle: 'Utilizzo',
    usageHint:
        'Le chiamate API e i crediti Ora ripartono ogni mese (UTC). Raggiunto un limite, ciò che ha già continua a funzionare, ma non può aggiungere altro. Finite le chiamate API o i crediti Ora del mese, le richieste API e le risposte Ora si fermano fino al mese successivo.',
    unlimited: 'Illimitato',
    fairUse: 'Illimitato (uso corretto)',
    of: '{used} di {limit}',
    overLimit:
        'Limite superato: ciò che esiste continua a funzionare, ma non è possibile aggiungere altro.',
    resources: {
        users: 'Utenti',
        phone_numbers: 'Numeri WhatsApp',
        ai_agents: 'Profili Ora',
        automation_flows: 'Flussi di automazione attivi',
        storage_bytes: 'Spazio di archiviazione',
        knowledge_sources: 'Fonti della base di conoscenza',
        knowledge_pages: 'Pagine web della base di conoscenza',
        knowledge_text_bytes: 'Testo della base di conoscenza',
        webhook_endpoints: 'Endpoint webhook',
        contacts: 'Contatti',
    },
    limits: {
        users: 'Utenti',
        phone_numbers: 'Numeri WhatsApp',
        ai_agents: 'Profili Ora',
        automation_flows: 'Flussi di automazione attivi',
        ai_credits_per_month: 'Crediti Ora / mese',
        api_calls_per_month: 'Chiamate API / mese',
        storage_bytes: 'Spazio di archiviazione',
        knowledge_sources: 'Fonti della base di conoscenza',
        knowledge_pages: 'Pagine web della base di conoscenza',
        knowledge_text_bytes: 'Testo della base di conoscenza',
        webhook_endpoints: 'Endpoint webhook',
        webhook_deliveries_per_minute: 'Consegne webhook / minuto',
        campaign_messages_per_second: 'Messaggi di campagna / secondo',
        contacts: 'Contatti',
        session_requests_per_minute: 'Richieste dal pannello / minuto',
        api_key_requests_per_minute: 'Richieste con chiave API / minuto',
    },
    apiCalls: 'Chiamate API questo mese',
    apiCallsNone: 'L’API pubblica non fa parte di questo piano.',
    credits: {
        title: 'Crediti Ora questo mese',
        hint: 'Ogni richiesta a Ora consuma crediti; le conversazioni lunghe ne consumano di più. A zero le risposte Ora si fermano e le conversazioni passano al Suo team.',
        remaining: '{remaining} di {granted} crediti rimanenti',
        usedThisMonth: '{used} crediti usati questo mese',
        resets: 'Si azzera il {date}',
        unlimited: 'A consumo, nessun limite su questo piano',
        exhausted:
            'I crediti Ora di questo mese sono esauriti: le risposte Ora e i passaggi Ora con le chiavi di Messora sono in pausa fino al {date}.',
    },
    featuresTitle: 'Funzionalità',
    partnerActive: {
        title: 'Programma fornitori',
        badge: 'Attivo',
        description:
            'Il Suo spazio di lavoro è un fornitore di notifiche: gestisca i Suoi sottoclienti, i loro crediti e il costo in crediti di ogni modello tramite la Partner API con una chiave API che ha gli ambiti partner.',
        docs: 'Documentazione Partner API',
    },
    included: 'Incluso',
    notIncluded: 'Non incluso',
    notInstalled: 'Incluso, non ancora installato',
    notActive: 'Incluso, al momento non attivo',
    features: {
        custom_smtp: {
            name: 'Server SMTP proprio',
            hint: 'Invii e-mail tramite il server di posta della Sua azienda.',
        },
        byo_ai_keys: {
            name: 'Chiavi IA proprie',
            hint: 'Usi le Sue chiavi OpenAI, Anthropic, Gemini o DeepSeek; nessun credito consumato.',
        },
        custom_domain: {
            name: 'Dominio personalizzato',
            hint: 'Apra il pannello e l’API sul Suo dominio.',
        },
        public_api: {
            name: 'API pubblica',
            hint: 'Chiavi API per i Suoi sistemi.',
        },
        webhooks: {
            name: 'Webhook',
            hint: 'Notifiche di eventi firmate verso i Suoi sistemi.',
        },
        ai_agents: {
            name: 'Profili Ora',
            hint: 'Risposte Ora, bozze e passaggi di automazione Ora.',
        },
        mcp_server: {
            name: 'Server MCP',
            hint: 'Claude, ChatGPT, Cursor e altre app IA lavorano nello spazio di lavoro tramite MCP.',
        },
        ai_assistant: {
            name: 'Ora',
            hint: 'Un assistente nel pannello che lavora con i Suoi dati; le modifiche richiedono la Sua approvazione.',
        },
        mcp_contacts: {
            name: 'MCP: contatti',
            hint: 'Le app IA cercano e modificano contatti, tag e gruppi.',
        },
        mcp_inbox: {
            name: 'MCP: posta in arrivo',
            hint: 'Le app IA leggono le conversazioni, rispondono e assegnano.',
        },
        mcp_messaging: {
            name: 'MCP: messaggi',
            hint: 'Le app IA inviano messaggi e modelli.',
        },
        mcp_templates: {
            name: 'MCP: modelli e offerte',
            hint: 'Le app IA creano bozze di modelli e offerte.',
        },
        mcp_campaigns: {
            name: 'MCP: campagne',
            hint: 'Le app IA preparano, pianificano e analizzano campagne.',
        },
        mcp_automations: {
            name: 'MCP: automazioni',
            hint: 'Le app IA creano e attivano o disattivano automazioni.',
        },
        mcp_webhooks: {
            name: 'MCP: webhook',
            hint: 'Le app IA configurano gli endpoint webhook.',
        },
        mcp_library: {
            name: 'MCP: libreria multimediale',
            hint: 'Le app IA elencano la libreria multimediale.',
        },
        mcp_insights: {
            name: 'MCP: ricerca e analisi',
            hint: 'Le app IA cercano e leggono le analisi.',
        },
        mcp_market: {
            name: 'MCP: Market',
            hint: 'Le app IA leggono il Market; l’installazione resta nel Market e in Ora.',
        },
        mcp_ai_profiles: {
            name: 'MCP: profili Ora',
            hint: 'Le app IA leggono e modificano i profili Ora (con i profili Ora nel piano).',
        },
        mcp_support: {
            name: 'MCP: supporto',
            hint: 'Le app IA leggono, aprono e rispondono ai ticket di supporto dello spazio di lavoro.',
        },
        partner: {
            name: 'Programma fornitori (Partner API)',
            hint: 'Sottoclienti, i loro crediti con data di scadenza e una tariffa in crediti per modello, tramite la Partner API.',
        },
    },
    compareTitle: 'Confronta i piani',
    compareHint:
        'I prezzi sono nella valuta della sua azienda (TL in Turchia, dollari statunitensi all’estero); la pagina Fatturazione mostra il totale con l’imposta. Annuale: 12 mesi al prezzo di 10.',
    monthly: 'Mensile',
    yearly: 'Annuale',
    perMonth: '{price} / mese',
    perYear: '{price} / anno',
    customPricing: 'Su preventivo',
    fromPrice: 'da {price}',
    yourPlan: 'Il Suo piano',
    change: {
        button: 'Cambia piano',
        title: 'Richiedi un cambio di piano',
        description:
            'Scelga il piano desiderato; Messora La contatterà. Per passare senza attendere, acquisti il piano nella pagina Fatturazione.',
        trial: 'La richiesta non modifica la data di fine della Sua prova.',
        billing: 'Vai alla fatturazione',
        plan: 'Piano',
        cycle: 'Fatturazione',
        message: 'Messaggio (facoltativo)',
        messagePlaceholder:
            'Ad es. quando vorrebbe passare o di cosa ha bisogno.',
        submit: 'Invia richiesta',
        sent: 'Richiesta inviata. La ricontatteremo a breve.',
        open: 'Cambio di piano richiesto: {plan} ({cycle}) il {date}. La ricontatteremo a breve.',
        ask: 'Invia una richiesta',
    },
    upgrade: {
        title: 'Non incluso nel Suo piano',
        hint: '{feature} non fa parte del Suo piano.',
        link: 'Vedi i piani',
        limit: 'Ha raggiunto il limite del Suo piano ({resource}: {current} di {limit}).',
        limitAdded: 'Nuovi contatti in questa campagna: {added}.',
        limitShort: 'Il limite del Suo piano per {resource} è stato raggiunto.',
        market: 'Installi dal Market',
        marketTitle: 'Un’estensione del Market',
        extension: {
            not_installed:
                '{feature} è un’estensione del Market: la installi per usarla.',
            not_entitled:
                '{feature} non è incluso nel Suo piano; lo ottenga nel Market.',
            paused: '{feature} è in pausa: lo riprenda nel Market.',
            requires_inactive:
                '{feature} ha bisogno di un’altra estensione che non è attiva.',
            inactive: '{feature} non è attivo nel Suo spazio di lavoro.',
        },
    },
    banner: {
        credits:
            'I crediti Ora di questo mese sono esauriti; le risposte Ora sono in pausa.',
        link: 'Piano e utilizzo',
    },
    email: {
        senderTitle: 'Mittente',
        senderHint:
            'Le e-mail partono dal mittente di Messora con il nome della Sua azienda come nome del mittente. Le risposte arrivano al Suo indirizzo di risposta.',
        from: 'Indirizzo del mittente',
        displayName: 'Nome del mittente',
        replyTo: 'Indirizzo di risposta',
        replyToHint:
            'Dove arrivano le risposte alle Sue e-mail. Vuoto: l’indirizzo di Messora.',
        notConfigured: 'Il mittente di Messora non è ancora configurato.',
        mode: {
            platform: 'Mittente Messora',
            custom: 'Il Suo server SMTP',
        },
        customTitle: 'Il Suo server SMTP',
        customHint:
            'I piani Enterprise possono inviare tramite il proprio server di posta. Se non funziona, l’e-mail parte dal mittente di Messora e qui viene mostrato un avviso.',
        customLocked:
            'L’invio tramite il proprio server SMTP fa parte del piano Enterprise.',
        lastFailure:
            'Il Suo server SMTP non ha funzionato il {date} ({error}); l’e-mail è stata inviata dal mittente di Messora.',
        saved: 'Impostazioni e-mail salvate.',
        replyToInvalid:
            'Inserisca un indirizzo e-mail completo, per esempio info@example.com.',
    },
    ai: {
        storedUnused:
            'Questo spazio di lavoro ha ancora chiavi proprie memorizzate. Vengono conservate ma non usate con questo piano; può eliminarle.',
        ownLocked:
            'Le chiavi IA proprie fanno parte del piano Enterprise. Fino ad allora vengono usati la chiave di Messora e i crediti Ora del Suo piano.',
        ownFallback:
            'Finché nessuna delle Sue chiavi è scelta, o se la chiave scelta è disattivata, viene usata la chiave di Messora e vengono conteggiati i crediti Ora.',
    },
    gate: {
        apiKeys:
            'L’API pubblica non fa parte del Suo piano. Le chiavi API richiedono il piano Growth o superiore.',
        webhooks: 'I webhook non fanno parte del Suo piano.',
    },
    admin: {
        nav: {
            plans: 'Piani',
            planRequests: 'Richieste di piano',
            aiKeys: 'Chiavi Ora',
        },
        plans: {
            title: 'Piani',
            description:
                'Limiti, funzionalità e prezzi di listino dei piani. Le modifiche si applicano a ogni azienda del piano entro 30 secondi.',
            add: 'Aggiungi piano',
            edit: 'Modifica',
            key: 'Chiave',
            name: 'Nome',
            nameTr: 'Nome (turco)',
            nameEn: 'Nome (inglese)',
            descriptionTr: 'Descrizione (turco)',
            descriptionEn: 'Descrizione (inglese)',
            sort: 'Ordine',
            tenants: 'Aziende',
            prices: 'Prezzi',
            priceMonthly: 'Prezzo mensile',
            priceYearly: 'Prezzo annuale',
            customPricing: 'Prezzo su preventivo',
            active: 'Attivo',
            activeHint: 'Può essere assegnato alle aziende.',
            public: 'Pubblico',
            publicHint:
                'Mostrato nel confronto dei piani degli spazi di lavoro.',
            hidden: 'Nascosto',
            inactive: 'Inattivo',
            limitsTitle: 'Limiti',
            limitsHint: '0 significa nessun limite.',
            featuresTitle: 'Funzionalità',
            saved: 'Piano salvato.',
            created: 'Piano aggiunto.',
            keyHint:
                'Lettere minuscole, cifre, - e _ (non modificabile in seguito).',
        },
        tenant: {
            title: 'Piano',
            description:
                'Il piano dell’azienda, il suo utilizzo e i crediti Ora.',
            plan: 'Piano',
            assign: 'Salva piano',
            assigned: 'Piano salvato.',
            downgradeHint:
                'Nulla viene eliminato quando si passa a un piano inferiore: ciò che supera un limite continua a funzionare, viene solo rifiutata la creazione di altro.',
            lots: 'Lotti di crediti',
            lotsEmpty: 'Ancora nessun lotto di crediti.',
            source: {
                plan: 'Piano',
                grant: 'Concessione',
                purchase: 'Acquisto',
            },
            granted: 'Concessi',
            used: 'Usati',
            remaining: 'Rimanenti',
            expires: 'Scadenza',
            never: 'Mai',
            note: 'Nota',
            grant: 'Concedi crediti Ora',
            grantHint:
                'Aggiunti ai crediti mensili del piano; registrati in entrambi i registri di controllo.',
            credits: 'Crediti',
            expiresAt: 'Scadenza (facoltativa)',
            grantNote: 'Motivo',
            granted_: 'Crediti concessi.',
            submitGrant: 'Concedi',
            assignTitle: 'Cambiare il piano da {from} a {to}?',
            assignText:
                'I nuovi limiti e le nuove funzioni valgono subito. Il periodo in corso, la prova e le proforma aperte restano invariati; il nuovo prezzo vale dalla prossima proforma. La modifica viene scritta nel registro di audit dell’azienda.',
        },
        limits: {
            title: 'Limiti propri',
            description:
                'Limiti e funzionalità che sostituiscono quelli del piano per questa azienda.',
            none: 'Nessun limite proprio. Valgono i valori del piano.',
            edit: 'Modifica',
            dialogHint:
                'Una riga attivata sostituisce il valore del piano. Una riga disattivata segue il piano.',
            limitsTab: 'Limiti',
            template: 'Modello',
            pickTemplate: 'Compila da un modello',
            noTemplates: 'Ancora nessun modello',
            templateName: 'Nome del modello',
            saveTemplate: 'Salva come modello',
            updateTemplate: 'Aggiorna modello',
            deleteTemplate: 'Elimina modello',
            deleteConfirm:
                'Eliminare {name}? I limiti delle aziende compilate con questo modello non cambiano.',
            templateHint:
                'Il modello viene copiato nell’azienda. Modificarlo in seguito non cambia le aziende.',
            templateSaved: 'Modello salvato.',
            templateDeleted: 'Modello eliminato.',
            planValue: 'Nel piano: {value}',
            useOwn: '{name}: valore proprio',
            asPlanOn: 'Nel piano: attivo',
            asPlanOff: 'Nel piano: non attivo',
            plan: 'Piano',
            on: 'Sì',
            off: 'No',
            clear: 'Riporta tutto al piano',
            save: 'Salva limiti',
            saved: 'Limiti propri salvati.',
            count: '{count} valori propri',
            needPlan: 'Assegna prima un piano all’azienda.',
        },
        tenants: { plan: 'Piano' },
        aiKeys: {
            title: 'Chiavi Ora',
            description:
                'Le chiavi dei fornitori di Messora. L’assistente Ora funziona sempre con queste chiavi, in tutte le aziende, e si paga con i crediti Ora.',
            alwaysTitle:
                'L’assistente Ora usa sempre la chiave della piattaforma',
            alwaysHint:
                'Le aziende non possono scegliere fornitore, modello o chiave, né collegarne una propria. Si usa la chiave predefinita scelta qui sotto.',
            add: 'Aggiungi chiave',
            kind: 'Fornitore',
            name: 'Nome',
            apiKey: 'Chiave API',
            apiKeyKeep: 'Lasci vuoto per mantenere la chiave memorizzata.',
            baseUrl: 'Endpoint (facoltativo)',
            enabled: 'Attiva',
            models: 'Modelli: {count}',
            test: 'Verifica',
            tested: 'Verificata: {status}',
            remove: 'Rimuovi',
            removeConfirm:
                'Rimuovere la chiave {name} di Messora? L’assistente Ora si ferma finché non si sceglie un’altra chiave predefinita.',
            removed: 'Chiave rimossa.',
            saved: 'Chiave salvata.',
            empty: 'Ancora nessuna chiave.',
            lastCheck: 'Ultima verifica {date}',
            kindsHint:
                'DeepSeek non è disponibile: l’elenco pubblicato dei sub-responsabili non lo consente per la chiave della piattaforma.',
            refusedTitle: 'Le chiavi DeepSeek non possono servire Ora',
            refusedHint:
                '{name}: l’elenco pubblicato dei sub-responsabili non consente DeepSeek per la chiave della piattaforma, quindi questa chiave non viene mai usata. La rimuova e scelga un’altra chiave predefinita se lo era.',
            creditsTitle: 'Crediti Ora e modello predefinito',
            creditsHint:
                'Crediti addebitati per chiamata = costo secondo il listino della piattaforma (USD) × ricarico ÷ USD per credito, arrotondato per eccesso a 0,001 crediti. Un modello senza prezzo costa l’importo fisso per ogni chiamata riuscita.',
            usdPerCredit: 'USD per credito',
            markup: 'Ricarico',
            unpriced: 'Crediti per chiamata senza prezzo',
            defaultProvider: 'Chiave predefinita',
            defaultModel: 'Modello predefinito',
            defaultHint:
                'Tutti gli spazi di lavoro funzionano con questa chiave e questo modello. Senza di essi Ora non funziona. Gli spazi di lavoro non vedono mai quali sono.',
            none: 'Nessuno',
            settingsSaved: 'Impostazioni Ora salvate.',
            example: 'Esempio: una chiamata da $0.002 = {credits} crediti.',
            noneWarning:
                'Senza un fornitore predefinito, le risposte di Ora restano disattivate in tutti gli spazi.',
        },
        email: {
            title: 'Mittente e-mail',
            description:
                'Il mittente della piattaforma per ogni e-mail (Resend tramite SMTP). Le e-mail degli spazi di lavoro partono da esso con il nome dell’azienda.',
            source: {
                panel: 'Impostato qui',
                env: 'Dall’ambiente (SMTP_*)',
                none: 'Non configurato',
            },
            resendHint:
                'Resend: host smtp.resend.com, porta 465, TLS “tls”, utente “resend”, password = la chiave API di Resend; l’indirizzo mittente deve essere su un dominio verificato in Resend.',
            envTitle: 'Ambiente',
            envHint:
                'Senza un mittente impostato qui, viene usato SMTP_* dell’ambiente.',
            host: 'Host',
            port: 'Porta',
            username: 'Utente',
            password: 'Password',
            passwordKeep: 'Lasci vuoto per mantenere la password memorizzata.',
            from: 'Mittente',
            tls: 'TLS',
            save: 'Salva mittente',
            clear: 'Usa l’ambiente',
            saved: 'Mittente salvato.',
            testTo: 'Invia un’e-mail di prova a',
            test: 'Invia prova',
            testSent: 'E-mail di prova inviata.',
        },
        requests: {
            title: 'Richieste di piano',
            description: 'Aziende che chiedono un altro piano.',
            empty: 'Nessuna richiesta.',
            all: 'Tutte',
            status: {
                open: 'Aperta',
                done: 'Completata',
                declined: 'Rifiutata',
            },
            company: 'Azienda',
            from: 'Da',
            to: 'A',
            cycle: 'Fatturazione',
            message: 'Messaggio',
            requestedBy: 'Richiesta da',
            created: 'Richiesta il',
            resolve: 'Gestisci',
            resolveTitle: 'Gestisci la richiesta',
            outcome: 'Esito',
            note: 'Nota',
            apply: 'Assegna subito il piano richiesto',
            resolved: 'Richiesta chiusa.',
        },
    },
};

export default plans;

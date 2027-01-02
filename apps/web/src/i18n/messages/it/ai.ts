import type { Messages } from '../en';

/** AI providers, models, prices, company settings and AI profiles. */
const ai: Messages['ai'] = {
    tab: 'Ora',
    title: 'Ora',
    description: 'Decida se Ora è attiva e che cosa dice ai Suoi clienti.',
    kinds: {
        openai: 'OpenAI',
        anthropic: 'Anthropic',
        gemini: 'Google Gemini',
        deepseek: 'DeepSeek',
        fake: 'Fittizio (test)',
    },
    unknown: 'sconosciuto',
    /** Messora's own AI: no provider or model name is ever shown. */
    system: {
        name: 'Ora',
        unavailable:
            'L’assistente Ora al momento non è raggiungibile: non vengono inviate risposte Ora e le conversazioni passano al Suo team. Le impostazioni restano salvate. Se continua, scriva all’assistenza.',
    },
    settings: {
        title: 'Impostazioni Ora dell’azienda',
        description:
            'Quando Ora è disattivato, non funziona nulla: niente risposte, suggerimenti o passaggi di automazione.',
        enabled: 'Usa Ora',
        enabledHintSystem:
            'Funziona senza configurazione e si paga con crediti Ora.',
        disclosure: 'Dichiarazione sull’IA',
        disclosureHint:
            'Come Ora comunica ai clienti che stanno parlando con un assistente IA.',
        notice: 'Informativa sulla condivisione dei dati',
        noticeHint:
            'Spiega che i messaggi vengono inviati al fornitore IA e non sono mai usati per l’addestramento.',
        turkish: 'Turco',
        english: 'Inglese',
        chooseModel: 'Scegli un modello',
        saved: 'Impostazioni Ora salvate.',
        editors: {
            title: 'Chi può modificare queste impostazioni',
            description:
                'Il proprietario può sempre farlo. Solo il proprietario sceglie gli altri.',
            owner: 'Proprietario',
            readOnly:
                'Solo il proprietario e le persone che ha scelto possono modificare queste impostazioni.',
            saved: 'Le persone sono state salvate.',
        },
        maxReplies: 'Risposte Ora per conversazione e ora',
        maxRepliesHint:
            'Protezione da frequenza e costi. Oltre questo limite la conversazione passa a una persona.',
        contextMessages: 'Messaggi letti da Ora',
        contextMessagesHint: 'Quanti messaggi recenti vede un turno di Ora.',
        classify: 'Classifica le risposte alle campagne',
        classifyHint:
            'L’assistente Ora valuta la prima risposta scritta di ogni contatto a una campagna come positiva, negativa o neutra ed etichetta il destinatario (una richiesta in più per risposta). Le risposte rapide toccate e le etichette impostate da persone vengono mantenute. La finestra di attribuzione si imposta in Protezione campagne.',
        training:
            'Messora chiede ai fornitori di non conservare i dati delle conversazioni né di usarli per l’addestramento, dove offrono questa opzione.',
    },
    usage: {
        title: 'Utilizzo Ora',
        description:
            'Quante richieste Ora sono state fatte e quanti crediti Ora sono stati usati.',
        range: 'Periodo',
        ranges: {
            '7': 'Ultimi 7 giorni',
            '30': 'Ultimi 30 giorni',
            '90': 'Ultimi 90 giorni',
            month: 'Questo mese',
        },
        requests: 'Richieste',
        replies: 'Risposte generate',
        credits: 'Crediti Ora',
        creditsHint: 'Usati in questo periodo',
        failed: 'Richieste non riuscite',
        latency: 'Latenza media',
        handoffReasons: 'Perché Ora ha passato la conversazione',
        handoffReasonsEmpty: 'Nessun passaggio in questo periodo.',
        handoffRate: 'Tasso di passaggio',
        handoffHint:
            '{escalations} passaggi in {conversations} conversazioni Ora',
        dailyCredits: 'Crediti Ora al giorno',
        dailyCreditsHint: 'Crediti usati al giorno.',
        byCampaign: 'Per campagna',
        byPurpose: 'Per scopo',
        outsideCampaigns: 'Fuori dalle campagne',
        columns: {
            name: 'Nome',
            requests: 'Richieste',
            credits: 'Crediti Ora',
            failed: 'Non riuscite',
            latency: 'Latenza media',
        },
        routingLine:
            'Instradamento Ora: {n} chiamate, {unsure} incerte (inviate al reparto predefinito).',
        byDepartment: 'Instradamento per reparto',
        noDepartment: 'Nessun reparto',
        purposes: {
            routine: 'Ora: da sola',
            reply: 'Risposta',
            suggest: 'Suggerimento',
            classify: 'Classificazione',
            extract: 'Estrazione',
            summarize: 'Riepilogo',
            automation: 'Automazione',
            test: 'Test',
            assistant: 'Ora',
            route: 'Instradamento',
            auto_reply: 'Riconoscimento risposte automatiche',
            answer_review: 'Valutazione di una risposta',
        },
        empty: 'Nessuna richiesta Ora in questo periodo.',
        perReply: 'Spesi in questo periodo, circa {credits} per risposta',
    },
    /** Used by the platform admin panel. */
    providers: {
        kind: 'Fornitore',
        status: {
            unknown: 'Non verificata',
            ok: 'Funzionante',
            invalid: 'Chiave non valida',
            no_balance: 'Saldo esaurito',
            error: 'Errore',
        },
    },
    models: {
        title: 'Catalogo dei modelli',
        description:
            'Così come li riporta l’elenco di ciascun fornitore. “sconosciuto” significa che il fornitore non lo indica; Messora non tira mai a indovinare.',
        empty: 'Ancora nessun modello',
        emptyHint: 'Colleghi un fornitore e aggiorni il suo elenco di modelli.',
        columns: {
            model: 'Modello',
            provider: 'Fornitore',
            context: 'Contesto',
            output: 'Output max',
            capabilities: 'Funzionalità',
            price: 'Prezzo per 1M (in / out)',
        },
        capabilities: {
            tools: 'Strumenti',
            structured_output: 'Output strutturato',
            vision: 'Visione',
            thinking: 'Ragionamento',
        },
        noPrice: 'Nessun prezzo',
        confirmed: 'Confermato',
        unconfirmed: 'Non confermato',
        editPrice: 'Modifica prezzo',
        addPrice: 'Aggiungi prezzo',
    },
    prices: {
        managedByPlatform:
            'Messora gestisce la tabella prezzi per ogni spazio di lavoro; i costi Ora vengono calcolati su questa base.',
        title: 'Tabella prezzi',
        description:
            'Nessun fornitore pubblica i prezzi tramite API. Le righe predefinite e importate restano non confermate finché un amministratore non le verifica con la fonte.',
        import: 'Importa listino prezzi LiteLLM',
        importHint:
            'Carichi il file model_prices_and_context_window.json di LiteLLM (MIT). Messora non lo scarica mai da sé.',
        imported: '{prices} prezzi importati ({skipped} voci ignorate).',
        importFailed: 'Il listino prezzi non è stato importato.',
        effectiveFrom: 'Valido dal',
        effectiveTo: 'Valido fino al (escluso)',
        pattern: 'Id modello o prefisso*',
        patternHint:
            'Un id modello esatto o un prefisso che termina con * (gpt-6*).',
        input: 'Input',
        cachedInput: 'Input in cache',
        cacheWrite5m: 'Scrittura cache (5 min)',
        cacheWrite1h: 'Scrittura cache (1 h)',
        output: 'Output',
        currency: 'Valuta',
        perMillion: 'per 1M token',
        sourceUrl: 'Fonte',
        notes: 'Note',
        rules: 'Regole (JSON)',
        rulesHint:
            'Soglie ({"thresholds":[{"input_tokens_over":200000,"input":"4"}]}) e finestre temporali ({"windows":[{"weekdays":[1,2,3,4,5],"start":"01:00","end":"04:00","multiplier":"2"}]}), in UTC se time_zone non è impostato.',
        rulesInvalid: 'Le regole devono essere un oggetto JSON.',
        confirm: 'Ho verificato questi valori con la fonte',
        saved: 'Prezzo salvato.',
        created: 'Prezzo aggiunto.',
        deleted: 'Prezzo rimosso.',
        delete: 'Rimuovi prezzo',
        deleteTitle: 'Rimuovere questo prezzo?',
        deleteBody: 'I costi già registrati mantengono il loro importo.',
        source: {
            seed: 'Predefinito',
            litellm: 'LiteLLM',
            manual: 'Manuale',
        },
        rulesCount: '1 regola|{count} regole',
    },
    profiles: {
        nav: 'Profili Ora',
        title: 'Profili Ora',
        description:
            'Come si comporta Ora su ogni numero WhatsApp: istruzioni, regole di passaggio e dati che può raccogliere.',
        new: 'Nuovo profilo',
        empty: 'Ancora nessun profilo Ora',
        emptyHint:
            'Un profilo dice a Ora come rispondere su un numero WhatsApp: la Sua attività, il tono e quando subentra una persona.',
        columns: {
            name: 'Profilo',
            number: 'Numero',
            autoReply: 'Risposta automatica',
            status: 'Stato',
        },
        status: { active: 'Attivo', paused: 'In pausa' },
        noNumber: 'Nessun numero',
        aiOff: 'L’assistente Ora è disattivato per l’azienda. I profili non fanno nulla finché non viene attivato.',
        warnings: {
            disclosure_off:
                'L’assistente Ora non dice di essere un’IA. I clienti potrebbero credere di parlare con una persona.',
            no_number: 'Non ancora associato a un numero.',
        },
        back: 'Tutti i profili',
        general: 'Generali',
        openSettings: 'Apri impostazioni Ora',
        name: 'Nome del profilo',
        number: 'Numero WhatsApp',
        numberHint: 'Ogni numero ha al massimo un profilo.',
        systemPrompt: 'Istruzioni',
        systemPromptHint:
            'Chi è Ora, cosa sa dell’attività, il suo tono. Le regole della piattaforma (passaggio, dichiarazione, raccolta dati) vengono aggiunte automaticamente.',
        tokens: '≈ {count} token',
        autoReply: 'Rispondi automaticamente',
        autoReplyHint:
            'Disattivato: l’assistente Ora suggerisce solo risposte che il team può inviare.',
        profileStatus: 'Stato',
        handoff: 'Passaggio a una persona',
        onRequest: 'Quando il cliente chiede di parlare con una persona',
        onRequestLocked:
            'Sempre attivo. La Business Messaging Policy di Meta richiede un modo rapido e chiaro per raggiungere una persona.',
        onLowConfidence: 'Quando Ora è meno sicuro di (%)',
        onLowConfidenceOff: 'Disattivato',
        onNoAnswer: 'Quando Ora non sa rispondere',
        criticalIntents: 'Argomenti che passano sempre a una persona',
        criticalIntentsHint:
            'Li separi con virgole, per esempio: reclamo, rimborso.',
        onHumanTakeover: 'Quando una persona prende in carico',
        onHumanTakeoverHint:
            'Cosa fa Ora dopo che un agente risponde, prende in carico o dopo un’escalation.',
        takeoverOff: 'Ferma Ora',
        takeoverSuggest: 'Continua a suggerire risposte',
        onUnauthorized:
            'Quando il cliente ha bisogno di un’azione che Ora non può eseguire',
        dataCollection: 'Raccolta di informazioni',
        dataEnabled: 'Raccogli informazioni dai clienti',
        dataHint:
            'Vengono chiesti solo i campi elencati qui. I dati raccolti sono contrassegnati come “raccolti da Ora, non verificati”.',
        field: 'Campo',
        fieldLabel: 'Come lo chiede Ora',
        required: 'Obbligatorio',
        fieldType: 'Tipo',
        fieldTypes: {
            text: 'Testo',
            email: 'E-mail',
            phone: 'Telefono',
            select: 'Scelta',
            number: 'Numero',
            date: 'Data',
        },
        options: 'Opzioni',
        optionsHint: 'Opzioni separate da virgole (Gold, Silver)',
        handoffWhenComplete:
            'Passa un nuovo contatto al team quando i campi obbligatori sono stati raccolti',
        addField: 'Aggiungi campo',
        removeField: 'Rimuovi',
        contactFields: 'Campi del contatto',
        customAttributes: 'Attributi personalizzati',
        mayCreate: 'Può creare un contatto per un numero sconosciuto',
        mayUpdate: 'Può aggiornare i campi dei contatti esistenti',
        lookups: 'Ricerche',
        lookupsHint:
            'Che cosa Ora può consultare mentre risponde. Legge soltanto e comunica un ordine solo al numero di telefono con cui è stato effettuato.',
        lookupGroups: {
            crm: {
                title: 'Scheda CRM',
                hint: 'Il referente, l’appuntamento, il preventivo aperto e l’ultima vendita del cliente stesso.',
            },
            store: {
                title: 'Negozio online',
                hint: 'Prodotti, prezzi, disponibilità e ordini del cliente stesso.',
            },
        },
        pace: 'Ritmo di risposta naturale',
        paceHint:
            'L’assistente Ora invia la risposta dopo una breve attesa invece che subito. Cambia solo il momento dell’invio; l’avviso sull’IA del profilo resta com’è.',
        paceEnabled: 'Attendi prima di inviare la risposta',
        paceEnabledHint:
            'Se un cliente scrive più messaggi, attende l’ultimo e risponde a tutti insieme. Se intanto qualcuno del team scrive o prende in carico la conversazione, la risposta non viene inviata.',
        paceMin: 'Attesa minima (secondi)',
        paceMax: 'Attesa massima (secondi)',
        paceRange:
            'Dopo l’ultimo messaggio del cliente, al massimo {max} secondi.',
        paceByLength: 'Attendi di più per le risposte lunghe',
        paceByLengthHint:
            'Se disattivato, attende un tempo casuale tra i due valori.',
        paceTyping: 'Mostra “sta scrivendo…” durante l’attesa',
        paceTypingHint:
            'L’indicatore segna come letto il messaggio del cliente. Non compare se le conferme di lettura sono disattivate nelle impostazioni generali.',
        readFiles: {
            title: 'File dei clienti',
            label: 'Leggere i file dei clienti',
            hint: 'Legge le immagini e i file PDF, Word, Excel e CSV inviati da un cliente e li usa nella risposta. Non decide nulla su ricevute, documenti d’identità o sanitari e passa la conversazione. Anche un file illeggibile viene passato, mai indovinato.',
        },
        handoffOptions: {
            title: 'Al passaggio',
            message: 'Messaggio di passaggio',
            messageHint:
                'Inviato una volta al cliente quando Ora passa la conversazione (finché la finestra di 24 ore è aperta). Lascia vuoto per non inviare nulla. Non promettere ciò che non puoi mantenere.',
            messagePlaceholder: 'Ho inoltrato il tuo messaggio al nostro team.',
            assignTo: 'Responsabile delle conversazioni passate',
            assignToHint:
                'Una conversazione senza responsabile viene assegnata a questa persona, che riceve una notifica. I reparti distribuiscono da soli le proprie conversazioni.',
            assignNobody: 'Nessuno (coda del team)',
            assignGone: 'Persona non più assegnabile',
            askFirst: 'Fai prima una domanda quando non sa',
            askFirstHint:
                'Se non conosce la risposta o non è sicura, fa una domanda di chiarimento prima di passare la conversazione; se non basta, la passa. Le richieste di una persona, i temi critici e le azioni non consentite vengono sempre passati subito.',
            askTeam: 'Chiedi al team quando non sa',
            askTeamHint:
                'Tutti quelli che possono rispondere al cliente ricevono la domanda. La risposta va al cliente e Ora continua. Il cliente può attendere fino a 10 minuti; senza risposta la conversazione viene passata come al solito. Le richieste di una persona e i temi delicati vengono sempre passati subito. Non funziona sui numeri collegati a ClickFix e fuori dall’orario del reparto.',
            askTeamNotice: 'Messaggio al cliente nel frattempo',
            askTeamNoticeHint:
                'Inviato una volta quando si chiede al team. Lascia vuoto per non inviare nulla.',
            askTeamNoticePlaceholder: 'Sto chiedendo al nostro team.',
        },
        lookupsNoStore:
            'Nessun negozio è ancora collegato; l’assistente Ora lo userà appena ne collegate uno.',
        actions: 'Azioni consentite',
        actionsHint:
            'L’assistente Ora può eseguire solo le azioni consentite qui.',
        actionKinds: {
            create_contact: 'Creare contatti',
            update_contact_fields: 'Aggiornare campi dei contatti',
            add_tag: 'Aggiungere tag',
            assign_conversation: 'Assegnare conversazioni',
            add_internal_note: 'Aggiungere note interne',
        },
        automations: 'Automazioni che può eseguire',
        disclosure: 'Dichiarare di essere un’IA',
        disclosureModes: {
            always_first_message: 'Nel primo messaggio',
            on_question: 'Su richiesta',
            off: 'Mai',
        },
        save: 'Salva profilo',
        saved: 'Profilo salvato.',
        created: 'Profilo creato.',
        delete: 'Elimina profilo',
        deleteTitle: 'Eliminare {name}?',
        deleteBody: 'Il numero non riceverà più risposte da Ora.',
        deleted: 'Profilo eliminato.',
        saveFirst: 'Salvi il profilo per provarlo.',
        promptEmpty:
            'Senza istruzioni Ora non sa nulla della Sua attività: indichi orari, prezzi, consegna e resi.',
        locked: 'L’estensione Agenti IA non è attiva, quindi questi profili non fanno nulla. Restano salvati e funzionano di nuovo dopo l’installazione.',
        changedElsewhere:
            'Questo profilo è stato modificato altrove dopo che Lei lo ha aperto. Copi ciò che vuole conservare, ricarichi la pagina e riprovi.',
        paused: 'Al momento non risponde',
    },
    test: {
        title: 'Console di test',
        description:
            'Provi una conversazione di esempio con il profilo salvato. Ai clienti non viene inviato nulla; la richiesta conta come utilizzo Ora (test).',
        roles: {
            user: 'Cliente',
            assistant: 'Ora',
            operator_note: 'Nota interna',
        },
        placeholder: 'Scriva un messaggio…',
        add: 'Aggiungi',
        run: 'Esegui',
        clear: 'Cancella',
        reply: 'Risposta',
        confidence: 'Confidenza',
        intent: 'Intento',
        escalate: 'Passa a una persona',
        yes: 'Sì',
        no: 'No',
        reason: 'Motivo',
        extracted: 'Informazioni raccolte',
        credits: '{credits} crediti Ora consumati',
        latency: '{ms} ms',
        instructions: 'Istruzioni inviate al modello',
        lookups: 'Ricerche effettuate',
        lookupsNote: 'Le risposte erano dati di esempio.',
        useReply: 'Aggiungi alla conversazione',
        empty: 'Aggiunga almeno un messaggio del cliente.',
    },
};
export default ai;

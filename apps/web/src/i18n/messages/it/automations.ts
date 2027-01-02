import type { Messages } from '../en';

const automations: Messages['automations'] = {
    status: { active: 'Attiva', inactive: 'Inattiva' },
    list: {
        title: 'Automazioni',
        description:
            'Risponda, assegni tag, crei diramazioni e attese automaticamente quando succede qualcosa.',
        emptyTitle: 'Ancora nessuna automazione',
        emptyDescription:
            'Risponda a parole chiave, assegni tag ai contatti o faccia follow-up dopo un’attesa senza muovere un dito.',
        createFirst: 'Crea la prima automazione',
        columns: {
            name: 'Nome',
            trigger: 'Trigger',
            active: 'Attiva',
            runs: 'Esecuzioni',
            lastRun: 'Ultima esecuzione',
            actions: 'Azioni',
        },
        never: 'Mai',
        runsOf: 'Esecuzioni di {name}',
        edit: 'Modifica {name}',
        view: 'Visualizza {name}',
        activeLabel: 'Attiva: {name}',
        readyMade: 'Automazioni pronte',
        readyMadeHint:
            'Non deve partire da zero: nel Market ci sono automazioni pronte da installare e adattare.',
        turnOnTitle: 'Attivare “{name}”?',
        turnOnBody:
            'Inizia subito a funzionare e può inviare messaggi ai suoi clienti.',
        turnOn: 'Attiva',
    },
    new: {
        title: 'Nuova automazione',
        description:
            'Scelga cosa la avvia e cosa fa. Resta disattivata finché non la attiva.',
    },
    delete: {
        label: 'Elimina {name}',
        title: 'Eliminare “{name}”?',
        description:
            'Le esecuzioni in corso si interrompono e viene eliminata anche la cronologia delle esecuzioni. L’operazione non può essere annullata.',
    },
    toast: {
        created: 'Automazione creata.',
        saved: 'Automazione salvata.',
        on: 'Automazione attivata.',
        off: 'Automazione disattivata.',
        deleted: 'Automazione eliminata.',
    },
    editor: {
        backToList: 'Torna all’elenco',
        metaTitle: 'Automazione',
        version: 'Versione {version} · {status}',
        editLabel: 'Modifica automazione',
        newLabel: 'Nuova automazione',
        untitled: 'Automazione senza titolo',
        readOnly: 'Può visualizzare questa automazione ma non modificarla.',
        redefineWarning:
            'Ha modificato il trigger o i passaggi. Salvando, questa automazione si interrompe per i clienti che la stanno attraversando (ad esempio in un passaggio di attesa): non riceveranno i messaggi rimanenti. I nuovi clienti seguiranno il flusso modificato.',
        runHistory: 'Cronologia esecuzioni',
        save: 'Salva modifiche',
        create: 'Crea automazione',
        nameRequired: 'Dia un nome all’automazione.',
        fixProblems: 'Corregga i campi evidenziati.',
    },
    canvas: {
        edge: 'Collegamento: {from} → {to}',
        edgeOutput: 'Collegamento ({output}): {from} → {to}',
        nodeKeys:
            'Invio apre il passaggio, Canc lo rimuove, Esc annulla la selezione. Le frecce spostano un passaggio selezionato.',
        edgeKeys:
            'Invio seleziona il collegamento, Canc lo rimuove, Esc annulla la selezione.',
        moved: 'Passaggio spostato.',
        undo: 'Annulla',
        redo: 'Ripeti',
        autoLayout: 'Riordina il layout',
        fullscreen: 'Schermo intero',
        exitFullscreen: 'Esci da schermo intero',
        deleteEdge: 'Rimuovi questo collegamento',
        controls: 'Controlli della vista del flusso',
        zoomIn: 'Aumenta zoom',
        zoomOut: 'Riduci zoom',
        fitView: 'Adatta allo schermo',
        minimap: 'Mappa d’insieme',
    },
    palette: {
        title: 'Passaggi',
        hint: 'Clicchi per aggiungere dopo il passaggio selezionato, oppure trascini nel flusso.',
        add: 'Aggiungi passaggio: {step}',
        addStep: 'Aggiungi passaggio',
        locked: 'Richiede l’estensione {extension}',
        openMarket: 'Apri nel Market',
    },
    inspector: {
        title: 'Ispettore',
        back: 'Torna all’automazione',
        trigger: 'Trigger',
        details: 'Automazione',
        detailsHint: 'Clicchi su un passaggio del flusso per modificarlo.',
        name: 'Nome',
        namePlaceholder: 'Domanda sul prezzo',
        description: 'Descrizione',
        active: 'Attiva',
        activeHint: 'Le automazioni inattive non si avviano mai.',
        duplicate: 'Duplica passaggio',
        delete: 'Elimina passaggio',
        many: '{count} passaggio selezionato.|{count} passaggi selezionati. Prema Canc per rimuoverli.',
        howTo: 'Come funziona',
        tipAdd: 'Clicchi su un passaggio dell’elenco “Passaggi” per aggiungerlo dopo quello selezionato, oppure lo trascini nel flusso.',
        tipConnect:
            'Per collegare due passaggi, trascini dal punto sotto l’uno al punto sopra l’altro. A ogni passaggio si arriva da un solo punto.',
        tipBranch:
            'Una condizione prosegue su “sì” o “no”; ciò che è collegato a “in ogni caso” viene eseguito dopo entrambi.',
        tipKeys:
            '⌘/Ctrl+S salva, ⌘/Ctrl+Z annulla, ⇧⌘/Ctrl+Shift+Z ripete, Backspace o Delete rimuove la selezione.',
        count: '{count} di {max} passaggi usati.',
        onAfterSave: 'Si attiverà al salvataggio',
        offAfterSave: 'Si disattiverà al salvataggio',
    },
    node: {
        trigger: 'Trigger',
        empty: 'Non ancora configurato',
        cleared: 'svuotato',
        emailTo: 'A {to}',
        waitFor: 'Attendi {duration}',
        muteFor: 'Per {duration}',
        unknownType: 'Mantenuto invariato',
        more: '(+{count} altri)',
        toPool: 'Al pool del team',
        aiAutoReply: 'Risponde Ora',
        aiApproval: 'L’assistente Ora prepara una bozza, una persona approva',
        aiOff: 'L’assistente Ora è disattivato: questo passaggio non verrà eseguito.',
        aiOffLong:
            'L’assistente Ora è disattivato per l’azienda, quindi questo passaggio non riesce con “Ora disattivato” finché non viene attivato.',
        aiSettings: 'Impostazioni Ora',
        setupNeeded: 'Configurazione necessaria',
    },
    outputs: { out: 'Avanti', yes: 'Sì', no: 'No', next: 'In ogni caso' },
    categories: {
        trigger: 'Trigger',
        message: 'Messaggio',
        data: 'Contatto e posta in arrivo',
        flow: 'Flusso',
        ai: 'Ora',
        integration: 'Integrazione',
    },
    triggers: {
        message_received: {
            label: 'Messaggio ricevuto',
            description: 'Arriva un messaggio di un cliente.',
        },
        new_contact: {
            label: 'Nuovo contatto',
            description:
                'Arriva il primo messaggio in assoluto da un contatto.',
        },
        tag_added: {
            label: 'Tag aggiunto',
            description:
                'Una persona o un’integrazione aggiunge un tag a un contatto.',
        },
        message_status: {
            label: 'Stato del messaggio',
            description:
                'Un messaggio in uscita viene consegnato, letto o non riesce.',
        },
        conversation_closed: {
            label: 'Conversazione chiusa',
            description:
                'Una persona o un’integrazione chiude una conversazione.',
        },
        subscription_request: {
            label: 'Richiesta di iscrizione',
            description:
                'Un cliente scrive una parola di stop, una richiesta di disiscrizione o una parola di reiscrizione (vedi Impostazioni › Iscrizione e consenso). Il consenso è già aggiornato quando viene eseguita; un’automazione non può inviare marketing a chi si è disiscritto.',
        },
        window_closing: {
            label: 'Finestra in chiusura',
            description:
                'La finestra di assistenza clienti di 24 ore di una conversazione sta per chiudersi e il messaggio del cliente è ancora senza risposta. Si attiva una volta per finestra.',
        },
        no_reply: {
            label: 'Nessuna risposta',
            description:
                'Nessuno ha risposto per un po’: il cliente dopo il Suo messaggio, o il team dopo quello del cliente.',
        },
        campaign_reply: {
            label: 'Risposta a campagna',
            description: 'Un cliente risponde a un messaggio di una campagna.',
        },
        template_button: {
            label: 'Pulsante del modello',
            description:
                'Un cliente tocca, in un messaggio di campagna, un pulsante a cui è assegnata questa automazione.',
        },
        reaction: {
            label: 'Reazione',
            description:
                'Un cliente reagisce a un messaggio, in modo positivo (👍, ❤️ …) o negativo (👎, 😡 …).',
        },
        ai_escalation: {
            label: 'Escalation Ora',
            description:
                'L’assistente Ora passa una conversazione a una persona.',
        },
        extension_event: {
            label: 'Evento di estensione',
            description:
                'Un’estensione installata segnala un evento, ad esempio un ordine nuovo o aggiornato in un negozio collegato.',
        },
    },
    trigger: {
        cooldownDefault:
            'Impostato su 1 ora, così la stessa persona non riceve una risposta a ogni messaggio; può modificarlo.',
        cooldownNone:
            'Impostato su 0: il cliente riceve questa risposta a ogni messaggio che scrive. Se non lo desidera, scelga ad esempio 1 ora.',
        when: 'Quando',
        message: 'Messaggio',
        keywords: 'Parole chiave',
        keywordsHint:
            'Basta una qualsiasi parola chiave; maiuscole e minuscole vengono ignorate. Fino a {max}.',
        onNumber: 'Sul numero',
        anyNumber: 'Qualsiasi numero',
        tagHint: 'Le importazioni CSV non attivano questo trigger.',
        status: 'Stato',
        campaign: 'Campagna',
        anyCampaign: 'Qualsiasi messaggio',
        oneCampaign: 'Una campagna',
        campaignHint: 'Limita ai messaggi di una campagna.',
        subscription: 'Richiesta',
        subscriptionHint:
            'Gli elenchi di parole chiave si impostano in Impostazioni › Iscrizione e consenso.',
        cooldown: 'Intervallo minimo per contatto',
        cooldownHint:
            'Al massimo un’esecuzione per contatto in questo intervallo; 0 significa nessun limite.',
        windowMinutes: 'Prima della chiusura della finestra',
        windowMinutesHint:
            'Da 5 minuti a 23 ore prima della chiusura della finestra di 24 ore (predefinito {minutes} minuti).',
        includeAnswered: 'Anche quando il team ha risposto per ultimo',
        includeAnsweredHint:
            'Disattivato: solo quando l’ultimo messaggio del cliente è senza risposta.',
        windowGuidance:
            'Regola di Meta: solo un messaggio del cliente riapre la finestra. La usi per dare al cliente una risposta davvero utile (o per avvisare il team), mai per inviare messaggi riempitivi per “tenere aperta la finestra”.',
        noReplyFrom: 'Chi non ha risposto',
        noReply: {
            customer: 'Il cliente (dopo il nostro messaggio)',
            agent: 'Il team (dopo il messaggio del cliente)',
        },
        noReplyMinutes: 'Tempo di attesa',
        includeCampaigns: 'Conta i messaggi di campagna come nostri',
        includeCampaignsHint:
            'Disattivato: solo i messaggi della conversazione avviano l’attesa, non gli invii delle campagne.',
        reaction: 'Reazione',
        reactionHint:
            'Reazioni emoji (👍 ❤️ 🙏 … positive, 👎 😡 💔 … negative) e reazioni alle campagne: un pulsante di risposta rapida mappato, la classificazione della risposta da parte di Ora o un’etichetta manuale. Una volta per destinatario e polarità.',
        reasons: 'Motivi di escalation',
        reasonsHint: 'Nessuno selezionato: qualsiasi motivo.',
    },
    reactions: {
        any: 'Positiva o negativa',
        positive: 'Positiva',
        negative: 'Negativa',
    },
    escalationReasons: {
        customer_request: 'Il cliente ha chiesto una persona',
        no_answer: 'L’assistente Ora non aveva una risposta',
        low_confidence: 'L’assistente Ora non era sicuro',
        critical_intent: 'Intento critico',
        unauthorized_action: 'Azione non consentita',
        window_closed: 'Finestra chiusa',
        ai_error: 'Errore Ora',
    },
    match: {
        any: 'Qualsiasi messaggio',
        contains: 'Contiene una parola chiave',
        exact: 'È esattamente una parola chiave',
        starts_with: 'Inizia con una parola chiave',
    },
    messageStatus: {
        delivered: 'Consegnato',
        read: 'Letto',
        failed: 'Non riuscito',
    },
    subscription: {
        any: 'Qualsiasi richiesta',
        stop: 'Parola di stop (disiscritto)',
        request: 'Richiesta di disiscrizione (da confermare)',
        resume: 'Parola di reiscrizione',
    },
    summary: {
        anyMessage: 'Quando arriva un messaggio qualsiasi',
        message: {
            contains: 'Quando un messaggio contiene {words}',
            exact: 'Quando un messaggio è esattamente {words}',
            starts_with: 'Quando un messaggio inizia con {words}',
        },
        or: 'o',
        orMore: 'o altri {count}',
        onNumber: ' sul numero {number}',
        oneNumber: 'Un numero',
        newContact: 'Quando un nuovo contatto scrive per la prima volta',
        tagAdded: 'Quando il tag “{tag}” viene aggiunto a un contatto',
        status: {
            delivered: 'Quando un messaggio in uscita viene consegnato',
            read: 'Quando un messaggio in uscita viene letto',
            failed: 'Quando un messaggio in uscita non riesce',
        },
        inCampaign: ' nella campagna “{campaign}”',
        inOneCampaign: ' in una campagna',
        conversationClosed: 'Quando una conversazione viene chiusa',
        subscription: {
            any: 'Quando un cliente chiede di interrompere o riprendere i messaggi',
            stop: 'Quando un cliente scrive una parola di stop',
            request: 'Quando un cliente chiede di interrompere i messaggi',
            resume: 'Quando un cliente scrive una parola di reiscrizione',
        },
        unknown: 'Quando si verifica {type}',
        cooldown: ' (al massimo una volta per contatto ogni {duration})',
        windowClosing:
            'Quando la finestra di 24 ore si chiude entro {duration} e il cliente attende una risposta',
        noReplyCustomer: 'Quando il cliente non risponde da {duration}',
        noReplyAgent: 'Quando il team non risponde da {duration}',
        campaignReply:
            'Quando un cliente risponde a un messaggio di una campagna',
        templateButton:
            'Quando un cliente tocca il suo pulsante del modello in una campagna',
        reaction: {
            any: 'Quando un cliente reagisce a un messaggio',
            positive: 'Quando un cliente reagisce in modo positivo',
            negative: 'Quando un cliente reagisce in modo negativo',
        },
        aiEscalation: 'Quando Ora passa una conversazione a una persona',
        aiEscalationFor:
            'Quando Ora passa una conversazione a una persona ({reasons})',
        extensionEvent: 'Quando {extension}: {event}',
        withParams: ' ({params})',
        onConnection: ' su {connection}',
        oneConnection: ' su una connessione',
    },
    duration: {
        seconds: '{count} secondo|{count} secondi',
        minutes: '{count} minuto|{count} minuti',
        hours: '{count} ora|{count} ore',
        days: '{count} giorno|{count} giorni',
    },
    units: {
        seconds: 'secondi',
        minutes: 'minuti',
        hours: 'ore',
        days: 'giorni',
    },
    steps: {
        reply: {
            label: 'Rispondi',
            hint: 'Messaggio libero (solo entro la finestra di 24 ore).',
        },
        send_template: {
            label: 'Invia modello',
            hint: 'Un messaggio modello approvato.',
        },
        add_tag: { label: 'Aggiungi tag', hint: 'Aggiunge un tag al cliente.' },
        remove_tag: {
            label: 'Rimuovi tag',
            hint: 'Rimuove un tag dal cliente.',
        },
        add_to_group: {
            label: 'Aggiungi al gruppo',
            hint: 'Aggiunge il contatto a un gruppo.',
        },
        set_field: {
            label: 'Imposta campo',
            hint: 'Modifica nome, e-mail o una variabile personalizzata.',
        },
        http_request: {
            label: 'Richiesta web (HTTP)',
            hint: 'Invia informazioni a un altro software (indirizzo https://, attende al massimo 15 s).',
        },
        send_email: {
            label: 'Invia e-mail',
            hint: 'Richiede la configurazione SMTP.',
        },
        delay: {
            label: 'Attendi',
            hint: 'Mette in pausa l’esecuzione (1 s – 30 giorni).',
        },
        assign: {
            label: 'Assegna conversazione',
            hint: 'Assegna la conversazione o rimuove l’assegnazione.',
        },
        close_conversation: {
            label: 'Chiudi conversazione',
            hint: 'Chiude la conversazione.',
        },
        mute: {
            label: 'Silenzia automazioni',
            hint: 'Nessuna automazione si avvia per il contatto (1 min – 90 giorni).',
        },
        condition: {
            label: 'Condizione',
            hint: 'Dirama in percorsi sì e no.',
        },
        handoff_to_human: {
            label: 'Passa a una persona',
            hint: 'Affida la conversazione a un membro del team o al pool del team e lo notifica.',
        },
        handoff_to_ai: {
            label: 'Passa a Ora',
            hint: 'Lascia rispondere alla conversazione il profilo Ora del numero.',
        },
        add_internal_note: {
            label: 'Nota interna',
            hint: 'Una nota per il team; mai inviata al cliente.',
        },
        transfer_to_department: {
            label: 'Trasferisci a un reparto',
            hint: 'Sposta la conversazione in un altro reparto (modalità Reparti).',
        },
        ai_generate_message: {
            label: 'Ora: scrivi un messaggio',
            hint: 'L’assistente Ora scrive un messaggio in base alla Sua istruzione.',
        },
        ai_analyze_message: {
            label: 'Ora: analizza messaggio',
            hint: 'Sentiment e breve riepilogo del messaggio del cliente.',
        },
        ai_detect_intent: {
            label: 'Ora: rileva intento',
            hint: 'Sceglie uno dei Suoi intenti (o “other”).',
        },
        ai_extract_fields: {
            label: 'Ora: raccogli dati',
            hint: 'Scrive nel contatto i dati forniti dal cliente (Ora, non verificati).',
        },
        ai_classify_segment: {
            label: 'Ora: scegli segmento',
            hint: 'Inserisce il contatto in uno dei Suoi tag o gruppi.',
        },
        ai_auto_reply: {
            label: 'Ora: risposta automatica',
            hint: 'Una risposta con il profilo Ora del numero e le sue regole di passaggio.',
        },
        ai_route_to_agent: {
            label: 'Ora: inoltra a un agente',
            hint: 'Passa la conversazione a una persona con un riepilogo di Ora.',
        },
        ai_build_profile: {
            label: 'Ora: crea profilo cliente',
            hint: 'Mantiene un breve profilo del cliente nel contatto.',
        },
        extension_action: {
            label: 'Azione di estensione',
            hint: 'Un’estensione installata agisce nell’app collegata, ad esempio aggiungendo una nota a un ordine.',
        },
    },
    contactFields: { name: 'Nome', email: 'E-mail', var: 'Variabile {n}' },
    conditionFields: {
        message_body: 'Testo del messaggio',
        message_type: 'Tipo di messaggio',
        contact_name: 'Nome del contatto',
        contact_email: 'E-mail del contatto',
        contact_phone: 'Telefono del contatto',
        var: 'Campo “Variabile {n}” del contatto',
        contact_tag: 'Tag del contatto',
        contact_opted_out: 'Contatto disiscritto',
        contact_came_from_ad: 'Arrivato da un annuncio',
        contact_ad_source_id: "ID dell'annuncio",
        conversation_window_open: 'Finestra di 24 ore aperta',
        conversation_replied_from_phone:
            'Ultimo messaggio del cliente con risposta dal telefono',
        conversation_department: 'Reparto della conversazione (codice)',
        event_tag: 'Tag aggiunto (trigger)',
        event_status: 'Stato del messaggio (trigger)',
        event_subscription: 'Richiesta di iscrizione (trigger)',
        event_reaction: 'Reazione (trigger)',
        event_reason: 'Motivo di escalation (trigger)',
        runVar: 'Risultato di Ora: {name}',
        runVarOption: 'Risultato di un passaggio Ora precedente',
        eventData: 'Valore dell’evento {name}',
        eventVar: '{label} (evento)',
        message_outside_hours: 'Ora del messaggio (orario di lavoro)',
    },
    operators: {
        contains: 'contiene',
        not_contains: 'non contiene',
        equals: 'è uguale a',
        not_equals: 'è diverso da',
        starts_with: 'inizia con',
        is_set: 'è impostato',
        is_not_set: 'non è impostato',
        is_true: 'è vero',
        is_false: 'è falso',
        has_tag: 'ha il tag',
        not_has_tag: 'non ha il tag',
        outside_hours: 'fuori dall’orario di lavoro',
        inside_hours: 'durante l’orario di lavoro',
    },
    fields: {
        transferTo: 'Reparto',
        transferHint:
            'La conversazione viene spostata come trasferimento dell’automazione.',
        transferNote: 'Nota per il reparto',
        anotherDepartment: 'Un altro reparto',
        message: 'Messaggio',
        replyHint:
            'Inviato solo entro la finestra di 24 ore; altrimenti il passaggio viene saltato.',
        tag: 'Tag',
        addTagHint:
            'Il tag che riceve il cliente. Scelga uno dei suoi tag o scriva un nome nuovo; se manca, viene creato.',
        group: 'Gruppo',
        chooseGroup: 'Scegli un gruppo',
        noGroups: 'Nessun gruppo disponibile',
        unknownGroup: 'Gruppo sconosciuto',
        field: 'Campo',
        value: 'Valore',
        valueHint: 'Lasci vuoto per svuotare il campo.',
        to: 'A',
        toPlaceholder: 'team@example.com o {{email}}',
        subject: 'Oggetto',
        body: 'Corpo',
        emailHint: 'Richiede SMTP; senza, il passaggio viene saltato.',
        waitFor: 'Attendi per',
        delayHint: 'Da 1 secondo a 30 giorni. L’attesa sopravvive ai riavvii.',
        muteFor: 'Silenzia automazioni per',
        muteHint:
            'Nel frattempo nessuna automazione si avvia per questo contatto (da 1 minuto a 90 giorni).',
        assignTo: 'Assegna la conversazione a',
        unassign: 'Nessuno (rimuovi assegnazione)',
        me: '{name} (io)',
        anotherUser: 'Un altro utente',
        assignHint:
            'Saltato se la persona non è più attiva o non c’è una conversazione.',
        assignHintLimited:
            'Solo chi gestisce gli utenti può scegliere qui un membro del team.',
        closeHint:
            'Chiude la conversazione del contatto. Saltato se non ce n’è una.',
        unknownStep:
            'L’editor non conosce questo tipo di passaggio; viene mantenuto invariato.',
        if: 'Se',
        operator: 'Operatore',
        caseHint: 'I confronti di testo ignorano maiuscole e minuscole.',
        yesHint:
            'Sì: i passaggi collegati qui vengono eseguiti quando la condizione è vera.',
        noHint: 'No: i passaggi collegati qui vengono eseguiti quando è falsa.',
        nextHint:
            'In ogni caso: i passaggi collegati qui vengono eseguiti dopo, che la risposta sia sì o no.',
        method: 'Metodo',
        url: 'URL',
        urlHint:
            'Solo https. Gli indirizzi privati e interni sono bloccati; timeout di 15 s.',
        headers: 'Intestazioni',
        noHeaders: 'Nessuna intestazione.',
        headerName: 'Nome intestazione {n}',
        headerValue: 'Valore intestazione {n}',
        headerValueHint: 'Valore (segnaposto consentiti)',
        removeHeader: 'Rimuovi intestazione {n}',
        addHeader: 'Aggiungi intestazione',
        bodyHint: 'Inviato come application/json se presente.',
        template: 'Modello',
        chooseTemplate: 'Scegli un modello approvato',
        notApproved: '{name} (non approvato)',
        templateName: 'Nome del modello',
        language: 'Lingua',
        noTemplates: 'Ancora nessun modello approvato.',
        cannotListTemplates:
            'Non può elencare i modelli; inserisca il nome e la lingua esatti.',
        headerVariables: 'Variabili dell’intestazione',
        bodyVariables: 'Variabili del corpo',
        includeUnknown: 'Invia anche se il consenso è sconosciuto',
        includeUnknownHint:
            'Senza questa opzione un modello di marketing va solo a chi ha dato il consenso; per gli altri il passaggio viene saltato. Chi ha rifiutato non lo riceve mai.',
        templateHint:
            'Un modello viene saltato quando una variabile risulta vuota o il contatto si è disiscritto.',
        aiMode: 'Ora',
        aiModes: {
            auto_reply: 'Risponde in autonomia',
            awaiting_approval: 'Prepara bozze di risposta da approvare',
        },
        aiModeHint:
            'Saltato se il numero non ha un profilo Ora attivo o Ora è disattivato.',
        note: 'Nota',
        noteHint:
            'La vede solo il Suo team, nella cronologia della conversazione.',
        forAI: 'Istruzione per Ora',
        forAIHint:
            'L’assistente Ora legge questa nota come un’istruzione del team.',
        prompt: 'Cosa deve dire il messaggio?',
        promptPlaceholder:
            'Ringrazia {{first_name}} per l’ordine e chiedi se è arrivato tutto.',
        output: 'Risultato',
        outputs: {
            variable: 'Conservalo in una variabile',
            send: 'Invialo come risposta',
        },
        outputHint:
            'Una risposta viene inviata solo entro la finestra di 24 ore. In ogni caso il testo è disponibile come {{var:…}}.',
        intents: 'Intenti',
        intentsHint:
            'Parole minuscole con _ (es. order_status, human_request). “other” viene aggiunto automaticamente.',
        intentBranchTip:
            'Suggerimento: dopo questo passaggio, crei una diramazione sul risultato con una condizione su {variable}.',
        autoReplyHint:
            'Il profilo Ora del numero scrive una risposta (si applicano le sue regole di trasparenza e di passaggio). Senza un profilo attivo il passaggio non riesce.',
        attribute: 'Attributo del contatto',
        attributeHint:
            'Il profilo va in questo attributo (predefinito ai_profile), contrassegnato come “Ora, non verificato”.',
        handoffTo: 'Affida la conversazione a',
        pool: 'Il pool del team (chiunque)',
        handoffHint: 'Riceve una notifica. Una persona può prenderla dal pool.',
        handoffNote: 'Nota per la persona (facoltativa)',
        routeHint:
            'L’assistente Ora riassume la conversazione per la persona; se non ci riesce, il riepilogo viene creato dai messaggi.',
        variable: 'Nome della variabile',
        variableHint:
            'Usi il risultato come {{var:{name}}} o in una condizione.',
        aiWrites: 'Scrive {vars}.',
        extraPrompt: 'Istruzione aggiuntiva (facoltativa)',
        extraPromptHint: 'Tutto ciò che Ora deve sapere per questo passaggio.',
        extractFields: 'Dati da raccogliere',
        extractKey: 'Campo {n}',
        extractLabel: 'Descrizione per Ora',
        removeField: 'Rimuovi campo {n}',
        addField: 'Aggiungi campo',
        extractHint:
            'Viene scritto solo ciò che il cliente ha dichiarato, contrassegnato come “Ora, non verificato”. Il profilo Ora deve consentire l’aggiornamento dei campi del contatto.',
        segmentKind: 'Scegli tra',
        byTags: 'Tag',
        byGroups: 'Gruppi',
        segmentGroups: 'Gruppi tra cui scegliere',
        segmentTags: 'Tag tra cui scegliere',
        segmentHint:
            'L’assistente Ora ne sceglie al massimo uno; nessuno se nessuno è adatto.',
        retry: 'Riprova in caso di errore',
        retryMax: 'Tentativi',
        retryBackoff: 'Attesa prima del primo nuovo tentativo',
        retryHint:
            '0 = nessun nuovo tentativo. L’attesa raddoppia a ogni tentativo (al massimo 1 ora). I messaggi non vengono mai inviati due volte.',
        conditionVarHint:
            'Una variabile scritta da un passaggio Ora in precedenza in questa esecuzione (es. intent, sentiment).',
        workingHours: 'Orario di lavoro',
        workingHoursHint:
            'Nel fuso orario della sua area di lavoro. Durante le ore di silenzio la risposta parte alla loro fine.',
        opensAt: '{day}, apertura',
        closesAt: '{day}, chiusura',
    },
    picker: {
        change: 'Cambia',
        title: 'Cosa avvia questa automazione?',
        description:
            'Scegli un evento di Messora o di un’estensione installata.',
        search: 'Cerca trigger',
        builtin: 'Messora',
        empty: 'Nessun trigger corrisponde a «{query}».',
        noExtensions:
            'Installa un’integrazione come WooCommerce dal Market per avviare automazioni con i suoi eventi.',
        openMarket: 'Apri il Market',
        notInstalled:
            'L’estensione di questo evento non è più installata. Scegli un altro trigger o reinstalla l’estensione.',
        chooseEvent: 'Scegli l’evento.',
        eventOptions: 'Opzioni dell’evento',
    },
    inputs: {
        names: {
            name: 'Nome del cliente',
            first_name: 'Solo il primo nome del cliente',
            phone: 'Numero di telefono',
            email: 'Indirizzo e-mail',
            message: 'Messaggio del cliente',
            attr: 'Campo personalizzato del contatto',
            var: 'Risultato di un passaggio precedente',
        },
        insert: 'Inserisci',
        insertInto: 'Inserisci segnaposto in {label}',
        placeholders: 'Informazione da inserire',
        durationRange: 'Scelga tra {min} e {max}.',
        unitOf: 'Unità di {label}',
        keywordPlaceholder: 'Digiti una parola e prema Invio',
        removeKeyword: 'Rimuovi parola chiave {keyword}',
        eventValues: 'Valori dell’evento',
    },
    problems: {
        department: 'Scegli un reparto.',
        noSteps: 'Aggiunga almeno un passaggio e lo colleghi al trigger.',
        tooMany: 'Un’automazione può avere al massimo {max} passaggi.',
        orphan: 'Non collegato: lo colleghi o lo elimini.',
        tooDeep:
            'Le condizioni possono essere annidate al massimo su {max} livelli.',
        noBranch: 'Colleghi un passaggio “sì” o “no”.',
        text: 'Scriva il messaggio.',
        template: 'Scelga un modello.',
        tag: 'Inserisca un tag.',
        group: 'Scelga il gruppo.',
        url: 'Usi un URL https://.',
        email: 'L’e-mail richiede destinatario, oggetto e corpo.',
        delay: 'Attesa tra 1 secondo e 30 giorni.',
        mute: 'Silenziamento tra 1 minuto e 90 giorni.',
        conditionValue: 'La condizione richiede un valore.',
        windowMinutes:
            'Scelga da 5 minuti a 23 ore prima della chiusura della finestra.',
        noReplyMinutes: 'Attesa da 5 minuti a 30 giorni.',
        retryMax: 'I tentativi vanno da 0 a 10.',
        retryBackoff:
            'Attesa da 1 secondo a 1 ora prima di un nuovo tentativo.',
        variable:
            'Il nome di una variabile è composto da lettere minuscole, cifre e _ (fino a 40) e inizia con una lettera.',
        note: 'Scriva la nota (fino a 4000 caratteri).',
        handoffNote: 'La nota è limitata a 500 caratteri.',
        prompt: 'Scriva cosa deve dire il messaggio.',
        intents: 'Indichi da 1 a 20 intenti.',
        intentName:
            'Un intento è composto da lettere minuscole, cifre e _ (fino a 40); “other” è implicito.',
        extractFields:
            'Scelga da 1 a 20 campi: name, email, var1–var5 (Variabile 1–5) o attr:<nome> (campo personalizzato).',
        segment:
            'Indichi da 1 a 20 tag o gruppi tra cui scegliere (non entrambi).',
        attribute:
            'La chiave dell’attributo è composta da lettere, cifre, _ . - (fino a 64).',
        extensionEvent: 'Scegli l’evento.',
        extensionAction: 'Scegli l’azione.',
        paramRequired: 'Questa opzione è obbligatoria.',
        paramTooLong: 'Al massimo {max} caratteri.',
        paramPlaceholders: 'Questa opzione non accetta segnaposto.',
        workingHours:
            'Scelga almeno un giorno e scriva gli orari come 09:00; la chiusura deve essere dopo l’apertura.',
        placeholder:
            '{name} non può essere compilato e arriverebbe sbagliato al cliente. Scelga un campo dal menu “Inserisci”.',
    },
    extension: {
        event: 'Evento',
        chooseEvent: 'Scegli un evento',
        noEvents: 'Nessuna estensione installata segnala eventi',
        action: 'Azione',
        chooseAction: 'Scegli un’azione',
        noActions: 'Nessuna estensione installata offre azioni',
        connection: 'Connessione',
        anyConnection: 'Qualsiasi connessione',
        triggeringConnection:
            'La connessione dell’evento che ha avviato l’esecuzione',
        connectionHint:
            'Limita a una connessione, ad esempio uno di più negozi.',
        actionConnectionHint:
            'Senza una scelta, l’azione usa la connessione da cui proviene l’evento di avvio; scegline una se l’automazione parte da un altro trigger.',
        unknownConnection: 'Un’altra connessione',
        unknownPoint: '{extension}: {id} (non installata)',
        notInstalled:
            'Questa estensione o azione non è più installata; le sue opzioni restano invariate.',
        noConnections:
            'Questa estensione non ha ancora una connessione. Collegala prima in Estensioni.',
        any: 'Qualsiasi',
        notSet: 'Non impostato',
        yes: 'Sì',
        no: 'No',
        variables: 'Valori di questo evento',
        variablesHint:
            'Inseriscili nei testi e nelle variabili dei modelli come {{event:…}} (menu Inserisci) oppure confrontali in una condizione («… (evento)»).',
        actionResultHint:
            'L’esecuzione prosegue senza attendere il risultato, che viene registrato nel log.',
    },
    setup: {
        title: 'Completi la configurazione per attivare questa automazione:',
        blocksActive:
            'Questa automazione richiede ancora una configurazione (vedi i passaggi evidenziati) prima di poter essere attivata.',
    },
    runs: {
        undelivered: 'Un messaggio non è arrivato al cliente',
        delivery: {
            onTheWay: 'In invio',
            sent: 'Inviato',
            delivered: 'Consegnato',
            read: 'Letto',
            unknown: 'Consegna sconosciuta',
            undelivered: 'Non consegnato',
        },
        metaTitle: 'Esecuzioni dell’automazione',
        title: 'Esecuzioni · {name}',
        back: 'Automazione',
        emptyTitle: 'Ancora nessuna esecuzione',
        emptyDescription:
            'Ogni volta che il trigger si attiva per un contatto, l’esecuzione e ogni passaggio eseguito compaiono qui.',
        columns: {
            status: 'Stato',
            contact: 'Contatto',
            started: 'Avviata',
            finished: 'Terminata',
            error: 'Errore',
        },
        status: {
            queued: 'In coda',
            running: 'In esecuzione',
            waiting: 'In attesa',
            completed: 'Completata',
            failed: 'Non riuscita',
            cancelled: 'Annullata',
        },
        outcome: {
            not_run: 'Non eseguito',
            ok: 'OK',
            skipped: 'Saltato',
            failed: 'Non riuscito',
            waiting: 'In attesa',
            retrying: 'Nuovo tentativo',
            waited: 'Ha atteso',
            retried: 'Riprovato',
            stopped: 'Interrotto',
        },
        fields: {
            error: 'Errore',
            status: 'Stato',
            tag: 'Tag',
            to: 'A',
            sentiment: 'Sentiment',
            segment: 'Segmento',
            seconds: 'Secondi',
            result: 'Risultato',
            reason: 'Motivo',
            message: 'Messaggio',
            until: 'Fino a',
            intent: 'Intento',
            confidence: 'Affidabilità',
            variable: 'Variabile',
            attribute: 'Campo',
            added: 'Aggiunto',
            retry_in_seconds: 'Nuovo tentativo tra (s)',
            attempt: 'Tentativo',
            max_retries: 'Tentativi massimi',
            escalated: 'Passata',
            fields: 'Campi',
            kept: 'Mantenuto',
            body: 'Messaggio del cliente',
            extension: 'Estensione',
            state: 'Stato dell’estensione',
        },
        reason: 'Motivo',
        errorCodes: {
            ai_disabled: 'L’assistente Ora è disattivato per l’azienda.',
            ai_not_configured: 'Nessun provider o modello IA scelto.',
            ai_not_allowed: 'Il profilo Ora non consente questo passaggio.',
            ai_no_profile: 'Il numero non ha un profilo Ora attivo.',
            ai_error: 'La richiesta a Ora non è riuscita.',
            retries_exhausted:
                'Il passaggio non è riuscito dopo l’ultimo tentativo.',
            step_failed: 'Un passaggio non è riuscito.',
        },
        retrying:
            'Tentativo {attempt} di {max} non riuscito; nuovo tentativo tra {duration}.',
        attempt: 'Riuscito al tentativo {attempt}.',
        until: 'fino a {time}',
        details: 'Dettagli',
        detailsOf: 'Dettagli dell’esecuzione avviata {time}',
        viewOnCanvas: 'Mostra nel flusso',
        viewOnCanvasOf: 'Mostra nel flusso l’esecuzione avviata {time}',
        loadError: 'Impossibile caricare l’esecuzione.',
        loading: 'Caricamento dell’esecuzione…',
        detailTitle: 'Dettagli dell’esecuzione',
        detailDescription: 'Passaggi eseguiti e relativo esito.',
        startedAt: 'Avviata {time}',
        resumes: 'Riprende',
        event: 'Evento di attivazione',
        executedSteps: 'Passaggi eseguiti',
        noStepYet: 'Nessun passaggio ancora eseguito.',
        conditionTrue:
            'La condizione era vera: proseguito con i passaggi “allora”.',
        conditionFalse:
            'La condizione era falsa: proseguito con i passaggi “altrimenti”.',
        waiting: 'In attesa per {duration}.',
        waited: 'Atteso {duration}.',
        reasons: {
            no_conversation: 'Il contatto non ha una conversazione.',
            assignee_unavailable: 'La persona non è più attiva.',
            assignee_not_in_department:
                'La persona non fa parte del reparto della conversazione.',
            extension_inactive: 'L’estensione Reparti non è attiva.',
            department_archived: 'Il reparto è archiviato.',
            same_department: 'La conversazione è già in questo reparto.',
            email_not_configured: 'L’e-mail (SMTP) non è configurata.',
            http_not_configured: 'Le richieste HTTP non sono configurate.',
            inbox_unavailable: 'La posta in arrivo non è disponibile.',
            contact_ai_disabled:
                'L’assistente Ora è disattivato per questo contatto.',
            ai_unavailable:
                'L’assistente Ora non è disponibile per questa conversazione.',
            already_owner: 'La conversazione ha già questo responsabile.',
            empty_note: 'La nota era vuota.',
            no_groups: 'Nessuno dei gruppi esiste più.',
            missing: 'Una variabile del modello è risultata vuota ({name}).',
            quiet_hours: 'Ore di silenzio: il messaggio parte alla loro fine.',
            automatic_replies_stopped:
                'Le risposte automatiche di Messora erano ferme in questa conversazione.',
            replied_from_phone:
                'Al cliente era già stato risposto dal telefono.',
            template_params:
                'Mancano variabili o file multimediali del modello.',
            window_closed: 'La finestra di 24 ore era chiusa.',
            already_with_ai: 'La conversazione è già di Ora.',
            no_connection: 'L’estensione non ha una connessione.',
            connection_removed:
                'La connessione dell’estensione è stata rimossa.',
        },
        startedBy: 'Avviata da',
        sentMessage: 'Messaggio inviato',
    },
    trace: {
        metaTitle: 'Esecuzione nel flusso',
        title: 'Esecuzione · {name}',
        description: 'Il percorso seguito da questa esecuzione ({status}).',
        backToRuns: 'Tutte le esecuzioni',
        run: 'Questa esecuzione',
        noTrace:
            'Questa esecuzione è iniziata prima che le esecuzioni venissero tracciate, quindi il suo percorso non può essere mostrato.',
        changed:
            'L’automazione è stata modificata dopo questa esecuzione; i passaggi attraversati che non esistono più non vengono mostrati.',
        changedText:
            'L’automazione è cambiata dopo questa esecuzione: lo schema mostra lo stato di oggi, il testo inviato è nei dettagli.',
        showAll: 'Mostra tutto',
        notReached: 'L’esecuzione non ha raggiunto questo passaggio.',
        stop: {
            failed: 'Non riuscita',
            waiting: 'In attesa',
            running: 'In esecuzione',
        },
        legend: {
            visited: 'Eseguito',
            skipped: 'Non raggiunto',
            waiting: 'In attesa',
            failed: 'Non riuscito',
        },
    },
    try: {
        button: 'Prova',
        title: 'Prova questa automazione',
        close: 'Chiudi la prova',
        intro: 'Veda passo dopo passo che cosa farebbe l’automazione, salvata o no. Non viene inviato nulla, nessun contatto cambia e non si consumano crediti Ora.',
        with: 'Prova con',
        sample: 'Dati di esempio',
        contact: 'Un contatto',
        chooseContact: 'Scelga prima un contatto.',
        searchContact: 'Cerca un contatto',
        otherContact: 'Cambia',
        tags: 'Tag',
        more: 'Altri dati',
        customerMessage: 'Che cosa scrive il cliente',
        customerMessageHint:
            'Se è vuoto, si presume un messaggio che avvia l’automazione.',
        reaction: 'La reazione del cliente',
        reactions: {
            positive: 'Positiva',
            negative: 'Negativa',
        },
        run: 'Avvia la prova',
        stale: 'L’automazione o i dati sono cambiati. Riprovi per vedere il nuovo percorso.',
        result: 'Che cosa succederebbe',
        notMatched:
            'L’automazione non partirebbe: l’attivatore non corrisponde.',
        noSteps: 'Non ci sono ancora passaggi.',
        message: 'Messaggio',
        performed: 'Eseguito davvero',
        notRun: 'Non eseguito qui, perché richiede un servizio esterno alla prova.',
        uncertain:
            'Non è certo: dipende dalla risposta di un passaggio non eseguito.',
        sampleNote:
            'I messaggi si possono inviare davvero solo a un contatto, non ai dati di esempio.',
        ended: {
            completed: 'L’automazione arriverebbe alla fine.',
            failed: 'L’automazione si fermerebbe al passaggio non riuscito.',
        },
        notices: {
            muted: 'Le automazioni sono disattivate per questo contatto per un po’, quindi ora non partirebbe.',
            cooldown:
                'È stata eseguita di recente per questo contatto, quindi non ripartirebbe ancora.',
            read_only:
                'Lo spazio di lavoro è in sola lettura finché l’abbonamento non viene pagato; le automazioni non vengono eseguite.',
            quiet_hours:
                'Ora sono in corso le ore di silenzio: i messaggi attenderebbero la fine.',
        },
        perform: {
            ai: {
                button: 'Chiedi davvero a Ora',
                title: 'Chiedere una volta a Ora?',
                body: 'Viene eseguito solo questo passaggio e si consuma credito Ora. La risposta è mostrata solo qui: non viene inviato nulla e nessun contatto cambia.',
                confirm: 'Chiedi a Ora',
            },
            http: {
                button: 'Invia davvero la richiesta',
                title: 'Inviare questa richiesta?',
                body: 'L’altro sistema riceve una richiesta reale con i dati mostrati e può agire di conseguenza.',
                confirm: 'Invia la richiesta',
            },
            email: {
                button: 'Invia davvero l’e-mail',
                title: 'Inviare questa e-mail?',
                body: 'L’indirizzo mostrato riceve un’e-mail reale.',
                confirm: 'Invia l’e-mail',
            },
            message: {
                button: 'Invia davvero questo messaggio',
                title: 'Inviare questo messaggio?',
                body: '{name} lo riceve davvero su WhatsApp. Meta può addebitare un costo.',
                confirm: 'Invia il messaggio',
            },
        },
    },
};
export default automations;

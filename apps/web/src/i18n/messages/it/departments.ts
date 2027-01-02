import type { Messages } from '../en';

const departments: Messages['departments'] = {
    title: 'Reparti',
    description:
        'Indirizza ogni conversazione al team giusto, trasferiscila tra i team e vedi chi è disponibile.',
    new: 'Nuovo reparto',
    setupTitle: 'Configura i reparti',
    setupHint:
        'I reparti funzionano quando la configurazione è completata: fino ad allora la posta in arrivo funziona come prima.',
    openSetup: 'Apri la configurazione',
    notInstalled:
        'Installa l’estensione Reparti dal Market per usare i reparti.',
    openMarket: 'Apri il Market',
    active: 'Attivo',
    archived: 'Archiviato',
    isDefault: 'Predefinito',
    members: '{count} membri',
    noDepartments: 'Nessun reparto per ora.',
    fields: {
        name: 'Nome',
        code: 'Codice',
        codeHint:
            'Lettere minuscole, cifre, "-" e "_"; usato in regole, menzioni (@codice) e nell’API.',
        description: 'Descrizione',
        descriptionHint:
            'Di cosa si occupa il reparto. L’instradamento con Ora lo legge per scegliere un reparto.',
        assignmentMode: 'Assegnazione',
        memberCap: 'Conversazioni aperte per membro',
        memberCapHint: 'Vuoto: nessun limite.',
        businessHours: 'Orario di lavoro',
        businessHoursHint:
            'Gli obiettivi SLA contano solo in questi orari. Vuoto: 24 ore su 24.',
        reopenRule: 'Quando una conversazione chiusa viene riaperta',
        reopenDays: 'Giorni',
        aiProfile: 'Profilo Ora',
        aiProfileNone: 'Il profilo del numero',
    },
    assignment: {
        pool: 'Coda condivisa (i membri prendono le conversazioni)',
        round_robin: 'A rotazione',
        least_busy: 'Al meno occupato',
    },
    reopen: {
        same: 'Resta nello stesso reparto',
        window: 'Stesso reparto entro i giorni indicati, poi instradamento',
        reroute: 'Passa di nuovo per l’instradamento',
    },
    hours: {
        days: {
            mon: 'Lunedì',
            tue: 'Martedì',
            wed: 'Mercoledì',
            thu: 'Giovedì',
            fri: 'Venerdì',
            sat: 'Sabato',
            sun: 'Domenica',
        },
        closed: 'Chiuso',
        addSpan: 'Aggiungi orari',
        removeSpan: 'Rimuovi',
        errors: {
            badTime: 'Usa orari nel formato HH:MM.',
            endBeforeStart: 'Ogni fascia termina dopo il suo inizio.',
            tooManySpans: 'Al massimo 3 fasce al giorno.',
            overlap: 'Le fasce di un giorno si sovrappongono.',
        },
        always: 'A tutte le ore',
    },
    roles: {
        member: 'Membro',
        lead: 'Responsabile',
    },
    membersTitle: 'Membri',
    membersHint:
        'I membri vedono e rispondono alle conversazioni del reparto; i responsabili lo gestiscono anche e vengono avvisati dei trasferimenti.',
    addMember: 'Aggiungi membro',
    removeMember: 'Rimuovi',
    saved: 'Reparto salvato.',
    created: 'Reparto creato.',
    membersSaved: 'Membri salvati.',
    archive: {
        title: 'Archivia',
        action: 'Archivia reparto',
        hint: 'Le sue conversazioni e i ticket aperti passano al reparto scelto; quelli chiusi e i report lo mantengono.',
        target: 'Sposta il lavoro aperto in',
        targetNone: 'Niente da spostare',
        confirm: 'Archiviare {name}?',
        done: '{name} archiviato: {conversations} conversazioni e {tickets} ticket spostati.',
        restore: 'Ripristina',
        restored: 'Reparto ripristinato.',
        delete: 'Elimina',
        deleteHint:
            'Si può eliminare solo un reparto che non ha mai avuto conversazioni o ticket.',
        deleteConfirm: 'Eliminare {name} definitivamente?',
        deleted: 'Reparto eliminato.',
        confirmTo:
            'Le conversazioni e i ticket aperti passano a {target}; i responsabili non cambiano. Potrà ripristinare il reparto in seguito, ma ciò che è stato spostato resta lì.',
        confirmEmpty:
            'Non ha scelto dove spostare il lavoro aperto: funziona solo se qui non c’è nulla di aperto. Potrà ripristinare il reparto in seguito.',
        chooseTarget:
            'Questo reparto ha ancora lavoro aperto. Scelga la destinazione nel campo accanto al pulsante e archivi di nuovo.',
    },
    settingsTitle: 'Impostazioni aziendali',
    defaultDepartment: 'Reparto predefinito',
    defaultHint: 'Qui arrivano le conversazioni che nessuna regola assegna.',
    transferVisibility: 'Dopo un trasferimento',
    visibility: {
        nobody: 'Solo il nuovo reparto vede la conversazione',
        transferrer: 'Chi ha trasferito mantiene l’accesso in sola lettura',
        old_department:
            'Il reparto precedente mantiene l’accesso in sola lettura',
    },
    settingsSaved: 'Impostazioni salvate.',
    routing: {
        title: 'Instradamento',
        description:
            'Una nuova conversazione passa per i metodi attivi in ordine; la prima corrispondenza la assegna, altrimenti la prende il reparto predefinito.',
        methods: {
            number: 'In base al numero contattato',
            tag: 'In base ai tag del contatto',
            ai: 'Con Ora',
            external: 'Con il tuo sistema',
        },
        methodHints: {
            number: 'Ciascuno dei tuoi numeri può portare a un reparto.',
            tag: 'Vince il primo tag corrispondente nell’elenco.',
            ai: 'L’assistente Ora legge il messaggio e le descrizioni dei reparti.',
            external: 'Il tuo servizio risponde con un codice di reparto.',
        },
        aiUnavailable: 'Richiede Ora attiva con accesso a un modello.',
        externalSetup: 'Configura il tuo sistema',
        up: 'Sposta su',
        down: 'Sposta giù',
        defaultLast: 'Poi: il reparto predefinito',
        numberRules: 'Numeri',
        tagRules: 'Tag',
        addRule: 'Aggiungi regola',
        none: '—',
        threshold: 'Affidabilità di Ora',
        thresholdHint: 'Sotto questo valore decide il metodo successivo.',
        saved: 'Instradamento salvato.',
        noRules: 'Ancora nessuna regola: questo passaggio non assegna nulla.',
    },
    classifier: {
        title: 'Il tuo sistema',
        description:
            'Lascia che sia il tuo servizio a scegliere il reparto. Esempio: un cliente scrive per l’ordine 10482, il tuo servizio lo trova nel tuo ERP come reso e la conversazione va al reparto Resi.',
        setup: 'Configurazione',
        progress: '{done} passaggi su {total} completati',
        stepDone: 'Fatto',
        stepOpen: 'Da fare',
        paused: 'Il tuo servizio non ha funzionato {count} volte di seguito. L’instradamento lo salta fino a {time}.',
        steps: {
            write: 'Scrivi il servizio',
            address: 'Inserisci l’indirizzo',
            secret: 'Crea la chiave',
            webhook: 'Collega il webhook e la chiave API',
            test: 'Fai una prova',
            route: 'Attivalo nell’instradamento',
        },
        mode: 'Quando risponde il tuo servizio?',
        modes: {
            direct: 'Subito',
            webhook: 'Più tardi, tramite l’API',
        },
        modeHints: {
            direct: 'Messora interroga il tuo servizio e attende la risposta al massimo 5 secondi. È il modo più semplice: sceglilo se il tuo sistema può rispondere subito.',
            webhook:
                'Messora invia un evento webhook e il tuo servizio manda la risposta all’API entro 10-300 secondi. Sceglilo se la ricerca richiede più tempo.',
        },
        webhookUnavailable: 'Richiede le estensioni Webhooks e Public API.',
        request: 'Cosa invia Messora',
        requestHint: {
            direct: 'Una richiesta POST al tuo indirizzo per ogni nuova conversazione che arriva a questo passaggio dell’instradamento.',
            webhook:
                'L’evento {event} al tuo webhook per ogni nuova conversazione che arriva a questo passaggio dell’instradamento.',
        },
        sendPhone: 'Invia il numero di telefono',
        sendFields: 'Campi del contatto da inviare',
        sendFieldsHint:
            'Chiavi dei campi, separate da virgole. L’esempio qui sotto segue le tue impostazioni.',
        savedWithAddress:
            'Queste impostazioni vengono salvate insieme all’indirizzo nel passaggio 2.',
        exampleRequest: 'Richiesta di esempio',
        exampleEvent: 'Evento di esempio',
        fields: {
            messages:
                'Fino a {count} messaggi del cliente, dal più vecchio. media_type è compilato per i file.',
            conversation:
                'Il numero contattato, se la conversazione è stata riaperta e quando è stata chiusa l’ultima volta.',
            contact:
                'Il cliente: nome, tag, lingua, numero di telefono e i campi scelti. Un campo che il contatto non ha non viene inviato.',
            previous:
                'Fino a {count} reparti precedenti della conversazione, dal più recente.',
            departments: 'I tuoi reparti attivi. La risposta ne indica uno.',
            before: 'Rispondi prima di quest’ora.',
        },
        signature:
            'Ogni richiesta porta l’intestazione {header}: l’ora (t) e un HMAC-SHA256 (v1) di ora, punto e corpo originale, creato con la tua chiave. Gli esempi la verificano e rifiutano le richieste più vecchie di 5 minuti.',
        reply: 'Cosa rispondi',
        replyHint: {
            direct: 'Stato 200 con questo JSON, al massimo {size} KB.',
            webhook:
                'Invia questo JSON all’API con la tua chiave API. L’id della conversazione è nell’evento.',
        },
        exampleAnswer: 'Risposta di esempio',
        answerFields: {
            department: 'Codice o id di un reparto attivo.',
            assignee:
                'Facoltativo. Indirizzo e-mail o id di un membro di quel reparto; chiunque altro viene ignorato.',
            note: 'Facoltativo. Un motivo di al massimo {count} caratteri, conservato con l’instradamento.',
        },
        code: 'Servizio di esempio',
        codeHint:
            'Completo e pronto da avviare. Cerca il numero d’ordine in dati di esempio; sostituisci quella parte con la tua ricerca.',
        codeWebhook:
            'Risponde anche alla prova di questa pagina, che interroga direttamente l’indirizzo.',
        language: 'Linguaggio di programmazione',
        start: 'Avvialo',
        curlRequest: 'Prova il tuo servizio con curl',
        curlAnswer: 'Invia la risposta con curl',
        address: 'Indirizzo',
        addressHint: {
            direct: 'Un indirizzo HTTPS pubblico. I reindirizzamenti non vengono seguiti.',
            webhook:
                'Un indirizzo HTTPS pubblico, lo stesso del tuo webhook. In questa modalità solo la prova di questa pagina lo interroga direttamente, ma senza indirizzo l’instradamento salta il passaggio.',
        },
        timeout: 'Attesa massima della risposta',
        seconds: '{n} s',
        wait: 'Attesa massima della risposta (secondi)',
        failures: 'Se qualcosa va storto',
        failureRules: {
            next: 'Nessuna risposta in tempo, uno stato di errore, JSON non valido o un reparto sconosciuto: la conversazione prosegue con il passaggio successivo dell’instradamento. Messora non chiede di nuovo.',
            fallback:
                'Se nessun passaggio trova un reparto, la conversazione va al reparto predefinito.',
            pause: 'Dopo {count} errori di seguito, l’instradamento salta il tuo servizio per {minutes} minuti e avvisa chi gestisce i reparti. Un reparto sconosciuto non conta come errore.',
            late: 'Nessuna risposta in tempo: la conversazione prosegue con il passaggio successivo dell’instradamento. Una risposta tardiva riceve lo stato 409 e non cambia nulla.',
            unknown:
                'Reparto sconosciuto: l’API risponde con lo stato 422. La conversazione resta in attesa, quindi puoi inviare una risposta corretta.',
            reply: 'Le automazioni e la risposta di Ora attendono il reparto al massimo {seconds} secondi.',
        },
        secret: 'Chiave di firma',
        secretHint:
            'Con questa il tuo servizio verifica che una richiesta arrivi davvero da Messora.',
        secretNew:
            'Copia la chiave ora, non verrà mostrata di nuovo. Negli esempi è MESSORA_SECRET.',
        create: 'Crea chiave',
        rotate: 'Rinnova chiave',
        rotateHint:
            'La vecchia chiave resta valida per {hours} ore: fino ad allora ogni richiesta porta una firma per entrambe.',
        webhookHint:
            'L’evento arriva al tuo servizio con un webhook; per la risposta serve una chiave API.',
        endpoint: 'Webhook per l’evento {event}',
        endpointHint:
            'Usa lo stesso indirizzo. Il webhook ha una propria chiave, negli esempi MESSORA_WEBHOOK_SECRET.',
        openWebhooks: 'Apri i webhook',
        key: 'Chiave API con il permesso {scope}',
        keyHint: 'Negli esempi è MESSORA_API_KEY.',
        openKeys: 'Apri le chiavi API',
        testHint:
            'Invia una richiesta con un contatto di prova all’indirizzo salvato. Nessuna conversazione cambia e una prova non riuscita non mette in pausa il servizio.',
        testWebhook:
            'La prova interroga direttamente l’indirizzo e legge la risposta ricevuta. Non invia l’evento.',
        testDirty:
            'Hai modifiche non salvate. La prova usa le impostazioni salvate.',
        testNeeds: 'Inserisci prima l’indirizzo e crea la chiave.',
        samples: 'Messaggi di esempio',
        sampleTexts: {
            returned: 'Voglio restituire l’ordine 10482',
            shipped: 'Dov’è il mio ordine 10517?',
            other: 'Buongiorno, quali sono i vostri orari?',
        },
        sample: 'Messaggio',
        run: 'Avvia la prova',
        testOk: 'Funziona: la conversazione andrebbe a {name}.',
        testFailed: 'Nessun reparto scelto',
        duration: '{ms} ms',
        status: 'HTTP {status}',
        sent: 'Richiesta inviata',
        received: 'Risposta ricevuta',
        outcomes: {
            ok: 'Reparto scelto',
            timeout: 'Nessuna risposta in tempo',
            http_error: 'Errore o nessuna connessione',
            invalid_json: 'JSON non valido',
            unknown_department: 'Reparto sconosciuto',
            breaker_open: 'Saltato, servizio in pausa',
            late: 'Risposta arrivata tardi',
            not_member: 'Persona non nel reparto',
        },
        fixes: {
            timeout:
                'Il tuo servizio non ha risposto entro {seconds} secondi. Rendilo più veloce, concedi più tempo nel passaggio 2 o fallo rispondere più tardi tramite l’API.',
            connection:
                'Messora non ha raggiunto l’indirizzo. Controlla che il servizio sia avviato, che l’indirizzo sia pubblico e che il certificato HTTPS sia valido.',
            redirect:
                'L’indirizzo ha risposto con un reindirizzamento ({status}). Inserisci l’indirizzo finale.',
            signature:
                'Il tuo servizio ha rifiutato la richiesta ({status}). Controlla che usi la chiave attuale e verifichi la firma sul corpo originale, prima di leggere il JSON.',
            path: 'L’indirizzo ha risposto {status}. Controlla il percorso e che accetti POST.',
            status: 'Il tuo servizio ha risposto {status}. Guarda il suo registro degli errori.',
            size: 'La risposta supera {size} KB. Invia solo il JSON del passaggio 1.',
            json: 'La risposta non è un oggetto JSON come quello del passaggio 1.',
            unknown:
                'Nessun reparto attivo ha il codice “{code}”. Usa uno di questi: {codes}',
            empty: 'La risposta non indica un reparto. Usa uno di questi codici: {codes}',
        },
        routeOn: 'L’instradamento interroga il tuo servizio al passaggio {n}.',
        routeOff:
            'L’instradamento non interroga ancora il tuo servizio. Attiva lì il passaggio “{step}” e scegli la sua posizione.',
        openRouting: 'Apri l’instradamento',
        calls: 'Chiamate recenti',
        callsHint:
            'Le ultime 20 chiamate. Le chiamate vengono conservate per 30 giorni.',
        noCalls: 'Ancora nessuna chiamata',
        noCallsHint:
            'Qui compaiono le prove e le chiamate delle conversazioni reali.',
        way: 'Modo di risposta',
        testCall: 'Prova',
        time: 'Ora',
        result: 'Risultato',
        durationHead: 'Durata',
        codes: 'Codici dei reparti',
        codesHint: 'Il tuo servizio risponde con uno di questi.',
        copyCode: 'Copia il codice {code}',
        saved: 'Impostazioni salvate.',
    },
    inbox: {
        all: 'Tutti i miei reparti',
        pool: 'In attesa: {count}',
        routing: 'Instradamento…',
        readOnly: 'Sola lettura',
        take: 'Prendi',
        taken: 'La conversazione è tua.',
        reasons: {
            sticky: 'Tornata al suo ultimo reparto',
            number: 'In base al numero contattato',
            tag: 'In base a un tag del contatto',
            ai: 'Con Ora',
            external: 'Dal tuo sistema',
            default: 'Reparto predefinito',
            manual: 'Assegnata a mano',
            transfer: 'Trasferita',
            campaign: 'Risposta a una campagna',
            archive: 'Spostata da un reparto archiviato',
        },
    },
    transfer: {
        title: 'Trasferisci',
        department: 'Reparto',
        person: 'Persona',
        anyone: 'Chiunque del reparto',
        note: 'Nota per il reparto',
        submit: 'Trasferisci',
        done: 'Trasferita a {name}.',
        hint: 'Scegli chi continua con {name}.',
        noTarget: 'Non c’è un altro reparto.',
    },
    status: {
        teamHint:
            'Lo vedono i colleghi. Al ritorno è di nuovo disponibile; la pausa o «Occupato» scelto resta.',
        title: 'Il mio stato',
        available: 'Disponibile',
        busy: 'Occupato',
        break: 'In pausa',
        offline: 'Offline',
        backAt: 'Di ritorno alle',
        breakFor: 'Quando torni?',
        minutes: '{minutes} min',
        until: 'Torna alle {time}',
        saved: 'Stato aggiornato.',
        hint: 'Le nuove conversazioni Le vengono assegnate automaticamente solo quando è disponibile.',
    },
    wizard: {
        steps: {
            ai: 'Risposta Ora',
            departments: 'Reparti',
            members: 'Membri',
            default: 'Predefinito',
            routing: 'Instradamento',
            review: 'Verifica',
        },
        aiTitle: 'L’assistente Ora deve rispondere nei reparti?',
        aiOn: 'Sì, con il profilo Ora di ogni reparto',
        aiOff: 'No, rispondono solo le persone',
        aiNeedsAccess:
            'L’assistente Ora non è ancora disponibile per la tua azienda.',
        aiSettings: 'Impostazioni Ora',
        departmentsTitle: 'Quali reparti hai?',
        add: 'Aggiungi reparto',
        remove: 'Rimuovi',
        membersTitle: 'Chi lavora in ciascun reparto?',
        needsLead: 'Ogni reparto ha bisogno di un responsabile.',
        defaultTitle:
            'Dove vanno le conversazioni se nessuna regola corrisponde?',
        routingTitle:
            'Come devono trovare il loro reparto le nuove conversazioni?',
        reviewTitle: 'Pronto',
        reviewHint:
            'Al termine, le conversazioni aperte senza reparto vengono assegnate secondo le regole di numero e tag, le altre al reparto predefinito. Le conversazioni chiuse restano come sono.',
        back: 'Indietro',
        next: 'Avanti',
        finish: 'Termina e assegna le conversazioni aperte',
        placing: 'Assegnazione delle conversazioni aperte…',
        placed: '{placed} conversazioni assegnate.',
        byReason:
            'Per numero: {number} · per tag: {tag} · predefinito: {default}',
        pending: '{pending} ancora in assegnazione in background.',
        done: 'I reparti sono attivi.',
        openDepartments: 'Apri i reparti',
        notInIt: 'Non ne fa parte',
        missing: {
            departments:
                'Dia a ogni reparto un nome e un codice di almeno due caratteri, oppure rimuova quello vuoto.',
            members: 'Scelga un responsabile per ogni reparto per continuare.',
            default: 'Scelga il reparto predefinito per continuare.',
        },
    },
    newHint: 'I membri si aggiungono nel passaggio successivo.',
    noDepartmentsHint: 'Crea il primo e aggiungi le persone che vi rispondono.',
    noArchived: 'Nessun reparto archiviato.',
    tabs: 'Pagine del reparto',
    tabSettings: 'Impostazioni',
    settingsHint: 'Regole valide per tutti i reparti.',
    setupDone:
        'La configurazione è completata. Puoi ripeterla in qualsiasi momento.',
    assignmentShort: {
        pool: 'Coda condivisa',
        round_robin: 'A turno',
        least_busy: 'Meno occupato',
    },
    assignmentHint: {
        pool: 'Le conversazioni attendono che un membro le prenda.',
        round_robin:
            'Ogni conversazione va al prossimo membro disponibile. «Disponibile» è lo stato che ognuno imposta nel menu del profilo; se nessuno lo è, le conversazioni attendono nella coda comune.',
        least_busy:
            'Va al membro disponibile con meno conversazioni aperte. «Disponibile» è lo stato che ognuno imposta nel menu del profilo; se nessuno lo è, le conversazioni attendono nella coda comune.',
    },
    noMembers: 'Ancora nessun membro',
    noMembersHint:
        'Senza membri nessuno vede le conversazioni che arrivano qui.',
    memberAdded: '{name} aggiunto.',
    memberRemoved: '{name} rimosso.',
    removeConfirm: 'Rimuovere {name} dal reparto?',
    removeConfirmHint:
        'Non vedrà più le conversazioni del reparto. Potrai aggiungerla di nuovo.',
    removeNamed: 'Rimuovi {name}',
    roleOf: 'Ruolo di {name}',
    openCount: '{count} aperte',
    searchPeople: 'Cerca persone',
    everyoneIn: 'Tutti nella tua azienda sono già membri.',
    everyoneInHint:
        'Invita prima qualcuno in azienda. Comparirà qui quando accetta l’invito.',
    everyoneInAsk:
        'Chiedi a un proprietario o a un amministratore di invitare qualcuno.',
    inviteTeam: 'Apri Utenti',
    facts: {
        title: 'In breve',
        available: 'Disponibili ora',
        availableOf: '{available} membri su {total}',
        open: 'Conversazioni aperte dei membri',
        noLimit: 'Nessun limite',
        always: 'A tutte le ore',
        change: 'Modifica impostazioni',
    },
};
export default departments;

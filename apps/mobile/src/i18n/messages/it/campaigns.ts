import type { Messages } from '../en';

const campaigns: Messages['campaigns'] = {
    title: 'Campagne',
    create: 'Nuova campagna',
    filter: 'Stato',
    emptyTitle: 'Ancora nessuna campagna',
    emptyBody: 'Invii un modello approvato a un tag, gruppo o segmento.',
    emptyFiltered: 'Nessuna campagna per questo filtro',
    selectOne: 'Selezioni una campagna per vederne l’avanzamento.',
    search: 'Cerca campagne',
    noResults: 'Nessuna campagna corrisponde alla ricerca.',
    open: 'Apri',
    more: 'Azioni della campagna',
    status: {
        draft: 'Bozza',
        scheduled: 'Programmata',
        preparing: 'In preparazione',
        running: 'In invio',
        paused: 'In pausa',
        paused_limit: 'In attesa del limite',
        completed: 'Completata',
        cancelled: 'Annullata',
        failed: 'Non riuscita',
    },
    resends: {
        status: 'Inviata, nuovi tentativi in attesa',
        count: '{count} persona verrà ritentata più tardi|{count} persone verranno ritentate più tardi',
        next: 'prossimo tentativo {at}',
        why: 'Meta limita quanti messaggi di marketing riceve una persona. A queste persone il messaggio viene inviato di nuovo automaticamente.',
        plan: {
            title: 'Persone rimandate da Meta',
            intro: 'Meta limita quanti messaggi di marketing riceve una persona e ne rimanda alcuni. Quando ritentare con queste persone?',
            auto: 'Automaticamente',
            autoHint: '24 ore dopo il rinvio',
            at: 'Scegli data e ora',
            atHint: 'Non prima di 24 ore',
            off: 'Non ritentare',
            offHint: 'La campagna termina alla fine dell’invio',
            when: 'Prossimo tentativo',
            attempts: 'Quanti altri tentativi al massimo?',
            attemptsValue: '{count} tentativo|{count} tentativi',
            attemptsHint:
                'Se Meta rimanda di nuovo, il secondo tentativo avviene un giorno dopo.',
            until: 'Data limite',
            untilHint:
                'Dopo questa data nessuno riceve più messaggi di questa campagna, nemmeno chi attende ancora il primo.',
            rules: 'Le ore di silenzio, i consensi e i limiti di invio valgono anche per i tentativi successivi.',
            sumAuto: 'Nuovo tentativo automatico 24 ore dopo il rinvio',
            sumAt: 'Prossimo tentativo {at}',
            sumOff: 'Nessun nuovo tentativo',
            sumAttempts:
                'al massimo {count} altro tentativo|al massimo altri {count} tentativi',
            sumUntil: 'data limite {at}',
            change: 'Modifica il piano',
            dialogTitle: 'Pianifica i tentativi successivi',
            save: 'Salva il piano',
            saved: 'Piano salvato.',
            ended: 'La campagna è terminata.',
            endNow: 'Termina la campagna',
            offEnds:
                '{count} persona non verrà ritentata e la campagna termina subito.|{count} persone non verranno ritentate e la campagna termina subito.',
            offLater:
                'Le persone rimandate non verranno ritentate. La campagna termina quando il messaggio è stato inviato a tutte le altre.',
            eAt: 'Scelga un orario tra almeno 24 ore e al massimo 30 giorni.',
            eUntil: 'La data limite deve essere successiva al prossimo tentativo e al massimo tra 31 giorni.',
        },
    },
    rowProgress: '{done} di {total} gestiti',
    recipients: '{count} destinatario|{count} destinatari',
    scheduledFor: 'Inizia {when}',
    eta: 'Circa {time} rimanenti',
    rate: '{rate} messaggi/s',
    units: {
        h: 'h',
        min: 'min',
        s: 's',
    },
    live: 'In diretta',
    progress: 'Avanzamento',
    stats: {
        total: 'Destinatari',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        failed: 'Non riusciti',
        skipped: 'Saltati',
        pending: 'In attesa',
        replied: 'Con risposta',
    },
    suggested: {
        viaApi: 'Creata tramite l’API',
        viaKey: 'Creata tramite l’API: {key}',
        at: 'Avvio suggerito: {date}',
        hint: 'La campagna non si avvia da sola a quest’ora. La controlli, poi la programmi o la avvii ora.',
        passed: 'L’orario di avvio suggerito è passato: {date}',
        passedHint: 'Scelga un nuovo orario o avvii ora.',
        chosen: 'L’orario suggerito è selezionato ({date}). Può cambiarlo.',
    },
    details: 'Dettagli',
    template: 'Modello',
    number: 'Numero di invio',
    audience: 'Pubblico',
    audienceAll: 'Tutti i contatti',
    audienceTag: 'Tag',
    audienceGroup: 'Gruppo',
    audienceSegment: 'Segmento',
    audienceContacts: 'Contatti selezionati',
    audiencePrevious: 'Non raggiunti da una campagna precedente',
    createdAt: 'Creata',
    startedAt: 'Iniziata',
    finishedAt: 'Terminata',
    endedLastDate:
        'La data limite della campagna è passata. Chi non era ancora arrivato al proprio turno non l’ha ricevuta.',
    endedOffer:
        'L’offerta è terminata prima della fine della campagna, quindi le persone rimanenti non l’hanno ricevuta.',
    endedDisconnected:
        'Il tempo della campagna è scaduto mentre WhatsApp era scollegato. L’offerta era terminata, quindi le persone rimanenti non l’hanno ricevuta.',
    pausedReason: {
        iys_unavailable: 'İYS non era raggiungibile',
        manual: 'Messa in pausa da un membro del team.',
        messaging_limit: 'In attesa del limite di messaggi; riprende da sola.',
        offer_expired: 'L’offerta collegata è terminata.',
        channel_disconnected:
            'WhatsApp è stato scollegato. Riprende da sola con le persone rimanenti quando l’account è di nuovo collegato.',
        template_category_changed:
            'Meta ha cambiato la categoria del modello; serve la tua approvazione.',
        template_category_unverified:
            'Non è stato possibile chiedere a Meta la categoria del modello.',
        template_unavailable:
            'WhatsApp è di nuovo collegato, ma lì il modello manca o non è approvato.',
        system: 'Messa in pausa da Messora.',
        spam_protection:
            'Messa in pausa dalla protezione campagne (segnali di spam e qualità).',
        quiet_hours:
            'In attesa della fine delle ore di silenzio; riprende da sola.',
        contact_limit:
            'Il limite di contatti dello spazio di lavoro è stato raggiunto e tutte le persone rimaste sono nuove. Non riprende da sola: la riprenda quando c’è spazio, oppure la annulli e crei una nuova campagna con un pubblico senza persone nuove.',
        subscription_read_only: 'Lo spazio di lavoro è in sola lettura.',
        message_balance:
            'Messa in pausa dal precedente controllo del saldo messaggi; può riprenderla.',
        other: 'In pausa: {reason}',
    },
    buttons: {
        title: 'Automazioni dei pulsanti',
        question: 'Eseguirle in questa campagna?',
        yes: 'Sì, eseguile',
        no: 'No',
        noneCanRun:
            'Queste automazioni non possono essere eseguite. La campagna viene comunque inviata e le risposte arrivano nella posta in arrivo.',
        unread: 'Impossibile leggere le automazioni dei pulsanti. Se avvii ora, non verranno eseguite in questa campagna.',
        results: 'Pulsanti',
        resultsOn:
            'Il primo tocco su un pulsante avvia la sua automazione una volta per persona.',
        resultsOff:
            'Le automazioni dei pulsanti sono disattivate in questa campagna; i tocchi vengono comunque contati.',
        missing: 'Scegli se eseguirle.',
        started: '{name}: avviata {count} volte',
        state: {
            inactive:
                'L’automazione è disattivata: non verrà eseguita finché non è attiva',
            deleted: 'L’automazione è stata eliminata: non verrà eseguita',
            button_missing: 'Il modello non ha più questo pulsante',
        },
    },
    category: {
        title: 'Meta ha cambiato la categoria del modello',
        moved: 'Categoria: {from} → {to}',
        cost: 'Costo stimato: {from} → {to}',
        spent: 'Costo finora: {amount}',
        remaining: 'Persone rimanenti: {count}',
        eligible: 'Raggiungibili in questa categoria: {count}',
        remainingCost: 'Costo stimato rimanente: {from} → {to}',
        noCost: 'non stimabile',
        confirm: 'Invia come {category}',
        marketingRules:
            'Se continua come marketing, il consenso marketing e l’İYS vengono ricontrollati per tutte le persone rimanenti; a chi non ha il consenso non si invia nulla.',
    },
    resumesAt: 'Riprende {when}',
    actions: {
        start: 'Avvia',
        pause: 'Pausa',
        resume: 'Riprendi',
        cancel: 'Annulla campagna',
        delete: 'Elimina',
    },
    confirm: {
        startTitle: 'Avviare la campagna?',
        startBody:
            '{count} destinatari ricevono subito il messaggio. Può mettere in pausa o annullare durante l’invio, ma i messaggi inviati non possono essere richiamati.',
        cancelTitle: 'Annullare la campagna?',
        cancelBody:
            'I destinatari non ancora raggiunti vengono esclusi. L’operazione è irreversibile.',
        deleteTitle: 'Eliminare la campagna?',
        deleteBody: 'Anche le sue statistiche vengono eliminate.',
        startBodyAll:
            'Tutto il pubblico riceve subito il messaggio. Può mettere in pausa o annullare durante l’invio, ma i messaggi inviati non possono essere richiamati.',
    },
    done: {
        start: 'Campagna avviata',
        pause: 'Campagna in pausa',
        resume: 'Campagna ripresa',
        cancel: 'Campagna annullata',
        delete: 'Campagna eliminata',
    },
    readOnly:
        'Lo spazio di lavoro è per ora in sola lettura: le campagne non possono essere avviate o riprese.',
    showAnalytics: 'Analisi',
    wizard: {
        iys: {
            title: 'İYS (numeri turchi)',
            counts: '{inScope} numeri turchi (+90); {unconsented} senza consenso marketing registrato.',
            consentedOnly: 'Invia solo a chi ha dato il consenso',
            consentedOnlyHint:
                'I numeri turchi senza consenso registrato vengono saltati; tutti gli altri ricevono il messaggio.',
            gateTitle: 'Regola İYS per i numeri turchi',
            gateBody:
                'I modelli di marketing vanno ai numeri turchi (+90) solo con l’estensione İYS o un consenso registrato. La tua azienda resta responsabile del consenso delle persone a cui scrivi.',
            openMarket: 'Apri İYS nel Market',
            consentedOnlySet:
                'Solo chi ha dato il consenso riceverà questa campagna. Avviala di nuovo.',
            checked:
                'İYS: {ret} rifiuti, {unknown} senza registrazione, {unavailable} verificati all’avvio.',
        },
        title: 'Nuova campagna',
        next: 'Avanti',
        startShort: 'Avvia',
        scheduleShort: 'Programma',
        sendLater: 'Invia più tardi',
        steps: {
            basics: 'Informazioni di base',
            audience: 'Pubblico',
            template: 'Modello',
            variables: 'Variabili',
            review: 'Verifica e invio',
        },
        name: 'Nome della campagna',
        namePlaceholder: 'Saldi invernali',
        number: 'Invia da',
        noNumbers:
            'Nessun numero di telefono collegato. Ne colleghi uno nel pannello web.',
        audienceKind: 'Chi la riceve',
        preview: 'Anteprima',
        when: 'Quando',
        inAnHour: 'Entro un’ora',
        tomorrowMorning: 'Domani alle 09:00',
        eligible: 'Lo riceveranno',
        estimate: 'Durata stimata',
        finishAt: 'Termina verso {when}',
        checking: 'Verifica del pubblico…',
        saveDraft: 'Salva come bozza',
        schedule: 'Programma campagna',
        missing: {
            resendAt:
                'Scelga un orario tra almeno 24 ore e al massimo 30 giorni.',
            resendUntil:
                'La data limite deve essere successiva al prossimo tentativo e al massimo tra 31 giorni.',
            name: 'Dia un nome alla campagna.',
            number: 'Scelga il numero di invio.',
            audience: 'Scelga chi la riceve.',
            template: 'Scelga un modello.',
            values: 'Scelga un campo o scriva un testo.',
            schedule: 'Scelga un orario futuro.',
            classes: 'Scelga almeno un motivo.',
            notApproved:
                'Meta non ha approvato questo modello. Ne scelga un altro.',
            file: 'Scelga il file.',
            location: 'Indichi latitudine e longitudine.',
            expiration: 'L’offerta deve terminare dopo l’avvio della campagna.',
        },
        reason: {
            iys_required: 'Nessun consenso; İYS richiesto',
            iys_ret: 'Rifiutato in İYS',
            iys_unknown: 'Nessuna registrazione in İYS',
            iys_unavailable: 'İYS non raggiungibile',
            iys_no_consent: 'Senza consenso',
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
        kinds: {
            segment: 'Un segmento',
            group: 'Un gruppo',
            tag: 'Un tag',
            all: 'Tutti i contatti',
            previous: 'Non raggiunti in precedenza',
        },
        stepHints: {
            basics: 'Dia un nome alla campagna e scelga il numero da cui viene inviata.',
            audience:
                'Chi riceve la campagna. I contatti disiscritti vengono sempre saltati.',
            template:
                'Scelga cosa inviare. Meta deve prima approvare un modello.',
            variables:
                'Scelga cosa inserire in ogni variabile. L’anteprima mostra un contatto reale del Suo pubblico.',
            review: 'Controlli tutto, poi salvi come bozza, avvii ora o programmi.',
        },
        kindHints: {
            segment:
                'Contatti che rispettano regole salvate, sempre aggiornati',
            group: 'Un elenco di contatti creato da Lei',
            tag: 'Tutti quelli con un determinato tag',
            all: 'Tutti quelli che non si sono disiscritti',
            previous:
                'Riprovi con chi non è stato raggiunto da una campagna terminata',
        },
        none: {
            segment: 'Ancora nessun segmento.',
            group: 'Ancora nessun gruppo.',
            tag: 'Ancora nessun tag.',
        },
        noMatch: 'Nessun risultato.',
        showAll: 'Mostra tutti ({count})',
        aboutContacts: 'Circa {count} contatti',
        skipsNote:
            'Duplicati e contatti senza consenso vengono saltati all’avvio.',
        nameHint: 'Lo vede solo il Suo team.',
        continueTo: 'Continua: {step}',
        previewFor: 'Anteprima per {name}',
        previewNext: 'Mostra un altro contatto',
        previewLoading: 'Ricerca di un contatto del Suo pubblico…',
        previewNobody:
            'Nessun contatto di questo pubblico da mostrare: i campi restano vuoti.',
        forecast: 'Prima dell’invio',
        ofTotal: 'su {total} contatti del pubblico',
        newContacts:
            'Nuovi contatti in questo pubblico: {count}. Non contano ancora nel Suo spazio di lavoro; conteranno quando scriverà loro (ora {used} di {limit}).',
        overContactLimit:
            'Questa campagna supera il limite di contatti del Suo spazio di lavoro: il limite è {limit}, ne sono usati {used} e {count} sarebbero nuovi. Riduca il pubblico o chieda a un proprietario dello spazio di lavoro di liberare spazio.',
        nobody: 'Nessuno in questo pubblico può riceverlo.',
        blockedTitle: '{count} contatti vengono esclusi',
        warnedTitle: '{count} di loro non hanno un consenso registrato',
        sendNow: 'Invia ora',
        sendNowHint: 'Inizia appena conferma',
        sendLaterHint: 'Si avvia da sola all’ora scelta',
        summary: 'Le Sue scelte',
        cannotStart:
            'Può salvare la bozza; la invierà qualcuno autorizzato ad avviare campagne.',
        notSaved: 'La campagna non è stata salvata',
        draftSaved: 'Bozza salvata',
        scheduled: 'Campagna programmata',
        startCampaign: 'Avvia campagna',
    },
    analytics: {
        title: 'Analisi',
        pick: 'Visualizzazione',
        pickTitle: 'Cosa vuole vedere?',
        noCampaigns: 'Le analisi compaiono qui dopo l’invio di una campagna.',
        reactions: 'Reazioni',
        breakdown: 'Risultati per gruppo',
        dimension: {
            tag: 'Tag',
            group: 'Gruppo',
            segment: 'Segmento',
            contact_type: 'Tipo di contatto',
        },
        noBreakdown: 'Nessun dato per questa ripartizione.',
        forecast: 'Previsione e risultato',
        forecastValue: 'Previsione {forecast} · effettivo {actual}',
        provisional: 'Ancora in corso: i numeri sono provvisori.',
        quality: 'Qualità presso Meta',
        metric: {
            eligible: 'Idonei',
            sent: 'Inviati',
            delivered: 'Consegnati',
            read: 'Letti',
            replied: 'Con risposta',
            positive: 'Positive',
            negative: 'Negative',
            neutral: 'Neutre',
            opted_out: 'Disiscritti',
        },
        all: 'Tutte le campagne',
        allHint: 'Tutto ciò che ha inviato in un periodo',
        period: 'Periodo',
        days: '{count} giorno|{count} giorni',
        partOf: '{part} su {whole}',
        nothingInPeriod: 'Nessuna campagna avviata in questo periodo.',
        nothingSent: 'Ancora nessun invio',
        comeBack: 'I numeri compaiono qui appena partono i messaggi.',
        capped: 'Sono incluse solo le {count} campagne create più di recente.',
        sentMessages: 'Messaggi inviati: {count}',
        byStartDay:
            'In base al giorno di avvio della campagna. Tocchi una colonna per vederne il numero.',
        byStartWeek:
            'In base alla settimana di avvio della campagna. Tocchi una colonna per vederne il numero.',
        inPeriod: '{count} campagna|{count} campagne',
        summary:
            '{sent} inviati su {recipients} destinatari · {failed} non riusciti',
        overTime: 'Andamento nel tempo',
        touchHint: 'Tocchi una colonna per vederne il numero.',
        activity: {
            measures: 'Misure',
            range: 'Periodo',
            ranges: {
                first_hour: 'Prima ora',
                first_day: 'Prime 24 ore',
                all: 'Tutto',
                custom: 'Personalizzato',
            },
            interval: 'Intervallo',
            auto: 'Automatico',
            autoNow: 'Automatico ({interval})',
            intervals: {
                '1m': '1 minuto',
                '5m': '5 minuti',
                '10m': '10 minuti',
                '30m': '30 minuti',
                '1h': '1 ora',
                '1d': '1 giorno',
            },
            every: {
                '1m': 'Minuto per minuto',
                '5m': 'Ogni 5 minuti',
                '10m': 'Ogni 10 minuti',
                '30m': 'Ogni 30 minuti',
                '1h': 'Ora per ora',
                '1d': 'Giorno per giorno',
            },
            cumulative: 'Cumulativo',
            from: 'Dal',
            to: 'Al',
            apply: 'Mostra',
            endFirst: 'La fine deve essere dopo l’inizio.',
            tooLong: 'Un periodo ha al massimo 366 giorni.',
            outside: 'Fuori da questo periodo: {list}',
            zone: 'Orari nel fuso orario dell’area di lavoro: {zone}.',
            touch: 'Tocchi il grafico per vedere i numeri di un intervallo.',
        },
        reactionsHint:
            'In base ai pulsanti del modello come li ha classificati, o assegnati a mano.',
        noGroup: 'Nessuno',
        cost: 'Costi',
        aiCost: 'Costo Ora',
        costHint:
            'Stima in base al listino di Meta. Fa fede la fattura di Meta.',
        qualityHint:
            'Una qualità bassa può ridurre il limite di invio o mettere in pausa il modello.',
        aiCredits: '{credits} crediti Ora',
    },
    unreached: {
        temporary: 'Errore temporaneo',
        rejected_by_meta: 'Rifiutato da Meta',
        ecosystem_limit: 'Limite di marketing per utente di Meta',
        undeliverable: 'Numero non recapitabile',
        permanent: 'Errore permanente',
        never_sent: 'Mai inviato / annullato',
        user_stopped_marketing: 'Marketing interrotto in WhatsApp',
        blocked_by_consent: 'Bloccato dal consenso',
    },
    unreachedHint: {
        temporary:
            'Meta ha continuato a restituire errori temporanei; riprovare più tardi spesso funziona.',
        rejected_by_meta:
            'Meta ha rifiutato il messaggio (es. problema del modello o del numero in quel momento).',
        ecosystem_limit:
            'Meta ha trattenuto il messaggio di marketing per questo cliente (131049). Attenda almeno un giorno.',
        undeliverable:
            'Meta non è riuscita a recapitare al numero (131026). Di solito è inutile riprovare.',
        permanent:
            'Problema di account, payload o variabile mancante da parte nostra; lo risolva prima di riprovare.',
        never_sent:
            'La campagna è stata annullata o fermata prima che questi venissero inviati.',
        user_stopped_marketing:
            'Il cliente ha interrotto il Suo marketing in WhatsApp: non può essere raggiunto.',
        blocked_by_consent:
            'Le regole di consenso bloccano questi clienti: non possono essere raggiunti.',
    },
    previous: {
        classes: 'Chi raggiungere di nuovo',
        none: 'Ancora nessuna campagna terminata.',
        hardBlocks:
            'I contatti che hanno interrotto il Suo marketing in WhatsApp o non hanno dato il consenso non vengono mai inclusi.',
    },
    forecast: {
        cost: 'Costo Meta stimato',
        noCapacity: 'Nessuna capacità sul numero al momento.',
        failed: 'Impossibile calcolare la previsione.',
        loading: 'Calcolo della previsione…',
        windows:
            'Oggi si possono ancora contattare {remaining} nuovi clienti: l’invio richiede {windows} finestre di 24 ore.',
        rates: 'Prestazioni attese',
        free: '{count} gratuiti',
        notInRateCard: '{count} senza prezzo noto (non inclusi)',
        costHint:
            'Una stima in base ai Paesi dei destinatari, alla categoria del modello e al listino di Meta.',
        basedOn:
            'In base a {count} Sua campagna completata.|In base a {count} Sue campagne completate.',
    },
    failures: {
        '130472':
            'Non consegnato: la persona fa parte di un esperimento di Meta sui messaggi di marketing.',
        '131026':
            'Non consegnato: il numero potrebbe non essere su WhatsApp o non poter ricevere messaggi.',

        '131037':
            'Non inviato: Meta non ha approvato il nome visualizzato del numero. Lo stato si trova in WhatsApp Manager, in Strumenti dell’account, Numeri di telefono.',
        '131047':
            'La finestra di risposta di 24 ore è chiusa. Invii un modello per scrivere di nuovo.',
        '131048':
            'Meta ha limitato gli invii di questo numero. Secondo Meta può accadere quando messaggi precedenti sono stati bloccati o segnalati come spam.',
        '131049':
            'Meta non ha consegnato il messaggio perché la persona ha ricevuto molti messaggi di marketing.',
        '131050':
            'La persona ha disattivato i messaggi di marketing in WhatsApp.',
        '131051': 'Questo tipo di messaggio non è supportato.',
        '131053':
            'Impossibile caricare il contenuto multimediale. Controlli tipo e dimensione del file.',
        '131056':
            'Troppi messaggi a questa persona in poco tempo. Riprovi tra poco.',
        '131062':
            'WhatsApp non accetta questo tipo di messaggio per chi nasconde il numero di telefono. Invii un altro tipo di messaggio.',
        '132000':
            'Il numero di variabili del modello non corrisponde ai valori inviati.',
        '132001':
            'Il modello non esiste in questa lingua o non è ancora approvato.',
        '132015': 'Meta ha messo in pausa il modello per bassa qualità.',
        '132016':
            'Meta ha disattivato definitivamente il modello per bassa qualità.',
        CONTACT_NOT_REACHABLE:
            'Questa persona nasconde il numero di telefono e non è ancora raggiungibile da questo numero WhatsApp. Attenda che scriva a questo numero, oppure invii dal numero a cui ha scritto.',
        TEMPLATE_NEEDS_PHONE:
            'I modelli con codici monouso si possono inviare solo a un numero di telefono, e questa persona nasconde il proprio. Usi un altro tipo di modello.',
    },
    filters: {
        all: 'Tutte',
        ongoing: 'In corso',
        scheduled: 'Programmate',
        draft: 'Bozze',
        completed: 'Completate',
        stopped: 'Annullate o non riuscite',
    },
    endedOn: 'Terminata: {when}',
    startedOn: 'Avviata: {when}',
    createdOn: 'Creata: {when}',
    failedCount: '{count} messaggio non riuscito|{count} messaggi non riusciti',
    results: 'Risultati',
    shareOf: {
        sent: 'Quota dei destinatari idonei',
        delivered: 'Quota dei messaggi inviati',
        read: 'Quota dei messaggi consegnati; le conferme di lettura possono essere disattivate',
        replied: 'Quota dei messaggi consegnati',
        failed: 'Quota dei destinatari idonei',
    },
    analyticsHint: 'Per ora, reazioni, costi e gruppi',
    draftHint: 'Una bozza: non è ancora stato inviato nulla.',
    lastErrorTitle: 'Si è verificato un problema durante l’invio',
    deleteCampaign: 'Elimina campagna',
    message: 'Messaggio',
    messageFor: 'Come lo vede {name}',
    templateGone:
        'Il modello non esiste più, quindi il messaggio non può essere mostrato.',
    unreachedTitle: 'Non raggiunti: {count}',
    unreachedOther: 'Non consegnato',
    failedPeople: 'Messaggi non riusciti',
    health: {
        title: 'Salute dell’invio',
        footer: 'Meta non indica quale cliente ha bloccato o segnalato l’azienda. Questi sono i segnali che fornisce.',
        stoppedTitle: 'Un segnale di pericolo ha fermato questa campagna',
        stoppedWarning: 'Fermata perché Meta ha rimandato molti messaggi',
        runningTitle: 'Meta sta rimandando molti messaggi',
        running: 'La campagna continua; è solo un avviso.',
        rules: {
            error_131048:
                'Meta ha limitato gli invii di questo numero (131048). Secondo Meta può accadere quando messaggi precedenti sono stati bloccati o segnalati come spam.',
            account_restriction:
                'Meta ha applicato restrizioni all’account ({event}).',
            deferred_rate:
                'Meta ha rimandato a un altro giorno {count} delle ultime {attempts} persone (131049): {rate}, soglia {threshold}.',
            deferred_rate_all:
                'Meta ha rimandato a un altro giorno {count} delle {attempts} persone dall’inizio o dalla ripresa dell’invio (131049): {rate}, soglia {threshold}.',
            ecosystem_rate:
                'Il {rate} degli ultimi {attempts} messaggi è stato rimandato da Meta o era per persone che avevano disattivato il marketing (131049 e 131050 insieme, una regola precedente; soglia {threshold}).',
            opt_out_rate:
                '{count} delle ultime {attempts} persone si sono disiscritte dopo questa campagna: {rate}, soglia {threshold}.',
            opt_out_rate_all:
                '{count} delle {attempts} persone dall’inizio o dalla ripresa dell’invio si sono disiscritte dopo questa campagna: {rate}, soglia {threshold}.',
            number_quality: 'La qualità del numero è {quality}.',
            number_quality_fell:
                'La qualità del numero è scesa da {from} a {quality} durante la campagna.',
            template_paused: 'Meta ha fermato il modello (stato: {status}).',
            template_quality: 'La qualità del modello è {quality}.',
            template_quality_fell:
                'La qualità del modello è scesa da {from} a {quality} durante la campagna.',
        },
        advice: {
            error_131048:
                'Non riprenda subito. Controlli il pubblico e il testo, scriva solo a chi aspetta i Suoi messaggi e ricominci con un piccolo gruppo.',
            account_restriction:
                'Apra prima WhatsApp Manager, veda che cosa è limitato e lo risolva lì.',
            deferred_rate:
                'Non è una penalità: Meta limita quanto marketing riceve ogni persona e la quota cambia da una lista all’altra. Messora riprova con queste persone dopo almeno 24 ore.',
            opt_out_rate:
                'Prima di riprendere, controlli a chi scrive, quanto spesso e con quale testo.',
            number_quality:
                'Aspetti che la qualità si riprenda. Meta considera gli ultimi 7 giorni, soprattutto i più recenti.',
            template_paused:
                'Meta ora non invia questo modello. Aspetti che torni attivo o crei una nuova campagna con un altro modello.',
            template_quality:
                'Migliori il testo o scelga un altro modello prima di riprendere.',
        },
        resumeTitle: 'Riprendere nonostante il segnale di pericolo?',
        resumeBody:
            'Un segnale di pericolo ha fermato questa campagna. Riprenderla senza risolvere la causa può abbassare la qualità del numero o portare a restrizioni sull’account.',
        signals: {
            spam_limit: 'Invii limitati da Meta (131048)',
            account_restriction: 'Restrizione dell’account',
            template_status: 'Stato del modello',
            number_quality: 'Qualità del numero',
            template_quality: 'Qualità del modello',
            opt_out: 'Disiscritti dopo questa campagna',
            deferred: 'Rimandati da Meta (131049)',
            marketing_off: 'Marketing già disattivato prima (131050)',
        },
        levels: {
            ok: 'Tutto bene',
            warning: 'Avviso',
            danger: 'Pericolo',
            unknown: 'Sconosciuto',
        },
        ofPeople: '{count} su {attempts} persone',
        none: 'Nessuna',
        history:
            'Questa campagna {rate}, le Sue {campaigns} campagne precedenti insieme {average}.',
        noHistory:
            'Non ci sono abbastanza campagne precedenti per un confronto: ne servono {needed} concluse in questa categoria di modello con almeno 50 persone ciascuna; ce ne sono {campaigns}.',
    },
};
export default campaigns;

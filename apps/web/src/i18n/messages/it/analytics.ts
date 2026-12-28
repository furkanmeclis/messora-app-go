import type { Messages } from '../en';

const analytics: Messages['analytics'] = {
    title: 'Centro analisi',
    description:
        'Risultati dall’invio alla risposta e costo dei messaggi. Ordini e ricavi non vengono misurati: segua le vendite nel Suo sistema.',
    tabs: {
        overview: 'Panoramica',
        cost: 'Costi',
        quality: 'Salute dell’invio',
        breakdowns: 'Suddivisioni',
        forecast: 'Previsione e risultato',
        reports: 'Report',
    },
    source: {
        meta: 'Riportato da Meta',
        system: 'Calcolato da Messora',
        metaHint:
            'Stati di consegna, errori e categoria di prezzo provengono da Meta.',
        systemHint:
            'Pubblico, risposte, reazioni, disiscrizioni, previsioni e costi da tariffario sono calcolati da Messora.',
    },
    metrics: {
        audience: 'Pubblico',
        eligible: 'Idonei',
        blocked: 'Bloccati dal consenso',
        pending: 'In attesa',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        failed: 'Non riusciti',
        rejected: 'Rifiutati da Meta',
        unknown: 'Sconosciuti',
        replied: 'Con risposta',
        positive: 'Positivi',
        negative: 'Negativi',
        neutral: 'Neutri',
        opted_out: 'Disiscritti',
        err_131048: 'Meta ha limitato gli invii del numero (131048)',
        err_131049: 'Rimandato da Meta a un altro giorno (131049)',
        err_131050: 'Aveva già disattivato il marketing in WhatsApp (131050)',
    },
    rates: {
        title: 'Tassi',
        sent: 'Inviati / idonei',
        delivery: 'Consegnati / inviati',
        read: 'Letti / consegnati',
        reply: 'Con risposta / consegnati',
        positive: 'Positivi / consegnati',
        negative: 'Negativi / consegnati',
        opt_out: 'Disiscritti / consegnati',
    },
    funnel: {
        title: 'Dal pubblico alla risposta',
        hint: 'Le barre si riferiscono al pubblico. Percentuali: inviati su idonei, consegnati su inviati, letti e risposte su consegnati.',
    },
    reactions: {
        title: 'Reazioni',
        empty: 'Ancora nessuna reazione.',
        unclassified:
            '1 risposta non è ancora classificata|{count} risposte non sono ancora classificate',
    },
    hourly: {
        title: 'Ora per ora',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        replied: 'Con risposta',
        failed: 'Non riusciti',
        empty: 'Ancora nulla di inviato.',
        hour: 'Ora',
    },
    reactionMap: {
        title: 'Mappatura positivo / negativo',
        description:
            'Etichetti i pulsanti di risposta rapida del modello. Un pulsante toccato etichetta il destinatario (calcolo di sistema); un’etichetta manuale prevale sempre.',
        button: 'Pulsante',
        none: 'Non conteggiato',
        save: 'Salva mappatura',
        saved: 'Mappatura salvata; i tocchi precedenti sono stati rietichettati.',
        noButtons: 'Questo modello non ha pulsanti di risposta rapida.',
        custom: 'Altro payload',
        add: 'Aggiungi',
    },
    cost: {
        categories: {
            marketing: 'Marketing',
            utility: 'Utilità',
            authentication: 'Autenticazione',
            authentication_international: 'Autenticazione (internazionale)',
            service: 'Servizio',
        },
        types: {
            regular: 'A pagamento',
            free_customer_service: 'Gratuito: assistenza clienti',
            free_entry_point: 'Gratuito: punto di ingresso',
        },
        ai: 'Costo IA',
        aiHint: 'Richieste IA attribuite alla campagna (risposte entro la finestra di attribuzione).',
        aiUsage:
            '{requests} richieste IA · {tokens} token · {conversations} conversazioni',
        aiUsageCredits:
            '{requests} richieste IA · {conversations} conversazioni',
        credits: '{credits} crediti IA',
        total: 'Costo totale (Meta + IA)',
        estimate: 'Costo Meta (totale stimato)',
        estimateHint:
            'Ogni messaggio a pagamento × il prezzo del Suo tariffario.',
        priced: '{priced} di {total} messaggi inviati hanno un prezzo.',
        unpriced:
            '1 messaggio non ha un prezzo nel tariffario.|{count} messaggi non hanno un prezzo nel tariffario.',
        byCategory: 'Per categoria di prezzo',
        category: 'Categoria',
        type: 'Tipo',
        messages: 'Messaggi',
        amount: 'Importo',
        reconciled: 'Costo giornaliero riportato da Meta per il numero',
        reconciledHint:
            'I totali giornalieri di Meta per il numero mittente nei giorni della campagna. Includono tutti i messaggi del numero, non solo quelli di questa campagna.',
        noReconciled: 'Meta non ha ancora riportato questi giorni.',
        day: 'Giorno',
        volume: 'Messaggi',
        unknown: 'Sconosciuto',
        atLeast: 'Almeno {amount}',
    },
    quality: {
        noSpamReports:
            'Meta non indica quale cliente ha bloccato o segnalato l’azienda. Questi sono i segnali che fornisce.',
        timeline: 'Cronologia della qualità',
        noEvents:
            'Nessun evento di qualità o dell’account durante la campagna.',
        kinds: {
            quality_rating_change: 'Qualità del numero {from} → {to}',
            template_change:
                'Modello {template}: {statusFrom} → {statusTo}, qualità {qualityFrom} → {qualityTo}',
            message_template_quality_update:
                'Aggiornamento della qualità del modello',
            other: '{kind}',
        },
    },
    breakdown: {
        group: 'Gruppo',
        segment: 'Segmento',
        tag: 'Tag',
        contact_type: 'Tipo di contatto',
        attribute: 'Attributo',
        attributeKey: 'Chiave attributo',
        show: 'Mostra',
        name: 'Nome',
        none: '(nessuno)',
        empty: 'Nessun destinatario in questa suddivisione.',
        recipients: 'Destinatari',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        replied: 'Con risposta',
        positive: 'Positivi',
        negative: 'Negativi',
        opted_out: 'Disiscritti',
        cost: 'Costo',
        chart: 'Consegnati, letti e con risposta per gruppo',
    },
    forecast: {
        title: 'Analisi pre-lancio',
        loading: 'Calcolo della previsione…',
        failed: 'Impossibile calcolare la previsione.',
        eligible: 'Lo riceveranno',
        blocked: 'Bloccati',
        duration: 'Durata stimata',
        finish: 'Fine stimata',
        noCapacity: 'Nessuna capacità sul numero al momento.',
        share: 'Quota del numero',
        sharePerSecond:
            'Invio a {rate}; il numero dispone di {capacity} per le campagne.',
        others: '1 altra campagna in corso condivide il numero.|{count} altre campagne in corso condividono il numero.',
        windows:
            'Oggi si possono ancora contattare {remaining} nuovi clienti: l’invio richiede {windows} finestre di 24 ore.',
        limitFits: 'Rientra nel limite di messaggi ({remaining} rimanenti).',
        noLimit: 'Nessun limite di messaggi.',
        cost: 'Costo Meta stimato',
        notInRateCard:
            'Nessun prezzo nel tariffario per 1 destinatario.|Nessun prezzo nel tariffario per {count} destinatari.',
        free: '{count} gratuiti: una conversazione di 24 ore è aperta',
        costHint:
            'Dal Suo tariffario, in base al Paese del destinatario e alla categoria del modello. Meta addebita solo i messaggi consegnati.',
        rates: 'Prestazioni attese',
        insufficient:
            'Storico insufficiente per prevedere le prestazioni: {campaigns}/{campaignsNeeded} campagne completate e {recipients}/{recipientsNeeded} destinatari con questa categoria di modello.',
        basedOn:
            'Basato su {count} campagne completate ({recipients} destinatari).',
        expected: 'Atteso',
        snapshotNote: 'La previsione viene fissata all’avvio della campagna.',
    },
    fva: {
        title: 'Previsione e risultato',
        live: 'In tempo reale: la campagna è ancora in corso.',
        final: 'Dati definitivi.',
        none: 'Per questa campagna non è stata salvata alcuna previsione (è iniziata prima che le previsioni esistessero).',
        metric: 'Metrica',
        forecast: 'Previsione',
        actual: 'Effettivo',
        delta: 'Differenza',
        storedAt: 'Previsione fissata il {date}.',
        insufficient:
            'Le prestazioni non sono state previste: lo storico non era sufficiente.',
        names: {
            total: 'Pubblico',
            eligible: 'Idonei',
            blocked: 'Bloccati',
            sent: 'Inviati',
            delivered: 'Consegnati',
            read: 'Letti',
            replied: 'Con risposta',
            positive: 'Positivi',
            negative: 'Negativi',
            opted_out: 'Disiscritti',
            sent_rate: 'Tasso di invio',
            delivery_rate: 'Tasso di consegna',
            read_rate: 'Tasso di lettura',
            reply_rate: 'Tasso di risposta',
            positive_rate: 'Tasso positivo',
            opt_out_rate: 'Tasso di disiscrizione',
            cost: 'Costo Meta',
            duration_seconds: 'Durata',
        },
    },
    recipients: {
        search: 'Cerca nome o telefono',
        status: 'Stato',
        advanced: 'Filtri',
        clear: 'Cancella',
        addTag: 'Aggiungi tag',
        addToGroup: 'Aggiungi al gruppo',
        followUp: 'Campagna di follow-up',
        followUpCreated:
            'Bozza di follow-up creata per 1 contatto.|Bozza di follow-up creata per {count} contatti.',
        bulkDone: '1 contatto aggiornato.|{count} contatti aggiornati.',
        export: 'Esporta',
        exportCsv: 'CSV',
        exportXlsx: 'Excel',
        exportQueued:
            'Esportazione di grandi dimensioni: viene preparata in background (scheda Report).',
        attrKey: 'Attributo',
        attrValue: 'Valore',
        contactType: 'Tipo di contatto',
        reaction: 'Reazione',
        setReaction: 'Etichetta',
        clearReaction: 'Rimuovi etichetta',
        noReaction: 'non impostata',
        reactionOf: 'Reazione: {value}, {name}',
        manual: 'manuale',
        system: 'sistema',
        empty: 'Nessun destinatario corrispondente.',
        refresh: 'Aggiorna',
        none: 'Ancora nessun destinatario. Vengono raccolti all’avvio della campagna.',
        resends:
            '{count} nuovo messaggio dopo che Meta ne ha trattenuto uno|{count} nuovi messaggi dopo che Meta ne ha trattenuto uno',
        nextAttempt: 'Prossimo tentativo {time}',
        columns: {
            phone: 'Telefono',
            name: 'Nome',
            status: 'Stato',
            reason: 'Motivo / errore',
            sent: 'Inviato',
            delivered: 'Consegnato',
            read: 'Letto',
            replied: 'Risposta',
            reaction: 'Reazione',
            cost: 'Costo',
        },
        statuses: {
            sent: 'Inviato',
            delivered: 'Consegnato',
            read: 'Letto',
            read_no_reply: 'Letto, nessuna risposta',
            failed: 'Non riuscito',
            pending: 'In attesa',
            unknown: 'Sconosciuto',
            blocked: 'Bloccato',
            cancelled: 'Annullato',
            rejected: 'Rifiutato da Meta',
            replied: 'Con risposta',
            positive: 'Positivo',
            negative: 'Negativo',
            neutral: 'Neutro',
            opted_out: 'Disiscritto',
        },
        failures: {
            title: 'Perché non è arrivato',
            people: '1 persona|{count} persone',
        },
    },
    reports: {
        pdfHint: 'Un report con grafici, pronto da condividere.',
        xlsxHint: 'Riepilogo, costi e suddivisioni su fogli separati.',
        recipientsHint: 'Lo stato di ogni singolo destinatario.',
        title: 'Report ed esportazioni',
        description:
            'Il report contiene i fogli Riepilogo, Costi, Consegna, Destinatari, Segmento, Tag e Previsione e risultato. I file vengono conservati per 7 giorni.',
        xlsx: 'Report (Excel)',
        pdf: 'Riepilogo (PDF)',
        recipientsXlsx: 'Tutti i destinatari (Excel)',
        queued: 'L’esportazione è in preparazione.',
        empty: 'Ancora nessuna esportazione.',
        download: 'Scarica',
        status: {
            queued: 'In coda',
            running: 'In preparazione',
            done: 'Pronto',
            failed: 'Non riuscito',
            expired: 'Scaduto',
        },
        kind: { recipients: 'Destinatari', report: 'Report' },
        refresh: 'Aggiorna',
    },
    health: {
        description:
            'I segnali che la protezione campagne osserva, ognuno per conto suo. Non c’è un punteggio unico.',
        protectionOff:
            'La protezione campagne è disattivata: questi segnali non fermano le campagne.',
        failed: 'Impossibile caricare la salute dell’invio.',
        since: 'Le regole contano le persone tentate dal {date}.',
        levels: {
            ok: 'Tutto bene',
            warning: 'Avviso',
            danger: 'Pericolo',
            unknown: 'Sconosciuto',
        },
        stops: 'Può fermare la campagna',
        warns: 'Avvisa soltanto oltre la soglia',
        never: 'Non ferma mai',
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
        hints: {
            deferred:
                'Per ora Meta ha trattenuto il messaggio. Con queste persone si riprova più tardi.',
            marketing_off:
                'Avevano fermato i messaggi di marketing in WhatsApp prima di questa campagna. Vengono contrassegnate e d’ora in poi saltate.',
            opt_out:
                'Nel pannello, con una parola di stop o con l’opzione di WhatsApp.',
        },
        ofPeople: '{count} su {attempts} persone',
        none: 'Nessuna',
        judged: 'Valutato: {count} su {attempts} persone, {rate}, soglia {threshold}',
        atStart: 'All’inizio: {value}',
        history:
            'Questa campagna {rate}, le Sue {campaigns} campagne precedenti insieme {average}.',
        noHistory:
            'Non ci sono abbastanza campagne precedenti per un confronto: ne servono {needed} concluse in questa categoria di modello con almeno 50 persone ciascuna; ce ne sono {campaigns}.',
        timeline: 'Nel tempo',
        timelineEmpty: 'Ancora nessun invio.',
        time: 'Ora',
        series: {
            attempts: 'Tentate',
            deferred: 'Rimandate',
            marketing_off: 'Marketing già disattivato',
            spam_limited: 'Invio limitato',
            opted_out: 'Disiscritte',
        },
        stopsTitle: 'Stop della protezione campagne',
        noStops: 'La protezione campagne non ha fermato questa campagna.',
        resumedAt: 'Ripresa: {date}',
    },
    spam: {
        title: 'Un segnale di pericolo ha fermato questa campagna',
        titleWarning: 'Fermata perché Meta ha rimandato molti messaggi',
        titleRunning: 'Meta sta rimandando molti messaggi',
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
        totals: 'Al momento dello stop: {attempts} persone tentate · {deferred} rimandate da Meta · {marketingOff} avevano già disattivato il marketing · {optedOut} disiscritte dopo la campagna',
        resumeWarning:
            'Un segnale di pericolo ha fermato questa campagna. Riprenderla senza risolvere la causa può abbassare la qualità del numero o portare a restrizioni sull’account.',
        resumeNote:
            'Questo stop è un avviso, non un segnale di pericolo. Alla ripresa il conteggio ricomincia.',
        confirm: 'Ho esaminato la causa e voglio continuare l’invio.',
    },
    settings: {
        title: 'Protezione campagne',
        description:
            'Osserva i segnali di Meta mentre una campagna viene inviata. I veri segnali di pericolo la fermano; i messaggi che Meta rimanda soltanto sono un avviso.',
        enabled: 'Proteggi le campagne in corso',
        stop131048:
            'Ferma subito quando Meta limita gli invii del numero (codice 131048)',
        stopRestriction: 'Ferma quando Meta applica restrizioni all’account',
        window: 'Numero di ultimi messaggi da esaminare',
        minAttempts: 'Messaggi inviati prima che contino le quote',
        ecosystemRate: 'Avvisa quando Meta rimanda più di questa quota (%)',
        optOutRate:
            'Ferma quando dopo la campagna si disiscrive più di questa quota (%)',
        qualityStop: 'Ferma quando la qualità del numero o del modello è',
        quality: { red: 'Rossa', yellow: 'Gialla o rossa', off: 'Mai' },
        templatePaused:
            'Ferma quando Meta mette in pausa o disattiva il modello',
        attribution: 'Giorni in cui una risposta conta ancora per la campagna',
        attributionHint:
            'Risposte e disiscrizioni contano per l’ultima campagna che ha raggiunto il cliente, finché non lo raggiunge la campagna successiva o non passano questi giorni.',
        save: 'Salva',
        saved: 'Protezione campagne salvata.',
        dangerTitle: 'Segnali di pericolo',
        dangerHint: 'Ognuno di questi ferma la campagna da solo.',
        qualityDrop:
            'Ferma anche quando la qualità scende sotto quella iniziale',
        deferredTitle: 'Messaggi che Meta rimanda (131049)',
        deferredHint:
            'Meta trattiene alcuni messaggi di marketing perché nessuno ne riceva troppi. La quota dipende dalla lista e non è una penalità. Chi aveva già disattivato il marketing (131050) viene contato a parte e non ferma mai una campagna.',
        stopOnDeferred: 'Ferma anche la campagna oltre questa quota',
        countingTitle: 'Come si calcolano le quote',
        history:
            'Le Sue ultime {campaigns} campagne di marketing concluse, insieme: {deferred} rimandati, {optOut} disiscritti.',
        suggestion: 'Suggerimento dalle Sue campagne: {value}',
        useSuggestion: 'Usa {value}',
        preview: {
            title: 'Provi queste impostazioni sulle Sue ultime campagne',
            hint: 'Calcolato dai dati salvati. Non cambia nulla e nessuna campagna viene fermata.',
            run: 'Anteprima',
            changed:
                'Ha cambiato le impostazioni. Rifaccia l’anteprima per vederne l’effetto.',
            empty: 'Non c’è ancora una campagna di marketing su cui provarle.',
            wouldStop: 'Si sarebbe fermata',
            wouldWarn: 'Avrebbe solo avvisato',
            wouldNot: 'Non si sarebbe fermata',
            stopAt: 'Dopo {attempts} persone, {date}',
            peaks: 'Quota più alta in un dato momento: {deferred} rimandati, {optOut} disiscritti',
            real: 'Fermata davvero {count} volta|Fermata davvero {count} volte',
            partial: 'Sono state controllate solo le prime 200.000 persone.',
        },
    },
};
export default analytics;

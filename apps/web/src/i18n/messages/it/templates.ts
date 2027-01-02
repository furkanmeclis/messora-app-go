import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Modelli',
    description:
        'I modelli di messaggio approvati da Meta possono essere inviati fuori dalla finestra di 24 ore e nelle campagne.',
    loading: 'Caricamento',
    syncFromMeta: 'Sincronizza da Meta',
    synced: 'Sincronizzato: 1 modello.|Sincronizzati: {count} modelli.',
    statuses: {
        APPROVED: 'Approvato',
        PENDING: 'In attesa',
        REJECTED: 'Rifiutato',
        PAUSED: 'In pausa',
        DISABLED: 'Disattivato',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilità',
        AUTHENTICATION: 'Autenticazione',
    },
    defaults: {
        title: 'Nuovi modelli',
        description:
            'Il generatore di modelli compila questi valori per ogni nuovo modello; lì possono ancora essere modificati. I modelli esistenti non vengono toccati.',
        language: 'Lingua',
        category: 'Categoria',
        categoryHint:
            'I modelli di autenticazione hanno un proprio tipo nel generatore.',
        footer: 'Piè di pagina (facoltativo)',
        footerHint:
            'Una riga sotto il messaggio, al massimo 60 caratteri, senza variabili. Lasci vuoto per non averlo.',
        footerPlaceholder: 'Rispondi STOP per annullare l’iscrizione',
        saved: 'Valori predefiniti dei modelli salvati.',
        openBuilder: 'Crea un modello',
    },
    filters: {
        account: 'Account',
        allAccounts: 'Tutti gli account',
        status: 'Stato',
        allStatuses: 'Tutti gli stati',
        clear: 'Cancella filtri',
    },
    rejections: {
        ABUSIVE_CONTENT: 'il contenuto è stato ritenuto offensivo o fuorviante',
        INCORRECT_CATEGORY: 'la categoria non corrisponde al contenuto',
        INVALID_FORMAT:
            'il formato non rispetta una regola. Cause frequenti: il testo inizia o finisce con una variabile, due variabili sono una accanto all’altra, un testo breve contiene troppe variabili o le variabili non sono numerate in ordine',
        PROMOTIONAL: 'il contenuto è promozionale; usi la categoria Marketing',
        SCAM: 'il contenuto sembra una truffa',
        TAG_CONTENT_MISMATCH:
            'la lingua o la categoria non corrisponde al contenuto',
    },
    list: {
        search: 'Cerca modelli',
        category: 'Categoria',
        allCategories: 'Tutte le categorie',
        language: 'Lingua',
        allLanguages: 'Tutte le lingue',
        headerType: 'Intestazione',
        allHeaders: 'Qualsiasi intestazione',
        mediaHeader: 'Immagine, video o documento',
        count: '1 modello|{count} modelli',
        useInCampaign: 'Usa in una campagna',
        details: 'Dettagli',
        status: 'Stato',
        parameterFormat: 'Variabili',
        qualityLabel: 'Qualità',
        syncedLabel: 'Sincronizzato',
        variables: 'Variabili ed esempi',
        label: 'Modelli',
        emptyFiltered: 'Nessun modello corrisponde a questi filtri',
        empty: 'Ancora nessun modello',
        emptyFilteredHint: 'Provi un altro account o stato.',
        emptyHint:
            'Crei un modello qui oppure sincronizzi l’account per importare quelli creati in Meta Business Suite.',
        emptyNoAccounts:
            'I modelli compaiono quando un account WhatsApp viene collegato in Canali.',
        positional: 'numerate',
        named: 'con nome',
        rejected: 'Rifiutato: {reason}',
        synced: 'Sincronizzato {time}',
        quality: ' · qualità {score}',
        qualities: {
            HIGH: 'alta',
            MEDIUM: 'media',
            LOW: 'bassa',
            GREEN: 'verde',
            YELLOW: 'gialla',
            RED: 'rossa',
        },
        copy: 'Correggi e invia di nuovo',
        startFrom: 'Usa come punto di partenza',
    },
    delete: {
        label: 'Elimina {name} ({language})',
        title: 'Eliminare {name} ({language})?',
        description:
            'Questa versione linguistica viene eliminata anche su Meta. Le campagne che la usano non possono più partire e Meta non consente di riutilizzare il nome per 30 giorni.',
        done: 'Modello eliminato.',
    },
    preview: {
        title: 'Anteprima',
        header: 'Intestazione {format}',
        formats: {
            IMAGE: 'immagine',
            VIDEO: 'video',
            DOCUMENT: 'documento',
            LOCATION: 'posizione',
        },
        noBody: 'Nessun testo del corpo',
        copyCode: 'Copia codice',
        autofill: 'Compilazione automatica',
        callNow: 'Chiama ora',
        seeAll: 'Vedi tutte le opzioni',
        otpBody: 'è il tuo codice di verifica.',
        otpSecurity: 'Per la tua sicurezza, non condividere questo codice.',
        otpExpiry: 'Questo codice scade tra {minutes} minuti.',
        offerHeading: 'Offerta a tempo limitato',
        offerEndsIn: 'L’offerta termina tra {time}',
        offerEndsSample: 'L’offerta termina tra … (impostato all’invio)',
        offerEnded: 'Offerta terminata',
        daysHours: '{days} g {hours} h',
        hoursMinutes: '{hours} h {minutes} min',
        minutes: '{minutes} min',
        buttonTypes: {
            QUICK_REPLY: 'quick_reply',
            URL: 'url',
            PHONE_NUMBER: 'phone_number',
            COPY_CODE: 'copy_code',
            OTP: 'otp',
        },
    },
    create: {
        headerKinds: {
            NONE: 'Nessuna',
            TEXT: 'Testo',
            IMAGE: 'Immagine',
            VIDEO: 'Video',
            DOCUMENT: 'Documento',
        },
        sampleHint:
            'Un file di esempio per la revisione di Meta (JPEG/PNG, MP4 o PDF).',
        sampleUploaded: 'Esempio caricato: {name}',
        open: 'Nuovo modello',
        title: 'Nuovo modello',
        description:
            'Viene inviato a Meta per la revisione; può essere usato una volta approvato.',
        account: 'Account',
        chooseAccount: 'Scegli un account',
        name: 'Nome',
        nameHint:
            'Lettere minuscole (a–z), cifre e trattini bassi; le altre lettere vengono convertite mentre scrive.',
        namePlaceholder: 'order_update',
        language: 'Lingua',
        category: 'Categoria',
        variables: 'Variabili',
        numbered: 'Numerate: {example}',
        namedFormat: 'Con nome: {example}',
        header: 'Testo dell’intestazione (facoltativo)',
        body: 'Corpo',
        bodyPlaceholderNamed:
            'Ciao {{first_name}}, il tuo ordine {{order_id}} è stato spedito.',
        bodyPlaceholderPositional:
            'Ciao {{1}}, il tuo ordine {{2}} è stato spedito.',
        bodyHintNamed: 'Inserisca le variabili come {{name}}.',
        bodyHintPositional:
            'Inserisca le variabili come {{1}}, {{2}} … in ordine.',
        examples: 'Valori di esempio',
        examplesHint:
            'Meta revisiona il modello con questi valori. Ciò che riceve il cliente lo sceglie all’invio.',
        exampleHeader: 'Intestazione {variable}',
        exampleBody: 'Corpo {variable}',
        footer: 'Piè di pagina (facoltativo)',
        footerPlaceholder: 'Rispondi STOP per annullare l’iscrizione',
        buttons: 'Pulsanti (facoltativi)',
        buttonType: 'Tipo del pulsante {n}',
        buttonTypes: {
            QUICK_REPLY: 'Risposta rapida',
            URL: 'Sito web',
            PHONE_NUMBER: 'Chiamata',
        },
        buttonText: 'Testo del pulsante {n}',
        buttonTextPlaceholder: 'Testo del pulsante',
        removeButton: 'Rimuovi pulsante {n}',
        buttonAddress: 'Indirizzo del pulsante {n}',
        buttonPhone: 'Numero di telefono del pulsante {n}',
        buttonExample: 'Indirizzo di esempio del pulsante {n}',
        addButton: 'Aggiungi pulsante',
        submit: 'Invia per la revisione',
        submitted: 'Modello inviato per la revisione.',
    },
    builder: {
        description:
            'Costruisca il modello passo dopo passo; l’anteprima lo mostra come lo vedrà WhatsApp. I limiti di Meta vengono verificati mentre scrive.',
        fix: 'Alcuni campi richiedono attenzione.',
        departmentsHint: 'Quali reparti possono usare questo modello?',
        departmentsNone:
            'Se non ne sceglie nessuno, vedono il modello solo proprietari e amministratori.',
        departmentsLater:
            'I reparti non sono stati salvati: apra il modello e li scelga lì.',
        basics: 'Tipo, categoria e lingua',
        basicsHint:
            'Il tipo determina quali componenti e pulsanti sono disponibili.',
        kind: 'Tipo di modello',
        kinds: {
            standard: 'Standard',
            carousel: 'Carosello',
            lto: 'Offerta a tempo limitato',
            authentication: 'Password monouso',
        },
        kindHints: {
            standard:
                'Intestazione, corpo, piè di pagina e fino a 10 pulsanti.',
            carousel: 'Marketing: un messaggio e 2–10 schede scorrevoli.',
            lto: 'Marketing: conto alla rovescia fino alla fine dell’offerta e un coupon.',
            authentication:
                'Codici di verifica con un pulsante di copia o di compilazione automatica.',
        },
        marketingOnly: 'Questo tipo è solo per i modelli di marketing.',
        authOnly:
            'I modelli con password monouso sono modelli di autenticazione.',
        header: 'Intestazione',
        headerHint:
            'Facoltativa: testo, immagine, video, documento o una mappa con posizione.',
        ltoHeaderHint:
            'Facoltativa: un’immagine o un video (nessuna intestazione di testo).',
        headerKinds: {
            NONE: 'Nessuna',
            TEXT: 'Testo',
            IMAGE: 'Immagine',
            VIDEO: 'Video',
            DOCUMENT: 'Documento',
            LOCATION: 'Posizione',
        },
        headerText: 'Testo dell’intestazione',
        headerTextHint: 'Fino a 60 caratteri e una variabile.',
        sample: 'File di esempio',
        locationHint:
            'Il luogo viene scelto all’invio (latitudine, longitudine, nome, indirizzo); WhatsApp lo mostra come mappa.',
        body: 'Corpo del messaggio',
        addVariable: 'Aggiungi variabile',
        ltoText: 'Testo dell’offerta',
        ltoTextHint:
            'Mostrato sopra il conto alla rovescia, fino a 16 caratteri.',
        ltoTextPlaceholder: 'Offerta in scadenza!',
        ltoExpiration: 'Mostra il conto alla rovescia',
        footer: 'Piè di pagina',
        footerHint:
            'Testo piccolo facoltativo sotto il messaggio, senza variabili.',
        buttons: 'Pulsanti',
        buttonsHint:
            '{count} di {max}. Sono proposti solo i tipi consentiti da questa categoria.',
        buttonTypes: {
            QUICK_REPLY: 'Risposta rapida',
            URL: 'Sito web',
            PHONE_NUMBER: 'Chiama numero',
            COPY_CODE: 'Copia codice',
            VOICE_CALL: 'Chiamata WhatsApp',
            FLOW: 'Flow',
        },
        buttonN: 'Pulsante {n} · {type}',
        valueLabels: {
            URL: 'Indirizzo',
            PHONE_NUMBER: 'Numero di telefono',
            COPY_CODE: 'Codice di esempio',
            FLOW: 'ID o nome del Flow',
        },
        urlHint:
            'Al massimo una variabile, alla fine: https://shop.example/{{1}}',
        flowHint:
            'Un Flow esistente e pubblicato; i numeri vengono usati come ID del Flow.',
        flowAction: 'Al tocco',
        flowActions: {
            navigate: 'Apri schermata',
            data_exchange: 'Scambio di dati',
        },
        quickReplyGroup:
            'Le risposte rapide restano insieme, prima o dopo gli altri pulsanti.',
        ltoButtons: 'Coupon e link',
        ltoButtonsHint:
            'Un’offerta a tempo limitato ha un pulsante facoltativo per copiare il codice e un pulsante sito web.',
        couponExample: 'Coupon di esempio',
        couponHint:
            'Il codice reale viene impostato all’invio (lo compila un’offerta), fino a 15 caratteri.',
        urlText: 'Testo del pulsante',
        url: 'Indirizzo',
        urlExample: 'Indirizzo completo di esempio',
        ltoNote:
            'L’ora di fine non fa parte del modello: viene inviata con ogni messaggio (la compila un’offerta collegata). WhatsApp Web e desktop non mostrano l’offerta.',
        cards: 'Schede',
        cardsHint:
            '{count} di {max} schede (almeno 2). Tutte le schede hanno la stessa struttura.',
        cardHeader: 'Media della scheda',
        cardBody: 'Le schede hanno un testo',
        cardBodyText: 'Testo della scheda',
        cardButtons: 'Pulsanti della scheda (fino a 2)',
        identical:
            'Meta richiede schede identiche: la struttura vale per tutte, testi e indirizzi possono variare.',
        removeCard: 'Rimuovi scheda {n}',
        addCard: 'Aggiungi scheda',
        urlSuffixExample: 'Esempio della variabile',
        otp: 'Password monouso',
        otpHint:
            'Meta scrive il messaggio ("<code> è il tuo codice di verifica.") nella lingua del modello; Lei sceglie il pulsante.',
        otpType: 'Pulsante',
        otpTypes: {
            COPY_CODE: 'Copia codice',
            ONE_TAP: 'Compilazione automatica con un tocco',
            ZERO_TAP: 'Zero tocchi',
        },
        otpTypeHints: {
            COPY_CODE: 'Funziona ovunque: l’utente copia il codice.',
            ONE_TAP:
                'Android: inserisce il codice nella Sua app; gli altri dispositivi ricevono un pulsante di copia.',
            ZERO_TAP:
                'Android: il codice arriva alla Sua app senza tocchi; richiede la Sua app e i termini di Meta.',
        },
        otpSecurity: 'Aggiungi la raccomandazione di sicurezza',
        otpExpiry: 'Il codice scade dopo (minuti)',
        otpExpiryHint: '1–90; mostrato sotto il messaggio.',
        otpButtonText: 'Testo del pulsante di copia (facoltativo)',
        otpAutofill:
            'Testo del pulsante di compilazione automatica (facoltativo)',
        otpPackage: 'Nome del pacchetto Android',
        otpHash: 'Hash della firma dell’app',
        otpHashHint: '11 caratteri.',
        otpTerms:
            'Accetto i termini zero tocchi di Meta (il codice dell’utente viene consegnato automaticamente all’app).',
        previewNote: 'I valori di esempio sostituiscono le variabili.',
        ltoPreviewNote:
            'Il conto alla rovescia mostra una fine di esempio; ogni messaggio porta quella reale.',
        copied: 'Questa è una copia del modello rifiutato “{name}”. Corregga ciò che Meta ha contestato e la invii con il nuovo nome; il vecchio modello resta invariato. Immagini, video o documenti di esempio vanno scelti di nuovo.',
        variableHint:
            'Che cosa rappresenta la variabile? Qui riceve un esempio per la revisione di Meta; il valore reale lo sceglie quando invia il modello.',
        variableKinds: {
            customer_name: 'Nome del cliente',
            order_number: 'Numero d’ordine',
            date: 'Data',
            amount: 'Importo',
            other: 'Altro',
        },
        variableSamples: {
            customer_name: 'Anna',
            order_number: '48213',
            date: '25 marzo',
            amount: '120 €',
        },
    },
    validation: {
        variableStart:
            'Il testo non può iniziare con una variabile, Meta lo rifiuta: scriva qualche parola prima di {variable}, ad esempio “Buongiorno”.',
        variableEnd:
            'Il testo non può finire con una variabile, Meta lo rifiuta: aggiunga qualche parola o un punto dopo {variable}.',
        variablesTogether:
            '{first} e {second} sono una accanto all’altra e Meta può rifiutarle: scriva del testo tra le due.',
        tooManyVariables:
            'Il testo è troppo breve per {count} variabili; Meta lo rifiuta. Scriva più testo o usi meno variabili.',
        nameTaken:
            'Esiste già un modello con questo nome in questa lingua. Scelga un altro nome.',
        unchanged:
            'È cambiato solo il nome; Meta rifiuterebbe di nuovo lo stesso testo. Corregga prima ciò che è stato rifiutato.',
        headerText: 'Digiti il testo dell’intestazione.',
        headerSample: 'Carichi un file di esempio per l’intestazione.',
        sampleUploading: 'Attendi che il file di esempio finisca di caricarsi.',
        chooseAccount: 'Scelga un account.',
        name: 'Usi lettere minuscole (a–z), cifre e trattini bassi.',
        language: 'Scelga una lingua.',
        bodyRequired: 'Il testo del corpo è obbligatorio.',
        max1024: 'Al massimo 1024 caratteri.',
        max60: 'Al massimo 60 caratteri.',
        headerOneVariable: 'Un’intestazione può avere una sola variabile.',
        footerNoVariables: 'Il piè di pagina non può contenere variabili.',
        exampleRequired: 'Meta richiede un valore di esempio.',
        buttonTextRequired: 'Il testo del pulsante è obbligatorio.',
        https: 'Un indirizzo https://.',
        urlVariable: 'Un solo {{1}}, alla fine dell’indirizzo.',
        urlExample: 'Indirizzo di esempio completo.',
        phone: 'Numero di telefono in formato internazionale.',
        max: 'Al massimo {max} caratteri.',
        tooManyButtons: 'Al massimo 10 pulsanti.',
        quickReplyGroup:
            'Tenga insieme le risposte rapide, prima o dopo gli altri pulsanti.',
        couponRequired: 'Indichi un codice di esempio.',
        flowRequired: 'Indichi il Flow (ID o nome).',
        ltoText: 'Digiti il testo dell’offerta.',
        cardCount: 'Un carosello ha da 2 a 10 schede.',
        cardSample: 'Carichi un file di esempio per la scheda.',
        otpExpiry: 'Tra 1 e 90 minuti.',
        package: 'Un nome di pacchetto Android come com.example.app.',
        signature: '11 caratteri: lettere, cifre, + / =.',
        zeroTapTerms:
            'Zero tocchi richiede l’accettazione dei termini di Meta.',
        positionalNumbers:
            'Le variabili posizionali sono numeri: usi {{1}}, {{2}} … invece di {variable}.',
        positionalOrder:
            'Numeri le variabili in ordine senza salti: {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Le variabili con nome usano lettere minuscole, cifre e trattini bassi: {variable} non è consentito.',
    },
    fee: {
        label: 'Costo Meta stimato:',
        free: 'nessuno al momento',
        unknown: 'sconosciuto',
        hint: 'Meta lo addebita al Suo account WhatsApp; non fa parte del Suo piano Messora.',
        reasons: {
            no_country:
                'Senza numero di telefono non si possono stabilire il Paese e quindi il prezzo.',
            no_currency:
                'Meta non ha ancora comunicato la valuta del Suo account WhatsApp.',
            no_rate:
                'Non c’è ancora un prezzo per questo Paese e questa categoria di messaggio. Meta può comunque addebitare un costo.',
        },
    },
    sort: {
        label: 'Ordine',
        newest: 'Più recenti',
        used: 'Ultimo uso',
        name: 'Per nome',
    },
    picker: {
        title: 'Scegli un modello',
        description: 'Cerca, spostati con le frecce e scegli con Invio.',
        use: 'Usa questo modello',
        chosen: 'Scelto',
        lastUsed: 'Ultimo uso: {date}',
        neverUsed: 'Non ancora usato',
    },
    search: {
        foundIn: 'Trovato anche in: {parts}',
        parts: {
            moreButtons: 'altri pulsanti',
            link: 'il link di un pulsante',
            phone: 'il numero di un pulsante',
            cards: 'le schede',
        },
    },
    buttonAutomations: {
        title: 'Automazioni dei pulsanti',
        hint: 'L’automazione che viene eseguita quando un cliente tocca il pulsante in un messaggio di campagna. Da sola non avvia nulla: all’avvio di ogni campagna viene chiesto se eseguirle.',
        none: 'Nessuna automazione',
        choose: 'Automazione del pulsante “{button}”',
        off: '{name} (disattivata)',
        remove: 'Rimuovi assegnazione',
        saved: 'Automazione del pulsante salvata.',
        state: {
            inactive:
                'Questa automazione è disattivata. Un tocco non la avvia finché non è attiva.',
            deleted:
                '“{name}” è stata eliminata. Un tocco sul pulsante non avvia nulla.',
            button_missing:
                'Il modello non ha più questo pulsante; l’assegnazione non ha effetto.',
        },
    },
    tags: {
        label: 'Etichette',
        filter: 'Etichetta',
        all: 'Tutte le etichette',
        none: 'Ancora nessuna etichetta.',
        manage: 'Gestisci etichette',
        edit: 'Modifica etichette',
        hint: 'Le sue etichette per i modelli. Restano in Messora e non vanno mai a Meta. Un’etichetta vale per tutte le lingue di un modello.',
        new: 'Nuova etichetta',
        editNamed: 'Modifica {name}',
        deleteNamed: 'Elimina {name}',
        deleteTitle: 'Eliminare l’etichetta {name}?',
        deleteText: 'Viene tolta da tutti i modelli. I modelli restano.',
        used: '1 modello|{count} modelli',
        saved: 'Etichetta salvata.',
        deleted: 'Etichetta eliminata.',
        templateSaved: 'Etichette del modello salvate.',
    },
    detail: {
        fullPage: 'Apri a pagina intera',
        back: 'Tutti i modelli',
        account: 'Account WhatsApp',
        submittedBy: 'Inviato da',
        submittedAt: 'Inviato il',
        metaUpdated: 'Ultima modifica su Meta',
        since: 'dal {time}',
        statusHints: {
            APPROVED: 'Può essere inviato.',
            PENDING:
                'Meta lo sta esaminando, possono volerci fino a 24 ore. Nel frattempo non può essere inviato.',
            REJECTED: 'Meta lo ha rifiutato, quindi non può essere inviato.',
            PAUSED: 'Meta lo ha messo in pausa perché troppe persone lo hanno segnalato, bloccato o ignorato. Non può essere inviato fino alla fine della pausa.',
            DISABLED: 'Meta lo ha disattivato. Non può più essere inviato.',
        },
        pauses: {
            FIRST_PAUSE: 'Prima pausa: finisce da sola dopo 3 ore.',
            SECOND_PAUSE:
                'Seconda pausa: finisce da sola dopo 6 ore. La prossima volta Meta disattiva il modello.',
            RATE_LIMITING_PAUSE:
                'Per ora Meta limita quanto spesso può essere inviato.',
        },
        disableAt: 'Meta lo disattiva il {time}.',
        metaSays: 'Meta dice: {text}',
        recommends: 'Meta consiglia: {text}',
        qualityHints: {
            GREEN: 'Poche persone lo segnalano o lo bloccano.',
            YELLOW: 'Alcune persone lo segnalano o lo bloccano. Lo invii meno spesso e solo a chi se lo aspetta.',
            RED: 'Molte persone lo segnalano o lo bloccano. Meta può metterlo in pausa: cambi il testo o lo invii a meno persone.',
        },
        qualityReasons: 'Motivi indicati da Meta: {reasons}',
        categoryChanged:
            'Meta ha cambiato la categoria da {from} a {to}. Con essa cambia il prezzo di ogni messaggio.',
        categoryAnnounced:
            'Meta cambierà la categoria da {from} a {to} il {time}. Con essa cambia il prezzo di ogni messaggio.',
        categoryAnnouncedSoon:
            'Meta cambierà la categoria da {from} a {to}. Con essa cambia il prezzo di ogni messaggio.',
        marketingPrice:
            'I messaggi di marketing di solito costano più di quelli di utilità, e Meta limita quanti ne riceve una persona.',
        figures: 'Dati',
        figuresHint:
            'Messaggi inviati da Messora con questo modello nel periodo scelto.',
        period: 'Periodo',
        days: 'Ultimo giorno|Ultimi {count} giorni',
        custom: 'Scegli le date',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        replied: 'Con risposta',
        failed: 'Non riusciti',
        usage: 'Dove è usato',
        campaigns: 'Campagne',
        automations: 'Automazioni',
        offers: 'Offerte',
        active: 'attiva',
        inactive: 'non attiva',
        unused: 'Nessuna campagna, automazione o offerta lo usa.',
        more: 'e altri {count}',
        customerMessages:
            'È impostato anche per i messaggi ai clienti dei suoi clienti.',
        history: 'Cronologia',
        noHistory: 'Ancora nulla di registrato.',
        by: 'da {name}',
        events: {
            submitted: 'Inviato per la revisione',
            status: 'Stato: {from} → {to}',
            statusTo: 'Stato: {to}',
            quality: 'Qualità: {from} → {to}',
            qualityTo: 'Qualità: {to}',
            category: 'Categoria: {from} → {to}',
            announced: 'Cambio di categoria annunciato: {from} → {to}',
            announcedAt:
                'Cambio di categoria annunciato: {from} → {to} il {time}',
            edited: 'Modificato',
            editedParts: 'Modificato: {parts}',
            other: 'Cambiato',
        },
        parts: {
            header: 'intestazione',
            body: 'testo',
            footer: 'piè di pagina',
            buttons: 'pulsanti',
            category: 'categoria',
            other: 'altre parti',
        },
    },
    edit: {
        action: 'Modifica',
        title: 'Modifica modello',
        description:
            'La sua versione sostituisce l’intero modello su Meta. Nome e lingua non si possono cambiare.',
        left: 'Modifiche rimaste: {day} in 24 ore, {month} in 30 giorni.',
        next: 'La prossima modifica sarà possibile il {time}.',
        blocked: {
            status: 'Si possono modificare solo i modelli approvati, rifiutati e in pausa.',
            campaign:
                'Una campagna programmata, in corso o in pausa usa questo modello: {names}. Lo modifichi quando la campagna è finita o annullata.',
            limit: 'Meta permette di modificare un modello approvato una volta in 24 ore e 10 volte in 30 giorni.',
        },
        unsupported:
            'Questo modello ha parti che Messora non può modificare. Lo modifichi in WhatsApp Manager di Meta per non perderle.',
        review: 'Meta può esaminare di nuovo il modello. Finché non è approvato non può essere inviato.',
        usedBy: 'È usato qui: {names}.',
        variablesChanged:
            'Ha cambiato le variabili. Controlli poi tutto ciò che usa il modello, altrimenti i messaggi non partiranno.',
        categoryLocked:
            'Meta non permette di cambiare la categoria di un modello approvato.',
        currentFile: 'file attuale',
        save: 'Salva e invia per la revisione',
        confirm: 'Inviare questa modifica a Meta?',
        done: 'La modifica è stata inviata a Meta.',
        unchanged: 'Non ha ancora cambiato nulla.',
        sendAsNew: 'Invia come nuovo modello',
        carried:
            'Questo è ciò che ha scritto per il modello “{name}”, con un nuovo nome. Lo controlli prima dell’invio; il vecchio modello resta invariato. Le immagini, i video o i documenti di esempio del modello vanno scelti di nuovo.',
    },
};
export default templates;

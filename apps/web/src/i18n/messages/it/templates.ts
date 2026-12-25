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
};
export default templates;

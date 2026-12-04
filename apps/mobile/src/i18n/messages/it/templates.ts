import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Modelli',
    search: 'Cerca per nome o lingua',
    new: 'Nuovo modello',
    filters: 'Filtri',
    allStatuses: 'Tutti gli stati',
    allCategories: 'Tutte le categorie',
    allAccounts: 'Tutti gli account',
    count: '1 modello|{count} modelli',
    emptyTitle: 'Ancora nessun modello',
    emptyBody: 'Ne crei uno qui o nel pannello web; Meta lo esamina prima.',
    emptyFiltered: 'Nessun modello corrisponde a questi filtri.',
    select: 'Selezioni un modello per vederlo.',
    statuses: {
        APPROVED: 'Approvato',
        PENDING: 'In attesa',
        REJECTED: 'Rifiutato',
        PAUSED: 'In pausa',
        DISABLED: 'Disattivato',
        DRAFT: 'Bozza',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utility',
        AUTHENTICATION: 'Autenticazione',
    },
    quality: {
        GREEN: 'Qualità alta',
        YELLOW: 'Qualità media',
        RED: 'Qualità bassa',
        UNKNOWN: 'Qualità non ancora valutata',
    },
    detail: {
        account: 'Account',
        language: 'Lingua',
        category: 'Categoria',
        quality: 'Qualità',
        format: 'Variabili',
        preview: 'Anteprima',
        synced: 'Sincronizzato {time}',
        noEdit: 'Meta non consente di modificare un modello inviato. Ne crei uno nuovo.',
        copy: 'Usa come punto di partenza',
        facts: 'Dettagli',
        actions: 'Azioni',
        metaReason: 'Codice di Meta: {code}',
        previewHint: 'Le variabili mostrano gli esempi forniti a Meta.',
    },
    delete: {
        action: 'Elimina modello',
        title: 'Eliminare {name}?',
        body: 'Il modello viene eliminato su Meta in tutte le lingue. Le campagne che lo usano non potranno più inviarlo.',
        done: 'Modello eliminato',
    },
    drafts: {
        title: 'Bozze',
        open: 'Apri bozza',
        delete: 'Elimina bozza',
        deleted: 'Bozza eliminata',
        saved: 'Bozza salvata',
        save: 'Salva bozza',
        unsupported:
            'Questa bozza usa parti che l’app non può modificare (carosello, offerta, posizione o Flow). La apra nel pannello web.',
        updated: 'Modificata {time}',
    },
    builder: {
        title: 'Nuovo modello',
        readOnly:
            'Lo spazio di lavoro è in sola lettura: al momento non è possibile inviare modelli.',
        noAccounts: 'Colleghi prima un account WhatsApp nel pannello web.',
        scope: 'Modelli standard. Caroselli, offerte a tempo limitato e modelli di autenticazione si creano nel pannello web.',
        account: 'Account WhatsApp',
        name: 'Nome',
        nameHint: 'Lo vedono solo il Suo team e Meta.',
        languageHint:
            'Il testo deve essere in questa lingua, altrimenti Meta lo rifiuta.',
        format: 'Come si scrivono le variabili',
        positional: 'Numerate {{1}}',
        named: 'Con nome {{name}}',
        headerKinds: {
            NONE: 'Nessuna',
            TEXT: 'Testo',
            IMAGE: 'Immagine',
            VIDEO: 'Video',
            DOCUMENT: 'Documento',
        },
        headerText: 'Testo dell’intestazione',
        headerFile: 'File di esempio',
        headerFileHint:
            'Meta esamina il modello con questo file. Ogni invio può usarne un altro.',
        pickFile: 'Scegli dalla libreria',
        changeFile: 'Cambia file',
        preparingFile: 'Preparazione del file per Meta…',
        chooseAccountFirst: 'Scelga prima l’account.',
        body: 'Corpo',
        bodyHint:
            '*grassetto*, _corsivo_ e ~barrato~ funzionano come in WhatsApp.',
        examples: 'Valori di esempio',
        examplesHint:
            'Meta esamina il messaggio con questi valori. Usi valori inventati, non quelli di un cliente reale.',
        example: 'Esempio per {name}',
        footer: 'Piè di pagina',
        footerHint:
            'Una piccola riga grigia, senza variabili. Qui va indicato come disiscriversi.',
        buttonTypes: {
            QUICK_REPLY: 'Risposta rapida',
            URL: 'Link',
            PHONE_NUMBER: 'Chiama',
            COPY_CODE: 'Copia codice',
        },
        buttonText: 'Testo del pulsante',
        url: 'Indirizzo',
        urlHint: 'https://… ; {{1}} alla fine lo rende personale.',
        urlExample: 'Indirizzo di esempio',
        phone: 'Numero di telefono',
        code: 'Codice di esempio',
        preview: 'Anteprima',
        submit: 'Invia per la revisione',
        submitShort: 'Invia',
        savedAs: 'Salvato come {name}',
        submitted: 'Inviato. Di solito Meta lo esamina in pochi minuti.',
        steps: {
            purpose: 'Scopo',
            message: 'Messaggio',
            frame: 'Intestazione e piè di pagina',
            buttons: 'Pulsanti',
            review: 'Verifica e invio',
        },
        stepHints: {
            purpose:
                'Indichi a cosa serve il messaggio. Meta lo valuta in base a questo.',
            message:
                'Scriva il testo e inserisca ciò che cambia da persona a persona.',
            frame: 'Facoltativo: qualcosa che attiri l’attenzione e una piccola riga alla fine.',
            buttons: 'Facoltativo: cosa si può fare con un tocco.',
            review: 'Un ultimo sguardo prima della revisione di Meta.',
        },
        categoryTitle: 'A cosa serve?',
        categoryHints: {
            MARKETING: 'Offerte, novità, inviti, tutto ciò che è promozionale',
            UTILITY:
                'Su qualcosa che il cliente ha fatto: ordine, appuntamento, pagamento',
        },
        categoryRule:
            'Meta verifica la categoria. Un messaggio che promuove anche qualcosa è Marketing, e Meta può cambiarla.',
        languageTitle: 'Scegli la lingua',
        languageOf: 'Lingua del messaggio',
        bodyPlaceholder: 'Buongiorno, il Suo ordine è in viaggio.',
        personal: 'Inserisci un dato variabile',
        personalHint:
            'Viene inserito dove si trova il cursore. Il contenuto si sceglie all’invio.',
        variables: {
            name: 'Nome del cliente',
            order: 'Numero d’ordine',
            date: 'Data',
            amount: 'Importo',
            other: 'Altro',
            nameExample: 'Giulia',
            orderExample: '10482',
            dateExample: '12 marzo',
            amountExample: '49,90 €',
        },
        formatHint: 'Conta solo per chi invia tramite API.',
        advice: {
            edge: 'Meta rifiuta spesso un testo che inizia o finisce con una variabile. Aggiunga una parola prima o dopo.',
            adjacent:
                'Due variabili sono affiancate. Meta spesso lo rifiuta: inserisca delle parole in mezzo.',
            many: 'Troppe variabili per così poco testo. Meta può rifiutarlo: aggiunga altro testo.',
            shortLink:
                'I link abbreviati e wa.me vengono spesso rifiutati. Usi il Suo indirizzo.',
        },
        headerTitle: 'In alto',
        headerHints: {
            NONE: 'Solo il testo',
            TEXT: 'Una riga in grassetto sopra il testo',
            IMAGE: 'Un’immagine del prodotto o dell’offerta',
            VIDEO: 'Un breve video che si riproduce nella chat',
            DOCUMENT: 'Un PDF, ad es. una fattura o un catalogo',
        },
        addButtonTitle: 'Aggiungi un pulsante',
        buttonHints: {
            QUICK_REPLY: 'Risponde con un tocco; lo vede nella chat',
            URL: 'Apre una pagina',
            PHONE_NUMBER: 'Chiama un numero',
            COPY_CODE: 'Copia un codice sconto',
        },
        buttonsRule:
            'Fino a 10 pulsanti: due link, una chiamata, un codice. Le risposte rapide restano insieme.',
        removeThisButton: 'Rimuovi questo pulsante',
        noButtons: 'Nessun pulsante',
        previewEmpty: 'Il testo compare qui mentre scrive.',
        check: 'C’è tutto?',
        fixThis: 'Qui manca qualcosa. Tocchi per correggere.',
        afterTitle: 'Meta esamina ogni modello',
        afterBody:
            'Di solito bastano minuti, al massimo un giorno. Fino ad allora non si può inviare. Se Meta lo rifiuta, trova il motivo nel modello.',
        notSubmitted: 'Il modello non è stato inviato',
    },
    validation: {
        headerText: 'Inserisca il testo dell’intestazione.',
        headerSample: 'Scelga un file di esempio per l’intestazione.',
        chooseAccount: 'Scelga un account.',
        name: 'Gli dia un nome con lettere o cifre.',
        language: 'Scelga la lingua.',
        bodyRequired: 'Il testo del corpo è obbligatorio.',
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
        positionalNumbers:
            'Le variabili posizionali sono numeri: usi {{1}}, {{2}} … invece di {variable}.',
        positionalOrder:
            'Numeri le variabili in ordine senza salti: {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Le variabili con nome usano lettere minuscole, cifre e trattini bassi: {variable} non è consentito.',
    },
    allLanguages: 'Tutte le lingue',
    card: {
        offer: 'Offerta a tempo limitato',
        carousel: '{count} scheda|{count} schede',
    },
    picker: {
        title: 'Scelga un modello',
        searchPlaceholder: 'Nome, testo o lingua',
        recent: 'Usati di recente',
        all: 'Tutti i modelli',
        more: 'Mostra altri {count}',
        use: 'Usa questo modello',
        change: 'Scelga un altro modello',
        emptyBody:
            'Si possono inviare solo i modelli approvati da Meta. Ne crei uno in Modelli.',
        pending:
            'Meta la sta ancora esaminando. Si potrà inviare dopo l’approvazione.',
        notApproved: 'Al momento Meta non ne consente l’invio.',
    },
    rejections: {
        ABUSIVE_CONTENT:
            'Meta ha ritenuto il contenuto offensivo o fuorviante. Lo riscriva in modo neutro, senza minacce né false promesse.',
        INCORRECT_CATEGORY:
            'La categoria non corrisponde al contenuto. Offerte e novità sono marketing; i messaggi su un ordine o un appuntamento sono Utility.',
        INVALID_FORMAT:
            'Il formato non è valido. Controlli variabili, caratteri speciali e interruzioni di riga.',
        PROMOTIONAL:
            'Il contenuto è promozionale. Ricrei il modello nella categoria Marketing.',
        SCAM: 'Il contenuto sembra una truffa. Indichi il nome dell’azienda e non chieda password, codici o dati della carta.',
        TAG_CONTENT_MISMATCH:
            'La lingua o la categoria non corrisponde al contenuto. Controlli in quale lingua è scritto il testo.',
    },
};
export default templates;

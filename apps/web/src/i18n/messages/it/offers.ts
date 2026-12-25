import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Offerte',
    description:
        'Offerte a tempo limitato promosse dalle Sue campagne. I modelli di offerta a tempo limitato mostrano su WhatsApp il conto alla rovescia fino alla scadenza.',
    nav: {
        label: 'Modelli e offerte',
        templates: 'Modelli',
        offers: 'Offerte',
    },
    new: 'Nuova offerta',
    edit: 'Modifica offerta',
    create: 'Crea offerta',
    dialogHint:
        'Le campagne collegate all’offerta ne riprendono scadenza, coupon e immagine; si fermano quando l’offerta termina.',
    status: 'Stato',
    statuses: {
        draft: 'Bozza',
        scheduled: 'Programmata',
        active: 'Attiva',
        expired: 'Terminata',
    },
    fields: {
        title: 'Titolo',
        discount: 'Sconto',
        discountPlaceholder: '25% di sconto',
        coupon: 'Codice coupon',
        starts: 'Inizio',
        ends: 'Fine',
        product: 'Prodotto o servizio',
        description: 'Descrizione',
        image: 'Immagine (https)',
        cta: 'Pagina dell’offerta',
        template: 'Modello',
    },
    noTemplate: 'Nessun modello',
    ltoTag: 'conto alla rovescia',
    publish: 'Pubblica (attiva tra inizio e fine)',
    preview: 'Anteprima',
    ltoNote:
        'Modello di offerta a tempo limitato: WhatsApp mostra il conto alla rovescia fino alla scadenza e il coupon. WhatsApp Web e desktop indicano che l’offerta lì non è supportata.',
    fallbackNote:
        'Solo i modelli di offerta a tempo limitato mostrano il conto alla rovescia di WhatsApp. Con un normale modello di marketing, l’immagine dell’offerta riempie un’intestazione immagine vuota e i segnaposto {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} e {{offer_url}} completano il resto.',
    empty: 'Ancora nessuna offerta',
    emptyHint:
        'Crei un’offerta e la colleghi a una campagna: alla scadenza dell’offerta la campagna si ferma.',
    editLabel: 'Modifica {title}',
    endLabel: 'Termina {title} ora',
    deleteLabel: 'Elimina {title}',
    deleteTitle: 'Eliminare {title}?',
    deleteBody:
        'Le campagne che la usavano mantengono i propri valori; non viene inviato nulla di nuovo.',
    created: 'Offerta creata.',
    saved: 'Offerta salvata.',
    ended: 'Offerta terminata; le campagne che la usano sono in pausa.',
    deleted: 'Offerta eliminata.',
    approval: {
        label: 'Approvazione Meta',
        approved: 'Approvato',
        pending: 'In revisione',
        rejected: 'Rifiutato',
        paused: 'In pausa',
        none: 'Nessun modello',
    },
    startCampaign: 'Avvia una campagna',
    startCampaignLabel: 'Avvia una campagna con {title}',
    guide: {
        title: 'Nuova offerta',
        description:
            'Una sola schermata: descrivi l’offerta, controlla l’anteprima WhatsApp e invia. Messora crea insieme l’offerta e il suo modello WhatsApp.',
        back: 'Offerte',
        offer: 'L’offerta',
        offerHint:
            'Cosa vedono i clienti sopra il conto alla rovescia, e fino a quando.',
        headline: 'Titolo dell’offerta',
        headlineHint:
            'In grassetto sopra il conto alla rovescia, ad es. «Saldi invernali» o «-25% oggi».',
        ends: 'Fine',
        endsHint:
            'WhatsApp conta alla rovescia fino a qui; dopo le campagne vanno in pausa.',
        presets: {
            tonight: 'Stasera',
            days3: 'Tra 3 giorni',
            week: 'Tra una settimana',
            weeks2: 'Tra 2 settimane',
        },
        buttons: 'Codice sconto e link',
        buttonsHint:
            'Il codice diventa il pulsante «Copia codice», il link il pulsante del sito.',
        coupon: 'Codice sconto (facoltativo)',
        couponHint: 'I clienti lo copiano con un tocco.',
        recent: 'Usati di recente',
        useCode: 'Usa {code}',
        url: 'Link al sito',
        buttonText: 'Testo del pulsante',
        defaultButton: 'Visita il sito',
        message: 'Messaggio',
        messageHint: 'Il testo del messaggio WhatsApp.',
        modes: {
            new: 'Scrivi un nuovo messaggio',
            newHint:
                'Messora crea il modello e lo invia a Meta per l’approvazione.',
            reuse: 'Usa un modello approvato',
            reuseHint: 'Nessuna revisione: avvia subito una campagna.',
        },
        template: 'Modello approvato',
        image: 'Immagine (facoltativa)',
        imageHint: 'Mostrata in cima al messaggio.',
        removeImage: 'Rimuovi immagine',
        body: 'Testo del messaggio',
        defaultBody:
            'Buone notizie! La nostra offerta vale per un tempo limitato. Usa il codice qui sotto al pagamento prima che finisca il conto alla rovescia.',
        bodyHint:
            'Aggiungi {{1}} per un valore diverso per ogni cliente (ad es. il nome) e fornisci un esempio.',
        example: 'Esempio per {{{n}}}',
        advanced: 'Opzioni avanzate',
        advancedHint: 'Nome del modello, lingua, inizio, etichette e bozza.',
        account: 'Account WhatsApp',
        name: 'Nome del modello',
        namePlaceholder: 'Dal titolo: {name}',
        language: 'Lingua del modello',
        starts: 'Inizio',
        textHeader: 'Intestazione di testo invece dell’immagine',
        headerText: 'Testo dell’intestazione',
        draft: 'Salva come bozza (non ancora attiva)',
        fromBuilder:
            'Stai preparando un’offerta? La schermata delle offerte crea insieme l’offerta e questo modello, con codice sconto e data di fine.',
        openGuide: 'Apri la schermata delle offerte',
        builder:
            'Servono altri pulsanti o un carosello? Apri l’editor completo dei modelli.',
        preview: 'Anteprima WhatsApp',
        previewHint:
            'Si aggiorna mentre scrivi. Il conto alla rovescia parte all’arrivo del messaggio.',
        category: 'Modello marketing · offerta a tempo limitato',
        submit: 'Invia per l’approvazione',
        create: 'Crea offerta',
        confirmTitle: 'Inviare il modello a Meta?',
        confirmBody:
            'Meta esamina i nuovi modelli di solito entro 30 minuti, al massimo 48 ore. L’offerta viene salvata ora; potrai avviare una campagna appena il modello è approvato.',
        confirm: 'Invia',
        fix: 'Controlla i campi evidenziati.',
        done: {
            title: 'Offerta creata',
            pending:
                'Il modello è in revisione presso Meta (di solito da 30 minuti a 48 ore). Le campagne potranno usarlo una volta approvato.',
            approved: 'Il modello è approvato: puoi avviare una campagna.',
            rejected: 'Meta ha rifiutato il modello: {reason}',
            rejectedNoReason: 'Meta ha rifiutato il modello.',
            check: 'Controlla di nuovo',
            startDisabled: 'Disponibile quando Meta approva il modello.',
            another: 'Crea un’altra offerta',
            list: 'Vai alle offerte',
        },
        problems: {
            title: 'Dai un titolo all’offerta.',
            titleLong:
                'Al massimo 16 caratteri (limite di WhatsApp per il titolo dell’offerta).',
            ends: 'L’offerta deve finire nel futuro, dopo l’inizio.',
            couponLong:
                'Al massimo 15 caratteri per un’offerta a tempo limitato.',
            url: 'Inserisci un indirizzo web completo (https://…).',
            body: 'Scrivi il messaggio.',
            bodyLong: 'Al massimo 600 caratteri.',
            bodyEdges:
                'Il testo non può iniziare o finire con una variabile: scriva qualcosa prima e dopo.',
            example: 'Fornisci un esempio: Meta esamina il messaggio con esso.',
            button: 'Testo del pulsante obbligatorio (al massimo 25 caratteri).',
            image: 'Scegli un’immagine o rimuovi l’intestazione immagine.',
            headerText:
                'Testo dell’intestazione obbligatorio (al massimo 60 caratteri, senza variabili).',
            template: 'Scegli un modello.',
            account: 'Scegli l’account WhatsApp.',
        },
    },
    campaign: {
        label: 'Offerta',
        none: 'Nessuna offerta',
        hint: 'Le offerte collegate impostano la fine del conto alla rovescia, il coupon e l’immagine e mettono in pausa la campagna alla scadenza.',
        ended: 'Questa offerta è terminata; la campagna non può partire con essa.',
    },
};
export default offers;

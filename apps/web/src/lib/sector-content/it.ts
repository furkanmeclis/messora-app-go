import type { SectorTexts } from '../sector-content.ts';

const texts: SectorTexts = {
    ecommerce: {
        summary:
            'Aggiornamenti su ordini e spedizioni, risposte dell’IA alle domande frequenti e campagne per i clienti che hanno dato il consenso.',
        templates: {
            shipping_update: {
                name: 'ordine_spedito',
                title: 'Ordine spedito',
                body: 'Buongiorno {{1}}, il Suo ordine {{2}} è stato spedito. Il numero di tracciamento è {{3}}. Per qualsiasi domanda sulla consegna può scriverci in questa chat.',
                buttons: ['Segui la spedizione'],
                samples: ['Giulia', '10482', 'IT123456789'],
            },
            order_confirmation: {
                name: 'conferma_ordine',
                title: 'Conferma dell’ordine',
                body: 'Grazie {{1}}, abbiamo ricevuto il Suo ordine {{2}}. Totale: {{3}}. La avviseremo qui appena verrà spedito.',
                buttons: [],
                samples: ['Giulia', '10482', '74,90 €'],
            },
            cart_reminder: {
                name: 'promemoria_carrello',
                title: 'Promemoria del carrello',
                body: 'Buongiorno {{1}}, gli articoli nel Suo carrello La stanno ancora aspettando. Usi il pulsante qui sotto per completare l’ordine. Se non desidera più ricevere questi messaggi, risponda semplicemente STOP.',
                buttons: ['Torna al carrello', 'Non voglio messaggi'],
                samples: ['Giulia'],
            },
        },
        tips: [
            {
                title: 'Avviso di spedizione e domande sulla consegna',
                body: 'Le domande di routine sulle spedizioni ricevono risposta prima di arrivare al team, che si dedica alle conversazioni in cui serve una persona.',
            },
            {
                title: 'Promemoria del carrello solo con consenso',
                body: 'I promemoria arrivano solo ai clienti che li desiderano e la qualità del Suo numero resta protetta.',
            },
            {
                title: 'Campagna per la nuova collezione',
                body: 'Conosce in anticipo il costo della campagna e mette subito in contatto i clienti interessati con un operatore.',
            },
        ],
    },
    retail: {
        summary:
            'Avvisi di articolo pronto per il ritiro, risposte immediate alle domande sul negozio e campagne con coupon per i clienti che hanno dato il consenso.',
        templates: {
            item_ready: {
                name: 'articolo_pronto',
                title: 'Articolo pronto per il ritiro',
                body: 'Buongiorno {{1}}, l’articolo che ha prenotato ({{2}}) La aspetta nel nostro negozio di {{3}}. Lo teniamo da parte per Lei fino al {{4}} compreso.',
                buttons: ['Come arrivare'],
                samples: [
                    'Giulia',
                    'borsa in pelle nera',
                    'Milano Centro',
                    '28 marzo',
                ],
            },
            seasonal_sale: {
                name: 'saldi_stagione',
                title: 'Saldi di stagione',
                body: 'Buongiorno {{1}}, nel nostro negozio di {{2}} sono iniziati i saldi di stagione. Tocchi il pulsante qui sotto per ricevere il codice coupon e avere un ulteriore sconto alla cassa. Se non desidera più ricevere messaggi, risponda STOP.',
                buttons: ['Ricevi il codice', 'Vedi l’offerta'],
                samples: ['Giulia', 'Milano Centro'],
            },
        },
        tips: [
            {
                title: 'L’articolo prenotato è pronto',
                body: 'I clienti lo sanno in tempo e gli articoli prenotati non restano dimenticati sullo scaffale.',
            },
            {
                title: 'Domande sul negozio',
                body: 'Le domande frequenti ricevono risposta senza attese e il team segue solo le conversazioni che ne hanno bisogno.',
            },
            {
                title: 'Annuncio dei saldi per città',
                body: 'L’annuncio raggiunge solo i clienti che hanno dato il consenso e vede in cifre quale città ha risposto.',
            },
        ],
    },
    health: {
        summary:
            'Promemoria e conferme degli appuntamenti, una prima risposta fuori orario e regole che rispettano i dati sanitari.',
        templates: {
            appointment_reminder: {
                name: 'promemoria_appuntamento',
                title: 'Promemoria dell’appuntamento',
                body: 'Buongiorno {{1}}, Le ricordiamo l’appuntamento del {{2}} alle {{3}} presso la nostra sede di {{4}}. Ci faccia sapere qui sotto se potrà venire.',
                buttons: ['Ci sarò', 'Vorrei spostarlo'],
                samples: ['Giulia', '25 marzo', '14:30', 'Milano Centro'],
            },
            appointment_booked: {
                name: 'appuntamento_fissato',
                title: 'Appuntamento fissato',
                body: 'Gentile {{1}}, il Suo appuntamento è fissato: {{2}} alle {{3}}. Indirizzo: {{4}}. Per modificarlo può rispondere a questo messaggio.',
                buttons: [],
                samples: [
                    'Giulia Rossi',
                    '25 marzo',
                    '14:30',
                    'Via Garibaldi 12, Milano',
                ],
            },
        },
        tips: [
            {
                title: 'Promemoria e conferma dell’appuntamento',
                body: 'La segreteria si occupa solo dei pazienti che chiedono una modifica e servono meno telefonate di conferma.',
            },
            {
                title: 'Prima risposta fuori orario',
                body: 'I pazienti sanno che il messaggio è stato visto e il team inizia la giornata con riepiloghi e priorità chiare.',
            },
            {
                title: 'Pazienti al primo contatto',
                body: 'I recapiti di base di un nuovo paziente vengono raccolti senza toccare i dati sanitari.',
            },
        ],
    },
    education: {
        summary:
            'Prime risposte durante le iscrizioni, contatto con gli interessati, promemoria delle lezioni e messaggi ai genitori con il loro consenso.',
        templates: {
            class_reminder: {
                name: 'promemoria_lezione',
                title: 'Promemoria della lezione',
                body: 'Gentile {{1}}, Le ricordiamo la lezione di {{2}} del {{3}}. Orario: {{4}}. In caso di variazioni La avviseremo qui.',
                buttons: [],
                samples: ['Giulia Rossi', 'matematica', '25 marzo', '14:30'],
            },
            enrolment_open: {
                name: 'iscrizioni_aperte',
                title: 'Iscrizioni aperte',
                body: 'Buongiorno {{1}}, sono aperte le iscrizioni per {{2}}. Usi i pulsanti qui sotto per scoprire i nostri corsi o parlare con un consulente. Se non desidera più ricevere messaggi, risponda STOP.',
                buttons: ['Scopri i corsi', 'Parla con un consulente'],
                samples: ['Giulia', 'l’anno 2027/2028'],
            },
        },
        tips: [
            {
                title: 'Domande sulle iscrizioni',
                body: 'La segreteria accoglie ogni interessato sapendo già che cosa cerca e con i suoi dati pronti.',
            },
            {
                title: 'Promemoria di lezioni ed esami',
                body: 'Vede quali genitori hanno ricevuto e letto il promemoria.',
            },
            {
                title: 'Ricontattare chi non risponde',
                body: 'Nessun interessato viene dimenticato e si ricontatta solo chi ha accettato di ricevere messaggi.',
            },
        ],
    },
    travel: {
        summary:
            'Conferme di prenotazione, informazioni prima dell’arrivo, prime risposte di notte e opinioni dopo il soggiorno.',
        templates: {
            booking_confirmation: {
                name: 'conferma_prenotazione',
                title: 'Conferma della prenotazione',
                body: 'Gentile {{1}}, la Sua prenotazione dal {{2}} al {{3}} è confermata. Il numero di prenotazione è {{4}}. Check-in dalle {{5}} in poi. Saremo lieti di accoglierLa.',
                buttons: [],
                samples: [
                    'Giulia Rossi',
                    '25 marzo',
                    '28 marzo',
                    'PR-4821',
                    '14:00',
                ],
            },
            arrival_details: {
                name: 'informazioni_arrivo',
                title: 'Informazioni per l’arrivo',
                body: 'Buongiorno {{1}}, ecco le informazioni per il Suo arrivo del {{2}}: {{3}}. Per qualsiasi domanda può scriverci in questa chat.',
                buttons: ['Vorrei un transfer', 'Ho una domanda'],
                samples: [
                    'Giulia',
                    '25 marzo',
                    'check-in dalle 14:00, parcheggio gratuito',
                ],
            },
            stay_feedback: {
                name: 'opinione_soggiorno',
                title: 'Opinione sul soggiorno',
                body: 'Buongiorno {{1}}, grazie per aver soggiornato presso {{2}}. Ci racconta com’è andata? Se non desidera più ricevere messaggi, risponda STOP.',
                buttons: ['Tutto bene', 'Ho avuto un problema'],
                samples: ['Giulia', 'Hotel Bellavista'],
            },
        },
        tips: [
            {
                title: 'Conferma della prenotazione e arrivo',
                body: 'Gli ospiti hanno tutto ciò che serve prima dell’arrivo e la reception gestisce solo le richieste.',
            },
            {
                title: 'Domande notturne su prezzi e disponibilità',
                body: 'Chi scrive di notte non resta senza risposta e l’ufficio vendite inizia la mattina con quanto serve per un preventivo.',
            },
            {
                title: 'Opinioni dopo il soggiorno',
                body: 'Interviene subito quando un ospite ha avuto un problema e tiene gli ospiti soddisfatti in un elenco separato.',
            },
        ],
    },
    realestate: {
        summary:
            'Prime risposte alle richieste sugli annunci, raccolta delle esigenze, appuntamenti per le visite e nuovi immobili per chi ha dato il consenso.',
        templates: {
            viewing_appointment: {
                name: 'appuntamento_visita',
                title: 'Appuntamento per la visita',
                body: 'Buongiorno {{1}}, la Sua visita del {{2}} alle {{3}} è confermata. Indirizzo: {{4}}. Agente di riferimento: {{5}}. Per qualsiasi domanda può scriverci in questa chat.',
                buttons: ['Cambia orario'],
                samples: [
                    'Giulia',
                    '25 marzo',
                    '14:30',
                    'Via del Parco 8, Milano',
                    'Marco Bianchi',
                ],
            },
            new_listings: {
                name: 'nuovi_annunci',
                title: 'Nuovi annunci',
                body: 'Buongiorno {{1}}, abbiamo nuovi annunci in zona {{2}} in linea con la Sua ricerca. Usi i pulsanti qui sotto per saperne di più. Se non desidera più ricevere messaggi, risponda STOP.',
                buttons: ['Vedi gli annunci', 'Parla con un agente'],
                samples: ['Giulia', 'Porta Romana'],
            },
        },
        tips: [
            {
                title: 'Dalla richiesta al cliente qualificato',
                body: 'L’agente inizia ogni conversazione sapendo che cosa cerca il cliente.',
            },
            {
                title: 'Appuntamento per la visita',
                body: 'Tutti i dettagli della visita sono in un solo messaggio e le richieste di modifica arrivano all’agente giusto.',
            },
            {
                title: 'Annuncio di nuovi immobili',
                body: 'L’annuncio raggiunge solo chi ha dato il consenso e ha criteri compatibili.',
            },
        ],
    },
    services: {
        summary:
            'Promemoria degli appuntamenti, avvisi di lavoro completato, segnalazioni dei messaggi senza risposta e una prima risposta sui prezzi.',
        templates: {
            appointment_reminder: {
                name: 'promemoria_appuntamento',
                title: 'Promemoria dell’appuntamento',
                body: 'Buongiorno {{1}}, Le ricordiamo l’appuntamento di domani alle {{2}} per {{3}}. Se non può venire, ce lo faccia sapere qui sotto.',
                buttons: ['Confermo', 'Vorrei spostarlo'],
                samples: ['Giulia', '14:30', 'taglio di capelli'],
            },
            job_done: {
                name: 'lavoro_completato',
                title: 'Lavoro completato',
                body: 'Buongiorno {{1}}, il lavoro richiesto ({{2}}) è completato. Totale: {{3}}. Può passare per il ritiro fino alle {{4}} di oggi.',
                buttons: [],
                samples: [
                    'Giulia',
                    'riparazione bicicletta',
                    '45,00 €',
                    '18:00',
                ],
            },
        },
        tips: [
            {
                title: 'Promemoria dell’appuntamento',
                body: 'I clienti ricordano l’appuntamento e chi vuole spostarlo raggiunge direttamente il team.',
            },
            {
                title: 'Avviso di lavoro completato',
                body: 'I clienti non devono chiamare per chiedere e il team lavora senza interruzioni.',
            },
            {
                title: 'Segnalazione dei messaggi senza risposta',
                body: 'Ogni messaggio dei clienti ha qualcuno che se ne occupa.',
            },
            {
                title: 'Prima risposta sui prezzi',
                body: 'I clienti ricevono subito una prima risposta e il team li ricontatta con quanto serve per il preventivo.',
            },
        ],
    },
};
export default texts;

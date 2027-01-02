import type { Messages } from '../en';

/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md). */
const answerReviews: Messages['answerReviews'] = {
    title: 'Valutazione delle risposte',
    description:
        'Suggerimenti su singole risposte ai clienti, ognuno con il suo motivo. Nessun punteggio e nessun confronto tra persone.',
    off: 'In questo spazio di lavoro le risposte non vengono valutate.',
    offKept:
        'Le risposte non vengono più valutate. Le Sue valutazioni precedenti restano qui finché non vengono eliminate.',
    view: {
        label: 'Vista',
        mine: 'Le mie valutazioni',
        topics: 'Argomenti',
        objections: 'Obiezioni',
        settings: 'Impostazioni',
    },
    mine: {
        empty: 'Ancora nessuna valutazione',
        emptyHint:
            'Una valutazione appare qui qualche tempo dopo la Sua risposta a un cliente. La legge prima di chiunque altro.',
        new: 'Nuova',
        copy: 'Scarica i miei dati',
        more: 'Mostra altro',
        private: 'Prima le vede solo Lei.',
    },
    topic: {
        price: 'Prezzo',
        product: 'Prodotto',
        stock: 'Disponibilità',
        delivery: 'Consegna',
        order: 'Ordine',
        return: 'Reso',
        payment: 'Pagamento',
        appointment: 'Appuntamento',
        hours: 'Orari',
        support: 'Assistenza',
        other: 'Altro',
    },
    helped: {
        label: 'Domanda del cliente',
        yes: 'Con risposta',
        partly: 'Risposta parziale',
        no: 'Senza risposta',
        unknown: 'Sconosciuto',
    },
    tone: {
        label: 'Tono',
        fits: 'Adatto',
        adjust: 'Può essere più chiaro',
        unknown: 'Sconosciuto',
    },
    facts: {
        label: 'Base di conoscenza',
        agrees: 'Coincide',
        contradicts: 'In contraddizione',
        unknown: 'Sconosciuto',
        none: 'Non c’è una fonte con cui confrontarla, perciò non si dice nulla al riguardo.',
        sources: 'Fonte: {titles}',
    },
    answer: 'La Sua risposta',
    theirAnswer: 'La risposta',
    suggestion: 'Il suggerimento dell’assistente Ora',
    open: 'Apri la conversazione',
    hidden: 'Non può più vedere questa conversazione.',
    objection: {
        action: 'Non sono d’accordo',
        title: 'Perché non è d’accordo?',
        hint: 'Una persona legge il Suo motivo e questa valutazione e decide. Se Le dà ragione, la valutazione viene rimossa.',
        reason: 'Il Suo motivo',
        send: 'Invia',
        sent: 'Inviato. Decide una persona.',
        waiting: 'Non è d’accordo. Decide una persona.',
        yours: 'Il Suo motivo: {text}',
        kept: 'La valutazione resta: {note}',
    },
    topics: {
        empty: 'Ancora nessun argomento',
        emptyHint:
            'Un argomento appare quando almeno tre conversazioni degli ultimi 30 giorni hanno la stessa cosa in comune e chi ha scritto le risposte ha letto le valutazioni.',
        off: 'Gli argomenti sono disattivati. Un proprietario o un amministratore può attivarli nelle impostazioni.',
        incomplete: 'Una parte della domanda resta aperta',
        contradicts: 'Alcune risposte contraddicono la base di conoscenza',
        wording: 'La formulazione può essere più chiara',
        count: '{count} conversazione|{count} conversazioni',
        look: 'Guardi queste conversazioni:',
        privacy:
            'Qui si parla di argomenti. Non è indicato chi ha scritto le risposte.',
    },
    objections: {
        empty: 'Nessuna obiezione in attesa',
        emptyHint:
            'Quando un membro non è d’accordo con una valutazione, decide Lei qui.',
        reason: 'Motivo del disaccordo',
        accept: 'Dai ragione e rimuovi la valutazione',
        refuse: 'Mantieni la valutazione',
        why: 'Perché la valutazione resta?',
        note: 'Il Suo motivo',
        noteHint: 'Il membro lo legge.',
        accepted: 'La valutazione è stata rimossa.',
        refused: 'La valutazione resta. Il membro leggerà il Suo motivo.',
        pill: 'Contestata',
    },
    settings: {
        enabled: 'Valuta le risposte del team',
        enabledHint:
            'Disattivato per impostazione predefinita. All’attivazione tutto il team viene informato. Le risposte precedenti non vengono mai valutate.',
        managers: 'Mostra gli argomenti ai responsabili',
        managersHint:
            'Un secondo passo. I responsabili vedono argomenti, non persone, e solo da valutazioni lette da chi ha scritto le risposte. Vale per le risposte da ora in poi.',
        legal: 'Valutare il lavoro dei dipendenti può comportare obblighi di legge propri, come informarli o consultare i loro rappresentanti. Il testo qui sotto è una bozza.',
        unavailable:
            'Messora non ha ancora reso disponibile la valutazione delle risposte.',
        region: 'Nella Sua regione Messora deve prima autorizzarla per la Sua azienda. Scriva all’assistenza.',
        credits:
            'Le valutazioni usano crediti Ora: al massimo 10 risposte per persona e 200 per azienda al giorno.',
        confirmOn: 'Attivare e informare il team?',
        confirmManagers:
            'Mostrare gli argomenti ai responsabili e informare il team?',
        confirm: 'Attiva',
        on: 'Attivato. Il team è stato informato.',
        saved: 'Salvato.',
        legalTitle: 'Chieda un parere legale prima di attivare',
    },
    about: {
        title: 'Che cosa viene valutato, perché e per quanto tempo',
        purpose: 'Migliorare le risposte ai clienti.',
        scope: 'Singole risposte di testo che i membri scrivono ai clienti dopo l’attivazione. Ora (IA) guarda se la domanda ha avuto risposta, se il tono è adatto e se la risposta contraddice la base di conoscenza approvata.',
        never: 'Punteggi, stelle, classifiche, confronto tra persone, conclusioni su umore o personalità, avvisi o sanzioni automatici.',
        private:
            'Solo chi ha scritto la risposta. Se non è d’accordo con una valutazione, chi decide vede soltanto quella.',
        managers:
            'Prima chi ha scritto la risposta. Poi i responsabili vedono un riepilogo per argomento, senza nomi.',
        keep: 'Conservata per {days} giorni, poi eliminata. Scompare anche con il cliente, la conversazione, la Sua appartenenza al team o l’azienda.',
        rights: 'Legge ogni valutazione per primo, può contestarla e scaricare tutte le Sue. Sulla Sua obiezione decide una persona.',
        since: 'Attivo dal {date}.',
        heads: {
            keep: 'Durata',
            purpose: 'Scopo',
            scope: 'Ambito',
            never: 'Mai',
            who: 'Chi la vede',
            rights: 'I Suoi diritti',
        },
    },
};

export default answerReviews;

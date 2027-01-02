import type { Messages } from '../en';

/** What Ora does by itself, remembers and suggests (docs/ASSISTANT.md). */
const routines: Messages['routines'] = {
    title: 'Cosa fa Ora da sola',
    subtitle:
        'Ciò che l’assistente Ora fa da sola per lei. Legge e prepara; nulla viene inviato o modificato senza la sua approvazione.',
    back: 'Torna a Ora',
    link: 'Cosa fa Ora da sola',
    settingsLink: 'Impostazioni di Ora',
    empty: 'L’assistente Ora non fa ancora nulla da sola.',
    emptyHint:
        'Aggiunga qualcosa qui sotto o scriva a Ora: «Fammi un riepilogo ogni giorno feriale alle 10».',
    everyDay: 'Ogni giorno',
    weekdays: 'Dal lunedì al venerdì',
    at: '{days} alle {time}',
    zone: 'Fuso orario: {zone}',
    next: 'Prossima volta: {when}',
    kinds: {
        summary: 'Riepilogo della notte',
        suggestions: 'Suggerimenti per i profili Ora',
        task: 'Attività personale',
    },
    kindHints: {
        summary:
            'Che cosa ha risposto Ora, dove ha avuto difficoltà, chi aspetta ancora e quali domande sono rimaste aperte. Nei giorni tranquilli non c’è riepilogo.',
        suggestions:
            'Esamina le domande a cui Ora non ha saputo rispondere e le risposte del suo team, e propone testi per i profili Ora. Su ognuno decide lei.',
        task: 'Descriva con parole sue che cosa deve fare Ora ogni volta.',
    },
    add: 'Aggiungi',
    addTitle: 'Aggiungi: {kind}',
    edit: 'Modifica',
    editTitle: 'Modifica: {kind}',
    save: 'Salva',
    name: 'Nome',
    instructions: 'Che cosa deve fare Ora?',
    instructionsHint:
        'Per esempio: Elenca i ticket aperti e di’ quali sono urgenti.',
    days: 'Giorni',
    time: 'Orario',
    timezone: 'Fuso orario',
    chooseDay: 'Scelga almeno un giorno.',
    cost: 'Circa {run} crediti Ora ogni volta, circa {month} al mese.',
    costUnknown: 'Non si sa quanti crediti Ora usa.',
    costMeasured: 'Misurato sulle ultime esecuzioni del suo spazio di lavoro.',
    costNote:
        'Quando i crediti scarseggiano, questo si ferma per primo: il resto è riservato ai profili Ora che rispondono ai clienti.',
    added: 'Aggiunto.',
    saved: 'Salvato.',
    deleted: 'Eliminato.',
    pause: 'Metti in pausa',
    start: 'Riavvia',
    runNow: 'Esegui ora',
    started: 'Avviato. Il risultato apparirà qui.',
    delete: 'Elimina',
    deleteTitle: 'Eliminare?',
    deleteBody:
        'L’assistente Ora smette di farlo e le esecuzioni passate vengono eliminate. La chat in cui ha scritto resta.',
    status: {
        active: 'Attivo',
        paused: 'In pausa',
        stopped: 'Fermato',
    },
    stop: {
        no_access: 'Fermato: il suo ruolo non lo consente più.',
        failing:
            'Fermato: tre errori di fila. Lo riavvii per provare ancora una volta.',
    },
    runs: 'Ultime esecuzioni',
    noRuns: 'Non è ancora stato eseguito.',
    runStatus: {
        queued: 'In avvio',
        running: 'In corso',
        done: 'Completato',
        nothing: 'Nulla da segnalare',
        missed: 'Mancato',
        skipped: 'Saltato',
        failed: 'Non riuscito',
    },
    credits: '{credits} crediti',
    openChat: 'Apri nella chat',
    waits: 'Una modifica attende la sua approvazione',
    openSummary: 'Apri il riepilogo',
    why: {
        missed: 'Messora non era raggiungibile a quell’ora. Non viene recuperato.',
        AI_CREDITS_LOW:
            'I crediti Ora sono pochi: il resto è riservato ai profili che rispondono ai clienti.',
        AI_CREDITS_EXHAUSTED: 'I crediti Ora sono esauriti.',
        AI_DISABLED: 'L’assistente Ora è disattivato per lo spazio di lavoro.',
        ASSISTANT_NOT_CONFIGURED:
            'L’assistente Ora al momento non ha un modello IA.',
        NOT_IN_PLAN: 'L’assistente Ora al momento non è nel suo piano.',
        READ_ONLY: 'Lo spazio di lavoro è in sola lettura.',
        NO_ACCESS: 'Il suo ruolo non lo consente più.',
        LOST: 'È stato interrotto.',
        other: 'Qualcosa è andato storto.',
    },
    summary: {
        title: 'Riepilogo',
        period: '{from} – {to}',
        comment: 'Commento di Ora',
        counted: 'Le cifre le conta Messora, il commento lo aggiunge Ora.',
        reasons: 'Perché Ora ha passato la mano',
        questions: 'A che cosa non ha saputo rispondere',
        asked: '{count} conversazione|{count} conversazioni',
        conversations: 'in {count} conversazione|in {count} conversazioni',
        since: 'la più lunga dal {when}',
        close: 'Chiudi',
    },
    items: {
        waiting: 'Clienti in attesa di risposta',
        unanswered: 'Domande senza risposta',
        handovers: 'Conversazioni passate al team',
        team_silent: 'Domande a cui il team non ha risposto in tempo',
        ai_replies: 'Risposte di Ora',
    },
    personal: {
        title: 'Impostazioni di Ora',
        subtitle:
            'Solo lei vede questa pagina. Nessun altro la legge, nemmeno gli amministratori del suo spazio di lavoro.',
        memoryTitle: 'Memoria',
        memoryHint:
            'L’assistente Ora ricorda da una chat all’altra come preferisce lavorare, per esempio «rispondi in breve». Prima di ricordare qualcosa glielo chiede. Dati dei clienti, password, salute e altri dati sensibili non vengono conservati.',
        memoryLabel: 'Ricorda le mie preferenze',
        memoryOff:
            'Finché è disattivata, non si aggiunge nulla e nulla di quanto segue viene usato.',
        empty: 'Non viene ricordato nulla.',
        add: 'Aggiungi una preferenza',
        placeholder: 'Per esempio: Dammi gli elenchi come tabelle',
        edit: 'Correggi',
        remove: 'Dimentica',
        removeAll: 'Dimentica tutto',
        removeAllTitle: 'Dimenticare tutto?',
        removeAllBody: 'Tutto ciò che Ora ricorda di lei viene eliminato.',
        removed: 'Dimenticato.',
        greetingTitle: 'Saluto',
        greetingHint:
            'Quando torna dopo 30 minuti, l’assistente Ora elenca ciò che è aperto per lei: domande dei colleghi, modifiche in attesa della sua approvazione, file pronti. Ogni cosa una volta al giorno, e nulla se non c’è nulla di aperto.',
        greetingLabel: 'Salutami dopo una pausa',
    },
    greeting: {
        title: 'Bentornato',
        question:
            'Un collega attende la sua risposta|{count} domande dei colleghi attendono la sua risposta',
        approval:
            'Una modifica attende la sua approvazione|{count} modifiche attendono la sua approvazione',
        file: 'Un file è pronto|{count} file sono pronti',
        close: 'Chiudi',
        off: 'Non salutarmi',
        offDone:
            'L’assistente Ora non la saluta più. Può riattivarlo nelle impostazioni di Ora.',
    },
    suggestions: {
        title: 'Suggerimenti per i profili Ora',
        subtitle:
            'L’assistente Ora propone testi a partire dalle risposte del suo team. Nulla cambia finché non ne applica uno.',
        link: 'Suggerimenti di Ora',
        empty: 'Non ci sono suggerimenti.',
        emptyHint:
            'Attivi «Suggerimenti per i profili Ora» in ciò che Ora fa da sola. Verranno esaminate le domande a cui Ora non ha saputo rispondere.',
        question: 'I clienti hanno chiesto',
        asked: '{count} conversazione|{count} conversazioni',
        current: 'Adesso',
        new: 'Con il suggerimento',
        edit: 'Modifica',
        removedText: 'Rimosso: {text}',
        sources: 'Basato su queste conversazioni',
        noSources: 'Non può leggere le conversazioni su cui si basa.',
        openConversation: 'Apri la conversazione',
        apply: 'Applica',
        applied: 'Applicato a «{name}».',
        dismiss: 'Rifiuta',
        dismissed: 'Rifiutato. Le stesse domande non verranno più proposte.',
        undo: 'Annulla l’applicazione',
        undone: 'Le istruzioni precedenti sono tornate.',
        cannotUndo:
            'Le istruzioni sono cambiate nel frattempo, quindi non si può annullare.',
        decided: '{name}, {when}',
        status: {
            open: 'Nuovo',
            applied: 'Applicato',
            dismissed: 'Rifiutato',
            undone: 'Annullato',
        },
        open: '{count} nuovo|{count} nuovi',
        earlier: 'Precedenti',
    },
};

export default routines;

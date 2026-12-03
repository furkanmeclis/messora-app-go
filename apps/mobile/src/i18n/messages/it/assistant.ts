import type { Messages } from '../en';

const assistant: Messages['assistant'] = {
    title: 'Assistente IA',
    subtitle:
        'Faccia domande sul Suo spazio di lavoro. Opera con i permessi del Suo ruolo; le modifiche partono solo dopo la Sua approvazione.',
    newChat: 'Nuova chat',
    threads: 'Chat',
    noThreads: 'Ancora nessuna chat.',
    noThreadsBody: 'Faccia la prima domanda per iniziarne una.',
    untitled: 'Nuova chat',
    rename: 'Rinomina',
    renameTitle: 'Rinomina la chat',
    renameLabel: 'Titolo',
    renamed: 'Chat rinominata.',
    remove: 'Elimina',
    removeTitle: 'Eliminare questa chat?',
    removeBody:
        'La chat e i suoi messaggi verranno eliminati. L’operazione è irreversibile.',
    removed: 'Chat eliminata.',
    chatActions: 'Azioni della chat',
    placeholder: 'Chieda di contatti, conversazioni, modelli…',
    send: 'Invia',
    stop: 'Interrompi',
    disclaimer:
        'L’assistente può sbagliare; verifichi le risposte importanti. Ogni modifica attende la Sua approvazione.',
    thinking: 'Sto pensando…',
    welcome: {
        title: 'Salve {name}, come posso aiutarLa?',
        body: 'Posso cercare informazioni nel Suo spazio di lavoro e preparare modifiche da approvare.',
    },
    suggestions: {
        unread: {
            title: 'Conversazioni in attesa',
            prompt: 'Quali conversazioni attendono una risposta? Riassumile brevemente.',
        },
        contacts: {
            title: 'Nuovi contatti',
            prompt: 'Quali contatti sono stati aggiunti di recente? Elencali in una tabella.',
        },
        templates: {
            title: 'Modelli approvati',
            prompt: 'Quali modelli di messaggio sono approvati e pronti per l’invio?',
        },
        campaigns: {
            title: 'Risultati delle campagne',
            prompt: 'Come sono andate le ultime campagne? Confronta i risultati.',
        },
    },
    tool: {
        running: 'In esecuzione',
        done: 'Completato',
        error: 'Non riuscito',
        pending: 'Attende la Sua approvazione',
        denied: 'Rifiutato',
        cancelled: 'Non eseguito',
        items: '{count} elemento|{count} elementi',
        write: 'Modifica i dati',
    },
    approval: {
        title: 'Approvare questa azione?',
        body: 'L’assistente vuole eseguire “{tool}” a Suo nome. L’azione viene annotata nel registro di controllo.',
        approve: 'Approva ed esegui',
        deny: 'Rifiuta',
    },
    status: {
        cancelled: 'Interrotto.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED:
            'I crediti IA dello spazio di lavoro sono esauriti.',
        AI_BUDGET_EXCEEDED:
            'Il budget IA mensile dello spazio di lavoro è esaurito.',
        AI_BUSY: 'Il fornitore IA è occupato. Riprovi tra un momento.',
        AI_REFUSED: 'Il modello ha rifiutato di rispondere.',
        AI_DISABLED: 'L’IA è disattivata per lo spazio di lavoro.',
        ASSISTANT_BUSY: 'L’assistente sta ancora rispondendo in questa chat.',
        ASSISTANT_RATE_LIMITED:
            'Troppe domande in un minuto. Attenda un momento.',
        ASSISTANT_NOT_CONFIGURED: 'L’assistente non ha ancora un modello IA.',
        network: 'Connessione persa. Riprovi.',
        generic: 'L’assistente non è riuscito a rispondere. Riprovi.',
    },
    unavailable: {
        ai_disabled: {
            title: 'L’IA è disattivata',
            body: 'Un admin può attivare l’IA nelle impostazioni IA dello spazio di lavoro.',
        },
        budget_exceeded: {
            title: 'Il budget IA mensile è esaurito',
            body: 'Un admin può aumentare il budget nelle impostazioni IA, oppure attenda il mese prossimo.',
        },
        credits_exhausted: {
            title: 'I crediti IA sono esauriti',
            body: 'L’assistente è in pausa fino al rinnovo dei crediti.',
        },
        not_configured: {
            title: 'L’assistente non è ancora configurato',
            body: 'Messora non ha ancora scelto il modello IA dell’assistente. Riprovi più tardi.',
        },
        support_session: {
            title: 'Non disponibile nelle sessioni di assistenza',
            body: 'L’assistente funziona solo nelle sessioni personali dei membri.',
        },
        not_in_plan: {
            title: 'Non incluso nel Suo piano',
            body: 'Il piano dello spazio di lavoro non include l’assistente IA.',
        },
    },
    copy: 'Copia',
    copied: 'Copiato.',
};
export default assistant;

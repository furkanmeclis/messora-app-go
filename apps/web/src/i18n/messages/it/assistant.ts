import type { Messages } from '../en';

/** The in-panel AI assistant. */
const assistant: Messages['assistant'] = {
    title: 'Assistente IA',
    subtitle:
        'Faccia domande sul Suo spazio di lavoro. Opera con i permessi del Suo ruolo; le modifiche vengono eseguite solo dopo la Sua approvazione.',
    open: 'Chiedi all’assistente',
    openShort: 'Assistente',
    fullPage: 'Apri come pagina',
    close: 'Chiudi',
    newChat: 'Nuova chat',
    threads: 'Chat',
    noThreads: 'Ancora nessuna chat.',
    untitled: 'Nuova chat',
    rename: 'Rinomina',
    renameTitle: 'Rinomina la chat',
    renameLabel: 'Titolo',
    renamed: 'Chat rinominata.',
    remove: 'Elimina',
    removeTitle: 'Eliminare questa chat?',
    removeBody:
        'La chat e i suoi messaggi vengono eliminati. L’operazione non può essere annullata.',
    removed: 'Chat eliminata.',
    placeholder: 'Chieda di contatti, conversazioni, modelli…',
    send: 'Invia',
    stop: 'Interrompi',
    disclaimer:
        'L’assistente può commettere errori; verifichi le risposte importanti. Ogni modifica attende la Sua approvazione.',
    thinking: 'Sto pensando…',
    welcome: {
        title: 'Salve {name}, come posso aiutarLa?',
        body: 'Posso cercare informazioni nel Suo spazio di lavoro e preparare modifiche da sottoporre alla Sua approvazione.',
        short: 'Chiedi e controllo. Le modifiche partono dopo la tua approvazione.',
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
            prompt: 'Come sono andate le ultime campagne? Confronta i loro risultati.',
        },
        extensions: {
            title: 'Estensioni',
            prompt: 'Quali estensioni ci sono?',
        },
        installedExtensions: {
            title: 'Estensioni installate',
            prompt: 'Quali estensioni sono installate e le loro connessioni funzionano?',
        },
        aiProfiles: {
            title: 'Profili IA',
            prompt: 'Quali profili IA abbiamo e a quali numeri rispondono?',
        },
        aiProfileHandoff: {
            title: 'Passaggio al team',
            prompt: 'Quando l’IA passa una conversazione al team?',
        },
        supportTickets: {
            title: 'Ticket di supporto',
            prompt: 'Quali dei nostri ticket di supporto sono aperti? Riassumili.',
        },
        supportWaiting: {
            title: 'Risposte del supporto',
            prompt: 'Il team di supporto di Messora ha risposto a uno dei nostri ticket?',
        },
    },
    tool: {
        running: 'In esecuzione',
        done: 'Completato',
        error: 'Non riuscito',
        pending: 'In attesa della Sua approvazione',
        denied: 'Rifiutato',
        cancelled: 'Non eseguito',
        items: '{count} elemento|{count} elementi',
        write: 'Modifica i dati',
        details: 'Dettagli',
        args: 'Argomenti',
        result: 'Risultato',
    },
    approval: {
        title: 'Approvare questa azione?',
        body: 'L’assistente vuole eseguire “{tool}” a Suo nome. L’azione viene registrata nel registro di controllo.',
        approve: 'Approva ed esegui',
        deny: 'Rifiuta',
        privacy: 'Informativa sulla privacy di “{name}” (versione {version})',
        privacyAccept:
            'Approvando, l’estensione viene installata e l’informativa completa accettata per lo spazio di lavoro.',
        privacyFull: 'Leggi l’informativa completa',
    },
    status: {
        cancelled: 'Interrotto.',
        maxSteps: 'Interrotto dopo il limite di passaggi.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED:
            'I crediti IA dello spazio di lavoro sono esauriti.',
        AI_BUDGET_EXCEEDED:
            'Il budget IA mensile dello spazio di lavoro è esaurito.',
        AI_BUSY: 'Il fornitore IA è occupato. Riprovi tra un momento.',
        AI_REFUSED: 'Il modello si è rifiutato di rispondere.',
        AI_DISABLED: 'L’IA è disattivata per lo spazio di lavoro.',
        ASSISTANT_BUSY: 'L’assistente sta ancora rispondendo in questa chat.',
        ASSISTANT_RATE_LIMITED:
            'Troppe domande in un minuto. Attenda un momento.',
        ASSISTANT_NOT_CONFIGURED: 'L’assistente non ha ancora un modello IA.',
        network: 'La connessione si è interrotta. Riprovi.',
        gone: 'Questa chat non esiste più.',
        generic: 'L’assistente non è riuscito a rispondere. Riprovi.',
    },
    unavailable: {
        ai_disabled: {
            title: 'L’IA è disattivata',
            body: 'Attivi l’IA nelle impostazioni IA dello spazio di lavoro per usare l’assistente.',
            action: 'Impostazioni IA',
        },
        budget_exceeded: {
            title: 'Il budget IA mensile è esaurito',
            body: 'Aumenti il budget nelle impostazioni IA o attenda il mese prossimo.',
            action: 'Impostazioni IA',
        },
        credits_exhausted: {
            title: 'I crediti IA sono esauriti',
            body: 'L’assistente resta in pausa finché i crediti non si rinnovano o non ne vengono aggiunti altri.',
            action: 'Piano e crediti',
        },
        not_configured: {
            title: 'L’assistente non è ancora configurato',
            body: 'Messora non ha ancora scelto il modello IA dell’assistente. Riprovi più tardi.',
            action: '',
        },
        support_session: {
            title: 'Non disponibile nelle sessioni di assistenza',
            body: 'L’assistente funziona solo nelle sessioni dei membri stessi.',
            action: '',
        },
        not_in_plan: {
            title: 'Non incluso nel Suo piano',
            body: 'L’assistente IA è incluso nei piani Growth, Pro ed Enterprise.',
            action: 'Vedi i piani',
        },
    },
    usage: '{credits} crediti',
    via: 'tramite l’assistente IA',
    copy: 'Copia',
    copied: 'Copiato.',
    tools: '{count} strumento disponibile|{count} strumenti disponibili',
    admin: {
        title: 'Utilizzo dell’assistente',
        description:
            'Quanto ogni spazio di lavoro usa l’assistente IA del pannello: risposte, chiamate agli strumenti, token e i crediti IA che costano (nessun testo dei messaggi).',
        days: 'Ultimi {count} giorni',
        search: 'Cerca spazi di lavoro',
        empty: 'Nessuno spazio di lavoro ha usato l’assistente in questo periodo.',
        cols: {
            tenant: 'Spazio di lavoro',
            tenants: 'Spazi di lavoro',
            members: 'Membri',
            turns: 'Risposte',
            toolCalls: 'Chiamate agli strumenti',
            tokens: 'Token (in / out)',
            credits: 'Crediti',
            cost: 'Costo (USD)',
            errors: 'Errori',
            lastUsed: 'Ultimo utilizzo',
        },
        modelTitle: 'Modello dell’assistente IA',
        modelHint:
            'La chiave e il modello con cui risponde l’assistente del pannello. Senza una scelta usa il modello predefinito indicato sopra. Le chiamate sono pagate con i crediti IA dello spazio di lavoro.',
        model: 'Modello',
        useDefault: 'Modello predefinito',
        toolsHint:
            'Scelga un modello che chiama bene gli strumenti (ad es. Claude Sonnet, GPT-5): l’assistente lavora tramite gli strumenti MCP.',
    },
};

export default assistant;

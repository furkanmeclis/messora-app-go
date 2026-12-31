import type { Messages } from '../en';

const clickfix: Messages['clickfix'] = {
<<<<<<< HEAD
    suggest: {
        title: 'Vuoi riunire le richieste di assistenza in un solo posto?',
        line: 'Ti serve una casella di assistenza completa? ClickFix si collega a Messora senza scrivere codice.',
        price: 'Il collegamento è gratuito; un piano Messora è a pagamento.',
        open: 'Vedi il collegamento',
        dismiss: 'Nascondi il suggerimento ClickFix',
    },
=======
>>>>>>> origin/main
    connect: {
        metaTitle: 'Collega ClickFix',
        title: 'ClickFix vuole collegarsi ai tuoi numeri WhatsApp in Messora',
        about: 'ClickFix è una piattaforma di assistenza clienti basata sull’IA che riunisce in un’unica casella le richieste da WhatsApp, e-mail, chat web e altri canali.',
        organization: 'Organizzazione ClickFix',
        organizationHint:
            'Il nome comunicato da ClickFix. Approva solo se hai avviato tu il collegamento.',
        workspace: 'Spazio di lavoro',
        switch: 'Usa un altro spazio di lavoro',
        test: 'Test',
        accessTitle: 'Cosa può fare ClickFix sui numeri che apri',
        access: {
            read: 'Vedere conversazioni, messaggi, file e contatti di questi numeri',
            write: 'Scrivere ai clienti e inviare modelli approvati',
            close: 'Chiudere e riaprire conversazioni; si vede da entrambe le parti',
            never: 'Gli altri numeri, le campagne, la fatturazione e i membri restano chiusi.',
        },
        replaces:
            'Questa organizzazione è già collegata. Il nuovo collegamento sostituisce il vecchio quando ClickFix ha finito la configurazione.',
        planTitle: 'Il tuo piano non include questo collegamento',
        planBody:
            'Il collegamento usa l’API pubblica e i webhook. Scegli un piano che li abbia entrambi, poi torna a ClickFix.',
        planButton: 'Vedi i piani',
        installTitle: 'Installa prima l’estensione ClickFix',
        installBody:
            'È gratuita con un piano Messora a pagamento. La richiesta resta salvata per 30 minuti; dopo l’installazione continui da qui.',
        installButton: 'Apri ClickFix nel Market',
        noNumbers:
            'Questo spazio di lavoro non ha ancora un numero WhatsApp. Collegane uno, poi ricomincia in ClickFix.',
        support: 'Le sessioni di supporto non possono collegare app.',
        approve: 'Collega',
        approving: 'Collegamento…',
        deny: 'Annulla',
        redirect: 'Poi torni a ClickFix (getclickfix.com).',
        errorTitle: 'Impossible collegare ClickFix',
        noPermission:
            'Solo i membri che possono gestire le estensioni possono collegare ClickFix. Chiedi a un amministratore di questo spazio.',
        toPanel: 'Vai al pannello',
    },
    numbers: {
        title: 'Numeri aperti a ClickFix',
        hint: 'Su questi numeri gli operatori di entrambe le parti possono sempre scrivere.',
        inUse: 'Aperto a un altro collegamento',
        owner: 'Chi deve dare le risposte automatiche?',
        ownerHint:
            'Risponde in automatico una sola parte, così il cliente non riceve mai due risposte. I pulsanti dei messaggi inviati da Messora funzionano sempre in Messora.',
        owners: { messora: 'Messora', clickfix: 'ClickFix', off: 'Nessuno' },
        advanced: 'Avanzate',
        ai: 'Risposte dell’IA',
        automations: 'Automazioni (benvenuto, fuori orario)',
    },
    panel: {
        title: 'Collegamenti',
        empty: 'Nessuna organizzazione ClickFix è ancora collegata. Avvia il collegamento in ClickFix: Canali → WhatsApp → Messora.',
        open: 'Apri ClickFix',
        waiting: '{organization} attende il collegamento.',
        continue: 'Continua',
        since: 'Collegata dal {date}',
        save: 'Salva',
        saved: 'Salvato. ClickFix è stato informato.',
        disconnect: 'Scollega',
        disconnectTitle: 'Scollegare {organization}?',
        disconnectBody:
            'ClickFix non vede più le conversazioni di questi numeri e non risponde più. Conversazioni e messaggi restano in Messora, che torna a dare le risposte automatiche.',
        disconnected: 'Scollegata.',
    },
    thread: {
        byClickfix: 'Risposte automatiche di ClickFix',
        pause: 'Sospendi le risposte automatiche',
        pauseHint:
            'L’IA e le automazioni di Messora e ClickFix tacciono in questa conversazione.',
        resume: 'Riprendi le risposte automatiche',
        resumeHint:
            'Le risposte automatiche di entrambe le parti si sono fermate perché un operatore ha scritto. Riprendono anche da sole quando la conversazione viene chiusa e il cliente scrive di nuovo.',
        paused: 'Le risposte automatiche sono sospese.',
        resumed: 'Le risposte automatiche sono di nuovo attive.',
    },
    advanced: {
        title: 'Nel frattempo ha risposto qualcun altro',
        body: '{author} ha scritto al cliente mentre stavi scrivendo. Il tuo messaggio non è stato inviato.',
        send: 'Invia comunque',
        back: 'Torna al mio messaggio',
    },
    authors: {
        ai: 'IA',
        automation: 'Automazione',
        phone: 'App WhatsApp Business',
    },
};

export default clickfix;

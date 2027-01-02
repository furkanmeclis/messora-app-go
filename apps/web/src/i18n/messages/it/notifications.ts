import type { Messages } from '../en';

const notifications: Messages['notifications'] = {
    waiting: {
        title: 'Clienti in attesa',
        description:
            'Il Suo team viene avvisato quando una risposta tarda: una volta per attesa. Ognuno può disattivare queste notifiche per sé.',
        late: 'Un cliente attende da troppo tempo',
        lateHint:
            'Avvisa la persona responsabile della conversazione. Questo tempo decide anche cosa la posta in arrivo segna in ritardo.',
        untaken: 'Nessuno ha preso la conversazione',
        untakenHint:
            'Avvisa i membri del reparto o, senza reparto, chiunque possa rispondere. Quando Ora passa un cliente al team, questa notifica parte subito e viene ripetuta una volta dopo un’ora. Due ore prima che si chiuda la finestra di 24 ore di un cliente in attesa arriva un ultimo avviso.',
        after: 'Dopo quanti minuti',
        minutes: 'minuti',
    },
    title: 'Notifiche',
    description: 'Tutto ciò che è successo per Lei in questo spazio di lavoro.',
    bell: 'Notifiche',
    unread: '{count} notifica non letta|{count} notifiche non lette',
    tabs: {
        notifications: 'Notifiche',
        activity: 'Attività in tempo reale',
    },
    filter: {
        all: 'Tutte',
        unread: 'Non lette',
    },
    markAllRead: 'Segna tutte come lette',
    allRead: 'Tutte le notifiche sono segnate come lette',
    markRead: 'Segna come letta',
    open: 'Apri',
    live: {
        messages: '{count} nuovo messaggio|{count} nuovi messaggi',
        others: '{count} nuova notifica|{count} nuove notifiche',
    },
    seeAll: 'Vedi tutte le notifiche',
    settings: 'Impostazioni delle notifiche',
    empty: 'È tutto in pari.',
    emptyUnread: 'Nessuna notifica non letta.',
    loadMore: 'Carica altre',
    loadFailed: 'Impossibile caricare le notifiche.',
    times: '×{count}',
    groups: {
        today: 'Oggi',
        yesterday: 'Ieri',
        earlier: 'Prima',
    },
    categories: {
        routines: 'Cosa fa Ora da sola',
        assistant: 'Ora',
        compliance: 'Conformità (İYS)',
        inbox: 'Posta in arrivo',
        campaigns: 'Campagne',
        contacts: 'Contatti',
        automations: 'Automazioni',
        channels: 'Canali',
        billing: 'Piano e fatturazione',
        support: 'Supporto',
        security: 'Sicurezza',
        approvals: 'Approvazioni',
        templates: 'Modelli',
        ai: 'Ora',
        departments: 'Reparti',
    },
    kinds: {
        'routine.summary': 'Quando il riepilogo di Ora è pronto',
        'routine.result': 'Quando Ora ha finito un’attività',
        'routine.suggestions':
            'Quando Ora ha un suggerimento per i suoi profili',
        'routine.problem': 'Quando Ora non è riuscita a fare un’attività',
        'iys.opt_out': 'Un’opposizione è da comunicare a İYS',
        'iys.report_due': 'Comunicazioni İYS vicine alla scadenza',
        'iys.report_failed': 'Una comunicazione İYS non è stata inviata',
        'iys.connection_failed': 'La connessione İYS smette di funzionare',
        'conversation.assigned': 'Mi viene assegnata una conversazione',
        'conversation.waiting': 'Un mio cliente attende da troppo tempo',
        'conversation.ai_handoff': 'L’assistente Ora passa un cliente al team',
        'conversation.unassigned': 'Nessuno ha preso una conversazione',
        'conversation.bulk_handover':
            'Mi vengono passate le conversazioni di un collega',
        'conversation.message': 'Nuovo messaggio in una mia conversazione',
        'note.mention': 'Qualcuno mi menziona in una nota',
        'conversation.handoff': 'Mi viene passata una conversazione',
        'campaign.awaiting_approval':
            'Una bozza creata tramite l’API attende l’approvazione',
        'campaign.finished': 'Una campagna termina',
        'campaign.failed': 'Una campagna si interrompe con un errore',
        'campaign.resumed':
            'Una campagna riprende dopo il ricollegamento di WhatsApp',
        'campaign.category_changed':
            'Quando una campagna aspetta l’approvazione perché la categoria del modello è cambiata',
        'campaign.not_resumed':
            'Una campagna non riprende anche se WhatsApp è di nuovo collegato',
        'answer_review.on': 'Da ora le risposte del team vengono valutate',
        'answer_review.objection': 'Qualcuno contesta una valutazione',
        'answer_review.decided':
            'La mia obiezione a una valutazione è stata decisa',
        'assistant.colleague_question': 'Un collega mi fa una domanda',
        'assistant.colleague_answer':
            'La mia domanda a un collega ha avuto risposta o è scaduta',
        'assistant.team_question': 'L’assistente Ora fa una domanda al team',
        'assistant.file_ready':
            'Un file preparato dall’assistente Ora è pronto',
        'assistant.file_failed':
            'L’assistente Ora non è riuscito a preparare un file',
        'import.finished': 'Un’importazione di contatti termina',
        'automation.failed': 'Un’automazione non riesce',
        'channel.disconnected': 'WhatsApp viene scollegato',
        'channel.sync_failed':
            'I dati WhatsApp del telefono non sono stati trasferiti',
        'plan.limit_approaching': 'Un limite del piano è vicino',
        'plan.limit_reached': 'Un limite del piano è stato raggiunto',
        'billing.payment_due': 'Un pagamento è in scadenza',
        'billing.payment_failed': 'Un pagamento non riesce',
        'billing.extension_pause':
            'Alcune estensioni stanno per essere sospese',
        'support.reply': 'Il supporto risponde alla mia richiesta',
        'security.new_login': 'Nuovo accesso al mio account',
        'approval.requested': 'Qualcuno chiede la mia approvazione',
        'approval.decided': 'La mia richiesta di approvazione è decisa',
        'template.approved': 'Un modello è stato approvato',
        'template.rejected': 'Un modello è stato rifiutato',
        'template.paused': 'Meta ha messo in pausa un modello',
        'template.disabled': 'Meta ha disattivato un modello',
        'template.quality_dropped': 'La qualità di un modello è scesa',
        'template.category_changed': 'Meta cambia la categoria di un modello',
        'ai.access_lost': 'L’azienda perde l’accesso a Ora',
        'classifier.unavailable':
            'Il tuo sistema di instradamento smette di rispondere',
        'conversation.transferred_in':
            'Una conversazione viene trasferita al mio reparto o a me',
        'ticket.assigned': 'Mi viene assegnato un ticket',
        'ticket.customer_replied': 'Il cliente scrive sul mio ticket',
        'sla.warning': 'Un obiettivo di risposta o di risoluzione si avvicina',
        'sla.breached':
            'Un obiettivo di risposta o di risoluzione è stato mancato',
        'conversation.window_closing':
            'La finestra di 24 ore di un cliente si sta chiudendo',
        'note.department_mention': 'Una nota menziona il mio reparto',
        'partner.credit_low':
            'I crediti di un cliente stanno finendo (fornitore)',
        'partner.sends_failed': 'Molti invii non riescono (fornitore)',
    },
    channels: {
        in_app: 'Nel pannello',
        push: 'Push del browser',
        mobile_push: 'App mobile',
        email: 'E-mail',
    },
    locked: 'Sempre attivo',
    defaultHint: 'Predefinito: {value}',
    on: 'attivo',
    off: 'disattivato',
    prefs: {
        title: 'Notifiche',
        description: 'Scelga di cosa e dove ricevere notizia.',
        matrix: 'Cosa vuole ricevere e dove?',
        event: 'Evento',
        matrixHint:
            'Le Sue scelte valgono solo in questo spazio di lavoro. Ciò che lascia invariato segue l’impostazione predefinita dello spazio di lavoro.',
        saved: 'Impostazioni delle notifiche salvate.',
        save: 'Salva',
        reset: 'Usa le impostazioni predefinite dello spazio di lavoro',
        digest: {
            title: 'Con quale frequenza ricevere le e-mail?',
            hint: 'Per gli eventi con E-mail attiva qui sopra. Pannello e notifiche push non cambiano.',
            immediate: 'Subito',
            hourly: 'Ogni ora',
            daily: 'Una volta al giorno',
            immediateHint: 'Un’e-mail separata per ogni evento.',
            hourlyHint: 'Gli eventi dell’ultima ora in un’unica e-mail.',
            dailyHint:
                'Gli eventi del giorno in un’unica e-mail, ogni mattina alle 08:00.',
            none: 'Nessun evento qui sopra è impostato su e-mail, quindi non se ne inviano.',
            default: 'Predefinito aziendale',
        },
        quiet: {
            title: 'Ore di silenzio',
            hint: 'Nessuna notifica push nel browser o sul cellulare né e-mail immediate in questa fascia oraria ({timezone}). Vengono rimandate alla fine delle ore di silenzio; il pannello mostra comunque tutto.',
            enable: 'Usa le ore di silenzio',
            from: 'Dalle',
            to: 'Alle',
        },
    },
    mobile: {
        title: 'App mobile',
        description:
            'Notifiche su telefoni e tablet su cui ha effettuato l’accesso all’app Messora.',
        previews: 'Mostra anteprime dei messaggi',
        previewsHint:
            'Disattivato: la schermata di blocco mostra solo "Hai una nuova notifica". Attivato: mostra titolo e testo, ad esempio il messaggio del cliente.',
        devices:
            '{count} dispositivo riceve notifiche push.|{count} dispositivi ricevono notifiche push.',
        noDevices:
            'Nessun dispositivo connesso riceve notifiche push. Acceda all’app Messora e consenta le notifiche.',
        manage: 'Gestisci dispositivi',
    },
    push: {
        title: 'Notifiche push',
        description:
            'Riceva notifiche su questo dispositivo anche quando Messora non è aperto. Funziona in Chrome, Edge, Firefox e Safari (macOS, e iOS se aggiunto alla schermata Home).',
        unavailable:
            'Le notifiche push non sono ancora configurate per Messora.',
        unsupported: 'Questo browser non supporta le notifiche push.',
        denied: 'Le notifiche sono bloccate per questo sito. Le consenta nelle impostazioni del browser, poi riprovi.',
        enable: 'Attiva su questo dispositivo',
        disable: 'Disattiva su questo dispositivo',
        enabled: 'Le notifiche push sono attive su questo dispositivo.',
        test: 'Invia una prova',
        testSent:
            'Notifica di prova inviata a {count} dispositivo.|Notifica di prova inviata a {count} dispositivi.',
        testNone: 'Nessun dispositivo ha ricevuto la prova.',
        devices: 'Dispositivi',
        noDevices: 'Nessun dispositivo riceve ancora notifiche push.',
        thisDevice: 'Questo dispositivo',
        remove: 'Rimuovi',
        removed: 'Dispositivo rimosso.',
        lastUsed: 'Ultimo utilizzo {time}',
        neverUsed: 'Non ancora usato',
    },
    workspace: {
        tab: 'Notifiche',
        title: 'Notifiche predefinite',
        description:
            'Cosa ricevono i membri se non hanno scelto diversamente. Ognuno può modificare le proprie in Account → Notifiche.',
        saved: 'Notifiche predefinite salvate.',
        catalog: 'Predefinito Messora',
    },
    admin: {
        title: 'Web push',
        description:
            'La coppia di chiavi VAPID con cui si iscrivono i browser. La chiave privata è conservata cifrata e non viene mai mostrata.',
        enabled: 'Web push attivo',
        subject: 'Contatto per i servizi push',
        subjectHint: 'Un indirizzo mailto: o un URL https://.',
        publicKey: 'Chiave pubblica',
        notConfigured:
            'Ancora nessuna coppia di chiavi: salvando ne verrà creata una.',
        regenerate: 'Crea una nuova coppia di chiavi',
        regenerateHint:
            'I browser iscritti con la vecchia chiave smettono di ricevere notifiche finché non le riattivano.',
        saved: 'Impostazioni web push salvate.',
    },
    mobileAdmin: {
        title: 'Push mobile',
        description:
            'Le notifiche all’app mobile Messora passano dal servizio push di Expo (FCM e APNs). Il token di accesso è conservato cifrato e non viene mai mostrato.',
        enabled: 'Push mobile attivo',
        accessToken: 'Token di accesso Expo',
        accessTokenHint:
            'Necessario quando la sicurezza push avanzata è attiva per il progetto Expo (Expo → Project settings → Access tokens).',
        tokenSet: 'Un token di accesso è salvato.',
        tokenUnset: 'Nessun token di accesso salvato.',
        clearToken: 'Rimuovi il token di accesso',
        saved: 'Impostazioni push mobile salvate.',
    },
    platformPage: {
        nav: 'Notifiche ed e-mail',
        title: 'Impostazioni delle notifiche',
        description:
            'I tre modi in cui Messora raggiunge le persone: e-mail, browser e app mobile.',
    },
};

export default notifications;

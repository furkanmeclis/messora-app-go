import type { Messages } from '../en';

const aiApps: Messages['aiApps'] = {
    packs: {
        contacts: {
            name: 'Contatti',
            desc: 'Cercare, aggiungere, modificare e ripristinare contatti; cambiare il loro consenso; tag, gruppi, segmenti, note.',
        },
        inbox: {
            name: 'Posta in arrivo',
            desc: 'Leggere, rispondere, assegnare, passare e chiudere conversazioni; inviare le bozze dell’IA; note interne, risposte rapide.',
        },
        messaging: {
            name: 'Messaggi',
            desc: 'Inviare messaggi WhatsApp e modelli approvati.',
        },
        templates: {
            name: 'Modelli e offerte',
            desc: 'Elencare modelli, creare e modificare bozze di modelli e offerte.',
        },
        campaigns: {
            name: 'Campagne',
            desc: 'Bozze di campagna, controllo, messaggi di prova, avvio e pianificazione, pausa, annullamento; risultati.',
        },
        automations: {
            name: 'Automazioni',
            desc: 'Creare automazioni, attivarle e disattivarle.',
        },
        webhooks: {
            name: 'Webhook',
            desc: 'Configurare endpoint webhook e testarli.',
        },
        library: {
            name: 'Libreria multimediale',
            desc: 'Vedere i file dello spazio di lavoro, rinominarli, spostarli e condividerli; cartelle.',
        },
        insights: {
            name: 'Ricerca e analisi',
            desc: 'Panoramica e approfondimenti, ore di silenzio, prezzi di Meta, referral, lo stato delle richieste di dati e, per i fornitori, l’utilizzo dei loro clienti; ricerca e le tue notifiche nelle aree consentite qui.',
        },
        market: {
            name: 'Market',
            desc: 'Vedere le estensioni del Market con il loro stato, le loro connessioni e ciò che hanno aggiunto, consigliare un’estensione con il suo link al Market, vedere e modificare le impostazioni non sensibili di un’estensione installata (installazione, acquisto e rimozione restano nel Market).',
        },
        ai_profiles: {
            name: 'Profili IA',
            desc: 'Leggere e modificare i profili IA; affidare una conversazione all’IA o riprenderla.',
        },
        support: {
            name: 'Supporto',
            desc: 'I ticket di supporto del tuo spazio di lavoro con Messora: leggere, aprire e rispondere.',
        },
        departments: {
            name: 'Reparti',
            desc: 'Reparti, membri e instradamento; trasferire o prendere conversazioni e impostare il tuo stato (il classificatore e le impostazioni aziendali restano nel pannello).',
        },
        tickets: {
            name: 'Ticket',
            desc: 'Leggere, aprire e modificare ticket, scrivere al loro contatto e aggiungere note.',
        },
        knowledge: {
            name: 'Base di conoscenza',
            desc: 'Le fonti, le pagine e le risposte usate dalla tua IA: leggere, aggiungere e modificare.',
        },
        iys: {
            name: 'İYS',
            desc: 'Se l’İYS ti riguarda, le disiscrizioni da comunicare e cosa manca ai modelli; le credenziali non sono mai mostrate.',
        },
        stores: {
            name: 'Negozi',
            desc: 'I tuoi negozi online collegati e gli ordini del cliente di una conversazione.',
        },
        workspace: {
            name: 'Spazio di lavoro e team',
            desc: 'Impostazioni, membri e ruoli, uso dell’IA e operazioni non riuscite. Sola lettura, senza indirizzi e-mail.',
        },
    },
    title: 'App IA',
    heroTitle: 'Lavori con Messora dalla Sua app IA',
    heroBody:
        'Chieda a Claude, ChatGPT o Cursor chi aspetta una risposta, oppure faccia preparare una campagna. Lavorano in questo spazio di lavoro a Suo nome, con i permessi del Suo ruolo.',
    connect: 'Colleghi un’app',
    connectHint: 'Si fa una volta per app, preferibilmente dal computer.',
    other: 'Un’altra app',
    otherNote: 'Qualsiasi app che accetta un server MCP remoto',
    claudeCodeNote: 'Nel terminale',
    setupTitle: 'Colleghi {app}',
    step: {
        copy: 'Copi il Suo indirizzo Messora',
        run: 'Esegua questo nel terminale',
        add: 'Lo aggiunga in {app}',
        addOther: 'Lo aggiunga nell’app',
        allow: 'Lo consenta in Messora',
        allowBody:
            'L’app apre Messora nel browser. Acceda, controlli che cosa può fare e scelga “Consenti accesso”.',
        done: 'Poi compare qui e può scollegarla in qualsiasi momento.',
    },
    how: {
        other: 'Cerchi “server MCP remoto” o “connettore personalizzato” nelle impostazioni e incolli l’indirizzo. Se chiede l’autenticazione, scelga OAuth.',
        claude: 'Settings → Connectors → Add custom connector, incolli l’indirizzo.',
        chatgpt:
            'Settings → Apps & Connectors → Create (developer mode), incolli l’indirizzo, autenticazione OAuth.',
        cursor: 'Settings → Tools & MCP → New MCP server, inserisca l’indirizzo come url.',
        vscode: 'Command Palette → “MCP: Add Server” → HTTP, incolli l’indirizzo.',
    },
    copy: 'Copia',
    copied: 'Copiato',
    send: 'Invia al mio computer',
    connected: 'App collegate',
    none: 'Nessuna app è ancora collegata.',
    mine: 'Le mie app',
    everyone: 'Tutti i membri',
    lastUsed: 'Ultimo uso {when}',
    neverUsed: 'Non ancora usata',
    ended: 'Scollegata',
    unverified: 'Non verificata',
    unverifiedBody:
        'Messora non riconosce questa app. La scolleghi se non l’ha collegata Lei.',
    may: 'Può usare',
    facts: {
        member: 'Membro',
        since: 'Collegata',
        used: 'Ultimo uso',
        calls: 'Richieste finora',
        host: 'Indirizzo',
    },
    disconnect: 'Scollega',
    confirmTitle: 'Scollegare {app}?',
    confirmBody:
        'L’app perde subito l’accesso. Può ricollegarsi solo se qualcuno lo consente di nuovo.',
    disconnected: 'App scollegata.',
    can: 'Che cosa possono fare le app',
    canHint:
        'Quando collega un’app sceglie che cosa ottiene. Eliminazioni, membri e ruoli, pagamenti, impostazioni di sicurezza ed esportazioni di dati non sono mai aperti alle app.',
    readOnly: 'Sola lettura',
    notInPlan: 'Non incluso nel Suo piano',
    notForRole: 'Nulla per il Suo ruolo',
    keptTitle: 'Il Suo piano non lo include più',
    keptBody:
        'Le app qui sotto al momento non possono lavorare. Può comunque scollegarle.',
};

export default aiApps;

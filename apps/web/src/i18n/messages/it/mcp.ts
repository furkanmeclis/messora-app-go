import type { Messages } from '../en';

/** The MCP server: consent screen, connected apps, admin list. */
const mcp: Messages['mcp'] = {
    categories: {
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
            desc: 'Reparti, membri e instradamento; trasferire o prendere conversazioni e impostare il tuo stato (il tuo sistema di instradamento e le impostazioni aziendali restano nel pannello).',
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
    consent: {
        metaTitle: 'Collega un’app',
        title: '{client} vuole lavorare nel Suo spazio di lavoro Messora',
        subtitle:
            'Agirà a Suo nome, esattamente con i permessi del Suo ruolo, finché non la scollega.',
        verified: 'App riconosciuta',
        unverified: 'App non verificata',
        unverifiedBody:
            'Messora non riconosce questa app. Continui solo se ha avviato Lei questo collegamento e si fida dell’app.',
        claims: 'Questa app si presenta come {brand}, ma i suoi codici vanno a {host}, non a {brand}. Non continui se non ne è certo.',
        claimsMetadata:
            'Questa app si presenta come {brand}, ma i suoi dati provengono da {host} e i suoi codici vanno a {redirect}, non a {brand}. Non continui se non ne è certo.',
        metadataHost: 'Dati dell’app da',
        workspace: 'Spazio di lavoro',
        signedInAs: 'Accesso come {name} · {email}',
        switch: 'Usa un altro spazio di lavoro',
        accessTitle: 'Potrà',
        accessHint:
            'Solo nei limiti del Suo ruolo. Eliminare lo spazio di lavoro, membri e ruoli, fatturazione, chiavi API, impostazioni di sicurezza ed esportazioni di dati non sono mai disponibili per le app.',
        tools: '{count} strumento|{count} strumenti',
        readOnly: 'Sola lettura',
        notInPlan: 'Non incluso nel Suo piano',
        noneForRole: 'Niente per il Suo ruolo',
        redirect: 'Al termine tornerà a {host}.',
        existing:
            'Ha già collegato questa app: consentendo di nuovo ne aggiorna l’accesso.',
        approve: 'Consenti accesso',
        deny: 'Annulla',
        approving: 'Collegamento…',
        planTitle: 'Il Suo piano non include il server MCP',
        planBody:
            'Passi a un piano superiore dello spazio di lavoro per collegare app IA come Claude, ChatGPT o Cursor.',
        errorTitle: 'Questo collegamento non può proseguire',
        back: 'Torna all’app',
        toPanel: 'Vai a Messora',
        support:
            'Le sessioni di assistenza non possono collegare app. Acceda con il Suo account per continuare.',
    },
    page: {
        endpointTitle: 'Indirizzo MCP',
        endpointHint:
            'Aggiunga questo indirizzo alla Sua app IA come server MCP remoto (connettore personalizzato). L’app aprirà poi Messora affinché Lei possa consentirle l’accesso.',
        copy: 'Copia',
        copied: 'Indirizzo copiato',
        howTitle: 'Come collegarsi',
        how: {
            claude: 'Settings → Connectors → Add custom connector, incolli l’indirizzo.',
            chatgpt:
                'Settings → Apps & Connectors → Create (developer mode), incolli l’indirizzo, autenticazione OAuth.',
            cursor: 'Settings → Tools & MCP → New MCP server, inserisca l’indirizzo come url.',
            vscode: 'Command Palette → “MCP: Add Server” → HTTP, incolli l’indirizzo.',
        },
        packsTitle: 'Pacchetti di strumenti',
        packsHint: 'Con tutti i pacchetti ha a disposizione {count} strumenti.',
        locked: 'Non nel piano',
        notInstalled: 'Non installato',
        paused: 'In pausa',
        requiresInactive: 'Richiede un’altra estensione',
        mine: 'Le mie app',
        workspace: 'Tutti i membri',
        listTitle: 'App collegate',
        columns: {
            app: 'App',
            member: 'Membro',
            access: 'Accesso',
            lastUsed: 'Ultimo utilizzo',
            calls: 'Chiamate',
            connected: 'Collegata',
            status: 'Stato',
        },
        active: 'Collegata',
        revoked: 'Scollegata',
        never: 'Mai',
        disconnect: 'Scollega',
        confirmTitle: 'Scollegare {client}?',
        confirmBody:
            'L’app perde subito l’accesso. Potrà ricollegarsi solo dopo che qualcuno lo avrà consentito di nuovo.',
        disconnected: 'App scollegata',
        emptyTitle: 'Ancora nessuna app collegata',
        emptyBody:
            'Aggiunga l’indirizzo MCP a Claude, ChatGPT, Cursor o un’altra app IA per lavorare con Messora da lì.',
        unverified: 'Non verificata',
        all: 'Tutti i pacchetti',
    },
    admin: {
        title: 'Connessioni MCP',
        description:
            'App IA collegate agli spazi di lavoro tramite il server MCP; può scollegarne qualsiasi.',
        search: 'App, e-mail del membro o azienda',
        active: 'Connessioni attive',
        tenants: 'Aziende',
        calls: 'Chiamate agli strumenti',
        status: { all: 'Tutte', active: 'Collegate', revoked: 'Scollegate' },
        columns: {
            company: 'Azienda',
            app: 'App',
            member: 'Membro',
            access: 'Accesso',
            lastUsed: 'Ultimo utilizzo',
            calls: 'Chiamate',
            connected: 'Collegata',
            status: 'Stato',
        },
        revoke: 'Scollega',
        confirmTitle: 'Scollegare questa app?',
        confirmBody:
            'Tutti i token della connessione terminano subito; il registro di controllo dello spazio di lavoro lo annota.',
        revoked: 'Scollegata',
        empty: 'Nessuna connessione',
    },
    gate: {
        title: 'MCP di amministrazione',
        description:
            'Collega un’app di IA come Claude al pannello di amministrazione: smista gli errori, gestisce il supporto e legge i dati, a nome tuo.',
        endpointTitle: 'Indirizzo MCP di amministrazione',
        endpointHint:
            'Aggiungi questo indirizzo alla tua app di IA come server MCP remoto (connettore personalizzato). L’app apre questo pannello per l’autorizzazione; l’accesso in due passaggi è obbligatorio.',
        warning:
            'Le risposte ai ticket scritte dall’app arrivano subito ai clienti via e-mail. Ogni chiamata, letture comprese, finisce nel registro di audit.',
        toolsTitle: 'Strumenti',
        groups: {
            errors: 'Errori',
            mobile: 'App mobile',
            support: 'Supporto',
            companies: 'Aziende e utenti',
            system: 'Sistema',
            google: 'Google e acquisizione',
        },
        readOnly: 'Sola lettura',
        writes: 'Modifica dati',
        connectionsTitle: 'Connessioni',
        columns: {
            app: 'App',
            admin: 'Amministratore',
            calls: 'Chiamate',
            lastUsed: 'Ultimo uso',
            connected: 'Collegata',
            status: 'Stato',
        },
        mine: 'Tu',
        status: { active: 'Collegata', revoked: 'Scollegata' },
        revoke: 'Scollega',
        confirmTitle: 'Scollegare questa app?',
        confirmBody:
            'Tutti i token della connessione scadono subito; l’app dovrà essere autorizzata di nuovo.',
        revoked: 'Connessione terminata',
        empty: 'Nessuna app collegata',
        consent: {
            metaTitle: 'Collega un’app al pannello di amministrazione',
            title: '{client} vuole lavorare nel pannello di amministrazione di Messora',
            subtitle:
                'Agirà a nome tuo, con i permessi di amministratore della piattaforma, finché non la scolleghi. L’accesso in due passaggi resta obbligatorio.',
            accessTitle: 'Potrà',
            accessHint:
                'Fatturazione, pagamenti, piani, account amministratore e impostazioni non sono mai disponibili per le app.',
            reply: 'Le risposte di supporto che scrive arrivano subito ai clienti.',
        },
    },
    via: 'tramite {client} (MCP)',
};
export default mcp;

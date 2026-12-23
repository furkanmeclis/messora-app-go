import type { Messages } from '../en';

const google: Messages['google'] = {
    nav: {
        analytics: 'Analytics',
        conversions: 'Conversioni',
        search: 'Search Console',
        tags: 'Tag Manager',
        settings: 'Google',
    },
    common: {
        breakdown: 'Suddivisione per',
        refresh: 'Rileggi',
        updated: 'Da Google alle {time}',
        settings: 'Impostazioni di connessione',
        all: 'Mostra tutti ({count})',
        less: 'Mostra meno',
        filter: 'Filtra',
        noMatch: 'Nessuna corrispondenza.',
        none: 'Nulla in questo periodo.',
        asTable: 'Mostra come tabella',
        day: 'Giorno',
        presets: 'Periodo',
        lastDays: '{count} giorni',
        before: '{value} nei {count} giorni precedenti',
        noBefore: 'Nulla nei {count} giorni precedenti',
        synced: 'Dati salvati, sincronizzati {time}',
        notSynced: 'Dati salvati, non ancora sincronizzati',
        syncNow: 'Sincronizza ora con Google',
        syncRequested: 'La sincronizzazione inizia entro un minuto.',
        allTime: 'Tutto',
    },
    notConnected: {
        title: 'Non ancora collegato a Google',
        analytics:
            'Aggiunga l’account di servizio e l’id della proprietà GA4 per vedere chi visita il sito web.',
        search_console:
            'Aggiunga l’account di servizio e la proprietà Search Console per vedere come va il sito web nella Ricerca Google.',
        tag_manager:
            'Aggiunga l’account di servizio e il contenitore Tag Manager per vedere e modificare i tag del sito web.',
        action: 'Collega Google',
    },
    failed: {
        title: 'Google non ha fornito i dati',
    },
    analytics: {
        title: 'Analytics',
        description:
            'I visitatori del sito web pubblico, da Google Analytics. I pannelli stessi non vengono tracciati.',
        visitors: 'Visitatori',
        newVisitors: 'di cui {value} nuovi',
        sessions: 'Sessioni',
        pageViews: 'Visualizzazioni di pagina',
        keyEvents: 'Eventi chiave',
        engagement: 'Sessioni con engagement',
        engagementInfo:
            'Sessioni di durata superiore a 10 secondi, con un evento chiave o con almeno due pagine.',
        duration: 'Sessione media',
        perDay: '{metric} al giorno',
        zone: 'Giorni nel fuso orario {zone}.',
        today: 'I dati di oggi sono incompleti; Google li completa nel corso della giornata.',
        thresholded:
            'Google nasconde le righe che riguardano pochissime persone; gli elenchi possono quindi essere più brevi dei totali.',
        since: {
            title: 'Analytics conta dal {date}',
            description:
                'La connessione funziona. Giorni con dati finora: {count}. Il confronto con il periodo precedente comparirà quando saranno trascorsi abbastanza giorni.',
        },
        sources: 'Sorgenti',
        source: 'Sorgente / mezzo',
        campaigns: 'Campagne',
        campaign: 'Campagna',
        noCampaigns:
            'Nessuna visita con una campagna. Aggiunga utm_campaign ai link dei Suoi annunci e post.',
        pages: 'Pagine',
        page: 'Pagina',
        events: 'Eventi',
        event: 'Evento',
        count: 'Conteggio',
        keyEvent: 'Evento chiave',
        channels: 'Canali',
        channel: 'Canale',
        landingPages: 'Pagine di destinazione',
        landingPage: 'Pagina di destinazione',
        countries: 'Paesi',
        country: 'Paese',
        devices: 'Dispositivi',
        device: 'Dispositivo',
        visitorsSummed:
            'I visitatori di ogni giorno sommati: chi è venuto in due giorni conta due volte.',
        empty: {
            title: 'La connessione funziona, ma non ci sono dati per questo periodo',
            description:
                'Le visite vengono conteggiate quando il sito web carica il tag e il visitatore accetta i cookie di analisi. Google le aggiunge ai report dopo alcune ore, per una nuova proprietà dopo uno o due giorni; gli ultimi 30 minuti compaiono subito qui sopra.',
            live: 'In questo momento ci sono visitatori sul sito web. Google li aggiunge ai report dopo alcune ore, per una nuova proprietà dopo uno o due giorni.',
        },
        live: {
            title: 'In questo momento',
            visitors: 'visitatori negli ultimi 30 minuti',
            minutes: 'Visitatori al minuto, ultimi 30 minuti',
            ago: '{count} min fa',
            now: 'ora',
            pages: 'Pagine in cui si trovano',
            countries: 'Paesi',
            events: 'Eventi',
            nobody: 'Al momento nessuno è sul sito web.',
            failed: 'Impossibile leggere i dati in tempo reale.',
        },
    },
    conversions: {
        title: 'Conversioni',
        description:
            'Quali campagne portano registrazioni e primi pagamenti. Dai dati di Messora, non da Google.',
        signups: 'Registrazioni',
        payments: 'Primi pagamenti',
        value: 'Importo dei primi pagamenti',
        touch: {
            label: 'Quale visita conta',
            last: 'Ultima visita',
            first: 'Prima visita',
        },
        campaigns: 'Campagne',
        campaign: 'Campagna e fonte',
        noCampaign: 'Nessuna campagna',
        empty: 'Nessuna registrazione né primo pagamento in questo periodo.',
        note: 'Una registrazione conta quando il suo indirizzo e-mail è confermato, nel giorno della registrazione; un primo pagamento nel giorno in cui è stato pagato. Importi IVA esclusa. Pagamenti di prova, pagamenti con carta rimborsati per intero e aziende aperte da un amministratore non contano. Giorni nell’ora di Istanbul.',
        switches: {
            title: 'Interruttori',
            description:
                'Spegnete subito una parte della misurazione delle conversioni, senza un deploy. Ogni modifica è nel registro di audit.',
            ads: 'Conversioni Google Ads',
            adsText:
                'Le registrazioni conservano l’ID clic dell’annuncio (gclid, gbraid, wbraid, fbclid) dei visitatori che hanno consentito i cookie di marketing, e i file qui sotto si possono scaricare. Spento: nessun nuovo ID clic viene conservato e i file vengono rifiutati; campagna e sorgente restano registrate.',
            events: 'Evento di registrazione in Google Analytics',
            eventsText:
                'Le registrazioni conservano gli ID di Analytics dei visitatori che hanno consentito i cookie di analisi, e il server invia un evento sign_up. Spento: nessun nuovo ID viene conservato e non si invia nulla; gli ID già conservati vengono comunque cancellati dopo 48 ore.',
        },
        ads: {
            title: 'Importazione in Google Ads',
            description:
                'Solo conversioni di persone che hanno consentito i cookie di marketing sul sito web e hanno fatto clic su un annuncio Google negli ultimi 90 giorni. Il file non nomina nessuna persona né azienda.',
            signups: 'Registrazioni nel file: {count}',
            first_payments: 'Primi pagamenti nel file: {count}',
            name: 'Azione di conversione in Google Ads: {name}',
            download: 'Scarica CSV',
            hint: 'Crei in Google Ads due azioni di conversione con questi nomi e carichi il file in Data Manager. Google non conta di nuovo una conversione caricata due volte. Ogni download è nel registro di audit.',
            switchedOff:
                'Spento: nessun file si può scaricare e nessun nuovo ID clic viene conservato.',
        },
        analytics: {
            title: 'Evento di registrazione in Google Analytics',
            sent: '{count} delle {total} registrazioni di questo periodo sono state inviate ad Analytics.',
            off: 'Non inviato: manca l’ID di misurazione o il segreto API.',
            hint: 'Il server invia un evento sign_up per ogni registrazione completata, solo per le persone che hanno consentito i cookie analitici sul sito web. Per questo Analytics mostra meno di questa pagina.',
            switchedOff: 'Spento: nulla viene inviato ad Analytics.',
        },
    },
    search: {
        title: 'Search Console',
        description:
            'Come va {site} nella Ricerca Google e quali delle sue pagine sono indicizzate.',
        descriptionShort:
            'Come va il sito web nella Ricerca Google e quali delle sue pagine sono indicizzate.',
        tabs: {
            results: 'Risultati di ricerca',
            index: 'Stato dell’indicizzazione',
        },
        clicks: 'Clic',
        impressions: 'Impressioni',
        ctr: 'CTR',
        position: 'Posizione media',
        positionInfo:
            'La posizione nei risultati, dove 1 è la prima; più bassa è migliore.',
        perDay: '{metric} al giorno',
        positionPerDay: 'Posizione media al giorno (1 in cima)',
        incomplete: 'I dati dal {date} in poi non sono ancora definitivi.',
        queries: 'Query',
        query: 'Query',
        pages: 'Pagine',
        page: 'Pagina',
        hidden: 'Google omette le query rare, quindi l’elenco somma meno del totale.',
        empty: {
            title: 'Non visto nella Ricerca Google in questo periodo',
            description:
                'Google riporta i dati dopo uno o due giorni. Scelga un periodo più lungo oppure controlli in Stato dell’indicizzazione se le pagine sono indicizzate.',
        },
        countries: 'Paesi',
        country: 'Paese',
        devices: 'Dispositivi',
        device: 'Dispositivo',
        deviceNames: {
            desktop: 'Computer',
            mobile: 'Mobile',
            tablet: 'Tablet',
        },
        openDetail: 'Mostra la cronologia',
        openPage: 'Apri la pagina',
        detail: {
            query: 'Query di ricerca',
            page: 'Pagina nella ricerca',
            back: 'Risultati di ricerca',
            queryDescription:
                'Come è andata «{query}» nella ricerca Google, dai giorni salvati.',
            pageDescription:
                'Come è andata {page} nella ricerca Google, dai giorni salvati.',
            rankingPages: 'Pagine mostrate per questa query',
            queries: 'Query per cui viene mostrata',
            notStored: {
                title: 'Ancora niente di salvato',
                description:
                    'I dati di ricerca vengono salvati ogni notte alle 00:00 UTC; la prima sincronizzazione inizia entro un minuto dal collegamento. Riprova tra qualche minuto.',
            },
            empty: {
                title: 'Nessuna impressione in questo periodo',
                description:
                    'Scegli un periodo più lungo, o «Tutto» per tutti i giorni salvati.',
            },
        },
        sitemaps: {
            title: 'Sitemap',
            none: 'Nessuna sitemap inviata. Inviarne una aiuta Google a trovare le pagine.',
            address: 'Indirizzo della sitemap',
            submit: 'Invia',
            again: 'Invia di nuovo',
            submitted: 'La sitemap è stata inviata. Google la leggerà a breve.',
            confirm: 'Inviare la sitemap a Google?',
            confirmText:
                'Google Search Console riceve {url} per la proprietà {site}.',
            pending: 'In attesa di Google',
            read: 'Letta',
            errors: '{count} errori',
            warnings: '{count} avvisi',
            urls: '{count} pagine',
            submittedAt: 'Inviata {date}',
            readAt: 'Letta da Google {date}',
            notRead: 'Non ancora letta da Google',
        },
        index: {
            title: 'Stato dell’indicizzazione delle pagine',
            description:
                'Le pagine della sitemap e cosa dice Google di ciascuna. Google consente {limit} controlli al giorno; ogni pagina viene controllata una volta al giorno.',
            refresh: 'Controlla ora',
            requested:
                'Il controllo inizia entro un minuto. Le pagine controllate nell’ultima ora vengono saltate.',
            queued: 'Il controllo inizia entro un minuto.',
            running: 'Controllo delle pagine in corso.',
            finished: 'Ultimo controllo {date}',
            quota: '{used} di {limit} controlli usati oggi',
            failed: 'L’ultimo controllo si è interrotto',
            indexed: 'Indicizzata',
            not_indexed: 'Non indicizzata',
            problem: 'Errore',
            waiting: 'Non controllata',
            page: 'Pagina',
            status: 'Stato',
            reason: 'Secondo Google',
            crawled: 'Ultima scansione',
            checked: 'Controllata',
            never: 'Mai',
            inspect: 'Controlla questa pagina',
            inspected: 'La pagina è stata controllata.',
            open: 'Apri in Search Console',
            canonical: 'Google mostra invece {url}',
            none: 'Ancora nessuna pagina. Compaiono dopo che il primo controllo ha letto la sitemap.',
        },
        reasons: {
            indexed: 'Inviata e indicizzata',
            indexedUnsubmitted: 'Indicizzata, non presente nella sitemap',
            indexedBlocked: 'Indicizzata anche se bloccata da robots.txt',
            unknown: 'Google non conosce ancora la pagina',
            discovered: 'Rilevata, non ancora scansionata',
            crawled: 'Scansionata, per ora esclusa dall’indice',
            redirect: 'Reindirizza a un’altra pagina',
            notFound: 'Non trovata (404)',
            soft404: 'Sembra una pagina vuota (soft 404)',
            serverError: 'Errore del server (5xx)',
            redirectError: 'Errore di reindirizzamento',
            noindex: 'Esclusa intenzionalmente (noindex)',
            robots: 'Bloccata da robots.txt',
            alternate: 'Altra versione di una pagina indicizzata',
            duplicate: 'Duplicata senza una pagina principale scelta',
            otherCanonical:
                'Duplicata; Google ha scelto un’altra pagina principale',
        },
    },
    tags: {
        title: 'Tag Manager',
        description:
            'Il contenitore dei pixel del sito web pubblico. Le modifiche vanno in una bozza e diventano attive quando le pubblica.',
        container: 'Contenitore',
        live: 'Versione pubblicata',
        version: 'Versione {id}',
        nothingLive: 'Ancora nulla di pubblicato',
        workspace: 'Area di lavoro',
        open: 'Apri in Tag Manager',
        pending: 'In attesa di pubblicazione',
        pendingNone: 'Nessuna modifica. Ciò che vede qui sotto è pubblicato.',
        pendingSome:
            'Queste modifiche sono solo nella bozza; il sito web non le carica ancora.',
        guide: {
            title: 'Come funziona',
            intro: 'Tag Manager carica sul sito pubblico i piccoli codici delle reti pubblicitarie (pixel). Le visite le conta Analytics, non questa pagina.',
            done: 'Fatto',
            todo: 'Da fare',
            check: 'Da verificare',
            steps: {
                connected: {
                    title: 'Collegare il contenitore',
                    text: 'Questo pannello legge e modifica {name} ({id}).',
                },
                website: {
                    title: 'Caricarlo sul sito',
                    text: 'Sul server del sito, GTM_ID deve essere {id}. Il pannello non può vederlo. Il contenitore si carica solo per chi accetta i cookie di marketing.',
                },
                tag: {
                    title: 'Aggiungere un pixel',
                    text: 'Aggiunga il pixel della rete su cui fa pubblicità. L’identificativo è nell’account pubblicitario di quella rete.',
                },
                published: {
                    title: 'Pubblicare',
                    text: 'Un nuovo tag resta in bozza finché non preme Pubblica. Per le reti diverse da Google, lo sviluppatore del sito deve prima consentire la rete e aggiungerla alla cookie policy.',
                },
            },
            blocked:
                'Questi tag non hanno effetto sul sito, che conta le visite con il proprio tag Google: {names}. Può rimuoverli in Tag Manager.',
            tags: 'Un codice eseguito sul sito.',
            triggers:
                'Quando un tag viene eseguito, per esempio dopo l’invio del modulo di contatto.',
            variables:
                'Valori usati da tag e attivatori, come l’indirizzo della pagina.',
            connect: {
                title: 'Da fare in Google',
                account:
                    'In Google Cloud attivi l’API Tag Manager, crei un account di servizio e scarichi la chiave JSON.',
                container:
                    'In Tag Manager crei un contenitore di tipo «Web» per il sito pubblico.',
                access: 'In Tag Manager → Amministrazione → Gestione utenti aggiunga l’indirizzo dell’account di servizio con l’autorizzazione del contenitore «Pubblica».',
                ids: 'Inserisca la chiave e i numeri di account e contenitore in Impostazioni della piattaforma → Google. Sono i due numeri nell’indirizzo di Tag Manager, non GTM-….',
            },
        },
        conflicts:
            'L’area di lavoro è in conflitto con una versione più recente. Risolva i conflitti in Tag Manager, poi pubblichi.',
        list: 'Tag',
        triggers: 'Attivatori',
        variables: 'Variabili',
        name: 'Nome',
        type: 'Tipo',
        firesOn: 'Si attiva su',
        paused: 'In pausa',
        noTags: 'Ancora nessun tag. Aggiunga un pixel per iniziare.',
        noTriggers:
            'Nessun attivatore personalizzato. “All Pages” e gli attivatori del consenso sono integrati.',
        noVariables: 'Nessuna variabile.',
        change: {
            added: 'Nuovo',
            updated: 'Modificato',
            deleted: 'Rimosso',
        },
        kind: {
            tag: 'Tag',
            trigger: 'Attivatore',
            variable: 'Variabile',
            folder: 'Cartella',
            misc: 'Altro',
        },
        types: {
            googtag: 'Tag Google',
            gaawe: 'Evento GA4',
            awct: 'Conversione Google Ads',
            sp: 'Remarketing Google Ads',
            gclidw: 'Linker conversioni',
            html: 'HTML personalizzato',
            img: 'Immagine personalizzata',
            built_in: 'Integrato',
            v: 'Valore dal sito',
            customEvent: 'Evento del sito',
        },
        add: {
            button: 'Aggiungi un pixel',
            title: 'Aggiungi un pixel',
            description:
                'Il tag va nella bozza di {container}. Il sito web lo carica dopo la pubblicazione.',
            added: 'Il tag è nella bozza. Lo pubblichi per renderlo attivo.',
            template: 'Modello',
            templates: {
                ga4: 'Google Analytics 4',
                google_ads: 'Conversione Google Ads',
                meta_pixel: 'Meta Pixel',
                linkedin: 'LinkedIn Insight',
                tiktok: 'TikTok Pixel',
            },
            hints: {
                ga4: 'Conta le visite su ogni pagina.',
                google_ads: 'Segnala una conversione ai Suoi annunci.',
                meta_pixel: 'Annunci Facebook e Instagram.',
                linkedin: 'Annunci LinkedIn.',
                tiktok: 'Annunci TikTok.',
            },
            ids: {
                ga4: 'ID di misurazione',
                google_ads: 'ID conversione',
                meta_pixel: 'ID pixel',
                linkedin: 'ID partner',
                tiktok: 'ID pixel',
            },
            ga4Warning:
                'Il sito web di Messora conta le visite con un proprio tag e blocca i tag GA4 del contenitore, quindi questo lì non ha effetto.',
            label: 'Etichetta di conversione',
            value: 'Valore (facoltativo)',
            currency: 'Valuta',
            event: 'Evento del sito web',
            eventOptional: 'Evento del sito web (facoltativo)',
            eventHint:
                'Il nome dell’evento nel dataLayer. Il sito web invia generate_lead (modulo di contatto) e sign_up_click.',
            eventHintOptional:
                'Lasci vuoto per eseguirlo su ogni pagina. Il sito web invia generate_lead (modulo di contatto) e sign_up_click.',
            pixelEvent: {
                meta_pixel: 'Evento Meta',
                tiktok: 'Evento TikTok',
                linkedin: 'ID conversione LinkedIn',
            },
            name: 'Nome del tag (facoltativo)',
            consent:
                'Il pixel attende il consenso del visitatore ai cookie di marketing. Prima della pubblicazione, il sito web deve consentire gli indirizzi della rete (server/tags.mjs) e citarla nella cookie policy.',
            consentGoogle:
                'Il tag segue la scelta del visitatore sui cookie (Consent Mode). Il sito web può anche segnalare da sé le conversioni Google Ads; usi uno dei due metodi, altrimenti vengono conteggiate due volte.',
            submit: 'Aggiungi alla bozza',
            errors: {
                required: 'Campo obbligatorio.',
                format: 'Il valore non sembra corretto. Esempio: {example}',
                formatPlain: 'Il valore non sembra corretto.',
            },
        },
        publish: {
            button: 'Pubblica',
            title: 'Pubblicare sul sito web?',
            description:
                'Ogni visitatore del sito web riceve subito queste modifiche. Una versione precedente può essere ripubblicata in Tag Manager.',
            name: 'Nome della versione (facoltativo)',
            notes: 'Note (facoltative)',
            confirm: 'Digiti {id} per confermare',
            submit: 'Pubblica ora',
            published: 'La versione {version} è attiva.',
        },
    },
    settings: {
        title: 'Google',
        description:
            'Gli account Google del sito web pubblico: Analytics, Search Console e Tag Manager. Un unico account di servizio li legge tutti e tre.',
        saved: 'Le impostazioni Google sono state salvate.',
        save: 'Salva',
        account: 'Account di servizio',
        accountNone:
            'Ancora nessun account di servizio. Ne crei uno in Google Cloud, scarichi la chiave JSON e dia accesso al suo indirizzo in ciascun prodotto qui sotto.',
        accountPanel: 'Salvato qui, cifrato.',
        accountEnvironment: 'Dall’ambiente del server.',
        accountBroken: 'La chiave non è utilizzabile: {detail}',
        project: 'Progetto {id}',
        key: 'Chiave JSON',
        keyReplace: 'Sostituisci la chiave JSON',
        keyHint:
            'Incolli l’intero file oppure lo scelga. Viene memorizzato cifrato e non viene più mostrato.',
        keyPlaceholder: 'Incolli il contenuto del file della chiave',
        keyInvalid: 'Questa non è la chiave JSON di un account di servizio.',
        remove: 'Rimuovi la chiave',
        removeText:
            'Le pagine smettono di funzionare, a meno che l’ambiente del server non abbia una chiave.',
        source: {
            panel: 'Salvato qui',
            environment: 'Dall’ambiente',
            none: 'Non impostato',
        },
        environmentHint:
            'Questo valore è impostato dall’ambiente del server; un valore inserito qui ha la precedenza. Svuoti il campo per tornare a quello.',
        property: 'ID proprietà GA4',
        propertyHint:
            'Il numero in Amministrazione → Dettagli della proprietà. L’account di servizio richiede il ruolo Visualizzatore.',
        measurement: 'ID di misurazione',
        measurementHint:
            'G-…, dallo stream di dati. Serve all’evento di registrazione ed è proposto quando aggiunge un tag; i report non ne hanno bisogno.',
        signups: 'Evento di registrazione per Analytics',
        signupsText:
            'Invia le registrazioni completate ad Analytics come evento sign_up, solo per le persone che hanno consentito i cookie analitici sul sito web e senza nominare persone o aziende. Serve anche l’ID di misurazione qui sopra.',
        secret: 'Segreto API',
        secretReplace: 'Sostituisci il segreto API',
        secretHint:
            'Analytics → Amministrazione → Stream di dati → lo stream del sito web → Segreti API di Measurement Protocol. Conservato cifrato e mai più mostrato. Google sembra accettare anche un segreto errato: verifichi in Analytics che l’evento arrivi.',
        secretRemove: 'Rimuovi il segreto',
        secretRemoveText:
            'Le registrazioni non vengono più inviate ad Analytics, a meno che l’ambiente del server non abbia un segreto.',
        site: 'Proprietà',
        siteHint:
            'sc-domain:example.com per un dominio, oppure https://example.com/ per un indirizzo. L’account di servizio richiede l’accesso completo per inviare sitemap.',
        gtmAccount: 'ID account',
        gtmContainer: 'ID contenitore',
        gtmHint:
            'I due numeri nell’indirizzo di Tag Manager: accounts/…/containers/… (non GTM-…). L’account di servizio richiede l’autorizzazione Pubblicazione.',
        test: 'Verifica la connessione',
        testOk: 'Connesso: {detail}',
        testFailed: 'Non connesso',
        unsaved: 'Salvi prima; la verifica usa i valori salvati.',
        ready: 'Configurato, non verificato',
        verified: 'Connessione attiva',
        broken: 'Errore di connessione',
        checkedAt: 'Ultima risposta: {time}',
        answered: 'Google ha risposto.',
        notReady: 'Incompleto',
    },
};
export default google;

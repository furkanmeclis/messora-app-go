import type { Messages } from '../en';

const overview: Messages['overview'] = {
    title: 'Panoramica',
    refresh: 'Aggiorna',
    live: {
        connected: 'In diretta',
        connecting: 'Connessione…',
        disconnected: 'Offline',
        // Raw API values, shown as they are in English.
        kinds: {
            text: 'testo',
            image: 'immagine',
            video: 'video',
            audio: 'audio',
            document: 'documento',
            sticker: 'sticker',
            location: 'posizione',
            contacts: 'contatti',
            interactive: 'interattivo',
            template: 'modello',
            reaction: 'reazione',
            revoked: 'messaggio eliminato',
            media_placeholder: 'contenuto multimediale',
            unsupported: 'messaggio non supportato',
        },
    },
    ops: {
        unavailable: 'Panoramica operativa non disponibile',
        nothingToShow:
            'Il Suo ruolo non ha attività operative da seguire. Chieda a un amministratore l’accesso a campagne o conversazioni.',
        loadFailed: 'Non è stato possibile aggiornare la panoramica: {message}',
        campaigns: {
            empty: 'Nessuna campagna in invio, in pausa o programmata.',
            all: 'Tutte le campagne',
            spam: '{count} errore di spam/qualità|{count} errori di spam/qualità',
            pause: 'Metti in pausa',
            scheduledFor: 'Inizia {at}',
            perSecond: '{rate}/s',
        },
    },
    home: {
        greeting: {
            morning: 'Buongiorno, {name}',
            afternoon: 'Buon pomeriggio, {name}',
            evening: 'Buonasera, {name}',
        },
        heading: {
            waiting:
                '{greeting}. {count} cosa La aspetta|{greeting}. {count} cose La aspettano',
            calm: '{greeting}. Nulla La aspetta',
        },
        list: {
            title: 'In attesa per Lei',
            emptyTitle: 'Al momento nulla La aspetta',
            emptyBody:
                'Ciò che richiede la Sua attenzione appare qui appena succede.',
            dismiss: 'Nascondi',
        },
        figures: {
            title: 'Ultimi 7 giorni',
            compare: 'Rispetto ai 7 giorni precedenti',
            inbound: 'Messaggi ricevuti',
            firstResponse: 'Tempo di prima risposta',
            readRate: 'Tasso di lettura delle campagne',
            aiOnly: 'Risposte solo dall’IA',
            closed: 'Conversazioni chiuse',
            points: '{points} punti',
            faster: '{percent} più veloce',
            slower: '{percent} più lento',
            same: 'Invariato',
        },
        cards: {
            sending: 'In invio ora',
            news: 'Novità da Meta',
            newsEmpty: 'Nessuna novità da Meta negli ultimi 7 giorni.',
            times: '{count} volta|{count} volte',
            left: 'mancano {time}',
        },
        rows: {
            people: '{count} cliente aspetta una persona|{count} clienti aspettano una persona',
            unassigned:
                '{count} conversazione non è assegnata a nessuno|{count} conversazioni non sono assegnate a nessuno',
            longest: 'Attesa più lunga: {age}',
            accountStatus: {
                error: 'L’account WhatsApp “{name}” è in errore',
                disabled: 'L’account WhatsApp “{name}” è disattivato',
                disconnected: 'L’account WhatsApp “{name}” è scollegato',
            },
            tokenExpires: 'Il token di accesso di “{name}” scade il {date}',
            accountCheck: 'Controlli l’account WhatsApp “{name}”',
            budget: 'Il budget mensile dell’IA è esaurito ({spent} di {limit}); le risposte dell’IA sono in pausa',
            budgetNoLimit:
                'Il budget mensile dell’IA è esaurito ({spent} spesi); le risposte dell’IA sono in pausa',
            campaignPaused: 'La campagna “{name}” è in pausa',
            campaignsFailed:
                '{count} campagna è fallita oggi|{count} campagne sono fallite oggi',
            runs: '{count} esecuzione di automazione è fallita nelle ultime 24 ore|{count} esecuzioni di automazione sono fallite nelle ultime 24 ore',
            jobs: '{count} attività in background ha esaurito i tentativi|{count} attività in background hanno esaurito i tentativi',
            mfa: 'Attivi la verifica in due passaggi',
            mfaDetail:
                'Così una password rubata da sola non basta per accedere.',
            setup: 'Completi la configurazione dello spazio di lavoro',
            sector: 'Suggerimenti per il Suo settore',
        },
        actions: {
            inbox: 'Apri la posta',
            assign: 'Assegna',
            channels: 'Apri i canali',
            templates: 'Apri i modelli',
            aiUsage: 'Uso dell’IA',
            campaign: 'Apri la campagna',
            campaigns: 'Apri le campagne',
            automations: 'Apri le automazioni',
            jobs: 'Rivedi le attività fallite',
            mfa: 'Configura ora',
            setup: 'Continua la configurazione',
            sector: 'Vedi i suggerimenti',
        },
        age: {
            minutes: '{count} minuto|{count} minuti',
            hours: '{count} ora|{count} ore',
            days: '{count} giorno|{count} giorni',
        },
        summary: {
            campaign: '“{name}” è al {percent}%.',
            aiOnly: 'Negli ultimi 7 giorni l’IA ha risposto da sola a {count} conversazione.|Negli ultimi 7 giorni l’IA ha risposto da sola a {count} conversazioni.',
            waiting: '{name} aspetta da {age}.',
        },
    },
    error: {
        title: 'Impossibile caricare questa pagina',
        body: 'Riprovi tra un momento. Se il problema persiste, contatti l’assistenza.',
        reference: '(riferimento {digest})',
    },
};
export default overview;

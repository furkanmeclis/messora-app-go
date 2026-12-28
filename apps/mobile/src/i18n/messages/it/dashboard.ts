import type { Messages } from '../en';

const dashboard: Messages['dashboard'] = {
    title: 'Panoramica',
    greeting: {
        morning: 'Buongiorno, {name}',
        afternoon: 'Buon pomeriggio, {name}',
        evening: 'Buonasera, {name}',
    },
    greetingPlain: {
        morning: 'Buongiorno',
        afternoon: 'Buon pomeriggio',
        evening: 'Buonasera',
    },
    heading: {
        waiting:
            '{greeting}. {count} cosa La aspetta|{greeting}. {count} cose La aspettano',
        calm: '{greeting}. Nulla La aspetta',
    },
    summary: {
        campaign: '“{name}” è al {percent}%.',
        aiOnly: 'Negli ultimi 7 giorni l’IA ha risposto da sola a {count} conversazione.|Negli ultimi 7 giorni l’IA ha risposto da sola a {count} conversazioni.',
        waiting: '{name} aspetta da {age}.',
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
    live: {
        connected: 'Aggiornato, in diretta',
        connecting: 'Connessione…',
        disconnected: 'Offline, aggiornamento ogni pochi secondi',
    },
    unavailable: 'Impossibile caricare la panoramica',
    nothingToShow:
        'Il Suo ruolo non ha attività da seguire. Chieda a un admin l’accesso a campagne o conversazioni.',
    protect: {
        title: 'Protegga il Suo account',
        body: 'Attivi la verifica in due passaggi: una password rubata non basterà.',
    },
    alerts: {
        failedJobs:
            '{count} job in background ha esaurito i tentativi.|{count} job in background hanno esaurito i tentativi.',
        accountStatus: {
            error: 'L’account WhatsApp ha un problema',
            disabled: 'L’account WhatsApp è disattivato',
            disconnected: 'WhatsApp è scollegato',
            active: 'L’account WhatsApp è attivo',
        },
        tokenExpires: 'Il token di accesso scade il {date}',
        budget: 'Il budget IA mensile è esaurito; le risposte IA sono in pausa.',
        accountCheck: 'Controlli l’account WhatsApp',
        failedJobsWhere: 'Li veda nel pannello web',
    },
    campaigns: {
        title: 'Campagne',
        all: 'Tutte le campagne',
        progress: '{percent}% · {done} di {total}',
        rate: '{rate}/s',
        eta: '{time} rimanenti',
        spam: '{count} messaggio con invio limitato da Meta (131048)|{count} messaggi con invio limitato da Meta (131048)',
        pause: 'Pausa',
        pausing: 'Messa in pausa…',
        paused: 'Campagna in pausa',
        scheduledFor: 'Inizia {at}',
        status: {
            draft: 'Bozza',
            scheduled: 'Programmata',
            preparing: 'In preparazione',
            running: 'In invio',
            paused: 'In pausa',
            paused_limit: 'In attesa del limite di messaggi',
            completed: 'Completata',
            cancelled: 'Annullata',
            failed: 'Non riuscita',
        },
        counts: {
            read: 'Letti',
            delivered: 'Consegnati',
            sent: 'Inviati',
            unknown: 'Sconosciuti',
            failed: 'Non riusciti',
            skipped: 'Saltati',
        },
    },
    shortcuts: 'Scorciatoie',
    units: { s: 's', m: 'min', h: 'h', d: 'g' },
    showAll: 'Mostra tutti ({count})',
    showFewer: 'Mostra meno',
    times: '{count} volte',
    news: 'Da Meta, ultimi 7 giorni',
    attention: {
        title: 'Da seguire',
        calm: 'È tutto a posto',
        calmBody: 'Problemi e clienti in attesa compaiono qui da soli.',
        awaiting:
            '{count} cliente aspetta una persona|{count} clienti aspettano una persona',
        failedRuns:
            '{count} esecuzione di automazione non riuscita nelle ultime 24 ore|{count} esecuzioni di automazione non riuscite nelle ultime 24 ore',
        unassigned:
            '{count} conversazione non è assegnata a nessuno|{count} conversazioni non sono assegnate a nessuno',
        longest: 'Attesa più lunga: {age}',
        campaignPaused: 'La campagna “{name}” è in pausa',
        campaignsFailed:
            '{count} campagna è fallita oggi|{count} campagne sono fallite oggi',
        setup: 'Completi la configurazione dello spazio di lavoro',
        setupWhere: 'Prosegua nel pannello web',
    },
};
export default dashboard;

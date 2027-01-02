import type { Messages } from '../en';

const mobileApp: Messages['mobileApp'] = {
    nav: {
        versions: 'Versioni',
        sourceMaps: 'Source map',
    },
    platform: { ios: 'iOS', android: 'Android' },
    versions: {
        title: 'Versioni dell’app',
        description:
            'La versione più recente negli store e la più vecchia ancora utilizzabile. Le app più vecchie mostrano una schermata di aggiornamento.',
        latest: 'Ultima versione',
        latestHint: 'Se l’app è più vecchia, suggerisce di aggiornare.',
        minimum: 'Versione minima',
        minimumHint:
            'Le app più vecchie devono essere aggiornate prima dell’uso. Vuoto: nessuna.',
        storeUrl: 'Link dello store',
        messageTr: 'Messaggio di aggiornamento (turco)',
        messageEn: 'Messaggio di aggiornamento (inglese)',
        messageHint: 'Facoltativo. Vuoto: il testo dell’app.',
        badVersion: 'Scrivi le versioni nel formato 1.0.1.',
        aboveLatest:
            'La versione minima è più recente dell’ultima versione. A ogni utente verrebbe chiesto un aggiornamento non ancora nello store.',
        impact: '{below} dispositivi attivi su {total} sono più vecchi e dovranno aggiornare.',
        impactUnknown:
            '{count} dispositivi non hanno ancora indicato la versione.',
        impactLoading: 'Conteggio dei dispositivi che dovrebbero aggiornare…',
        noVersion: 'sconosciuta',
        audited: 'Ogni modifica viene registrata nel registro di audit.',
        updatedAt: 'Ultima modifica {time}.',
        saved: 'Versioni dell’app salvate',
    },
    errors: {
        title: 'Errori dell’app',
        description:
            'Errori e arresti anomali segnalati dall’app mobile, raggruppati. I report sono conservati 90 giorni e non contengono messaggi o dati personali.',
        empty: 'Nessun errore segnalato.',
        search: 'Cerca errori',
        version: 'Versione',
        allPlatforms: 'Tutte le piattaforme',
        allKinds: 'Tutti i tipi',
        back: 'Errori dell’app',
        saved: 'Errore aggiornato',
        columns: {
            error: 'Errore',
            kind: 'Tipo',
            platforms: 'Piattaforma',
            versions: 'Versioni',
            count: 'Report',
            installs: 'Installazioni',
            lastSeen: 'Ultima volta',
            status: 'Stato',
        },
        kinds: {
            js_error: 'Errore JavaScript',
            js_fatal: 'Errore JavaScript fatale',
            native_crash: 'Arresto nativo',
            anr: 'Non risponde',
        },
        reasons: {
            background_exit:
                'Non è riuscita a chiudersi in background (terminata da iOS)',
        },
        detail: {
            firstSeen: 'Prima volta',
            lastSeen: 'Ultima volta',
            resolvedIn: 'Risolto in',
            regressionHint:
                'Si riapre da solo quando una versione più recente lo segnala.',
            versions: 'Versioni',
            version: 'Versione',
            reports: 'Ultimi report',
            occurredAt: 'Ora',
            reportPeriodEnd: 'Fine del periodo del report',
            reportPeriodHint:
                'iOS indica la fine del periodo del report, non il momento dell’arresto: è avvenuto prima. L’aggiornamento è quello che ha inviato il report.',
            update: 'Aggiornamento',
            device: 'Dispositivo',
            locale: 'Lingua',
            screen: 'Schermata',
            signedIn: 'Accesso effettuato',
            stack: 'Stack',
            symbolicated: 'Simbolizzato',
            notSymbolicated: 'Non simbolizzato',
            showRaw: 'Mostra come inviato',
            showSymbolicated: 'Mostra simbolizzato',
            showReadable: 'Mostra leggibile',
            crashedThreadEmpty:
                'iOS ha inviato senza frame il thread che si è arrestato, quindi questo report non mostra dove si trovava l’app. Gli altri thread erano solo in esecuzione in quel momento.',
            crashedThreadMissing:
                'Il report è stato tagliato prima del thread che si è arrestato. I thread qui sotto erano solo in esecuzione in quel momento.',
            breadcrumbs: 'Passi prima dell’errore',
            noBreadcrumbs: 'Nessun passo registrato.',
        },
    },
    sourceMaps: {
        title: 'Source map',
        description:
            'Le source map JavaScript delle build. Gli stack di errore di una versione con map mostrano i file e le righe dell’app.',
        token: 'Token di caricamento',
        tokenSet: 'Esiste un token che termina con {hint} (creato {time}).',
        tokenUnset: 'Nessun token. Creane uno per la pipeline di build (EAS).',
        shownOnce:
            'Copia il token ora: viene mostrato una sola volta. Salvalo come MESSORA_SOURCEMAP_TOKEN nei segreti di build.',
        create: 'Crea token',
        rotate: 'Crea un nuovo token',
        rotateTitle: 'Sostituire il token di caricamento?',
        rotateWarning:
            'Il token attuale smette subito di funzionare. Le build che lo usano devono ricevere quello nuovo.',
        rotated: 'Nuovo token di caricamento creato',
        howTo: 'Dopo ogni build o aggiornamento, carica la sua map:',
        uploaded: 'Map caricate',
        empty: 'Nessuna source map caricata.',
        build: 'Build',
        size: 'Dimensione',
        uploadedAt: 'Caricata',
    },
    prompt: {
        title: 'Scarica l’app Messora',
        body: 'Rispondi alle conversazioni e segui le campagne da iPhone e iPad.',
        cta: 'App Store',
        dismiss: 'Non ora',
    },
    menu: 'App mobile',
};

export default mobileApp;

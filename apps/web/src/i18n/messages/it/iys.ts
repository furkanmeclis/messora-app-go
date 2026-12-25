import type { Messages } from '../en';

const iys: Messages['iys'] = {
    notInstalled: {
        title: 'Installa prima l’estensione İYS',
        body: 'İYS è un’estensione gratuita del Market. Vale solo in Turchia e solo per i numeri di telefono dei clienti in Turchia (+90).',
        open: 'Apri İYS nel Market',
    },
    scope: 'I controlli İYS riguardano solo i modelli di marketing inviati a numeri turchi (+90). Altri paesi e messaggi di servizio non sono interessati.',
    requirement: {
        required:
            'La piattaforma richiede İYS o un consenso registrato per il marketing verso numeri +90.',
        exempt: 'La tua azienda è esentata dall’obbligo İYS.',
    },
    settings: {
        title: 'Connessione',
        description:
            'Il tuo integratore İYS, i codici İYS e del marchio e chi invia i messaggi.',
        provider: 'Integratore',
        providers: {
            iletimerkezi: 'İleti Merkezi',
            netgsm: 'NetGSM',
            direct: 'Accesso diretto a İYS',
        },
        providerHints: {
            iletimerkezi: 'Chiave API e hash del tuo account İleti Merkezi.',
            netgsm: 'Il tuo codice utente e password NetGSM; NetGSM comunica anche a Messora le modifiche del consenso.',
            direct: 'Il tuo utente API İYS (per aziende con accesso diretto).',
        },
        iysCode: 'Codice İYS',
        brandCode: 'Codice del marchio',
        credentials: 'Credenziali',
        credentialsSet:
            'Salvate (terminano con {hint}). Inserisci nuovi valori per sostituirle.',
        credentialsSetNoHint:
            'Salvate. Inserisci nuovi valori per sostituirle.',
        clearCredentials: 'Rimuovi le credenziali salvate',
        sender: 'Mittente',
        senderKinds: {
            company: 'Società',
            sole_trader: 'Ditta individuale',
        },
        tradeName: 'Ragione sociale',
        mersis: 'Numero MERSİS',
        soleTraderName: 'Nome del titolare',
        soleTraderId: 'Numero di identità del titolare (T.C.)',
        soleTraderIdSet: 'Salvato; inseriscilo di nuovo solo per cambiarlo.',
        recipientType: 'Destinatari',
        recipientTypes: {
            BIREYSEL: 'Privati (BİREYSEL)',
            TACIR: 'Imprese (TACİR)',
        },
        reportMode: 'Comunicazioni di opposizione a İYS',
        reportModes: {
            approval: 'Dopo la mia approvazione',
            automatic: 'Automaticamente',
            off: 'Non tramite Messora',
        },
        reportModeHints: {
            approval:
                'Ogni opposizione attende te; la scadenza è tre giorni lavorativi dopo l’opposizione.',
            automatic: 'Le opposizioni vengono inviate a İYS appena arrivano.',
            off: 'Comunichi tu le opposizioni; Messora ti avvisa comunque di ognuna.',
        },
        notify: 'Chi viene avvisato',
        notifyHint: 'Nessuno scelto: proprietari e amministratori.',
        saved: 'Impostazioni İYS salvate',
        test: 'Prova la connessione',
        testOk: 'La connessione funziona.',
        testFailed: 'La connessione non ha funzionato: {message}',
        verified: 'Verificata il {date}',
        notVerified: 'Non ancora provata',
        webhook: 'Indirizzo per NetGSM',
        webhookHint:
            'Fornisci questo indirizzo a NetGSM per le modifiche del consenso İYS. Tienilo riservato.',
        copy: 'Copia',
        copied: 'Copiato',
        keywords: 'Parole di opposizione',
        keywordsBody:
            'I clienti interrompono il marketing con le tue parole di stop (Impostazioni › Consenso e disiscrizione). Aggiungi frasi turche come «istemiyorum» perché i clienti turchi siano capiti.',
        addPhrases: 'Aggiungi le frasi turche suggerite',
        phrasesAdded: 'Frasi aggiunte alle parole di stop',
        openConsent: 'Apri le impostazioni del consenso',
        testErrors: {
            not_configured:
                'scelga prima il Suo integratore İYS, inserisca le credenziali e salvi.',
            auth: 'l’integratore ha rifiutato le credenziali, l’accesso API è disattivato o il marchio İYS non è attivo.',
            rate_limited:
                'l’integratore segnala troppe richieste; riprovi tra un minuto.',
            invalid:
                'l’integratore ha rifiutato la richiesta; controlli il codice İYS e il codice del marchio.',
            other: 'l’integratore non è raggiungibile; riprovi più tardi.',
        },
    },
    field: {
        api_key: 'Chiave API',
        api_hash: 'Hash API',
        user_code: 'Codice utente',
        password: 'Password',
        username: 'Nome utente',
        sandbox: 'Ambiente di test (sì/no)',
    },
    reports: {
        title: 'Comunicazioni di opposizione',
        description:
            'Opposizioni WhatsApp di numeri turchi, da comunicare a İYS entro tre giorni lavorativi.',
        empty: 'Ancora nessuna comunicazione.',
        all: 'Tutte',
        columns: {
            phone: 'Numero',
            consentAt: 'Opposizione',
            source: 'Origine',
            due: 'Scadenza',
            state: 'Stato',
        },
        states: {
            awaiting_approval: 'In attesa di approvazione',
            queued: 'In coda',
            sent: 'Inviata',
            failed: 'Non riuscita',
            cancelled: 'Annullata',
        },
        sources: {
            keyword: 'Parola chiave',
            manual: 'Modificato da un membro',
            import: 'Importazione',
            api: 'API',
            automation: 'Automazione',
            meta_user_preferences: 'Interrotto in WhatsApp',
        },
        approve: 'Invia a İYS',
        approved: 'Messa in coda per İYS',
        cancel: 'Non inviare',
        cancelTitle: 'Non comunicare questa opposizione?',
        cancelBody:
            'Indica il motivo. Viene conservato nel registro di controllo.',
        cancelReason: 'Motivo',
        cancelled: 'Comunicazione annullata',
        overdue: 'Scaduta',
        attempts: '{n} tentativi; ultimo errore: {error}',
        more: 'Mostra altro',
    },
    templates: {
        title: 'Controllo dei modelli di marketing',
        description:
            'Solo suggerimenti: cosa sembra mancare a ogni modello di marketing per İYS. Nulla viene bloccato.',
        empty: 'Nessun modello di marketing.',
        ok: 'Non sembra mancare nulla',
        findings: {
            missing_trade_name: 'La ragione sociale non compare',
            missing_mersis: 'Il numero MERSİS non compare',
            missing_opt_out:
                'Nessun modo per disiscriversi (es. «Rispondi RET per interrompere»)',
            missing_contact:
                'Nessun telefono, indirizzo o link per contattarti',
        },
    },
    evidence: {
        title: 'Prove di consenso',
        description:
            'Un CSV dei numeri turchi il cui consenso, stato İYS o comunicazione è cambiato nel periodo (al massimo 366 giorni). Le credenziali non sono mai incluse.',
        from: 'Dal',
        to: 'Al',
        download: 'Scarica CSV',
    },
    preflight: {
        title: 'İYS (numeri turchi)',
        inScope:
            '{n} numeri turchi (+90) ricevono questo modello di marketing.',
        unconsented:
            '{n} di questi non hanno un consenso marketing registrato.',
        checked:
            'İYS: {ret} rifiuti (saltati), {unknown} senza registrazione (inviati con avviso), {unavailable} verificati all’avvio della campagna.',
        consentedOnly: 'Invia solo a chi ha dato il consenso',
        consentedOnlyHint:
            '{n} numeri turchi senza consenso registrato vengono saltati. Altrimenti lo ricevono anche loro.',
        gateNeeded:
            'L’avvio si ferma qui finché non scegli: installare İYS o inviare solo a chi ha dato il consenso.',
        choose: 'Scegli',
        suggested:
            'Il tuo pubblico ha numeri turchi. L’estensione gratuita İYS li verifica con İYS prima dell’invio.',
        findings: 'Al modello sembra mancare:',
    },
    gate: {
        later: 'Non ora',
        consentedOnlySet:
            'Solo chi ha dato il consenso riceverà questa campagna. Avviala di nuovo.',
    },
    recommend: {
        title: 'Clienti in Turchia? Installa İYS (gratis)',
        body: 'I tuoi contatti includono numeri turchi (+90). L’estensione İYS verifica il consenso marketing con İYS e comunica le opposizioni. Vale solo in Turchia.',
        open: 'Apri İYS nel Market',
    },
    openSettings: 'Apri le impostazioni İYS',
};
export default iys;

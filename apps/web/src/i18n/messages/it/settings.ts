import type { Messages } from '../en';

const settings: Messages['settings'] = {
    title: 'Impostazioni',
    description: 'Configurazione dell’intero spazio di lavoro.',
    tabs: {
        general: 'Generali',
        email: 'E-mail',
        security: 'Sicurezza',
        webhooks: 'Webhook',
        metaRates: 'Tariffario Meta',
    },
    metaRates: {
        managedByPlatform:
            'Messora mantiene aggiornato il tariffario di Meta per ogni spazio di lavoro; i costi dei messaggi vengono calcolati su questa base.',
        title: 'Tariffario Meta',
        description:
            'Meta pubblica i prezzi per messaggio solo come tariffario, non tramite API. Lo importi qui affinché ogni messaggio a pagamento sia prezzato nella valuta del Suo account; i totali giornalieri di Meta vengono recuperati separatamente per confronto.',
        descriptionReadOnly:
            'Meta pubblica i prezzi per messaggio solo come tariffario, non tramite API. Ogni messaggio a pagamento viene prezzato su questa base nella valuta del Suo account; i totali giornalieri di Meta vengono recuperati separatamente per confronto.',
        hint: 'File CSV, al massimo 2 MB. Le righe sostituiscono quelle precedenti con stessa valuta, mercato, categoria, fascia e data.',
        format: 'Formato del file',
        formatHelp:
            'Colonne: market, countries (codici ISO separati da spazi o ;), category (marketing, utility, authentication, authentication-international, service), price, currency, effective_from (AAAA-MM-GG), facoltativamente tier_lower e tier_upper (numero del messaggio nel mese) e source. Copi i prezzi dal tariffario pubblicato da Meta; i valori qui sotto sono segnaposto.',
        imported: '{rates} tariffe importate per {markets} paesi.',
        importFailed: 'Il tariffario non è stato importato.',
        empty: 'Ancora nessuna tariffa. Finché non viene importato un tariffario, i costi dei messaggi non vengono calcolati.',
        market: 'Mercato',
        category: 'Categoria',
        price: 'Prezzo per messaggio',
        tier: 'Fascia mensile',
        validity: 'Validità',
        since: 'dal {from}',
        between: '{from} – {to}',
        importedAt: 'Importato',
    },
    logo: {
        title: 'Logo',
        hint: 'PNG, JPEG, WebP o SVG, fino a 2 MB. Mostrato nella barra laterale e nella pagina di accesso.',
        uploaded: 'Logo aggiornato',
        removed: 'Logo rimosso',
        remove: 'Rimuovi logo',
    },
    region: {
        title: 'Regione dell’azienda',
        description:
            'Il Paese in cui è registrata la Sua azienda. Determina valuta e imposta delle Sue fatture; lingua e fuso orario del team restano separati.',
        country: 'Paese',
        billingTry:
            'Fatturazione: lire turche con {tax}, con carta tramite PayTR o con bonifico.',
        billingUsd: 'Fatturazione: dollari statunitensi.',
        locked: 'La Sua azienda ha documenti di fatturazione, quindi la regione non può più essere modificata qui.',
        contactSupport: 'Contatti il supporto Messora',
        changeNote:
            'Le nuove fatture proforma usano valuta e imposta della nuova regione.',
        saved: 'Regione dell’azienda salvata.',
    },
    general: {
        organization: 'Organizzazione',
        organizationName: 'Nome dell’organizzazione',
        organizationHint:
            'Mostrato nel pannello, nelle e-mail e nella pagina di accesso.',
        readReceipts: 'Conferme di lettura e indicatore di scrittura',
        readReceiptsHint:
            'Avvisa i clienti WhatsApp che i loro messaggi sono stati letti (spunte blu) e che un operatore sta scrivendo, appena qualcuno apre o risponde alla conversazione.',
        regional: 'Lingua e area geografica',
        regionalHint:
            'Valori predefiniti per i nuovi utenti; ognuno può scegliere i propri nel profilo.',
        defaultLocale: 'Lingua predefinita',
        defaultTimezone: 'Fuso orario predefinito',
        dateFormat: 'Formato data',
        timeFormat: 'Formato ora',
        timeFormats: { '24h': '24 ore (14:30)', '12h': '12 ore (2:30 PM)' },
        example: 'Esempio: {value}',
        saved: 'Impostazioni salvate',
    },
    security: {
        twoFactor: 'Autenticazione a due fattori',
        twoFactorHint:
            'I ruoli selezionati qui devono configurare un’app di autenticazione prima di poter usare il pannello. Per impostazione predefinita non è obbligatoria per nessuno.',
        requiredFor: 'Obbligatoria per',
        noneRequired: 'Non obbligatoria per nessun ruolo',
        sessions: 'Sessioni',
        idleHours: 'Disconnetti dopo inattività (ore)',
        lifetimeDays: 'Durata massima della sessione (giorni)',
        roles: {
            owner: 'Proprietario',
            admin: 'Admin',
            manager: 'Manager',
            agent: 'Agente',
        },
    },
    email: {
        title: 'E-mail in uscita',
        description:
            'Usata per inviti, reimpostazione delle password ed e-mail delle automazioni. Senza di essa, i link di invito vengono mostrati nel pannello da copiare.',
        managedByEnv:
            'L’e-mail è configurata con le variabili d’ambiente SMTP_* sul server. Rimuova SMTP_HOST per gestirla qui.',
        enabled: 'E-mail attiva',
        disabled: 'E-mail disattiva',
        host: 'Server SMTP',
        hostPlaceholder: 'smtp.example.com',
        port: 'Porta',
        portHint:
            'Lasci vuoto per usare la porta predefinita della modalità di sicurezza.',
        security: 'Sicurezza',
        tls: {
            starttls: 'STARTTLS (porta 587)',
            tls: 'TLS (porta 465)',
            none: 'Nessuna (solo server di test locali)',
        },
        username: 'Nome utente',
        password: 'Password',
        passwordKeep: 'Memorizzata: lasci vuoto per mantenerla',
        from: 'Mittente',
        fromPlaceholder: 'Acme <no-reply@acme.com>',
        test: 'Invia un’e-mail di prova',
        testTo: 'Invia la prova a',
        testSent: 'E-mail di prova inviata a {to}',
        turnOff: 'Disattiva e-mail',
        saved: 'Impostazioni e-mail salvate',
    },
    quietHours: {
        title: 'Ore di silenzio',
        description:
            'I messaggi di campagne e automazioni che cadono nella finestra attendono che finisca.',
        enabled:
            'Trattieni i messaggi di campagne e automazioni durante le ore di silenzio',
        start: 'Inizio',
        end: 'Fine',
        overnight: 'Termina il giorno successivo.',
        days: 'Giorni',
        daysHint:
            'I giorni in cui inizia una finestra: 22:00–08:00 di venerdì termina sabato mattina.',
        timeZone: 'Fuso orario',
        timeZoneHint:
            'Le ore di silenzio seguono il fuso orario dello spazio di lavoro.',
        changeTimeZone: 'Modifica in Lingua e ora',
        status: {
            off: 'Disattivate',
            active: 'Silenzio attivo fino alle {end}',
            next: 'Prossima finestra: {start} – {end}',
            none: 'Nessuna finestra nella prossima settimana',
        },
        whatWaits: 'Cosa resta in attesa',
        affected:
            'Una campagna in corso si mette in pausa e riprende da sola al termine della finestra. Il passaggio di invio di un’automazione viene spostato alla fine della finestra.',
        notAffected:
            'Non interessati: risposte dalla posta in arrivo, risposte dell’IA nelle conversazioni, conferme di consenso e messaggi inviati tramite API.',
        saved: 'Ore di silenzio salvate',
    },
};
export default settings;

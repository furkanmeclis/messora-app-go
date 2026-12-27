import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub, Google and Apple. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Usa una passkey',
        signingIn: 'Accesso in corso…',
        or: 'oppure',
        unsupported: 'Questo browser non supporta le passkey.',
        cancelled: 'La richiesta della passkey è stata chiusa. Riprovi.',
        failed: 'Impossibile verificare questa passkey. Riprovi oppure usi la password.',
    },
    oauth: {
        continueWith: 'Continua con {provider}',
        signupWith: 'Registrati con {provider}',
        appleContinue: 'Continua con Apple',
        appleSignup: 'Iscriviti con Apple',
        moveOn: 'Continua',
        errors: {
            OAUTH_PROVIDER_DISABLED:
                'Questo metodo di accesso non è disponibile.',
            OAUTH_STATE_INVALID:
                'Il tentativo di accesso è scaduto o è già stato usato. Ricominci.',
            OAUTH_FAILED: 'Il provider non ha confermato l’accesso. Riprovi.',
            OAUTH_EMAIL_UNVERIFIED:
                'Il Suo account presso il provider non ha un indirizzo e-mail verificato. Lo verifichi prima presso il provider.',
            OAUTH_NO_ACCOUNT:
                'Non esiste un account Messora per questo indirizzo. Acceda con la password o richieda un invito.',
            OAUTH_RELAY_NO_ACCOUNT:
                'Apple nasconde il Suo indirizzo e-mail, quindi Messora non può trovare l’account o l’invito a cui appartiene. Acceda con l’indirizzo a cui è stato inviato l’invito, poi colleghi Apple in Account → Sicurezza.',
            OAUTH_ACCOUNT_UNVERIFIED:
                'Confermi prima il Suo indirizzo e-mail Messora, poi colleghi questo account.',
            OAUTH_IDENTITY_TAKEN:
                'Questo account è già collegato a un altro account Messora.',
            OAUTH_ALREADY_LINKED:
                'Un account di questo provider è già collegato. Lo scolleghi prima.',
            INVALID_CREDENTIALS:
                'Il Suo account non ha accesso a questo spazio di lavoro.',
            denied: 'L’accesso è stato annullato presso il provider.',
            generic: 'L’accesso non è riuscito. Riprovi.',
        },
        signupNotice:
            '{provider} ha confermato {email}. Scelga una password e indichi il nome della Sua azienda per completare.',
        relayNotice:
            'Apple nasconde il Suo indirizzo: i messaggi inviati a questo Le vengono inoltrati. Se ha già un account o un invito a un altro indirizzo, acceda con quello e colleghi Apple in Account → Sicurezza.',
    },
    offer: {
        title: 'La prossima volta senza password',
        body: 'Aggiunga una passkey su questo dispositivo: bastano l’impronta, il volto o il PIN del dispositivo, senza password né codice.',
        add: 'Aggiungi una passkey',
        later: 'Non ora',
    },
    passkeys: {
        title: 'Passkey',
        description:
            'Acceda con impronta digitale, volto o PIN del dispositivo, senza password né codice. Una passkey vale come autenticazione a due fattori.',
        add: 'Aggiungi una passkey',
        name: 'Nome del dispositivo',
        namePlaceholder: 'es. MacBook, iPhone',
        save: 'Salva',
        none: 'Ancora nessuna passkey.',
        created: 'Aggiunta il {date}',
        lastUsed: 'Ultimo utilizzo {date}',
        neverUsed: 'Non ancora usata',
        synced: 'Sincronizzata',
        rename: 'Rinomina',
        remove: 'Rimuovi',
        removeTitle: 'Rimuovere questa passkey?',
        removeBody: 'Non potrà più accedere con questa passkey.',
        added: 'Passkey aggiunta.',
        renamed: 'Passkey rinominata.',
        removed: 'Passkey rimossa.',
        unavailable:
            'Le passkey funzionano sugli indirizzi Messora (app.{base} e il sottodominio della Sua azienda), non sui domini personalizzati.',
        unsupported: 'Questo browser non può creare passkey.',
        totpCode: 'Codice di autenticazione',
        totpHint:
            'Confermi con un codice della Sua app di autenticazione per aggiungere o rimuovere una passkey.',
        addHint: 'Dopo il codice, il browser chiede impronta, volto o PIN.',
        addedBody:
            'La prossima volta potrà accedere con “{name}”, senza password né codice.',
        removedBody: '“{name}” non può più essere usata per accedere.',
        cancelled: 'La finestra del browser è stata chiusa o è scaduta.',
    },
    linked: {
        title: 'Account collegati',
        description:
            'Acceda con GitHub, Google o Apple. Il collegamento e lo scollegamento richiedono una nuova conferma.',
        link: 'Collega',
        unlink: 'Scollega',
        unlinkTitle: 'Scollegare {provider}?',
        unlinkBody:
            'Non potrà più accedere con questo account. La Sua password continua a funzionare.',
        linkedAs: 'Collegato come {email}',
        relay: 'Apple nasconde il Suo indirizzo e Le inoltra i messaggi inviati a questo.',
        relayOff:
            'Ha disattivato presso Apple l’inoltro per questo indirizzo: i messaggi inviati qui non Le arrivano.',
        notLinked: 'Non collegato',
        linkedDone: 'Account {provider} collegato.',
        unlinked: 'Account {provider} scollegato.',
    },
    admin: {
        nav: 'Metodi di accesso',
        accountNav: 'Il mio account',
        title: 'Metodi di accesso',
        description:
            'Accesso con GitHub, Google e Apple per gli utenti delle aziende. Ogni metodo resta disattivato finché non ne aggiunge i dati e lo attiva.',
        allowSignup: 'Consenti la registrazione con GitHub, Google o Apple',
        allowSignupHint:
            'Una persona senza account può avviare la registrazione con un provider (viene usato il suo indirizzo verificato).',
        emailCode: 'Codice via e-mail sui nuovi dispositivi',
        emailCodeHint:
            'Chi non usa l’autenticazione a due fattori inserisce, dopo la password, un codice ricevuto per e-mail su un dispositivo non riconosciuto. Invii un’e-mail di prova dalle impostazioni della piattaforma prima di attivarlo.',
        mailMissing:
            'Il mittente e-mail della piattaforma non è configurato, quindi non si può attivare.',
        olderApps: 'Consenti le versioni precedenti dell’app',
        olderAppsHint:
            'Le versioni precedenti alla {version} non conoscono il passaggio del codice e per ora accedono senza. Lo disattivi quando la {version} è negli store oppure imposti la versione minima dell’app a {version}.',
        olderOpen:
            'Versioni precedenti che ora possono accedere senza codice: {platforms}',
        olderClosed:
            'Ora nessuna versione precedente può accedere senza codice.',
        appPasskeys: 'Passkey nell’app mobile',
        appPasskeysHint:
            'All’attivazione il server controlla i due file di associazione sul dominio principale.',
        appPasskeysMissing:
            'Imposti prima gli identificativi dell’app sul server. Manca: {missing}',
        enabled: 'Attivo',
        clientId: 'Client ID',
        clientSecret: 'Client secret',
        secretSet: 'Salvato: ne inserisca uno nuovo per sostituirlo',
        secretUnset: 'Non impostato',
        callbackUrl: 'URL di callback',
        callbackHint:
            'Registri questo URI di reindirizzamento presso il provider.',
        mobileTitle: 'App mobile',
        mobileHint:
            'I client ID OAuth dell’app Messora (Google Cloud → Credenziali, tipo Android o iOS). Separi più valori con virgole. Senza un client ID, l’app non offre l’accesso con Google.',
        androidClientIds: 'Client ID Android',
        iosClientIds: 'Client ID iOS',
        saved: 'Impostazioni di accesso salvate.',
        save: 'Salva',
        clearSecret: 'Rimuovi secret',
        apple: {
            keySet: 'Chiave privata salvata: ne incolli una nuova per sostituirla',
            keyUnset: 'Chiave privata non impostata',
            servicesId: 'Services ID',
            teamId: 'Team ID',
            keyId: 'Key ID',
            key: 'Chiave privata (.p8)',
            keyHint:
                'Incolli l’intero contenuto del file .p8. Apple lo fa scaricare una sola volta; Messora lo conserva cifrato e non lo mostra più.',
            returnUrl: 'Return URL',
            returnUrlHint:
                'Lo registri nel Services ID, con {domain} come dominio.',
            notificationUrl: 'Indirizzo per le notifiche',
            notificationHint:
                'Lo registri nell’App ID principale (Server-to-Server Notification Endpoint). Apple vi segnala quando una persona interrompe il collegamento.',
            bundleId: 'Bundle ID iOS',
            bundleHint:
                'Senza, l’app iOS non offre l’accesso con Apple e, per le regole dell’App Store, nemmeno quello con Google.',
            test: 'Verifica la chiave',
            notSigned:
                'La chiave salvata non può firmare. Incolli di nuovo il file .p8.',
            removeKey: 'Rimuovi la chiave',
            check: {
                accepted: 'Apple accetta la chiave per {id}.',
                refused:
                    'Apple rifiuta la chiave per {id}. Controlli gli identificativi e che la chiave sia abilitata a «Sign in with Apple» per questa app.',
                unknown: 'Apple non ha risposto per {id}. Riprovi più tardi.',
            },
        },
        accountTitle: 'Il mio account',
        accountDescription:
            'I suoi dati, l’aspetto del pannello e come accede qui.',
        accountProfile: 'I miei dati',
        accountName: 'Nome',
        accountEmail: 'E-mail',
        accountMfa: 'Verifica in due passaggi',
        accountSessionEnds: 'Fine di questa sessione',
        accountAppearance: 'Lingua e aspetto',
        accountAppearanceHint:
            'Si applica appena scelto, solo in questo browser.',
    },
};
export default signin;

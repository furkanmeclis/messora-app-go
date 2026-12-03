import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub / Google. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Usa una passkey',
        or: 'oppure',
        unsupported: 'Questo browser non supporta le passkey.',
        cancelled: 'La richiesta della passkey è stata chiusa. Riprovi.',
        failed: 'Impossibile verificare questa passkey. Riprovi oppure usi la password.',
    },
    oauth: {
        continueWith: 'Continua con {provider}',
        signupWith: 'Registrati con {provider}',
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
    },
    linked: {
        title: 'Account collegati',
        description:
            'Acceda con GitHub o Google. Il collegamento e lo scollegamento richiedono una nuova conferma.',
        link: 'Collega',
        unlink: 'Scollega',
        unlinkTitle: 'Scollegare {provider}?',
        unlinkBody:
            'Non potrà più accedere con questo account. La Sua password continua a funzionare.',
        linkedAs: 'Collegato come {email}',
        notLinked: 'Non collegato',
        linkedDone: 'Account {provider} collegato.',
        unlinked: 'Account {provider} scollegato.',
    },
    admin: {
        nav: 'Metodi di accesso',
        accountNav: 'La mia sicurezza',
        title: 'Metodi di accesso',
        description:
            'Accesso con GitHub e Google per gli utenti delle aziende. Entrambi restano disattivati finché non aggiunge il client e li attiva.',
        allowSignup: 'Consenti la registrazione con GitHub o Google',
        allowSignupHint:
            'Una persona senza account può avviare la registrazione con un provider (viene usato il suo indirizzo verificato).',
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
        accountTitle: 'La mia sicurezza',
        accountDescription:
            'Passkey per il pannello di amministrazione. L’autenticazione a due fattori resta attiva come metodo di recupero.',
    },
};
export default signin;

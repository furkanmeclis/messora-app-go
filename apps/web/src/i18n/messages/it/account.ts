import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Profilo',
        description: 'Come La vede il Suo team.',
        personalDetails: 'Dati personali',
        signedInAs: 'Accesso effettuato come {email} ({role}).',
        name: 'Nome',
        timezone: 'Fuso orario',
        language: 'Lingua',
        saved: 'Profilo salvato.',
        email: 'Indirizzo e-mail',
        emailHint: 'Il Suo indirizzo di accesso in ogni spazio di lavoro.',
        regional: 'Lingua e area geografica',
        regionalHint:
            'Date e orari in tutto il pannello seguono queste impostazioni.',
        localTime: 'Il Suo orario locale: {time}',
        country: 'La Sua regione',
        countryPlaceholder: 'Scelga un Paese',
        countryHint:
            'Suggerisce lingua e fuso orario e determina quali note legali vede. La fatturazione segue la regione dell’azienda.',
        useRegionDefaults: 'Usare anche {language} e l’ora di {timezone}?',
        useRegionDefaultsAction: 'Usa',
        memberSince: 'Membro dal {date}',
        lastSignIn: 'Ultimo accesso {date}',
        twoFactorOn: 'Due fattori attiva',
        twoFactorOff: 'Due fattori disattiva',
        overview: 'Il Suo account',
        permissions: '1 permesso|{count} permessi',
        quickLinks: 'Scorciatoie',
        changePassword: 'Cambia password',
        manageTwoFactor: 'Autenticazione a due fattori',
        manageSessions: 'Dispositivi connessi',
        personalTheme: 'Il Suo schema di colori',
        personalThemeHint: 'Solo per Lei, su questo dispositivo.',
        keyboardHint:
            'Premere ? in qualsiasi punto per vedere le scorciatoie da tastiera.',
    },
    emailChange: {
        open: 'Cambia indirizzo e-mail',
        title: 'Cambi il Suo indirizzo e-mail',
        description:
            'Accede con {current} in ogni spazio di lavoro. Inviamo un link di conferma al nuovo indirizzo; la modifica diventa effettiva quando lo apre.',
        newEmail: 'Nuovo indirizzo e-mail',
        submit: 'Invia link di conferma',
        sent: 'Controlli {email}: apra il link per confermare la modifica.',
    },
    security: {
        title: 'Sicurezza',
        description:
            'Password, autenticazione a due fattori e sessioni attive.',
        mfaRequiredTitle: 'L’autenticazione a due fattori è obbligatoria',
        mfaRequiredBody:
            'Il Suo ruolo richiede un’app di autenticazione. La configuri qui sotto per continuare nel pannello.',
        score: 'Protezione dell’account',
        scoreLevels: {
            strong: 'Forte',
            fair: 'Discreta',
            weak: 'Richiede attenzione',
        },
        checks: {
            twoFactor: 'L’autenticazione a due fattori è attiva',
            twoFactorOff: 'Attivi l’autenticazione a due fattori',
            recovery: 'Sono disponibili codici di recupero',
            sessions: 'È connesso solo questo dispositivo',
            sessionsMany: '{count} dispositivi sono connessi',
        },
    },
    password: {
        title: 'Password',
        description:
            'Cambiandola verrà disconnesso da tutti gli altri dispositivi.',
        current: 'Password attuale',
        new: 'Nuova password',
        newHint: 'Almeno 12 caratteri.',
        show: 'Mostra password',
        hide: 'Nascondi password',
        strength: {
            weak: 'Debole',
            fair: 'Discreta',
            good: 'Buona',
            strong: 'Forte',
        },
        submit: 'Cambia password',
        changed: 'Password cambiata. Le altre sessioni sono state disconnesse.',
    },
    sessions: {
        title: 'Dispositivi e sessioni',
        description:
            'L’app mobile Messora su telefoni e tablet e i browser connessi al Suo account.',
        browsers: 'Browser',
        thisDevice: 'Questo dispositivo',
        unknownAddress: 'Indirizzo sconosciuto',
        lastActive: '{ip} · ultima attività {time}',
        signOut: 'Esci',
        signOutOthers: 'Disconnetti tutte le altre sessioni',
        unknownDevice: 'Dispositivo sconosciuto',
        browser: 'Browser',
        browserOn: '{browser} su {os}',
        ended: 'Sessione terminata.',
        othersEnded: 'Tutte le altre sessioni sono state disconnesse.',
    },
    devices: {
        title: 'App mobile',
        app: 'App Messora {version}',
        platform: {
            android: 'Android',
            ios: 'iOS',
        },
        unnamed: 'Telefono o tablet',
        push: 'Notifiche attive',
        lastActive: 'Ultima attività {time}',
        signOut: 'Disconnetti',
        confirmTitle: 'Disconnettere {name}?',
        confirmBody:
            'L’app su questo dispositivo viene disconnessa subito e non riceve più notifiche. Per accedere di nuovo servirà la Sua password.',
        ended: 'Il dispositivo è stato disconnesso.',
    },
    twoFactor: {
        title: 'Autenticazione a due fattori',
        description:
            'All’accesso viene chiesto anche un codice da un’app di autenticazione come 1Password, Google Authenticator o Aegis.',
        on: 'Attiva',
        off: 'Disattiva',
        qrAlt: 'Codice QR per la Sua app di autenticazione',
        scan: 'Scansioni il codice QR oppure inserisca manualmente questa chiave:',
        code: 'Codice dell’app',
        turnOn: 'Attiva',
        turnOff: 'Disattiva',
        setUpNow: 'Configura ora',
        newCodes: 'Nuovi codici di recupero',
        turnedOff: 'L’autenticazione a due fattori è stata disattivata.',
        recoveryIntro:
            'Conservi questi codici di recupero in un luogo sicuro. Ciascuno funziona una sola volta se perde il telefono.',
        recoveryWarning: 'Non verranno mostrati di nuovo.',
        recoveryCopied: 'Codici di recupero copiati',
        savedThem: 'Li ho salvati',
    },
    reauth: {
        title: 'Confermi la Sua identità',
        description:
            'Questa azione richiede una nuova conferma, valida per 10 minuti.',
        password: 'Password',
        code: '…oppure codice di autenticazione',
        confirm: 'Conferma',
    },
    deletion: {
        title: 'Elimina account',
        intro: 'Il Suo account viene eliminato {days} giorni dopo la richiesta. Fino ad allora, un nuovo accesso annulla l’eliminazione. Dopo non è più possibile tornare indietro.',
        cancelled:
            'Ha effettuato di nuovo l’accesso il {date}, quindi l’eliminazione del Suo account è stata annullata. L’account resta invariato.',
        whatSessions: 'Viene disconnesso subito da tutti i dispositivi.',
        whatErase:
            'Dopo {days} giorni vengono cancellati il Suo profilo, i metodi di accesso, le passkey, i dispositivi, le impostazioni delle notifiche e le chiavi API che ha creato.',
        whatWorkspaces:
            'Gli spazi di lavoro condivisi con un altro proprietario continuano senza di Lei. Per uno spazio di cui è l’unico proprietario, decide Lei: cederlo a un altro membro o eliminarlo con il Suo account.',
        whatKept:
            'Le fatture e gli altri documenti di fatturazione richiesti dalla legge vengono conservati senza i Suoi dati di contatto. I registri di audit mantengono solo un ID anonimo. I backup vengono sovrascritti entro {backupDays} giorni.',
        button: 'Elimina il mio account…',
        notAllowed:
            'Gli amministratori della piattaforma non possono eliminare il proprio account da qui. Chieda prima a un altro amministratore di rimuovere il Suo accesso da amministratore.',
        dialogTitle: 'Eliminare il Suo account?',
        dialogDescription:
            'Confermi con la password. Può annullare entro {days} giorni accedendo di nuovo.',
        workspaces: 'I Suoi spazi di lavoro',
        workspacesHint:
            'Decida cosa succede a ogni spazio di cui è l’unico proprietario.',
        actions: {
            leave: 'Esci',
            transfer: 'Cedi',
            delete: 'Elimina lo spazio',
        },
        actionHints: {
            leave: 'Lascia questo spazio, che continua con gli altri proprietari.',
            transfer:
                'Il membro scelto diventa subito proprietario. La modifica resta anche se annulla l’eliminazione.',
            delete: 'Eliminato con il Suo account: i numeri WhatsApp vengono scollegati, campagne e automazioni si fermano, l’abbonamento termina e i dati dello spazio vengono cancellati.',
        },
        newOwner: 'Nuovo proprietario',
        password: 'Password',
        code: 'Codice di autenticazione o di recupero',
        codeHint: 'Sul Suo account è attiva l’autenticazione a due fattori.',
        reason: 'Perché se ne va? (facoltativo)',
        confirm:
            'Comprendo che il mio account sarà eliminato definitivamente tra {days} giorni, a meno che non acceda di nuovo prima.',
        confirmWithWorkspaces:
            'Comprendo che il mio account e gli spazi {workspaces} saranno eliminati definitivamente tra {days} giorni, a meno che non acceda di nuovo prima.',
        submit: 'Elimina il mio account',
        wrongPassword: 'La password non è corretta.',
    },
};
export default account;

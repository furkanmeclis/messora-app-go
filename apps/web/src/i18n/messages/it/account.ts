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
};
export default account;

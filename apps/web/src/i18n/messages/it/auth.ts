import type { Messages } from '../en';

const auth: Messages['auth'] = {
    brokenLink:
        'Il link è incompleto o danneggiato. Apra il link completo dall’e-mail.',
    email: 'E-mail',
    password: 'Password',
    newPassword: 'Nuova password',
    yourName: 'Il Suo nome',
    passwordHint:
        'Almeno 12 caratteri. Eviti password comuni e il Suo indirizzo e-mail.',
    shell: {
        tagline: 'Parlare è la via più breve per vendere.',
        intro: 'Vendite, assistenza e campagne su WhatsApp, in un unico pannello. L’IA lavora accanto al Suo team e passa la conversazione quando non è sicura.',
        chatCustomer: 'Salve, avete gli stivali neri nella taglia 42?',
        chatReply: 'Sì! Ordini oggi e spediamo domani. Le invio il link?',
        aiChip: 'Risposta IA · 2 s',
        conversation: 'Esempio di conversazione WhatsApp',
        value1: 'Ogni chat, campagna e contatto in un unico posto',
        value2: 'Un’IA che risponde e passa la mano quando non è sicura',
        value3: 'Campagne attente al consenso con la Cloud API di WhatsApp',
        privacy: 'Privacy',
        terms: 'Termini',
        language: 'Lingua',
        legal: 'Note legali',
        home: 'Home di Messora',
    },
    passwordField: {
        show: 'Mostra password',
        hide: 'Nascondi password',
        capsLock: 'Il Bloc Maiusc è attivo.',
        strength: 'Sicurezza: {label}',
        weak: 'debole',
        fair: 'discreta',
        good: 'buona',
        strong: 'forte',
        tooShort: 'Ancora {count} carattere|Ancora {count} caratteri',
        tipWeak:
            'Aumenti la lunghezza: una breve frase è facile da ricordare e difficile da indovinare.',
        tipPersonal:
            'Contiene il Suo nome, l’e-mail o l’azienda, facili da indovinare. Aggiunga altre parole.',
        tipCommon: 'Contiene una parola molto comune. Aggiunga altre parole.',
        tipFair:
            'Quasi: qualche parola o simbolo in più la rende molto più difficile da indovinare.',
        tipGood: 'Buona. Più lunga è ancora meglio.',
        tipStrong: 'Ottima password.',
    },
    offline:
        'Nessuna connessione, non è stato inviato nulla. Controlli internet e riprovi.',
    validation: {
        required: 'Compili questo campo.',
        email: 'Inserisca un indirizzo e-mail valido, ad esempio nome@azienda.com.',
        passwordMin: 'Usi almeno 12 caratteri.',
        terms: 'Accetti i termini per continuare.',
        code: 'Inserisca il codice a 6 cifre.',
        summary:
            'Controlli {count} campo prima di continuare:|Controlli {count} campi prima di continuare:',
    },
    slug: {
        required: 'Scelga un indirizzo per il Suo pannello.',
        too_short: 'Usi almeno 3 caratteri.',
        too_long: 'Usi al massimo 30 caratteri.',
        invalid_chars: 'Usi solo lettere minuscole, numeri e trattini.',
        edge_hyphen: 'L’indirizzo non può iniziare o finire con un trattino.',
        double_hyphen: 'Usi solo trattini singoli.',
        reserved: 'Questo indirizzo è riservato. Ne provi un altro.',
        taken: 'Questo indirizzo è già in uso.',
        available: 'Disponibile.',
        checking: 'Verifica in corso…',
    },
    login: {
        title: 'Accedi',
        titleTenant: 'Accedi a {name}',
        description: 'Bentornato in Messora.',
        descriptionTenant: 'Bentornato. Acceda con la Sua e-mail di lavoro.',
        submit: 'Accedi',
        forgot: 'Password dimenticata?',
        remember: 'Mantieni l’accesso',
        passwordChanged:
            'La Sua password è stata modificata. Acceda con quella nuova.',
        accountDeleted:
            'L’eliminazione del Suo account è programmata ed è stato disconnesso ovunque. Acceda di nuovo prima della data indicata nell’e-mail per annullarla.',
        expired: 'Il tentativo di accesso è scaduto. Acceda di nuovo.',
        verified: 'Il Suo indirizzo e-mail è verificato. Ora può accedere.',
        noAccount: 'È nuovo su Messora?',
        signup: 'Crea un account',
        notVerifiedTitle: 'Confermi prima il Suo indirizzo e-mail',
        notVerifiedBody:
            'Apra il link che Le abbiamo inviato al momento della registrazione o ne richieda uno nuovo.',
        resetRequiredTitle: 'Scelga una nuova password',
        resetRequiredBody:
            'Per la Sua sicurezza è necessaria una nuova password. Le abbiamo inviato un link di reimpostazione; può anche richiederne uno ora.',
        resetRequiredLink: 'Reimposta la mia password',
    },
    verify: {
        title: 'Autenticazione a due fattori',
        description:
            'Inserisca il codice a 6 cifre della Sua app di autenticazione.',
        recoveryDescription:
            'Inserisca uno dei codici di recupero salvati quando ha attivato l’autenticazione a due fattori.',
        recoveryCode: 'Codice di recupero',
        authenticatorCode: 'Codice di autenticazione',
        digit: 'Cifra {n} di {total}',
        submit: 'Verifica',
        useApp: 'Usa invece l’app di autenticazione',
        useRecovery: 'Usa invece un codice di recupero',
        backToSignIn: 'Accedi con un altro account',
    },
    signup: {
        metaTitle: 'Crea un account',
        title: 'Inizia con Messora',
        description:
            '14 giorni gratis, nessuna carta richiesta. Il Suo pannello è pronto in un minuto.',
        name: 'Nome e cognome',
        email: 'E-mail di lavoro',
        emailHint: 'Qui Le invieremo un link di verifica.',
        password: 'Password',
        company: 'Nome dell’azienda',
        companyPlaceholder: 'es. Easy Trade',
        terms: 'Accetto i {terms} e l’{privacy}.',
        termsField: 'Termini di servizio',
        termsLink: 'termini di servizio',
        privacyLink: 'informativa sulla privacy',
        country: 'Paese dell’azienda',
        countryPlaceholder: 'Scelga un Paese',
        countryHint: 'Determina valuta e imposta delle Sue fatture.',
        countryBillingTry: 'Fatturazione in lire turche, IVA esclusa.',
        countryBillingUsd: 'Fatturazione in dollari statunitensi.',
        kvkkLink: 'Informativa KVKK (dati personali in Turchia)',
        submit: 'Crea account',
        haveAccount: 'Ha già un account?',
        signin: 'Accedi',
        soonTitle: 'Le registrazioni sono chiuse al momento',
        soonBody:
            'Al momento non è possibile creare nuovi spazi di lavoro. Ci scriva e configureremo il Suo per Lei.',
        soonContact: 'Contattaci',
        soonBack: 'Torna all’accesso',
    },
    verifyEmail: {
        sentMetaTitle: 'Controlli la Sua e-mail',
        sentTitle: 'Controlli la Sua e-mail',
        sentBody:
            'Abbiamo inviato un link di verifica a {email}. Lo apra per attivare il Suo account.',
        sentBodyGeneric:
            'Le abbiamo inviato un link di verifica. Lo apra per attivare il Suo account.',
        sentHint:
            'Può richiedere un minuto. Se non lo vede, controlli la cartella spam.',
        resend: 'Invia di nuovo il link',
        resendIn: 'Invia di nuovo tra {seconds} s',
        resent: 'Un nuovo link è in arrivo.',
        emailLabel: 'Indirizzo e-mail',
        wrongEmail: 'Indirizzo errato? Si registri di nuovo',
        metaTitle: 'Verifica e-mail',
        successTitle: 'La Sua e-mail è verificata',
        successBody:
            'Il Suo pannello {workspace} è pronto. Acceda per continuare.',
        successBodyGeneric: 'Il Suo account è pronto. Acceda per continuare.',
        continue: 'Continua all’accesso',
        expiredTitle: 'Questo link è scaduto',
        expiredBody:
            'I link di verifica sono validi per 24 ore. Ne richieda uno nuovo qui sotto.',
        invalidTitle: 'Questo link non funziona',
        invalidBody:
            'Potrebbe essere già stato usato o copiato in modo incompleto. Ne richieda uno nuovo qui sotto.',
        alreadyTitle: 'Già verificato',
        alreadyBody: 'Questo indirizzo è già verificato. Può accedere.',
    },
    invite: {
        metaTitle: 'Accetta invito',
        title: 'Unisciti a Messora',
        titleWorkspace: 'Unisciti a {workspace}',
        invitedAs: 'È stato invitato come {role}.',
        invitedBy: '{name} L’ha invitata',
        workspace: 'Spazio di lavoro',
        role: 'Ruolo',
        expires: 'Scade',
        accept: 'Accetti il Suo invito.',
        incomplete: 'Questo link di invito è incompleto.',
        invalidTitle: 'Questo invito non funziona',
        askAdmin: 'Chieda un nuovo invito a un amministratore.',
        submit: 'Unisciti',
        existingAccount:
            'Ha già un account Messora. Inserisca la relativa password per unirsi a questo spazio di lavoro.',
        submitExisting: 'Accedi e unisciti',
    },
    forgot: {
        metaTitle: 'Reimposta password',
        title: 'Reimposti la Sua password',
        description:
            'Le invieremo per e-mail un link per scegliere una nuova password.',
        submit: 'Invia link di reimpostazione',
        noEmail:
            'L’e-mail non è configurata su questa installazione. Chieda a un proprietario o a un amministratore di reimpostare il Suo accesso.',
        backToSignIn: 'Torna all’accesso',
        sent: 'Se esiste un account per questo indirizzo, abbiamo inviato un link per reimpostare la password. Controlli la Sua posta in arrivo.',
        sentTitle: 'Controlli la posta in arrivo',
        sentBody:
            'Se esiste un account per {email}, un link di reimpostazione è in arrivo. È valido per 30 minuti.',
        tryAgain: 'Usa un altro indirizzo',
    },
    reset: {
        title: 'Scelga una nuova password',
        description: 'Verrà disconnesso da tutti i dispositivi.',
        submit: 'Imposta nuova password',
        expiredTitle: 'Questo link di reimpostazione è scaduto',
        expiredBody:
            'I link di reimpostazione sono validi per un’ora e una sola volta. Ne richieda uno nuovo e usi l’e-mail più recente.',
        requestNew: 'Richiedi un nuovo link',
    },
    workspace: {
        metaTitle: 'Scegli uno spazio di lavoro',
        title: 'Scelga uno spazio di lavoro',
        description: 'È membro di più spazi di lavoro. Dove vuole andare?',
        current: 'Attuale',
        open: 'Apri {name}',
        role: 'Ruolo: {role}',
        unavailableTitle: 'Uno spazio di lavoro',
        unavailableBody:
            'È membro di un solo spazio di lavoro. Prosegua al Suo pannello.',
        continue: 'Continua al pannello',
        signOut: 'Esci',
    },
    suspended: {
        title: 'Questo spazio di lavoro è sospeso',
        body: 'Al momento non è possibile accedere. Contatti il supporto Messora o il proprietario dello spazio di lavoro.',
    },
    confirmEmail: {
        metaTitle: 'Confermi il nuovo indirizzo',
        title: 'Confermi il nuovo indirizzo e-mail',
        submit: 'Conferma indirizzo',
        successTitle: 'Il Suo indirizzo e-mail è stato modificato',
        successBody: 'Acceda di nuovo con il nuovo indirizzo.',
        invalidTitle: 'Questo link non funziona',
        invalidBody:
            'Potrebbe essere scaduto o già stato usato. Richieda di nuovo la modifica dal Suo profilo.',
        continue: 'Continua all’accesso',
    },
};
export default auth;

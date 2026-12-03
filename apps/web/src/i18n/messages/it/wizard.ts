import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: 'Configura {organization}',
    welcome: 'Benvenuto in Messora',
    welcomeBody:
        'Pochi passaggi e il Suo spazio di lavoro è pronto. Ogni passaggio si può saltare e modificare in seguito nelle Impostazioni.',
    start: 'Inizia',
    stepOf: 'Passaggio {current} di {total}',
    exit: 'Completa più tardi',
    saveAndContinue: 'Salva e continua',
    steps: {
        organization: 'Organizzazione',
        industry: 'Settore',
        language: 'Lingua',
        region: 'Data e ora',
        email: 'E-mail',
        whatsapp: 'WhatsApp',
        security: 'Sicurezza',
        team: 'Team',
    },
    industry: {
        title: 'Il Suo settore',
        body: 'Scelga il Suo settore: suggeriremo modelli di esempio, automazioni e consigli adatti.',
    },
    whatsappMethod: {
        techProvider: 'Connetti con Meta (consigliato)',
        techProviderHint:
            'Acceda con Facebook e scelga o crei il Suo account WhatsApp Business: nessun token da copiare.',
        ownApp: 'La mia app Meta',
        ownAppHint:
            'Usi l’app, l’utente di sistema e il token che ha configurato personalmente in Meta.',
        inProgress: 'È in corso una connessione con Meta: {name}.',
    },
    organization: {
        title: 'La Sua organizzazione',
        body: 'Il nome e il logo compaiono nel pannello e nella pagina di accesso.',
    },
    language: {
        title: 'Lingua',
        body: 'La lingua del pannello per Lei e quella predefinita per il Suo team.',
    },
    region: {
        title: 'Data e ora',
        body: 'Come vengono mostrate date e ore in tutto il pannello.',
    },
    email: {
        title: 'E-mail in uscita',
        body: 'Colleghi un server SMTP per inviare inviti e reimpostazioni della password.',
    },
    whatsapp: {
        title: 'Connetti WhatsApp',
        body: 'Aggiunga il Suo account WhatsApp Business da Meta. Servono il WABA ID e un token di accesso permanente.',
        connected: '{name} è connesso.',
        openChannels: 'Connetti un account',
        later: 'Può connettere account in qualsiasi momento da Canali.',
        name: 'Nome dell’account',
        namePlaceholder: 'Acme WhatsApp',
        wabaId: 'ID account WhatsApp Business',
        appId: 'ID app',
        accessToken: 'Token di accesso permanente',
        appSecret: 'Chiave segreta app',
        appSecretHint:
            'Verifica la firma di ogni webhook inviato dalla Sua app. Obbligatoria.',
        connect: 'Connetti',
        connecting: 'Connessione…',
        guide: 'Dove trovo questi dati?',
    },
    security: {
        title: 'Autenticazione a due fattori',
        body: 'Scelga quali ruoli devono proteggere l’accesso con un’app di autenticazione.',
        recommendation: 'Consigliata per proprietari e amministratori.',
    },
    team: {
        title: 'Invita il Suo team',
        body: 'Inviti le persone ora o più tardi da Utenti.',
        email: 'Indirizzo e-mail',
        role: 'Ruolo',
        addAnother: 'Aggiungi un’altra persona',
        invite: 'Invia inviti',
        invited: '{count} invito inviato|{count} inviti inviati',
        linkHint:
            'L’e-mail è disattivata: copi ogni link di invito e lo invii personalmente:',
        sentByEmail: 'Invito inviato per e-mail',
        failed: 'Non inviato',
        copyLink: 'Copia link',
    },
    done: {
        title: 'Tutto pronto',
        body: 'Il Suo spazio di lavoro è pronto. Ecco cosa fare ora:',
        next: {
            import: 'Importa i Suoi contatti',
            template: 'Sincronizza i modelli di messaggio',
            automation: 'Crea un’automazione di benvenuto',
            guide: 'Vedi i suggerimenti per il Suo settore',
        },
        open: 'Apri il pannello',
    },
};
export default wizard;

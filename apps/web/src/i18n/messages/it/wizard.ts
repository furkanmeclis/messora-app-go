import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: 'Configura {organization}',
    stepOf: 'Passaggio {current} di {total}',
    stepDone: 'completato',
    skip: 'Salta per ora',
    finish: 'Fine',
    exit: 'Completa più tardi',
    steps: {
        industry: 'Settore',
        email: 'E-mail',
        whatsapp: 'WhatsApp',
        team: 'Team',
    },
    industry: {
        title: 'Il Suo settore',
        bodyConnected:
            'Inviamo a Meta alcuni modelli di messaggio pronti per l’approvazione. Nessun cliente ne riceve uno finché non lo invia Lei. Nomi, luoghi e prodotti sono esempi.',
        body: 'Aggiungiamo alcuni modelli di messaggio già pronti. Nulla parte finché non lo invia Lei.',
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
    email: {
        title: 'E-mail in uscita',
        body: 'Colleghi un server SMTP per inviare inviti e reimpostazioni della password.',
    },
    whatsapp: {
        bodyMeta:
            'Acceda con Facebook, scelga il numero e inserisca il codice ricevuto. Bastano pochi minuti.',
        titleConnected: 'Il Suo numero WhatsApp è collegato',
        title: 'Colleghi il Suo numero WhatsApp',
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
    team: {
        title: 'Invita il Suo team',
        body: 'L’invito arriva per e-mail. Può anche terminare senza invitare nessuno adesso.',
        email: 'Indirizzo e-mail',
        role: 'Ruolo',
        addAnother: 'Aggiungi un’altra persona',
        invited: '{count} invito inviato|{count} inviti inviati',
        linkHint:
            'L’e-mail è disattivata: copi ogni link di invito e lo invii personalmente:',
        inviteAndFinish: 'Invita e termina',
        copyLink: 'Copia link',
    },
};
export default wizard;

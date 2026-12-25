import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: 'Configurer {organization}',
    stepOf: 'Étape {current} sur {total}',
    stepDone: 'terminé',
    skip: 'Passer pour l’instant',
    finish: 'Terminer',
    exit: 'Terminer plus tard',
    steps: {
        industry: 'Secteur',
        email: 'E-mail',
        whatsapp: 'WhatsApp',
        team: 'Équipe',
    },
    industry: {
        title: 'Votre secteur',
        bodyConnected:
            'Nous envoyons à Meta des modèles de message prêts à l’emploi pour validation. Aucun client n’en reçoit avant votre envoi. Les noms, lieux et produits y sont des exemples.',
        body: 'Nous ajoutons quelques modèles de message prêts à l’emploi. Rien ne part sans que vous l’envoyiez.',
    },
    whatsappMethod: {
        techProvider: 'Se connecter avec Meta (recommandé)',
        techProviderHint:
            'Connectez-vous avec Facebook et choisissez ou créez votre compte WhatsApp Business : aucun jeton à copier.',
        ownApp: 'Ma propre application Meta',
        ownAppHint:
            'Utilisez l’application, l’utilisateur système et le jeton que vous avez configurés vous-même dans Meta.',
        inProgress: 'Une connexion avec Meta est en cours : {name}.',
    },
    email: {
        title: 'E-mails sortants',
        body: 'Connectez un serveur SMTP pour envoyer les invitations et les réinitialisations de mot de passe.',
    },
    whatsapp: {
        bodyMeta:
            'Connectez-vous avec Facebook, choisissez votre numéro et saisissez le code reçu. Cela prend quelques minutes.',
        titleConnected: 'Votre numéro WhatsApp est connecté',
        title: 'Connectez votre numéro WhatsApp',
        body: 'Ajoutez votre compte WhatsApp Business depuis Meta. Vous avez besoin de l’ID WABA et d’un jeton d’accès permanent.',
        connected: '{name} est connecté.',
        openChannels: 'Connecter un compte',
        later: 'Vous pouvez connecter des comptes à tout moment depuis Canaux.',
        name: 'Nom du compte',
        namePlaceholder: 'Acme WhatsApp',
        wabaId: 'ID du compte WhatsApp Business',
        appId: 'ID de l’application',
        accessToken: 'Jeton d’accès permanent',
        appSecret: 'Clé secrète de l’application',
        appSecretHint:
            'Vérifie la signature de chaque webhook envoyé par votre application. Obligatoire.',
        connect: 'Connecter',
        connecting: 'Connexion…',
        guide: 'Où trouver ces informations ?',
    },
    team: {
        title: 'Invitez votre équipe',
        body: 'L’invitation part par e-mail. Vous pouvez aussi terminer sans inviter personne maintenant.',
        email: 'Adresse e-mail',
        role: 'Rôle',
        addAnother: 'Ajouter une autre personne',
        invited: '{count} invitation envoyée|{count} invitations envoyées',
        linkHint:
            'L’e-mail est désactivé : copiez chaque lien d’invitation et envoyez-le vous-même :',
        inviteAndFinish: 'Inviter et terminer',
        copyLink: 'Copier le lien',
    },
};
export default wizard;

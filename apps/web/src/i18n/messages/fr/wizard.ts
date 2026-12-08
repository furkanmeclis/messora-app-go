import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: 'Configurer {organization}',
    welcome: 'Bienvenue sur Messora',
    welcomeBody:
        'Quelques étapes et votre espace de travail est prêt. Chaque étape peut être ignorée et modifiée plus tard dans les Paramètres.',
    start: 'Commencer',
    stepOf: 'Étape {current} sur {total}',
    exit: 'Terminer plus tard',
    saveAndContinue: 'Enregistrer et continuer',
    steps: {
        organization: 'Organisation',
        industry: 'Secteur',
        language: 'Langue',
        region: 'Date et heure',
        email: 'E-mail',
        whatsapp: 'WhatsApp',
        security: 'Sécurité',
        team: 'Équipe',
    },
    industry: {
        title: 'Votre secteur',
        body: 'Choisissez votre secteur : nous vous suggérons des modèles, des automatisations et des conseils adaptés.',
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
    organization: {
        title: 'Votre organisation',
        body: 'Le nom et le logo apparaissent dans le panneau et sur la page de connexion.',
    },
    language: {
        title: 'Langue',
        body: 'La langue du panneau pour vous et celle par défaut pour votre équipe.',
    },
    region: {
        title: 'Date et heure',
        body: 'L’affichage des dates et des heures dans le panneau.',
    },
    email: {
        title: 'E-mails sortants',
        body: 'Connectez un serveur SMTP pour envoyer les invitations et les réinitialisations de mot de passe.',
    },
    whatsapp: {
        title: 'Connecter WhatsApp',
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
    security: {
        title: 'Authentification à deux facteurs',
        body: 'Choisissez les rôles qui doivent protéger leur connexion avec une application d’authentification.',
        recommendation:
            'Recommandé pour les propriétaires et les administrateurs.',
    },
    team: {
        title: 'Invitez votre équipe',
        body: 'Invitez des personnes maintenant ou plus tard depuis Utilisateurs.',
        email: 'Adresse e-mail',
        role: 'Rôle',
        addAnother: 'Ajouter une autre personne',
        invite: 'Envoyer les invitations',
        invited: '{count} invitation envoyée|{count} invitations envoyées',
        linkHint:
            'L’e-mail est désactivé : copiez chaque lien d’invitation et envoyez-le vous-même :',
        sentByEmail: 'Invitation envoyée par e-mail',
        failed: 'Non envoyée',
        copyLink: 'Copier le lien',
    },
    done: {
        title: 'Tout est prêt',
        body: 'Votre espace de travail est prêt. Voici les prochaines étapes :',
        next: {
            import: 'Importer vos contacts',
            template: 'Synchroniser vos modèles de message',
            automation: 'Créer une automatisation de bienvenue',
            guide: 'Voir les suggestions pour votre secteur',
        },
        open: 'Ouvrir le panneau',
    },
};
export default wizard;

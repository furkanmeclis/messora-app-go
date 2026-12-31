import type { Messages } from '../en';

const clickfix: Messages['clickfix'] = {
<<<<<<< HEAD
    suggest: {
        title: 'Réunir vos demandes de support au même endroit ?',
        line: 'Besoin d’une boîte de réception de support complète ? ClickFix se connecte à Messora sans écrire de code.',
        price: 'La connexion est gratuite ; un forfait Messora est payant.',
        open: 'Voir la connexion',
        dismiss: 'Masquer la suggestion ClickFix',
    },
=======
>>>>>>> origin/main
    connect: {
        metaTitle: 'Connecter ClickFix',
        title: 'ClickFix souhaite se connecter à vos numéros WhatsApp dans Messora',
        about: 'ClickFix est une plateforme de support client assistée par l’IA qui réunit les demandes de WhatsApp, des e-mails, du chat web et d’autres canaux dans une seule boîte de réception.',
        organization: 'Organisation ClickFix',
        organizationHint:
            'Le nom transmis par ClickFix. N’approuvez que si vous avez lancé la connexion vous-même.',
        workspace: 'Espace de travail',
        switch: 'Utiliser un autre espace de travail',
        test: 'Test',
        accessTitle: 'Ce que ClickFix peut faire sur les numéros ouverts',
        access: {
            read: 'Voir les conversations, messages, fichiers et contacts de ces numéros',
            write: 'Écrire aux clients et envoyer des modèles approuvés',
            close: 'Fermer et rouvrir des conversations ; cela se voit des deux côtés',
            never: 'Vos autres numéros, campagnes, facturation et membres lui restent fermés.',
        },
        replaces:
            'Cette organisation est déjà connectée. La nouvelle connexion remplace l’ancienne dès que ClickFix a terminé la configuration.',
        planTitle: 'Votre forfait n’inclut pas cette connexion',
        planBody:
            'La connexion utilise l’API publique et les webhooks. Choisissez un forfait qui a les deux, puis revenez à ClickFix.',
        planButton: 'Voir les forfaits',
        installTitle: 'Installez d’abord l’extension ClickFix',
        installBody:
            'Elle est gratuite avec un forfait Messora payant. Votre demande est conservée 30 minutes ; vous continuez ici après l’installation.',
        installButton: 'Ouvrir ClickFix dans le Market',
        noNumbers:
            'Cet espace de travail n’a pas encore de numéro WhatsApp. Connectez-en un, puis recommencez dans ClickFix.',
        support: 'Une session de support ne peut pas connecter d’applications.',
        approve: 'Connecter',
        approving: 'Connexion…',
        deny: 'Annuler',
        redirect: 'Vous revenez ensuite à ClickFix (getclickfix.com).',
        errorTitle: 'ClickFix n’a pas pu être connecté',
        noPermission:
            'Seuls les membres autorisés à gérer les extensions peuvent connecter ClickFix. Demandez à un administrateur de cet espace.',
        toPanel: 'Aller au panneau',
    },
    numbers: {
        title: 'Numéros ouverts à ClickFix',
        hint: 'Sur ces numéros, les agents des deux côtés peuvent toujours écrire.',
        inUse: 'Ouvert à une autre connexion',
        owner: 'Qui doit donner les réponses automatiques ?',
        ownerHint:
            'Un seul côté répond automatiquement : un client ne reçoit jamais deux réponses. Les boutons des messages envoyés par Messora fonctionnent toujours dans Messora.',
        owners: { messora: 'Messora', clickfix: 'ClickFix', off: 'Personne' },
        advanced: 'Avancé',
        ai: 'Réponses de l’IA',
        automations: 'Automatisations (accueil, hors horaires)',
    },
    panel: {
        title: 'Connexions',
        empty: 'Aucune organisation ClickFix n’est encore connectée. Lancez la connexion dans ClickFix : Canaux → WhatsApp → Messora.',
        open: 'Ouvrir ClickFix',
        waiting: '{organization} attend d’être connectée.',
        continue: 'Continuer',
        since: 'Connectée depuis le {date}',
        save: 'Enregistrer',
        saved: 'Enregistré. ClickFix a été informé.',
        disconnect: 'Déconnecter',
        disconnectTitle: 'Déconnecter {organization} ?',
        disconnectBody:
            'ClickFix ne voit plus les conversations de ces numéros et n’y répond plus. Vos conversations et messages restent dans Messora, qui redonne les réponses automatiques.',
        disconnected: 'Déconnectée.',
    },
    thread: {
        byClickfix: 'Réponses automatiques par ClickFix',
        pause: 'Suspendre les réponses automatiques',
        pauseHint:
            'L’IA et les automatisations de Messora et de ClickFix se taisent dans cette conversation.',
        resume: 'Reprendre les réponses automatiques',
        resumeHint:
            'Les réponses automatiques des deux côtés se sont arrêtées parce qu’un agent a écrit. Elles reprennent aussi d’elles-mêmes lorsque la conversation est fermée et que le client écrit à nouveau.',
        paused: 'Les réponses automatiques sont suspendues.',
        resumed: 'Les réponses automatiques ont repris.',
    },
    advanced: {
        title: 'Quelqu’un d’autre a répondu entre-temps',
        body: '{author} a écrit au client pendant que vous tapiez. Votre message n’a pas été envoyé.',
        send: 'Envoyer quand même',
        back: 'Revenir à mon message',
    },
    authors: {
        ai: 'IA',
        automation: 'Automatisation',
        phone: 'Application WhatsApp Business',
    },
};

export default clickfix;

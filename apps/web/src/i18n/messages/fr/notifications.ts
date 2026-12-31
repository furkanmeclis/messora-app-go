import type { Messages } from '../en';

const notifications: Messages['notifications'] = {
    waiting: {
        title: 'Clients en attente',
        description:
            'Votre équipe est prévenue quand une réponse tarde : une fois par attente. Chacun peut désactiver ces notifications pour soi.',
        late: 'Un client attend depuis trop longtemps',
        lateHint:
            'Prévient la personne responsable de la conversation. Ce délai détermine aussi ce que la boîte de réception marque en retard.',
        untaken: 'Personne n’a pris la conversation',
        untakenHint:
            'Prévient les membres du département ou, sans département, tous ceux qui peuvent répondre. Quand l’IA transmet un client, cette notification part aussitôt et est répétée une fois après une heure. Un dernier avertissement arrive deux heures avant la fin de la fenêtre de 24 heures d’un client en attente.',
        after: 'Après combien de minutes',
        minutes: 'minutes',
    },
    title: 'Notifications',
    description: 'Tout ce qui vous concerne dans cet espace de travail.',
    bell: 'Notifications',
    unread: '{count} notification non lue|{count} notifications non lues',
    tabs: {
        notifications: 'Notifications',
        activity: 'Activité en direct',
    },
    filter: {
        all: 'Toutes',
        unread: 'Non lues',
    },
    markAllRead: 'Tout marquer comme lu',
    allRead: 'Toutes les notifications sont marquées comme lues',
    markRead: 'Marquer comme lu',
    open: 'Ouvrir',
    live: {
        messages: '{count} nouveau message|{count} nouveaux messages',
        others: '{count} nouvelle notification|{count} nouvelles notifications',
    },
    seeAll: 'Voir toutes les notifications',
    settings: 'Paramètres des notifications',
    empty: 'Vous êtes à jour.',
    emptyUnread: 'Aucune notification non lue.',
    loadMore: 'Charger plus',
    loadFailed: 'Impossible de charger les notifications.',
    times: '×{count}',
    groups: {
        today: 'Aujourd’hui',
        yesterday: 'Hier',
        earlier: 'Plus tôt',
    },
    categories: {
        routines: 'Ce qu’Ora fait d’elle-même',
        assistant: 'Ora',
        compliance: 'Conformité (İYS)',
        inbox: 'Boîte de réception',
        campaigns: 'Campagnes',
        contacts: 'Contacts',
        automations: 'Automatisations',
        channels: 'Canaux',
        billing: 'Forfait et facturation',
        support: 'Support',
        security: 'Sécurité',
        approvals: 'Approbations',
        templates: 'Modèles',
        ai: 'IA',
        departments: 'Départements',
    },
    kinds: {
        'routine.summary': 'Quand le résumé d’Ora est prêt',
        'routine.result': 'Quand Ora a terminé une tâche',
        'routine.suggestions':
            'Quand Ora a des suggestions pour les profils IA',
        'routine.problem': 'Quand Ora n’a pas pu faire une tâche',
        'iys.opt_out': 'Une opposition est à déclarer à l’İYS',
        'iys.report_due': 'Des déclarations İYS arrivent à échéance',
        'iys.report_failed': 'Une déclaration İYS n’a pas pu être envoyée',
        'iys.connection_failed': 'La connexion İYS ne fonctionne plus',
        'conversation.assigned': 'Une conversation m’est attribuée',
        'conversation.waiting': 'Mon client attend depuis trop longtemps',
        'conversation.ai_handoff': 'L’IA transmet un client à l’équipe',
        'conversation.unassigned': 'Personne n’a pris une conversation',
        'conversation.bulk_handover':
            'Les conversations d’un collègue me sont transférées',
        'conversation.message': 'Un nouveau message dans ma conversation',
        'note.mention': 'Quelqu’un me mentionne dans une note',
        'conversation.handoff': 'Une conversation m’est transférée',
        'campaign.awaiting_approval':
            'Un brouillon créé via l’API attend une validation',
        'campaign.finished': 'Une campagne se termine',
        'campaign.failed': 'Une campagne s’arrête sur une erreur',
        'campaign.resumed':
            'Une campagne reprend après la reconnexion de WhatsApp',
        'campaign.category_changed':
            'Quand une campagne attend un accord car la catégorie du modèle a changé',
        'campaign.not_resumed':
            'Une campagne ne reprend pas alors que WhatsApp est reconnecté',
        'answer_review.on': 'Les réponses de l’équipe sont désormais évaluées',
        'answer_review.objection': 'Quelqu’un conteste une évaluation',
        'answer_review.decided':
            'Mon objection à une évaluation a été tranchée',
        'assistant.colleague_question': 'Un collègue me pose une question',
        'assistant.colleague_answer':
            'Ma question à un collègue a reçu une réponse ou a pris fin',
        'assistant.team_question': 'L’IA pose une question à l’équipe',
        'assistant.file_ready': 'Un fichier préparé par Ora est prêt',
        'assistant.file_failed': 'Ora n’a pas pu préparer un fichier',
        'import.finished': 'Un import de contacts se termine',
        'automation.failed': 'Une automatisation échoue',
        'channel.disconnected': 'WhatsApp est déconnecté',
        'channel.sync_failed':
            'Les données WhatsApp du téléphone n’ont pas été transférées',
        'plan.limit_approaching': 'Une limite du forfait est proche',
        'plan.limit_reached': 'Une limite du forfait est atteinte',
        'billing.payment_due': 'Un paiement est dû',
        'billing.payment_failed': 'Un paiement échoue',
        'billing.extension_pause': 'Des extensions vont être suspendues',
        'support.reply': 'Le support répond à ma demande',
        'security.new_login': 'Une nouvelle connexion à mon compte',
        'approval.requested': 'Quelqu’un demande mon approbation',
        'approval.decided': 'Ma demande d’approbation est décidée',
        'template.approved': 'Un modèle a été approuvé',
        'template.rejected': 'Un modèle a été refusé',
        'template.paused': 'Meta a mis un modèle en pause',
        'template.disabled': 'Meta a désactivé un modèle',
        'template.quality_dropped': 'La qualité d’un modèle a baissé',
        'template.category_changed': 'Meta change la catégorie d’un modèle',
        'ai.access_lost': 'L’entreprise perd l’accès à l’IA',
        'classifier.unavailable':
            'Votre propre système de routage ne répond plus',
        'conversation.transferred_in':
            'Une conversation est transférée à mon département ou à moi',
        'ticket.assigned': 'Un ticket m’est attribué',
        'ticket.customer_replied': 'Le client écrit au sujet de mon ticket',
        'sla.warning': 'Un objectif de réponse ou de résolution approche',
        'sla.breached': 'Un objectif de réponse ou de résolution a été manqué',
        'conversation.window_closing':
            'La fenêtre de 24 heures d’un client se ferme',
        'note.department_mention': 'Une note mentionne mon département',
        'partner.credit_low': 'Les crédits d’un client sont bas (fournisseur)',
        'partner.sends_failed': 'De nombreux envois échouent (fournisseur)',
    },
    channels: {
        in_app: 'Dans le panneau',
        push: 'Push navigateur',
        mobile_push: 'Application mobile',
        email: 'E-mail',
    },
    locked: 'Toujours activé',
    defaultHint: 'Par défaut : {value}',
    on: 'activé',
    off: 'désactivé',
    prefs: {
        title: 'Notifications',
        description: 'Choisissez de quoi et où vous êtes informé.',
        matrix: 'Que voulez-vous recevoir, et où ?',
        event: 'Événement',
        matrixHint:
            'Vos choix s’appliquent uniquement à cet espace de travail. Tout ce que vous laissez tel quel suit le réglage par défaut de l’espace de travail.',
        saved: 'Paramètres des notifications enregistrés.',
        save: 'Enregistrer',
        reset: 'Utiliser les réglages par défaut',
        digest: {
            title: 'À quelle fréquence recevoir les e-mails ?',
            hint: 'Pour les événements dont l’e-mail est activé ci-dessus. Le panneau et les notifications push ne changent pas.',
            immediate: 'Immédiatement',
            hourly: 'Toutes les heures',
            daily: 'Une fois par jour',
            immediateHint: 'Un e-mail distinct pour chaque événement.',
            hourlyHint:
                'Les événements de la dernière heure en un seul e-mail.',
            dailyHint:
                'Les événements du jour en un seul e-mail, chaque matin à 08:00.',
            none: 'Aucun événement ci-dessus n’est envoyé par e-mail : aucun e-mail ne part.',
            default: 'Choix de l’entreprise',
        },
        quiet: {
            title: 'Heures calmes',
            hint: 'Aucune notification push (navigateur ou mobile) ni e-mail immédiat entre ces heures ({timezone}). Ils attendent la fin des heures calmes ; le panneau affiche toujours tout.',
            enable: 'Utiliser les heures calmes',
            from: 'De',
            to: 'À',
        },
    },
    mobile: {
        title: 'Application mobile',
        description:
            'Les notifications sur les téléphones et tablettes où vous êtes connecté à l’application Messora.',
        previews: 'Afficher les aperçus des messages',
        previewsHint:
            'Désactivé : l’écran verrouillé affiche uniquement « Vous avez une nouvelle notification ». Activé : il affiche le titre et le texte, par exemple le message du client.',
        devices:
            '{count} appareil reçoit les notifications push.|{count} appareils reçoivent les notifications push.',
        noDevices:
            'Aucun appareil connecté ne reçoit les notifications push. Connectez-vous à l’application Messora et autorisez les notifications.',
        manage: 'Gérer les appareils',
    },
    push: {
        title: 'Notifications push',
        description:
            'Soyez averti sur cet appareil même lorsque Messora n’est pas ouvert. Fonctionne dans Chrome, Edge, Firefox et Safari (macOS, et iOS une fois ajouté à l’écran d’accueil).',
        unavailable:
            'Les notifications push ne sont pas encore configurées pour Messora.',
        unsupported:
            'Ce navigateur ne prend pas en charge les notifications push.',
        denied: 'Les notifications sont bloquées pour ce site. Autorisez-les dans les paramètres de votre navigateur, puis réessayez.',
        enable: 'Activer sur cet appareil',
        disable: 'Désactiver sur cet appareil',
        enabled: 'Les notifications push sont activées sur cet appareil.',
        test: 'Envoyer un test',
        testSent:
            'Une notification de test a été envoyée à {count} appareil.|Une notification de test a été envoyée à {count} appareils.',
        testNone: 'Aucun appareil n’a reçu le test.',
        devices: 'Appareils',
        noDevices: 'Aucun appareil ne reçoit encore les notifications push.',
        thisDevice: 'Cet appareil',
        remove: 'Retirer',
        removed: 'Appareil retiré.',
        lastUsed: 'Dernière utilisation : {time}',
        neverUsed: 'Pas encore utilisé',
    },
    workspace: {
        tab: 'Notifications',
        title: 'Notifications par défaut',
        description:
            'Ce que reçoivent les membres qui n’ont rien choisi d’autre. Chacun peut modifier les siennes dans Compte → Notifications.',
        saved: 'Notifications par défaut enregistrées.',
        catalog: 'Réglage Messora par défaut',
    },
    admin: {
        title: 'Push web',
        description:
            'La paire de clés VAPID utilisée par les navigateurs pour s’abonner. La clé privée est stockée chiffrée et n’est jamais affichée.',
        enabled: 'Le push web est activé',
        subject: 'Contact pour les services push',
        subjectHint: 'Une adresse mailto: ou une URL https://.',
        publicKey: 'Clé publique',
        notConfigured:
            'Pas encore de paire de clés : l’enregistrement en crée une.',
        regenerate: 'Créer une nouvelle paire de clés',
        regenerateHint:
            'Les navigateurs abonnés avec l’ancienne clé ne reçoivent plus de notifications jusqu’à ce qu’ils les réactivent.',
        saved: 'Paramètres du push web enregistrés.',
    },
    mobileAdmin: {
        title: 'Push mobile',
        description:
            'Les notifications vers l’application mobile Messora passent par le service push d’Expo (FCM et APNs). Le jeton d’accès est stocké chiffré et n’est jamais affiché.',
        enabled: 'Le push mobile est activé',
        accessToken: 'Jeton d’accès Expo',
        accessTokenHint:
            'Nécessaire lorsque la sécurité push renforcée est activée pour le projet Expo (Expo → Project settings → Access tokens).',
        tokenSet: 'Un jeton d’accès est enregistré.',
        tokenUnset: 'Aucun jeton d’accès enregistré.',
        clearToken: 'Supprimer le jeton d’accès',
        saved: 'Paramètres du push mobile enregistrés.',
    },
    platformPage: {
        nav: 'Notifications et e-mail',
        title: 'Paramètres de notification',
        description:
            'Les trois moyens par lesquels Messora joint les personnes : e-mail, navigateur et application mobile.',
    },
};

export default notifications;

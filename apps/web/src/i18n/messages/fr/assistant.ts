import type { Messages } from '../en';

/** The in-panel AI assistant. */
const assistant: Messages['assistant'] = {
    title: 'Assistant IA',
    subtitle:
        'Posez vos questions sur votre espace de travail. Il agit avec les autorisations de votre rôle ; les modifications ne s’exécutent qu’après votre approbation.',
    open: 'Demander à l’assistant',
    openShort: 'Assistant',
    fullPage: 'Ouvrir en pleine page',
    close: 'Fermer',
    newChat: 'Nouvelle discussion',
    threads: 'Discussions',
    noThreads: 'Aucune discussion pour le moment.',
    untitled: 'Nouvelle discussion',
    rename: 'Renommer',
    renameTitle: 'Renommer la discussion',
    renameLabel: 'Titre',
    renamed: 'Discussion renommée.',
    remove: 'Supprimer',
    removeTitle: 'Supprimer cette discussion ?',
    removeBody:
        'La discussion et ses messages sont supprimés. Cette action est irréversible.',
    removed: 'Discussion supprimée.',
    placeholder: 'Questions sur les contacts, conversations, modèles…',
    send: 'Envoyer',
    stop: 'Arrêter',
    disclaimer:
        'L’assistant peut se tromper ; vérifiez les réponses importantes. Chaque modification attend votre approbation.',
    thinking: 'Réflexion…',
    welcome: {
        title: 'Bonjour {name}, comment puis-je vous aider ?',
        body: 'Je peux rechercher des informations dans votre espace de travail et préparer des modifications que vous approuverez.',
        short: 'Demandez, je regarde. Les changements attendent votre accord.',
    },
    suggestions: {
        unread: {
            title: 'Conversations en attente',
            prompt: 'Quelles conversations attendent une réponse ? Résumez-les brièvement.',
        },
        contacts: {
            title: 'Nouveaux contacts',
            prompt: 'Quels contacts ont été ajoutés récemment ? Présentez-les dans un tableau.',
        },
        templates: {
            title: 'Modèles approuvés',
            prompt: 'Quels modèles de messages sont approuvés et prêts à être envoyés ?',
        },
        campaigns: {
            title: 'Résultats des campagnes',
            prompt: 'Quels ont été les résultats des dernières campagnes ? Comparez-les.',
        },
        extensions: {
            title: 'Extensions',
            prompt: 'Quelles extensions existent ?',
        },
        installedExtensions: {
            title: 'Extensions installées',
            prompt: 'Quelles extensions sont installées, et leurs connexions fonctionnent-elles ?',
        },
        aiProfiles: {
            title: 'Profils IA',
            prompt: 'Quels profils IA avons-nous, et à quels numéros répondent-ils ?',
        },
        aiProfileHandoff: {
            title: 'Passage à l’équipe',
            prompt: 'Quand l’IA confie-t-elle une conversation à l’équipe ?',
        },
        supportTickets: {
            title: 'Tickets de support',
            prompt: 'Quels tickets de support sont ouverts ? Résumez-les.',
        },
        supportWaiting: {
            title: 'Réponses du support',
            prompt: 'L’équipe de support de Messora a-t-elle répondu à l’un de nos tickets ?',
        },
    },
    tool: {
        running: 'En cours',
        done: 'Terminé',
        error: 'Échec',
        pending: 'En attente de votre approbation',
        denied: 'Refusé',
        cancelled: 'Non exécuté',
        items: '{count} élément|{count} éléments',
        write: 'Modifie des données',
        details: 'Détails',
        args: 'Arguments',
        result: 'Résultat',
    },
    approval: {
        title: 'Approuver cette action ?',
        body: 'L’assistant souhaite exécuter « {tool} » en votre nom. L’action est consignée dans le journal d’audit.',
        approve: 'Approuver et exécuter',
        deny: 'Refuser',
        privacy:
            'Déclaration de confidentialité de « {name} » (version {version})',
        privacyAccept:
            'En approuvant, l’extension est installée et la déclaration complète acceptée pour l’espace de travail.',
        privacyFull: 'Lire la déclaration complète',
    },
    status: {
        cancelled: 'Arrêté.',
        maxSteps: 'Arrêté après la limite d’étapes.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED:
            'Les crédits IA de l’espace de travail sont épuisés.',
        AI_BUDGET_EXCEEDED:
            'Le budget IA mensuel de l’espace de travail est épuisé.',
        AI_BUSY: 'Le fournisseur d’IA est occupé. Réessayez dans un instant.',
        AI_REFUSED: 'Le modèle a refusé de répondre.',
        AI_DISABLED: 'L’IA est désactivée pour l’espace de travail.',
        ASSISTANT_BUSY:
            'L’assistant est encore en train de répondre dans cette discussion.',
        ASSISTANT_RATE_LIMITED:
            'Trop de questions en une minute. Patientez un instant.',
        ASSISTANT_NOT_CONFIGURED: 'L’assistant n’a pas encore de modèle d’IA.',
        network: 'La connexion a été perdue. Réessayez.',
        gone: 'Cette discussion n’existe plus.',
        generic: 'L’assistant n’a pas pu répondre. Réessayez.',
    },
    unavailable: {
        ai_disabled: {
            title: 'L’IA est désactivée',
            body: 'Activez l’IA dans les paramètres IA de l’espace de travail pour utiliser l’assistant.',
            action: 'Paramètres IA',
        },
        budget_exceeded: {
            title: 'Le budget IA mensuel est épuisé',
            body: 'Augmentez le budget dans les paramètres IA ou attendez le mois prochain.',
            action: 'Paramètres IA',
        },
        credits_exhausted: {
            title: 'Les crédits IA sont épuisés',
            body: 'L’assistant est en pause jusqu’au renouvellement des crédits ou à l’ajout de crédits.',
            action: 'Forfait et crédits',
        },
        not_configured: {
            title: 'L’assistant n’est pas encore configuré',
            body: 'Messora n’a pas encore choisi le modèle d’IA de l’assistant. Réessayez plus tard.',
            action: '',
        },
        support_session: {
            title: 'Indisponible en session d’assistance',
            body: 'L’assistant ne fonctionne que dans les propres sessions des membres.',
            action: '',
        },
        not_in_plan: {
            title: 'Non inclus dans votre forfait',
            body: 'L’assistant IA est inclus dans les forfaits Growth, Pro et Enterprise.',
            action: 'Voir les forfaits',
        },
    },
    usage: '{credits} crédits',
    via: 'via l’assistant IA',
    copy: 'Copier',
    copied: 'Copié.',
    tools: '{count} outil disponible|{count} outils disponibles',
    admin: {
        title: 'Utilisation de l’assistant',
        description:
            'Utilisation de l’assistant IA intégré par espace de travail : réponses, appels d’outils, tokens et crédits IA consommés (sans le texte des messages).',
        days: '{count} derniers jours',
        search: 'Rechercher des espaces de travail',
        empty: 'Aucun espace de travail n’a utilisé l’assistant sur cette période.',
        cols: {
            tenant: 'Espace de travail',
            tenants: 'Espaces de travail',
            members: 'Membres',
            turns: 'Réponses',
            toolCalls: 'Appels d’outils',
            tokens: 'Tokens (entrée / sortie)',
            credits: 'Crédits',
            cost: 'Coût (USD)',
            errors: 'Erreurs',
            lastUsed: 'Dernière utilisation',
        },
        modelTitle: 'Modèle de l’assistant IA',
        modelHint:
            'La clé et le modèle avec lesquels répond l’assistant intégré. Sans choix, il utilise le modèle par défaut ci-dessus. Les appels sont payés avec les crédits IA de l’espace de travail.',
        model: 'Modèle',
        useDefault: 'Modèle par défaut',
        toolsHint:
            'Choisissez un modèle qui appelle bien les outils (par ex. Claude Sonnet, GPT-5) : l’assistant travaille via les outils MCP.',
    },
};

export default assistant;

import type { Messages } from '../en';
const assistant: Messages['assistant'] = {
    title: 'Assistant IA',
    subtitle:
        'Posez vos questions sur votre espace de travail. Il agit avec les droits de votre rôle ; les modifications ne s’exécutent qu’après votre approbation.',
    newChat: 'Nouvelle discussion',
    threads: 'Discussions',
    noThreads: 'Aucune discussion pour l’instant.',
    noThreadsBody: 'Posez votre première question pour en commencer une.',
    untitled: 'Nouvelle discussion',
    rename: 'Renommer',
    renameTitle: 'Renommer la discussion',
    renameLabel: 'Titre',
    renamed: 'Discussion renommée.',
    remove: 'Supprimer',
    removeTitle: 'Supprimer cette discussion ?',
    removeBody:
        'La discussion et ses messages seront supprimés. Cette action est irréversible.',
    removed: 'Discussion supprimée.',
    chatActions: 'Actions de la discussion',
    placeholder: 'Questions sur les contacts, conversations, modèles…',
    send: 'Envoyer',
    stop: 'Arrêter',
    disclaimer:
        'L’assistant peut se tromper ; vérifiez les réponses importantes. Chaque modification attend votre approbation.',
    thinking: 'Réflexion…',
    welcome: {
        title: 'Bonjour {name}, comment puis-je vous aider ?',
        body: 'Je peux rechercher des informations dans votre espace de travail et préparer des modifications que vous approuverez.',
    },
    suggestions: {
        unread: {
            title: 'Conversations en attente',
            prompt: 'Quelles conversations attendent une réponse ? Résume-les brièvement.',
        },
        contacts: {
            title: 'Nouveaux contacts',
            prompt: 'Quels contacts ont été ajoutés récemment ? Présente-les dans un tableau.',
        },
        templates: {
            title: 'Modèles approuvés',
            prompt: 'Quels modèles de message sont approuvés et prêts à l’envoi ?',
        },
        campaigns: {
            title: 'Résultats des campagnes',
            prompt: 'Comment se sont passées les dernières campagnes ? Compare leurs résultats.',
        },
    },
    tool: {
        running: 'En cours',
        done: 'Terminé',
        error: 'Échec',
        pending: 'Attend votre approbation',
        denied: 'Refusé',
        cancelled: 'Non exécuté',
        items: '{count} élément|{count} éléments',
        write: 'Modifie des données',
    },
    approval: {
        title: 'Approuver cette action ?',
        body: 'L’assistant veut exécuter « {tool} » en votre nom. L’action est consignée dans le journal d’audit.',
        approve: 'Approuver et exécuter',
        deny: 'Refuser',
    },
    status: {
        cancelled: 'Arrêté.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED:
            'Les crédits IA de l’espace de travail sont épuisés.',
        AI_BUDGET_EXCEEDED:
            'Le budget IA mensuel de l’espace de travail est épuisé.',
        AI_BUSY: 'Le fournisseur d’IA est occupé. Réessayez dans un instant.',
        AI_REFUSED: 'Le modèle a refusé de répondre.',
        AI_DISABLED: 'L’IA est désactivée pour l’espace de travail.',
        ASSISTANT_BUSY: 'L’assistant répond encore dans cette discussion.',
        ASSISTANT_RATE_LIMITED:
            'Trop de questions en une minute. Patientez un instant.',
        ASSISTANT_NOT_CONFIGURED: 'L’assistant n’a pas encore de modèle d’IA.',
        network: 'La connexion a été perdue. Réessayez.',
        generic: 'L’assistant n’a pas pu répondre. Réessayez.',
    },
    unavailable: {
        ai_disabled: {
            title: 'L’IA est désactivée',
            body: 'Un admin peut activer l’IA dans les paramètres IA de l’espace de travail.',
        },
        budget_exceeded: {
            title: 'Le budget IA mensuel est épuisé',
            body: 'Un admin peut augmenter le budget dans les paramètres IA, sinon attendez le mois prochain.',
        },
        credits_exhausted: {
            title: 'Les crédits IA sont épuisés',
            body: 'L’assistant est en pause jusqu’au renouvellement des crédits.',
        },
        not_configured: {
            title: 'L’assistant n’est pas encore configuré',
            body: 'Messora n’a pas encore choisi le modèle d’IA de l’assistant. Réessayez plus tard.',
        },
        support_session: {
            title: 'Indisponible en session d’assistance',
            body: 'L’assistant fonctionne uniquement dans les sessions propres des membres.',
        },
        not_in_plan: {
            title: 'Non inclus dans votre forfait',
            body: 'Le forfait de l’espace de travail n’inclut pas l’assistant IA.',
        },
    },
    copy: 'Copier',
    copied: 'Copié.',
};
export default assistant;

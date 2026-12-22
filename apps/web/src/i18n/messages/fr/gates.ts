import type { Messages } from '../en';

const gates: Messages['gates'] = {
    locked: 'Non inclus dans votre forfait',
    badge: 'Forfait',
    includedIn: 'Inclus dans',
    notSoldYet: 'Bientôt disponible en module complémentaire.',
    upgrade: 'Changer de forfait',
    market: {
        badge: 'Extension du Market',
        install: 'Installer depuis le Market',
        get: 'L’obtenir dans le Market',
        resume: 'Reprendre dans le Market',
        open: 'Ouvrir dans le Market',
        not_installed:
            'Ce module est une extension du Market. Votre forfait peut l’utiliser : installez-la depuis le Market.',
        not_entitled:
            'Ce module est une extension du Market que votre forfait n’inclut pas. Vous pouvez l’obtenir dans le Market.',
        paused: 'L’extension du Market de ce module est en pause. Reprenez-la dans le Market pour l’utiliser à nouveau.',
        requires_inactive:
            'L’extension du Market de ce module a besoin d’une autre extension qui n’est pas active. Vérifiez-la dans le Market.',
    },
    learnMore: 'En savoir plus',
    close: 'Pas maintenant',
    existing:
        'Votre forfait n’inclut plus ce module. Ce que vous avez configuré reste visible : vous pouvez le consulter et le supprimer, mais pas le modifier ni le compléter.',
    public_api: {
        title: 'Accès API',
        body: 'Connectez votre boutique, votre CRM ou votre propre logiciel à Messora via une API REST.',
        b1: 'Envoyez des messages et des modèles, gérez les contacts depuis vos systèmes',
        b2: 'Clés API avec portées et quotas mensuels',
        b3: 'Une référence interactive à l’adresse de votre espace de travail',
    },
    webhooks: {
        title: 'Webhooks',
        body: 'Messora informe vos systèmes dès qu’un événement se produit : requêtes HTTPS signées vers votre adresse.',
        b1: 'Messages, conversations, campagnes et contacts sous forme d’événements',
        b2: 'Requêtes signées, nouvelles tentatives automatiques et journal de livraison',
        b3: 'Envois de test et exemples de payload pour chaque événement',
    },
    ai_agents: {
        title: 'Agents IA',
        body: 'Les agents IA répondent aux clients 24 h/24 grâce à vos propres connaissances et passent la main à votre équipe si nécessaire.',
        b1: 'Réponses issues de votre base de connaissances et de vos règles',
        b2: 'Transfert à une personne avec un résumé',
        b3: 'Étapes IA dans vos automatisations',
    },
    byo_ai_keys: {
        title: 'Vos propres clés IA',
        body: 'Utilisez vos propres clés OpenAI, Anthropic ou Gemini au lieu des crédits IA de Messora.',
        b1: 'Facturation directe par votre fournisseur d’IA',
        b2: 'Choisissez les modèles que vous préférez',
        b3: 'Aucune limite de crédits IA pour vos agents',
    },
    custom_smtp: {
        title: 'Votre propre serveur e-mail',
        body: 'Envoyez les invitations et notifications depuis votre propre domaine via votre serveur SMTP.',
        b1: 'Des e-mails depuis votre propre adresse et domaine',
        b2: 'La délivrabilité et la réputation de votre serveur',
        b3: 'Un envoi de test avant le basculement',
    },
    custom_domain: {
        title: 'Votre propre adresse',
        body: 'Votre équipe se connecte sur votre propre domaine ou sous-domaine.',
        b1: 'Votre marque dans la barre d’adresse',
        b2: 'Un certificat configuré automatiquement',
        b3: 'API et référence API à la même adresse',
    },
    mcp_server: {
        title: 'Serveur MCP',
        body: 'Permettez à des outils d’IA comme Claude, ChatGPT ou Cursor de travailler avec votre espace de travail Messora.',
        b1: 'Une adresse sécurisée pour tous les outils d’IA',
        b2: 'Exactement les droits de votre rôle',
        b3: 'Automatisations, modèles et messages depuis votre outil d’IA',
    },
    ai_assistant: {
        title: 'Assistant IA',
        body: 'Un assistant intégré au panneau qui prépare avec vous campagnes, automatisations et rapports.',
        b1: 'Demandez en langage courant, c’est fait',
        b2: 'Travaille avec vos données et les droits de votre rôle',
        b3: 'Chaque étape critique requiert votre approbation',
    },
};
export default gates;

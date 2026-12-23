import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Sections des paramètres',
    jump: 'Aller à une page de paramètres',
    groups: {
        workspace: 'Espace de travail',
        channels: 'Canaux',
        messaging: 'Messagerie',
        ai: 'IA',
        developer: 'Développeur',
        email: 'E-mail',
        security: 'Sécurité',
        notifications: 'Notifications',
    },
    items: {
        approvals: 'Approbations',
        iys: 'İYS',
        general: 'Général',
        regional: 'Langue et heure',
        team: 'Équipe et rôles',
        plan: 'Forfait et utilisation',
        billing: 'Facturation',
        referrals: 'Parrainage',
        meta: 'Connexion WhatsApp',
        'phone-numbers': 'Numéros',
        'meta-rates': 'Tarifs Meta',
        consent: 'Consentement et désinscription',
        'campaign-protection': 'Protection des campagnes',
        'quiet-hours': 'Heures calmes',
        'template-defaults': 'Valeurs par défaut des modèles',
        library: 'Médiathèque',
        'quick-replies': 'Réponses rapides',
        'ai-settings': 'Paramètres IA',
        'ai-profiles': 'Profils IA',
        'ai-providers': 'Fournisseurs',
        'ai-models': 'Modèles',
        'ai-usage': 'Utilisation',
        'api-keys': 'Clés API',
        webhooks: 'Webhooks',
        mcp: 'Applications connectées (MCP)',
        'api-docs': 'Référence de l’API',
        email: 'Serveur e-mail',
        security: 'Double authentification et sessions',
        'audit-log': 'Journal d’audit',
        privacy: 'Données et confidentialité',
        notifications: 'Notifications par défaut',
    },
    pages: {
        approvals: {
            title: 'Approbations',
            description:
                'Demandes de modèles en attente d’un propriétaire ou d’un admin.',
        },
        iys: {
            title: 'İYS',
            description:
                'Le système turc de gestion des messages : vérifications de consentement et déclarations d’opposition pour les numéros turcs (+90).',
        },
        mcp: {
            title: 'Applications connectées',
            description:
                'Clients IA tels que Claude, ChatGPT et Cursor qui travaillent dans cet espace de travail en votre nom.',
        },
        general: {
            title: 'Général',
            description: 'Le nom et le logo de votre organisation.',
        },
        regional: {
            title: 'Langue et heure',
            description:
                'Valeurs par défaut pour les nouveaux membres : langue, fuseau horaire, formats de date et d’heure.',
        },
        security: {
            title: 'Double authentification et sessions',
            description:
                'Les rôles tenus d’utiliser la double authentification et la durée d’une session.',
        },
        plan: {
            title: 'Forfait et utilisation',
            description:
                'Ce que comprend votre forfait et la part déjà utilisée.',
        },
        billing: {
            title: 'Facturation',
            description:
                'Abonnement, paiements, factures et portefeuille de messages.',
        },
        meta: {
            title: 'Connexion WhatsApp',
            description:
                'Comment Messora se connecte à Meta pour vos numéros WhatsApp.',
        },
        'meta-rates': {
            title: 'Tarifs Meta',
            description:
                'La grille tarifaire de Meta par message, utilisée pour les estimations de coût.',
        },
        consent: {
            title: 'Consentement et désinscription',
            description:
                'Mots d’arrêt et de reprise, confirmations et traitement du consentement inconnu.',
        },
        'campaign-protection': {
            title: 'Protection des campagnes',
            description:
                'Quand une campagne en cours se met en pause pour protéger votre numéro.',
        },
        'quiet-hours': {
            title: 'Heures calmes',
            description:
                'Heures pendant lesquelles les campagnes et les automatisations retiennent leurs messages jusqu’au matin.',
        },
        'template-defaults': {
            title: 'Valeurs par défaut des modèles',
            description:
                'Ce avec quoi commence un nouveau modèle dans l’éditeur : langue, catégorie et pied de page.',
        },
        library: {
            title: 'Médiathèque',
            description:
                'Indique si les nouveaux fichiers importés sont partagés par défaut avec toute l’équipe.',
        },
        'quick-replies': {
            title: 'Réponses rapides',
            description:
                'Réponses enregistrées que toute l’équipe insère avec "/" dans la boîte de réception.',
        },
        ai: {
            title: 'IA',
            description:
                'Le fonctionnement de l’IA dans votre espace de travail : valeurs par défaut, fournisseurs, modèles et utilisation.',
        },
        email: {
            title: 'E-mail',
            description:
                'L’expéditeur des e-mails de votre espace de travail et votre propre serveur SMTP.',
        },
        referrals: {
            title: 'Parrainage',
            description:
                'Invitez des entreprises avec votre lien et gagnez des récompenses lorsqu’elles paient.',
        },
        privacy: {
            title: 'Données et confidentialité',
            description:
                'Demandes d’export, d’anonymisation ou de suppression de toutes les données de votre entreprise.',
        },
        notifications: {
            title: 'Notifications par défaut',
            description:
                'Ce que reçoivent par défaut les membres de cet espace de travail ; chacun peut le modifier dans son compte.',
            body: 'Les notifications se règlent par personne : chaque membre les choisit dans son propre compte.',
            open: 'Ouvrir mes préférences de notification',
        },
    },
    unsavedTitle: 'Quitter sans enregistrer ?',
    unsavedBody:
        'Les modifications de cette page ne sont pas encore enregistrées.',
    leave: 'Quitter',
    stay: 'Rester',
};
export default settingsNav;

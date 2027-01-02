import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Sections des paramètres',
    jump: 'Aller à une page de paramètres',
    groups: {
        company: 'Entreprise',
        plan: 'Forfait et paiement',
        whatsapp: 'WhatsApp',
        messaging: 'Messagerie',
        ai: 'Ora',
        integrations: 'Intégrations',
        records: 'Journaux et données',
    },
    items: {
        approvals: 'Approbations',
        iys: 'İYS',
        general: 'Paramètres de l’entreprise',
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
        'auto-replies': 'Réponses automatiques',
        'template-defaults': 'Valeurs par défaut des modèles',
        'quick-replies': 'Réponses rapides',
        'ai-settings': 'Paramètres Ora de l’entreprise',
        'ai-usage': 'Utilisation',
        'api-keys': 'Clés API',
        webhooks: 'Webhooks',
        mcp: 'Applications connectées (MCP)',
        email: 'Serveur e-mail',
        'audit-log': 'Journal d’audit',
        'failed-jobs': 'Tâches échouées',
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
            title: 'Paramètres de l’entreprise',
            description:
                'Nom et logo de l’entreprise, langue et heure, règles de connexion.',
        },
        plan: {
            title: 'Forfait et utilisation',
            description:
                'Ce que comprend votre forfait et la part déjà utilisée.',
        },
        billing: {
            title: 'Facturation',
            description:
                'Abonnement, factures proforma, paiements et factures.',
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
                'Qui reçoit les messages marketing, comment les clients se désinscrivent et reviennent.',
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
        'auto-replies': {
            title: 'Réponses automatiques',
            description:
                'Comment les messages automatiques d’accueil et d’absence des clients sont détectés et ce qu’il en advient.',
        },
        'template-defaults': {
            title: 'Valeurs par défaut des modèles',
            description:
                'Ce avec quoi commence un nouveau modèle dans l’éditeur : langue, catégorie et pied de page.',
        },
        'quick-replies': {
            title: 'Réponses rapides',
            description:
                'Réponses enregistrées que toute l’équipe insère avec "/" dans la boîte de réception.',
        },
        ai: {
            title: 'Ora',
            description:
                'Activez Ora, fixez ses limites et suivez les crédits utilisés.',
        },
        'ai-usage': {
            title: 'Utilisation d’Ora',
            description: 'Crédits Ora utilisés : par jour, usage et campagne.',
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
        'failed-jobs': {
            title: 'Tâches échouées',
            description:
                'Tâches de fond qui n’ont pas abouti après plusieurs essais. Relancez-les ou supprimez-les.',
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
    leave: 'Quitter sans enregistrer',
    stay: 'Rester sur la page',
};
export default settingsNav;

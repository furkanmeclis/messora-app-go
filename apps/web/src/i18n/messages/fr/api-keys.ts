import type { Messages } from '../en';

const apiKeys: Messages['apiKeys'] = {
    requiresExtension: 'Nécessite l’extension {extension}',
    title: 'Clés API',
    description:
        'Identifiants pour les intégrations. Utilisez-les sous la forme Authorization: Bearer msk_live_….',
    empty: 'Aucune clé API pour le moment',
    emptyHint: 'Créez une clé pour connecter un autre système à Messora.',
    columns: {
        name: 'Nom',
        scopes: 'Portées',
        lastUsed: 'Dernière utilisation',
        expires: 'Expiration',
    },
    base: {
        title: 'Votre adresse API',
        description:
            'Envoyez vos requêtes à cette adresse. Une clé n’ouvre que cet espace de travail ; à l’adresse d’une autre entreprise, elle renvoie 401.',
        copy: 'Copier l’URL de base',
        copied: 'URL de base copiée',
        sample: 'Tester une clé',
    },
    never: 'Jamais',
    revoke: 'Révoquer',
    revoked: 'Clé API révoquée.',
    revokedMany: '{count} clé API révoquée.|{count} clés API révoquées.',
    revokeManyTitle: 'Révoquer {count} clé API ?|Révoquer {count} clés API ?',
    create: {
        button: 'Créer une clé',
        title: 'Créer une clé API',
        description: 'N’accordez que les portées dont l’intégration a besoin.',
        copyNow:
            'Copiez la clé maintenant. Pour votre sécurité, elle ne sera plus affichée.',
        copyKey: 'Copier la clé',
        keyCopied: 'Clé copiée',
        done: 'Terminé',
        name: 'Nom',
        namePlaceholder: 'Synchronisation CRM',
        expiresAfter: 'Expire après (jours)',
        expiresHint: 'Laissez vide pour une clé sans expiration.',
        scopes: 'Portées',
        search: 'Rechercher une autorisation',
        selectedCount:
            '{count} autorisation sélectionnée|{count} autorisations sélectionnées',
    },
    /** What each permission allows; the same keys as the API's catalogue. */
    permissions: {
        'answer_reviews.decide':
            'Voir les thèmes des évaluations de réponses et trancher les objections ; dans le panneau uniquement',
        'knowledge.read': 'Voir la base de connaissances Ora',
        'knowledge.answer':
            'Voir les questions restées sans réponse et y répondre ; sans le droit de gérer la base de connaissances, la réponse attend une approbation',
        'knowledge.manage':
            'Ajouter, actualiser et supprimer des sources de la base de connaissances Ora',
        'iys.read':
            'Voir les réglages İYS, les déclarations d’opposition et la vérification des modèles',
        'iys.manage':
            'Modifier les réglages İYS et approuver ou annuler les déclarations İYS',
        'ai.manage':
            'Modifier les profils Ora et, pour les personnes choisies par le propriétaire, les paramètres Ora',
        'ai.read':
            'Voir les paramètres Ora, les profils et l’utilisation des crédits',
        'api_keys.manage': 'Créer et révoquer des clés API',
        'audit.read': 'Voir le journal d’audit',
        'automations.manage':
            'Créer, modifier, activer et désactiver des automatisations',
        'automations.read': 'Voir les automatisations',
        'campaigns.create': 'Créer et modifier des brouillons de campagne',
        'campaigns.delete': 'Supprimer ou archiver des campagnes',
        'campaigns.pause': 'Mettre en pause et annuler des campagnes',
        'campaigns.read': 'Voir les campagnes et les statistiques',
        'campaigns.start': 'Lancer et reprendre des campagnes',
        'channels.manage':
            'Connecter des comptes WhatsApp et modifier les identifiants',
        'channels.read': 'Voir les comptes et numéros WhatsApp',
        'contacts.create': 'Créer des contacts',
        'contacts.delete': 'Supprimer des contacts',
        'contacts.export': 'Exporter des contacts',
        'contacts.import': 'Importer des contacts depuis des fichiers',
        'contacts.read': 'Voir les contacts, étiquettes et groupes',
        'contacts.update':
            'Modifier les contacts, étiquettes, groupes et notes',
        'conversations.assign':
            'Attribuer, clôturer et rouvrir des conversations',
        'conversations.read':
            'Voir les conversations qui vous sont attribuées ou non attribuées',
        'conversations.read_all': 'Voir toutes les conversations',
        'conversations.reply': 'Envoyer des messages dans les conversations',
        'extensions.manage':
            'Installer et retirer des extensions du marché dans l’espace de travail',
        'library.manage':
            'Modifier, partager et supprimer tous les fichiers d’équipe de la médiathèque',
        'library.read': 'Voir et utiliser la médiathèque',
        'library.upload':
            'Importer dans la médiathèque et modifier ses propres fichiers',
        'messages.send': 'Envoyer des messages via l’API développeur',
        'partner.manage':
            'Créer et modifier des sous-clients, attribuer et ajuster des crédits et définir le tarif en crédits des modèles',
        'partner.read':
            'Voir les sous-clients du fournisseur, leurs crédits et le tarif en crédits des modèles',
        'partner.send':
            'Envoyer des notifications pour les sous-clients et consulter leur statut et les modèles (rien d’autre de l’API Partner)',
        'privacy.manage':
            'Demander l’export, l’anonymisation ou la suppression des données de l’entreprise',
        'search.read':
            'Rechercher dans l’espace de travail (chaque type requiert aussi sa propre autorisation de lecture)',
        'segments.manage': 'Créer, modifier et supprimer des segments',
        'segments.read': 'Voir les segments',
        'settings.read': 'Voir les paramètres de l’espace de travail',
        'settings.update': 'Modifier les paramètres de l’espace de travail',
        'support.manage':
            'Répondre à toutes les demandes d’assistance de l’espace de travail, les clôturer et les évaluer',
        'templates.manage':
            'Créer, modifier, étiqueter, supprimer et synchroniser des modèles',
        'templates.read': 'Voir les modèles de message',
        'users.manage':
            'Inviter des utilisateurs, modifier les rôles et désactiver des comptes',
        'webhooks.manage': 'Gérer les webhooks sortants',
        'approvals.manage': 'Décider des demandes d’approbation',
        'quick_replies.read':
            'Voir et utiliser les réponses rapides de l’équipe',
        'quick_replies.manage':
            'Créer, modifier et supprimer des réponses rapides',
        'departments.read': 'Voir les services et leurs membres',
        'departments.manage':
            'Créer et modifier les services, leurs membres et le routage',
        'conversations.transfer': 'Transférer des conversations entre services',
        'conversations.route':
            'Choisir le service d’une conversation (votre propre système)',
        'commerce.read': 'Voir les boutiques et les commandes des clients',
        'contact_cards.read':
            'Voir la fiche du client dans un système connecté (CRM) à côté de la conversation',
        'contact_cards.write':
            'Ajouter notes, tâches et rendez-vous à un système connecté (CRM) depuis la conversation',
        'tickets.read': 'Voir les tickets',
        'tickets.manage': 'Créer et modifier des tickets',
        templates: {
            create: 'Créer des modèles ; sans droits de propriétaire ou d’administrateur, ils attendent une approbation',
        },
    },
    revokeOneTitle: 'Révoquer la clé API « {name} » ?',
    revokeOneText:
        'Tout programme qui utilise cette clé cesse aussitôt de fonctionner. Cette action est irréversible. Dernière utilisation : {used}.',
    neverUsed: 'jamais',
};
export default apiKeys;

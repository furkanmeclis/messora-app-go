import type { Messages } from '../en';
const team: Messages['team'] = {
    title: 'Équipe',
    tabs: { members: 'Membres', invitations: 'Invitations', roles: 'Rôles' },
    you: 'Vous',
    yourRole: 'Votre rôle',
    membersHidden:
        'La liste des membres est visible par les personnes qui gèrent l’équipe. Demandez à un admin si vous en avez besoin.',
    empty: 'Aucun membre pour l’instant.',
    status: { active: 'Actif', disabled: 'Désactivé' },
    twoFactor: 'Connexion en deux étapes',
    twoFactorOn: '2FA activée',
    twoFactorOff: '2FA désactivée',
    lastSignIn: 'Dernière connexion {when}',
    neverSignedIn: 'Jamais connecté',
    activity: 'Activité',
    activityHint:
        'Messora indique la dernière connexion de chaque membre ; la présence en direct n’est pas suivie.',
    email: 'E-mail',
    role: 'Rôle',
    timezone: 'Fuseau horaire',
    memberSince: 'Membre depuis le {date}',
    roles: {
        owner: 'Propriétaire',
        admin: 'Admin',
        manager: 'Manager',
        agent: 'Agent',
    },
    roleSummary: {
        owner: 'Tout, y compris le thème et les autres propriétaires.',
        admin: 'Gère l’espace de travail : utilisateurs, canaux, paramètres et toutes les fonctions.',
        manager:
            'Gère la messagerie : contacts, campagnes, modèles et automatisations.',
        agent: 'Répond aux clients dans la boîte de réception.',
    },
    permissionCount: '{count} autorisations sur {total}',
    areas: {
        ai: 'Ora',
        api_keys: 'Clés API',
        audit: 'Journal d’audit',
        automations: 'Automatisations',
        campaigns: 'Campagnes',
        channels: 'Comptes WhatsApp',
        contacts: 'Contacts',
        conversations: 'Conversations',
        extensions: 'Marché',
        knowledge: 'Base de connaissances',
        library: 'Bibliothèque',
        messages: 'Messages',
        partner: 'API partenaire',
        privacy: 'Confidentialité',
        search: 'Recherche',
        segments: 'Segments',
        settings: 'Paramètres',
        support: 'Assistance',
        templates: 'Modèles',
        users: 'Équipe',
        webhooks: 'Webhooks',
    },
    /** What each permission allows (contacts.read → contacts_read). */
    permissions: {
        knowledge_manage:
            'Ajouter, actualiser et supprimer des sources de la base de connaissances Ora',
        knowledge_read: 'Voir la base de connaissances Ora',
        ai_manage:
            'Connecter des fournisseurs d’IA, modifier les prix, les paramètres et les profils Ora',
        ai_read: 'Voir les fournisseurs d’IA, modèles, prix et profils',
        api_keys_manage: 'Créer et révoquer des clés API',
        audit_read: 'Voir le journal d’audit',
        automations_manage:
            'Créer, modifier, activer et désactiver des automatisations',
        automations_read: 'Voir les automatisations',
        campaigns_create: 'Créer et modifier des brouillons de campagne',
        campaigns_delete: 'Supprimer ou archiver des campagnes',
        campaigns_pause: 'Mettre en pause et annuler des campagnes',
        campaigns_read: 'Voir les campagnes et les statistiques',
        campaigns_start: 'Démarrer et reprendre des campagnes',
        channels_manage:
            'Connecter des comptes WhatsApp et modifier les identifiants',
        channels_read: 'Voir les comptes et numéros WhatsApp',
        contacts_create: 'Créer des contacts',
        contacts_delete: 'Supprimer des contacts',
        contacts_export: 'Exporter des contacts',
        contacts_import: 'Importer des contacts depuis des fichiers',
        contacts_read: 'Voir les contacts, étiquettes et groupes',
        contacts_update: 'Modifier les contacts, étiquettes, groupes et notes',
        conversations_assign: 'Attribuer, fermer et rouvrir des conversations',
        conversations_read:
            'Voir les conversations qui vous sont attribuées ou non attribuées',
        conversations_read_all: 'Voir toutes les conversations',
        conversations_reply: 'Envoyer des messages dans les conversations',
        extensions_manage:
            'Installer et retirer des extensions du marché dans l’espace de travail',
        library_manage:
            'Modifier, partager et supprimer tous les fichiers d’équipe de la bibliothèque',
        library_read: 'Voir et utiliser la médiathèque',
        library_upload:
            'Ajouter des fichiers à la médiathèque et modifier ses propres fichiers',
        messages_send: 'Envoyer des messages via l’API développeur',
        partner_manage:
            'Créer et modifier des sous-clients, attribuer et ajuster des crédits, définir le tarif en crédits des modèles',
        partner_read:
            'Voir les sous-clients du fournisseur, leurs crédits et le tarif en crédits des modèles',
        partner_send:
            'Envoyer des notifications pour les sous-clients et consulter leur statut et les modèles (rien d’autre de l’API partenaire)',
        privacy_manage:
            'Demander l’export, l’anonymisation ou la suppression des données de l’entreprise',
        search_read:
            'Rechercher dans l’espace de travail (chaque type exige aussi sa propre autorisation de lecture)',
        segments_manage: 'Créer, modifier et supprimer des segments',
        segments_read: 'Voir les segments',
        settings_read: 'Voir les paramètres de l’espace de travail',
        settings_update: 'Modifier les paramètres de l’espace de travail',
        support_manage:
            'Répondre à toutes les demandes d’assistance de l’espace de travail, les fermer et les évaluer',
        templates_manage: 'Créer, supprimer et synchroniser des modèles',
        templates_read: 'Voir les modèles de message',
        users_manage:
            'Inviter des utilisateurs, changer les rôles et désactiver des comptes',
        webhooks_manage: 'Gérer les webhooks sortants',
    },
    invite: {
        button: 'Inviter',
        title: 'Inviter un membre',
        body: 'La personne reçoit un lien pour créer son compte. Les invitations expirent après 7 jours.',
        email: 'E-mail',
        emailInvalid: 'Saisissez une adresse e-mail valide.',
        role: 'Rôle',
        send: 'Envoyer l’invitation',
        emailed:
            'Une invitation a été envoyée par e-mail à {email}. Vous pouvez aussi partager ce lien :',
        noEmail:
            'L’e-mail n’est pas configuré. Partagez ce lien avec {email} ; il n’est affiché qu’une fois :',
        link: 'Lien d’invitation',
        copyLink: 'Copier le lien',
        linkCopied: 'Lien copié',
    },
    invitation: {
        empty: 'Aucune invitation en attente.',
        expires: 'Expire {when}',
        expired: 'Expirée',
        revoke: 'Révoquer',
        revokeConfirm: 'Révoquer l’invitation de {email} ?',
        revoked: 'Invitation révoquée',
    },
};
export default team;

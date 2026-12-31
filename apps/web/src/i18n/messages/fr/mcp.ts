import type { Messages } from '../en';

/** The MCP server: consent screen, connected apps, admin list. */
const mcp: Messages['mcp'] = {
    categories: {
        contacts: {
            name: 'Contacts',
            desc: 'Rechercher, ajouter, modifier et restaurer des contacts ; changer leur consentement ; étiquettes, groupes, segments, notes.',
        },
        inbox: {
            name: 'Boîte de réception',
            desc: 'Lire, répondre, attribuer, transférer et fermer des conversations ; envoyer les brouillons de l’IA ; notes internes, réponses rapides.',
        },
        messaging: {
            name: 'Messages',
            desc: 'Envoyer des messages WhatsApp et des modèles approuvés.',
        },
        templates: {
            name: 'Modèles et offres',
            desc: 'Lister les modèles, créer et modifier des brouillons de modèles et des offres.',
        },
        campaigns: {
            name: 'Campagnes',
            desc: 'Brouillons de campagne, contrôle, messages de test, lancement et programmation, pause, annulation ; résultats.',
        },
        automations: {
            name: 'Automatisations',
            desc: 'Créer des automatisations, les activer et les désactiver.',
        },
        webhooks: {
            name: 'Webhooks',
            desc: 'Configurer des points de terminaison webhook et les tester.',
        },
        library: {
            name: 'Médiathèque',
            desc: 'Voir les fichiers de l’espace de travail, les renommer, déplacer et partager ; dossiers.',
        },
        insights: {
            name: 'Recherche et analyses',
            desc: 'Vue d’ensemble et analyses, heures calmes, tarifs de Meta, parrainage, l’état des demandes de données et, pour les fournisseurs, l’utilisation de leurs clients ; recherche et vos notifications dans les domaines autorisés ici.',
        },
        market: {
            name: 'Market',
            desc: 'Voir les extensions du Market et leur état, leurs connexions et ce qu’elles ont ajouté, recommander une extension avec son lien vers le Market, voir et modifier les réglages non sensibles d’une extension installée (l’installation, l’achat et la suppression restent dans le Market).',
        },
        ai_profiles: {
            name: 'Profils IA',
            desc: 'Lire et modifier les profils IA ; confier une conversation à l’IA ou la reprendre.',
        },
        support: {
            name: 'Support',
            desc: 'Les tickets de support de votre espace de travail chez Messora : lire, ouvrir et répondre.',
        },
        departments: {
            name: 'Départements',
            desc: 'Départements, membres et routage ; transférer ou prendre des conversations et définir votre statut (votre propre système de routage et les réglages de l’entreprise restent dans le panneau).',
        },
        tickets: {
            name: 'Tickets',
            desc: 'Lire, ouvrir et modifier des tickets, écrire à leur contact et ajouter des notes.',
        },
        knowledge: {
            name: 'Base de connaissances',
            desc: 'Les sources, pages et réponses utilisées par votre IA : lire, ajouter et modifier.',
        },
        iys: {
            name: 'İYS',
            desc: 'Si l’İYS vous concerne, les désinscriptions à déclarer et ce qui manque aux modèles ; les identifiants ne sont jamais affichés.',
        },
        stores: {
            name: 'Boutiques',
            desc: 'Vos boutiques en ligne connectées et les commandes du client d’une conversation.',
        },
        workspace: {
            name: 'Espace de travail et équipe',
            desc: 'Paramètres, membres et rôles, utilisation de l’IA et tâches en échec. Lecture seule, sans adresses e-mail.',
        },
    },
    consent: {
        metaTitle: 'Connecter une application',
        title: '{client} souhaite travailler dans votre espace de travail Messora',
        subtitle:
            'Elle agira en votre nom, avec exactement les autorisations de votre rôle, jusqu’à ce que vous la déconnectiez.',
        verified: 'Application reconnue',
        unverified: 'Application non vérifiée',
        unverifiedBody:
            'Messora ne reconnaît pas cette application. Ne continuez que si vous avez lancé cette connexion vous-même et que vous faites confiance à l’application.',
        claims: 'Cette application se présente comme {brand}, mais ses codes sont envoyés à {host}, et non à {brand}. Ne continuez pas sans en être certain.',
        claimsMetadata:
            'Cette application se présente comme {brand}, mais ses informations proviennent de {host} et ses codes sont envoyés à {redirect}, et non à {brand}. Ne continuez pas sans en être certain.',
        metadataHost: 'Informations de l’application fournies par',
        workspace: 'Espace de travail',
        signedInAs: 'Connecté en tant que {name} · {email}',
        switch: 'Utiliser un autre espace de travail',
        accessTitle: 'Elle pourra',
        accessHint:
            'Uniquement dans les limites de votre rôle. La suppression de l’espace de travail, les membres et les rôles, la facturation, les clés API, les paramètres de sécurité et les exports de données ne sont jamais accessibles aux applications.',
        tools: '{count} outil|{count} outils',
        readOnly: 'Lecture seule',
        notInPlan: 'Non inclus dans votre forfait',
        noneForRole: 'Rien pour votre rôle',
        redirect: 'Vous serez ensuite redirigé vers {host}.',
        existing:
            'Vous avez déjà connecté cette application : autoriser de nouveau met à jour son accès.',
        approve: 'Autoriser l’accès',
        deny: 'Annuler',
        approving: 'Connexion…',
        planTitle: 'Votre forfait n’inclut pas le serveur MCP',
        planBody:
            'Changez le forfait de l’espace de travail pour connecter des applications d’IA comme Claude, ChatGPT ou Cursor.',
        errorTitle: 'Cette connexion ne peut pas aboutir',
        back: 'Retour à l’application',
        toPanel: 'Aller sur Messora',
        support:
            'Les sessions d’assistance ne peuvent pas connecter d’applications. Connectez-vous avec votre propre compte pour continuer.',
    },
    page: {
        endpointTitle: 'Adresse MCP',
        endpointHint:
            'Ajoutez cette adresse à votre application d’IA comme serveur MCP distant (connecteur personnalisé). L’application ouvre alors Messora pour que vous puissiez l’autoriser.',
        copy: 'Copier',
        copied: 'Adresse copiée',
        howTitle: 'Comment se connecter',
        how: {
            claude: 'Settings → Connectors → Add custom connector, collez l’adresse.',
            chatgpt:
                'Settings → Apps & Connectors → Create (mode développeur), collez l’adresse, authentification OAuth.',
            cursor: 'Settings → Tools & MCP → New MCP server, saisissez l’adresse comme url.',
            vscode: 'Command Palette → « MCP: Add Server » → HTTP, collez l’adresse.',
        },
        packsTitle: 'Packs d’outils',
        packsHint:
            'Avec tous les packs, {count} outils sont à votre disposition.',
        locked: 'Non inclus',
        notInstalled: 'Non installé',
        paused: 'En pause',
        requiresInactive: 'Nécessite une autre extension',
        mine: 'Mes applications',
        workspace: 'Tous les membres',
        listTitle: 'Applications connectées',
        columns: {
            app: 'Application',
            member: 'Membre',
            access: 'Accès',
            lastUsed: 'Dernière utilisation',
            calls: 'Appels',
            connected: 'Connectée le',
            status: 'Statut',
        },
        active: 'Connectée',
        revoked: 'Déconnectée',
        never: 'Jamais',
        disconnect: 'Déconnecter',
        confirmTitle: 'Déconnecter {client} ?',
        confirmBody:
            'L’application perd immédiatement l’accès. Elle ne pourra se reconnecter qu’après une nouvelle autorisation.',
        disconnected: 'Application déconnectée',
        emptyTitle: 'Aucune application connectée pour le moment',
        emptyBody:
            'Ajoutez l’adresse MCP à Claude, ChatGPT, Cursor ou une autre application d’IA pour travailler avec Messora depuis celle-ci.',
        unverified: 'Non vérifiée',
        all: 'Tous les packs',
    },
    admin: {
        title: 'Connexions MCP',
        description:
            'Applications d’IA connectées aux espaces de travail via le serveur MCP ; déconnectez celles que vous voulez.',
        search: 'Application, e-mail du membre ou entreprise',
        active: 'Connexions actives',
        tenants: 'Entreprises',
        calls: 'Appels d’outils',
        status: { all: 'Toutes', active: 'Connectée', revoked: 'Déconnectée' },
        columns: {
            company: 'Entreprise',
            app: 'Application',
            member: 'Membre',
            access: 'Accès',
            lastUsed: 'Dernière utilisation',
            calls: 'Appels',
            connected: 'Connectée le',
            status: 'Statut',
        },
        revoke: 'Déconnecter',
        confirmTitle: 'Déconnecter cette application ?',
        confirmBody:
            'Tous les jetons de la connexion expirent immédiatement ; le journal d’audit de l’espace de travail l’enregistre.',
        revoked: 'Déconnectée',
        empty: 'Aucune connexion',
    },
    gate: {
        title: 'MCP d’administration',
        description:
            'Connectez une app d’IA comme Claude au panneau d’administration : elle trie les erreurs, traite le support et lit les chiffres, en votre nom.',
        endpointTitle: 'Adresse MCP d’administration',
        endpointHint:
            'Ajoutez cette adresse dans votre app d’IA comme serveur MCP distant (connecteur personnalisé). L’app ouvre ce panneau pour que vous l’autorisiez ; la connexion à deux facteurs est obligatoire.',
        warning:
            'Les réponses aux tickets écrites par l’app partent aussitôt par e-mail aux clients. Chaque appel d’outil, lectures comprises, est inscrit au journal d’audit.',
        toolsTitle: 'Outils',
        groups: {
            errors: 'Erreurs',
            mobile: 'App mobile',
            support: 'Support',
            companies: 'Entreprises et utilisateurs',
            system: 'Système',
            google: 'Google et acquisition',
        },
        readOnly: 'Lecture seule',
        writes: 'Modifie des données',
        connectionsTitle: 'Connexions',
        columns: {
            app: 'App',
            admin: 'Administrateur',
            calls: 'Appels',
            lastUsed: 'Dernière utilisation',
            connected: 'Connectée',
            status: 'Statut',
        },
        mine: 'Vous',
        status: { active: 'Connectée', revoked: 'Déconnectée' },
        revoke: 'Déconnecter',
        confirmTitle: 'Déconnecter cette app ?',
        confirmBody:
            'Tous les jetons de la connexion expirent aussitôt ; il faudra autoriser l’app de nouveau.',
        revoked: 'Connexion terminée',
        empty: 'Aucune app connectée pour l’instant',
        consent: {
            metaTitle: 'Connecter une app au panneau d’administration',
            title: '{client} souhaite travailler dans le panneau d’administration Messora',
            subtitle:
                'Elle agira en votre nom, avec les droits d’administrateur de la plateforme, jusqu’à ce que vous la déconnectiez. La connexion à deux facteurs reste obligatoire.',
            accessTitle: 'Elle pourra',
            accessHint:
                'La facturation, les paiements, les offres, les comptes administrateur et les réglages ne sont jamais accessibles aux apps.',
            reply: 'Les réponses de support qu’elle écrit partent aussitôt aux clients.',
        },
    },
    via: 'via {client} (MCP)',
};

export default mcp;

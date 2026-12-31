import type { Messages } from '../en';

const aiApps: Messages['aiApps'] = {
    packs: {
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
            desc: 'Départements, membres et routage ; transférer ou prendre des conversations et définir votre statut (le classificateur et les réglages de l’entreprise restent dans le panneau).',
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
    title: 'Applications IA',
    heroTitle: 'Travaillez avec Messora depuis votre application IA',
    heroBody:
        'Demandez à Claude, ChatGPT ou Cursor qui attend une réponse, ou faites-leur préparer une campagne. Ils travaillent dans cet espace de travail en votre nom, avec les droits de votre rôle.',
    connect: 'Connecter une application',
    connectHint:
        'À faire une seule fois par application, de préférence sur votre ordinateur.',
    other: 'Une autre application',
    otherNote: 'Toute application acceptant un serveur MCP distant',
    claudeCodeNote: 'Dans le terminal',
    setupTitle: 'Connecter {app}',
    step: {
        copy: 'Copiez votre adresse Messora',
        run: 'Exécutez ceci dans le terminal',
        add: 'Ajoutez-la dans {app}',
        addOther: 'Ajoutez-la dans l’application',
        allow: 'Autorisez-la dans Messora',
        allowBody:
            'L’application ouvre Messora dans le navigateur. Connectez-vous, vérifiez ce qu’elle peut faire et choisissez « Autoriser l’accès ».',
        done: 'Elle apparaît ensuite ici et vous pouvez la déconnecter à tout moment.',
    },
    how: {
        other: 'Cherchez « serveur MCP distant » ou « connecteur personnalisé » dans ses réglages et collez l’adresse. Si elle demande une authentification, choisissez OAuth.',
        claude: 'Settings → Connectors → Add custom connector, collez l’adresse.',
        chatgpt:
            'Settings → Apps & Connectors → Create (mode développeur), collez l’adresse, authentification OAuth.',
        cursor: 'Settings → Tools & MCP → New MCP server, saisissez l’adresse comme url.',
        vscode: 'Command Palette → « MCP: Add Server » → HTTP, collez l’adresse.',
    },
    copy: 'Copier',
    copied: 'Copié',
    send: 'Envoyer à mon ordinateur',
    connected: 'Applications connectées',
    none: 'Aucune application connectée.',
    mine: 'Mes applications',
    everyone: 'Tous les membres',
    lastUsed: 'Dernière utilisation {when}',
    neverUsed: 'Pas encore utilisée',
    ended: 'Déconnectée',
    unverified: 'Non vérifiée',
    unverifiedBody:
        'Messora ne reconnaît pas cette application. Déconnectez-la si vous ne l’avez pas connectée vous-même.',
    may: 'Elle peut utiliser',
    facts: {
        member: 'Membre',
        since: 'Connectée',
        used: 'Dernière utilisation',
        calls: 'Requêtes jusqu’ici',
        host: 'Adresse',
    },
    disconnect: 'Déconnecter',
    confirmTitle: 'Déconnecter {app} ?',
    confirmBody:
        'L’application perd immédiatement l’accès. Elle ne pourra se reconnecter qu’après une nouvelle autorisation.',
    disconnected: 'Application déconnectée.',
    can: 'Ce que les applications peuvent faire',
    canHint:
        'En connectant une application, vous choisissez ce qu’elle obtient. Les suppressions, les membres et rôles, les paiements, les réglages de sécurité et les exports de données ne sont jamais ouverts aux applications.',
    readOnly: 'Lecture seule',
    notInPlan: 'Non inclus dans votre forfait',
    notForRole: 'Rien pour votre rôle',
    keptTitle: 'Votre forfait ne l’inclut plus',
    keptBody:
        'Les applications ci-dessous ne peuvent pas fonctionner pour le moment. Vous pouvez toujours les déconnecter.',
};

export default aiApps;

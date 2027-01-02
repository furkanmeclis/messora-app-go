import type { Messages } from '../en';

const platform: Messages['platform'] = {
    iys: {
        nav: 'İYS',
        title: 'Obligation İYS',
        description:
            'Si les modèles marketing vers des numéros turcs (+90) exigent l’extension İYS ou un consentement enregistré, et quelles entreprises en sont exemptées.',
        requirement: 'Obligation',
        requirementHint:
            'Activée : une entreprise sans l’extension İYS n’envoie des modèles marketing aux numéros +90 qu’aux personnes ayant un consentement enregistré. Désactivée par défaut.',
        on: 'Activée',
        off: 'Désactivée',
        turnOn: 'Activer l’obligation',
        turnOff: 'Désactiver l’obligation',
        turnOnWarning:
            'Le marketing vers des numéros +90 sans consentement enregistré s’arrête immédiatement pour toute entreprise sans extension İYS ni exemption.',
        exemptCount: '{n} entreprises sont exemptées.',
        saved: 'Obligation İYS modifiée',
        exemptions: 'Entreprises exemptées',
        exemptionsHint:
            'Exemptez une entreprise depuis sa page (onglet Réglages).',
        noExemptions: 'Aucune entreprise n’est exemptée.',
        tenantTitle: 'İYS',
        tenantHint:
            'Si cette entreprise a besoin de l’extension İYS pour les messages marketing.',
        required: 'İYS requis',
        notRequired: 'İYS non requis',
        exempt: 'Exemptée',
        configured: 'Connexion testée',
        extension: 'Extension : {state}',
        states: {
            active: 'active',
            not_installed: 'non installée',
            not_entitled: 'non incluse',
            paused: 'en pause',
            requires_inactive: 'nécessite une autre extension',
            none: 'aucune',
        },
        reason: 'Raison : {reason}',
        exemptAction: 'Exempter de l’İYS',
        unexempt: 'Retirer l’exemption',
        exemptHint:
            'Consigné dans les journaux d’audit de la plateforme et de l’entreprise.',
        exempted: 'Entreprise exemptée de l’İYS',
        unexempted: 'Exemption retirée',
    },
    name: 'Administrateur de la plateforme',
    nav: {
        techProvider: 'Meta Tech Provider',
        overview: 'Vue d’ensemble',
        tenants: 'Entreprises',
        users: 'Comptes',
        settings: 'Paramètres de la plateforme',
        metaRates: 'Grille tarifaire Meta',
        aiPrices: 'Tarifs Ora',
        audit: 'Journal d’audit',
        signOut: 'Se déconnecter',
        sections: {
            today: 'Aujourd’hui',
            customers: 'Clients',
            support: 'Assistance',
            revenue: 'Revenus',
            growth: 'Croissance',
            product: 'Produit',
            health: 'Santé',
            settings: 'Paramètres',
        },
        account: 'Mon compte',
        userMenu: 'Menu du compte',
        privacy: 'Confidentialité',
        supportAccess: 'Journal des accès d’assistance',
        collections: 'Encaissements',
        documents: 'Documents',
        promotions: 'Promotions',
        acquisition: 'Acquisition',
        visitors: 'Visiteurs',
        prices: 'Tarifs',
        mobileApp: 'Application mobile',
        systemStatus: 'État du système',
        mcp: 'MCP',
        fxRate: 'Taux de la banque centrale',
        revenueSummary: 'Synthèse',
        tabs: {
            transfer: 'Virement',
            card: 'Carte',
            paytr: 'Journaux PayTR',
            sources: 'Sources',
            server: 'Serveur',
            mobile: 'Mobile',
        },
    },
    login: {
        metaTitle: 'Connexion administrateur de la plateforme',
        title: 'Administrateur de la plateforme',
        description:
            'Connectez-vous pour gérer les entreprises et les paramètres de Messora.',
        submit: 'Se connecter',
        verifyTitle: 'Double authentification',
        verifyDescription:
            'Saisissez le code à 6 chiffres de votre application d’authentification, ou un code de récupération.',
        verifySubmit: 'Vérifier',
        useRecovery: 'Utiliser un code de récupération',
        useApp: 'Utiliser l’application d’authentification',
        bootstrapHint:
            'Aucun administrateur de la plateforme n’existe encore. Ouvrez le lien affiché par `messora migrate`, ou exécutez `messora admin create`.',
    },
    bootstrap: {
        metaTitle: 'Créer l’administrateur de la plateforme',
        title: 'Créer le premier administrateur de la plateforme',
        description:
            'Ce lien à usage unique crée le compte qui gère la plateforme. La double authentification est configurée ensuite.',
        submit: 'Créer l’administrateur',
        missing:
            'Ce lien est incomplet. Utilisez le lien complet du journal de migration.',
        done: 'Un administrateur de la plateforme existe déjà. Connectez-vous plutôt.',
    },
    enroll: {
        metaTitle: 'Configurer la double authentification',
        title: 'Configurer la double authentification',
        description:
            'Les administrateurs de la plateforme doivent utiliser une application d’authentification. Scannez le code, puis saisissez le code à 6 chiffres affiché.',
        start: 'Afficher le QR code',
        secret: 'Ou saisissez cette clé : {secret}',
        code: 'Code de l’application',
        confirm: 'Activer',
        codesTitle: 'Enregistrez vos codes de récupération',
        codesBody:
            'Chaque code permet de vous connecter une fois si vous perdez votre téléphone. Ils ne sont affichés que maintenant.',
        continue: 'Continuer vers le panneau',
    },
    overview: {
        title: 'Vue d’ensemble',
    },
    tenants: {
        title: 'Entreprises',
        description:
            'Tous les espaces de travail de la plateforme, du plus récent au plus ancien.',
        search: 'Rechercher par nom, adresse ou domaine',
        allStatuses: 'Tous les statuts',
        region: {
            source: {
                owner: 'choisie par le propriétaire',
                signup: 'choisie à l’inscription',
                derived: 'déduite de la langue',
                admin: 'définie par un admin',
                backfill: 'remplie automatiquement',
            },
            allRegions: 'Toutes les régions',
            allSources: 'Toute origine',
            needsReview: 'À vérifier',
            change: 'Modifier',
            confirm: 'Confirmer',
            title: 'Modifier la région de l’entreprise',
            warning:
                'La région détermine la devise et la taxe. Les documents existants gardent leur devise ; les nouvelles factures pro forma utilisent la devise et la taxe de la nouvelle région. Les deux journaux d’audit enregistrent le changement et sa raison.',
            country: 'Pays',
            reason: 'Raison',
            save: 'Modifier la région',
        },
        create: 'Nouvelle entreprise',
        empty: 'Aucune entreprise ne correspond.',
        more: 'Charger plus',
        columns: {
            name: 'Entreprise',
            address: 'Adresse',
            status: 'Statut',
            subscription: 'Abonnement',
            members: 'Membres',
            created: 'Créée le',
            region: 'Région',
        },
        status: {
            active: 'Active',
            suspended: 'Suspendue',
            deleted: 'Supprimée',
        },
        subscription: {
            trial: 'Essai',
            active: 'Actif',
            past_due: 'Impayé',
            read_only: 'Lecture seule',
            canceled: 'Résilié',
        },
        trialEnds: 'Fin de l’essai {date}',
        createTitle: 'Nouvelle entreprise',
        createDescription:
            'Ouvre l’espace de travail sur son propre sous-domaine. Avec une adresse de propriétaire, une invitation est envoyée immédiatement.',
        name: 'Nom de l’entreprise',
        slug: 'Adresse',
        ownerEmail: 'E-mail du propriétaire (facultatif)',
        trialDays: 'Jours d’essai',
        trialDaysHint: '0 démarre sans essai.',
        language: 'Langue de l’espace de travail',
        created: 'Entreprise créée.',
        acceptLink: 'Lien d’invitation (affiché une seule fois)',
        acceptLinkHint:
            'Il a été envoyé par e-mail si l’e-mail est configuré. Sinon, partagez-le.',
        copy: 'Copier',
        copied: 'Copié.',
    },
    tenant: {
        back: 'Toutes les entreprises',
        open: 'Ouvrir le panneau',
        details: 'Détails',
        detailsHint: 'Nom, état de l’abonnement et essai de l’entreprise.',
        rename: 'Renommer',
        save: 'Enregistrer',
        saved: 'Enregistré.',
        trialEnd: 'Fin de l’essai',
        clearTrial: 'Effacer',
        noTrial: 'Pas de fin d’essai',
        subscription: 'Abonnement',
        suspend: 'Suspendre',
        unsuspend: 'Lever la suspension',
        suspendTitle: 'Suspendre {name} ?',
        suspendBody:
            'Toutes les adresses de l’entreprise répondent « suspendue » jusqu’à la levée de la suspension. Ses données sont conservées.',
        reason: 'Motif',
        suspended: 'Suspendue : {reason}',
        unsuspended: 'Suspension levée.',
        inviteOwner: 'Inviter un propriétaire',
        inviteTitle: 'Inviter un propriétaire',
        invited: 'Invitation créée.',
        domains: 'Domaines',
        addDomain: 'Ajouter un domaine personnalisé',
        domainName: 'Domaine',
        domainHint: 'par ex. panel.example.com',
        verify: 'Vérifier maintenant',
        makePrimary: 'Définir comme adresse principale',
        remove: 'Retirer',
        removeTitle: 'Retirer {domain} ?',
        removeBody: 'L’entreprise ne répond plus à cette adresse.',
        removeAddress: 'Retirer l’adresse',
        removeMain:
            'C’est l’adresse principale : les liens et e-mails utiliseront l’adresse restante de l’entreprise ou l’adresse partagée.',
        dnsRecords: 'Enregistrements DNS',
        primary: 'Principale',
        verified: 'Vérifié',
        pending: 'En attente du DNS',
        subdomain: 'Sous-domaine',
        notServing: 'Ne répond pas (forfait)',
        hosting: 'Adresses',
        addressesHint:
            'L’entreprise fonctionne à l’adresse partagée et à ses propres adresses. Chacune des siennes peut être retirée.',
        sharedHint:
            'Ouverte à toutes les entreprises, ne peut pas être retirée.',
        ownHosts: 'Adresses propres (Enterprise)',
        sharedOnly: 'Adresse partagée uniquement',
        sharedUrl: 'Adresse partagée',
        linksUrl: 'Liens et e-mails',
        subdomainSlug: 'Nom du sous-domaine',
        subdomainEnable: 'Activer le sous-domaine',
        subdomainRename: 'Renommer le sous-domaine',
        subdomainSaved: 'Sous-domaine enregistré.',
        ownHostsKurumsal:
            'Les adresses propres (sous-domaine et domaines personnalisés) sont réservées au forfait Enterprise. Cette entreprise fonctionne sur l’adresse partagée.',
        ownHostsPaused:
            'Le forfait n’inclut plus les adresses propres : elles sont conservées mais ne répondent pas, et reviennent avec le forfait Enterprise.',
        custom: 'Personnalisé',
        dns: {
            intro: 'Ajoutez ces deux enregistrements dans le panneau DNS du domaine (Spaceship, GoDaddy, Cloudflare, …).',
            routing: '1. Routage',
            routingHint: 'Dirige les visiteurs vers Messora.',
            verification: '2. Vérification de propriété',
            verificationHint:
                'Prouve que le domaine vous appartient. Une fois ajouté, cliquez sur « Vérifier maintenant ».',
            type: 'Type',
            host: 'Nom (Host)',
            value: 'Valeur',
            fullName: 'Nom complet : {name}',
            hostWarning:
                'Saisissez uniquement le nom court. La plupart des panneaux ajoutent {zone} d’eux-mêmes ; le nom complet créerait l’enregistrement sous un mauvais nom.',
            apex: 'Il s’agit d’un domaine racine : la plupart des panneaux refusent un CNAME sur @. Utilisez un enregistrement ALIAS/ANAME si votre fournisseur en propose un, ou ajoutez une sous-adresse comme www.',
            lastCheck: 'Dernière vérification {time} : {error}',
            verified:
                'Propriété vérifiée. L’adresse fonctionne tant que l’enregistrement de routage reste en place.',
        },
        txtHint:
            'Ajoutez cet enregistrement TXT chez le fournisseur DNS du domaine, puis cliquez sur « Vérifier maintenant » :',
        support: 'Accès d’assistance',
        supportTitle: 'Ouvrir le panneau de l’entreprise',
        supportBody:
            'Une session limitée dans le temps, consignée dans le journal d’audit de l’entreprise ; son panneau affiche une bannière pendant toute la durée.',
        supportReason: 'Motif (affiché à l’entreprise)',
        supportMinutes: 'Minutes',
        supportWrite: 'Autoriser les modifications (sinon lecture seule)',
        supportStart: 'Ouvrir le panneau',
        supportStarted: 'Session d’assistance ouverte dans un nouvel onglet.',
        members: '{count} membre|{count} membres',
    },
    users: {
        region: 'Région',
        title: 'Comptes',
        description: 'Les personnes de toutes les entreprises.',
        search: 'Rechercher par e-mail ou nom',
        empty: 'Aucun compte ne correspond.',
        columns: {
            name: 'Nom',
            email: 'E-mail',
            status: 'Statut',
            memberships: 'Entreprises',
            lastLogin: 'Dernière connexion',
        },
        admin: 'Administrateur de la plateforme',
        unverified: 'Non vérifié',
        resetRequired: 'Nouveau mot de passe requis',
        mfa: '2FA',
        locked: 'Verrouillé',
        active: 'Actif',
        disabled: 'Désactivé',
        never: 'Jamais',
    },
    purge: {
        button: 'Supprimer définitivement',
        section: 'Suppression définitive',
        sectionHint: 'Pour les tests et les essais. Irréversible.',
        suspendFirst: 'Suspendez d’abord l’entreprise pour la supprimer.',
        title: 'Supprimer définitivement {name} ?',
        companyBody:
            'Tous les enregistrements, fichiers et données de recherche de l’entreprise sont supprimés. Personne ne reçoit d’e-mail ni de notification. C’est irréversible.',
        endedBody:
            'Supprime les contacts, conversations et fichiers de l’espace de travail ainsi que les comptes qui n’appartiennent qu’à lui. La date et les paiements sont vérifiés à nouveau juste avant la suppression. Cette action est irréversible.',
        keepsRecords:
            'Les factures, paiements et contrats acceptés que la loi impose de conserver sont gardés.',
        accountBody:
            'Le compte et tout ce qui y est lié sont supprimés. Ce que la personne a écrit dans les entreprises reste sans nom. C’est irréversible.',
        checking: 'Comptage de ce qui serait supprimé…',
        checkFailed: 'Le comptage a échoué. Réessayez.',
        again: 'Réessayer',
        rows: 'Enregistrements',
        files: 'Fichiers',
        search: 'Données de recherche',
        accounts: 'Comptes',
        tables: 'Afficher {count} table|Afficher {count} tables',
        includeAccounts:
            'Supprimer aussi {count} compte présent uniquement dans cette entreprise|Supprimer aussi {count} comptes présents uniquement dans cette entreprise',
        includeAccountsHint:
            'Si désactivé, ces comptes restent sans entreprise.',
        type: 'Saisissez {value} pour confirmer',
        running: 'Suppression…',
        done: '{name} a été supprimé définitivement.',
        failed: 'La suppression n’est pas terminée. Vous pouvez la relancer.',
        blocked: 'Suppression impossible',
        blockers: {
            first_company: 'C’est l’entreprise de la plateforme elle-même.',
            company_active: 'L’entreprise est active. Suspendez-la d’abord.',
            issued_invoices:
                'Elle a {count} facture émise.|Elle a {count} factures émises.',
            received_payments:
                'Elle a {count} paiement reçu.|Elle a {count} paiements reçus.',
            platform_admin:
                'Ce compte est administrateur de la plateforme. Retirez d’abord cet accès.',
            sole_owner:
                'Seul propriétaire de {count} entreprise. Nommez un autre propriétaire ou supprimez d’abord cette entreprise.|Seul propriétaire de {count} entreprises. Nommez d’autres propriétaires ou supprimez d’abord ces entreprises.',
            not_due:
                'L’espace de travail est de nouveau actif ou sa date n’est pas arrivée.',
            payment_pending:
                'Un paiement de cette entreprise est en cours de traitement. Traitez-le d’abord.',
        },
    },
    user: {
        back: 'Tous les comptes',
        memberships: 'Appartenances',
        none: 'Membre d’aucune entreprise.',
        companies: 'Entreprises',
        twoFactor: 'Double authentification',
        sessions: 'Sessions ouvertes',
        sessionsHint: 'Où la personne est connectée en ce moment.',
        noSessions: 'Aucune session ouverte.',
        mobileApp: 'Application mobile',
        devices: 'Appareils avec l’application',
        joined: 'Arrivé le {date}',
        account: 'Compte',
        number: 'Numéro de compte',
        signIn: 'Méthodes de connexion',
        password: 'Mot de passe',
        passwordSet: 'Défini',
        linked: 'Comptes liés',
        history: 'Actions d’administration',
        historyHint: 'Ce que l’équipe de la plateforme a fait sur ce compte.',
        noHistory: 'Rien n’a été fait sur ce compte.',
        disable: 'Désactiver le compte',
        enable: 'Activer le compte',
        disableTitle: 'Désactiver {email} ?',
        disableBody:
            'La personne est déconnectée partout et ne peut se connecter à aucune entreprise tant que vous n’avez pas réactivé le compte.',
        resetMfa: 'Réinitialiser la double authentification',
        resetMfaTitle: 'Réinitialiser la double authentification de {email} ?',
        resetMfaBody:
            'Uniquement pour une personne qui a perdu son appareil et ses codes de récupération. Vérifiez d’abord son identité par un autre canal que celui de la demande.',
        resetMfaCheck: 'Comment l’identité a-t-elle été vérifiée ?',
        resetMfaCheckExample:
            'P. ex. rappel au numéro enregistré de l’entreprise, numéro fiscal comparé',
        resetMfaCheckHint:
            'Au moins 10 caractères. Visible uniquement dans le journal d’audit de la plateforme. N’écrivez ni numéro d’identité ni contenu de document.',
        resetMfaReasonExample:
            'P. ex. téléphone et codes de récupération perdus',
        resetMfaReasonHint:
            'Au moins 10 caractères. L’entreprise de la personne la voit aussi dans son journal d’audit.',
        resetMfaSummary:
            '{email} : toutes les sessions se ferment, la personne reçoit par e-mail un lien pour un nouveau mot de passe et reconfigure la double authentification à la prochaine connexion.',
        resetMfaDoneTitle: 'Double authentification réinitialisée',
        resetMfaDone:
            'Un e-mail a été envoyé à {email}. Avec le lien, la personne définit un nouveau mot de passe et se connecte.',
        forceReset: 'Exiger un nouveau mot de passe',
        forceResetTitle: 'Exiger un nouveau mot de passe ?',
        forceResetBody:
            'Toutes les sessions se ferment et un lien de réinitialisation est envoyé. La connexion fonctionne de nouveau avec le nouveau mot de passe. La double authentification reste active : cela n’aide pas une personne qui a perdu son appareil d’authentification.',
        done: 'Terminé.',
    },
    support: {
        title: 'Sessions d’assistance',
        description:
            'Chaque ouverture du panneau d’une entreprise par un administrateur de la plateforme.',
        empty: 'Aucune session d’assistance pour le moment.',
        columns: {
            company: 'Entreprise',
            admin: 'Administrateur',
            reason: 'Motif',
            access: 'Accès',
            window: 'Plage horaire',
        },
        end: 'Terminer maintenant',
        ended: 'Terminée.',
        active: 'Active',
        readOnly: 'Lecture seule',
        write: 'Modifications autorisées',
    },
    settings: {
        title: 'Paramètres de la plateforme',
        description: 'Paramètres qui s’appliquent à toute la plateforme.',
        signup: 'Inscription libre',
        signupHint:
            'Tout le monde peut ouvrir une entreprise (essai de 14 jours) sur l’adresse de la plateforme.',
        addresses: 'Adresses',
        baseDomain: 'Domaine de base',
        adminUrl: 'Panneau d’administration',
        platformUrl: 'Adresse d’inscription',
        configured: 'Configuré',
        notConfigured: 'Non configuré',
        replyTo: 'Adresse de réponse',
        replyToHint:
            'Destination des réponses aux e-mails de la plateforme (facultatif).',
        saved: 'Paramètres enregistrés.',
        notSet: 'Non défini',
    },
    metaRates: {
        title: 'Grille tarifaire Meta',
        description:
            'Une seule grille tarifaire pour toute la plateforme ; chaque entreprise calcule le prix de ses messages avec elle.',
    },
    aiPrices: {
        title: 'Tarifs Ora',
        description:
            'Une seule table de prix pour toute la plateforme ; les coûts Ora de chaque entreprise sont calculés à partir d’elle.',
    },
    audit: {
        title: 'Journal d’audit',
        description:
            'Les actions des administrateurs de la plateforme, de la plus récente à la plus ancienne.',
        empty: 'Aucune entrée.',
        columns: {
            when: 'Quand',
            who: 'Qui',
            action: 'Action',
            company: 'Entreprise',
            details: 'Détails',
        },
        more: 'Charger plus',
    },
    techProvider: {
        statuses: { ok: 'OK', warning: 'Avertissement', error: 'Erreur' },
        title: 'Meta Tech Provider',
        description:
            'L’application Meta de Messora, avec laquelle les entreprises connectent WhatsApp via l’inscription intégrée (« Se connecter avec Meta »).',
        switch: 'Se connecter avec Meta',
        ownApp: 'Application Meta de l’entreprise',
        ownAppHint:
            'Si activé, les entreprises peuvent aussi se connecter manuellement avec leur propre application Meta. Sinon, les nouveaux numéros se connectent uniquement via Meta ; les numéros déjà connectés continuent de fonctionner.',
        switchHint:
            'Une fois activé, chaque entreprise voit « Se connecter avec Meta ». Activez-le uniquement après que Meta a approuvé Messora comme Tech Provider. Le désactiver interrompt aussi les événements des entreprises connectées de cette manière.',
        ready: 'Configuré',
        incomplete: 'Incomplet',
        app: 'Application Meta de Messora',
        appHint:
            'App ID et App secret (App settings → Basic), la configuration de l’inscription intégrée (Facebook Login for Business → Configurations) et un jeton d’utilisateur système de l’entreprise Messora. Les secrets sont stockés chiffrés et ne sont jamais affichés.',
        appId: 'App ID',
        configurationId: 'ID de configuration de l’inscription intégrée',
        businessId: 'ID du portefeuille business',
        businessIdHint:
            'L’entreprise Meta de Messora. Nos propres numéros sont listés à partir de ses comptes WhatsApp.',
        appSecret: 'App secret',
        systemToken: 'Jeton d’utilisateur système',
        secretPlaceholder: 'Laisser vide pour conserver',
        version: 'Version de la Graph API',
        scopes: 'L’App Review doit accorder : {scopes}.',
        saved: 'Paramètres Tech Provider enregistrés.',
        webhook: 'Webhook',
        webhookHint:
            'Saisissez ces valeurs dans WhatsApp → Configuration de l’application et abonnez les champs (au moins messages). Toutes les entreprises connectées via Messora utilisent cette adresse unique.',
        callbackUrl: 'URL de callback',
        verifyToken: 'Jeton de vérification',
        rotate: 'Nouveau jeton de vérification',
        unrouted:
            'Événements pour des comptes inconnus depuis le démarrage de l’API : {count}',
        test: 'Tester avec Meta',
        testHint:
            'Vérifie les identifiants de l’application et le jeton d’utilisateur système (debug_token), l’ID de configuration et l’abonnement webhook de l’application.',
        testButton: 'Tester',
        coexistence: {
            title: 'Numéros qui restent sur le téléphone (coexistence)',
            hint: 'Les entreprises peuvent connecter un numéro tout en continuant à l’utiliser dans l’application WhatsApp Business. Ne l’activez pas pour les clients avant un test réussi avec un vrai numéro turc. La désactivation ne touche pas les numéros connectés.',
            nobody: 'Activé, mais aucun espace de travail n’est choisi ; personne ne le voit.',
        },
        keys: {
            coexistence: 'Numéros qui restent sur le téléphone',
            app: 'Application',
            configuration: 'Configuration',
            system_user_token: 'Jeton d’utilisateur système',
            webhook: 'Webhook',
        },
        codes: {
            tp_coexistence_ok:
                'L’application est abonnée à tous les champs webhook nécessaires à ces numéros.',
            tp_coexistence_fields:
                'Pour ces numéros, abonnez aussi le webhook à : {missing}.',
            tp_app_ok: 'Meta a accepté l’App ID et l’App secret.',
            tp_app_missing:
                'Saisissez l’App ID et l’App secret de l’application Meta de Messora.',
            tp_app_invalid:
                'Meta a refusé les identifiants de l’application : {detail}',
            tp_configuration_ok:
                'Un ID de configuration de l’inscription intégrée est défini.',
            tp_configuration_missing:
                'Créez une configuration d’inscription intégrée et saisissez son ID.',
            tp_system_token_ok:
                'Le jeton d’utilisateur système est valide avec toutes les autorisations.',
            tp_system_token_missing:
                'Aucun jeton d’utilisateur système de l’entreprise Messora n’est enregistré.',
            tp_system_token_invalid:
                'Selon Meta, le jeton d’utilisateur système n’est pas valide : {detail}',
            tp_system_token_other_app:
                'Le jeton d’utilisateur système appartient à l’application {token_app}, et non à {app_id}.',
            tp_system_token_scopes:
                'Il manque {missing} au jeton d’utilisateur système.',
            tp_subscription_ok:
                'Le webhook de l’application pointe vers l’adresse Tech Provider de Messora.',
            tp_subscription_missing:
                'L’application n’a pas de webhook pour les comptes WhatsApp Business ; saisissez {callback_url} avec le jeton de vérification.',
            tp_subscription_url:
                'Le webhook de l’application pointe vers {current}, et non vers {callback_url}.',
            tp_subscription_inactive:
                'Le webhook WhatsApp de l’application n’est pas actif.',
            tp_subscription_fields:
                'Le webhook de l’application n’est pas abonné au champ messages.',
            tp_subscription_error:
                'Meta n’a pas renvoyé les abonnements webhook de l’application : {detail}',
        },
    },
};
export default platform;

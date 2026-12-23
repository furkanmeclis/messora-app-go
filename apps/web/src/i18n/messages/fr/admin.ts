import type { Messages } from '../en';

/** The platform admin panel's shell, lists and settings. */
const admin: Messages['admin'] = {
    shell: {
        home: 'Accueil de l’administration de la plateforme',
        detail: 'Détails',
        shortcuts: 'Raccourcis clavier',
        language: 'Langue',
        light: 'Clair',
        dark: 'Sombre',
        system: 'Système',
    },
    nav: {
        failedJobs: 'Tâches en échec',
        onboardings: 'Intégrations Tech Provider',
    },
    table: {
        all: 'Tous',
        status: 'Statut',
        dates: 'Dates',
        from: 'Du',
        to: 'Au',
        clearDates: 'Effacer les dates',
        clearFilters: 'Effacer les filtres',
        filters: 'Filtres',
        reasonHint: 'Saisissez au moins {min} caractères.',
        csv: 'CSV',
        open: 'Ouvrir',
        details: 'Détails',
        copyId: 'Copier l’ID',
        emptyHint: 'Essayez une autre recherche ou effacez les filtres.',
    },
    tenants: {
        allPlans: 'Tous les forfaits',
        allSubscriptions: 'Tous les abonnements',
        noPlan: 'Aucun forfait (par défaut)',
        visit: 'Ouvrir le panneau de l’entreprise',
    },
    users: {
        anyMfa: '2FA : tous',
        mfaOn: '2FA activée',
        mfaOff: '2FA désactivée',
        anyRole: 'Tous les rôles',
        notAdmin: 'Pas administrateur de la plateforme',
        copyEmail: 'Copier l’adresse e-mail',
    },
    audit: {
        search: 'Rechercher un administrateur, une action ou des modifications',
        allAreas: 'Tous les domaines',
        filterAction: 'Uniquement cette action',
        entity: 'Élément',
        areas: {
            tenant: 'Entreprises',
            domain: 'Domaines',
            support: 'Support',
            user: 'Comptes',
            plan: 'Forfaits',
            billing: 'Facturation',
            platform: 'Paramètres de la plateforme',
            tech_provider: 'Tech Provider',
        },
    },
    support: {
        ended: 'Terminé',
        endSelected: 'Terminer la sélection',
        opened: 'Ouvert',
        expires: 'Expire',
    },
    requests: { search: 'Rechercher une entreprise ou un demandeur' },
    payments: {
        search: 'Rechercher un émetteur, une description ou une référence',
        amount: 'Montant',
        received: 'Reçu',
        sender: 'Émetteur',
        description: 'Description',
        match: 'Rapprochement',
        candidates: '{count} candidat|{count} candidats',
        matchManually: 'Rapprocher manuellement',
    },
    proformas: {
        search: 'Rechercher un numéro, une référence ou une entreprise',
        due: 'Échéance',
        copyReference: 'Copier la référence de paiement',
    },
    invoices: {
        search: 'Rechercher un numéro ou une entreprise',
        proforma: 'Proforma',
    },
    aiKeys: { models: 'Modèles', checked: 'Dernière vérification' },
    domains: {
        empty: 'Aucune adresse pour le moment.',
        kind: 'Type',
        checked: 'Dernière vérification',
        noAction: 'Rien à faire : l’adresse est vérifiée.',
    },
    jobs: { platform: 'Plateforme' },
    onboardings: {
        title: 'Intégrations Tech Provider',
        description:
            'L’Embedded Signup de chaque entreprise avec l’application Meta de Messora : où il en est, ce qui a échoué et combien de fois il a été tenté.',
        detailHint:
            'Les {count} étapes de l’Embedded Signup et ce qui s’est passé à chacune.',
        search: 'Rechercher une entreprise, un WABA, un numéro ou un nom',
        empty: 'Aucune intégration pour le moment.',
        emptyHint:
            'Elles apparaissent ici dès qu’une entreprise connecte WhatsApp via Messora.',
        disabled: 'Tech Provider est désactivé',
        disabledHint:
            'Les entreprises connectent uniquement leurs propres applications Meta. Activez Tech Provider (après l’approbation de Meta) pour suivre les intégrations ici.',
        status: {
            running: 'En cours',
            failed: 'Échec',
            completed: 'Terminée',
            cancelled: 'Abandonnée',
        },
        columns: {
            company: 'Entreprise',
            phone: 'ID du numéro',
            step: 'Étape',
            status: 'Statut',
            error: 'Erreur',
            attempts: 'Tentatives',
            updated: 'Mise à jour',
        },
        done: 'Terminé',
        steps: {
            exchange: {
                name: 'Échange du code',
                hint: 'Le code à usage unique de Meta devient le jeton professionnel ; le WABA et le numéro sont vérifiés avec ce jeton.',
            },
            claim: {
                name: 'Rattachement',
                hint: 'Le WABA est rattaché à l’entreprise et son compte est enregistré (désactivé jusqu’à la fin).',
            },
            subscribe: {
                name: 'Abonnement aux webhooks',
                hint: 'L’application de Messora s’abonne aux webhooks du WABA.',
            },
            register: {
                name: 'Enregistrement du numéro',
                hint: 'Le numéro est enregistré pour la Cloud API avec son code PIN de validation en deux étapes.',
            },
            sync_contacts: {
                name: 'Demander les contacts au téléphone',
                hint: 'Demande les contacts à l’application WhatsApp Business. Meta l’accepte une fois par numéro, dans les 24 heures.',
            },
            sync_history: {
                name: 'Demander l’historique des discussions au téléphone',
                hint: 'Demande à l’application WhatsApp Business les discussions des 6 derniers mois. En cas de refus, nouvel essai pendant 24 heures.',
            },
            finish: {
                name: 'Finalisation',
                hint: 'Les numéros et l’état du jeton sont lus et le compte est mis en service.',
            },
        },
        timeline: 'Étapes',
        actions: 'Actions',
        business: 'ID Business',
        pin: 'PIN',
        pinGenerated: 'Généré par Messora',
        pinOwn: 'Choisi par l’entreprise',
        started: 'Démarrée',
        completed: 'Terminée',
        openCompany: 'Ouvrir l’entreprise',
        retry: 'Réessayer à partir de l’étape en échec',
        retried: 'Intégration relancée.',
        abandon: 'Marquer comme abandonnée',
        abandoned: 'Intégration marquée comme abandonnée.',
        abandonTitle: 'Marquer cette intégration comme abandonnée ?',
        abandonBody:
            'Elle est annulée comme si l’entreprise le faisait : l’application de Messora quitte le WABA, le routage est supprimé et un compte sans historique est supprimé.',
        losesData:
            'Des contacts et des discussions du téléphone sont peut-être encore en cours d’arrivée. Si vous marquez cette connexion comme abandonnée, ce qui est en route est perdu et ne peut pas être redemandé pour ce numéro.',
        reason: 'Motif (journal d’audit, facultatif)',
        codeRequired:
            'L’échange du code a échoué : le code de Meta ne fonctionne qu’une fois, l’entreprise doit donc se reconnecter avec Meta depuis son panneau.',
    },
    plans: {
        month: 'mois',
        tenantCount: '{count} entreprise|{count} entreprises',
        compare: 'Tous les forfaits côte à côte',
        visibility: 'Visibilité',
        showTenants: 'Entreprises sur ce forfait',
        empty: 'Aucun forfait pour le moment.',
        editHint:
            'Clé {key} · {count} entreprise concernée. Les modifications l’atteignent sous 30 secondes.|Clé {key} · {count} entreprises concernées. Les modifications les atteignent sous 30 secondes.',
        saved: 'Toutes les modifications sont enregistrées',
        fixErrors: 'Corrigez d’abord les champs signalés.',
        publicHint:
            'Affiché sur la page des tarifs et dans la comparaison des forfaits des espaces de travail.',
        customPricingHint:
            'Affiché « sur devis » ; les prix ci-dessous sont conservés à titre de référence.',
        yearlyHint: 'Sans prix annuel, une année coûte dix mois.',
        yearlyWarning: 'Le prix annuel dépasse douze paiements mensuels.',
        planned: 'Bientôt disponible',
        previewHint: 'L’apparence du forfait sur la page publique des tarifs.',
        previewHidden: 'Non public : masqué sur la page des tarifs',
        previewStart: 'Commencer l’essai gratuit',
        previewContact: 'Contacter les ventes',
        tabs: {
            general: 'Général',
            pricing: 'Tarification',
            limits: 'Limites',
            features: 'Fonctionnalités',
            extensions: 'Extensions',
            tiers: 'Paliers de contacts',
            preview: 'Aperçu',
            history: 'Historique',
        },
        sections: {
            identity: 'Nom et description',
            identityHint:
                'Affichés aux entreprises et sur la page des tarifs dans leur langue.',
            visibility: 'Disponibilité',
            pricing: 'Prix catalogue',
            pricingHint:
                'En dollars américains. Les paramètres de facturation déterminent si la taxe est comprise. Vide : ni affiché ni vendu.',
        },
        limitGroups: {
            workspace: 'Espace de travail',
            messaging: 'Messagerie',
            ai: 'IA',
            api: 'API et webhooks',
        },
        featureGroups: {
            messaging: 'Messagerie',
            ai: 'IA',
            integrations: 'Intégrations',
            workspace: 'Espace de travail',
            mcp: 'Packs d’outils MCP',
            automation: 'Automatisation',
        },
        marketExtension: 'Extension du Market : {key}',
        featureNames: {
            mcp_server: 'Serveur MCP',
            ai_assistant: 'Assistant IA',
        },
        featureHints: {
            mcp_server:
                'Claude, ChatGPT, Cursor et d’autres clients IA travaillent avec l’espace de travail via MCP (packs d’outils selon le forfait).',
            ai_assistant:
                'L’assistant intégré au panneau qui utilise les mêmes outils avec les clés IA et les crédits de Messora.',
        },
        units: {
            count: 'éléments',
            per_second: '/ seconde',
            per_minute: '/ minute',
            per_month: '/ mois',
            bytes: 'Gio',
            credits: 'crédits / mois',
        },
        errors: {
            key: 'Lettres minuscules, chiffres, - et _ ; 2 à 31 caractères, en commençant par une lettre.',
            required: 'Obligatoire.',
            tooLong: 'Trop long.',
            price: 'Un prix comme 29 ou 29.50.',
            limit: 'Un nombre entier, 0 ou plus.',
        },
        tiers: {
            title: 'Paliers de contacts',
            placeholder:
                'Les tranches de contacts et leurs multiplicateurs de prix seront gérés ici une fois les paiements par carte activés.',
        },
    },
    admins: {
        nav: 'Administrateurs de la plateforme',
        title: 'Administrateurs de la plateforme',
        description:
            'Les personnes qui peuvent se connecter à ce panneau. Un motif et un code d’authentification sont demandés pour en ajouter ou en retirer une.',
        listTitle: 'Administrateurs',
        name: 'Nom',
        email: 'E-mail',
        mfa: 'Double authentification',
        mfaOn: 'Activée',
        mfaOff: 'Pas encore configurée',
        lastLogin: 'Dernière connexion',
        since: 'Administrateur depuis',
        never: 'Jamais',
        you: 'Vous',
        disabled: 'Désactivé',
        addTitle: 'Ajouter un administrateur',
        addDescription:
            'La personne doit avoir un compte Messora. Aucune invitation n’est envoyée : sans compte, elle s’inscrit d’abord.',
        emailPlaceholder: 'nom@exemple.fr',
        add: 'Ajouter l’administrateur',
        remove: 'Retirer',
        removeTitle: 'Retirer {email} des administrateurs de la plateforme ?',
        removeBody:
            'Ses sessions du panneau d’administration prennent fin immédiatement. Son compte et ses espaces de travail restent inchangés.',
        selfHint: 'Vous ne pouvez pas vous retirer vous-même.',
        lastHint: 'Le dernier administrateur actif ne peut pas être retiré.',
        addReason: 'p. ex. a rejoint l’équipe de support',
        removeReason: 'p. ex. a quitté l’équipe',
        addSummary:
            '{email} pourra tout voir et tout modifier dans le panneau d’administration.',
        addedTitle: 'Administrateur ajouté',
        addedReady:
            '{email} peut maintenant se connecter ici avec son mot de passe et son code d’authentification.',
        addedSetup:
            '{email} peut maintenant se connecter ici. La double authentification se configure à la première connexion.',
        removedTitle: 'Administrateur retiré',
        removedBody:
            '{email} ne peut plus se connecter ici. Ses sessions ouvertes ont pris fin.',
    },
    stepUp: {
        step: 'Étape {n} sur 2',
        reason: 'Motif',
        reasonHint: 'Au moins 3 caractères. Figure dans le journal d’audit.',
        code: 'Code de votre application d’authentification',
        codeHint:
            'Le code à six chiffres. Rien ne se passe avant cette confirmation.',
        codeRetry:
            'Rien n’a été modifié. Un code ne sert qu’une fois : attendez le suivant dans l’application et saisissez-le.',
    },
    settings: {
        saved: 'Paramètres enregistrés.',
        unsaved: 'Modifications non enregistrées',
        reset: 'Annuler les modifications',
        leaveUnsaved:
            'Vous avez des modifications non enregistrées. Quitter la page quand même ?',
        leave: 'Quitter sans enregistrer',
        groups: {
            access: 'Accès',
            messaging: 'Messagerie et IA',
            billing: 'Facturation',
            website: 'Marque et site web',
            platform: 'Plateforme',
            alerts: 'Surveillance',
        },
        nav: {
            general: 'Inscription et adresses',
            flags: 'Feature flags',
            branding: 'Marque et support',
            legal: 'Pages juridiques',
            limits: 'Utilisation équitable',
            media: 'Fichiers et médias',
            alerts: 'Alertes',
        },
        signup: {
            title: 'Essai',
            description:
                'La durée pendant laquelle les nouveaux espaces de travail essaient Messora (inscription et entreprises ouvertes ici).',
            trialDays: 'Jours d’essai',
            trialDaysHint:
                '1 à 90 jours. Les entreprises déjà en essai conservent leur date de fin.',
        },
        branding: {
            pageTitle: 'Marque et mentions légales',
            pageDescription:
                'Le nom de Messora, ses liens de site web et de support et ses pages juridiques. Ils figurent dans les e-mails et sur les écrans de connexion.',
            description:
                'Les en-têtes et pieds de page des e-mails les utilisent ; les e-mails des espaces de travail affichent toujours le nom de l’entreprise.',
            identity: 'Nom et entreprise',
            links: 'Site web et support',
            product_name: 'Nom du produit',
            company_name: 'Raison sociale',
            company_nameHint: 'Dans le pied de page de chaque e-mail.',
            company_address: 'Adresse postale (facultatif)',
            website_url: 'Site web',
            support_url: 'Page de support',
            support_urlHint: 'Le lien « Besoin d’aide ? » de chaque e-mail.',
            help_url: 'Centre d’aide',
            help_urlHint:
                'Lié depuis les écrans de connexion. Vide : la page de support.',
            status_url: 'Page d’état (facultatif)',
            support_email: 'E-mail de support (facultatif)',
        },
        legal: {
            description:
                'Les pages vers lesquelles renvoient les écrans de connexion et d’inscription et les e-mails. Adresses https uniquement.',
            privacy_url: 'Politique de confidentialité',
            terms_url: 'Conditions d’utilisation',
            cookies_url: 'Politique relative aux cookies (facultatif)',
            data_request_url: 'Formulaire de demande de données (facultatif)',
            kvkk_url: 'Notice KVKK (facultatif)',
            kvkk_urlHint:
                'Affichée aux personnes dont la région est la Turquie ; vide, le lien est masqué.',
            data_request_urlHint:
                'Également l’adresse de suppression des données communiquée à Meta.',
        },
        fairness: {
            pageTitle: 'Utilisation équitable',
            pageDescription:
                'Toutes les entreprises partagent les mêmes serveurs. Ces deux limites évitent qu’une entreprise très active fasse attendre les autres.',
            title: 'Limites par entreprise',
            description:
                'Identiques pour chaque entreprise. Une modification enregistrée s’applique en une demi-minute.',
            share: 'Part d’une entreprise aux heures chargées',
            shareHint: '5–100 %. Par défaut 50 %.',
            mps: 'Maximum de messages de campagne par seconde',
            mpsHint:
                'Toutes les campagnes de l’entreprise réunies. Par défaut 200 ; 0 supprime la limite.',
            shareExample:
                'Exemple : si le serveur peut traiter 20 tâches à la fois, une entreprise en occupe au plus {n} aux heures chargées.',
            mpsExample:
                'Exemple : une campagne vers 10 000 personnes dure environ {time} ou plus.',
            mpsNone:
                'Aucune limite : seules celles du forfait et de Meta s’appliquent.',
            guide: {
                title: 'Fonctionnement',
                shareTitle: 'Part',
                share: 'Couvre toutes les tâches de fond : envois, imports, automatisations. Elle ne joue que si le serveur est plein ; tant qu’il reste de la place, une entreprise peut la dépasser.',
                mpsTitle: 'Vitesse des campagnes',
                mps: 'S’applique toujours et ne ralentit que les campagnes. Les réponses de la boîte de réception ne sont pas concernées.',
                waitTitle: 'À la limite',
                wait: 'Rien n’est perdu, rien n’échoue. La tâche attend un instant puis s’exécute à son tour.',
                orderTitle: 'Autres limites',
                order: 'Si le forfait de l’entreprise prévoit une vitesse plus basse, c’est elle qui s’applique. La limite de Meta par numéro s’ajoute.',
                whenTitle: 'Quand les modifier',
                when: 'Baissez-les si les messages d’autres entreprises prennent du retard pendant une grosse campagne. Augmentez la vitesse si les campagnes sont lentes alors que le serveur est libre.',
            },
        },
        media: {
            pageTitle: 'Fichiers et médias',
            pageDescription:
                'Des limites d’import inférieures aux plafonds du serveur (les limites de Meta et de l’API restent le maximum).',
            title: 'Limites d’import',
            description:
                'Elles ne peuvent que restreindre les limites intégrées.',
            import_max_mb: 'Fichier d’import de contacts',
            logo_max_kb: 'Logo de l’espace de travail',
            inbound_max_mb: 'Fichier client stocké',
            range: '{min}–{max} {unit}',
        },
        flags: {
            pageTitle: 'Feature flags',
            pageDescription:
                'Des interrupteurs à l’échelle de la plateforme pour les fonctionnalités en cours de déploiement. Les forfaits décident qui obtient une fonctionnalité ; un flag décide si elle existe tout court.',
            title: 'Flags',
            description:
                'Un flag désactivé masque la fonctionnalité sur toute la plateforme ; une fois activé, elle apparaît dans les espaces de travail dont le forfait l’inclut.',
            items: {
                oauth_github: {
                    name: 'Connexion avec GitHub',
                    hint: 'Nécessite l’application OAuth GitHub.',
                },
                oauth_google: {
                    name: 'Connexion avec Google',
                    hint: 'Nécessite le client OAuth Google.',
                },
                passkeys: {
                    name: 'Clés d’accès',
                    hint: 'Connexion sans mot de passe avec WebAuthn.',
                },
                global_search: {
                    name: 'Recherche globale',
                    hint: 'La palette de commandes sur les contacts, les conversations et plus encore.',
                },
                web_push: {
                    name: 'Notifications push web',
                    hint: 'Notifications du navigateur en plus de l’e-mail et du panneau.',
                },
                support_tickets: {
                    name: 'Demandes d’assistance',
                    hint: 'Retours et demandes d’assistance depuis le panneau.',
                },
                media_library: {
                    name: 'Médiathèque',
                    hint: 'La bibliothèque de fichiers partagée de l’entreprise.',
                },
                mcp_server: {
                    name: 'Serveur MCP',
                    hint: 'Un point de terminaison MCP unique avec OAuth pour les clients IA.',
                },
                ai_assistant: {
                    name: 'Assistant IA',
                    hint: 'L’assistant intégré au panneau.',
                },
                status_page: {
                    name: 'Page d’état',
                    hint: 'status.messora.tech avec le résumé public.',
                },
            },
        },
    },
};
export default admin;

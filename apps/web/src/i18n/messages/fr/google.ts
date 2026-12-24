import type { Messages } from '../en';

const google: Messages['google'] = {
    nav: {
        analytics: 'Analytics',
        conversions: 'Conversions',
        search: 'Search Console',
        tags: 'Tag Manager',
        settings: 'Google',
    },
    common: {
        breakdown: 'Répartition par',
        refresh: 'Relire',
        updated: 'Données Google de {time}',
        settings: 'Paramètres de connexion',
        all: 'Tout afficher ({count})',
        less: 'Afficher moins',
        filter: 'Filtrer',
        noMatch: 'Aucun résultat.',
        none: 'Rien sur cette période.',
        asTable: 'Afficher sous forme de tableau',
        day: 'Jour',
        presets: 'Période',
        lastDays: '{count} jours',
        before: '{value} sur les {count} jours précédents',
        noBefore: 'Rien sur les {count} jours précédents',
        synced: 'Chiffres enregistrés, synchronisés {time}',
        notSynced: 'Chiffres enregistrés, pas encore synchronisés',
        syncNow: 'Synchroniser avec Google maintenant',
        syncRequested: 'La synchronisation commence dans la minute.',
        allTime: 'Tout',
    },
    notConnected: {
        title: 'Pas encore connecté à Google',
        analytics:
            'Ajoutez le compte de service et l’ID de propriété GA4 pour voir qui visite le site web.',
        search_console:
            'Ajoutez le compte de service et la propriété Search Console pour voir les performances du site web dans la recherche Google.',
        tag_manager:
            'Ajoutez le compte de service et le conteneur Tag Manager pour voir et modifier les balises du site web.',
        action: 'Connecter Google',
    },
    failed: {
        title: 'Google n’a pas fourni les données',
    },
    analytics: {
        title: 'Analytics',
        description:
            'Les visiteurs du site web public, d’après Google Analytics. Les panneaux eux-mêmes ne sont pas suivis.',
        visitors: 'Visiteurs',
        newVisitors: 'dont {value} nouveaux',
        sessions: 'Sessions',
        pageViews: 'Pages vues',
        keyEvents: 'Événements clés',
        engagement: 'Sessions avec engagement',
        engagementInfo:
            'Sessions de plus de 10 secondes, avec un événement clé ou d’au moins deux pages.',
        duration: 'Session moyenne',
        perDay: '{metric} par jour',
        zone: 'Jours dans le fuseau horaire {zone}.',
        today: 'Les chiffres d’aujourd’hui sont incomplets ; Google les complète au cours de la journée.',
        thresholded:
            'Google masque les lignes qui concernent très peu de personnes ; les listes peuvent donc être plus courtes que les totaux.',
        since: {
            title: 'Analytics compte depuis le {date}',
            description:
                'La connexion fonctionne. Jours avec des données à ce stade : {count}. La comparaison avec la période précédente apparaîtra après un nombre de jours suffisant.',
        },
        sources: 'Sources',
        source: 'Source / support',
        campaigns: 'Campagnes',
        campaign: 'Campagne',
        noCampaigns:
            'Aucune visite avec une campagne. Ajoutez utm_campaign aux liens de vos annonces et publications.',
        pages: 'Pages',
        page: 'Page',
        events: 'Événements',
        event: 'Événement',
        count: 'Nombre',
        keyEvent: 'Événement clé',
        channels: 'Canaux',
        channel: 'Canal',
        landingPages: 'Pages de destination',
        landingPage: 'Page de destination',
        countries: 'Pays',
        country: 'Pays',
        devices: 'Appareils',
        device: 'Appareil',
        visitorsSummed:
            'Les visiteurs de chaque jour additionnés : une personne venue deux jours compte deux fois.',
        empty: {
            title: 'La connexion fonctionne, mais il n’y a pas de données pour cette période',
            description:
                'Les visites sont comptées dès que le site web charge la balise et que le visiteur accepte les cookies d’analyse. Google les ajoute aux rapports après quelques heures, ou après un à deux jours pour une nouvelle propriété ; les 30 dernières minutes apparaissent ci-dessus immédiatement.',
            live: 'Des visiteurs sont en ce moment sur le site web. Google les ajoute aux rapports après quelques heures, ou après un à deux jours pour une nouvelle propriété.',
        },
        live: {
            title: 'En ce moment',
            visitors: 'visiteurs au cours des 30 dernières minutes',
            minutes: 'Visiteurs par minute, 30 dernières minutes',
            ago: 'il y a {count} min',
            now: 'maintenant',
            pages: 'Pages consultées',
            countries: 'Pays',
            events: 'Événements',
            nobody: 'Personne n’est sur le site web en ce moment.',
            failed: 'Les chiffres en direct n’ont pas pu être lus.',
        },
    },
    conversions: {
        title: 'Conversions',
        description:
            'Quelles campagnes apportent des inscriptions et des premiers paiements. D’après les propres données de Messora, pas de Google.',
        signups: 'Inscriptions',
        payments: 'Premiers paiements',
        value: 'Montant des premiers paiements',
        touch: {
            label: 'Quelle visite compte',
            last: 'Dernière visite',
            first: 'Première visite',
        },
        campaigns: 'Campagnes',
        campaign: 'Campagne et source',
        noCampaign: 'Aucune campagne',
        empty: 'Aucune inscription ni premier paiement sur cette période.',
        note: 'Une inscription compte dès que son adresse e-mail est confirmée, le jour de l’inscription ; un premier paiement le jour où il a été payé. Montants hors TVA. Les paiements de test, les paiements par carte remboursés intégralement et les sociétés ouvertes par un administrateur ne comptent pas. Jours à l’heure d’Istanbul.',
        switches: {
            title: 'Interrupteurs',
            description:
                'Coupez tout de suite une partie de la mesure des conversions, sans déploiement. Chaque changement figure dans le journal d’audit.',
            ads: 'Conversions Google Ads',
            adsText:
                'Les inscriptions conservent l’identifiant de clic publicitaire (gclid, gbraid, wbraid, fbclid) des visiteurs qui ont accepté les cookies marketing, et les fichiers ci-dessous peuvent être téléchargés. Désactivé : aucun nouvel identifiant de clic n’est conservé et les fichiers sont refusés ; la campagne et la source restent enregistrées.',
            events: 'Événement d’inscription dans Google Analytics',
            eventsText:
                'Les inscriptions conservent les identifiants Analytics des visiteurs qui ont accepté les cookies d’analyse, et le serveur envoie un événement sign_up. Désactivé : aucun nouvel identifiant n’est conservé et rien n’est envoyé ; les identifiants déjà conservés sont toujours supprimés après 48 heures.',
        },
        ads: {
            title: 'Import dans Google Ads',
            description:
                'Uniquement les conversions de personnes qui ont accepté les cookies de marketing sur le site web et cliqué sur une annonce Google au cours des 90 derniers jours. Le fichier ne nomme aucune personne ni aucune société.',
            signups: 'Inscriptions dans le fichier : {count}',
            first_payments: 'Premiers paiements dans le fichier : {count}',
            name: 'Action de conversion dans Google Ads : {name}',
            download: 'Télécharger le CSV',
            hint: 'Créez deux actions de conversion portant ces noms dans Google Ads et importez le fichier dans Data Manager. Google ne compte pas deux fois une conversion importée deux fois. Chaque téléchargement figure dans le journal d’audit.',
            switchedOff:
                'Désactivé : aucun fichier ne peut être téléchargé et aucun nouvel identifiant de clic n’est conservé.',
        },
        analytics: {
            title: 'Événement d’inscription dans Google Analytics',
            sent: '{count} des {total} inscriptions de cette période ont été envoyées à Analytics.',
            off: 'Non envoyé : l’ID de mesure ou le secret d’API manque.',
            hint: 'Le serveur envoie un événement sign_up pour chaque inscription finalisée, uniquement pour les personnes qui ont accepté les cookies de mesure d’audience sur le site web. Analytics affiche donc moins que cette page.',
            switchedOff: 'Désactivé : rien n’est envoyé à Analytics.',
        },
    },
    search: {
        title: 'Search Console',
        description:
            'Les performances de {site} dans la recherche Google, et lesquelles de ses pages sont indexées.',
        descriptionShort:
            'Les performances du site web dans la recherche Google, et lesquelles de ses pages sont indexées.',
        tabs: {
            results: 'Résultats de recherche',
            index: 'État d’indexation',
        },
        clicks: 'Clics',
        impressions: 'Impressions',
        ctr: 'Taux de clics',
        position: 'Position moyenne',
        positionInfo:
            'La place dans les résultats, 1 étant la première ; plus c’est bas, mieux c’est.',
        perDay: '{metric} par jour',
        positionPerDay: 'Position moyenne par jour (1 en haut)',
        incomplete:
            'Les chiffres à partir du {date} ne sont pas encore définitifs.',
        queries: 'Requêtes',
        query: 'Requête',
        pages: 'Pages',
        page: 'Page',
        hidden: 'Google omet les requêtes rares : la liste totalise donc moins que le total.',
        empty: {
            title: 'Absent de la recherche Google sur cette période',
            description:
                'Google transmet les données après un ou deux jours. Choisissez une période plus longue, ou vérifiez sous État d’indexation si les pages sont indexées.',
        },
        countries: 'Pays',
        country: 'Pays',
        devices: 'Appareils',
        device: 'Appareil',
        deviceNames: {
            desktop: 'Ordinateur',
            mobile: 'Mobile',
            tablet: 'Tablette',
        },
        openDetail: 'Voir son historique',
        openPage: 'Ouvrir la page',
        detail: {
            query: 'Requête de recherche',
            page: 'Page dans la recherche',
            back: 'Résultats de recherche',
            queryDescription:
                'Les résultats de « {query} » dans la recherche Google, d’après les jours enregistrés.',
            pageDescription:
                'Les résultats de {page} dans la recherche Google, d’après les jours enregistrés.',
            rankingPages: 'Pages affichées pour elle',
            queries: 'Requêtes pour lesquelles elle s’affiche',
            notStored: {
                title: 'Rien d’enregistré pour l’instant',
                description:
                    'Les chiffres de recherche sont enregistrés chaque nuit à 00:00 UTC ; la première synchronisation commence dans la minute suivant la connexion. Revenez dans quelques minutes.',
            },
            empty: {
                title: 'Aucune impression sur cette période',
                description:
                    'Choisissez une période plus longue, ou « Tout » pour tous les jours enregistrés.',
            },
        },
        sitemaps: {
            title: 'Sitemaps',
            none: 'Aucun sitemap n’est envoyé. En envoyer un aide Google à trouver les pages.',
            address: 'Adresse du sitemap',
            submit: 'Envoyer',
            again: 'Renvoyer',
            submitted: 'Le sitemap est envoyé. Google le lira bientôt.',
            confirm: 'Envoyer le sitemap à Google ?',
            confirmText:
                'Google Search Console reçoit {url} pour la propriété {site}.',
            pending: 'En attente de Google',
            read: 'Lu',
            errors: '{count} erreurs',
            warnings: '{count} avertissements',
            urls: '{count} pages',
            submittedAt: 'Envoyé {date}',
            readAt: 'Lu par Google {date}',
            notRead: 'Pas encore lu par Google',
        },
        index: {
            title: 'État d’indexation des pages',
            description:
                'Les pages du sitemap et ce que Google en dit. Google autorise {limit} vérifications par jour ; chaque page est vérifiée une fois par jour.',
            refresh: 'Vérifier maintenant',
            requested:
                'La vérification démarre dans la minute. Les pages vérifiées au cours de la dernière heure sont ignorées.',
            queued: 'La vérification démarre dans la minute.',
            running: 'Les pages sont en cours de vérification.',
            finished: 'Dernière vérification {date}',
            quota: '{used} vérifications sur {limit} utilisées aujourd’hui',
            failed: 'La dernière vérification s’est arrêtée',
            indexed: 'Indexée',
            not_indexed: 'Non indexée',
            problem: 'Erreur',
            waiting: 'Non vérifiée',
            page: 'Page',
            status: 'Statut',
            reason: 'Avis de Google',
            crawled: 'Dernière exploration',
            checked: 'Vérifiée',
            never: 'Jamais',
            inspect: 'Vérifier cette page',
            inspected: 'La page est vérifiée.',
            open: 'Ouvrir dans Search Console',
            canonical: 'Google affiche {url} à la place',
            none: 'Aucune page pour le moment. Elles apparaissent une fois que la première vérification a lu le sitemap.',
        },
        reasons: {
            indexed: 'Envoyée et indexée',
            indexedUnsubmitted: 'Indexée, absente du sitemap',
            indexedBlocked: 'Indexée malgré le blocage par robots.txt',
            unknown: 'Google ne connaît pas encore la page',
            discovered: 'Détectée, pas encore explorée',
            crawled: 'Explorée, non indexée pour le moment',
            redirect: 'Redirige vers une autre page',
            notFound: 'Introuvable (404)',
            soft404: 'Ressemble à une page vide (soft 404)',
            serverError: 'Erreur serveur (5xx)',
            redirectError: 'Erreur de redirection',
            noindex: 'Exclue volontairement (noindex)',
            robots: 'Bloquée par robots.txt',
            alternate: 'Autre version d’une page indexée',
            duplicate: 'Doublon sans page principale choisie',
            otherCanonical:
                'Doublon ; Google a choisi une autre page principale',
        },
    },
    tags: {
        title: 'Tag Manager',
        description:
            'Le conteneur de pixels du site web public. Les modifications vont dans un brouillon et deviennent actives lorsque vous les publiez.',
        container: 'Conteneur',
        live: 'Version publiée',
        version: 'Version {id}',
        nothingLive: 'Rien n’a encore été publié',
        workspace: 'Espace de travail',
        open: 'Ouvrir dans Tag Manager',
        pending: 'En attente de publication',
        pendingNone:
            'Aucune modification. Ce que vous voyez ci-dessous est publié.',
        pendingSome:
            'Ces modifications ne sont que dans le brouillon ; le site web ne les charge pas encore.',
        guide: {
            title: 'Comment ça marche',
            intro: 'Tag Manager charge sur le site public les petits codes des réseaux publicitaires (pixels). Les visites sont comptées par Analytics, pas ici.',
            done: 'Fait',
            todo: 'À faire',
            check: 'À vérifier',
            steps: {
                connected: {
                    title: 'Connecter le conteneur',
                    text: 'Ce panneau lit et modifie {name} ({id}).',
                },
                website: {
                    title: 'Le charger sur le site',
                    text: 'Sur le serveur du site, GTM_ID doit valoir {id}. Le panneau ne peut pas le voir. Le conteneur ne se charge que pour les visiteurs qui acceptent les cookies marketing.',
                },
                tag: {
                    title: 'Ajouter un pixel',
                    text: 'Ajoutez le pixel du réseau où vous faites de la publicité. Son identifiant figure dans le compte publicitaire de ce réseau.',
                },
                published: {
                    title: 'Publier',
                    text: 'Une nouvelle balise reste un brouillon jusqu’à ce que vous cliquiez sur Publier. Pour les réseaux autres que Google, le développeur du site doit d’abord autoriser le réseau et l’ajouter à la politique de cookies.',
                },
            },
            blocked:
                'Ces balises n’ont aucun effet sur le site, qui compte les visites avec sa propre balise Google : {names}. Vous pouvez les supprimer dans Tag Manager.',
            tags: 'Un code qui s’exécute sur le site.',
            triggers:
                'Quand une balise s’exécute, par exemple après l’envoi du formulaire de contact.',
            variables:
                'Valeurs utilisées par les balises et les déclencheurs, comme l’adresse de la page.',
            connect: {
                title: 'À faire dans Google',
                account:
                    'Dans Google Cloud, activez l’API Tag Manager, créez un compte de service et téléchargez sa clé JSON.',
                container:
                    'Dans Tag Manager, créez un conteneur de type « Web » pour le site public.',
                access: 'Dans Tag Manager → Administration → Gestion des utilisateurs, ajoutez l’adresse du compte de service avec l’autorisation de conteneur « Publier ».',
                ids: 'Saisissez la clé et les numéros de compte et de conteneur dans Paramètres de la plateforme → Google. Ce sont les deux nombres de l’adresse de Tag Manager, pas GTM-….',
            },
        },
        conflicts:
            'L’espace de travail est en conflit avec une version plus récente. Résolvez les conflits dans Tag Manager, puis publiez.',
        list: 'Balises',
        triggers: 'Déclencheurs',
        variables: 'Variables',
        name: 'Nom',
        type: 'Type',
        firesOn: 'Se déclenche sur',
        paused: 'En pause',
        noTags: 'Aucune balise pour le moment. Ajoutez un pixel pour commencer.',
        noTriggers:
            'Aucun déclencheur personnalisé. « All Pages » et les déclencheurs de consentement sont intégrés.',
        noVariables: 'Aucune variable.',
        change: {
            added: 'Nouveau',
            updated: 'Modifié',
            deleted: 'Supprimé',
        },
        kind: {
            tag: 'Balise',
            trigger: 'Déclencheur',
            variable: 'Variable',
            folder: 'Dossier',
            misc: 'Autre',
        },
        types: {
            googtag: 'Balise Google',
            gaawe: 'Événement GA4',
            awct: 'Conversion Google Ads',
            sp: 'Remarketing Google Ads',
            gclidw: 'Linker de conversion',
            html: 'HTML personnalisé',
            img: 'Image personnalisée',
            built_in: 'Intégré',
            v: 'Valeur du site',
            customEvent: 'Événement du site',
        },
        add: {
            button: 'Ajouter un pixel',
            title: 'Ajouter un pixel',
            description:
                'La balise est ajoutée au brouillon de {container}. Le site web la charge une fois publiée.',
            added: 'La balise est dans le brouillon. Publiez-la pour l’activer.',
            template: 'Modèle',
            templates: {
                ga4: 'Google Analytics 4',
                google_ads: 'Conversion Google Ads',
                meta_pixel: 'Meta Pixel',
                linkedin: 'LinkedIn Insight',
                tiktok: 'TikTok Pixel',
            },
            hints: {
                ga4: 'Compte les visites sur chaque page.',
                google_ads: 'Signale une conversion à vos annonces.',
                meta_pixel: 'Annonces Facebook et Instagram.',
                linkedin: 'Annonces LinkedIn.',
                tiktok: 'Annonces TikTok.',
            },
            ids: {
                ga4: 'ID de mesure',
                google_ads: 'ID de conversion',
                meta_pixel: 'ID du pixel',
                linkedin: 'ID partenaire',
                tiktok: 'ID du pixel',
            },
            ga4Warning:
                'Le site web Messora compte les visites avec sa propre balise et bloque les balises GA4 du conteneur : celle-ci n’y a donc aucun effet.',
            label: 'Libellé de conversion',
            value: 'Valeur (facultatif)',
            currency: 'Devise',
            event: 'Événement du site web',
            eventOptional: 'Événement du site web (facultatif)',
            eventHint:
                'Le nom de l’événement dans le dataLayer. Le site web envoie generate_lead (formulaire de contact) et sign_up_click.',
            eventHintOptional:
                'Laissez vide pour l’exécuter sur toutes les pages. Le site web envoie generate_lead (formulaire de contact) et sign_up_click.',
            pixelEvent: {
                meta_pixel: 'Événement Meta',
                tiktok: 'Événement TikTok',
                linkedin: 'ID de conversion LinkedIn',
            },
            name: 'Nom de la balise (facultatif)',
            consent:
                'Le pixel attend le consentement du visiteur aux cookies marketing. Avant de publier, le site web doit autoriser les adresses du réseau (server/tags.mjs) et le mentionner dans la politique de cookies.',
            consentGoogle:
                'La balise suit le choix du visiteur en matière de cookies (Consent Mode). Le site web peut aussi signaler lui-même les conversions Google Ads ; utilisez l’une des deux méthodes, sinon elles sont comptées deux fois.',
            submit: 'Ajouter au brouillon',
            errors: {
                required: 'Ce champ est requis.',
                format: 'Cela ne semble pas correct. Exemple : {example}',
                formatPlain: 'Cela ne semble pas correct.',
            },
        },
        publish: {
            button: 'Publier',
            title: 'Publier sur le site web ?',
            description:
                'Tous les visiteurs du site web reçoivent immédiatement ces modifications. Une version antérieure peut être republiée dans Tag Manager.',
            name: 'Nom de la version (facultatif)',
            notes: 'Notes (facultatif)',
            confirm: 'Saisissez {id} pour confirmer',
            submit: 'Publier maintenant',
            published: 'La version {version} est en ligne.',
        },
    },
    settings: {
        title: 'Google',
        description:
            'Les comptes Google du site web public : Analytics, Search Console et Tag Manager. Un seul compte de service lit les trois.',
        saved: 'Les paramètres Google sont enregistrés.',
        save: 'Enregistrer',
        account: 'Compte de service',
        accountNone:
            'Aucun compte de service pour le moment. Créez-en un dans Google Cloud, téléchargez sa clé JSON et donnez à son adresse l’accès à chacun des produits ci-dessous.',
        accountPanel: 'Enregistré ici, chiffré.',
        accountEnvironment: 'Issu de l’environnement du serveur.',
        accountBroken: 'La clé est inutilisable : {detail}',
        project: 'Projet {id}',
        key: 'Clé JSON',
        keyReplace: 'Remplacer la clé JSON',
        keyHint:
            'Collez le fichier entier ou sélectionnez-le. Il est stocké chiffré et n’est plus jamais affiché.',
        keyPlaceholder: 'Collez le contenu du fichier de clé',
        keyInvalid: 'Ce n’est pas la clé JSON d’un compte de service.',
        remove: 'Supprimer la clé',
        removeText:
            'Les pages cessent de fonctionner, sauf si l’environnement du serveur fournit une clé.',
        source: {
            panel: 'Enregistré ici',
            environment: 'Issu de l’environnement',
            none: 'Non défini',
        },
        environmentHint:
            'L’environnement du serveur définit cette valeur ; une valeur saisie ici est prioritaire. Videz le champ pour revenir à l’environnement.',
        property: 'ID de propriété GA4',
        propertyHint:
            'Le numéro sous Administration → Informations sur la propriété. Le compte de service a besoin du rôle Lecteur.',
        measurement: 'ID de mesure',
        measurementHint:
            'G-…, issu du flux de données. Nécessaire à l’événement d’inscription et proposé lors de l’ajout d’une balise ; les rapports n’en ont pas besoin.',
        signups: 'Événement d’inscription pour Analytics',
        signupsText:
            'Envoie les inscriptions finalisées à Analytics comme événement sign_up, uniquement pour les personnes qui ont accepté les cookies de mesure d’audience sur le site web et sans nommer de personne ni de société. Nécessite aussi l’ID de mesure ci-dessus.',
        secret: 'Secret d’API',
        secretReplace: 'Remplacer le secret d’API',
        secretHint:
            'Analytics → Administration → Flux de données → le flux du site web → Codes secrets des API Measurement Protocol. Enregistré chiffré et jamais réaffiché. Google semble accepter aussi un secret erroné : vérifiez dans Analytics que l’événement arrive.',
        secretRemove: 'Supprimer le secret',
        secretRemoveText:
            'Les inscriptions ne sont plus envoyées à Analytics, sauf si l’environnement du serveur contient un secret.',
        site: 'Propriété',
        siteHint:
            'sc-domain:example.com pour un domaine, ou https://example.com/ pour une adresse. Le compte de service a besoin d’un accès complet pour envoyer des sitemaps.',
        gtmAccount: 'ID du compte',
        gtmContainer: 'ID du conteneur',
        gtmHint:
            'Les deux numéros dans l’adresse de Tag Manager : accounts/…/containers/… (pas GTM-…). Le compte de service a besoin de l’autorisation Publier.',
        test: 'Tester la connexion',
        testOk: 'Connecté : {detail}',
        testFailed: 'Non connecté',
        unsaved:
            'Enregistrez d’abord ; le test utilise les valeurs enregistrées.',
        ready: 'Configuré, non testé',
        verified: 'Connexion opérationnelle',
        broken: 'Erreur de connexion',
        checkedAt: 'Dernière réponse : {time}',
        answered: 'Google a répondu.',
        notReady: 'Incomplet',
    },
};
export default google;

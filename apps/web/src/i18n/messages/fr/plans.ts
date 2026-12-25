import type { Messages } from '../en';

/** Plans, usage and gated features. */
const plans: Messages['plans'] = {
    tab: 'Forfait et utilisation',
    title: 'Forfait et utilisation',
    description:
        'Votre forfait, ce qu’il comprend et la part utilisée par l’espace de travail.',
    current: 'Forfait actuel',
    defaultPlan: 'Forfait par défaut',
    trialUntil:
        'Votre essai se termine le {date} ({count} jour restant).|Votre essai se termine le {date} ({count} jours restants).',
    trialEnd:
        'Sans forfait payé, l’espace de travail passe ensuite en lecture seule : vous pouvez toujours consulter et exporter vos données, mais les envois s’arrêtent.',
    overridden: 'Limites personnalisées',
    overriddenHint:
        'Messora a défini des limites spécifiques pour cet espace de travail.',
    status: {
        trial: 'Essai',
        active: 'Actif',
        past_due: 'Paiement dû',
        read_only: 'Lecture seule',
        canceled: 'Résilié',
    },
    usageTitle: 'Utilisation',
    usageHint:
        'Les appels API et les crédits IA repartent à zéro chaque mois (UTC). Une fois une limite atteinte, rien de ce qui existe n’est désactivé, mais vous ne pouvez plus rien ajouter. Quand les appels API ou les crédits IA du mois sont épuisés, les requêtes API et les réponses IA s’arrêtent jusqu’au mois suivant.',
    unlimited: 'Illimité',
    fairUse: 'Illimité (usage raisonnable)',
    of: '{used} sur {limit}',
    overLimit:
        'Limite dépassée : l’existant continue de fonctionner, mais plus rien ne peut être ajouté.',
    resources: {
        users: 'Utilisateurs',
        phone_numbers: 'Numéros WhatsApp',
        ai_agents: 'Agents IA',
        automation_flows: 'Flux d’automatisation actifs',
        storage_bytes: 'Stockage',
        knowledge_sources: 'Sources de la base de connaissances',
        knowledge_pages: 'Pages web de la base de connaissances',
        knowledge_text_bytes: 'Texte de la base de connaissances',
        webhook_endpoints: 'Endpoints de webhook',
        contacts: 'Contacts',
    },
    limits: {
        users: 'Utilisateurs',
        phone_numbers: 'Numéros WhatsApp',
        ai_agents: 'Agents IA',
        automation_flows: 'Flux d’automatisation actifs',
        ai_credits_per_month: 'Crédits IA / mois',
        api_calls_per_month: 'Appels API / mois',
        storage_bytes: 'Stockage',
        knowledge_sources: 'Sources de la base de connaissances',
        knowledge_pages: 'Pages web de la base de connaissances',
        knowledge_text_bytes: 'Texte de la base de connaissances',
        webhook_endpoints: 'Endpoints de webhook',
        webhook_deliveries_per_minute: 'Livraisons de webhook / minute',
        campaign_messages_per_second: 'Messages de campagne / seconde',
        contacts: 'Contacts',
        session_requests_per_minute: 'Requêtes du panneau / minute',
        api_key_requests_per_minute: 'Requêtes par clé API / minute',
    },
    apiCalls: 'Appels API ce mois-ci',
    apiCallsNone: 'L’API publique n’est pas incluse dans ce forfait.',
    credits: {
        title: 'Crédits IA ce mois-ci',
        hint: 'Chaque demande à l’IA dépense des crédits, davantage pour les longues conversations. À zéro, les réponses IA s’arrêtent et les conversations passent à votre équipe.',
        remaining: '{remaining} crédits restants sur {granted}',
        usedThisMonth: '{used} crédits utilisés ce mois-ci',
        resets: 'Remise à zéro le {date}',
        unlimited: 'Mesuré, sans limite sur ce forfait',
        exhausted:
            'Les crédits IA de ce mois sont épuisés : les réponses IA et les étapes IA utilisant les clés de Messora sont suspendues jusqu’au {date}.',
    },
    featuresTitle: 'Fonctionnalités',
    partnerActive: {
        title: 'Programme fournisseurs',
        badge: 'Actif',
        description:
            'Votre espace de travail est un fournisseur de notifications : gérez vos sous-clients, leurs crédits et le coût en crédits de chaque modèle via la Partner API, avec une clé API disposant des scopes partenaire.',
        docs: 'Documentation de la Partner API',
    },
    included: 'Inclus',
    notIncluded: 'Non inclus',
    notInstalled: 'Inclus, pas encore installé',
    notActive: 'Inclus, inactif pour le moment',
    features: {
        custom_smtp: {
            name: 'Serveur SMTP propre',
            hint: 'Envoyez des e-mails via le serveur de messagerie de votre entreprise.',
        },
        byo_ai_keys: {
            name: 'Clés IA propres',
            hint: 'Utilisez vos propres clés OpenAI, Anthropic, Gemini ou DeepSeek ; aucun crédit consommé.',
        },
        custom_domain: {
            name: 'Domaine personnalisé',
            hint: 'Ouvrez le panneau et l’API sur votre propre domaine.',
        },
        public_api: {
            name: 'API publique',
            hint: 'Des clés API pour vos propres systèmes.',
        },
        webhooks: {
            name: 'Webhooks',
            hint: 'Notifications d’événements signées vers vos systèmes.',
        },
        ai_agents: {
            name: 'Agents IA',
            hint: 'Réponses IA, brouillons et étapes d’automatisation IA.',
        },
        mcp_server: {
            name: 'Serveur MCP',
            hint: 'Claude, ChatGPT, Cursor et d’autres applications IA travaillent dans l’espace de travail via MCP.',
        },
        ai_assistant: {
            name: 'Assistant IA',
            hint: 'Un assistant dans le panneau qui travaille avec vos données ; les modifications nécessitent votre approbation.',
        },
        mcp_contacts: {
            name: 'MCP : contacts',
            hint: 'Les applications IA recherchent et modifient les contacts, étiquettes et groupes.',
        },
        mcp_inbox: {
            name: 'MCP : boîte de réception',
            hint: 'Les applications IA lisent les conversations, répondent et les attribuent.',
        },
        mcp_messaging: {
            name: 'MCP : messages',
            hint: 'Les applications IA envoient des messages et des modèles.',
        },
        mcp_templates: {
            name: 'MCP : modèles et offres',
            hint: 'Les applications IA créent des brouillons de modèles et des offres.',
        },
        mcp_campaigns: {
            name: 'MCP : campagnes',
            hint: 'Les applications IA préparent, planifient et analysent les campagnes.',
        },
        mcp_automations: {
            name: 'MCP : automatisations',
            hint: 'Les applications IA créent et activent ou désactivent des automatisations.',
        },
        mcp_webhooks: {
            name: 'MCP : webhooks',
            hint: 'Les applications IA configurent les endpoints de webhook.',
        },
        mcp_library: {
            name: 'MCP : médiathèque',
            hint: 'Les applications IA listent la médiathèque.',
        },
        mcp_insights: {
            name: 'MCP : recherche et statistiques',
            hint: 'Les applications IA effectuent des recherches et lisent les statistiques.',
        },
        mcp_market: {
            name: 'MCP : Market',
            hint: 'Les applications IA lisent le Market ; l’installation reste dans le Market et l’assistant.',
        },
        mcp_ai_profiles: {
            name: 'MCP : profils IA',
            hint: 'Les applications IA lisent et modifient les profils IA (avec les agents IA dans le plan).',
        },
        mcp_support: {
            name: 'MCP : support',
            hint: 'Les applications IA lisent, ouvrent et répondent aux tickets de support de l’espace de travail.',
        },
        partner: {
            name: 'Programme fournisseurs (Partner API)',
            hint: 'Sous-clients, leurs crédits avec date d’expiration et un tarif en crédits par modèle, via la Partner API.',
        },
    },
    compareTitle: 'Comparer les forfaits',
    compareHint:
        'Les prix sont dans la devise de votre entreprise (TL en Turquie, dollars américains à l’étranger) ; la page Facturation indique le total avec taxe. Annuel : 12 mois pour le prix de 10.',
    monthly: 'Mensuel',
    yearly: 'Annuel',
    perMonth: '{price} / mois',
    perYear: '{price} / an',
    customPricing: 'Sur devis',
    fromPrice: 'à partir de {price}',
    yourPlan: 'Votre forfait',
    change: {
        button: 'Changer de forfait',
        title: 'Demander un changement de forfait',
        description:
            'Choisissez le forfait souhaité ; Messora vous contactera. Pour changer sans attendre, achetez le forfait sur la page Facturation.',
        trial: 'La demande ne modifie pas la date de fin de votre essai.',
        billing: 'Aller à la facturation',
        plan: 'Forfait',
        cycle: 'Facturation',
        message: 'Message (facultatif)',
        messagePlaceholder:
            'Par ex. quand vous souhaitez changer, ou ce dont vous avez besoin.',
        submit: 'Envoyer la demande',
        sent: 'Demande envoyée. Nous vous recontactons rapidement.',
        open: 'Changement de forfait demandé : {plan} ({cycle}) le {date}. Nous vous recontactons rapidement.',
        ask: 'Envoyer une demande',
    },
    upgrade: {
        title: 'Non inclus dans votre forfait',
        hint: '{feature} n’est pas inclus dans votre forfait.',
        link: 'Voir les forfaits',
        limit: 'La limite de votre forfait est atteinte ({resource} : {current} sur {limit}).',
        limitAdded: 'Nouveaux contacts dans cette campagne : {added}.',
        limitShort: 'La limite de votre forfait pour {resource} est atteinte.',
        market: 'Installer depuis le Market',
        marketTitle: 'Une extension du Market',
        extension: {
            not_installed:
                '{feature} est une extension du Market : installez-la pour l’utiliser.',
            not_entitled:
                '{feature} n’est pas inclus dans votre forfait ; obtenez-le dans le Market.',
            paused: '{feature} est en pause : reprenez-le dans le Market.',
            requires_inactive:
                '{feature} a besoin d’une autre extension qui n’est pas active.',
            inactive: '{feature} n’est pas actif dans votre espace de travail.',
        },
    },
    banner: {
        credits:
            'Les crédits IA de ce mois sont épuisés ; les réponses IA sont suspendues.',
        link: 'Forfait et utilisation',
    },
    email: {
        senderTitle: 'Expéditeur',
        senderHint:
            'Les e-mails partent de l’expéditeur de Messora avec le nom de votre entreprise comme nom d’expéditeur. Les réponses arrivent à votre adresse de réponse.',
        from: 'Adresse d’expédition',
        displayName: 'Nom de l’expéditeur',
        replyTo: 'Adresse de réponse',
        replyToHint:
            'Destination des réponses à vos e-mails. Vide : l’adresse de Messora.',
        notConfigured: 'L’expéditeur de Messora n’est pas encore configuré.',
        mode: {
            platform: 'Expéditeur Messora',
            custom: 'Votre serveur SMTP',
        },
        customTitle: 'Votre propre serveur SMTP',
        customHint:
            'Les forfaits Enterprise peuvent envoyer via leur propre serveur de messagerie. En cas d’échec, l’e-mail part de l’expéditeur de Messora et un avertissement s’affiche ici.',
        customLocked:
            'L’envoi via votre propre serveur SMTP est inclus dans le forfait Enterprise.',
        lastFailure:
            'Votre serveur SMTP a échoué le {date} ({error}) ; l’e-mail a été envoyé depuis l’expéditeur de Messora.',
        saved: 'Paramètres e-mail enregistrés.',
        replyToInvalid:
            'Saisissez une adresse e-mail complète, par exemple info@example.com.',
    },
    ai: {
        storedUnused:
            'Cet espace de travail a encore ses propres clés enregistrées. Elles sont conservées mais non utilisées sur ce forfait ; vous pouvez les supprimer.',
        ownLocked:
            'Les clés IA propres sont incluses dans le forfait Enterprise. D’ici là, Messora AI et les crédits IA de votre forfait sont utilisés.',
        ownFallback:
            'Tant qu’aucune de vos clés n’est choisie, ou si la clé choisie est désactivée, Messora AI est utilisée et des crédits IA sont décomptés.',
    },
    gate: {
        apiKeys:
            'L’API publique n’est pas incluse dans votre forfait. Les clés API nécessitent le forfait Growth ou supérieur.',
        webhooks: 'Les webhooks ne sont pas inclus dans votre forfait.',
    },
    admin: {
        nav: {
            plans: 'Forfaits',
            planRequests: 'Demandes de forfait',
            aiKeys: 'Clés IA',
        },
        plans: {
            title: 'Forfaits',
            description:
                'Limites, fonctionnalités et prix catalogue des forfaits. Les modifications s’appliquent à toutes les entreprises d’un forfait en moins de 30 secondes.',
            add: 'Ajouter un forfait',
            edit: 'Modifier',
            key: 'Clé',
            name: 'Nom',
            nameTr: 'Nom (turc)',
            nameEn: 'Nom (anglais)',
            descriptionTr: 'Description (turc)',
            descriptionEn: 'Description (anglais)',
            sort: 'Ordre',
            tenants: 'Entreprises',
            prices: 'Prix',
            priceMonthly: 'Prix mensuel',
            priceYearly: 'Prix annuel',
            customPricing: 'Prix sur devis',
            active: 'Actif',
            activeHint: 'Peut être attribué aux entreprises.',
            public: 'Public',
            publicHint:
                'Affiché dans la comparaison des forfaits des espaces de travail.',
            hidden: 'Masqué',
            inactive: 'Inactif',
            limitsTitle: 'Limites',
            limitsHint: '0 signifie aucune limite.',
            featuresTitle: 'Fonctionnalités',
            saved: 'Forfait enregistré.',
            created: 'Forfait ajouté.',
            keyHint:
                'Lettres minuscules, chiffres, - et _ (non modifiable ensuite).',
        },
        tenant: {
            title: 'Forfait',
            description:
                'Le forfait de l’entreprise, son utilisation et ses crédits IA.',
            plan: 'Forfait',
            assign: 'Enregistrer le forfait',
            assigned: 'Forfait enregistré.',
            downgradeHint:
                'Rien n’est supprimé lors du passage à un forfait inférieur : ce qui dépasse une limite continue de fonctionner, seule la création de nouveaux éléments est refusée.',
            lots: 'Lots de crédits',
            lotsEmpty: 'Aucun lot de crédits pour le moment.',
            source: {
                plan: 'Forfait',
                grant: 'Attribution',
                purchase: 'Achat',
            },
            granted: 'Attribués',
            used: 'Utilisés',
            remaining: 'Restants',
            expires: 'Expiration',
            never: 'Jamais',
            note: 'Note',
            grant: 'Attribuer des crédits IA',
            grantHint:
                'Ajoutés en plus des crédits mensuels du forfait ; consignés dans les deux journaux d’audit.',
            credits: 'Crédits',
            expiresAt: 'Expiration (facultatif)',
            grantNote: 'Motif',
            granted_: 'Crédits attribués.',
            submitGrant: 'Attribuer',
            assignTitle: 'Passer l’offre de {from} à {to} ?',
            assignText:
                'Les nouvelles limites et fonctions s’appliquent tout de suite. La période en cours, l’essai et les proformas ouvertes ne changent pas ; le nouveau prix vaut dès la prochaine proforma. Le changement est inscrit au journal d’audit de l’entreprise.',
        },
        limits: {
            title: 'Limites propres',
            description:
                'Limites et fonctionnalités qui remplacent celles du forfait pour cette entreprise.',
            none: 'Aucune limite propre. Les valeurs du forfait s’appliquent.',
            edit: 'Modifier',
            dialogHint:
                'Une ligne activée remplace la valeur du forfait. Une ligne désactivée suit le forfait.',
            limitsTab: 'Limites',
            template: 'Modèle',
            pickTemplate: 'Remplir depuis un modèle',
            noTemplates: 'Aucun modèle pour l’instant',
            templateName: 'Nom du modèle',
            saveTemplate: 'Enregistrer comme modèle',
            updateTemplate: 'Mettre à jour le modèle',
            deleteTemplate: 'Supprimer le modèle',
            deleteConfirm:
                'Supprimer {name} ? Les limites des entreprises remplies avec ce modèle ne changent pas.',
            templateHint:
                'Le modèle est copié dans l’entreprise. Le modifier ensuite ne change aucune entreprise.',
            templateSaved: 'Modèle enregistré.',
            templateDeleted: 'Modèle supprimé.',
            planValue: 'Dans le forfait : {value}',
            useOwn: '{name} : valeur propre',
            asPlanOn: 'Dans le forfait : activé',
            asPlanOff: 'Dans le forfait : désactivé',
            plan: 'Forfait',
            on: 'Oui',
            off: 'Non',
            clear: 'Tout remettre au forfait',
            save: 'Enregistrer les limites',
            saved: 'Limites propres enregistrées.',
            count: '{count} valeurs propres',
            needPlan: 'Attribuez d’abord un forfait à l’entreprise.',
        },
        tenants: { plan: 'Forfait' },
        aiKeys: {
            title: 'Clés IA',
            description:
                'Les clés fournisseur de Messora. L’IA de toutes les entreprises fonctionne toujours avec ces clés et se paie en crédits IA.',
            alwaysTitle: 'L’IA utilise toujours la clé de la plateforme',
            alwaysHint:
                'Les entreprises ne peuvent choisir ni fournisseur, ni modèle, ni clé, et ne peuvent pas connecter la leur. La clé utilisée est la clé par défaut choisie ci-dessous.',
            add: 'Ajouter une clé',
            kind: 'Fournisseur',
            name: 'Nom',
            apiKey: 'Clé API',
            apiKeyKeep: 'Laissez vide pour conserver la clé enregistrée.',
            baseUrl: 'Endpoint (facultatif)',
            enabled: 'Activée',
            models: '{count} modèles',
            test: 'Tester',
            tested: 'Vérifiée : {status}',
            remove: 'Retirer',
            removeConfirm:
                'Retirer la clé {name} de Messora ? L’IA qui utilise cette clé s’arrête jusqu’au choix d’une autre clé par défaut.',
            removed: 'Clé retirée.',
            saved: 'Clé enregistrée.',
            empty: 'Aucune clé pour le moment.',
            lastCheck: 'Dernière vérification {date}',
            kindsHint:
                'DeepSeek n’est pas disponible : la liste publiée des sous-traitants ultérieurs ne l’autorise pas pour la clé de la plateforme.',
            refusedTitle: 'Les clés DeepSeek ne peuvent pas servir Messora AI',
            refusedHint:
                '{name} : la liste publiée des sous-traitants ultérieurs n’autorise pas DeepSeek pour la clé de la plateforme, cette clé n’est donc jamais utilisée. Supprimez-la et choisissez une autre clé par défaut si c’était elle.',
            creditsTitle: 'Crédits IA et modèle par défaut',
            creditsHint:
                'Crédits facturés par appel = coût selon la table de prix de la plateforme (USD) × majoration ÷ USD par crédit, arrondi au 0,001 crédit supérieur. Un modèle sans prix coûte le montant forfaitaire par appel réussi.',
            usdPerCredit: 'USD par crédit',
            markup: 'Majoration',
            unpriced: 'Crédits par appel sans prix',
            defaultProvider: 'Clé par défaut',
            defaultModel: 'Modèle par défaut',
            defaultHint:
                'Tous les espaces de travail fonctionnent avec cette clé et ce modèle. Sans eux, l’IA ne fonctionne pas. Les espaces de travail ne voient jamais lesquels sont utilisés.',
            none: 'Aucun',
            settingsSaved: 'Paramètres IA enregistrés.',
            example: 'Exemple : un appel coûtant 0,002 $ = {credits} crédits.',
            noneWarning:
                'Sans fournisseur par défaut, les réponses de l’IA restent désactivées dans tous les espaces.',
        },
        email: {
            title: 'Expéditeur e-mail',
            description:
                'L’expéditeur de la plateforme pour tous les e-mails (Resend via SMTP). Les e-mails des espaces de travail partent de celui-ci avec le nom de l’entreprise.',
            source: {
                panel: 'Défini ici',
                env: 'Depuis l’environnement (SMTP_*)',
                none: 'Non configuré',
            },
            resendHint:
                'Resend : hôte smtp.resend.com, port 465, TLS « tls », utilisateur « resend », mot de passe = la clé API Resend ; l’adresse d’expédition doit appartenir à un domaine vérifié dans Resend.',
            envTitle: 'Environnement',
            envHint:
                'Sans expéditeur défini ici, les variables SMTP_* de l’environnement sont utilisées.',
            host: 'Hôte',
            port: 'Port',
            username: 'Utilisateur',
            password: 'Mot de passe',
            passwordKeep:
                'Laissez vide pour conserver le mot de passe enregistré.',
            from: 'De',
            tls: 'TLS',
            save: 'Enregistrer l’expéditeur',
            clear: 'Utiliser l’environnement',
            saved: 'Expéditeur enregistré.',
            testTo: 'Envoyer un e-mail de test à',
            test: 'Envoyer un test',
            testSent: 'E-mail de test envoyé.',
        },
        requests: {
            title: 'Demandes de forfait',
            description: 'Les entreprises qui demandent un autre forfait.',
            empty: 'Aucune demande.',
            all: 'Toutes',
            status: { open: 'Ouverte', done: 'Traitée', declined: 'Refusée' },
            company: 'Entreprise',
            from: 'De',
            to: 'Vers',
            cycle: 'Facturation',
            message: 'Message',
            requestedBy: 'Demandée par',
            created: 'Demandée le',
            resolve: 'Traiter',
            resolveTitle: 'Traiter la demande',
            outcome: 'Résultat',
            note: 'Note',
            apply: 'Attribuer maintenant le forfait demandé',
            resolved: 'Demande clôturée.',
        },
    },
};

export default plans;

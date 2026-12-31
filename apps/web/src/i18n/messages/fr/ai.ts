import type { Messages } from '../en';

/** AI providers, models, prices, company settings and AI profiles. */
const ai: Messages['ai'] = {
    tab: 'IA',
    title: 'IA',
    description: 'Décidez si l’IA fonctionne et ce qu’elle dit à vos clients.',
    kinds: {
        openai: 'OpenAI',
        anthropic: 'Anthropic',
        gemini: 'Google Gemini',
        deepseek: 'DeepSeek',
        fake: 'Factice (tests)',
    },
    unknown: 'inconnu',
    /** Messora's own AI: no provider or model name is ever shown. */
    system: {
        name: 'Messora AI',
        unavailable:
            'Messora AI est injoignable pour le moment : aucune réponse IA n’est envoyée et les conversations reviennent à votre équipe. Vos paramètres sont conservés. Si cela dure, écrivez au support.',
    },
    settings: {
        title: 'Paramètres IA de l’entreprise',
        description:
            'Quand l’IA est désactivée, rien ne fonctionne avec l’IA : ni réponses, ni suggestions, ni étapes d’automatisation.',
        enabled: 'Utiliser l’IA',
        enabledHintSystem:
            'Fonctionne sans configuration : Messora AI est utilisée et payée en crédits IA.',
        disclosure: 'Mention de l’IA',
        disclosureHint:
            'Comment l’IA indique aux clients qu’ils échangent avec un assistant IA.',
        notice: 'Avis de partage des données',
        noticeHint:
            'Explique que les messages sont transmis au fournisseur d’IA et ne servent jamais à l’entraînement.',
        turkish: 'Turc',
        english: 'Anglais',
        chooseModel: 'Choisir un modèle',
        saved: 'Paramètres IA enregistrés.',
        editors: {
            title: 'Qui peut modifier ces paramètres',
            description:
                'Le propriétaire le peut toujours. Lui seul choisit les autres personnes.',
            owner: 'Propriétaire',
            readOnly:
                'Seuls le propriétaire et les personnes qu’il a choisies peuvent modifier ces paramètres.',
            saved: 'Les personnes ont été enregistrées.',
        },
        maxReplies: 'Réponses de l’IA par conversation et par heure',
        maxRepliesHint:
            'Garde-fou de débit et de coût. Au-delà, la conversation est confiée à une personne.',
        contextMessages: 'Messages lus par l’IA',
        contextMessagesHint:
            'Nombre de messages récents vus par un tour de l’IA.',
        classify: 'Classer les réponses aux campagnes',
        classifyHint:
            'L’IA lit la première réponse écrite de chaque contact à une campagne, la classe comme positive, négative ou neutre et étiquette le destinataire (une requête supplémentaire par réponse). Les réponses rapides touchées et les étiquettes posées par des personnes sont conservées. La fenêtre d’attribution se règle dans Protection des campagnes.',
        training:
            'Messora demande aux fournisseurs de ne pas conserver les données de conversation ni de s’en servir pour l’entraînement lorsqu’ils le permettent.',
    },
    usage: {
        title: 'Utilisation de l’IA',
        description: 'Le nombre de requêtes IA et de crédits IA utilisés.',
        range: 'Période',
        ranges: {
            '7': '7 derniers jours',
            '30': '30 derniers jours',
            '90': '90 derniers jours',
            month: 'Ce mois-ci',
        },
        requests: 'Requêtes',
        replies: 'Réponses générées',
        credits: 'Crédits IA',
        creditsHint: 'Utilisés sur cette période',
        failed: 'Requêtes en échec',
        latency: 'Latence moyenne',
        handoffReasons: 'Pourquoi l’IA a transféré',
        handoffReasonsEmpty: 'Aucun transfert sur cette période.',
        handoffRate: 'Taux de transfert',
        handoffHint:
            '{escalations} transferts sur {conversations} conversations IA',
        dailyCredits: 'Crédits IA par jour',
        dailyCreditsHint: 'Crédits utilisés par jour.',
        byCampaign: 'Par campagne',
        byPurpose: 'Par finalité',
        outsideCampaigns: 'Hors campagnes',
        columns: {
            name: 'Nom',
            requests: 'Requêtes',
            credits: 'Crédits IA',
            failed: 'Échecs',
            latency: 'Latence moy.',
        },
        routingLine:
            'Routage par IA : {n} appels, {unsure} incertains (envoyés au service par défaut).',
        byDepartment: 'Routage par service',
        noDepartment: 'Aucun service',
        purposes: {
            routine: 'Ora: d’elle-même',
            reply: 'Réponse',
            suggest: 'Suggestion',
            classify: 'Classification',
            extract: 'Extraction',
            summarize: 'Résumé',
            automation: 'Automatisation',
            test: 'Test',
            assistant: 'Ora',
            route: 'Routage',
            auto_reply: 'Détection des réponses automatiques',
            answer_review: 'Évaluation d’une réponse',
        },
        empty: 'Aucune requête IA sur cette période.',
        perReply: 'Dépensés sur cette période, environ {credits} par réponse',
    },
    /** Used by the platform admin panel. */
    providers: {
        kind: 'Fournisseur',
        status: {
            unknown: 'Non vérifiée',
            ok: 'Fonctionnelle',
            invalid: 'Clé non valide',
            no_balance: 'Solde insuffisant',
            error: 'Erreur',
        },
    },
    models: {
        title: 'Catalogue des modèles',
        description:
            'Tels que la liste de chaque fournisseur les présente. « inconnu » signifie que le fournisseur ne le précise pas ; Messora ne devine jamais.',
        empty: 'Aucun modèle pour le moment',
        emptyHint:
            'Connectez un fournisseur et actualisez sa liste de modèles.',
        columns: {
            model: 'Modèle',
            provider: 'Fournisseur',
            context: 'Contexte',
            output: 'Sortie max.',
            capabilities: 'Capacités',
            price: 'Prix par 1M (entrée / sortie)',
        },
        capabilities: {
            tools: 'Outils',
            structured_output: 'Sortie structurée',
            vision: 'Vision',
            thinking: 'Raisonnement',
        },
        noPrice: 'Aucun prix',
        confirmed: 'Confirmé',
        unconfirmed: 'Non confirmé',
        editPrice: 'Modifier le prix',
        addPrice: 'Ajouter un prix',
    },
    prices: {
        managedByPlatform:
            'Messora gère la grille de prix pour chaque espace de travail ; les coûts IA sont calculés à partir de celle-ci.',
        title: 'Grille de prix',
        description:
            'Aucun fournisseur ne publie ses prix via une API. Les lignes initiales et importées restent non confirmées jusqu’à ce qu’un admin les vérifie par rapport à la source.',
        import: 'Importer la liste de prix LiteLLM',
        importHint:
            'Importez le fichier model_prices_and_context_window.json de LiteLLM (MIT). Messora ne le télécharge jamais lui-même.',
        imported: '{prices} prix importés ({skipped} entrées ignorées).',
        importFailed: 'La liste de prix n’a pas été importée.',
        effectiveFrom: 'Valable à partir du',
        effectiveTo: 'Valable jusqu’au (exclu)',
        pattern: 'Identifiant ou préfixe* du modèle',
        patternHint:
            'Un identifiant de modèle exact, ou un préfixe se terminant par * (gpt-6*).',
        input: 'Entrée',
        cachedInput: 'Entrée en cache',
        cacheWrite5m: 'Écriture en cache (5 min)',
        cacheWrite1h: 'Écriture en cache (1 h)',
        output: 'Sortie',
        currency: 'Devise',
        perMillion: 'par 1M de tokens',
        sourceUrl: 'Source',
        notes: 'Notes',
        rules: 'Règles (JSON)',
        rulesHint:
            'Seuils ({"thresholds":[{"input_tokens_over":200000,"input":"4"}]}) et plages horaires ({"windows":[{"weekdays":[1,2,3,4,5],"start":"01:00","end":"04:00","multiplier":"2"}]}), en UTC sauf si time_zone est défini.',
        rulesInvalid: 'Les règles doivent être un objet JSON.',
        confirm: 'J’ai vérifié ces chiffres par rapport à la source',
        saved: 'Prix enregistré.',
        created: 'Prix ajouté.',
        deleted: 'Prix supprimé.',
        delete: 'Supprimer le prix',
        deleteTitle: 'Supprimer ce prix ?',
        deleteBody: 'Les coûts déjà enregistrés conservent leur montant.',
        source: {
            seed: 'Initial',
            litellm: 'LiteLLM',
            manual: 'Manuel',
        },
        rulesCount: '{count} règle|{count} règles',
    },
    profiles: {
        nav: 'Profils IA',
        title: 'Profils IA',
        description:
            'Comment l’IA se comporte sur chaque numéro WhatsApp : ses instructions, quand elle passe la main et ce qu’elle peut recueillir.',
        new: 'Nouveau profil',
        empty: 'Aucun profil IA pour le moment',
        emptyHint:
            'Un profil indique à l’IA comment répondre sur un numéro WhatsApp : votre activité, le ton et le moment où une personne prend le relais.',
        columns: {
            name: 'Profil',
            number: 'Numéro',
            autoReply: 'Réponse auto.',
            status: 'Statut',
        },
        status: { active: 'Actif', paused: 'En pause' },
        noNumber: 'Aucun numéro',
        aiOff: 'L’IA est désactivée pour l’entreprise. Les profils n’ont aucun effet tant qu’elle n’est pas activée.',
        warnings: {
            disclosure_off:
                'L’IA n’indique pas qu’elle est une IA. Les clients peuvent penser qu’ils échangent avec une personne.',
            no_number: 'Pas encore associé à un numéro.',
        },
        back: 'Tous les profils',
        general: 'Général',
        openSettings: 'Ouvrir les paramètres IA',
        name: 'Nom du profil',
        number: 'Numéro WhatsApp',
        numberHint: 'Chaque numéro a au plus un profil.',
        systemPrompt: 'Instructions',
        systemPromptHint:
            'Qui est l’IA, ce qu’elle sait de l’entreprise, son ton. Les règles de la plateforme (transfert, mention de l’IA, collecte de données) sont ajoutées automatiquement.',
        tokens: '≈ {count} tokens',
        autoReply: 'Répondre automatiquement',
        autoReplyHint:
            'Désactivé : l’IA se contente de suggérer des réponses que l’équipe envoie.',
        profileStatus: 'Statut',
        handoff: 'Transfert à une personne',
        onRequest: 'Lorsque le client demande à parler à une personne',
        onRequestLocked:
            'Toujours activé. La Business Messaging Policy de Meta exige un moyen rapide et clair de joindre une personne.',
        onLowConfidence: 'Quand l’IA est moins sûre que (%)',
        onLowConfidenceOff: 'Désactivé',
        onNoAnswer: 'Lorsque l’IA ne peut pas répondre',
        criticalIntents: 'Sujets toujours transmis à une personne',
        criticalIntentsHint:
            'Séparez-les par des virgules, par exemple : réclamation, remboursement.',
        onHumanTakeover: 'Lorsqu’une personne prend le relais',
        onHumanTakeoverHint:
            'Ce que fait l’IA après qu’un agent a répondu, pris le relais ou après une escalade.',
        takeoverOff: 'Arrêter l’IA',
        takeoverSuggest: 'Continuer à suggérer des réponses',
        onUnauthorized:
            'Lorsque le client a besoin d’une action que l’IA ne peut pas effectuer',
        dataCollection: 'Collecte d’informations',
        dataEnabled: 'Collecter des informations auprès des clients',
        dataHint:
            'Seuls les champs listés ici sont demandés. Les données collectées sont marquées « collecté par l’IA, non vérifié ».',
        field: 'Champ',
        fieldLabel: 'Comment l’IA le demande',
        required: 'Obligatoire',
        fieldType: 'Type',
        fieldTypes: {
            text: 'Texte',
            email: 'E-mail',
            phone: 'Téléphone',
            select: 'Choix',
            number: 'Nombre',
            date: 'Date',
        },
        options: 'Choix',
        optionsHint: 'Choix séparés par des virgules (Or, Argent)',
        handoffWhenComplete:
            'Confier un nouveau contact à l’équipe une fois les champs obligatoires collectés',
        addField: 'Ajouter un champ',
        removeField: 'Retirer',
        contactFields: 'Champs du contact',
        customAttributes: 'Attributs personnalisés',
        mayCreate: 'Peut créer un contact pour un numéro inconnu',
        mayUpdate: 'Peut mettre à jour les champs d’un contact existant',
        lookups: 'Recherches',
        lookupsHint:
            'Ce que l’IA peut consulter pendant qu’elle répond. Elle ne fait que lire et ne communique une commande qu’au numéro de téléphone avec lequel elle a été passée.',
        lookupGroups: {
            crm: {
                title: 'Fiche CRM',
                hint: 'Le commercial, le rendez-vous, le devis en cours et la dernière vente du client lui-même.',
            },
            store: {
                title: 'Boutique en ligne',
                hint: 'Produits, prix, stock et commandes du client lui-même.',
            },
        },
        pace: 'Rythme de réponse naturel',
        paceHint:
            'L’IA envoie sa réponse après une courte attente au lieu de l’envoyer aussitôt. Seul le moment de l’envoi change ; la mention d’IA du profil reste la même.',
        paceEnabled: 'Attendre avant d’envoyer la réponse',
        paceEnabledHint:
            'Si un client écrit plusieurs messages, elle attend le dernier et répond à tous en une fois. Si quelqu’un de votre équipe écrit ou reprend la conversation entre-temps, la réponse n’est pas envoyée.',
        paceMin: 'Attente minimale (secondes)',
        paceMax: 'Attente maximale (secondes)',
        paceRange:
            'Après le dernier message du client, {max} secondes au plus.',
        paceByLength: 'Attendre plus longtemps pour une réponse plus longue',
        paceByLengthHint:
            'Désactivé, elle attend une durée aléatoire entre les deux.',
        paceTyping: 'Afficher « écrit… » pendant l’attente',
        paceTypingHint:
            'L’indicateur marque le message du client comme lu. Il n’apparaît pas si les accusés de lecture sont désactivés dans les paramètres généraux.',
        readFiles: {
            title: 'Fichiers des clients',
            label: 'Lire les fichiers des clients',
            hint: 'Lit les images et les fichiers PDF, Word, Excel et CSV envoyés par un client et s’en sert dans sa réponse. L’IA ne décide rien sur un reçu, une pièce d’identité ou un document de santé et transmet la conversation. Un fichier illisible est aussi transmis, jamais deviné.',
        },
        handoffOptions: {
            title: 'Lors du transfert',
            message: 'Message de transfert',
            messageHint:
                'Envoyé une fois au client quand l’IA transfère la conversation (tant que la fenêtre de 24 heures est ouverte). Laissez vide pour ne rien envoyer. Ne promettez rien que vous ne puissiez tenir.',
            messagePlaceholder: 'J’ai transmis votre message à notre équipe.',
            assignTo: 'Responsable des conversations transférées',
            assignToHint:
                'Une conversation sans responsable est attribuée à cette personne, qui est avertie. Un service répartit lui-même ses conversations.',
            assignNobody: 'Personne (file de l’équipe)',
            assignGone: 'Personne qui ne peut plus être désignée',
            askFirst: 'Poser d’abord une question quand elle ne sait pas',
            askFirstHint:
                'Si elle ne connaît pas la réponse ou n’est pas sûre, elle pose une question de clarification avant de transférer ; si cela ne suffit pas, elle transfère. Les demandes d’un humain, les sujets critiques et les actions non autorisées sont toujours transférés aussitôt.',
            askTeam: 'Demander à l’équipe quand elle ne sait pas',
            askTeamHint:
                'Toutes les personnes qui peuvent répondre au client reçoivent la question. La réponse est transmise au client et l’IA continue. Le client peut attendre jusqu’à 10 minutes ; sans réponse, la conversation est transférée comme d’habitude. Les demandes d’un humain et les sujets sensibles sont toujours transférés aussitôt. Ne fonctionne pas sur les numéros reliés à ClickFix ni en dehors des horaires du service.',
            askTeamNotice: 'Message au client en attendant',
            askTeamNoticeHint:
                'Envoyé une fois quand l’équipe est interrogée. Laissez vide pour ne rien envoyer.',
            askTeamNoticePlaceholder: 'Je demande à notre équipe.',
        },
        lookupsNoStore:
            'Aucune boutique n’est encore connectée ; l’IA l’utilisera dès que vous en connecterez une.',
        actions: 'Actions autorisées',
        actionsHint: 'L’IA ne peut effectuer que les actions autorisées ici.',
        actionKinds: {
            create_contact: 'Créer des contacts',
            update_contact_fields: 'Mettre à jour les champs des contacts',
            add_tag: 'Ajouter des étiquettes',
            assign_conversation: 'Attribuer des conversations',
            add_internal_note: 'Ajouter des notes internes',
        },
        automations: 'Automatisations qu’elle peut exécuter',
        disclosure: 'Indiquer qu’il s’agit d’une IA',
        disclosureModes: {
            always_first_message: 'Dans le premier message',
            on_question: 'Sur demande',
            off: 'Jamais',
        },
        save: 'Enregistrer le profil',
        saved: 'Profil enregistré.',
        created: 'Profil créé.',
        delete: 'Supprimer le profil',
        deleteTitle: 'Supprimer {name} ?',
        deleteBody: 'Le numéro ne reçoit plus de réponses de l’IA.',
        deleted: 'Profil supprimé.',
        saveFirst: 'Enregistrez le profil pour le tester.',
        promptEmpty:
            'Sans instructions, l’IA ne sait rien de votre activité : indiquez horaires, prix, livraison et retours.',
        locked: 'L’extension Agents IA n’est pas active : ces profils ne font rien. Ils sont conservés et fonctionneront de nouveau après l’installation.',
        changedElsewhere:
            'Ce profil a été modifié ailleurs depuis que vous l’avez ouvert. Copiez ce que vous voulez garder, rechargez la page et réessayez.',
        paused: 'Ne répond pas en ce moment',
    },
    test: {
        title: 'Console de test',
        description:
            'Testez un exemple de conversation avec le profil enregistré. Rien n’est envoyé aux clients ; la requête compte comme utilisation de l’IA (test).',
        roles: {
            user: 'Client',
            assistant: 'IA',
            operator_note: 'Note interne',
        },
        placeholder: 'Écrivez un message…',
        add: 'Ajouter',
        run: 'Exécuter',
        clear: 'Effacer',
        reply: 'Réponse',
        confidence: 'Confiance',
        intent: 'Intention',
        escalate: 'Transférer',
        yes: 'Oui',
        no: 'Non',
        reason: 'Motif',
        extracted: 'Informations collectées',
        credits: '{credits} crédits IA consommés',
        latency: '{ms} ms',
        instructions: 'Instructions envoyées au modèle',
        lookups: 'Recherches effectuées',
        lookupsNote: 'Les réponses étaient des données d’exemple.',
        useReply: 'Ajouter à la conversation',
        empty: 'Ajoutez au moins un message client.',
    },
};
export default ai;

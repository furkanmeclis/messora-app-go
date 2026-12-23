import type { Messages } from '../en';

const automations: Messages['automations'] = {
    status: { active: 'Active', inactive: 'Inactive' },
    list: {
        title: 'Automatisations',
        description:
            'Répondez, étiquetez, créez des branches et attendez automatiquement lorsqu’un événement se produit.',
        emptyTitle: 'Aucune automatisation pour le moment',
        emptyDescription:
            'Répondez à des mots-clés, étiquetez des contacts ou relancez après un délai sans lever le petit doigt.',
        createFirst: 'Créer votre première automatisation',
        columns: {
            name: 'Nom',
            trigger: 'Déclencheur',
            active: 'Active',
            runs: 'Exécutions',
            lastRun: 'Dernière exécution',
            actions: 'Actions',
        },
        never: 'Jamais',
        runsOf: 'Exécutions de {name}',
        edit: 'Modifier {name}',
        view: 'Afficher {name}',
        activeLabel: 'Active : {name}',
    },
    new: {
        title: 'Nouvelle automatisation',
        description:
            'Choisissez ce qui la déclenche et ce qu’elle fait. Elle reste désactivée jusqu’à ce que vous l’activiez.',
    },
    delete: {
        label: 'Supprimer {name}',
        title: 'Supprimer « {name} » ?',
        description:
            'Les exécutions en cours s’arrêtent et l’historique des exécutions est également supprimé. Cette action est irréversible.',
    },
    toast: {
        created: 'Automatisation créée.',
        saved: 'Automatisation enregistrée.',
        on: 'Automatisation activée.',
        off: 'Automatisation désactivée.',
        deleted: 'Automatisation supprimée.',
    },
    editor: {
        metaTitle: 'Automatisation',
        version: 'Version {version} · {status}',
        editLabel: 'Modifier l’automatisation',
        newLabel: 'Nouvelle automatisation',
        untitled: 'Automatisation sans titre',
        readOnly:
            'Vous pouvez consulter cette automatisation mais pas la modifier.',
        redefineWarning:
            'Enregistrer un déclencheur ou des étapes modifiés annule les exécutions en cours.',
        runHistory: 'Historique des exécutions',
        save: 'Enregistrer les modifications',
        create: 'Créer l’automatisation',
        nameRequired: 'Donnez un nom à l’automatisation.',
        fixProblems: 'Veuillez corriger les champs signalés.',
    },
    canvas: {
        undo: 'Annuler',
        redo: 'Rétablir',
        autoLayout: 'Réorganiser la disposition',
        fullscreen: 'Plein écran',
        exitFullscreen: 'Quitter le plein écran',
        deleteEdge: 'Supprimer cette connexion',
        controls: 'Commandes du canevas',
        zoomIn: 'Zoom avant',
        zoomOut: 'Zoom arrière',
        fitView: 'Ajuster à l’écran',
        minimap: 'Vue d’ensemble',
    },
    palette: {
        title: 'Nœuds',
        hint: 'Faites glisser sur le canevas, ou cliquez pour ajouter après le nœud sélectionné.',
        add: 'Ajouter {step}',
        addStep: 'Ajouter une étape',
        locked: 'Nécessite l’extension {extension}',
        openMarket: 'Ouvrir dans le Market',
    },
    inspector: {
        title: 'Inspecteur',
        back: 'Retour à l’automatisation',
        trigger: 'Déclencheur',
        details: 'Automatisation',
        detailsHint: 'Sélectionnez un nœud sur le canevas pour le modifier.',
        name: 'Nom',
        namePlaceholder: 'Question sur le prix',
        description: 'Description',
        active: 'Active',
        activeHint: 'Les automatisations inactives ne démarrent jamais.',
        duplicate: 'Dupliquer le nœud',
        delete: 'Supprimer le nœud',
        many: '{count} nœud sélectionné.|{count} nœuds sélectionnés. Appuyez sur Suppr pour les supprimer.',
        howTo: 'Fonctionnement',
        tipAdd: 'Faites glisser un nœud depuis la gauche sur le canevas, ou cliquez dessus pour l’ajouter après le nœud sélectionné.',
        tipConnect:
            'Faites glisser du point inférieur d’un nœud vers le point supérieur d’un autre nœud pour les connecter. Chaque nœud a une seule connexion entrante.',
        tipBranch:
            'Une condition continue sur « oui » ou « non » ; « ensuite » s’exécute après dans les deux cas.',
        tipKeys:
            '⌘/Ctrl+Z annule, ⇧⌘/Ctrl+Shift+Z rétablit, Backspace ou Delete supprime la sélection.',
        count: '{count} étapes utilisées sur {max}.',
    },
    node: {
        trigger: 'Déclencheur',
        empty: 'Pas encore configuré',
        cleared: 'vidé',
        emailTo: 'À {to}',
        waitFor: 'Attendre {duration}',
        muteFor: 'Pendant {duration}',
        unknownType: 'Conservé tel quel',
        more: '(+{count} de plus)',
        toPool: 'Vers le pool de l’équipe',
        aiAutoReply: 'L’IA répond',
        aiApproval: 'L’IA rédige, une personne approuve',
        aiOff: 'L’IA est désactivée — cette étape ne s’exécutera pas.',
        aiOffLong:
            'L’IA est désactivée pour l’entreprise ; cette étape échoue donc avec « IA désactivée » jusqu’à ce qu’elle soit activée.',
        aiSettings: 'Paramètres IA',
        setupNeeded: 'Configuration requise',
    },
    outputs: { out: 'Suivant', yes: 'Oui', no: 'Non', next: 'Ensuite' },
    categories: {
        trigger: 'Déclencheur',
        message: 'Message',
        data: 'Contact et boîte de réception',
        flow: 'Flux',
        ai: 'IA',
        integration: 'Intégration',
    },
    triggers: {
        message_received: {
            label: 'Message reçu',
            description: 'Un message d’un client arrive.',
        },
        new_contact: {
            label: 'Nouveau contact',
            description: 'Le tout premier message d’un contact arrive.',
        },
        tag_added: {
            label: 'Étiquette ajoutée',
            description:
                'Une personne ou une intégration ajoute une étiquette à un contact.',
        },
        message_status: {
            label: 'Statut du message',
            description: 'Un message sortant est distribué, lu ou échoue.',
        },
        conversation_closed: {
            label: 'Conversation fermée',
            description:
                'Une personne ou une intégration ferme une conversation.',
        },
        subscription_request: {
            label: 'Demande d’abonnement',
            description:
                'Un client écrit un mot d’arrêt, une demande de désinscription ou un mot de réabonnement (voir Paramètres › Abonnement et consentement). Le consentement est déjà mis à jour lorsque cela s’exécute ; une automatisation ne peut pas envoyer de marketing à une personne désinscrite.',
        },
        window_closing: {
            label: 'Fermeture de la fenêtre',
            description:
                'La fenêtre de service client de 24 heures d’une conversation se ferme bientôt et le message du client est toujours sans réponse. Se déclenche une fois par fenêtre.',
        },
        no_reply: {
            label: 'Aucune réponse',
            description:
                'Personne n’a répondu depuis un moment : le client après votre message, ou l’équipe après celui du client.',
        },
        campaign_reply: {
            label: 'Réponse à une campagne',
            description: 'Un client répond à un message de campagne.',
        },
        reaction: {
            label: 'Réaction',
            description:
                'Un client réagit à un message, positivement (👍, ❤️ …) ou négativement (👎, 😡 …).',
        },
        ai_escalation: {
            label: 'Escalade IA',
            description: 'L’IA transfère une conversation à une personne.',
        },
        extension_event: {
            label: 'Événement d’extension',
            description:
                'Une extension installée signale un événement, par exemple une commande nouvelle ou modifiée dans une boutique connectée.',
        },
    },
    trigger: {
        when: 'Quand',
        message: 'Message',
        keywords: 'Mots-clés',
        keywordsHint:
            'N’importe quel mot-clé correspond ; la casse est ignorée. Jusqu’à {max}.',
        onNumber: 'Sur le numéro',
        anyNumber: 'N’importe quel numéro',
        tagHint: 'Les imports CSV ne déclenchent pas ce déclencheur.',
        status: 'Statut',
        campaign: 'Campagne',
        anyCampaign: 'N’importe quel message',
        oneCampaign: 'Une campagne',
        campaignHint: 'Limiter aux messages d’une campagne.',
        subscription: 'Demande',
        subscriptionHint:
            'Les listes de mots-clés sont définies dans Paramètres › Abonnement et consentement.',
        cooldown: 'Délai de carence par contact',
        cooldownHint:
            'Au maximum une exécution par contact pendant ce délai ; 0 signifie sans limite.',
        windowMinutes: 'Avant la fermeture de la fenêtre',
        windowMinutesHint:
            'De 5 minutes à 23 heures avant la fermeture de la fenêtre de 24 heures ({minutes} minutes par défaut).',
        includeAnswered: 'Aussi lorsque l’équipe a répondu en dernier',
        includeAnsweredHint:
            'Désactivé : uniquement lorsque le dernier message du client est sans réponse.',
        windowGuidance:
            'Règle de Meta : seul un message du client rouvre la fenêtre. Utilisez ceci pour apporter au client une réponse réellement utile (ou pour alerter votre équipe) — n’envoyez jamais de message de remplissage pour « garder la fenêtre ouverte ».',
        noReplyFrom: 'Qui n’a pas répondu',
        noReply: {
            customer: 'Le client (après notre message)',
            agent: 'L’équipe (après le message du client)',
        },
        noReplyMinutes: 'Temps d’attente',
        includeCampaigns: 'Compter les messages de campagne comme les nôtres',
        includeCampaignsHint:
            'Désactivé : seuls les messages de conversation lancent l’attente, pas les envois de campagne.',
        reaction: 'Réaction',
        reactionHint:
            'Réactions emoji (👍 ❤️ 🙏 … positives, 👎 😡 💔 … négatives) et réactions aux campagnes : un bouton de réponse rapide associé, la classification de la réponse par l’IA ou un libellé manuel. Une fois par destinataire et par polarité.',
        reasons: 'Motifs d’escalade',
        reasonsHint: 'Aucun sélectionné : n’importe quel motif.',
    },
    reactions: {
        any: 'Positive ou négative',
        positive: 'Positive',
        negative: 'Négative',
    },
    escalationReasons: {
        customer_request: 'Le client a demandé une personne',
        no_answer: 'L’IA n’avait pas de réponse',
        low_confidence: 'L’IA n’était pas sûre',
        critical_intent: 'Intention critique',
        unauthorized_action: 'Action non autorisée',
        window_closed: 'Fenêtre fermée',
        ai_error: 'Erreur de l’IA',
    },
    match: {
        any: 'N’importe quel message',
        contains: 'Contient un mot-clé',
        exact: 'Est exactement un mot-clé',
        starts_with: 'Commence par un mot-clé',
    },
    messageStatus: { delivered: 'Distribué', read: 'Lu', failed: 'Échec' },
    subscription: {
        any: 'N’importe quelle demande',
        stop: 'Mot d’arrêt (désinscrit)',
        request: 'Demande de désinscription (à confirmer)',
        resume: 'Mot de réabonnement',
    },
    summary: {
        anyMessage: 'Quand un message arrive',
        message: {
            contains: 'Quand un message contient {words}',
            exact: 'Quand un message est exactement {words}',
            starts_with: 'Quand un message commence par {words}',
        },
        or: 'ou',
        orMore: 'ou {count} de plus',
        onNumber: ' sur {number}',
        oneNumber: 'Un numéro',
        newContact: 'Quand un nouveau contact écrit pour la première fois',
        tagAdded: 'Quand l’étiquette « {tag} » est ajoutée à un contact',
        status: {
            delivered: 'Quand un message sortant est distribué',
            read: 'Quand un message sortant est lu',
            failed: 'Quand un message sortant échoue',
        },
        inCampaign: ' dans la campagne « {campaign} »',
        inOneCampaign: ' dans une campagne',
        conversationClosed: 'Quand une conversation est fermée',
        subscription: {
            any: 'Quand un client demande l’arrêt ou la reprise des messages',
            stop: 'Quand un client écrit un mot d’arrêt',
            request: 'Quand un client demande l’arrêt des messages',
            resume: 'Quand un client écrit un mot de réabonnement',
        },
        unknown: 'Quand {type} se produit',
        cooldown: ' (au maximum une fois par contact toutes les {duration})',
        windowClosing:
            'Quand la fenêtre de 24 heures se ferme dans {duration} et que le client attend une réponse',
        noReplyCustomer: 'Quand le client n’a pas répondu depuis {duration}',
        noReplyAgent: 'Quand l’équipe n’a pas répondu depuis {duration}',
        campaignReply: 'Quand un client répond à un message de campagne',
        reaction: {
            any: 'Quand un client réagit à un message',
            positive: 'Quand un client réagit positivement',
            negative: 'Quand un client réagit négativement',
        },
        aiEscalation: 'Quand l’IA transfère une conversation à une personne',
        aiEscalationFor:
            'Quand l’IA transfère une conversation à une personne ({reasons})',
        extensionEvent: 'Quand {extension} : {event}',
        withParams: ' ({params})',
        onConnection: ' sur {connection}',
        oneConnection: ' sur une connexion',
    },
    duration: {
        seconds: '{count} seconde|{count} secondes',
        minutes: '{count} minute|{count} minutes',
        hours: '{count} heure|{count} heures',
        days: '{count} jour|{count} jours',
    },
    units: {
        seconds: 'secondes',
        minutes: 'minutes',
        hours: 'heures',
        days: 'jours',
    },
    steps: {
        reply: {
            label: 'Répondre',
            hint: 'Message libre (uniquement dans la fenêtre de 24 heures).',
        },
        send_template: {
            label: 'Envoyer un modèle',
            hint: 'Un message basé sur un modèle approuvé.',
        },
        add_tag: {
            label: 'Ajouter une étiquette',
            hint: 'Étiqueter le contact.',
        },
        remove_tag: {
            label: 'Retirer une étiquette',
            hint: 'Retirer l’étiquette du contact.',
        },
        add_to_group: {
            label: 'Ajouter à un groupe',
            hint: 'Ajouter le contact à un groupe.',
        },
        set_field: {
            label: 'Définir un champ',
            hint: 'Modifier le nom, l’e-mail ou une variable personnalisée.',
        },
        http_request: {
            label: 'Requête HTTP',
            hint: 'Appeler un point de terminaison https:// (délai de 15 s).',
        },
        send_email: {
            label: 'Envoyer un e-mail',
            hint: 'Nécessite la configuration de SMTP.',
        },
        delay: {
            label: 'Attendre',
            hint: 'Mettre l’exécution en pause (1 s – 30 jours).',
        },
        assign: {
            label: 'Attribuer la conversation',
            hint: 'Attribuer ou désattribuer la conversation.',
        },
        close_conversation: {
            label: 'Fermer la conversation',
            hint: 'Ferme la conversation.',
        },
        mute: {
            label: 'Suspendre les automatisations',
            hint: 'Aucune automatisation ne démarre pour le contact (1 min – 90 jours).',
        },
        condition: {
            label: 'Condition',
            hint: 'Créer une branche oui et une branche non.',
        },
        handoff_to_human: {
            label: 'Confier à une personne',
            hint: 'Confier la conversation à un membre de l’équipe ou au pool de l’équipe et le notifier.',
        },
        handoff_to_ai: {
            label: 'Confier à l’IA',
            hint: 'Laisser le profil IA du numéro répondre à la conversation.',
        },
        add_internal_note: {
            label: 'Note interne',
            hint: 'Une note pour l’équipe ; jamais envoyée au client.',
        },
        transfer_to_department: {
            label: 'Transférer à un département',
            hint: 'Déplace la conversation vers un autre département (mode Départements).',
        },
        ai_generate_message: {
            label: 'IA : rédiger un message',
            hint: 'L’IA rédige un message à partir de votre instruction.',
        },
        ai_analyze_message: {
            label: 'IA : analyser le message',
            hint: 'Sentiment et court résumé du message du client.',
        },
        ai_detect_intent: {
            label: 'IA : détecter l’intention',
            hint: 'Choisit l’une de vos intentions (ou « other »).',
        },
        ai_extract_fields: {
            label: 'IA : collecter des informations',
            hint: 'Enregistre sur le contact les informations données par le client (IA, non vérifié).',
        },
        ai_classify_segment: {
            label: 'IA : choisir un segment',
            hint: 'Place le contact dans l’une de vos étiquettes ou l’un de vos groupes.',
        },
        ai_auto_reply: {
            label: 'IA : réponse automatique',
            hint: 'Une réponse avec le profil IA du numéro et ses règles de transfert.',
        },
        ai_route_to_agent: {
            label: 'IA : transférer à un agent',
            hint: 'Confie la conversation à une personne avec un résumé de l’IA.',
        },
        ai_build_profile: {
            label: 'IA : créer le profil client',
            hint: 'Conserve un court profil du client sur le contact.',
        },
        extension_action: {
            label: 'Action d’extension',
            hint: 'Une extension installée agit dans l’application connectée, par exemple en ajoutant une note à une commande.',
        },
    },
    contactFields: { name: 'Nom', email: 'E-mail' },
    conditionFields: {
        message_body: 'Texte du message',
        message_type: 'Type de message',
        contact_name: 'Nom du contact',
        contact_email: 'E-mail du contact',
        contact_phone: 'Téléphone du contact',
        var: 'var{n} du contact',
        contact_tag: 'Étiquettes du contact',
        contact_opted_out: 'Contact désinscrit',
        contact_came_from_ad: "Venu d'une publicité",
        contact_ad_source_id: 'ID de la publicité',
        conversation_window_open: 'Fenêtre de 24 heures ouverte',
        conversation_replied_from_phone:
            'Dernier message du client traité depuis le téléphone',
        conversation_department: 'Département de la conversation (code)',
        event_tag: 'Étiquette ajoutée (déclencheur)',
        event_status: 'Statut du message (déclencheur)',
        event_subscription: 'Demande d’abonnement (déclencheur)',
        event_reaction: 'Réaction (déclencheur)',
        event_reason: 'Motif d’escalade (déclencheur)',
        runVar: 'Variable d’exécution {name}',
        runVarOption: 'Variable d’exécution (résultat IA)',
        eventData: 'Valeur d’événement {name}',
        eventVar: '{label} (événement)',
    },
    operators: {
        contains: 'contient',
        not_contains: 'ne contient pas',
        equals: 'est égal à',
        not_equals: 'n’est pas égal à',
        starts_with: 'commence par',
        is_set: 'est défini',
        is_not_set: 'n’est pas défini',
        is_true: 'est vrai',
        is_false: 'est faux',
        has_tag: 'a l’étiquette',
        not_has_tag: 'n’a pas l’étiquette',
    },
    fields: {
        transferTo: 'Service',
        transferHint:
            'La conversation est déplacée comme un transfert de l’automatisation.',
        transferNote: 'Note pour le service',
        anotherDepartment: 'Un autre service',
        message: 'Message',
        replyHint:
            'Envoyé uniquement dans la fenêtre de 24 heures ; sinon, l’étape est ignorée.',
        tag: 'Étiquette',
        addTagHint:
            'Une nouvelle étiquette est créée si elle n’existe pas encore.',
        group: 'Groupe',
        chooseGroup: 'Choisir un groupe',
        noGroups: 'Aucun groupe disponible',
        unknownGroup: 'Groupe inconnu',
        field: 'Champ',
        value: 'Valeur',
        valueHint: 'Laissez vide pour effacer le champ.',
        to: 'À',
        toPlaceholder: 'team@example.com ou {{email}}',
        subject: 'Objet',
        body: 'Corps',
        emailHint: 'Nécessite SMTP ; sans lui, l’étape est ignorée.',
        waitFor: 'Attendre',
        delayHint:
            'De 1 seconde à 30 jours. L’attente survit aux redémarrages.',
        muteFor: 'Suspendre les automatisations pendant',
        muteHint:
            'Aucune automatisation ne démarre pour ce contact pendant ce temps (1 minute à 90 jours).',
        assignTo: 'Attribuer la conversation à',
        unassign: 'Personne (désattribuer)',
        me: '{name} (moi)',
        anotherUser: 'Un autre utilisateur',
        assignHint:
            'Ignorée lorsque la personne n’est plus active ou qu’il n’y a pas de conversation.',
        assignHintLimited:
            'Seules les personnes qui gèrent les utilisateurs peuvent choisir un membre de l’équipe ici.',
        closeHint:
            'Ferme la conversation du contact. Ignorée s’il n’y en a pas.',
        unknownStep:
            'L’éditeur ne connaît pas ce type d’étape ; elle est conservée telle quelle.',
        if: 'Si',
        operator: 'Opérateur',
        caseHint: 'Les comparaisons de texte ignorent la casse.',
        yesHint:
            'Oui : les étapes connectées ici s’exécutent lorsque la condition est vraie.',
        noHint: 'Non : les étapes connectées ici s’exécutent lorsqu’elle est fausse.',
        nextHint:
            'Ensuite : les étapes connectées ici s’exécutent après, quelle que soit la branche exécutée.',
        method: 'Méthode',
        url: 'URL',
        urlHint:
            'https uniquement. Les adresses privées et internes sont bloquées ; délai de 15 s.',
        headers: 'En-têtes',
        noHeaders: 'Aucun en-tête.',
        headerName: 'Nom de l’en-tête {n}',
        headerValue: 'Valeur de l’en-tête {n}',
        headerValueHint: 'Valeur (variables autorisées)',
        removeHeader: 'Supprimer l’en-tête {n}',
        addHeader: 'Ajouter un en-tête',
        bodyHint: 'Envoyé en application/json s’il est présent.',
        template: 'Modèle',
        chooseTemplate: 'Choisir un modèle approuvé',
        notApproved: '{name} (non approuvé)',
        templateName: 'Nom du modèle',
        language: 'Langue',
        noTemplates: 'Aucun modèle approuvé pour le moment.',
        cannotListTemplates:
            'Vous ne pouvez pas lister les modèles ; saisissez le nom et la langue exacts.',
        headerVariables: 'Variables de l’en-tête',
        bodyVariables: 'Variables du corps',
        templateHint:
            'Un modèle est ignoré lorsqu’une variable donne une valeur vide ou que le contact s’est désinscrit.',
        aiMode: 'L’IA',
        aiModes: {
            auto_reply: 'Répond d’elle-même',
            awaiting_approval: 'Rédige des réponses à approuver',
        },
        aiModeHint:
            'Ignorée lorsque le numéro n’a pas de profil IA actif ou que l’IA est désactivée.',
        note: 'Note',
        noteHint:
            'Seule votre équipe la voit, dans la chronologie de la conversation.',
        forAI: 'Instruction pour l’IA',
        forAIHint: 'L’IA lit cette note comme une instruction de l’équipe.',
        prompt: 'Que doit dire le message ?',
        promptPlaceholder:
            'Remercier {{first_name}} pour sa commande et demander si tout est bien arrivé.',
        output: 'Résultat',
        outputs: {
            variable: 'Le conserver dans une variable',
            send: 'L’envoyer comme réponse',
        },
        outputHint:
            'Une réponse n’est envoyée que dans la fenêtre de 24 heures. Dans tous les cas, le texte est disponible sous la forme {{var:…}}.',
        intents: 'Intentions',
        intentsHint:
            'Mots en minuscules avec _ (p. ex. order_status, human_request). « other » est ajouté automatiquement.',
        intentBranchTip:
            'Astuce : créez une branche sur le résultat avec une condition sur {variable} après cette étape.',
        autoReplyHint:
            'Le profil IA du numéro rédige une réponse (ses règles de divulgation et de transfert s’appliquent). Sans profil actif, l’étape échoue.',
        attribute: 'Attribut du contact',
        attributeHint:
            'Le profil est enregistré dans cet attribut (ai_profile par défaut), marqué « IA, non vérifié ».',
        handoffTo: 'Confier la conversation à',
        pool: 'Le pool de l’équipe (n’importe qui)',
        handoffHint:
            'Ils sont notifiés. Une personne peut la prendre dans le pool.',
        handoffNote: 'Note pour la personne (facultatif)',
        routeHint:
            'L’IA résume la conversation pour la personne ; si elle n’y parvient pas, un résumé est établi à partir des messages.',
        variable: 'Nom de la variable',
        variableHint:
            'Utilisez le résultat sous la forme {{var:{name}}} ou dans une condition.',
        aiWrites: 'Écrit {vars}.',
        extraPrompt: 'Instruction supplémentaire (facultatif)',
        extraPromptHint: 'Tout ce que l’IA doit savoir pour cette étape.',
        extractFields: 'Informations à collecter',
        extractKey: 'Champ {n}',
        extractLabel: 'Description pour l’IA',
        removeField: 'Supprimer le champ {n}',
        addField: 'Ajouter un champ',
        extractHint:
            'Seul ce que le client a indiqué est enregistré, marqué « IA, non vérifié ». Le profil IA doit autoriser la mise à jour des champs du contact.',
        segmentKind: 'Choisir parmi',
        byTags: 'Étiquettes',
        byGroups: 'Groupes',
        segmentGroups: 'Groupes parmi lesquels choisir',
        segmentTags: 'Étiquettes parmi lesquelles choisir',
        segmentHint:
            'L’IA en choisit au maximum un ; aucun si rien ne convient.',
        retry: 'Réessayer en cas d’échec',
        retryMax: 'Nouvelles tentatives',
        retryBackoff: 'Attente avant la première nouvelle tentative',
        retryHint:
            '0 = aucune nouvelle tentative. L’attente double à chaque tentative (1 heure au maximum). Les messages ne sont jamais envoyés deux fois.',
        conditionVarHint:
            'Une variable qu’une étape IA a écrite plus tôt dans cette exécution (p. ex. intent, sentiment).',
    },
    picker: {
        change: 'Modifier',
        title: 'Qu’est-ce qui lance cette automatisation ?',
        description:
            'Choisissez un événement de Messora ou d’une extension installée.',
        search: 'Rechercher un déclencheur',
        builtin: 'Messora',
        empty: 'Aucun déclencheur ne correspond à « {query} ».',
        noExtensions:
            'Installez une intégration comme WooCommerce depuis le Market pour lancer des automatisations sur ses événements.',
        openMarket: 'Ouvrir le Market',
        notInstalled:
            'L’extension de cet événement n’est plus installée. Choisissez un autre déclencheur ou réinstallez l’extension.',
        chooseEvent: 'Choisissez l’événement.',
        eventOptions: 'Options de l’événement',
    },
    inputs: {
        insert: 'Insérer',
        insertInto: 'Insérer une variable dans {label}',
        placeholders: 'Variables',
        durationRange: 'Choisissez entre {min} et {max}.',
        unitOf: 'Unité de {label}',
        keywordPlaceholder: 'Saisissez un mot, appuyez sur Enter',
        removeKeyword: 'Supprimer le mot-clé {keyword}',
        eventValues: 'Valeurs de l’événement',
    },
    problems: {
        department: 'Choisissez un service.',
        noSteps: 'Ajoutez au moins une étape et connectez-la au déclencheur.',
        tooMany: 'Une automatisation peut comporter au maximum {max} étapes.',
        orphan: 'Non connecté : connectez-le ou supprimez-le.',
        tooDeep:
            'Les conditions peuvent être imbriquées sur {max} niveaux au maximum.',
        noBranch: 'Connectez une étape « oui » ou « non ».',
        text: 'Rédigez le message.',
        template: 'Choisissez un modèle.',
        tag: 'Saisissez une étiquette.',
        group: 'Choisissez le groupe.',
        url: 'Utilisez une URL https://.',
        email: 'L’e-mail nécessite un destinataire, un objet et un corps.',
        delay: 'Attendez entre 1 seconde et 30 jours.',
        mute: 'Suspendez entre 1 minute et 90 jours.',
        conditionValue: 'La condition nécessite une valeur.',
        windowMinutes:
            'Choisissez de 5 minutes à 23 heures avant la fermeture de la fenêtre.',
        noReplyMinutes: 'Attendez de 5 minutes à 30 jours.',
        retryMax: 'Les nouvelles tentatives vont de 0 à 10.',
        retryBackoff:
            'Attendez de 1 seconde à 1 heure avant une nouvelle tentative.',
        variable:
            'Un nom de variable se compose de lettres minuscules, de chiffres et de _ (40 au maximum), en commençant par une lettre.',
        note: 'Rédigez la note (4000 caractères au maximum).',
        handoffNote: 'La note est limitée à 500 caractères.',
        prompt: 'Indiquez ce que le message doit dire.',
        intents: 'Indiquez de 1 à 20 intentions.',
        intentName:
            'Une intention se compose de lettres minuscules, de chiffres et de _ (40 au maximum) ; « other » est implicite.',
        extractFields:
            'Choisissez de 1 à 20 champs : name, e-mail, var1–var5 ou attr:<key>.',
        segment:
            'Indiquez de 1 à 20 étiquettes ou groupes parmi lesquels choisir (pas les deux).',
        attribute:
            'La clé d’attribut se compose de lettres, chiffres, _ . - (64 au maximum).',
        extensionEvent: 'Choisissez l’événement.',
        extensionAction: 'Choisissez l’action.',
        paramRequired: 'Cette option est obligatoire.',
        paramTooLong: '{max} caractères au maximum.',
        paramPlaceholders: 'Cette option n’accepte pas de variables.',
    },
    extension: {
        event: 'Événement',
        chooseEvent: 'Choisir un événement',
        noEvents: 'Aucune extension installée ne signale d’événements',
        action: 'Action',
        chooseAction: 'Choisir une action',
        noActions: 'Aucune extension installée ne propose d’actions',
        connection: 'Connexion',
        anyConnection: 'N’importe quelle connexion',
        triggeringConnection: 'La connexion de l’événement déclencheur',
        connectionHint:
            'Limiter à une connexion, par exemple l’une de plusieurs boutiques.',
        actionConnectionHint:
            'Sans choix, l’action utilise la connexion d’où vient l’événement déclencheur ; choisissez-en une si l’automatisation démarre par un autre déclencheur.',
        unknownConnection: 'Une autre connexion',
        unknownPoint: '{extension} : {id} (non installée)',
        notInstalled:
            'Cette extension ou cette action n’est plus installée ; ses options sont conservées telles quelles.',
        noConnections:
            'Cette extension n’a pas encore de connexion. Connectez-la d’abord dans Extensions.',
        any: 'Toutes',
        notSet: 'Non défini',
        yes: 'Oui',
        no: 'Non',
        variables: 'Valeurs de cet événement',
        variablesHint:
            'Insérez-les dans les textes et les variables de modèle sous la forme {{event:…}} (menu Insérer), ou comparez-les dans une condition (« … (événement) »).',
        actionResultHint:
            'L’exécution continue sans attendre le résultat ; celui-ci est consigné dans le journal.',
    },
    setup: {
        title: 'Terminez la configuration pour activer cette automatisation :',
        blocksActive:
            'Cette automatisation doit encore être configurée (voir les étapes signalées) avant de pouvoir être activée.',
    },
    presets: {
        title: 'Automatisations prêtes à l’emploi',
    },
    runs: {
        metaTitle: 'Exécutions de l’automatisation',
        title: 'Exécutions · {name}',
        back: 'Automatisation',
        emptyTitle: 'Aucune exécution pour le moment',
        emptyDescription:
            'Chaque fois que le déclencheur se déclenche pour un contact, l’exécution et chaque étape exécutée apparaissent ici.',
        columns: {
            status: 'Statut',
            contact: 'Contact',
            started: 'Démarrée',
            finished: 'Terminée',
            error: 'Erreur',
        },
        status: {
            queued: 'En file d’attente',
            running: 'En cours',
            waiting: 'En attente',
            completed: 'Terminée',
            failed: 'Échec',
            cancelled: 'Annulée',
        },
        outcome: {
            ok: 'OK',
            skipped: 'Ignorée',
            failed: 'Échec',
            waiting: 'En attente',
            retrying: 'Nouvelle tentative',
        },
        fields: {
            error: 'Erreur',
            status: 'Statut',
            tag: 'Étiquette',
            to: 'À',
            summary_source: 'Source du résumé',
            duration_ms: 'Durée (ms)',
            sentiment: 'Sentiment',
            segment: 'Segment',
            seconds: 'Secondes',
            result: 'Résultat',
            reason: 'Motif',
            message: 'Message',
            until: 'Jusqu’à',
            note_id: 'ID de la note',
            message_id: 'ID du message',
            deduplicated: 'Déjà envoyé',
            intent: 'Intention',
            confidence: 'Confiance',
            variable: 'Variable',
            group_id: 'ID du groupe',
            attribute: 'Champ',
            added: 'Ajouté',
            retry_in_seconds: 'Nouvelle tentative dans (s)',
            attempt: 'Tentative',
            max_retries: 'Tentatives max.',
            escalated: 'Transférée',
            ai_usage_id: 'ID d’utilisation IA',
            fields: 'Champs',
            kept: 'Conservé',
            source: 'Source',
        },
        reason: 'Motif',
        errorCodes: {
            ai_disabled: 'L’IA est désactivée pour l’entreprise.',
            ai_not_configured: 'Aucun fournisseur ni modèle d’IA n’est choisi.',
            ai_not_allowed: 'Le profil IA n’autorise pas cette étape.',
            ai_no_profile: 'Le numéro n’a pas de profil IA actif.',
            ai_error: 'La requête à l’IA a échoué.',
            retries_exhausted:
                'L’étape a échoué après sa dernière nouvelle tentative.',
            step_failed: 'Une étape a échoué.',
        },
        retrying:
            'La tentative {attempt} sur {max} a échoué ; nouvelle tentative dans {duration}.',
        attempt: 'Réussie à la tentative {attempt}.',
        until: 'jusqu’à {time}',
        details: 'Détails',
        detailsOf: 'Détails de l’exécution démarrée {time}',
        viewOnCanvas: 'Afficher sur le canevas',
        viewOnCanvasOf: 'Afficher sur le canevas l’exécution démarrée {time}',
        loadError: 'L’exécution n’a pas pu être chargée.',
        loading: 'Chargement de l’exécution…',
        detailTitle: 'Détails de l’exécution',
        detailDescription: 'Les étapes exécutées et leur résultat.',
        startedAt: 'Démarrée {time}',
        resumes: 'Reprend',
        event: 'Événement déclencheur',
        executedSteps: 'Étapes exécutées',
        noStepYet: 'Aucune étape ne s’est encore exécutée.',
        noDetails: 'Aucun détail.',
        conditionTrue:
            'La condition était vraie : suite avec les étapes « alors ».',
        conditionFalse:
            'La condition était fausse : suite avec les étapes « sinon ».',
        waiting: 'Attente de {duration}.',
        waited: 'A attendu {duration}.',
        reasons: {
            no_conversation: 'Le contact n’a pas de conversation.',
            assignee_unavailable: 'La personne n’est plus active.',
            assignee_not_in_department:
                'La personne n’est pas membre du département de la conversation.',
            extension_inactive: 'L’extension Départements n’est pas active.',
            department_archived: 'Le département est archivé.',
            same_department: 'La conversation est déjà dans ce département.',
            email_not_configured: 'L’e-mail (SMTP) n’est pas configuré.',
            http_not_configured: 'Les requêtes HTTP ne sont pas configurées.',
            inbox_unavailable: 'La boîte de réception n’est pas disponible.',
            contact_ai_disabled: 'L’IA est désactivée pour ce contact.',
            ai_unavailable:
                'L’IA n’est pas disponible pour cette conversation.',
            already_owner: 'La conversation a déjà ce responsable.',
            empty_note: 'La note était vide.',
            no_groups: 'Aucun des groupes n’existe plus.',
            missing: 'Une variable du modèle n’a donné aucune valeur ({name}).',
        },
    },
    trace: {
        metaTitle: 'Exécution sur le canevas',
        title: 'Exécution · {name}',
        description: 'Le chemin suivi par cette exécution ({status}).',
        backToRuns: 'Toutes les exécutions',
        run: 'Cette exécution',
        noTrace:
            'Cette exécution a démarré avant le traçage des exécutions ; son chemin ne peut donc pas être affiché.',
        changed:
            'L’automatisation a été modifiée après cette exécution ; les étapes parcourues qui n’existent plus ne sont pas affichées.',
        showAll: 'Tout afficher',
        notReached: 'L’exécution n’a pas atteint cette étape.',
        stop: { failed: 'Échec', waiting: 'En attente', running: 'En cours' },
        legend: {
            visited: 'Exécutée',
            skipped: 'Non atteinte',
            waiting: 'En attente',
            failed: 'Échec',
        },
    },
};
export default automations;

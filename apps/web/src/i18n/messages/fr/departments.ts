import type { Messages } from '../en';

const departments: Messages['departments'] = {
    title: 'Services',
    description:
        'Orientez chaque conversation vers la bonne équipe, transférez-la entre équipes et voyez qui est disponible.',
    new: 'Nouveau service',
    setupTitle: 'Configurer les services',
    setupHint:
        'Les services fonctionnent une fois la configuration terminée : d’ici là, la boîte de réception fonctionne comme avant.',
    openSetup: 'Ouvrir la configuration',
    notInstalled:
        'Installez l’extension Services dans le Market pour utiliser les services.',
    openMarket: 'Ouvrir le Market',
    active: 'Actif',
    archived: 'Archivé',
    isDefault: 'Par défaut',
    members: '{count} membres',
    noDepartments: 'Aucun service pour l’instant.',
    fields: {
        name: 'Nom',
        code: 'Code',
        codeHint:
            'Minuscules, chiffres, « - » et « _ » ; utilisé dans les règles, les mentions (@code) et l’API.',
        description: 'Description',
        descriptionHint:
            'Ce dont s’occupe le service. Le routage par IA le lit pour choisir un service.',
        assignmentMode: 'Attribution',
        memberCap: 'Conversations ouvertes par membre',
        memberCapHint: 'Vide : aucune limite.',
        businessHours: 'Heures d’ouverture',
        businessHoursHint:
            'Les objectifs de SLA ne comptent que pendant ces heures. Vide : 24 h sur 24.',
        reopenRule: 'Quand une conversation fermée est rouverte',
        reopenDays: 'Jours',
        aiProfile: 'Profil IA',
        aiProfileNone: 'Le profil du numéro',
    },
    assignment: {
        pool: 'File partagée (les membres prennent les conversations)',
        round_robin: 'À tour de rôle',
        least_busy: 'Au moins occupé',
    },
    reopen: {
        same: 'Elle reste dans le même service',
        window: 'Même service pendant les jours ci-dessous, puis routage',
        reroute: 'Elle repasse par le routage',
    },
    hours: {
        days: {
            mon: 'Lundi',
            tue: 'Mardi',
            wed: 'Mercredi',
            thu: 'Jeudi',
            fri: 'Vendredi',
            sat: 'Samedi',
            sun: 'Dimanche',
        },
        closed: 'Fermé',
        addSpan: 'Ajouter des horaires',
        removeSpan: 'Retirer',
        errors: {
            badTime: 'Utilisez des heures au format HH:MM.',
            endBeforeStart: 'Chaque plage se termine après son début.',
            tooManySpans: '3 plages par jour au maximum.',
            overlap: 'Les plages d’une journée se chevauchent.',
        },
        always: 'À toute heure',
    },
    roles: {
        member: 'Membre',
        lead: 'Responsable',
    },
    membersTitle: 'Membres',
    membersHint:
        'Les membres voient et traitent les conversations du service ; les responsables le gèrent aussi et sont informés des transferts.',
    addMember: 'Ajouter un membre',
    removeMember: 'Retirer',
    saved: 'Service enregistré.',
    created: 'Service créé.',
    membersSaved: 'Membres enregistrés.',
    archive: {
        title: 'Archiver',
        action: 'Archiver le service',
        hint: 'Ses conversations et tickets ouverts passent au service choisi ; les fermés et les rapports le conservent.',
        target: 'Déplacer le travail ouvert vers',
        targetNone: 'Rien à déplacer',
        confirm: 'Archiver {name} ?',
        done: '{name} archivé : {conversations} conversations et {tickets} tickets déplacés.',
        restore: 'Restaurer',
        restored: 'Service restauré.',
        delete: 'Supprimer',
        deleteHint:
            'Seul un service qui n’a jamais eu de conversation ni de ticket peut être supprimé.',
        deleteConfirm: 'Supprimer {name} définitivement ?',
        deleted: 'Service supprimé.',
        confirmTo:
            'Les conversations et tickets ouverts passent à {target} ; leurs responsables ne changent pas. Vous pourrez restaurer le service plus tard, mais ce qui a été déplacé y reste.',
        confirmEmpty:
            'Vous n’avez pas choisi où déplacer le travail ouvert : cela ne fonctionne que si rien n’est ouvert ici. Vous pourrez restaurer le service plus tard.',
        chooseTarget:
            'Ce service a encore du travail ouvert. Choisissez sa destination dans la liste à côté du bouton, puis archivez de nouveau.',
    },
    settingsTitle: 'Paramètres de l’entreprise',
    defaultDepartment: 'Service par défaut',
    defaultHint: 'Les conversations qu’aucune règle n’attribue arrivent ici.',
    transferVisibility: 'Après un transfert',
    visibility: {
        nobody: 'Seul le nouveau service voit la conversation',
        transferrer:
            'La personne qui a transféré garde un accès en lecture seule',
        old_department: 'L’ancien service garde un accès en lecture seule',
    },
    settingsSaved: 'Paramètres enregistrés.',
    routing: {
        title: 'Routage',
        description:
            'Une nouvelle conversation passe par les méthodes activées dans l’ordre ; la première correspondance l’attribue, sinon le service par défaut la prend.',
        methods: {
            number: 'Selon le numéro contacté',
            tag: 'Selon les étiquettes du contact',
            ai: 'Par IA',
            external: 'Avec votre propre système',
        },
        methodHints: {
            number: 'Chacun de vos numéros peut mener à un service.',
            tag: 'La première étiquette correspondante de la liste l’emporte.',
            ai: 'L’IA lit le message et les descriptions des services.',
            external: 'Votre service répond avec un code de service.',
        },
        aiUnavailable: 'Nécessite l’IA activée avec accès à un modèle.',
        externalSetup: 'Configurer votre système',
        up: 'Monter',
        down: 'Descendre',
        defaultLast: 'Ensuite : le service par défaut',
        numberRules: 'Numéros',
        tagRules: 'Étiquettes',
        addRule: 'Ajouter une règle',
        none: '—',
        threshold: 'Confiance de l’IA',
        thresholdHint: 'En dessous, la méthode suivante décide.',
        saved: 'Routage enregistré.',
        noRules: 'Aucune règle : cette étape ne place rien.',
    },
    classifier: {
        title: 'Votre propre système',
        description:
            'Laissez votre propre système choisir le service. Exemple : un client écrit au sujet de la commande 10482, votre programme la trouve retournée dans votre ERP, et la conversation va au service Retours.',
        setup: 'Configuration',
        progress: '{done} étapes sur {total} terminées',
        stepDone: 'Terminé',
        stepOpen: 'À faire',
        paused: 'Votre système a échoué {count} fois de suite. Le routage l’ignore jusqu’à {time}.',
        steps: {
            write: 'Écrire le programme',
            address: 'Saisir son adresse',
            secret: 'Créer la clé',
            webhook: 'Relier le webhook et la clé API',
            test: 'Tester',
            route: 'Activer dans le routage',
        },
        mode: 'Quand votre système répond-il ?',
        modes: {
            direct: 'Tout de suite',
            webhook: 'Plus tard, via l’API',
        },
        modeHints: {
            direct: 'Messora interroge votre système et attend la réponse 5 secondes au plus. C’est le plus simple : choisissez-le si votre système peut répondre aussitôt.',
            webhook:
                'Messora envoie un événement webhook et votre système envoie la réponse à l’API dans un délai de 10 à 300 secondes. Choisissez-le si la recherche prend plus de temps.',
        },
        webhookUnavailable: 'Nécessite les extensions Webhooks et Public API.',
        request: 'Ce que Messora envoie',
        requestHint: {
            direct: 'Une requête POST à votre adresse pour chaque nouvelle conversation qui atteint cette étape du routage.',
            webhook:
                'L’événement {event} à votre webhook pour chaque nouvelle conversation qui atteint cette étape du routage.',
        },
        sendPhone: 'Envoyer le numéro de téléphone',
        sendFields: 'Champs du contact à envoyer',
        sendFieldsHint:
            'Clés des champs, séparées par des virgules. L’exemple ci-dessous suit vos réglages.',
        savedWithAddress:
            'Ces réglages sont enregistrés avec l’adresse à l’étape 2.',
        exampleRequest: 'Exemple de requête',
        exampleEvent: 'Exemple d’événement',
        fields: {
            messages:
                'Jusqu’à {count} messages du client, du plus ancien au plus récent. media_type est rempli pour les fichiers.',
            conversation:
                'Le numéro contacté, si la conversation a été rouverte et la date de sa dernière fermeture.',
            contact:
                'Le client : nom, étiquettes, langue, numéro de téléphone et champs choisis. Un champ absent du contact n’est pas envoyé.',
            previous:
                'Jusqu’à {count} services précédents de la conversation, le plus récent d’abord.',
            departments: 'Vos services actifs. Votre réponse en indique un.',
            before: 'Répondez avant cette heure.',
        },
        signature:
            'Chaque requête porte l’en-tête {header} : l’heure (t) et un HMAC-SHA256 (v1) de l’heure, d’un point et du corps brut, calculé avec votre clé. Les exemples le vérifient et refusent les requêtes de plus de 5 minutes.',
        reply: 'Ce que vous répondez',
        replyHint: {
            direct: 'Le statut 200 avec ce JSON, {size} Ko au plus.',
            webhook:
                'Envoyez ce JSON à l’API avec votre clé API. L’identifiant de la conversation est dans l’événement.',
        },
        exampleAnswer: 'Exemple de réponse',
        answerFields: {
            department: 'Code ou identifiant d’un service actif.',
            assignee:
                'Facultatif. Adresse e-mail ou identifiant d’un membre de ce service ; toute autre personne est ignorée.',
            note: 'Facultatif. Un motif de {count} caractères au plus, conservé avec le routage.',
        },
        code: 'Programme d’exemple',
        codeHint:
            'Complet et prêt à lancer. Il cherche le numéro de commande dans des données d’exemple ; remplacez cette partie par votre propre recherche.',
        codeWebhook:
            'Il répond aussi au test de cette page, qui interroge l’adresse directement.',
        language: 'Langage de programmation',
        start: 'Lancer',
        curlRequest: 'Essayer votre programme avec curl',
        curlAnswer: 'Envoyer la réponse avec curl',
        address: 'Adresse',
        addressHint: {
            direct: 'Une adresse HTTPS publique. Les redirections ne sont pas suivies.',
            webhook:
                'Une adresse HTTPS publique, la même que dans votre webhook. Dans ce mode, seul le test de cette page l’interroge directement, mais sans elle le routage ignore l’étape.',
        },
        timeout: 'Attente maximale de la réponse',
        seconds: '{n} s',
        wait: 'Attente maximale de la réponse (secondes)',
        failures: 'En cas de problème',
        failureRules: {
            next: 'Pas de réponse à temps, statut d’erreur, JSON non valide ou service inconnu : la conversation passe à l’étape suivante du routage. Messora ne redemande pas.',
            fallback:
                'Si aucune étape ne trouve de service, le service par défaut prend la conversation.',
            pause: 'Après {count} échecs de suite, le routage ignore votre système pendant {minutes} minutes et prévient les personnes qui gèrent les services. Un service inconnu ne compte pas comme un échec.',
            late: 'Pas de réponse à temps : la conversation passe à l’étape suivante du routage. Une réponse tardive reçoit le statut 409 et ne change rien.',
            unknown:
                'Service inconnu : l’API répond avec le statut 422. La conversation continue d’attendre, vous pouvez donc envoyer une réponse corrigée.',
            reply: 'Les automatisations et la réponse de l’IA attendent le service {seconds} secondes au plus.',
        },
        secret: 'Clé de signature',
        secretHint:
            'Elle permet à votre système de vérifier qu’une requête vient bien de Messora.',
        secretNew:
            'Copiez la clé maintenant, elle ne sera plus affichée. Dans les exemples, c’est MESSORA_SECRET.',
        create: 'Créer la clé',
        rotate: 'Renouveler la clé',
        rotateHint:
            'L’ancienne clé reste valable {hours} heures : d’ici là, chaque requête porte une signature pour les deux.',
        webhookHint:
            'L’événement arrive par un webhook ; la réponse nécessite une clé API.',
        endpoint: 'Webhook pour l’événement {event}',
        endpointHint:
            'Utilisez la même adresse. Le webhook a sa propre clé, MESSORA_WEBHOOK_SECRET dans les exemples.',
        openWebhooks: 'Ouvrir les webhooks',
        key: 'Clé API avec l’autorisation {scope}',
        keyHint: 'Dans les exemples, c’est MESSORA_API_KEY.',
        openKeys: 'Ouvrir les clés API',
        testHint:
            'Envoie une requête avec un contact de test à l’adresse enregistrée. Aucune conversation ne change et un test échoué ne met pas votre système en pause.',
        testWebhook:
            'Le test interroge l’adresse directement et lit la réponse reçue. Il n’envoie pas l’événement.',
        testDirty:
            'Vous avez des modifications non enregistrées. Le test utilise les réglages enregistrés.',
        testNeeds: 'Saisissez d’abord l’adresse et créez la clé.',
        samples: 'Exemples de messages',
        sampleTexts: {
            returned: 'Je veux retourner la commande 10482',
            shipped: 'Où est ma commande 10517 ?',
            other: 'Bonjour, quels sont vos horaires ?',
        },
        sample: 'Message',
        run: 'Lancer le test',
        testOk: 'Cela fonctionne : la conversation irait à {name}.',
        testFailed: 'Aucun service choisi',
        duration: '{ms} ms',
        status: 'HTTP {status}',
        sent: 'Requête envoyée',
        received: 'Réponse reçue',
        outcomes: {
            ok: 'Service choisi',
            timeout: 'Pas de réponse à temps',
            http_error: 'Erreur ou pas de connexion',
            invalid_json: 'JSON non valide',
            unknown_department: 'Service inconnu',
            breaker_open: 'Ignoré, système en pause',
            late: 'Réponse trop tardive',
            not_member: 'Personne hors du service',
        },
        fixes: {
            timeout:
                'Votre système n’a pas répondu en {seconds} secondes. Rendez-le plus rapide, accordez plus de temps à l’étape 2 ou faites-le répondre plus tard via l’API.',
            connection:
                'Messora n’a pas pu joindre l’adresse. Vérifiez que le programme tourne, que l’adresse est publique et que son certificat HTTPS est valide.',
            redirect:
                'L’adresse a répondu par une redirection ({status}). Saisissez l’adresse finale.',
            signature:
                'Votre système a refusé la requête ({status}). Vérifiez qu’il utilise la clé actuelle et contrôle la signature sur le corps brut, avant de lire le JSON.',
            path: 'L’adresse a répondu {status}. Vérifiez le chemin et qu’elle accepte POST.',
            status: 'Votre système a répondu {status}. Consultez son journal d’erreurs.',
            size: 'La réponse dépasse {size} Ko. Envoyez seulement le JSON de l’étape 1.',
            json: 'La réponse n’est pas un objet JSON comme celui de l’étape 1.',
            unknown:
                'Aucun service actif n’a le code « {code} ». Utilisez l’un de ceux-ci : {codes}',
            empty: 'La réponse n’indique aucun service. Utilisez l’un de ces codes : {codes}',
        },
        routeOn: 'Le routage interroge votre système à l’étape {n}.',
        routeOff:
            'Le routage n’interroge pas encore votre système. Activez-y l’étape « {step} » et choisissez sa place dans l’ordre.',
        openRouting: 'Ouvrir le routage',
        calls: 'Appels récents',
        callsHint:
            'Les 20 derniers appels. Les appels sont conservés 30 jours.',
        noCalls: 'Aucun appel pour l’instant',
        noCallsHint:
            'Les tests et les appels des vraies conversations apparaissent ici.',
        way: 'Mode de réponse',
        testCall: 'Test',
        time: 'Heure',
        result: 'Résultat',
        durationHead: 'Durée',
        codes: 'Codes des services',
        codesHint: 'Votre système répond avec l’un d’eux.',
        copyCode: 'Copier le code {code}',
        saved: 'Réglages enregistrés.',
    },
    inbox: {
        all: 'Tous mes services',
        pool: 'En attente : {count}',
        routing: 'Routage…',
        readOnly: 'Lecture seule',
        take: 'Prendre',
        taken: 'La conversation est à vous.',
        reasons: {
            sticky: 'Retour à son dernier service',
            number: 'Selon le numéro contacté',
            tag: 'Selon une étiquette du contact',
            ai: 'Par IA',
            external: 'Par votre propre système',
            default: 'Service par défaut',
            manual: 'Attribuée à la main',
            transfer: 'Transférée',
            campaign: 'Réponse à une campagne',
            archive: 'Déplacée depuis un service archivé',
        },
    },
    transfer: {
        title: 'Transférer',
        department: 'Service',
        person: 'Personne',
        anyone: 'N’importe qui du service',
        note: 'Note pour le service',
        submit: 'Transférer',
        done: 'Transférée à {name}.',
        hint: 'Choisissez qui continue avec {name}.',
        noTarget: 'Il n’y a pas d’autre département.',
    },
    status: {
        teamHint:
            'Vos collègues le voient. À votre retour, vous êtes de nouveau disponible ; la pause ou « Occupé » que vous avez choisi reste.',
        title: 'Mon statut',
        available: 'Disponible',
        busy: 'Occupé',
        break: 'En pause',
        offline: 'Hors ligne',
        backAt: 'De retour à',
        breakFor: 'De retour quand ?',
        minutes: '{minutes} min',
        until: 'De retour à {time}',
        saved: 'Statut mis à jour.',
        hint: 'Les nouvelles conversations ne vous sont attribuées automatiquement que lorsque vous êtes disponible.',
    },
    wizard: {
        steps: {
            ai: 'Réponse IA',
            departments: 'Services',
            members: 'Membres',
            default: 'Par défaut',
            routing: 'Routage',
            review: 'Vérifier',
        },
        aiTitle: 'L’IA doit-elle répondre dans les services ?',
        aiOn: 'Oui, avec le profil IA de chaque service',
        aiOff: 'Non, seules des personnes répondent',
        aiNeedsAccess:
            'L’IA n’est pas encore disponible pour votre entreprise.',
        aiSettings: 'Paramètres IA',
        departmentsTitle: 'Quels services avez-vous ?',
        add: 'Ajouter un service',
        remove: 'Retirer',
        membersTitle: 'Qui travaille dans chaque service ?',
        needsLead: 'Chaque service a besoin d’un responsable.',
        defaultTitle:
            'Où vont les conversations quand aucune règle ne correspond ?',
        routingTitle:
            'Comment les nouvelles conversations trouvent-elles leur service ?',
        reviewTitle: 'Prêt',
        reviewHint:
            'En terminant, les conversations ouvertes sans service sont attribuées selon vos règles de numéro et d’étiquette, les autres au service par défaut. Les conversations fermées ne changent pas.',
        back: 'Retour',
        next: 'Suivant',
        finish: 'Terminer et attribuer les conversations ouvertes',
        placing: 'Attribution des conversations ouvertes…',
        placed: '{placed} conversations attribuées.',
        byReason:
            'Par numéro : {number} · par étiquette : {tag} · par défaut : {default}',
        pending: '{pending} encore en cours d’attribution en arrière-plan.',
        done: 'Les services sont actifs.',
        openDepartments: 'Ouvrir les services',
        notInIt: 'N’en fait pas partie',
        missing: {
            departments:
                'Donnez à chaque service un nom et un code d’au moins deux caractères, ou retirez celui qui est vide.',
            members:
                'Choisissez un responsable pour chaque service afin de continuer.',
            default: 'Choisissez le service par défaut pour continuer.',
        },
    },
    newHint: 'Vous ajoutez ses membres à l’étape suivante.',
    noDepartmentsHint:
        'Créez le premier et ajoutez les personnes qui y répondent.',
    noArchived: 'Aucun département archivé.',
    tabs: 'Pages du département',
    tabSettings: 'Paramètres',
    settingsHint: 'Règles valables pour tous les départements.',
    setupDone:
        'La configuration est terminée. Vous pouvez la refaire à tout moment.',
    assignmentShort: {
        pool: 'File commune',
        round_robin: 'À tour de rôle',
        least_busy: 'Le moins occupé',
    },
    assignmentHint: {
        pool: 'Les conversations attendent qu’un membre les prenne.',
        round_robin:
            'Chaque conversation va au prochain membre disponible. « Disponible » est l’état que chacun choisit dans son menu de profil ; si personne ne l’est, les conversations attendent dans la file commune.',
        least_busy:
            'Va au membre disponible qui a le moins de conversations ouvertes. « Disponible » est l’état que chacun choisit dans son menu de profil ; si personne ne l’est, les conversations attendent dans la file commune.',
    },
    noMembers: 'Pas encore de membre',
    noMembersHint:
        'Sans membre, personne ne voit les conversations qui arrivent ici.',
    memberAdded: '{name} a été ajouté.',
    memberRemoved: '{name} a été retiré.',
    removeConfirm: 'Retirer {name} du département ?',
    removeConfirmHint:
        'Cette personne ne verra plus ses conversations. Vous pourrez l’ajouter de nouveau.',
    removeNamed: 'Retirer {name}',
    roleOf: 'Rôle de {name}',
    openCount: '{count} ouvertes',
    searchPeople: 'Rechercher une personne',
    everyoneIn: 'Toute votre entreprise est déjà membre.',
    everyoneInHint:
        'Invitez d’abord quelqu’un dans l’entreprise. La personne apparaît ici dès qu’elle accepte.',
    everyoneInAsk:
        'Demandez à un propriétaire ou à un admin d’inviter quelqu’un.',
    inviteTeam: 'Ouvrir les utilisateurs',
    facts: {
        title: 'En bref',
        available: 'Disponibles maintenant',
        availableOf: '{available} membres sur {total}',
        open: 'Conversations ouvertes chez les membres',
        noLimit: 'Pas de limite',
        always: 'À toute heure',
        change: 'Modifier les paramètres',
    },
};
export default departments;

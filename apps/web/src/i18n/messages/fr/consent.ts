import type { Messages } from '../en';

const consent: Messages['consent'] = {
    statuses: {
        opted_in: 'Abonné',
        unknown: 'Inconnu',
        opt_out_requested: 'Désinscription demandée',
        opted_out: 'Désinscrit',
        resubscribed: 'Réabonné',
    },
    categories: {
        marketing: 'Marketing',
        service: 'Service',
        all: 'Les deux',
    },
    categoryHints: {
        marketing: 'Campagnes, offres et autres modèles marketing.',
        service:
            'Modèles utilitaires et d’authentification, comme les suivis de commande et les codes.',
        all: 'Marketing et service à la fois.',
    },
    flags: {
        metaStopped: 'Arrêté dans WhatsApp',
        metaStoppedHint:
            'Le client a choisi « Arrêter » pour vos messages marketing dans WhatsApp. Le marketing reste bloqué jusqu’à ce qu’il choisisse « Reprendre » dans WhatsApp.',
        undeliverable: 'Non distribuable',
        undeliverableHint:
            'Meta n’a pas pu distribuer à ce numéro. Rien n’est envoyé tant que le client n’a pas écrit de nouveau.',
        undeliverableCode: 'Erreur Meta {code}',
    },
    reasons: {
        contact_deleted: 'Contact supprimé',
        iys_required: 'Pas de consentement ; İYS requis',
        iys_ret: 'Refusé dans l’İYS',
        iys_unknown: 'Aucun enregistrement dans l’İYS',
        iys_unavailable: 'İYS injoignable',
        iys_no_consent: 'Sans consentement (audience consentante uniquement)',
        opted_out: 'Désinscrit',
        meta_marketing_stopped: 'Marketing arrêté dans WhatsApp',
        undeliverable: 'Numéro non distribuable',
        opt_out_requested: 'A demandé l’arrêt',
        consent_unknown: 'Aucun consentement enregistré',
        replied_after_opt_out: 'A réécrit après sa désinscription',
        authentication_needs_phone:
            'Les codes à usage unique nécessitent un numéro',
        no_whatsapp_id: 'Injoignable sur WhatsApp',
    },
    reasonHelp: {
        iys_required:
            'Un numéro turc sans consentement marketing enregistré, et la plateforme exige l’İYS.',
        iys_ret: 'L’İYS indique que ce numéro a refusé les messages marketing.',
        iys_unknown:
            'L’İYS n’a aucun enregistrement pour ce numéro ; il est envoyé avec un avertissement.',
        iys_unavailable:
            'L’İYS n’a pas pu être consulté ; la campagne attend au lieu d’envoyer.',
        iys_no_consent:
            'La campagne ne va qu’aux personnes ayant consenti, et ce numéro turc n’a pas de consentement enregistré.',
        opted_out: 'Ce contact s’est désinscrit de ce type de message.',
        meta_marketing_stopped:
            'Ce contact a désactivé vos messages marketing dans WhatsApp.',
        undeliverable:
            'Meta n’a pas pu distribuer au numéro ; il redevient joignable dès que le client écrit.',
        opt_out_requested:
            'Ce contact a demandé l’arrêt. Le marketing attend qu’un agent confirme la désinscription ou annule la demande.',
        consent_unknown: 'Aucune trace d’un accord pour le marketing.',
        replied_after_opt_out:
            'Ce contact s’est désinscrit mais a réécrit ; une réponse dans cette conversation est donc autorisée.',
        authentication_needs_phone:
            'Les modèles de code à usage unique ne sont envoyés qu’à des numéros de téléphone, et ces personnes masquent le leur dans WhatsApp.',
        no_whatsapp_id:
            'Elles n’ont pas de numéro de téléphone et WhatsApp n’a pas donné à ce numéro de moyen de leur écrire. Cela change dès qu’elles lui écrivent.',
    },
    events: {
        opt_in: 'Abonnement',
        opt_out: 'Désinscription',
        opt_out_requested: 'Demande d’arrêt',
        resubscribed: 'Réabonnement',
        unknown: 'Défini comme inconnu',
        meta_marketing_stopped: 'Marketing arrêté dans WhatsApp',
        meta_marketing_resumed: 'Marketing repris dans WhatsApp',
        undeliverable: 'Marqué non distribuable par Meta',
        deliverable: 'De nouveau joignable',
    },
    sources: {
        manual: 'manuellement',
        bulk: 'action groupée',
        api: 'API',
        import: 'import',
        keyword: 'mot-clé dans un message',
        meta_user_preferences: 'paramètre WhatsApp',
        imported_from_phone: 'import depuis le téléphone',
        meta_error: 'erreur Meta',
        automation: 'automatisation',
        inbound: 'message du client',
    },
    card: {
        title: 'Abonnement et consentement',
        description:
            'Les modèles marketing requièrent un consentement marketing ; les modèles utilitaires et d’authentification requièrent un consentement de service.',
        change: 'Modifier le consentement',
        confirmOptOut: 'Confirmer la désinscription',
        clearRequest: 'Maintenir l’abonnement',
        requestPending:
            'Ce contact a demandé à ne plus recevoir de messages. Le marketing est suspendu jusqu’à ce que vous confirmiez la désinscription ou annuliez la demande.',
        updated: 'mis à jour {time}',
        reason: 'Motif : {reason}',
    },
    dialog: {
        title: 'Modifier le consentement',
        description:
            'Chaque modification est conservée dans l’historique du consentement avec votre nom et le motif.',
        category: 'Catégorie',
        status: 'Nouveau statut',
        reason: 'Motif',
        reasonPlaceholder: 'ex. A demandé par téléphone l’arrêt des offres',
        reasonRequired: 'Indiquez pourquoi le contact s’est désinscrit.',
        hardNote:
            'Un client qui a arrêté le marketing dans WhatsApp, ou un numéro auquel Meta ne peut pas distribuer, reste bloqué quel que soit le choix effectué ici.',
        save: 'Enregistrer',
        saved: 'Consentement mis à jour.',
        permission: 'Comment a-t-il donné son accord ?',
        permissionPlaceholder: 'p. ex. A demandé nos offres en boutique',
        permissionRequired:
            'Cette personne avait refusé les messages. Indiquez comment elle a maintenant donné son accord.',
    },
    history: {
        title: 'Historique du consentement',
        empty: 'Aucune modification du consentement pour le moment.',
        emptyRecorded:
            'Le statut actuel n’a pas d’entrée dans l’historique ; le contact a peut-être été importé d’un téléphone, par exemple.',
        loadFailed: 'L’historique du consentement n’a pas pu être chargé.',
        by: 'par {name}',
        automatic: 'automatiquement',
        via: 'via {source}',
        both: 'les deux',
    },
    filters: {
        marketing: 'Consentement marketing',
        service: 'Consentement de service',
        reachability: 'Joignabilité',
    },
    preflight: {
        title: 'Qui reçoit ce message',
        checking: 'Vérification du consentement de l’audience…',
        failed: 'Le consentement n’a pas pu être vérifié : {message}',
        audience:
            'Votre audience compte {n} personne|Votre audience compte {n} personnes',
        refused: ' ; {n} ont indiqué ne pas vouloir de messages.',
        blockedOnly: ' ; {n} ne peuvent pas recevoir ce message.',
        allClear: ' ; tous peuvent recevoir ce message.',
        eligible: '{n} le recevront',
        eligibleWarned: '{n} le recevront, dont {warned} avec un avertissement',
        blocked: 'Non envoyé ({n})',
        warned: 'Envoyé avec un avertissement ({n})',
        hard: 'Toujours bloqué',
        category: {
            marketing:
                'C’est un modèle marketing : il est envoyé aux personnes ayant consenti au marketing, jamais à celles qui ont refusé.',
            utility:
                'Il s’agit d’un modèle utilitaire : les personnes ayant refusé les messages de service ne le reçoivent pas ; le consentement marketing n’est pas requis.',
            authentication:
                'Il s’agit d’un modèle d’authentification : les personnes ayant refusé les messages de service ne le reçoivent pas ; le consentement marketing n’est pas requis.',
        },
        hardNote:
            'Les contacts désinscrits, les clients qui ont arrêté votre marketing dans WhatsApp et les numéros non distribuables ne peuvent jamais être destinataires : aucun paramètre, appel API ou automatisation ne peut passer outre.',
        unknownChoice: {
            title: 'Qui reçoit ce message marketing ?',
            only: 'Uniquement les personnes ayant consenti',
            onlyHint: 'Recommandé. Le reste de l’audience est laissé de côté.',
            include:
                'Aussi {n} personne au consentement inconnu|Aussi {n} personnes au consentement inconnu',
            includeHint:
                'Rien n’indique qu’elles ont accepté le marketing. Ne leur écrivez que si vous avez obtenu leur consentement ailleurs.',
            blocked:
                'Vos paramètres de consentement n’autorisent jamais le marketing vers des personnes au consentement inconnu.',
            confirm:
                'Cela inclut {n} personne dont le consentement marketing est inconnu.|Cela inclut {n} personnes dont le consentement marketing est inconnu.',
        },
        changePolicy: 'Modifier dans les paramètres de consentement',
        newContacts:
            'Nouveaux contacts dans cette audience : {n}. Ils ne comptent pas encore dans votre forfait ; ils compteront dès que vous leur écrirez (actuellement {used} sur {limit}).',
        overContactLimit:
            'Cette campagne dépasse la limite de contacts de votre forfait : la limite est de {limit}, {used} sont utilisés et {n} seraient nouveaux. Réduisez l’audience ou passez à un forfait supérieur pour la lancer.',
        noneEligible:
            'Personne dans cette audience ne peut recevoir ce modèle.',
    },
    settings: {
        tab: 'Abonnement et consentement',
        hardTitle: 'Toujours bloqué',
        hardBody:
            'Les contacts désinscrits d’une catégorie, les clients qui ont arrêté votre marketing dans WhatsApp et les numéros auxquels Meta n’a pas pu distribuer ne reçoivent jamais ces messages. Les paramètres, l’API et les automatisations ne peuvent pas passer outre.',
        unknownTitle: 'Marketing sans consentement enregistré',
        unknownDescription:
            'Les contacts ajoutés manuellement, importés ou qui ont écrit en premier n’ont souvent aucun consentement marketing enregistré.',
        unknown: {
            allow: 'Uniquement par choix délibéré',
            allowHint:
                'Les campagnes et automatisations les excluent, sauf si quelqu’un les inclut volontairement ; la campagne indique leur nombre.',
            block: 'Jamais',
            blockHint:
                'Seuls les contacts abonnés ou réabonnés reçoivent du marketing.',
        },
        steps: {
            who: {
                title: 'Qui reçoit les messages marketing ?',
                description:
                    'Les personnes qui ont accepté les reçoivent, celles qui se sont désinscrites non. Pour les autres, c’est vous qui décidez.',
            },
            stop: {
                title: 'Comment un client se désinscrit-il ?',
                description:
                    'En vous écrivant. Les mots exacts agissent aussitôt ; votre équipe confirme les formules ambiguës.',
            },
            back: {
                title: 'Comment revient-il ?',
                description:
                    'Un client désinscrit se réabonne en écrivant l’un de ces mots.',
            },
            reply: {
                title: 'Que lui répond-on ?',
                description:
                    'La réponse automatique qui confirme son départ ou son retour.',
            },
        },
        keywordsDescription:
            'Les messages des clients sont comparés à ces listes. Majuscules, minuscules et accents sont ignorés ; jusqu’à 50 entrées par liste.',
        stop: 'Mots d’arrêt',
        stopHint:
            'Un message correspondant exactement à l’un de ces mots désinscrit immédiatement le contact du marketing.',
        request: 'Phrases de demande de désinscription',
        requestHint:
            'Un message contenant l’une de ces phrases est signalé à un agent pour confirmation ; le marketing est suspendu entre-temps. Les formulations courantes comme « ne m’écrivez plus » sont reconnues en six langues sans les ajouter.',
        resume: 'Mots de réabonnement',
        resumeHint:
            'Un message correspondant exactement à l’un de ces mots réabonne le contact au marketing.',
        confirm: 'Répondre par une confirmation',
        confirmHint:
            'Après un mot d’arrêt ou de réabonnement, le contact reçoit cette réponse dans la langue de votre entreprise.',
        stopMessage: 'Après un mot d’arrêt',
        resumeMessage: 'Après un mot de réabonnement',
        saved: 'Paramètres de consentement enregistrés.',
    },
    notification: {
        optOutRequested: 'Un client a demandé à ne plus recevoir de messages.',
        open: 'Ouvrir la conversation',
    },
    statusHints: {
        opt_out_requested:
            'La personne a demandé l’arrêt, pas encore confirmé. Aucun message marketing n’est envoyé d’ici là.',
        opted_out: 'Définitif : aucun message de cette catégorie n’est envoyé.',
    },
};

export default consent;

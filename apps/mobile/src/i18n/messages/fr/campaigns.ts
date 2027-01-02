import type { Messages } from '../en';
const campaigns: Messages['campaigns'] = {
    title: 'Campagnes',
    create: 'Nouvelle campagne',
    filter: 'Statut',
    emptyTitle: 'Aucune campagne pour l’instant',
    emptyBody:
        'Envoyez un modèle approuvé à une étiquette, un groupe ou un segment.',
    emptyFiltered: 'Aucune campagne pour ce filtre',
    selectOne: 'Sélectionnez une campagne pour voir sa progression.',
    search: 'Rechercher des campagnes',
    noResults: 'Aucune campagne ne correspond à la recherche.',
    open: 'Ouvrir',
    more: 'Actions de la campagne',
    status: {
        draft: 'Brouillon',
        scheduled: 'Programmée',
        preparing: 'En préparation',
        running: 'Envoi en cours',
        paused: 'En pause',
        paused_limit: 'En attente de la limite',
        completed: 'Terminée',
        cancelled: 'Annulée',
        failed: 'Échec',
    },
    resends: {
        status: 'Envoyée, nouveaux essais en attente',
        count: '{count} personne sera réessayée plus tard|{count} personnes seront réessayées plus tard',
        next: 'prochain essai {at}',
        why: 'Meta limite le nombre de messages marketing qu’une personne reçoit. Le message leur est renvoyé automatiquement.',
        plan: {
            title: 'Personnes reportées par Meta',
            intro: 'Meta limite le nombre de messages marketing qu’une personne reçoit et reporte certains messages. Quand faut-il réessayer pour ces personnes ?',
            auto: 'Automatiquement',
            autoHint: '24 heures après le report',
            at: 'Choisir une date et une heure',
            atHint: 'Au plus tôt 24 heures plus tard',
            off: 'Ne pas réessayer',
            offHint: 'La campagne se termine à la fin de l’envoi',
            when: 'Prochain essai',
            attempts: 'Combien d’essais de plus au maximum ?',
            attemptsValue: '{count} essai|{count} essais',
            attemptsHint:
                'Si Meta reporte à nouveau, le second essai a lieu un jour plus tard.',
            until: 'Date limite',
            untilHint:
                'Après cette date, plus personne ne reçoit de message de cette campagne, même les personnes qui attendent encore le premier.',
            rules: 'Les heures calmes, les consentements et les limites d’envoi s’appliquent aussi aux essais suivants.',
            sumAuto: 'Nouvel essai automatique 24 heures après le report',
            sumAt: 'Prochain essai {at}',
            sumOff: 'Pas de nouvel essai',
            sumAttempts:
                'au plus {count} essai de plus|au plus {count} essais de plus',
            sumUntil: 'date limite {at}',
            change: 'Modifier le plan',
            dialogTitle: 'Planifier les essais suivants',
            save: 'Enregistrer le plan',
            saved: 'Plan enregistré.',
            ended: 'La campagne est terminée.',
            endNow: 'Terminer la campagne',
            offEnds:
                '{count} personne ne sera pas réessayée et la campagne se termine aussitôt.|{count} personnes ne seront pas réessayées et la campagne se termine aussitôt.',
            offLater:
                'Les personnes reportées ne seront pas réessayées. La campagne se termine une fois le message envoyé à toutes les autres.',
            eAt: 'Choisissez une heure dans 24 heures au plus tôt et 30 jours au plus tard.',
            eUntil: 'La date limite doit être postérieure au prochain essai et dans 31 jours au plus tard.',
        },
    },
    rowProgress: '{done} sur {total} traités',
    recipients: '{count} destinataire|{count} destinataires',
    scheduledFor: 'Démarre {when}',
    eta: 'Environ {time} restant',
    rate: '{rate} messages/s',
    units: {
        h: 'h',
        min: 'min',
        s: 's',
    },
    live: 'En direct',
    progress: 'Progression',
    stats: {
        total: 'Destinataires',
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        failed: 'Échecs',
        skipped: 'Ignorés',
        pending: 'En attente',
        replied: 'Réponses',
    },
    suggested: {
        viaApi: 'Créée via l’API',
        viaKey: 'Créée via l’API : {key}',
        at: 'Envoi suggéré : {date}',
        hint: 'La campagne ne démarre pas d’elle-même à cette heure. Vérifiez-la, puis programmez-la ou démarrez-la maintenant.',
        passed: 'L’heure d’envoi suggérée est passée : {date}',
        passedHint: 'Choisissez une autre heure ou démarrez maintenant.',
        chosen: 'L’heure suggérée est sélectionnée ({date}). Vous pouvez la modifier.',
    },
    details: 'Détails',
    template: 'Modèle',
    number: 'Numéro d’envoi',
    audience: 'Audience',
    audienceAll: 'Tous les contacts',
    audienceTag: 'Étiquette',
    audienceGroup: 'Groupe',
    audienceSegment: 'Segment',
    audienceContacts: 'Contacts sélectionnés',
    audiencePrevious: 'Non atteints par une campagne précédente',
    createdAt: 'Créée',
    startedAt: 'Démarrée',
    finishedAt: 'Terminée',
    endedLastDate:
        'La date limite de la campagne est passée. Les personnes dont le tour n’était pas venu ne l’ont pas reçue.',
    endedOffer:
        'L’offre a pris fin avant la fin de la campagne : les personnes restantes ne l’ont pas reçue.',
    endedDisconnected:
        'Le délai de la campagne a pris fin pendant que WhatsApp était déconnecté. L’offre était terminée : les personnes restantes ne l’ont pas reçue.',
    pausedReason: {
        iys_unavailable: 'L’İYS était injoignable',
        manual: 'Mise en pause par un membre de l’équipe.',
        messaging_limit:
            'En attente de la limite de messagerie ; reprend automatiquement.',
        offer_expired: 'L’offre associée est terminée.',
        channel_disconnected:
            'WhatsApp a été déconnecté. Elle reprend d’elle-même pour les personnes restantes dès que le compte est reconnecté.',
        template_category_changed:
            'Meta a changé la catégorie du modèle ; votre accord est attendu.',
        template_category_unverified:
            'La catégorie du modèle n’a pas pu être demandée à Meta.',
        template_unavailable:
            'WhatsApp est reconnecté, mais le modèle y manque ou n’est pas approuvé.',
        system: 'Mise en pause par Messora.',
        spam_protection:
            'Mise en pause par la protection des campagnes (signaux de spam et de qualité).',
        quiet_hours:
            'En attente de la fin des heures calmes ; reprend automatiquement.',
        contact_limit:
            'La limite de contacts de l’espace de travail est atteinte et toutes les personnes restantes sont nouvelles. Elle ne reprend pas d’elle-même : reprenez-la dès qu’il y a de la place, ou annulez-la et créez une nouvelle campagne avec une audience sans nouvelles personnes.',
        subscription_read_only: 'L’espace de travail est en lecture seule.',
        message_balance:
            'Mise en pause par l’ancien contrôle du solde de messages ; vous pouvez la reprendre.',
        other: 'En pause : {reason}',
    },
    buttons: {
        title: 'Automatisations des boutons',
        question: 'Les exécuter pour cette campagne ?',
        yes: 'Oui, les exécuter',
        no: 'Non',
        noneCanRun:
            'Ces automatisations ne peuvent pas s’exécuter. La campagne est tout de même envoyée et les réponses arrivent dans la boîte de réception.',
        unread: 'Les automatisations des boutons n’ont pas pu être lues. Si vous démarrez maintenant, elles ne s’exécuteront pas pour cette campagne.',
        results: 'Boutons',
        resultsOn:
            'Le premier appui sur un bouton lance son automatisation une fois par personne.',
        resultsOff:
            'Les automatisations des boutons sont désactivées pour cette campagne ; les appuis sont tout de même comptés.',
        missing: 'Choisissez si elles doivent s’exécuter.',
        started: '{name} : lancée {count} fois',
        state: {
            inactive:
                'L’automatisation est désactivée : elle ne s’exécutera qu’une fois activée',
            deleted:
                'L’automatisation a été supprimée : elle ne s’exécutera pas',
            button_missing: 'Le modèle n’a plus ce bouton',
        },
    },
    category: {
        title: 'Meta a changé la catégorie du modèle',
        moved: 'Catégorie : {from} → {to}',
        cost: 'Coût estimé : {from} → {to}',
        spent: 'Coût à ce jour : {amount}',
        remaining: 'Personnes restantes : {count}',
        eligible: 'Joignables dans cette catégorie : {count}',
        remainingCost: 'Coût restant estimé : {from} → {to}',
        noCost: 'impossible à estimer',
        confirm: 'Envoyer en {category}',
        marketingRules:
            'Si elle continue en marketing, le consentement marketing et l’İYS sont revérifiés pour toutes les personnes restantes ; sans consentement, rien n’est envoyé.',
    },
    resumesAt: 'Reprend {when}',
    actions: {
        start: 'Démarrer',
        pause: 'Pause',
        resume: 'Reprendre',
        cancel: 'Annuler la campagne',
        delete: 'Supprimer',
    },
    confirm: {
        startTitle: 'Démarrer la campagne ?',
        startBody:
            '{count} destinataires reçoivent le message immédiatement. Vous pouvez suspendre ou annuler pendant l’envoi, mais les messages envoyés ne peuvent pas être rappelés.',
        cancelTitle: 'Annuler la campagne ?',
        cancelBody:
            'Les destinataires qui n’ont pas encore reçu le message sont abandonnés. Cette action est irréversible.',
        deleteTitle: 'Supprimer la campagne ?',
        deleteBody: 'Ses statistiques sont aussi supprimées.',
        startBodyAll:
            'Toute l’audience reçoit le message immédiatement. Vous pouvez suspendre ou annuler pendant l’envoi, mais les messages envoyés ne peuvent pas être rappelés.',
    },
    done: {
        start: 'Campagne démarrée',
        pause: 'Campagne mise en pause',
        resume: 'Campagne reprise',
        cancel: 'Campagne annulée',
        delete: 'Campagne supprimée',
    },
    readOnly:
        'L’espace de travail est en lecture seule pour le moment : les campagnes ne peuvent être ni démarrées ni reprises.',
    showAnalytics: 'Statistiques',
    wizard: {
        iys: {
            title: 'İYS (numéros turcs)',
            counts: '{inScope} numéros turcs (+90) ; {unconsented} sans consentement marketing enregistré.',
            consentedOnly: 'Envoyer uniquement aux personnes ayant consenti',
            consentedOnlyHint:
                'Les numéros turcs sans consentement enregistré sont ignorés ; tous les autres reçoivent le message.',
            gateTitle: 'Règle İYS pour les numéros turcs',
            gateBody:
                'Les modèles marketing ne partent vers les numéros turcs (+90) qu’avec l’extension İYS ou un consentement enregistré. Votre entreprise reste responsable du consentement des personnes contactées.',
            openMarket: 'Ouvrir İYS dans le Marché',
            consentedOnlySet:
                'Seules les personnes ayant consenti recevront cette campagne. Relancez-la.',
            checked:
                'İYS : {ret} refus, {unknown} sans enregistrement, {unavailable} vérifiés au lancement.',
        },
        title: 'Nouvelle campagne',
        next: 'Suivant',
        startShort: 'Démarrer',
        scheduleShort: 'Programmer',
        sendLater: 'Envoyer plus tard',
        steps: {
            basics: 'Bases',
            audience: 'Audience',
            template: 'Modèle',
            variables: 'Variables',
            review: 'Vérifier et envoyer',
        },
        name: 'Nom de la campagne',
        namePlaceholder: 'Soldes d’hiver',
        number: 'Envoyer depuis',
        noNumbers:
            'Aucun numéro n’est connecté. Connectez-en un dans le panneau web.',
        audienceKind: 'Destinataires',
        preview: 'Aperçu',
        when: 'Quand',
        inAnHour: 'Dans l’heure',
        tomorrowMorning: 'Demain 09:00',
        eligible: 'Le recevront',
        estimate: 'Durée estimée',
        finishAt: 'Se termine vers {when}',
        checking: 'Vérification de l’audience…',
        saveDraft: 'Enregistrer en brouillon',
        schedule: 'Programmer la campagne',
        missing: {
            resendAt:
                'Choisissez une heure dans 24 heures au plus tôt et 30 jours au plus tard.',
            resendUntil:
                'La date limite doit être postérieure au prochain essai et dans 31 jours au plus tard.',
            name: 'Donnez un nom à la campagne.',
            number: 'Choisissez le numéro d’envoi.',
            audience: 'Choisissez les destinataires.',
            template: 'Choisissez un modèle.',
            values: 'Choisissez un champ ou saisissez un texte.',
            schedule: 'Choisissez un moment dans le futur.',
            classes: 'Choisissez au moins un motif.',
            notApproved:
                'Meta n’a pas approuvé ce modèle. Choisissez-en un autre.',
            file: 'Choisissez le fichier.',
            location: 'Indiquez la latitude et la longitude.',
            expiration:
                'L’offre doit se terminer après le début de la campagne.',
        },
        reason: {
            iys_required: 'Pas de consentement ; İYS requis',
            iys_ret: 'Refusé dans l’İYS',
            iys_unknown: 'Aucun enregistrement dans l’İYS',
            iys_unavailable: 'İYS injoignable',
            iys_no_consent: 'Sans consentement',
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
        kinds: {
            segment: 'Un segment',
            group: 'Un groupe',
            tag: 'Une étiquette',
            all: 'Tous les contacts',
            previous: 'Non atteints auparavant',
        },
        stepHints: {
            basics: 'Nommez la campagne et choisissez le numéro d’envoi.',
            audience:
                'Qui reçoit la campagne. Les contacts désinscrits sont toujours ignorés.',
            template:
                'Choisissez ce que vous envoyez. Meta doit d’abord approuver un modèle.',
            variables:
                'Choisissez le contenu de chaque variable. L’aperçu montre un vrai contact de votre audience.',
            review: 'Vérifiez tout, puis enregistrez comme brouillon, démarrez maintenant ou programmez.',
        },
        kindHints: {
            segment:
                'Contacts répondant à des règles enregistrées, toujours à jour',
            group: 'Une liste de contacts que vous avez constituée',
            tag: 'Tous ceux qui portent une étiquette donnée',
            all: 'Tous ceux qui ne se sont pas désinscrits',
            previous:
                'Réessayer avec les personnes qu’une campagne terminée n’a pas atteintes',
        },
        none: {
            segment: 'Aucun segment pour le moment.',
            group: 'Aucun groupe pour le moment.',
            tag: 'Aucune étiquette pour le moment.',
        },
        noMatch: 'Aucun résultat.',
        showAll: 'Tout afficher ({count})',
        aboutContacts: 'Environ {count} contacts',
        skipsNote:
            'Les doublons et les contacts sans consentement sont ignorés au démarrage.',
        nameHint: 'Seule votre équipe le voit.',
        continueTo: 'Continuer : {step}',
        previewFor: 'Aperçu pour {name}',
        previewNext: 'Afficher un autre contact',
        previewLoading: 'Recherche d’un contact de votre audience…',
        previewNobody:
            'Aucun contact de cette audience à afficher : les champs restent vides.',
        forecast: 'Avant l’envoi',
        ofTotal: 'sur {total} contacts de l’audience',
        newContacts:
            'Nouveaux contacts dans cette audience : {count}. Ils ne comptent pas encore dans votre espace de travail ; ils compteront dès que vous leur écrirez (actuellement {used} sur {limit}).',
        overContactLimit:
            'Cette campagne dépasse la limite de contacts de votre espace de travail : la limite est de {limit}, {used} sont utilisés et {count} seraient nouveaux. Réduisez l’audience ou demandez à un propriétaire de l’espace de travail de libérer de la place.',
        nobody: 'Personne dans cette audience ne peut le recevoir.',
        blockedTitle: '{count} contacts sont exclus',
        warnedTitle: '{count} d’entre eux n’ont pas de consentement enregistré',
        sendNow: 'Envoyer maintenant',
        sendNowHint: 'Commence dès votre confirmation',
        sendLaterHint: 'Commence automatiquement à l’heure choisie',
        summary: 'Vos choix',
        cannotStart:
            'Vous pouvez enregistrer le brouillon ; une personne autorisée à lancer des campagnes l’enverra.',
        notSaved: 'La campagne n’a pas été enregistrée',
        draftSaved: 'Brouillon enregistré',
        scheduled: 'Campagne programmée',
        startCampaign: 'Démarrer la campagne',
    },
    analytics: {
        title: 'Statistiques',
        pick: 'Affichage',
        pickTitle: 'Que souhaitez-vous voir ?',
        noCampaigns:
            'Les statistiques apparaissent ici après l’envoi d’une campagne.',
        reactions: 'Réactions',
        breakdown: 'Résultats par groupe',
        dimension: {
            tag: 'Étiquette',
            group: 'Groupe',
            segment: 'Segment',
            contact_type: 'Type de contact',
        },
        noBreakdown: 'Aucune donnée pour cette répartition.',
        forecast: 'Prévision et réel',
        forecastValue: 'Prévision {forecast} · réel {actual}',
        provisional: 'Toujours en cours : les chiffres sont provisoires.',
        quality: 'Qualité chez Meta',
        metric: {
            eligible: 'Éligibles',
            sent: 'Envoyés',
            delivered: 'Distribués',
            read: 'Lus',
            replied: 'Réponses',
            positive: 'Positives',
            negative: 'Négatives',
            neutral: 'Neutres',
            opted_out: 'Désinscrits',
        },
        all: 'Toutes les campagnes',
        allHint: 'Tout ce que vous avez envoyé sur une période',
        period: 'Période',
        days: '{count} jour|{count} jours',
        partOf: '{part} sur {whole}',
        nothingInPeriod: 'Aucune campagne n’a démarré sur cette période.',
        nothingSent: 'Rien n’a encore été envoyé',
        comeBack:
            'Les chiffres apparaissent ici dès l’envoi des premiers messages.',
        capped: 'Seules les {count} campagnes créées le plus récemment sont incluses.',
        sentMessages: 'Messages envoyés : {count}',
        byStartDay:
            'Selon le jour de démarrage de la campagne. Touchez une colonne pour voir son chiffre.',
        byStartWeek:
            'Selon la semaine de démarrage de la campagne. Touchez une colonne pour voir son chiffre.',
        inPeriod: '{count} campagne|{count} campagnes',
        summary:
            '{sent} envoyés pour {recipients} destinataires · {failed} en échec',
        overTime: 'Au fil du temps',
        touchHint: 'Touchez une colonne pour voir son chiffre.',
        activity: {
            measures: 'Mesures',
            range: 'Période',
            ranges: {
                first_hour: 'Première heure',
                first_day: 'Premières 24 heures',
                all: 'Tout',
                custom: 'Personnalisée',
            },
            interval: 'Intervalle',
            auto: 'Automatique',
            autoNow: 'Automatique ({interval})',
            intervals: {
                '1m': '1 minute',
                '5m': '5 minutes',
                '10m': '10 minutes',
                '30m': '30 minutes',
                '1h': '1 heure',
                '1d': '1 jour',
            },
            every: {
                '1m': 'Minute par minute',
                '5m': 'Toutes les 5 minutes',
                '10m': 'Toutes les 10 minutes',
                '30m': 'Toutes les 30 minutes',
                '1h': 'Heure par heure',
                '1d': 'Jour par jour',
            },
            cumulative: 'Cumulé',
            from: 'Début',
            to: 'Fin',
            apply: 'Afficher',
            endFirst: 'La fin doit être après le début.',
            tooLong: 'Une période compte au plus 366 jours.',
            outside: 'En dehors de cette période : {list}',
            zone: 'Heures dans le fuseau horaire de l’espace de travail : {zone}.',
            touch: 'Touchez le graphique pour voir les chiffres d’un intervalle.',
        },
        reactionsHint:
            'D’après les boutons du modèle tels que vous les avez classés, ou classés à la main.',
        noGroup: 'Aucun',
        cost: 'Coût',
        aiCost: 'Coût Ora',
        costHint:
            'Estimation selon la grille tarifaire de Meta. Seule la facture de Meta fait foi.',
        qualityHint:
            'Une qualité faible peut réduire votre limite d’envoi ou suspendre le modèle.',
        aiCredits: '{credits} crédits Ora',
    },
    unreached: {
        temporary: 'Erreur temporaire',
        rejected_by_meta: 'Rejeté par Meta',
        ecosystem_limit: 'Limite marketing de Meta par utilisateur',
        undeliverable: 'Numéro non distribuable',
        permanent: 'Erreur permanente',
        never_sent: 'Jamais envoyé / annulé',
        user_stopped_marketing: 'Marketing arrêté dans WhatsApp',
        blocked_by_consent: 'Bloqué par le consentement',
    },
    unreachedHint: {
        temporary:
            'Meta a renvoyé des erreurs temporaires à répétition ; réessayer plus tard fonctionne souvent.',
        rejected_by_meta:
            'Meta a refusé le message (par ex. problème de modèle ou de numéro à ce moment-là).',
        ecosystem_limit:
            'Meta a retenu le message marketing pour ce client (131049). Attendez au moins un jour.',
        undeliverable:
            'Meta n’a pas pu distribuer au numéro (131026). Réessayer est généralement inutile.',
        permanent:
            'Problème de compte, de payload ou de variable manquante de notre côté ; corrigez-le avant de réessayer.',
        never_sent: 'La campagne a été annulée ou arrêtée avant leur envoi.',
        user_stopped_marketing:
            'Le client a arrêté votre marketing dans WhatsApp — impossible à cibler.',
        blocked_by_consent:
            'Les règles de consentement bloquent ces clients — impossible à cibler.',
    },
    previous: {
        classes: 'Qui recibler',
        none: 'Aucune campagne terminée pour le moment.',
        hardBlocks:
            'Les contacts qui ont arrêté votre marketing dans WhatsApp ou n’ont pas consenti ne sont jamais inclus.',
    },
    forecast: {
        cost: 'Coût Meta estimé',
        noCapacity: 'Aucune capacité disponible sur le numéro pour le moment.',
        failed: 'La prévision n’a pas pu être calculée.',
        loading: 'Calcul de la prévision…',
        windows:
            '{remaining} nouveaux clients peuvent encore être contactés aujourd’hui : l’envoi nécessite {windows} fenêtres de 24 heures.',
        rates: 'Performances attendues',
        free: '{count} gratuits',
        notInRateCard: '{count} sans tarif connu (non inclus)',
        costHint:
            'Estimation selon le pays des destinataires, la catégorie du modèle et la grille tarifaire de Meta.',
        basedOn:
            'D’après {count} de vos campagnes terminées.|D’après {count} de vos campagnes terminées.',
    },
    failures: {
        '130472':
            'Non distribué : la personne fait partie d’une expérience de Meta sur les messages marketing.',
        '131026':
            'Non distribué : le numéro n’est peut-être pas sur WhatsApp ou ne peut pas recevoir de messages.',

        '131037':
            'Non envoyé : Meta n’a pas approuvé le nom affiché du numéro. Son statut se trouve dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
        '131047':
            'La fenêtre de réponse de 24 heures est fermée. Envoyez un modèle pour écrire à nouveau.',
        '131048':
            'Meta a limité les envois de ce numéro. Selon Meta, cela peut arriver lorsque des messages précédents ont été bloqués ou signalés comme spam.',
        '131049':
            'Meta n’a pas distribué ce message car la personne a reçu de nombreux messages marketing.',
        '131050':
            'La personne a désactivé les messages marketing dans WhatsApp.',
        '131051': 'Ce type de message n’est pas pris en charge.',
        '131053':
            'Le média n’a pas pu être importé. Vérifiez le type et la taille du fichier.',
        '131056':
            'Trop de messages envoyés à cette personne en peu de temps. Réessayez dans un moment.',
        '131062':
            'WhatsApp n’accepte pas ce type de message pour les personnes qui masquent leur numéro. Envoyez un autre type de message.',
        '132000':
            'Le nombre de variables du modèle ne correspond pas aux valeurs envoyées.',
        '132001':
            'Le modèle n’existe pas dans cette langue ou n’est pas encore approuvé.',
        '132015':
            'Meta a mis le modèle en pause en raison d’une qualité insuffisante.',
        '132016':
            'Meta a définitivement désactivé le modèle en raison d’une qualité insuffisante.',
        CONTACT_NOT_REACHABLE:
            'Cette personne masque son numéro de téléphone et n’est pas encore joignable depuis ce numéro WhatsApp. Attendez qu’elle écrive à ce numéro, ou envoyez depuis le numéro auquel elle a écrit.',
        TEMPLATE_NEEDS_PHONE:
            'Les modèles de code à usage unique ne peuvent être envoyés qu’à un numéro de téléphone, et cette personne masque le sien. Utilisez un autre type de modèle.',
    },
    filters: {
        all: 'Toutes',
        ongoing: 'En cours',
        scheduled: 'Programmées',
        draft: 'Brouillons',
        completed: 'Terminées',
        stopped: 'Annulées ou en échec',
    },
    endedOn: 'Terminée : {when}',
    startedOn: 'Démarrée : {when}',
    createdOn: 'Créée : {when}',
    failedCount: '{count} message en échec|{count} messages en échec',
    results: 'Résultats',
    shareOf: {
        sent: 'Part des destinataires autorisés',
        delivered: 'Part des messages envoyés',
        read: 'Part des messages remis ; les confirmations de lecture peuvent être désactivées',
        replied: 'Part des messages remis',
        failed: 'Part des destinataires autorisés',
    },
    analyticsHint: 'Par heure, réactions, coût et groupes',
    draftHint: 'Brouillon : rien n’a encore été envoyé.',
    lastErrorTitle: 'Un problème est survenu pendant l’envoi',
    deleteCampaign: 'Supprimer la campagne',
    message: 'Message',
    messageFor: 'Tel que le voit {name}',
    templateGone:
        'Le modèle n’existe plus : le message ne peut pas être affiché.',
    unreachedTitle: 'Non atteints : {count}',
    unreachedOther: 'Non remis',
    failedPeople: 'Messages en échec',
    health: {
        title: 'Santé de l’envoi',
        footer: 'Meta n’indique pas quel client a bloqué ou signalé l’entreprise. Voici les signaux que Meta fournit.',
        stoppedTitle: 'Un signe de danger a arrêté cette campagne',
        stoppedWarning: 'Arrêtée car Meta a reporté beaucoup de messages',
        runningTitle: 'Meta reporte beaucoup de messages',
        running: 'La campagne continue ; ce n’est qu’un avertissement.',
        rules: {
            error_131048:
                'Meta a limité les envois de ce numéro (131048). Selon Meta, cela peut arriver lorsque des messages précédents ont été bloqués ou signalés comme spam.',
            account_restriction: 'Meta a restreint le compte ({event}).',
            deferred_rate:
                'Meta a reporté à un autre jour {count} des {attempts} dernières personnes (131049) : {rate}, seuil {threshold}.',
            deferred_rate_all:
                'Meta a reporté à un autre jour {count} des {attempts} personnes depuis le début ou la reprise de l’envoi (131049) : {rate}, seuil {threshold}.',
            ecosystem_rate:
                '{rate} des {attempts} derniers messages ont été reportés par Meta ou visaient des personnes ayant désactivé le marketing (131049 et 131050 ensemble, une ancienne règle ; seuil {threshold}).',
            opt_out_rate:
                '{count} des {attempts} dernières personnes se sont désinscrites après cette campagne : {rate}, seuil {threshold}.',
            opt_out_rate_all:
                '{count} des {attempts} personnes depuis le début ou la reprise de l’envoi se sont désinscrites après cette campagne : {rate}, seuil {threshold}.',
            number_quality: 'La qualité du numéro est {quality}.',
            number_quality_fell:
                'La qualité du numéro est passée de {from} à {quality} pendant la campagne.',
            template_paused: 'Meta a arrêté le modèle (statut : {status}).',
            template_quality: 'La qualité du modèle est {quality}.',
            template_quality_fell:
                'La qualité du modèle est passée de {from} à {quality} pendant la campagne.',
        },
        advice: {
            error_131048:
                'Ne reprenez pas tout de suite. Vérifiez l’audience et le texte, n’écrivez qu’aux personnes qui attendent vos messages et recommencez avec un petit groupe.',
            account_restriction:
                'Ouvrez d’abord WhatsApp Manager, regardez ce qui est restreint et réglez-le là-bas.',
            deferred_rate:
                'Ce n’est pas une sanction : Meta limite la quantité de marketing reçue par chaque personne, et la part varie d’une liste à l’autre. Messora réessaie auprès de ces personnes après au moins 24 heures.',
            opt_out_rate:
                'Avant de reprendre, regardez à qui vous écrivez, à quelle fréquence et avec quel texte.',
            number_quality:
                'Attendez que la qualité remonte. Meta tient compte des 7 derniers jours, surtout des plus récents.',
            template_paused:
                'Meta n’envoie pas ce modèle pour le moment. Attendez qu’il soit de nouveau actif ou créez une campagne avec un autre modèle.',
            template_quality:
                'Améliorez le texte ou choisissez un autre modèle avant de reprendre.',
        },
        resumeTitle: 'Reprendre malgré le signe de danger ?',
        resumeBody:
            'Un signe de danger a arrêté cette campagne. La reprendre sans corriger la cause peut dégrader la qualité du numéro ou entraîner une restriction du compte.',
        signals: {
            spam_limit: 'Envois limités par Meta (131048)',
            account_restriction: 'Restriction du compte',
            template_status: 'Statut du modèle',
            number_quality: 'Qualité du numéro',
            template_quality: 'Qualité du modèle',
            opt_out: 'Désinscrits après cette campagne',
            deferred: 'Reportés par Meta (131049)',
            marketing_off: 'Marketing déjà désactivé avant (131050)',
        },
        levels: {
            ok: 'Tout va bien',
            warning: 'Avertissement',
            danger: 'Danger',
            unknown: 'Inconnu',
        },
        ofPeople: '{count} sur {attempts} personnes',
        none: 'Aucune',
        history:
            'Cette campagne {rate}, vos {campaigns} campagnes précédentes réunies {average}.',
        noHistory:
            'Pas assez de campagnes précédentes pour comparer : il en faut {needed} terminées dans cette catégorie de modèle avec au moins 50 personnes chacune ; il y en a {campaigns}.',
    },
};
export default campaigns;

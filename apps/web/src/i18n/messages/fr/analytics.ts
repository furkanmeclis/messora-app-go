import type { Messages } from '../en';

const analytics: Messages['analytics'] = {
    title: 'Centre d’analyse',
    description:
        'Résultats de l’envoi à la réponse, et coût des messages. Les commandes et le chiffre d’affaires ne sont pas mesurés ; suivez les ventes dans votre propre système.',
    tabs: {
        overview: 'Vue d’ensemble',
        cost: 'Coût',
        quality: 'Santé de l’envoi',
        breakdowns: 'Répartitions',
        forecast: 'Prévision et réel',
        reports: 'Rapports',
    },
    source: {
        meta: 'Signalé par Meta',
        system: 'Calculé par Messora',
        metaHint:
            'Les statuts de distribution, les erreurs et la catégorie tarifaire viennent de Meta.',
        systemHint:
            'L’audience, les réponses, les réactions, les désinscriptions, les prévisions et les coûts selon votre grille sont calculés par Messora.',
    },
    metrics: {
        audience: 'Audience',
        eligible: 'Éligibles',
        blocked: 'Bloqués par le consentement',
        pending: 'En attente',
        retry_waiting: 'Nouvel essai prévu',
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        failed: 'En échec',
        rejected: 'Rejetés par Meta',
        unknown: 'Inconnus',
        replied: 'Ont répondu',
        positive: 'Positifs',
        negative: 'Négatifs',
        neutral: 'Neutres',
        opted_out: 'Désinscrits',
        err_131048: 'Meta a limité les envois du numéro (131048)',
        err_131049: 'Reporté par Meta à un autre jour (131049)',
        err_131050: 'Avait déjà désactivé le marketing dans WhatsApp (131050)',
    },
    rates: {
        title: 'Taux',
        sent: 'Envoyés / éligibles',
        delivery: 'Distribués / envoyés',
        read: 'Lus / distribués',
        reply: 'Réponses / distribués',
        positive: 'Positifs / distribués',
        negative: 'Négatifs / distribués',
        opt_out: 'Désinscrits / distribués',
    },
    funnel: {
        title: 'De l’audience à la réponse',
        hint: 'Les barres se rapportent à l’audience. Pourcentages : envoyés sur éligibles, distribués sur envoyés, lus et réponses sur distribués.',
    },
    reactions: {
        title: 'Réactions',
        empty: 'Aucune réaction pour le moment.',
        unclassified:
            '{count} réponse n’est pas encore classée|{count} réponses ne sont pas encore classées',
    },
    hourly: {
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        replied: 'Réponses',
        failed: 'En échec',
        empty: 'Rien n’a encore été envoyé.',
    },
    activity: {
        title: 'Dans le temps',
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
        view: 'Affichage',
        views: {
            each: 'Par intervalle',
            total: 'Cumulé',
        },
        from: 'Début',
        to: 'Fin',
        apply: 'Afficher',
        endFirst: 'La fin doit être après le début.',
        tooLong: 'Une période compte au plus 366 jours.',
        outside: 'En dehors de cette période : {list}',
        zone: 'Heures dans le fuseau horaire de l’espace de travail : {zone}.',
        time: 'Heure',
        day: 'Jour',
    },
    reactionMap: {
        title: 'Correspondance positif / négatif',
        description:
            'Étiquetez les boutons de réponse rapide du modèle. Un bouton touché étiquette le destinataire (calcul du système) ; une étiquette manuelle l’emporte toujours.',
        button: 'Bouton',
        none: 'Non comptabilisé',
        save: 'Enregistrer la correspondance',
        saved: 'Correspondance enregistrée ; les touches précédentes ont été réétiquetées.',
        noButtons: 'Ce modèle n’a pas de boutons de réponse rapide.',
        custom: 'Autre payload',
        add: 'Ajouter',
    },
    cost: {
        categories: {
            marketing: 'Marketing',
            utility: 'Utilitaire',
            authentication: 'Authentification',
            authentication_international: 'Authentification (internationale)',
            service: 'Service',
        },
        types: {
            regular: 'Facturé',
            free_customer_service: 'Gratuit : service client',
            free_entry_point: 'Gratuit : point d’entrée',
        },
        ai: 'Coût Ora',
        aiHint: 'Requêtes Ora attribuées à la campagne (réponses à celle-ci dans la fenêtre d’attribution).',
        aiUsage:
            '{requests} requêtes Ora · {tokens} tokens · {conversations} conversations',
        aiUsageCredits:
            '{requests} requêtes Ora · {conversations} conversations',
        credits: '{credits} crédits Ora',
        total: 'Coût total (Meta + Ora)',
        estimate: 'Coût Meta (total estimé)',
        estimateHint:
            'Chaque message facturé × le prix de votre grille tarifaire.',
        priced: '{priced} messages valorisés sur {total} envoyés.',
        unpriced:
            '{count} message n’a pas de prix dans la grille tarifaire.|{count} messages n’ont pas de prix dans la grille tarifaire.',
        byCategory: 'Par catégorie tarifaire',
        category: 'Catégorie',
        type: 'Type',
        messages: 'Messages',
        amount: 'Montant',
        reconciled: 'Coût journalier signalé par Meta pour le numéro',
        reconciledHint:
            'Les totaux journaliers de Meta pour le numéro d’envoi aux jours de la campagne. Ils incluent tous les messages du numéro, pas seulement ceux de cette campagne.',
        noReconciled: 'Meta n’a pas encore communiqué ces jours.',
        day: 'Jour',
        volume: 'Messages',
        unknown: 'Inconnu',
        atLeast: 'Au moins {amount}',
    },
    quality: {
        noSpamReports:
            'Meta n’indique pas quel client a bloqué ou signalé l’entreprise. Voici les signaux que Meta fournit.',
        timeline: 'Chronologie de la qualité',
        noEvents:
            'Aucun événement de qualité ou de compte pendant la campagne.',
        kinds: {
            quality_rating_change: 'Qualité du numéro {from} → {to}',
            template_change:
                'Modèle {template} : {statusFrom} → {statusTo}, qualité {qualityFrom} → {qualityTo}',
            message_template_quality_update:
                'Mise à jour de la qualité du modèle',
            other: '{kind}',
        },
    },
    breakdown: {
        group: 'Groupe',
        segment: 'Segment',
        tag: 'Étiquette',
        contact_type: 'Type de contact',
        attribute: 'Attribut',
        attributeKey: 'Clé d’attribut',
        show: 'Afficher',
        name: 'Nom',
        none: '(aucun)',
        empty: 'Aucun destinataire dans cette répartition.',
        recipients: 'Destinataires',
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        replied: 'Réponses',
        positive: 'Positifs',
        negative: 'Négatifs',
        opted_out: 'Désinscrits',
        cost: 'Coût',
        chart: 'Distribués, lus et réponses par groupe',
    },
    forecast: {
        title: 'Analyse avant lancement',
        loading: 'Calcul de la prévision…',
        failed: 'La prévision n’a pas pu être calculée.',
        eligible: 'Le recevront',
        blocked: 'Bloqués',
        duration: 'Durée estimée',
        finish: 'Fin estimée',
        noCapacity: 'Aucune capacité disponible sur le numéro pour le moment.',
        share: 'Part du numéro',
        sharePerSecond:
            'Envoi à {rate} ; le numéro dispose de {capacity} pour les campagnes.',
        others: '{count} autre campagne en cours partage le numéro.|{count} autres campagnes en cours partagent le numéro.',
        windows:
            '{remaining} nouveaux clients peuvent encore être contactés aujourd’hui : l’envoi nécessite {windows} fenêtres de 24 heures.',
        limitFits: 'Respecte la limite de messagerie ({remaining} restants).',
        noLimit: 'Aucune limite de messagerie.',
        cost: 'Coût Meta estimé',
        notInRateCard:
            'Aucun prix dans la grille tarifaire pour {count} destinataire.|Aucun prix dans la grille tarifaire pour {count} destinataires.',
        free: '{count} gratuits : une conversation de 24 heures est ouverte',
        costHint:
            'D’après votre grille tarifaire, selon le pays du destinataire et la catégorie du modèle. Meta ne facture que les messages distribués.',
        rates: 'Performances attendues',
        insufficient:
            'Historique insuffisant pour prévoir les performances : {campaigns}/{campaignsNeeded} campagnes terminées et {recipients}/{recipientsNeeded} destinataires avec cette catégorie de modèle.',
        basedOn:
            'Basé sur {count} campagnes terminées ({recipients} destinataires).',
        expected: 'Attendu',
        snapshotNote: 'La prévision est figée au démarrage de la campagne.',
    },
    fva: {
        title: 'Prévision et réel',
        live: 'En direct : la campagne est toujours en cours.',
        final: 'Chiffres définitifs.',
        none: 'Aucune prévision n’a été enregistrée pour cette campagne (elle a démarré avant l’existence des prévisions).',
        metric: 'Indicateur',
        forecast: 'Prévision',
        actual: 'Réel',
        delta: 'Écart',
        storedAt: 'Prévision figée le {date}.',
        insufficient:
            'Les performances n’ont pas été prévues : l’historique était insuffisant.',
        names: {
            total: 'Audience',
            eligible: 'Éligibles',
            blocked: 'Bloqués',
            sent: 'Envoyés',
            delivered: 'Distribués',
            read: 'Lus',
            replied: 'Réponses',
            positive: 'Positifs',
            negative: 'Négatifs',
            opted_out: 'Désinscrits',
            sent_rate: 'Taux d’envoi',
            delivery_rate: 'Taux de distribution',
            read_rate: 'Taux de lecture',
            reply_rate: 'Taux de réponse',
            positive_rate: 'Taux positif',
            opt_out_rate: 'Taux de désinscription',
            cost: 'Coût Meta',
            duration_seconds: 'Durée',
        },
    },
    recipients: {
        search: 'Rechercher un nom ou un téléphone',
        status: 'Statut',
        advanced: 'Filtres',
        clear: 'Effacer',
        addTag: 'Ajouter une étiquette',
        addToGroup: 'Ajouter au groupe',
        followUp: 'Campagne de relance',
        followUpCreated:
            'Brouillon de relance créé pour {count} contact.|Brouillon de relance créé pour {count} contacts.',
        bulkDone: '{count} contact mis à jour.|{count} contacts mis à jour.',
        export: 'Exporter',
        exportCsv: 'CSV',
        exportXlsx: 'Excel',
        exportQueued:
            'Export volumineux : il est préparé en arrière-plan (onglet Rapports).',
        attrKey: 'Attribut',
        attrValue: 'Valeur',
        contactType: 'Type de contact',
        reaction: 'Réaction',
        setReaction: 'Étiqueter',
        clearReaction: 'Retirer l’étiquette',
        noReaction: 'non définie',
        reactionOf: 'Réaction : {value}, {name}',
        manual: 'manuel',
        system: 'système',
        empty: 'Aucun destinataire ne correspond.',
        refresh: 'Actualiser',
        none: 'Aucun destinataire pour le moment. Ils sont collectés au démarrage de la campagne.',
        resends:
            '{count} nouveau message après une retenue par Meta|{count} nouveaux messages après une retenue par Meta',
        nextAttempt: 'Prochaine tentative {time}',
        columns: {
            phone: 'Téléphone',
            name: 'Nom',
            status: 'Statut',
            reason: 'Motif / erreur',
            sent: 'Envoyé',
            delivered: 'Distribué',
            read: 'Lu',
            replied: 'Réponse',
            reaction: 'Réaction',
            cost: 'Coût',
        },
        statuses: {
            sent: 'Envoyé',
            delivered: 'Distribué',
            read: 'Lu',
            read_no_reply: 'Lu, sans réponse',
            failed: 'En échec',
            pending: 'En attente',
            unknown: 'Inconnu',
            blocked: 'Bloqué',
            cancelled: 'Annulé',
            rejected: 'Rejeté par Meta',
            replied: 'A répondu',
            positive: 'Positif',
            negative: 'Négatif',
            neutral: 'Neutre',
            opted_out: 'Désinscrit',
        },
        failures: {
            title: 'Pourquoi le message n’est pas arrivé',
            people: '{count} personne|{count} personnes',
        },
    },
    reports: {
        pdfHint: 'Un rapport avec graphiques, prêt à partager.',
        xlsxHint: 'Résumé, coûts et répartitions sur des feuilles séparées.',
        recipientsHint: 'Le statut de chaque destinataire.',
        title: 'Rapports et exports',
        description:
            'Le rapport contient les feuilles Résumé, Coût, Distribution, Destinataires, Segment, Étiquette et Prévision et réel. Les fichiers sont conservés 7 jours.',
        xlsx: 'Rapport (Excel)',
        pdf: 'Résumé (PDF)',
        recipientsXlsx: 'Tous les destinataires (Excel)',
        queued: 'L’export est en cours de préparation.',
        empty: 'Aucun export pour le moment.',
        download: 'Télécharger',
        status: {
            queued: 'En file d’attente',
            running: 'En préparation',
            done: 'Prêt',
            failed: 'En échec',
            expired: 'Expiré',
        },
        kind: { recipients: 'Destinataires', report: 'Rapport' },
        refresh: 'Actualiser',
    },
    health: {
        description:
            'Les signaux que surveille la protection des campagnes, chacun séparément. Il n’y a pas de note globale.',
        protectionOff:
            'La protection des campagnes est désactivée : ces signaux n’arrêtent pas les campagnes.',
        failed: 'La santé de l’envoi n’a pas pu être chargée.',
        since: 'Les règles comptent les personnes tentées depuis le {date}.',
        levels: {
            ok: 'Tout va bien',
            warning: 'Avertissement',
            danger: 'Danger',
            unknown: 'Inconnu',
        },
        stops: 'Peut arrêter la campagne',
        warns: 'Avertit seulement au-delà du seuil',
        never: 'N’arrête jamais',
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
        hints: {
            deferred:
                'Meta a retenu le message pour l’instant. Un nouvel essai a lieu plus tard pour ces personnes.',
            marketing_off:
                'Elles avaient arrêté les messages marketing dans WhatsApp avant cette campagne. Elles sont marquées et ignorées désormais.',
            opt_out:
                'Dans le panneau, avec un mot d’arrêt ou avec l’option d’arrêt de WhatsApp.',
        },
        ofPeople: '{count} sur {attempts} personnes',
        none: 'Aucune',
        judged: 'Évalué : {count} sur {attempts} personnes, {rate}, seuil {threshold}',
        atStart: 'Au début : {value}',
        history:
            'Cette campagne {rate}, vos {campaigns} campagnes précédentes réunies {average}.',
        noHistory:
            'Pas assez de campagnes précédentes pour comparer : il en faut {needed} terminées dans cette catégorie de modèle avec au moins 50 personnes chacune ; il y en a {campaigns}.',
        timeline: 'Au fil du temps',
        timelineEmpty: 'Rien n’a encore été envoyé.',
        time: 'Heure',
        series: {
            attempts: 'Tentées',
            deferred: 'Reportées',
            marketing_off: 'Marketing déjà désactivé',
            spam_limited: 'Envoi limité',
            opted_out: 'Désinscrites',
        },
        stopsTitle: 'Arrêts par la protection des campagnes',
        noStops: 'La protection des campagnes n’a pas arrêté cette campagne.',
        resumedAt: 'Reprise : {date}',
    },
    spam: {
        title: 'Un signe de danger a arrêté cette campagne',
        titleWarning: 'Arrêtée car Meta a reporté beaucoup de messages',
        titleRunning: 'Meta reporte beaucoup de messages',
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
        totals: 'Au moment de l’arrêt : {attempts} personnes tentées · {deferred} reportées par Meta · {marketingOff} avaient déjà désactivé le marketing · {optedOut} désinscrites après la campagne',
        resumeWarning:
            'Un signe de danger a arrêté cette campagne. La reprendre sans corriger la cause peut dégrader la qualité du numéro ou entraîner une restriction du compte.',
        resumeNote:
            'Cet arrêt est un avertissement, pas un signe de danger. À la reprise, le comptage recommence.',
        confirm: 'J’ai examiné la cause et je veux continuer l’envoi.',
    },
    settings: {
        title: 'Protection des campagnes',
        description:
            'Surveille les signaux de Meta pendant l’envoi d’une campagne. Les vrais signes de danger l’arrêtent ; les messages que Meta ne fait que reporter sont un avertissement.',
        enabled: 'Protéger les campagnes en cours',
        stop131048:
            'Arrêter immédiatement lorsque Meta limite les envois du numéro (code 131048)',
        stopRestriction: 'Arrêter lorsque Meta restreint le compte',
        window: 'Nombre de derniers messages examinés',
        minAttempts: 'Messages envoyés avant que les parts comptent',
        ecosystemRate: 'Avertir lorsque Meta reporte plus que cette part (%)',
        optOutRate:
            'Arrêter lorsque plus que cette part se désinscrit après la campagne (%)',
        qualityStop: 'Arrêter lorsque la qualité du numéro ou du modèle est',
        quality: { red: 'Rouge', yellow: 'Jaune ou rouge', off: 'Jamais' },
        templatePaused: 'Arrêter lorsque Meta suspend ou désactive le modèle',
        attribution:
            'Jours pendant lesquels une réponse compte pour la campagne',
        attributionHint:
            'Les réponses et désinscriptions sont comptées pour la dernière campagne ayant atteint le client, jusqu’à ce que la suivante l’atteigne ou que ce nombre de jours soit écoulé.',
        save: 'Enregistrer',
        saved: 'Protection des campagnes enregistrée.',
        dangerTitle: 'Signes de danger',
        dangerHint: 'Chacun d’eux arrête la campagne à lui seul.',
        qualityDrop:
            'Arrêter aussi lorsque la qualité passe sous son niveau du début',
        deferredTitle: 'Messages que Meta reporte (131049)',
        deferredHint:
            'Meta retient certains messages marketing pour que personne n’en reçoive trop. La part dépend de la liste et n’est pas une sanction. Les personnes qui avaient déjà désactivé le marketing (131050) sont comptées à part et n’arrêtent jamais une campagne.',
        stopOnDeferred: 'Arrêter aussi la campagne au-delà de cette part',
        countingTitle: 'Comment les parts sont calculées',
        history:
            'Vos {campaigns} dernières campagnes marketing terminées, réunies : {deferred} reportés, {optOut} désinscrits.',
        suggestion: 'Suggestion d’après vos campagnes : {value}',
        useSuggestion: 'Utiliser {value}',
        preview: {
            title: 'Essayer ces réglages sur vos dernières campagnes',
            hint: 'Calculé à partir des données enregistrées. Rien ne change et aucune campagne n’est arrêtée.',
            run: 'Aperçu',
            changed:
                'Vous avez modifié les réglages. Relancez l’aperçu pour voir leur effet.',
            empty: 'Aucune campagne marketing pour les essayer pour l’instant.',
            wouldStop: 'Aurait été arrêtée',
            wouldWarn: 'Aurait seulement averti',
            wouldNot: 'N’aurait pas été arrêtée',
            stopAt: 'Après {attempts} personnes, {date}',
            peaks: 'Part la plus élevée à un moment donné : {deferred} reportés, {optOut} désinscrits',
            real: 'Réellement arrêtée {count} fois|Réellement arrêtée {count} fois',
            partial:
                'Seules les 200 000 premières personnes ont été vérifiées.',
        },
    },
};

export default analytics;

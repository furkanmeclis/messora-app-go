import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Modèles',
    description:
        'Les modèles de message approuvés par Meta peuvent être envoyés hors de la fenêtre de 24 heures et dans les campagnes.',
    loading: 'Chargement',
    syncFromMeta: 'Synchroniser depuis Meta',
    synced: 'Synchronisé : {count} modèle.|Synchronisé : {count} modèles.',
    statuses: {
        APPROVED: 'Approuvé',
        PENDING: 'En attente',
        REJECTED: 'Refusé',
        PAUSED: 'En pause',
        DISABLED: 'Désactivé',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilitaire',
        AUTHENTICATION: 'Authentification',
    },
    defaults: {
        title: 'Nouveaux modèles',
        description:
            'L’éditeur de modèles pré-remplit ces valeurs pour chaque nouveau modèle ; elles restent modifiables dans l’éditeur. Les modèles existants ne sont pas concernés.',
        language: 'Langue',
        category: 'Catégorie',
        categoryHint:
            'Les modèles d’authentification ont leur propre type dans l’éditeur.',
        footer: 'Pied de page (facultatif)',
        footerHint:
            'Une ligne sous le message, 60 caractères au maximum, sans variables. Laissez vide pour ne pas en avoir.',
        footerPlaceholder: 'Répondez STOP pour vous désabonner',
        saved: 'Valeurs par défaut des modèles enregistrées.',
        openBuilder: 'Créer un modèle',
    },
    filters: {
        account: 'Compte',
        allAccounts: 'Tous les comptes',
        status: 'Statut',
        allStatuses: 'Tous les statuts',
        clear: 'Effacer les filtres',
    },
    rejections: {
        ABUSIVE_CONTENT: 'le contenu a été jugé abusif ou trompeur',
        INCORRECT_CATEGORY: 'la catégorie ne correspond pas au contenu',
        INVALID_FORMAT:
            'le format ne respecte pas une règle. Causes fréquentes : le texte commence ou se termine par une variable, deux variables se suivent, un texte court contient trop de variables ou les variables ne sont pas numérotées dans l’ordre',
        PROMOTIONAL:
            'le contenu est promotionnel ; utilisez la catégorie Marketing',
        SCAM: 'le contenu ressemble à une arnaque',
        TAG_CONTENT_MISMATCH:
            'la langue ou la catégorie ne correspond pas au contenu',
    },
    list: {
        search: 'Rechercher des modèles',
        category: 'Catégorie',
        allCategories: 'Toutes les catégories',
        language: 'Langue',
        allLanguages: 'Toutes les langues',
        headerType: 'En-tête',
        allHeaders: 'Tout en-tête',
        mediaHeader: 'Image, vidéo ou document',
        count: '{count} modèle|{count} modèles',
        useInCampaign: 'Utiliser dans une campagne',
        details: 'Détails',
        status: 'Statut',
        parameterFormat: 'Variables',
        qualityLabel: 'Qualité',
        syncedLabel: 'Synchronisé',
        variables: 'Variables et exemples',
        label: 'Modèles',
        emptyFiltered: 'Aucun modèle ne correspond à ces filtres',
        empty: 'Aucun modèle pour le moment',
        emptyFilteredHint: 'Essayez un autre compte ou statut.',
        emptyHint:
            'Créez un modèle ici ou synchronisez le compte pour importer ceux créés dans Meta Business Suite.',
        emptyNoAccounts:
            'Les modèles apparaissent dès qu’un compte WhatsApp est connecté dans Canaux.',
        positional: 'numérotées',
        named: 'nommées',
        rejected: 'Refusé : {reason}',
        synced: 'Synchronisé {time}',
        quality: ' · qualité {score}',
        qualities: {
            HIGH: 'élevée',
            MEDIUM: 'moyenne',
            LOW: 'faible',
            GREEN: 'verte',
            YELLOW: 'jaune',
            RED: 'rouge',
        },
        copy: 'Corriger et soumettre à nouveau',
        startFrom: 'Utiliser comme point de départ',
    },
    delete: {
        label: 'Supprimer {name} ({language})',
        title: 'Supprimer {name} ({language}) ?',
        description:
            'Cette version linguistique est également supprimée chez Meta. Les campagnes qui l’utilisent ne peuvent plus démarrer, et Meta ne permet pas de réutiliser le nom pendant 30 jours.',
        done: 'Modèle supprimé.',
    },
    preview: {
        title: 'Aperçu',
        header: 'En-tête {format}',
        formats: {
            IMAGE: 'image',
            VIDEO: 'vidéo',
            DOCUMENT: 'document',
            LOCATION: 'position',
        },
        noBody: 'Pas de corps de texte',
        copyCode: 'Copier le code',
        autofill: 'Remplissage auto',
        callNow: 'Appeler',
        seeAll: 'Voir toutes les options',
        otpBody: 'est votre code de vérification.',
        otpSecurity: 'Pour votre sécurité, ne communiquez pas ce code.',
        otpExpiry: 'Ce code expire dans {minutes} minutes.',
        offerHeading: 'Offre à durée limitée',
        offerEndsIn: 'L’offre se termine dans {time}',
        offerEndsSample: 'L’offre se termine dans … (défini à l’envoi)',
        offerEnded: 'Offre terminée',
        daysHours: '{days} j {hours} h',
        hoursMinutes: '{hours} h {minutes} min',
        minutes: '{minutes} min',
        buttonTypes: {
            QUICK_REPLY: 'quick_reply',
            URL: 'url',
            PHONE_NUMBER: 'phone_number',
            COPY_CODE: 'copy_code',
            OTP: 'otp',
        },
    },
    create: {
        headerKinds: {
            NONE: 'Aucun',
            TEXT: 'Texte',
            IMAGE: 'Image',
            VIDEO: 'Vidéo',
            DOCUMENT: 'Document',
        },
        sampleHint:
            'Un fichier d’exemple pour la vérification de Meta (JPEG/PNG, MP4 ou PDF).',
        sampleUploaded: 'Exemple importé : {name}',
        open: 'Nouveau modèle',
        title: 'Nouveau modèle',
        description:
            'Soumis à Meta pour vérification ; il peut être envoyé une fois approuvé.',
        account: 'Compte',
        chooseAccount: 'Choisir un compte',
        name: 'Nom',
        nameHint:
            'Lettres minuscules (a–z), chiffres et tirets bas ; les autres lettres sont converties pendant la saisie.',
        namePlaceholder: 'order_update',
        language: 'Langue',
        category: 'Catégorie',
        variables: 'Variables',
        numbered: 'Numérotées : {example}',
        namedFormat: 'Nommées : {example}',
        header: 'Texte d’en-tête (facultatif)',
        body: 'Corps',
        bodyPlaceholderNamed:
            'Bonjour {{first_name}}, votre commande {{order_id}} a été expédiée.',
        bodyPlaceholderPositional:
            'Bonjour {{1}}, votre commande {{2}} a été expédiée.',
        bodyHintNamed: 'Insérez les variables sous la forme {{name}}.',
        bodyHintPositional:
            'Insérez les variables sous la forme {{1}}, {{2}} … dans l’ordre.',
        examples: 'Valeurs d’exemple',
        examplesHint:
            'Meta vérifie le modèle avec ces valeurs. Vous choisissez ce que reçoit le client à l’envoi.',
        exampleHeader: 'En-tête {variable}',
        exampleBody: 'Corps {variable}',
        footer: 'Pied de page (facultatif)',
        footerPlaceholder: 'Répondez STOP pour vous désabonner',
        buttons: 'Boutons (facultatif)',
        buttonType: 'Type du bouton {n}',
        buttonTypes: {
            QUICK_REPLY: 'Réponse rapide',
            URL: 'Site web',
            PHONE_NUMBER: 'Appel',
        },
        buttonText: 'Texte du bouton {n}',
        buttonTextPlaceholder: 'Texte du bouton',
        removeButton: 'Retirer le bouton {n}',
        buttonAddress: 'Adresse du bouton {n}',
        buttonPhone: 'Numéro de téléphone du bouton {n}',
        buttonExample: 'Adresse d’exemple du bouton {n}',
        addButton: 'Ajouter un bouton',
        submit: 'Soumettre pour vérification',
        submitted: 'Modèle soumis pour vérification.',
    },
    builder: {
        description:
            'Construisez le modèle étape par étape ; l’aperçu l’affiche tel que WhatsApp le montrera. Les limites de Meta sont vérifiées pendant la saisie.',
        fix: 'Certains champs nécessitent votre attention.',
        departmentsHint: 'Quels services peuvent utiliser ce modèle ?',
        departmentsNone:
            'Sans choix, seuls les propriétaires et administrateurs voient le modèle.',
        departmentsLater:
            'Les services n’ont pas été enregistrés : ouvrez le modèle et choisissez-les.',
        basics: 'Type, catégorie et langue',
        basicsHint: 'Le type détermine les composants et boutons disponibles.',
        kind: 'Type de modèle',
        kinds: {
            standard: 'Standard',
            carousel: 'Carrousel',
            lto: 'Offre à durée limitée',
            authentication: 'Mot de passe à usage unique',
        },
        kindHints: {
            standard: 'En-tête, corps, pied de page et jusqu’à 10 boutons.',
            carousel:
                'Marketing : un message et 2 à 10 cartes à faire défiler.',
            lto: 'Marketing : compte à rebours jusqu’à la fin de l’offre et un coupon.',
            authentication:
                'Codes de vérification avec un bouton de copie ou de remplissage automatique.',
        },
        marketingOnly: 'Ce type est réservé aux modèles marketing.',
        authOnly:
            'Les modèles de mot de passe à usage unique sont des modèles d’authentification.',
        header: 'En-tête',
        headerHint:
            'Facultatif : texte, image, vidéo, document ou carte de localisation.',
        ltoHeaderHint:
            'Facultatif : une image ou une vidéo (pas d’en-tête texte).',
        headerKinds: {
            NONE: 'Aucun',
            TEXT: 'Texte',
            IMAGE: 'Image',
            VIDEO: 'Vidéo',
            DOCUMENT: 'Document',
            LOCATION: 'Position',
        },
        headerText: 'Texte d’en-tête',
        headerTextHint: 'Jusqu’à 60 caractères et une variable.',
        sample: 'Fichier d’exemple',
        locationHint:
            'Le lieu est choisi à l’envoi (latitude, longitude, nom, adresse) ; WhatsApp l’affiche sous forme de carte.',
        body: 'Corps du message',
        addVariable: 'Ajouter une variable',
        ltoText: 'Texte de l’offre',
        ltoTextHint:
            'Affiché au-dessus du compte à rebours, jusqu’à 16 caractères.',
        ltoTextPlaceholder: 'Offre limitée !',
        ltoExpiration: 'Afficher le compte à rebours',
        footer: 'Pied de page',
        footerHint: 'Petit texte facultatif sous le message, sans variables.',
        buttons: 'Boutons',
        buttonsHint:
            '{count} sur {max}. Seuls les types autorisés par cette catégorie sont proposés.',
        buttonTypes: {
            QUICK_REPLY: 'Réponse rapide',
            URL: 'Site web',
            PHONE_NUMBER: 'Appeler un numéro',
            COPY_CODE: 'Copier le code',
            VOICE_CALL: 'Appel WhatsApp',
            FLOW: 'Flow',
        },
        buttonN: 'Bouton {n} · {type}',
        valueLabels: {
            URL: 'Adresse',
            PHONE_NUMBER: 'Numéro de téléphone',
            COPY_CODE: 'Code d’exemple',
            FLOW: 'ID ou nom du Flow',
        },
        urlHint:
            'Une variable au maximum, tout à la fin : https://shop.example/{{1}}',
        flowHint:
            'Un Flow existant et publié ; les nombres sont utilisés comme ID du Flow.',
        flowAction: 'Au toucher',
        flowActions: {
            navigate: 'Ouvrir l’écran',
            data_exchange: 'Échange de données',
        },
        quickReplyGroup:
            'Les réponses rapides restent groupées, avant ou après les autres boutons.',
        ltoButtons: 'Coupon et lien',
        ltoButtonsHint:
            'Une offre à durée limitée comporte un bouton facultatif de copie de code et un bouton de site web.',
        couponExample: 'Coupon d’exemple',
        couponHint:
            'Le vrai code est défini à l’envoi (une offre le renseigne), jusqu’à 15 caractères.',
        urlText: 'Texte du bouton',
        url: 'Adresse',
        urlExample: 'Exemple d’adresse complète',
        ltoNote:
            'L’heure de fin ne fait pas partie du modèle : elle est envoyée avec chaque message (une offre liée la renseigne). WhatsApp Web et l’application de bureau n’affichent pas l’offre.',
        cards: 'Cartes',
        cardsHint:
            '{count} cartes sur {max} (au moins 2). Toutes les cartes ont la même structure.',
        cardHeader: 'Média de la carte',
        cardBody: 'Les cartes ont du texte',
        cardBodyText: 'Texte de la carte',
        cardButtons: 'Boutons de la carte (jusqu’à 2)',
        identical:
            'Meta exige des cartes identiques : la structure s’applique à toutes, les textes et adresses peuvent varier.',
        removeCard: 'Retirer la carte {n}',
        addCard: 'Ajouter une carte',
        urlSuffixExample: 'Exemple de la variable',
        otp: 'Mot de passe à usage unique',
        otpHint:
            'Meta rédige le message (« <code> est votre code de vérification. ») dans la langue du modèle ; vous choisissez le bouton.',
        otpType: 'Bouton',
        otpTypes: {
            COPY_CODE: 'Copier le code',
            ONE_TAP: 'Remplissage auto en un geste',
            ZERO_TAP: 'Sans geste',
        },
        otpTypeHints: {
            COPY_CODE: 'Fonctionne partout : l’utilisateur copie le code.',
            ONE_TAP:
                'Android : insère le code dans votre application ; les autres appareils reçoivent un bouton de copie.',
            ZERO_TAP:
                'Android : le code parvient à votre application sans aucun geste ; nécessite votre application et les conditions de Meta.',
        },
        otpSecurity: 'Ajouter la recommandation de sécurité',
        otpExpiry: 'Le code expire après (minutes)',
        otpExpiryHint: '1–90 ; affiché sous le message.',
        otpButtonText: 'Texte du bouton de copie (facultatif)',
        otpAutofill: 'Texte du bouton de remplissage auto (facultatif)',
        otpPackage: 'Nom du package Android',
        otpHash: 'Hash de signature de l’application',
        otpHashHint: '11 caractères.',
        otpTerms:
            'J’accepte les conditions « sans geste » de Meta (le code de l’utilisateur est transmis automatiquement à l’application).',
        previewNote: 'Des valeurs d’exemple remplacent les variables.',
        ltoPreviewNote:
            'Le compte à rebours affiche une fin d’exemple ; chaque message transporte la vraie.',
        copied: 'Ceci est une copie du modèle refusé « {name} ». Corrigez ce que Meta a refusé et soumettez-la sous le nouveau nom ; l’ancien modèle reste inchangé. Les images, vidéos ou documents d’exemple sont à choisir de nouveau.',
        variableHint:
            'Que représente la variable ? Elle reçoit ici un exemple pour la vérification de Meta ; vous choisissez la vraie valeur à l’envoi du modèle.',
        variableKinds: {
            customer_name: 'Nom du client',
            order_number: 'Numéro de commande',
            date: 'Date',
            amount: 'Montant',
            other: 'Autre chose',
        },
        variableSamples: {
            customer_name: 'Anna',
            order_number: '48213',
            date: '25 mars',
            amount: '120 €',
        },
    },
    validation: {
        variableStart:
            'Le texte ne peut pas commencer par une variable, Meta le refuse : écrivez quelques mots avant {variable}, par exemple « Bonjour ».',
        variableEnd:
            'Le texte ne peut pas se terminer par une variable, Meta le refuse : ajoutez quelques mots ou un point après {variable}.',
        variablesTogether:
            '{first} et {second} se suivent directement, ce que Meta peut refuser : écrivez du texte entre les deux.',
        tooManyVariables:
            'Le texte est trop court pour {count} variables ; Meta le refuse. Allongez le texte ou utilisez moins de variables.',
        nameTaken:
            'Un modèle portant ce nom existe déjà dans cette langue. Choisissez un autre nom.',
        unchanged:
            'Seul le nom a changé ; Meta refuserait de nouveau le même texte. Corrigez d’abord ce qui a été refusé.',
        headerText: 'Saisissez le texte d’en-tête.',
        headerSample: 'Importez un fichier d’exemple pour l’en-tête.',
        sampleUploading: 'Attendez la fin de l’envoi du fichier d’exemple.',
        chooseAccount: 'Choisissez un compte.',
        name: 'Utilisez des lettres minuscules (a–z), des chiffres et des tirets bas.',
        language: 'Choisissez une langue.',
        bodyRequired: 'Le corps du texte est obligatoire.',
        max1024: '1024 caractères au maximum.',
        max60: '60 caractères au maximum.',
        headerOneVariable: 'Un en-tête peut contenir une variable.',
        footerNoVariables: 'Le pied de page ne peut pas contenir de variables.',
        exampleRequired: 'Meta a besoin d’une valeur d’exemple.',
        buttonTextRequired: 'Le texte du bouton est obligatoire.',
        https: 'Une adresse https://.',
        urlVariable: 'Un seul {{1}}, à la fin de l’adresse.',
        urlExample: 'Adresse d’exemple complète.',
        phone: 'Numéro de téléphone au format international.',
        max: '{max} caractères au maximum.',
        tooManyButtons: '10 boutons au maximum.',
        quickReplyGroup:
            'Gardez les réponses rapides groupées, avant ou après les autres boutons.',
        couponRequired: 'Indiquez un code d’exemple.',
        flowRequired: 'Indiquez le Flow (ID ou nom).',
        ltoText: 'Saisissez le texte de l’offre.',
        cardCount: 'Un carrousel comporte de 2 à 10 cartes.',
        cardSample: 'Importez un fichier d’exemple pour la carte.',
        otpExpiry: 'Entre 1 et 90 minutes.',
        package: 'Un nom de package Android comme com.example.app.',
        signature: '11 caractères : lettres, chiffres, + / =.',
        zeroTapTerms:
            'Le mode sans geste nécessite l’acceptation des conditions de Meta.',
        positionalNumbers:
            'Les variables positionnelles sont des nombres : utilisez {{1}}, {{2}} … au lieu de {variable}.',
        positionalOrder:
            'Numérotez les variables dans l’ordre sans trou : {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Les variables nommées utilisent des lettres minuscules, des chiffres et des tirets bas : {variable} n’est pas autorisé.',
    },
    fee: {
        label: 'Frais Meta estimés :',
        free: 'aucuns pour le moment',
        unknown: 'inconnus',
        hint: 'Meta les facture à votre compte WhatsApp ; ils ne font pas partie de votre forfait Messora.',
        reasons: {
            no_country:
                'Sans numéro de téléphone, le pays, et donc le prix, ne peuvent pas être déterminés.',
            no_currency:
                'Meta n’a pas encore communiqué la devise de votre compte WhatsApp.',
            no_rate:
                'Il n’y a pas encore de prix pour ce pays et cette catégorie de message. Meta peut tout de même facturer des frais.',
        },
    },
    sort: {
        label: 'Tri',
        newest: 'Plus récents',
        used: 'Dernière utilisation',
        name: 'Par nom',
    },
    picker: {
        title: 'Choisir un modèle',
        description:
            'Recherchez, déplacez-vous avec les flèches et choisissez avec Entrée.',
        use: 'Utiliser ce modèle',
        chosen: 'Choisi',
        lastUsed: 'Dernière utilisation : {date}',
        neverUsed: 'Pas encore utilisé',
    },
    search: {
        foundIn: 'Trouvé aussi dans : {parts}',
        parts: {
            moreButtons: 'ses autres boutons',
            link: 'le lien d’un bouton',
            phone: 'le numéro d’un bouton',
            cards: 'ses cartes',
        },
    },
    buttonAutomations: {
        title: 'Automatisations des boutons',
        hint: 'L’automatisation qui s’exécute quand un client touche le bouton dans un message de campagne. Elle ne lance rien d’elle-même : au démarrage de chaque campagne, on vous demande s’il faut les exécuter.',
        none: 'Aucune automatisation',
        choose: 'Automatisation du bouton « {button} »',
        off: '{name} (désactivée)',
        remove: 'Retirer l’attribution',
        saved: 'Automatisation du bouton enregistrée.',
        state: {
            inactive:
                'Cette automatisation est désactivée. Un appui ne la lancera qu’une fois activée.',
            deleted:
                '« {name} » a été supprimée. Un appui sur le bouton ne lance rien.',
            button_missing:
                'Le modèle n’a plus ce bouton ; l’attribution est sans effet.',
        },
    },
    tags: {
        label: 'Étiquettes',
        filter: 'Étiquette',
        all: 'Toutes les étiquettes',
        none: 'Aucune étiquette pour l’instant.',
        manage: 'Gérer les étiquettes',
        edit: 'Modifier les étiquettes',
        hint: 'Vos propres étiquettes pour les modèles. Elles restent dans Messora et ne vont jamais chez Meta. Une étiquette vaut pour toutes les langues d’un modèle.',
        new: 'Nouvelle étiquette',
        editNamed: 'Modifier {name}',
        deleteNamed: 'Supprimer {name}',
        deleteTitle: 'Supprimer l’étiquette {name} ?',
        deleteText:
            'Elle est retirée de tous les modèles. Les modèles restent.',
        used: '1 modèle|{count} modèles',
        saved: 'Étiquette enregistrée.',
        deleted: 'Étiquette supprimée.',
        templateSaved: 'Étiquettes du modèle enregistrées.',
    },
    detail: {
        fullPage: 'Ouvrir en pleine page',
        back: 'Tous les modèles',
        account: 'Compte WhatsApp',
        submittedBy: 'Envoyé par',
        submittedAt: 'Envoyé le',
        metaUpdated: 'Dernière modification chez Meta',
        since: 'depuis le {time}',
        statusHints: {
            APPROVED: 'Il peut être envoyé.',
            PENDING:
                'Meta l’examine, ce qui peut prendre jusqu’à 24 heures. Il ne peut pas être envoyé pendant ce temps.',
            REJECTED: 'Meta l’a refusé, il ne peut donc pas être envoyé.',
            PAUSED: 'Meta l’a mis en pause parce que trop de personnes l’ont signalé, bloqué ou ignoré. Il ne peut pas être envoyé avant la fin de la pause.',
            DISABLED: 'Meta l’a désactivé. Il ne peut plus être envoyé.',
        },
        pauses: {
            FIRST_PAUSE:
                'Première pause : elle se termine d’elle-même après 3 heures.',
            SECOND_PAUSE:
                'Deuxième pause : elle se termine d’elle-même après 6 heures. La prochaine fois, Meta désactive le modèle.',
            RATE_LIMITING_PAUSE:
                'Pour l’instant, Meta limite la fréquence de ses envois.',
        },
        disableAt: 'Meta le désactive le {time}.',
        metaSays: 'Meta indique : {text}',
        recommends: 'Meta recommande : {text}',
        qualityHints: {
            GREEN: 'Peu de personnes le signalent ou le bloquent.',
            YELLOW: 'Certaines personnes le signalent ou le bloquent. Envoyez-le moins souvent, et seulement à celles qui l’attendent.',
            RED: 'Beaucoup de personnes le signalent ou le bloquent. Meta peut le mettre en pause : changez le texte ou envoyez-le à moins de monde.',
        },
        qualityReasons: 'Raisons données par Meta : {reasons}',
        categoryChanged:
            'Meta a changé la catégorie de {from} à {to}. Le prix de chaque message change avec elle.',
        categoryAnnounced:
            'Meta changera la catégorie de {from} à {to} le {time}. Le prix de chaque message change avec elle.',
        categoryAnnouncedSoon:
            'Meta changera la catégorie de {from} à {to}. Le prix de chaque message change avec elle.',
        marketingPrice:
            'Les messages marketing coûtent en général plus que les messages utilitaires, et Meta limite le nombre qu’une personne en reçoit.',
        figures: 'Chiffres',
        figuresHint:
            'Messages envoyés depuis Messora avec ce modèle pendant la période choisie.',
        period: 'Période',
        days: 'Dernier jour|{count} derniers jours',
        custom: 'Choisir des dates',
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        replied: 'Avec réponse',
        failed: 'Échoués',
        usage: 'Où il est utilisé',
        campaigns: 'Campagnes',
        automations: 'Automatisations',
        offers: 'Offres',
        active: 'activée',
        inactive: 'désactivée',
        unused: 'Aucune campagne, automatisation ou offre ne l’utilise.',
        more: 'et {count} de plus',
        customerMessages:
            'Il est aussi prévu pour les messages aux clients de vos clients.',
        history: 'Historique',
        noHistory: 'Rien d’enregistré pour l’instant.',
        by: 'par {name}',
        events: {
            submitted: 'Envoyé pour examen',
            status: 'Statut : {from} → {to}',
            statusTo: 'Statut : {to}',
            quality: 'Qualité : {from} → {to}',
            qualityTo: 'Qualité : {to}',
            category: 'Catégorie : {from} → {to}',
            announced: 'Changement de catégorie annoncé : {from} → {to}',
            announcedAt:
                'Changement de catégorie annoncé : {from} → {to} le {time}',
            edited: 'Modifié',
            editedParts: 'Modifié : {parts}',
            other: 'Changé',
        },
        parts: {
            header: 'en-tête',
            body: 'texte',
            footer: 'pied de page',
            buttons: 'boutons',
            category: 'catégorie',
            other: 'autres parties',
        },
    },
    edit: {
        action: 'Modifier',
        title: 'Modifier le modèle',
        description:
            'Votre version remplace tout le modèle chez Meta. Le nom et la langue ne peuvent pas être changés.',
        left: 'Modifications restantes : {day} en 24 heures, {month} en 30 jours.',
        next: 'La prochaine modification sera possible le {time}.',
        blocked: {
            status: 'Seuls les modèles approuvés, refusés ou en pause peuvent être modifiés.',
            campaign:
                'Une campagne planifiée, en cours ou en pause utilise ce modèle : {names}. Modifiez-le une fois la campagne terminée ou annulée.',
            limit: 'Meta permet de modifier un modèle approuvé une fois en 24 heures et 10 fois en 30 jours.',
        },
        unsupported:
            'Ce modèle a des parties que Messora ne sait pas modifier. Modifiez-le dans WhatsApp Manager de Meta pour ne pas les perdre.',
        review: 'Meta peut examiner le modèle de nouveau. Il ne peut pas être envoyé avant son approbation.',
        usedBy: 'Il est utilisé ici : {names}.',
        variablesChanged:
            'Vous avez changé les variables. Vérifiez ensuite tout ce qui utilise le modèle, sinon ses messages échoueront.',
        categoryLocked:
            'Meta ne permet pas de changer la catégorie d’un modèle approuvé.',
        currentFile: 'fichier actuel',
        save: 'Enregistrer et envoyer pour examen',
        confirm: 'Envoyer cette modification à Meta ?',
        done: 'La modification a été envoyée à Meta.',
        unchanged: 'Vous n’avez encore rien changé.',
        sendAsNew: 'Soumettre comme nouveau modèle',
        carried:
            'Voici ce que vous avez saisi pour le modèle « {name} », sous un nouveau nom. Vérifiez avant de soumettre ; l’ancien modèle reste inchangé. Les images, vidéos ou documents d’exemple du modèle sont à choisir de nouveau.',
    },
};
export default templates;

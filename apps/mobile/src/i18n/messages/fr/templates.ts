import type { Messages } from '../en';
const templates: Messages['templates'] = {
    title: 'Modèles',
    search: 'Rechercher par nom ou langue',
    new: 'Nouveau modèle',
    filters: 'Filtres',
    allStatuses: 'Tous les statuts',
    allCategories: 'Toutes les catégories',
    allAccounts: 'Tous les comptes',
    count: '{count} modèle|{count} modèles',
    emptyTitle: 'Aucun modèle pour l’instant',
    emptyBody:
        'Créez-en un ici ou dans le panneau web ; Meta l’examine d’abord.',
    emptyFiltered: 'Aucun modèle ne correspond à ces filtres.',
    select: 'Sélectionnez un modèle pour le voir.',
    statuses: {
        APPROVED: 'Approuvé',
        PENDING: 'En attente',
        REJECTED: 'Refusé',
        PAUSED: 'En pause',
        DISABLED: 'Désactivé',
        DRAFT: 'Brouillon',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilitaire',
        AUTHENTICATION: 'Authentification',
    },
    quality: {
        GREEN: 'Qualité élevée',
        YELLOW: 'Qualité moyenne',
        RED: 'Qualité faible',
        UNKNOWN: 'Qualité pas encore évaluée',
    },
    detail: {
        account: 'Compte',
        language: 'Langue',
        category: 'Catégorie',
        quality: 'Qualité',
        format: 'Variables',
        preview: 'Aperçu',
        synced: 'Synchronisé {time}',
        noEdit: 'Meta ne permet pas de modifier un modèle soumis. Créez-en plutôt un nouveau.',
        copy: 'Utiliser comme point de départ',
        facts: 'Détails',
        actions: 'Actions',
        metaReason: 'Code de Meta : {code}',
        previewHint: 'Les variables affichent les exemples fournis à Meta.',
    },
    delete: {
        action: 'Supprimer le modèle',
        title: 'Supprimer {name} ?',
        body: 'Le modèle est supprimé chez Meta dans toutes les langues. Les campagnes qui l’utilisent ne pourront plus l’envoyer.',
        done: 'Modèle supprimé',
    },
    drafts: {
        title: 'Brouillons',
        open: 'Ouvrir le brouillon',
        delete: 'Supprimer le brouillon',
        deleted: 'Brouillon supprimé',
        saved: 'Brouillon enregistré',
        save: 'Enregistrer le brouillon',
        unsupported:
            'Ce brouillon contient des éléments que l’app ne peut pas modifier (carrousel, offre, localisation ou Flow). Ouvrez-le dans le panneau web.',
        updated: 'Modifié {time}',
    },
    builder: {
        title: 'Nouveau modèle',
        readOnly:
            'L’espace de travail est en lecture seule : les modèles ne peuvent pas être soumis pour le moment.',
        noAccounts: 'Connectez d’abord un compte WhatsApp dans le panneau web.',
        scope: 'Modèles standard. Les carrousels, offres à durée limitée et modèles d’authentification se créent dans le panneau web.',
        account: 'Compte WhatsApp',
        name: 'Nom',
        nameHint: 'Seuls votre équipe et Meta le voient.',
        languageHint:
            'Le texte doit être dans cette langue, sinon Meta le refuse.',
        format: 'Écriture des variables',
        positional: 'Numérotées {{1}}',
        named: 'Nommées {{name}}',
        headerKinds: {
            NONE: 'Aucun',
            TEXT: 'Texte',
            IMAGE: 'Image',
            VIDEO: 'Vidéo',
            DOCUMENT: 'Document',
        },
        headerText: 'Texte d’en-tête',
        headerFile: 'Fichier d’exemple',
        headerFileHint:
            'Meta examine le modèle avec ce fichier. Chaque envoi peut en utiliser un autre.',
        pickFile: 'Choisir dans la bibliothèque',
        changeFile: 'Changer de fichier',
        preparingFile: 'Préparation du fichier pour Meta…',
        chooseAccountFirst: 'Choisissez d’abord le compte.',
        body: 'Corps',
        bodyHint:
            '*gras*, _italique_ et ~barré~ fonctionnent comme dans WhatsApp.',
        examples: 'Valeurs d’exemple',
        examplesHint:
            'Meta examine le message avec ces valeurs. Utilisez des valeurs fictives, pas celles d’un vrai client.',
        example: 'Exemple pour {name}',
        footer: 'Pied de page',
        footerHint:
            'Une petite ligne grise, sans variable. Idéale pour indiquer comment se désinscrire.',
        buttonTypes: {
            QUICK_REPLY: 'Réponse rapide',
            URL: 'Lien',
            PHONE_NUMBER: 'Appeler',
            COPY_CODE: 'Copier le code',
        },
        buttonText: 'Texte du bouton',
        url: 'Adresse',
        urlHint: 'https://… ; {{1}} à la fin la personnalise.',
        urlExample: 'Adresse d’exemple',
        phone: 'Numéro de téléphone',
        code: 'Code d’exemple',
        preview: 'Aperçu',
        submit: 'Soumettre pour examen',
        submitShort: 'Soumettre',
        savedAs: 'Enregistré sous {name}',
        submitted: 'Soumis. Meta l’examine généralement en quelques minutes.',
        steps: {
            purpose: 'Objectif',
            message: 'Message',
            frame: 'En-tête et pied de page',
            buttons: 'Boutons',
            review: 'Vérifier et soumettre',
        },
        stepHints: {
            purpose:
                'Indiquez à quoi sert le message. Meta l’examine sur cette base.',
            message:
                'Rédigez le texte et insérez ce qui change d’une personne à l’autre.',
            frame: 'Facultatif : un élément accrocheur en haut et une petite ligne à la fin.',
            buttons: 'Facultatif : ce que l’on peut faire d’un seul geste.',
            review: 'Un dernier regard avant l’examen de Meta.',
        },
        categoryTitle: 'À quoi sert-il ?',
        categoryHints: {
            MARKETING:
                'Offres, actualités, invitations, tout ce qui est promotionnel',
            UTILITY:
                'Au sujet d’une action du client : commande, rendez-vous, paiement',
        },
        categoryRule:
            'Meta vérifie la catégorie. Un message qui fait aussi de la promotion relève du marketing, et Meta peut la modifier.',
        languageTitle: 'Choisir la langue',
        languageOf: 'Langue du message',
        bodyPlaceholder: 'Bonjour, votre commande est en route.',
        personal: 'Insérer une donnée variable',
        personalHint:
            'Inséré à l’emplacement du curseur. Son contenu se choisit à l’envoi.',
        variables: {
            name: 'Nom du client',
            order: 'Numéro de commande',
            date: 'Date',
            amount: 'Montant',
            other: 'Autre chose',
            nameExample: 'Camille',
            orderExample: '10482',
            dateExample: '12 mars',
            amountExample: '49,90 €',
        },
        formatHint: 'N’a d’importance que pour l’envoi via l’API.',
        advice: {
            edge: 'Meta refuse souvent un texte qui commence ou finit par une variable. Ajoutez un mot avant ou après.',
            adjacent:
                'Deux variables se suivent. Meta le refuse souvent : ajoutez des mots entre elles.',
            many: 'Beaucoup de variables pour si peu de texte. Meta peut refuser : étoffez le texte.',
            shortLink:
                'Les liens raccourcis et wa.me sont souvent refusés. Utilisez votre propre adresse.',
        },
        headerTitle: 'En haut',
        headerHints: {
            NONE: 'Seulement le texte',
            TEXT: 'Une ligne en gras au-dessus du texte',
            IMAGE: 'Une image du produit ou de l’offre',
            VIDEO: 'Un court clip lu dans la discussion',
            DOCUMENT: 'Un PDF, p. ex. une facture ou un catalogue',
        },
        addButtonTitle: 'Ajouter un bouton',
        buttonHints: {
            QUICK_REPLY: 'Répond d’un geste ; vous le voyez dans la discussion',
            URL: 'Ouvre une page',
            PHONE_NUMBER: 'Appelle un numéro',
            COPY_CODE: 'Copie un code promo',
        },
        buttonsRule:
            'Jusqu’à 10 boutons : deux liens, un appel, un code. Les réponses rapides restent groupées.',
        removeThisButton: 'Supprimer ce bouton',
        noButtons: 'Aucun bouton',
        previewEmpty: 'Votre texte apparaît ici au fil de la saisie.',
        check: 'Tout y est ?',
        fixThis: 'Il manque quelque chose ici. Touchez pour corriger.',
        afterTitle: 'Meta examine chaque modèle',
        afterBody:
            'Cela prend souvent quelques minutes, un jour au plus. D’ici là, il ne peut pas être envoyé. En cas de refus, la raison figure dans le modèle.',
        notSubmitted: 'Le modèle n’a pas été soumis',
    },
    validation: {
        headerText: 'Saisissez le texte d’en-tête.',
        headerSample: 'Choisissez un fichier d’exemple pour l’en-tête.',
        chooseAccount: 'Choisissez un compte.',
        name: 'Donnez-lui un nom avec des lettres ou des chiffres.',
        language: 'Choisissez la langue.',
        bodyRequired: 'Le corps du message est obligatoire.',
        headerOneVariable: 'Un en-tête peut contenir une seule variable.',
        footerNoVariables: 'Le pied de page ne peut pas contenir de variables.',
        exampleRequired: 'Meta exige une valeur d’exemple.',
        buttonTextRequired: 'Le texte du bouton est obligatoire.',
        https: 'Une adresse https://.',
        urlVariable: 'Un seul {{1}}, à la fin de l’adresse.',
        urlExample: 'Adresse d’exemple complète.',
        phone: 'Numéro de téléphone au format international.',
        max: '{max} caractères maximum.',
        tooManyButtons: '10 boutons maximum.',
        quickReplyGroup:
            'Regroupez les réponses rapides, avant ou après les autres boutons.',
        couponRequired: 'Indiquez un code d’exemple.',
        positionalNumbers:
            'Les variables positionnelles sont des nombres : utilisez {{1}}, {{2}} … au lieu de {variable}.',
        positionalOrder:
            'Numérotez les variables dans l’ordre, sans trou : {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Les variables nommées utilisent des lettres minuscules, des chiffres et des tirets bas : {variable} n’est pas autorisé.',
    },
    allLanguages: 'Toutes les langues',
    card: {
        offer: 'Offre à durée limitée',
        carousel: '{count} carte|{count} cartes',
    },
    picker: {
        title: 'Choisir un modèle',
        searchPlaceholder: 'Nom, texte ou langue',
        recent: 'Utilisés récemment',
        all: 'Tous les modèles',
        more: 'Afficher {count} de plus',
        use: 'Utiliser ce modèle',
        change: 'Choisir un autre modèle',
        emptyBody:
            'Seuls les modèles approuvés par Meta peuvent être envoyés. Créez-en un dans Modèles.',
        pending:
            'Meta l’examine encore. Il pourra être envoyé une fois approuvé.',
        notApproved: 'Meta n’autorise pas son envoi pour le moment.',
    },
    rejections: {
        ABUSIVE_CONTENT:
            'Meta a jugé le contenu abusif ou trompeur. Reformulez-le de façon neutre, sans menaces ni fausses promesses.',
        INCORRECT_CATEGORY:
            'La catégorie ne correspond pas au contenu. Les offres et nouveautés relèvent du marketing ; les messages sur une commande ou un rendez-vous, de l’utilitaire.',
        INVALID_FORMAT:
            'Le format n’est pas valide. Vérifiez les variables, les caractères spéciaux et les sauts de ligne.',
        PROMOTIONAL:
            'Le contenu est promotionnel. Recréez le modèle dans la catégorie Marketing.',
        SCAM: 'Le contenu ressemble à une arnaque. Nommez votre entreprise et ne demandez ni mot de passe, ni code, ni données de carte.',
        TAG_CONTENT_MISMATCH:
            'La langue ou la catégorie ne correspond pas au contenu. Vérifiez la langue du texte.',
    },
};
export default templates;

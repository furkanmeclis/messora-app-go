import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Offres',
    description:
        'Offres à durée limitée promues par vos campagnes. Les modèles d’offre à durée limitée affichent un compte à rebours sur WhatsApp.',
    nav: {
        label: 'Modèles et offres',
        templates: 'Modèles',
        offers: 'Offres',
    },
    new: 'Nouvelle offre',
    edit: 'Modifier l’offre',
    create: 'Créer l’offre',
    dialogHint:
        'Les campagnes liées à l’offre reprennent sa date de fin, son code promo et son image ; elles s’arrêtent à sa fin.',
    status: 'Statut',
    statuses: {
        draft: 'Brouillon',
        scheduled: 'Planifiée',
        active: 'Active',
        expired: 'Terminée',
    },
    fields: {
        title: 'Titre',
        discount: 'Remise',
        discountPlaceholder: '-25 %',
        coupon: 'Code promo',
        starts: 'Début',
        ends: 'Fin',
        product: 'Produit ou service',
        description: 'Description',
        image: 'Image (https)',
        cta: 'Page de l’offre',
        template: 'Modèle',
    },
    noTemplate: 'Aucun modèle',
    ltoTag: 'compte à rebours',
    publish: 'Publier (active entre le début et la fin)',
    preview: 'Aperçu',
    ltoNote:
        'Modèle d’offre à durée limitée : WhatsApp affiche le compte à rebours jusqu’à la fin et le code promo. WhatsApp Web et l’application de bureau indiquent que l’offre n’y est pas prise en charge.',
    fallbackNote:
        'Seuls les modèles d’offre à durée limitée affichent le compte à rebours de WhatsApp. Avec un modèle marketing classique, l’image de l’offre remplit un en-tête image vide et les variables {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} et {{offer_url}} transmettent le reste.',
    empty: 'Aucune offre pour le moment',
    emptyHint:
        'Créez une offre, liez-la à une campagne : elle arrêtera la campagne à sa fin.',
    editLabel: 'Modifier {title}',
    endLabel: 'Terminer {title} maintenant',
    deleteLabel: 'Supprimer {title}',
    deleteTitle: 'Supprimer {title} ?',
    deleteBody:
        'Les campagnes qui l’ont utilisée conservent leurs propres valeurs ; rien n’est renvoyé.',
    created: 'Offre créée.',
    saved: 'Offre enregistrée.',
    ended: 'Offre terminée ; les campagnes qui l’utilisent sont en pause.',
    deleted: 'Offre supprimée.',
    approval: {
        label: 'Validation Meta',
        approved: 'Approuvé',
        pending: 'En examen',
        rejected: 'Refusé',
        paused: 'En pause',
        none: 'Aucun modèle',
    },
    startCampaign: 'Lancer une campagne',
    startCampaignLabel: 'Lancer une campagne avec {title}',
    guide: {
        title: 'Nouvelle offre',
        description:
            'Un seul écran : décrivez l’offre, vérifiez l’aperçu WhatsApp et envoyez. Messora crée l’offre et son modèle WhatsApp ensemble.',
        back: 'Offres',
        offer: 'L’offre',
        offerHint:
            'Ce que les clients voient au-dessus du compte à rebours, et jusqu’à quand.',
        headline: 'Titre de l’offre',
        headlineHint:
            'Affiché en gras au-dessus du compte à rebours, p. ex. « Soldes d’hiver » ou « -25 % aujourd’hui ».',
        ends: 'Fin',
        endsHint:
            'WhatsApp décompte jusqu’à cette date ; les campagnes se mettent en pause ensuite.',
        presets: {
            tonight: 'Ce soir',
            days3: 'Dans 3 jours',
            week: 'Dans une semaine',
            weeks2: 'Dans 2 semaines',
        },
        buttons: 'Code promo et lien',
        buttonsHint:
            'Le code devient le bouton « Copier le code », le lien le bouton du site.',
        coupon: 'Code promo (facultatif)',
        couponHint: 'Les clients le copient d’un toucher.',
        recent: 'Utilisés récemment',
        useCode: 'Utiliser {code}',
        url: 'Lien du site',
        buttonText: 'Texte du bouton',
        defaultButton: 'Visiter le site',
        message: 'Message',
        messageHint: 'Le texte du message WhatsApp.',
        modes: {
            new: 'Écrire un nouveau message',
            newHint:
                'Messora crée le modèle et le soumet à Meta pour validation.',
            reuse: 'Utiliser un modèle approuvé',
            reuseHint: 'Aucun examen : lancez une campagne tout de suite.',
        },
        template: 'Modèle approuvé',
        image: 'Image (facultative)',
        imageHint: 'Affichée en haut du message.',
        removeImage: 'Retirer l’image',
        body: 'Texte du message',
        defaultBody:
            'Bonne nouvelle ! Notre offre est valable pour une durée limitée. Utilisez le code ci-dessous lors du paiement avant la fin du compte à rebours.',
        bodyHint:
            'Ajoutez {{1}} pour une valeur propre à chaque client (son prénom par exemple) et donnez un exemple.',
        example: 'Exemple pour {{{n}}}',
        advanced: 'Options avancées',
        advancedHint: 'Nom du modèle, langue, début, libellés et brouillon.',
        account: 'Compte WhatsApp',
        name: 'Nom du modèle',
        namePlaceholder: 'Tiré du titre : {name}',
        language: 'Langue du modèle',
        starts: 'Début',
        textHeader: 'En-tête texte au lieu d’une image',
        headerText: 'Texte de l’en-tête',
        draft: 'Enregistrer comme brouillon (pas encore active)',
        fromBuilder:
            'Vous préparez une offre ? L’écran des offres crée l’offre et ce modèle ensemble, avec le code promo et la date de fin.',
        openGuide: 'Ouvrir l’écran des offres',
        builder:
            'Besoin d’autres boutons ou d’un carrousel ? Ouvrez l’éditeur de modèles complet.',
        preview: 'Aperçu WhatsApp',
        previewHint:
            'Se met à jour pendant la saisie. Le compte à rebours démarre à la réception du message.',
        category: 'Modèle marketing · offre à durée limitée',
        submit: 'Soumettre pour validation',
        create: 'Créer l’offre',
        confirmTitle: 'Soumettre le modèle à Meta ?',
        confirmBody:
            'Meta examine les nouveaux modèles en général en 30 minutes, au plus en 48 heures. L’offre est enregistrée maintenant ; vous pourrez lancer une campagne dès que le modèle est approuvé.',
        confirm: 'Soumettre',
        fix: 'Vérifiez les champs signalés.',
        done: {
            title: 'Offre créée',
            pending:
                'Le modèle est en examen chez Meta (en général 30 minutes à 48 heures). Les campagnes pourront l’utiliser une fois approuvé.',
            approved:
                'Le modèle est approuvé : vous pouvez lancer une campagne.',
            rejected: 'Meta a refusé le modèle : {reason}',
            rejectedNoReason: 'Meta a refusé le modèle.',
            check: 'Vérifier à nouveau',
            startDisabled: 'Disponible dès que Meta approuve le modèle.',
            another: 'Créer une autre offre',
            list: 'Aller aux offres',
        },
        problems: {
            title: 'Donnez un titre à l’offre.',
            titleLong:
                '16 caractères au plus (limite de WhatsApp pour le titre de l’offre).',
            ends: 'L’offre doit se terminer dans le futur, après son début.',
            couponLong: '15 caractères au plus pour une offre à durée limitée.',
            url: 'Saisissez une adresse web complète (https://…).',
            body: 'Rédigez le message.',
            bodyLong: '600 caractères au plus.',
            bodyEdges:
                'Le texte ne peut ni commencer ni se terminer par une variable : écrivez quelque chose avant et après.',
            example: 'Donnez un exemple : Meta examine le message avec.',
            button: 'Texte du bouton requis (25 caractères au plus).',
            image: 'Choisissez une image ou retirez l’en-tête image.',
            headerText:
                'Texte d’en-tête requis (60 caractères au plus, sans variable).',
            template: 'Choisissez un modèle.',
            account: 'Choisissez le compte WhatsApp.',
        },
    },
    campaign: {
        label: 'Offre',
        none: 'Aucune offre',
        hint: 'Les offres liées fournissent la fin du compte à rebours, le code promo et l’image, et mettent la campagne en pause à leur fin.',
        ended: 'Cette offre est terminée ; la campagne ne peut pas démarrer avec elle.',
    },
};
export default offers;

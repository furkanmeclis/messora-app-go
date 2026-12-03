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
    campaign: {
        label: 'Offre',
        none: 'Aucune offre',
        hint: 'Les offres liées fournissent la fin du compte à rebours, le code promo et l’image, et mettent la campagne en pause à leur fin.',
        ended: 'Cette offre est terminée ; la campagne ne peut pas démarrer avec elle.',
    },
};
export default offers;

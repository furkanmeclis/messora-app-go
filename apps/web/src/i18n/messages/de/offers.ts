import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Angebote',
    description:
        'Zeitlich begrenzte Angebote, die Ihre Kampagnen bewerben. Vorlagen für zeitlich begrenzte Angebote zählen auf WhatsApp bis zum Ende herunter.',
    nav: {
        label: 'Vorlagen und Angebote',
        templates: 'Vorlagen',
        offers: 'Angebote',
    },
    new: 'Neues Angebot',
    edit: 'Angebot bearbeiten',
    create: 'Angebot erstellen',
    dialogHint:
        'Mit dem Angebot verknüpfte Kampagnen übernehmen dessen Ende, Gutschein und Bild; sie stoppen, wenn es endet.',
    status: 'Status',
    statuses: {
        draft: 'Entwurf',
        scheduled: 'Geplant',
        active: 'Aktiv',
        expired: 'Beendet',
    },
    fields: {
        title: 'Titel',
        discount: 'Rabatt',
        discountPlaceholder: '25 % Rabatt',
        coupon: 'Gutscheincode',
        starts: 'Beginnt',
        ends: 'Endet',
        product: 'Produkt oder Dienstleistung',
        description: 'Beschreibung',
        image: 'Bild (https)',
        cta: 'Angebotsseite',
        template: 'Vorlage',
    },
    noTemplate: 'Keine Vorlage',
    ltoTag: 'Countdown',
    publish: 'Veröffentlichen (aktiv zwischen Beginn und Ende)',
    preview: 'Vorschau',
    ltoNote:
        'Vorlage für zeitlich begrenzte Angebote: WhatsApp zeigt den Countdown bis zum Ende und den Gutschein. WhatsApp Web und Desktop weisen darauf hin, dass das Angebot dort nicht unterstützt wird.',
    fallbackNote:
        'Nur Vorlagen für zeitlich begrenzte Angebote zeigen den Countdown von WhatsApp. Bei einer normalen Marketing-Vorlage füllt das Bild des Angebots einen leeren Bild-Header, und die Platzhalter {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} und {{offer_url}} liefern den Rest.',
    empty: 'Noch keine Angebote',
    emptyHint:
        'Erstellen Sie ein Angebot und verknüpfen Sie es mit einer Kampagne – es stoppt die Kampagne, wenn es endet.',
    editLabel: '{title} bearbeiten',
    endLabel: '{title} jetzt beenden',
    deleteLabel: '{title} löschen',
    deleteTitle: '{title} löschen?',
    deleteBody:
        'Kampagnen, die es verwendet haben, behalten ihre eigenen Werte; nichts wird erneut gesendet.',
    created: 'Angebot erstellt.',
    saved: 'Angebot gespeichert.',
    ended: 'Angebot beendet; Kampagnen, die es verwenden, sind pausiert.',
    deleted: 'Angebot gelöscht.',
    campaign: {
        label: 'Angebot',
        none: 'Kein Angebot',
        hint: 'Verknüpfte Angebote liefern Countdown-Ende, Gutschein und Bild und pausieren die Kampagne, wenn sie enden.',
        ended: 'Dieses Angebot ist beendet; die Kampagne kann damit nicht starten.',
    },
};
export default offers;

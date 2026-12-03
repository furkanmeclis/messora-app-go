import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Angebote',
    description:
        'Zeitlich begrenzte Angebote, die Ihre Kampagnen bewerben. Vorlagen für befristete Angebote zählen auf WhatsApp bis zum Ende herunter.',
    new: 'Neues Angebot',
    edit: 'Angebot bearbeiten',
    create: 'Angebot erstellen',
    save: 'Angebot speichern',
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
        couponHint:
            'Höchstens 15 Zeichen bei Vorlagen für befristete Angebote.',
        starts: 'Beginnt',
        ends: 'Endet',
        product: 'Produkt oder Dienstleistung',
        description: 'Beschreibung',
        image: 'Bild',
        imageUrl: 'Bildadresse (https)',
        cta: 'Angebotsseite',
        template: 'Vorlage',
    },
    chooseImage: 'Aus der Bibliothek wählen',
    removeImage: 'Bild entfernen',
    libraryImage: 'Bibliotheksbild',
    noTemplate: 'Keine Vorlage',
    chooseTemplate: 'Vorlage wählen',
    publish: 'Veröffentlichen (aktiv zwischen Beginn und Ende)',
    dialogHint:
        'Mit dem Angebot verknüpfte Kampagnen übernehmen Ende, Gutschein und Bild; sie stoppen, wenn es endet.',
    fallbackNote:
        'Nur Vorlagen für befristete Angebote zeigen den Countdown von WhatsApp. Bei einer normalen Marketingvorlage füllt das Bild des Angebots eine leere Bild-Kopfzeile.',
    stepper: {
        minusDay: '1 Tag früher',
        plusDay: '1 Tag später',
        minusHour: '1 Stunde früher',
        plusHour: '1 Stunde später',
    },
    problems: {
        title: 'Geben Sie dem Angebot einen Titel.',
        ends: 'Das Ende muss nach dem Beginn liegen.',
    },
    empty: 'Noch keine Angebote',
    searchPlaceholder: 'Titel oder Rabatt',
    statusFilter: 'Status',
    allStatuses: 'Alle',
    noResults: 'Keine passenden Angebote',
    details: 'Details',
    manage: 'Verwalten',
    emptyHint:
        'Erstellen Sie ein Angebot und verknüpfen Sie es mit einer Kampagne; die Kampagne stoppt, wenn es endet.',
    selectTitle: 'Wählen Sie ein Angebot aus, um es anzusehen.',
    period: '{start} – {end}',
    created: 'Angebot erstellt.',
    saved: 'Angebot gespeichert.',
    end: 'Jetzt beenden',
    endTitle: '{title} jetzt beenden?',
    endBody: 'Kampagnen, die es verwenden, werden pausiert.',
    ended: 'Angebot beendet; Kampagnen, die es verwenden, sind pausiert.',
    delete: 'Löschen',
    deleteTitle: '{title} löschen?',
    deleteBody:
        'Kampagnen, die es verwendet haben, behalten ihre eigenen Werte; nichts wird erneut gesendet.',
    deleted: 'Angebot gelöscht.',
    send: {
        action: 'In einer Unterhaltung senden',
        title: '{title} senden',
        searchLabel: 'Unterhaltungen durchsuchen',
        searchPlaceholder: 'Name oder Telefon',
        hint: 'Offene Unterhaltungen. Im 24-Stunden-Fenster geht das Angebot als Nachricht raus; sonst öffnet sich die Unterhaltung mit seiner Vorlage.',
        windowOpen: 'Fenster offen',
        windowClosed: 'Fenster geschlossen',
        sent: 'Angebot an {name} gesendet.',
        noTemplate:
            'Das Fenster ist geschlossen und das Angebot hat keine Vorlage. Verknüpfen Sie eine Vorlage, um es zu senden.',
        openTemplate:
            'Das Fenster ist geschlossen: Senden Sie dort die Vorlage des Angebots.',
        empty: 'Keine offenen Unterhaltungen',
        notActive: 'Nur aktive Angebote können gesendet werden.',
    },
};
export default offers;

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
    approval: {
        label: 'Meta-Freigabe',
        approved: 'Freigegeben',
        pending: 'In Prüfung',
        rejected: 'Abgelehnt',
        paused: 'Pausiert',
        none: 'Keine Vorlage',
    },
    startCampaign: 'Kampagne starten',
    startCampaignLabel: 'Kampagne mit {title} starten',
    guide: {
        title: 'Neues Angebot',
        offer: 'Das Angebot',
        offerHint: 'Was Kunden über dem Countdown sehen, und bis wann.',
        headline: 'Angebotstitel',
        headlineHint:
            'Fett über dem Countdown, z. B. „Winterschlussverkauf“ oder „Heute 25 %“.',
        ends: 'Endet',
        endsHint:
            'WhatsApp zählt bis dahin herunter; danach pausieren Kampagnen.',
        buttons: 'Gutschein und Link',
        buttonsHint:
            'Der Gutschein wird zur Schaltfläche „Code kopieren“, der Link zur Website-Schaltfläche.',
        coupon: 'Gutscheincode (optional)',
        couponHint: 'Kunden kopieren ihn mit einem Tipp.',
        recent: 'Zuletzt verwendet',
        url: 'Website-Link',
        buttonText: 'Schaltflächentext',
        defaultButton: 'Website besuchen',
        message: 'Nachricht',
        messageHint: 'Der Text der WhatsApp-Nachricht.',
        modes: {
            new: 'Neue Nachricht schreiben',
            newHint:
                'Messora erstellt die Vorlage und reicht sie bei Meta zur Freigabe ein.',
            reuse: 'Freigegebene Vorlage verwenden',
            reuseHint: 'Keine Prüfung nötig: Kampagne sofort starten.',
        },
        template: 'Freigegebene Vorlage',
        image: 'Bild (optional)',
        removeImage: 'Bild entfernen',
        body: 'Nachrichtentext',
        defaultBody:
            'Gute Nachrichten! Unser Angebot gilt nur kurze Zeit. Nutzen Sie den Code unten an der Kasse, bevor der Countdown endet.',
        bodyHint:
            'Fügen Sie {{1}} für einen Wert pro Kunde ein (z. B. den Vornamen) und geben Sie ein Beispiel an.',
        example: 'Beispiel für {{{n}}}',
        advanced: 'Erweiterte Optionen',
        advancedHint:
            'Vorlagenname, Sprache, Startzeit, Bezeichnungen und Entwurf.',
        account: 'WhatsApp-Konto',
        name: 'Vorlagenname',
        namePlaceholder: 'Aus dem Titel',
        language: 'Vorlagensprache',
        starts: 'Beginnt',
        draft: 'Als Entwurf speichern (noch nicht aktiv)',
        preview: 'WhatsApp-Vorschau',
        previewHint:
            'Aktualisiert sich beim Tippen. Der Countdown beginnt, wenn die Nachricht ankommt.',
        submit: 'Zur Freigabe einreichen',
        create: 'Angebot erstellen',
        confirmTitle: 'Vorlage bei Meta einreichen?',
        confirmBody:
            'Meta prüft neue Vorlagen meist innerhalb von 30 Minuten, höchstens 48 Stunden. Das Angebot wird jetzt gespeichert; Sie können eine Kampagne starten, sobald die Vorlage freigegeben ist.',
        confirm: 'Einreichen',
        fix: 'Prüfen Sie die markierten Felder.',
        done: {
            title: 'Angebot erstellt',
            pending:
                'Die Vorlage wird bei Meta geprüft (meist 30 Minuten bis 48 Stunden). Kampagnen können sie nach der Freigabe nutzen.',
            approved:
                'Die Vorlage ist freigegeben: Sie können jetzt eine Kampagne starten.',
            rejected: 'Meta hat die Vorlage abgelehnt: {reason}',
            rejectedNoReason: 'Meta hat die Vorlage abgelehnt.',
            startDisabled: 'Verfügbar, sobald Meta die Vorlage freigibt.',
        },
        problems: {
            title: 'Geben Sie dem Angebot einen Titel.',
            titleLong:
                'Höchstens 16 Zeichen (WhatsApps Grenze für den Angebotstitel).',
            ends: 'Das Angebot muss in der Zukunft und nach dem Start enden.',
            couponLong:
                'Höchstens 15 Zeichen bei zeitlich begrenzten Angeboten.',
            url: 'Geben Sie eine vollständige Webadresse ein (https://…).',
            body: 'Schreiben Sie die Nachricht.',
            bodyLong: 'Höchstens 600 Zeichen.',
            example:
                'Geben Sie ein Beispiel an: Meta prüft die Nachricht damit.',
            button: 'Schaltflächentext erforderlich (höchstens 25 Zeichen).',
            template: 'Wählen Sie eine Vorlage.',
            account: 'Wählen Sie das WhatsApp-Konto.',
        },
    },
    linked: 'Bewirbt das Angebot {title}',
    linkedHint:
        'Countdown, Gutschein und Bild kommen aus dem Angebot; die Kampagne pausiert, wenn es endet.',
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
    changeTemplate: 'Vorlage ändern',
    removeTemplate: 'Ohne Vorlage verwenden',
};
export default offers;

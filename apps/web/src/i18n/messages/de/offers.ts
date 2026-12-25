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
        description:
            'Ein Bildschirm: Angebot beschreiben, WhatsApp-Vorschau prüfen und absenden. Messora erstellt das Angebot und seine WhatsApp-Vorlage zusammen.',
        back: 'Angebote',
        offer: 'Das Angebot',
        offerHint: 'Was Kunden über dem Countdown sehen, und bis wann.',
        headline: 'Angebotstitel',
        headlineHint:
            'Fett über dem Countdown, z. B. „Winterschlussverkauf“ oder „Heute 25 %“.',
        ends: 'Endet',
        endsHint:
            'WhatsApp zählt bis dahin herunter; danach pausieren Kampagnen.',
        presets: {
            tonight: 'Heute Abend',
            days3: 'In 3 Tagen',
            week: 'In einer Woche',
            weeks2: 'In 2 Wochen',
        },
        buttons: 'Gutschein und Link',
        buttonsHint:
            'Der Gutschein wird zur Schaltfläche „Code kopieren“, der Link zur Website-Schaltfläche.',
        coupon: 'Gutscheincode (optional)',
        couponHint: 'Kunden kopieren ihn mit einem Tipp.',
        recent: 'Zuletzt verwendet',
        useCode: '{code} verwenden',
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
        imageHint: 'Oben in der Nachricht.',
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
        namePlaceholder: 'Aus dem Titel: {name}',
        language: 'Vorlagensprache',
        starts: 'Beginnt',
        textHeader: 'Textkopf statt Bild',
        headerText: 'Kopfzeilentext',
        draft: 'Als Entwurf speichern (noch nicht aktiv)',
        fromBuilder:
            'Sie erstellen ein Angebot? Der Angebotsbildschirm erstellt das Angebot und diese Vorlage zusammen, mit Gutschein und Enddatum.',
        openGuide: 'Angebotsbildschirm öffnen',
        builder:
            'Andere Schaltflächen oder ein Karussell nötig? Den vollständigen Vorlageneditor öffnen.',
        preview: 'WhatsApp-Vorschau',
        previewHint:
            'Aktualisiert sich beim Tippen. Der Countdown beginnt, wenn die Nachricht ankommt.',
        category: 'Marketing-Vorlage · zeitlich begrenztes Angebot',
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
            check: 'Status erneut prüfen',
            startDisabled: 'Verfügbar, sobald Meta die Vorlage freigibt.',
            another: 'Weiteres Angebot erstellen',
            list: 'Zu den Angeboten',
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
            bodyEdges:
                'Der Text darf nicht mit einer Variablen beginnen oder enden: Schreiben Sie davor und danach etwas.',
            example:
                'Geben Sie ein Beispiel an: Meta prüft die Nachricht damit.',
            button: 'Schaltflächentext erforderlich (höchstens 25 Zeichen).',
            image: 'Wählen Sie ein Bild oder entfernen Sie den Bildkopf.',
            headerText:
                'Kopfzeilentext erforderlich (höchstens 60 Zeichen, keine Variablen).',
            template: 'Wählen Sie eine Vorlage.',
            account: 'Wählen Sie das WhatsApp-Konto.',
        },
    },
    campaign: {
        label: 'Angebot',
        none: 'Kein Angebot',
        hint: 'Verknüpfte Angebote liefern Countdown-Ende, Gutschein und Bild und pausieren die Kampagne, wenn sie enden.',
        ended: 'Dieses Angebot ist beendet; die Kampagne kann damit nicht starten.',
    },
};
export default offers;

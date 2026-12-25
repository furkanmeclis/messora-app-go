import type { Messages } from '../en';

const params: Messages['params'] = {
    fields: {
        name: 'Vollständiger Name',
        first_name: 'Vorname',
        phone: 'Telefon',
        email: 'E-Mail',
        var1: 'Variable 1',
        var2: 'Variable 2',
        var3: 'Variable 3',
        var4: 'Variable 4',
        var5: 'Variable 5',
    },
    attribute: 'Benutzerdefiniertes Feld: {key}',
    modes: { field: 'Kontaktfeld', text: 'Fester Text' },
    header: 'Header {{{name}}}',
    body: 'Text {{{name}}}',
    button: 'Button {n}: Ende der Adresse',
    example: 'Beispiel: {value}',
    chooseField: 'Feld auswählen',
    searchField: 'Felder suchen',
    noField: 'Kein solches Feld',
    textPlaceholder: 'Text eingeben, den alle erhalten',
    textPlaceholderOne: 'Text eingeben',
    fallback: 'Falls leer',
    fallbackPlaceholder:
        'Zu verwendender Wert (sonst wird der Kontakt übersprungen)',
    fallbackHint:
        'Kontakte ohne {field} werden übersprungen, sofern Sie keinen Wert angeben.',
    noVariables: 'Diese Vorlage hat keine Variablen.',
    media: {
        title: 'Header: {kind}',
        image: 'Bild',
        video: 'Video',
        document: 'Dokument',
        location: 'Standort',
        upload: 'Hochladen',
        link: 'Link',
        linkPlaceholder: 'https://…',
        linkHint:
            'Eine öffentliche https-Adresse. Meta lädt sie beim Senden herunter.',
        uploadHint:
            'Über die Absendernummer zu Meta hochgeladen; 30 Tage nutzbar.',
        uploading: 'Wird hochgeladen…',
        uploaded: 'Hochgeladen',
        remove: 'Entfernen',
        needSender: 'Wählen Sie zuerst die Absendernummer.',
        httpsOnly: 'Verwenden Sie eine https-Adresse.',
        accept: {
            image: 'JPEG oder PNG, bis 5 MB',
            video: 'MP4, bis 16 MB',
            document: 'PDF und andere Dokumente, bis 100 MB',
        },
    },
    issues: {
        title: 'Vor dem Senden',
        media: 'Ergänzen Sie den Header ({kind}).',
        location: 'Geben Sie Breiten- und Längengrad des Header-Standorts an.',
        value: '{slot} benötigt einen Wert.',
        cardMedia: 'Karte {n} benötigt ihr Bild oder Video.',
    },
    coupon: 'Code kopieren',
    expiration: 'Angebot endet',
    expirationHint:
        'WhatsApp zählt bis zu diesem Zeitpunkt herunter (zeitlich begrenztes Angebot). Zeitzone Ihres Browsers.',
    otp: 'Einmalcode',
    card: 'Karte {n}',
    cardButton: 'Button {n}: Ende der Adresse',
    cardPayload: 'Button {n}: Quick-Reply-Payload (optional)',
    offerField: 'Angebot: {field}',
    offer: {
        image: 'Das Bild des verknüpften Angebots wird für den Header verwendet.',
        coupon: 'Der Gutschein des verknüpften Angebots füllt den Button „Code kopieren“.',
        ends: 'Das Ende des verknüpften Angebots steuert den Countdown von WhatsApp.',
    },
    location: {
        title: 'Header-Standort',
        latitude: 'Breitengrad',
        longitude: 'Längengrad',
        name: 'Ortsname',
        address: 'Adresse',
        hint: 'Dezimalgrad, z. B. 41.0082 und 28.9784. Name und Adresse dürfen Platzhalter enthalten.',
    },
    flow: {
        title: 'Flow',
        token: 'Flow-Token (optional)',
        data: 'Daten des ersten Bildschirms (JSON, optional)',
        invalid: 'Flow-Daten müssen ein JSON-Objekt sein.',
    },
    preview: {
        title: 'Vorschau',
        as: 'So sieht es {name}',
        sample: 'Beispielwerte',
    },
};

export default params;

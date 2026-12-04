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
    modes: {
        field: 'Kontaktfeld',
        text: 'Fester Text',
    },
    chooseField: 'Feld auswählen',
    searchField: 'Felder suchen',
    noField: 'Kein solches Feld',
    example: 'Beispiel: {value}',
    fallback: 'Falls leer',
    fallbackHint:
        'Kontakte ohne {field} werden übersprungen, sofern Sie keinen Wert angeben.',
    coupon: 'Code kopieren',
    expiration: 'Angebot endet',
    otp: 'Einmalcode',
    card: 'Karte {n}',
    location: {
        title: 'Header-Standort',
        latitude: 'Breitengrad',
        longitude: 'Längengrad',
        name: 'Ortsname',
        address: 'Adresse',
        hint: 'Dezimalgrad, z. B. 41.0082 und 28.9784.',
    },
    groups: {
        contact: 'Kontakt',
        custom: 'Benutzerdefinierte Felder',
        variables: 'Kontaktvariablen',
    },
    valuesOf: 'Mit den Werten von {name}',
    emptyField: 'Leer',
    emptyFor: 'Bei {name} leer',
    textLabel: 'Text für alle',
    textHint: 'Alle Kontakte erhalten genau diesen Text.',
    fallbackExample: 'z. B. liebe Kundin, lieber Kunde',
    skipped: '{name} würde übersprungen: Das Feld ist leer.',
    places: {
        header: 'Kopfzeile',
        body: 'Nachrichtentext',
    },
    buttonOf: 'Link der Schaltfläche „{text}“',
    nth: 'Variable {index} von {count}',
    file: 'Datei am Anfang der Nachricht',
    fileHint:
        'Aus Ihrer Bibliothek oder vom Telefon. Alle erhalten dieselbe Datei.',
    pickFile: {
        image: 'Foto wählen',
        video: 'Video wählen',
        document: 'Dokument wählen',
    },
    changeFile: 'Zum Ändern tippen',
    offer: {
        title: 'Angebot',
    },
    expirationHint: 'WhatsApp zählt bis zu diesem Zeitpunkt herunter.',
};
export default params;

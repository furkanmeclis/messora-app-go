import type { Messages } from '../en';

const params: Messages['params'] = {
    fields: {
        name: 'Nome completo',
        first_name: 'Nome',
        phone: 'Telefono',
        email: 'E-mail',
        var1: 'Variabile 1',
        var2: 'Variabile 2',
        var3: 'Variabile 3',
        var4: 'Variabile 4',
        var5: 'Variabile 5',
    },
    attribute: 'Campo personalizzato: {key}',
    modes: { field: 'Campo del contatto', text: 'Testo fisso' },
    header: 'Intestazione {{{name}}}',
    body: 'Corpo {{{name}}}',
    button: 'Pulsante {n}: parte finale dell’indirizzo',
    example: 'Esempio: {value}',
    chooseField: 'Scelga un campo',
    searchField: 'Cerca campi',
    noField: 'Campo inesistente',
    textPlaceholder: 'Scriva il testo che tutti riceveranno',
    textPlaceholderOne: 'Scriva il testo',
    fallback: 'Se vuoto',
    fallbackPlaceholder:
        'Valore da usare (altrimenti il contatto viene saltato)',
    fallbackHint:
        'I contatti senza {field} vengono saltati, a meno che non indichi un valore.',
    noVariables: 'Questo modello non ha variabili.',
    media: {
        title: 'Intestazione: {kind}',
        image: 'Immagine',
        video: 'Video',
        document: 'Documento',
        location: 'Posizione',
        upload: 'Carica',
        link: 'Link',
        linkPlaceholder: 'https://…',
        linkHint:
            'Un indirizzo https pubblico. Meta lo scarica al momento dell’invio.',
        uploadHint:
            'Caricato su Meta tramite il numero mittente; utilizzabile per 30 giorni.',
        uploading: 'Caricamento…',
        uploaded: 'Caricato',
        remove: 'Rimuovi',
        needSender: 'Scelga prima il numero mittente.',
        httpsOnly: 'Usi un indirizzo https.',
        accept: {
            image: 'JPEG o PNG, fino a 5 MB',
            video: 'MP4, fino a 16 MB',
            document: 'PDF e altri documenti, fino a 100 MB',
        },
    },
    issues: {
        title: 'Prima dell’invio',
        media: 'Aggiunga l’intestazione ({kind}).',
        location:
            'Indichi latitudine e longitudine della posizione nell’intestazione.',
        value: '{slot} richiede un valore.',
        cardMedia: 'La scheda {n} richiede un’immagine o un video.',
    },
    coupon: 'Copia codice',
    expiration: 'Fine dell’offerta',
    expirationHint:
        'WhatsApp mostra il conto alla rovescia fino a questo momento (offerta a tempo limitato). Fuso orario del Suo browser.',
    otp: 'Codice monouso',
    card: 'Scheda {n}',
    cardButton: 'Pulsante {n}: parte finale dell’indirizzo',
    cardPayload: 'Pulsante {n}: payload di risposta rapida (facoltativo)',
    offerField: 'Offerta: {field}',
    offer: {
        image: 'Per l’intestazione viene usata l’immagine dell’offerta collegata.',
        coupon: 'Il coupon dell’offerta collegata compila il pulsante di copia codice.',
        ends: 'La data di fine dell’offerta collegata determina il conto alla rovescia di WhatsApp.',
    },
    location: {
        title: 'Posizione nell’intestazione',
        latitude: 'Latitudine',
        longitude: 'Longitudine',
        name: 'Nome del luogo',
        address: 'Indirizzo',
        hint: 'Gradi decimali, ad es. 41.0082 e 28.9784. Nome e indirizzo possono contenere segnaposto.',
    },
    flow: {
        title: 'Flusso',
        token: 'Token del flusso (facoltativo)',
        data: 'Dati della prima schermata (JSON, facoltativo)',
        invalid: 'I dati del flusso devono essere un oggetto JSON.',
    },
    preview: {
        title: 'Anteprima',
        as: 'Come lo vede {name}',
        sample: 'Valori di esempio',
    },
};

export default params;

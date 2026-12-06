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
    modes: {
        field: 'Campo del contatto',
        text: 'Testo fisso',
    },
    chooseField: 'Scelga un campo',
    searchField: 'Cerca campi',
    noField: 'Campo inesistente',
    example: 'Esempio: {value}',
    fallback: 'Se vuoto',
    fallbackHint:
        'I contatti senza {field} vengono saltati, a meno che non indichi un valore.',
    coupon: 'Copia codice',
    expiration: 'Fine dell’offerta',
    otp: 'Codice monouso',
    card: 'Scheda {n}',
    location: {
        title: 'Posizione nell’intestazione',
        latitude: 'Latitudine',
        longitude: 'Longitudine',
        name: 'Nome del luogo',
        address: 'Indirizzo',
        hint: 'Gradi decimali, es. 41.0082 e 28.9784.',
    },
    groups: {
        contact: 'Contatto',
        custom: 'Campi personalizzati',
        variables: 'Variabili del contatto',
    },
    valuesOf: 'Con i valori di {name}',
    emptyField: 'Vuoto',
    emptyFor: 'Vuoto per {name}',
    textLabel: 'Testo per tutti',
    textHint: 'Ogni contatto riceve esattamente questo testo.',
    fallbackExample: 'es. gentile cliente',
    skipped: '{name} verrebbe saltato: il campo è vuoto.',
    places: {
        header: 'Intestazione',
        body: 'Testo del messaggio',
    },
    buttonOf: 'Link del pulsante “{text}”',
    nth: 'variabile {index} di {count}',
    file: 'File in cima al messaggio',
    fileHint:
        'Dalla Sua libreria o dal telefono. Tutti ricevono lo stesso file.',
    pickFile: {
        image: 'Scegli una foto',
        video: 'Scegli un video',
        document: 'Scegli un documento',
    },
    changeFile: 'Tocchi per cambiare',
    offer: {
        title: 'Offerta',
    },
    expirationHint: 'WhatsApp mostra il conto alla rovescia fino a quest’ora.',
};
export default params;

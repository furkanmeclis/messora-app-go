import type { Messages } from '../en';

const editor: Messages['editor'] = {
    placeholder: 'Scriva qui. Digiti / per titoli, elenchi, tabelle…',
    hint: 'Digiti / per i blocchi. Le scorciatoie Markdown funzionano: # titolo, - elenco, **grassetto**.',
    loading: 'Caricamento dell’editor…',
    counter: '{count} / {max}',
    tooLong: 'Il testo è troppo lungo: al massimo {max} caratteri.',
    mode: {
        label: 'Modalità di modifica',
        visual: 'Editor',
        source: 'Testo Markdown',
        long: 'Il testo è lungo, quindi si modifica come testo semplice.',
    },
    toolbar: {
        label: 'Formattazione del testo',
        focusHint:
            'Tab esce dall’editor. In un elenco, prema prima Esc. Alt+F10 apre la barra di formattazione.',
        bold: 'Grassetto',
        italic: 'Corsivo',
        strikethrough: 'Barrato',
        code: 'Codice in linea',
        link: 'Link',
    },
    link: {
        title: 'Link',
        url: 'Indirizzo',
        placeholder: 'https://… o mailto:…',
        apply: 'Applica',
        remove: 'Rimuovi link',
        invalid: 'Usi un indirizzo http://, https:// o mailto:.',
    },
    image: {
        title: 'Immagine',
        url: 'Indirizzo dell’immagine',
        placeholder: 'https://…/logo.png',
        alt: 'Testo alternativo',
        altPlaceholder: 'Cosa mostra l’immagine',
        insert: 'Inserisci',
        cancel: 'Annulla',
        invalid: 'Usi un indirizzo https://.',
        remove: 'Rimuovi immagine',
    },
    slash: {
        label: 'Inserisci un blocco',
        empty: 'Nessun blocco corrispondente',
    },
    blocks: {
        paragraph: 'Testo',
        h1: 'Titolo 1',
        h2: 'Titolo 2',
        h3: 'Titolo 3',
        ul: 'Elenco puntato',
        ol: 'Elenco numerato',
        todo: 'Checklist',
        quote: 'Citazione',
        code: 'Blocco di codice',
        table: 'Tabella',
        hr: 'Divisore',
        image: 'Immagine',
    },
    table: {
        label: 'Strumenti tabella',
        addRow: 'Aggiungi riga',
        addColumn: 'Aggiungi colonna',
        deleteRow: 'Elimina riga',
        deleteColumn: 'Elimina colonna',
        deleteTable: 'Elimina tabella',
    },
    todo: {
        toggle: 'Segna come completato',
    },
};
export default editor;

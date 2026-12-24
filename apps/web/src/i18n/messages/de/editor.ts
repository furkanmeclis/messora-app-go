import type { Messages } from '../en';

const editor: Messages['editor'] = {
    placeholder:
        'Hier schreiben. Geben Sie / ein für Überschriften, Listen, Tabellen…',
    hint: 'Geben Sie / für Blöcke ein. Markdown-Kürzel funktionieren: # Überschrift, - Liste, **fett**.',
    loading: 'Editor wird geladen…',
    counter: '{count} / {max}',
    tooLong: 'Der Text ist zu lang: höchstens {max} Zeichen.',
    mode: {
        label: 'Bearbeitungsart',
        visual: 'Editor',
        source: 'Markdown-Text',
        long: 'Der Text ist lang und wird deshalb als reiner Text bearbeitet.',
    },
    toolbar: {
        label: 'Textformatierung',
        focusHint:
            'Tab verlässt den Editor. In einer Liste zuerst Escape drücken. Alt+F10 öffnet die Formatierungsleiste.',
        bold: 'Fett',
        italic: 'Kursiv',
        strikethrough: 'Durchgestrichen',
        code: 'Inline-Code',
        link: 'Link',
    },
    link: {
        title: 'Link',
        url: 'Adresse',
        placeholder: 'https://… oder mailto:…',
        apply: 'Anwenden',
        remove: 'Link entfernen',
        invalid: 'Verwenden Sie eine http://-, https://- oder mailto:-Adresse.',
    },
    image: {
        title: 'Bild',
        url: 'Bildadresse',
        placeholder: 'https://…/logo.png',
        alt: 'Alternativtext',
        altPlaceholder: 'Was das Bild zeigt',
        insert: 'Einfügen',
        cancel: 'Abbrechen',
        invalid: 'Verwenden Sie eine https://-Adresse.',
        remove: 'Bild entfernen',
    },
    slash: {
        label: 'Block einfügen',
        empty: 'Kein passender Block',
    },
    blocks: {
        paragraph: 'Text',
        h1: 'Überschrift 1',
        h2: 'Überschrift 2',
        h3: 'Überschrift 3',
        ul: 'Aufzählung',
        ol: 'Nummerierte Liste',
        todo: 'Checkliste',
        quote: 'Zitat',
        code: 'Codeblock',
        table: 'Tabelle',
        hr: 'Trennlinie',
        image: 'Bild',
    },
    table: {
        label: 'Tabellenwerkzeuge',
        addRow: 'Zeile hinzufügen',
        addColumn: 'Spalte hinzufügen',
        deleteRow: 'Zeile löschen',
        deleteColumn: 'Spalte löschen',
        deleteTable: 'Tabelle löschen',
    },
    todo: {
        toggle: 'Als erledigt markieren',
    },
};

export default editor;

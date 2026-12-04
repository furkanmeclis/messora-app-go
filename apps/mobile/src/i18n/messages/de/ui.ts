import type { Messages } from '../en';

/** Texts of the shared parts in src/ui: fields, dates, Markdown. */
const ui: Messages['ui'] = {
    fix: 'Anzeigen',
    fieldInvalid: 'Bitte prüfen Sie dieses Feld.',
    date: {
        choose: 'Datum und Uhrzeit wählen',
        date: 'Datum',
        time: 'Uhrzeit',
        hour: 'Stunde',
        minute: 'Minute',
        minuteDown: 'Eine Minute früher',
        minuteUp: 'Eine Minute später',
        prevMonth: 'Vorheriger Monat',
        nextMonth: 'Nächster Monat',
        zone: 'Zeitzone: {zone}',
        deviceZone: 'Auf diesem Telefon: {time}, {zone}',
        past: 'Dieser Zeitpunkt ist bereits vorbei. Bitte wählen Sie einen späteren.',
        remove: 'Datum entfernen',
    },
    md: {
        toolbar: 'Formatierung',
        bold: 'Fett',
        italic: 'Kursiv',
        bullet: 'Aufzählung',
        numbered: 'Nummerierte Liste',
        link: 'Link',
        code: 'Code',
        quote: 'Zitat',
        preview: 'Vorschau',
        write: 'Bearbeiten',
        nothing: 'Noch nichts für die Vorschau.',
        heading: 'Überschrift',
        empty: 'Noch nichts geschrieben.',
        open: 'Editor öffnen',
    },
    step: 'Schritt {index} von {count}',
    leaveTitle: 'Ohne Abschluss verlassen?',
    leaveBody: 'Nicht gespeicherte Eingaben gehen verloren.',
    leave: 'Verlassen',
    stay: 'Bleiben',
};
export default ui;

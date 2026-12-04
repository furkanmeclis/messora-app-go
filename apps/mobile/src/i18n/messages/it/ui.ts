import type { Messages } from '../en';

/** Texts of the shared parts in src/ui: fields, dates, Markdown. */
const ui: Messages['ui'] = {
    fix: 'Mostra',
    fieldInvalid: 'Controlli questo campo.',
    date: {
        choose: 'Scelga data e ora',
        date: 'Data',
        time: 'Ora',
        hour: 'Ora',
        minute: 'Minuti',
        minuteDown: 'Un minuto prima',
        minuteUp: 'Un minuto dopo',
        prevMonth: 'Mese precedente',
        nextMonth: 'Mese successivo',
        zone: 'Fuso orario: {zone}',
        deviceZone: 'Su questo telefono: {time}, {zone}',
        past: 'Questo orario è già passato. Ne scelga uno successivo.',
        remove: 'Rimuovi data',
    },
    md: {
        toolbar: 'Formattazione',
        bold: 'Grassetto',
        italic: 'Corsivo',
        bullet: 'Elenco puntato',
        numbered: 'Elenco numerato',
        link: 'Link',
        code: 'Codice',
        quote: 'Citazione',
        preview: 'Anteprima',
        write: 'Modifica',
        nothing: 'Ancora niente da visualizzare.',
        heading: 'Titolo',
        empty: 'Non è ancora stato scritto nulla.',
        open: 'Apri l’editor',
    },
    step: 'Passaggio {index} di {count}',
    leaveTitle: 'Uscire senza terminare?',
    leaveBody: 'Ciò che ha inserito e non salvato andrà perso.',
    leave: 'Esci',
    stay: 'Resta',
};
export default ui;

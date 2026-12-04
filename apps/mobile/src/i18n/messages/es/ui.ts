import type { Messages } from '../en';

/** Texts of the shared parts in src/ui: fields, dates, Markdown. */
const ui: Messages['ui'] = {
    fix: 'Mostrar',
    fieldInvalid: 'Revise este campo.',
    date: {
        choose: 'Elija fecha y hora',
        date: 'Fecha',
        time: 'Hora',
        hour: 'Hora',
        minute: 'Minuto',
        minuteDown: 'Un minuto antes',
        minuteUp: 'Un minuto después',
        prevMonth: 'Mes anterior',
        nextMonth: 'Mes siguiente',
        zone: 'Zona horaria: {zone}',
        deviceZone: 'En este teléfono: {time}, {zone}',
        past: 'Esta hora ya ha pasado. Elija una posterior.',
        remove: 'Quitar la fecha',
    },
    md: {
        toolbar: 'Formato',
        bold: 'Negrita',
        italic: 'Cursiva',
        bullet: 'Lista con viñetas',
        numbered: 'Lista numerada',
        link: 'Enlace',
        code: 'Código',
        quote: 'Cita',
        preview: 'Vista previa',
        write: 'Editar',
        nothing: 'Aún no hay nada que previsualizar.',
        heading: 'Título',
        empty: 'Todavía no hay nada escrito.',
        open: 'Abrir el editor',
    },
    step: 'Paso {index} de {count}',
    leaveTitle: '¿Salir sin terminar?',
    leaveBody: 'Se perderá lo que introdujo y no guardó.',
    leave: 'Salir',
    stay: 'Quedarse',
};
export default ui;

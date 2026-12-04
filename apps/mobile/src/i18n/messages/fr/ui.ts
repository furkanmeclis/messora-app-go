import type { Messages } from '../en';

/** Texts of the shared parts in src/ui: fields, dates, Markdown. */
const ui: Messages['ui'] = {
    fix: 'Afficher',
    fieldInvalid: 'Veuillez vérifier ce champ.',
    checkFields: 'Veuillez vérifier les champs signalés en rouge.',
    date: {
        choose: 'Choisir une date et une heure',
        date: 'Date',
        time: 'Heure',
        hour: 'Heure',
        minute: 'Minute',
        minuteDown: 'Une minute plus tôt',
        minuteUp: 'Une minute plus tard',
        prevMonth: 'Mois précédent',
        nextMonth: 'Mois suivant',
        zone: 'Fuseau horaire : {zone}',
        deviceZone: 'Sur ce téléphone : {time}, {zone}',
        past: 'Ce moment est déjà passé. Veuillez en choisir un plus tard.',
        remove: 'Supprimer la date',
    },
    md: {
        toolbar: 'Mise en forme',
        bold: 'Gras',
        italic: 'Italique',
        bullet: 'Liste à puces',
        numbered: 'Liste numérotée',
        link: 'Lien',
        code: 'Code',
        quote: 'Citation',
        preview: 'Aperçu',
        write: 'Modifier',
        nothing: 'Rien à prévisualiser pour l’instant.',
        heading: 'Titre',
        empty: 'Rien n’a encore été écrit.',
        open: 'Ouvrir l’éditeur',
    },
};
export default ui;

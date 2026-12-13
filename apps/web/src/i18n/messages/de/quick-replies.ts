import type { Messages } from '../en';

const quickReplies: Messages['quickReplies'] = {
    title: 'Schnellantworten',
    description:
        'Antworten, die das ganze Team im Posteingang mit "/" einfügt.',
    add: 'Neue Schnellantwort',
    empty: 'Noch keine Schnellantworten',
    emptyHint:
        'Legen Sie eine an, dann kann jede Person im Team in einer Unterhaltung "/" tippen und sie nutzen.',
    shortcut: 'Kürzel',
    shortcutHint:
        'Wird nach "/" getippt. Buchstaben, Ziffern, - und _; im Workspace eindeutig.',
    titleField: 'Titel',
    body: 'Antworttext',
    bodyHint:
        'Variablen: {vars}. Sie werden beim Verwenden mit dem Namen der Kundschaft und Ihrem eigenen gefüllt.',
    attachment: 'Anhang',
    attachmentNone: 'Keine Datei',
    edit: 'Schnellantwort bearbeiten',
    create: 'Neue Schnellantwort',
    remove: 'Löschen',
    deleteTitle: 'Diese Schnellantwort löschen?',
    deleteBody: '"/{shortcut}" wird dem Team nicht mehr angeboten.',
    created: 'Schnellantwort angelegt.',
    saved: 'Schnellantwort gespeichert.',
    deleted: 'Schnellantwort gelöscht.',
    readOnly: 'Nur Inhaber, Admins und Manager können Schnellantworten ändern.',
    pickerLabel: 'Schnellantworten',
    pickerNone: 'Keine Schnellantwort beginnt mit "/{query}".',
    pickerManage: 'Schnellantworten verwalten',
    pickerHint: 'Enter zum Verwenden',
};

export default quickReplies;

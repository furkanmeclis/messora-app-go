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
    updated: 'Zuletzt geändert',
    contactName: 'Kundenname',
    agentName: 'Name des Antwortenden',
    preview: 'Vorschau',
    sampleContact: 'Anna',
    attached: 'Angehängte Datei',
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
    manage: 'Schnellantworten bearbeiten',
    pickerNone: 'Keine Schnellantwort beginnt mit "/{query}".',
    pickerManage: 'Schnellantworten verwalten',
    truncated:
        'Die Antwort wurde auf 1024 Zeichen gekürzt, weil sie mit einer Datei gesendet wird.',
    pickerHint: 'Enter zum Verwenden',
    unknownVariable:
        '{names} käme beim Kunden genau so an. Verwendbar sind nur {{contact.name}} und {{agent.name}}; fügen Sie sie mit den Schaltflächen oben ein.',
};

export default quickReplies;

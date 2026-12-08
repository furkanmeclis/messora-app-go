import type { Messages } from '../en';

const workspace: Messages['workspace'] = {
    switcher: 'Workspaces',
    switchTo: 'Zu {name} wechseln',
    current: 'Aktueller Workspace',
    add: 'Workspace hinzufügen',
    addTitle: 'Mit einem Workspace verbinden',
    addBody:
        'Geben Sie die Adresse ein, unter der Ihr Unternehmen Messora öffnet, z. B. yourcompany.messora.tech oder Ihre eigene Domain.',
    hostLabel: 'Workspace-Adresse',
    hostPlaceholder: 'yourcompany.messora.tech',
    hostInvalid: 'Geben Sie eine Adresse wie yourcompany.messora.tech ein.',
    hostUnreachable:
        'Messora hat unter {host} nicht geantwortet. Prüfen Sie die Adresse.',
    checking: 'Adresse wird geprüft…',
    added: '{name} hinzugefügt',
    removeConfirm: '{name} von diesem Gerät entfernen?',
    removed: '{name} entfernt',
    signInLater: 'Die Anmeldung kommt mit dem nächsten App-Update.',
};
export default workspace;

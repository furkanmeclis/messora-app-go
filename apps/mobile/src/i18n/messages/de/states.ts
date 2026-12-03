import type { Messages } from '../en';

const states: Messages['states'] = {
    errorTitle: 'Etwas ist schiefgelaufen',
    errorBody: 'Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
    emptyTitle: 'Noch nichts vorhanden',
    placeholderTitle: '{module} kommt bald',
    placeholderBody:
        'Dieser Bereich von Messora kommt bald in die App. Bis dahin ist er im Web-Panel verfügbar.',
    noAccess:
        'Ihre Rolle umfasst diesen Bereich von Messora nicht. Wenden Sie sich an einen Workspace-Admin.',
    selectItem: 'Wählen Sie einen Eintrag aus, um Details zu sehen.',
    crashTitle: 'Dieser Bildschirm funktioniert nicht mehr',
    crashBody: 'Der Rest der App läuft normal. Öffnen Sie ihn erneut.',
    loadMore: 'Weitere werden geladen…',
    endOfList: 'Das ist alles.',
};
export default states;

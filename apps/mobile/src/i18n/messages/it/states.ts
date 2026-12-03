import type { Messages } from '../en';

const states: Messages['states'] = {
    errorTitle: 'Si è verificato un errore',
    errorBody: 'Verifichi la connessione e riprovi.',
    emptyTitle: 'Ancora nessun elemento',
    placeholderTitle: '{module} è in arrivo',
    placeholderBody:
        'Questa parte di Messora arriverà presto nell’app. Nel frattempo è disponibile nel pannello web.',
    noAccess:
        'Il Suo ruolo non include questa parte di Messora. Si rivolga a un admin dello spazio di lavoro.',
    selectItem: 'Selezioni un elemento per vederne i dettagli.',
    crashTitle: 'Questa schermata ha smesso di funzionare',
    crashBody: 'Il resto dell’app funziona. Provi a riaprirla.',
    loadMore: 'Caricamento di altri elementi…',
    endOfList: 'Non c’è altro.',
};
export default states;

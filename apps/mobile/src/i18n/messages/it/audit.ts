import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Registro di controllo',
    description:
        'Ogni azione rilevante per la sicurezza, dalla più recente. Le voci non possono essere modificate né eliminate.',
    actionFilter: 'Azione',
    actionPlaceholder: 'es. user.login o campaign.',
    everyone: 'Tutti',
    filteredBy: 'Solo {action}',
    clearFilter: 'Rimuovi filtro',
    filterBy: 'Mostra solo questa azione',
    filterActor: 'Mostra solo questa persona',
    empty: 'Nessuna voce.',
    system: 'Sistema',
    unknown: 'Sconosciuto',
    apiKey: 'Chiave API',
    assistant: 'Assistente IA',
    when: 'Quando',
    who: 'Chi',
    action: 'Azione',
    entity: 'Elemento',
    ip: 'Indirizzo IP',
    request: 'Richiesta',
    changes: 'Modifiche',
    noChanges: 'Nessun dettaglio registrato.',
};
export default audit;

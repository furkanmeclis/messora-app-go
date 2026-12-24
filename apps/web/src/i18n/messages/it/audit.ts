import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Registro di controllo',
    description:
        'Ogni azione rilevante per la sicurezza, dalla più recente. Le voci non possono essere modificate né eliminate.',
    filteredBy: 'Filtrato per',
    clearFilter: 'Rimuovi filtro',
    filterBy: 'Mostra solo “{action}”',
    columns: {
        when: 'Quando',
        who: 'Chi',
        action: 'Azione',
        details: 'Dettagli',
    },
    support: {
        title: 'Accesso del supporto Messora',
        description:
            'Le volte in cui il supporto Messora ha aperto questo spazio di lavoro, sempre per un tempo limitato e con una motivazione.',
        when: 'Quando',
        who: 'Chi',
        reason: 'Motivo',
        access: 'Accesso',
        active: 'Ora',
    },
    detail: {
        open: 'Apri i dettagli',
        changes: 'Cosa è cambiato',
        noChanges: 'Questa voce non ha altri dettagli.',
        before: 'Prima',
        after: 'Dopo',
        ip: 'Indirizzo IP',
        record: 'Elemento',
        request: 'ID richiesta',
        filter: 'Mostra solo questa azione',
        person: 'Persona interessata',
    },
    empty: 'Nessuna voce.',
    system: 'Sistema',
    unknown: 'Sconosciuto',
    anyone: 'Tutti',
};
export default audit;

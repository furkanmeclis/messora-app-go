import type { Messages } from '../en';

const failedJobs: Messages['failedJobs'] = {
    title: 'Job non riusciti',
    description:
        'Job in background che hanno continuato a fallire fino a esaurire i tentativi. Riprovi un job dopo aver risolto la causa, oppure lo elimini.',
    showing: 'Vengono mostrati i {shown} più recenti su {total}.',
    allQueues: 'Tutte le code',
    queues: {
        critical: 'Critica',
        campaigns: 'Campagne',
        ai: 'Ora',
        default: 'Predefinita',
        bulk: 'Massiva',
        extensions: 'Estensioni',
    },
    columns: {
        type: 'Job',
        queue: 'Coda',
        error: 'Ultimo errore',
        failedAt: 'Non riuscito il',
        attempts: 'Tentativi',
        refs: 'Riferimenti',
    },
    attempts: '{retried} di {max} tentativi',
    retry: 'Riprova',
    delete: 'Elimina',
    retryTitle: 'Riprovare questo job?',
    retryBody:
        'Viene eseguito ancora una volta adesso. Se fallisce di nuovo, torna subito in questo elenco.',
    deleteTitle: 'Eliminare questo job?',
    deleteBody:
        'Il job viene scartato e non verrà più eseguito. I record su cui stava lavorando mantengono il loro stato attuale.',
    retried: 'Job rimesso in coda',
    deleted: 'Job eliminato',
    retriedMany: '{count} job rimesso in coda|{count} job rimessi in coda',
    deletedMany: '{count} job eliminato|{count} job eliminati',
    retryManyTitle: 'Riprovare {count} job?|Riprovare {count} job?',
    deleteManyTitle: 'Eliminare {count} job?|Eliminare {count} job?',
    empty: 'Nessun job non riuscito',
    emptyHint:
        'Ogni job in background è stato completato o è ancora in fase di nuovo tentativo.',
};
export default failedJobs;

import type { Messages } from '../en';

const failedJobs: Messages['failedJobs'] = {
    title: 'Tareas fallidas',
    description:
        'Tareas en segundo plano que siguieron fallando hasta agotar sus reintentos. Reintente una cuando se haya corregido la causa, o elimínela.',
    showing: 'Se muestran las {shown} más recientes de {total}.',
    allQueues: 'Todas las colas',
    queues: {
        critical: 'Crítica',
        campaigns: 'Campañas',
        ai: 'Ora',
        default: 'Predeterminada',
        bulk: 'Masiva',
        extensions: 'Extensiones',
    },
    columns: {
        type: 'Tarea',
        queue: 'Cola',
        error: 'Último error',
        failedAt: 'Fallo',
        attempts: 'Intentos',
        refs: 'Referencias',
    },
    attempts: '{retried} de {max} reintentos',
    retry: 'Reintentar',
    delete: 'Eliminar',
    retryTitle: '¿Reintentar esta tarea?',
    retryBody:
        'Se ejecuta una vez más ahora. Si vuelve a fallar, regresa directamente a esta lista.',
    deleteTitle: '¿Eliminar esta tarea?',
    deleteBody:
        'La tarea se descarta y no volverá a ejecutarse. Los registros con los que trabajaba conservan su estado actual.',
    retried: 'Tarea puesta de nuevo en cola',
    deleted: 'Tarea eliminada',
    retriedMany:
        '{count} tarea puesta de nuevo en cola|{count} tareas puestas de nuevo en cola',
    deletedMany: '{count} tarea eliminada|{count} tareas eliminadas',
    retryManyTitle: '¿Reintentar {count} tarea?|¿Reintentar {count} tareas?',
    deleteManyTitle: '¿Eliminar {count} tarea?|¿Eliminar {count} tareas?',
    empty: 'No hay tareas fallidas',
    emptyHint:
        'Todas las tareas en segundo plano han terminado o todavía se están reintentando.',
};
export default failedJobs;

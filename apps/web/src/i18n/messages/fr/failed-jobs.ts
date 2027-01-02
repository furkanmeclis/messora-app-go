import type { Messages } from '../en';

const failedJobs: Messages['failedJobs'] = {
    title: 'Tâches en échec',
    description:
        'Tâches d’arrière-plan qui ont échoué jusqu’à épuisement de leurs tentatives. Relancez-en une une fois la cause corrigée, ou supprimez-la.',
    showing: 'Affichage des {shown} plus récentes sur {total}.',
    allQueues: 'Toutes les files',
    queues: {
        critical: 'Critique',
        campaigns: 'Campagnes',
        ai: 'Ora',
        default: 'Par défaut',
        bulk: 'En masse',
        extensions: 'Extensions',
    },
    columns: {
        type: 'Tâche',
        queue: 'File',
        error: 'Dernière erreur',
        failedAt: 'Échec le',
        attempts: 'Tentatives',
        refs: 'Références',
    },
    attempts: '{retried} sur {max} tentatives',
    retry: 'Relancer',
    delete: 'Supprimer',
    retryTitle: 'Relancer cette tâche ?',
    retryBody:
        'Elle s’exécute encore une fois maintenant. Si elle échoue à nouveau, elle revient directement dans cette liste.',
    deleteTitle: 'Supprimer cette tâche ?',
    deleteBody:
        'La tâche est abandonnée et ne s’exécutera plus. Les enregistrements qu’elle traitait conservent leur état actuel.',
    retried: 'Tâche remise en file',
    deleted: 'Tâche supprimée',
    retriedMany: '{count} tâche remise en file|{count} tâches remises en file',
    deletedMany: '{count} tâche supprimée|{count} tâches supprimées',
    retryManyTitle: 'Relancer {count} tâche ?|Relancer {count} tâches ?',
    deleteManyTitle: 'Supprimer {count} tâche ?|Supprimer {count} tâches ?',
    empty: 'Aucune tâche en échec',
    emptyHint:
        'Toutes les tâches d’arrière-plan sont terminées ou encore en cours de nouvelle tentative.',
};
export default failedJobs;

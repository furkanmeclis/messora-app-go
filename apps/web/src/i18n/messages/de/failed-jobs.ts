import type { Messages } from '../en';

const failedJobs: Messages['failedJobs'] = {
    title: 'Fehlgeschlagene Jobs',
    description:
        'Hintergrundjobs, die so lange fehlschlugen, bis keine Wiederholungen mehr übrig waren. Wiederholen Sie einen Job, sobald die Ursache behoben ist, oder löschen Sie ihn.',
    showing: 'Die neuesten {shown} von {total} werden angezeigt.',
    allQueues: 'Alle Warteschlangen',
    queues: {
        critical: 'Kritisch',
        campaigns: 'Kampagnen',
        ai: 'Ora',
        default: 'Standard',
        bulk: 'Massenverarbeitung',
        extensions: 'Erweiterungen',
    },
    columns: {
        type: 'Job',
        queue: 'Warteschlange',
        error: 'Letzter Fehler',
        failedAt: 'Fehlgeschlagen am',
        attempts: 'Versuche',
        refs: 'Bezüge',
    },
    attempts: '{retried} von {max} Wiederholungen',
    retry: 'Wiederholen',
    delete: 'Löschen',
    retryTitle: 'Diesen Job wiederholen?',
    retryBody:
        'Er läuft jetzt noch einmal. Schlägt er erneut fehl, landet er direkt wieder in dieser Liste.',
    deleteTitle: 'Diesen Job löschen?',
    deleteBody:
        'Der Job wird verworfen und nicht erneut ausgeführt. Datensätze, die er bearbeitet hat, behalten ihren aktuellen Stand.',
    retried: 'Job erneut eingereiht',
    deleted: 'Job gelöscht',
    retriedMany: '{count} Job erneut eingereiht|{count} Jobs erneut eingereiht',
    deletedMany: '{count} Job gelöscht|{count} Jobs gelöscht',
    retryManyTitle: '{count} Job wiederholen?|{count} Jobs wiederholen?',
    deleteManyTitle: '{count} Job löschen?|{count} Jobs löschen?',
    empty: 'Keine fehlgeschlagenen Jobs',
    emptyHint:
        'Jeder Hintergrundjob ist entweder abgeschlossen oder wird noch wiederholt.',
};
export default failedJobs;

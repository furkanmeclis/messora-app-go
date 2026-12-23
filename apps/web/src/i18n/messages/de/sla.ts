import type { Messages } from '../en';

const sla: Messages['sla'] = {
    title: 'SLA',
    policies: 'Serviceziele',
    policiesHint: 'Minuten in den Geschäftszeiten. Leer: kein Ziel.',
    conversations: 'Gespräche und jede Priorität',
    firstResponse: 'Erste Antwort',
    nextResponse: 'Nächste Antwort',
    resolution: 'Lösung',
    warnBefore: 'Vorher warnen',
    addPriority: 'Priorität hinzufügen',
    saved: 'Ziele gespeichert.',
    report: 'Verstöße',
    reportHint: 'Verstöße der letzten 30 Tage, nach Tag und Mitglied.',
    noBreaches: 'Keine Verstöße.',
    day: 'Tag',
    member: 'Mitglied',
    breaches: 'Verstöße',
    due: '{kind} {due}',
    breached: '{kind} verletzt',
    paused: '{kind} pausiert',
    window: 'Fenster schließt {when}',
    windowClosed: 'Fenster geschlossen',
    open: 'SLA-Ziele',
};
export default sla;

import type { Messages } from '../en';

const sla: Messages['sla'] = {
    title: 'SLA',
    policies: 'Obiettivi di servizio',
    policiesHint: 'Minuti nell’orario di lavoro. Vuoto: nessun obiettivo.',
    conversations: 'Conversazioni e ogni priorità',
    firstResponse: 'Prima risposta',
    nextResponse: 'Risposta successiva',
    resolution: 'Risoluzione',
    warnBefore: 'Avvisa prima',
    addPriority: 'Aggiungi priorità',
    saved: 'Obiettivi salvati.',
    report: 'Violazioni',
    reportHint: 'Violazioni degli ultimi 30 giorni, per giorno e membro.',
    noBreaches: 'Nessuna violazione.',
    day: 'Giorno',
    member: 'Membro',
    breaches: 'Violazioni',
    due: '{kind} {due}',
    breached: '{kind} violata',
    paused: '{kind} in pausa',
    window: 'La finestra si chiude {when}',
    windowClosed: 'Finestra chiusa',
    open: 'Obiettivi SLA',
    whoIsTold:
        'Prima della scadenza viene avvisata la persona incaricata, cinque minuti dopo i responsabili del reparto. Se l’obiettivo è mancato, vengono avvisati tutti.',
};
export default sla;

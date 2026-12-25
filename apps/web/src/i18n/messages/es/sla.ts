import type { Messages } from '../en';

const sla: Messages['sla'] = {
    title: 'SLA',
    policies: 'Objetivos de servicio',
    policiesHint: 'Minutos en horario laboral. Vacío: sin objetivo.',
    conversations: 'Conversaciones y toda prioridad',
    firstResponse: 'Primera respuesta',
    nextResponse: 'Siguiente respuesta',
    resolution: 'Resolución',
    warnBefore: 'Avisar antes',
    addPriority: 'Añadir prioridad',
    saved: 'Objetivos guardados.',
    report: 'Incumplimientos',
    reportHint: 'Incumplimientos de los últimos 30 días, por día y miembro.',
    noBreaches: 'Sin incumplimientos.',
    day: 'Día',
    member: 'Miembro',
    breaches: 'Incumplimientos',
    due: '{kind} {due}',
    breached: '{kind} incumplida',
    paused: '{kind} en pausa',
    window: 'La ventana cierra {when}',
    windowClosed: 'Ventana cerrada',
    open: 'Objetivos SLA',
    whoIsTold:
        'Antes de que venza un objetivo se avisa a la persona encargada y, cinco minutos después, a los líderes del departamento. Si se incumple se avisa a ambos; si no hay encargado, solo a los líderes. Los objetivos cuentan para los mensajes y tickets que llegan después de definirlos.',
};
export default sla;

import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Tickets',
    empty: 'No hay tickets',
    emptyBody: 'Aquí aparecen los tickets de tus departamentos.',
    number: '#{number}',
    unassigned: 'Sin asignar',
    statuses: {
        open: 'Abierto',
        waiting_customer: 'Esperando al cliente',
        waiting_internal: 'Esperando internamente',
        resolved: 'Resuelto',
        closed: 'Cerrado',
    },
    priorities: {
        low: 'Baja',
        normal: 'Normal',
        high: 'Alta',
        urgent: 'Urgente',
    },
    changeStatus: 'Cambiar estado',
    statusChanged: 'Estado cambiado.',
    write: 'Escribir al cliente',
    writePlaceholder: 'Mensaje',
    send: 'Enviar',
    sent: 'Enviado al cliente.',
    windowClosed:
        'La ventana de 24 horas está cerrada: envía una plantilla aprobada.',
    chooseTemplate: 'Elegir una plantilla',
    openConversation: 'Abrir la conversación',
    notes: 'Notas',
    addNote: 'Añadir una nota',
    noteAdded: 'Nota añadida.',
    sla: {
        due: 'Vence {time}',
        breached: 'SLA incumplido',
        paused: 'SLA en pausa',
        met: 'SLA cumplido',
    },
    window: {
        open: 'Ventana abierta',
        closed: 'Ventana cerrada',
    },
    approvals: {
        title: 'Mis solicitudes de plantillas',
        pending: 'Esperando aprobación',
        approved: 'Aprobada',
        rejected: 'Rechazada',
        cancelled: 'Cancelada',
        expired: 'Caducada',
        reason: 'Motivo: {reason}',
        decideOnWeb: 'Las solicitudes se deciden en el panel web.',
    },
};

export default tickets;

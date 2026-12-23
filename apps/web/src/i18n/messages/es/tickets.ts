import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Tickets',
    description:
        'Solicitudes que necesitan seguimiento, con o sin conversación.',
    notInstalled:
        'Instale la extensión Tickets en el Market para usar tickets.',
    empty: 'No hay tickets.',
    new: 'Abrir ticket',
    created: 'Ticket #{number} abierto.',
    saved: 'Ticket guardado.',
    ofConversation: 'Tickets de esta conversación',
    all: 'Todos',
    mine: 'Míos',
    fields: {
        number: 'N.º',
        subject: 'Asunto',
        status: 'Estado',
        priority: 'Prioridad',
        department: 'Departamento',
        assignee: 'Asignado',
        contact: 'Cliente',
        updated: 'Actualizado',
        nobody: 'Nadie',
        noDepartment: 'Sin departamento',
    },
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
    write: {
        title: 'Escribir al cliente',
        text: 'Mensaje',
        template: 'Plantilla (fuera de la ventana de 24 horas)',
        number: 'Desde el número',
        send: 'Enviar',
        sent: 'Mensaje enviado.',
        windowClosed:
            'La ventana de 24 horas está cerrada: solo se puede enviar una plantilla.',
    },
    notes: {
        title: 'Notas',
        add: 'Añadir nota',
        empty: 'Aún no hay notas.',
    },
    events: {
        title: 'Historial',
        created: 'abrió el ticket',
        status_changed: 'cambió el estado',
        priority_changed: 'cambió la prioridad',
        assignee_changed: 'cambió el asignado',
        department_changed: 'movió el ticket',
        subject_changed: 'cambió el asunto',
        messages_linked: 'vinculó mensajes',
        message_sent: 'escribió al cliente',
        note_added: 'añadió una nota',
        archive_moved: 'movido desde un departamento archivado',
        system: 'Messora',
    },
};
export default tickets;

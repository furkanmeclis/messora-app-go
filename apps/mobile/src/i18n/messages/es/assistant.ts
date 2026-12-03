import type { Messages } from '../en';

const assistant: Messages['assistant'] = {
    title: 'Asistente de IA',
    subtitle:
        'Pregunte sobre su espacio de trabajo. Funciona con los permisos de su rol; los cambios solo se aplican cuando usted los aprueba.',
    newChat: 'Nuevo chat',
    threads: 'Chats',
    noThreads: 'Aún no hay chats.',
    noThreadsBody: 'Haga su primera pregunta para empezar uno.',
    untitled: 'Nuevo chat',
    rename: 'Cambiar nombre',
    renameTitle: 'Cambiar el nombre del chat',
    renameLabel: 'Título',
    renamed: 'Nombre del chat cambiado.',
    remove: 'Eliminar',
    removeTitle: '¿Eliminar este chat?',
    removeBody:
        'Se eliminarán el chat y sus mensajes. Esta acción no se puede deshacer.',
    removed: 'Chat eliminado.',
    chatActions: 'Acciones del chat',
    placeholder: 'Pregunte sobre contactos, conversaciones, plantillas…',
    send: 'Enviar',
    stop: 'Detener',
    disclaimer:
        'El asistente puede equivocarse; compruebe las respuestas importantes. Todo cambio espera su aprobación.',
    thinking: 'Pensando…',
    welcome: {
        title: 'Hola, {name}. ¿En qué puedo ayudarle?',
        body: 'Puedo consultar datos de su espacio de trabajo y preparar cambios para que usted los apruebe.',
    },
    suggestions: {
        unread: {
            title: 'Conversaciones pendientes',
            prompt: '¿Qué conversaciones esperan una respuesta? Resúmelas brevemente.',
        },
        contacts: {
            title: 'Contactos nuevos',
            prompt: '¿Qué contactos se han añadido recientemente? Muéstralos en una tabla.',
        },
        templates: {
            title: 'Plantillas aprobadas',
            prompt: '¿Qué plantillas de mensajes están aprobadas y listas para enviar?',
        },
        campaigns: {
            title: 'Resultados de campañas',
            prompt: '¿Qué tal han funcionado las últimas campañas? Compara sus resultados.',
        },
    },
    tool: {
        running: 'En curso',
        done: 'Hecho',
        error: 'Error',
        pending: 'Espera su aprobación',
        denied: 'Rechazada',
        cancelled: 'No ejecutada',
        items: '{count} elemento|{count} elementos',
        write: 'Modifica datos',
    },
    approval: {
        title: '¿Aprobar esta acción?',
        body: 'El asistente quiere ejecutar «{tool}» en su nombre. Quedará registrado en el registro de auditoría.',
        approve: 'Aprobar y ejecutar',
        deny: 'Rechazar',
    },
    status: {
        cancelled: 'Detenido.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED:
            'Se han agotado los créditos de IA del espacio de trabajo.',
        AI_BUDGET_EXCEEDED:
            'Se ha agotado el presupuesto mensual de IA del espacio de trabajo.',
        AI_BUSY:
            'El proveedor de IA está ocupado. Inténtelo de nuevo en un momento.',
        AI_REFUSED: 'El modelo se ha negado a responder.',
        AI_DISABLED: 'La IA está desactivada para el espacio de trabajo.',
        ASSISTANT_BUSY: 'El asistente aún está respondiendo en este chat.',
        ASSISTANT_RATE_LIMITED:
            'Demasiadas preguntas en un minuto. Espere un momento.',
        ASSISTANT_NOT_CONFIGURED: 'El asistente aún no tiene un modelo de IA.',
        network: 'Se ha perdido la conexión. Inténtelo de nuevo.',
        generic: 'El asistente no ha podido responder. Inténtelo de nuevo.',
    },
    unavailable: {
        ai_disabled: {
            title: 'La IA está desactivada',
            body: 'Un administrador puede activar la IA en la configuración de IA del espacio de trabajo.',
        },
        budget_exceeded: {
            title: 'Se ha agotado el presupuesto mensual de IA',
            body: 'Un administrador puede aumentar el presupuesto en la configuración de IA, o espere al mes que viene.',
        },
        credits_exhausted: {
            title: 'Se han agotado los créditos de IA',
            body: 'El asistente se detiene hasta que se renueven los créditos.',
        },
        not_configured: {
            title: 'El asistente aún no está configurado',
            body: 'Messora aún no ha elegido el modelo de IA del asistente. Inténtelo más tarde.',
        },
        support_session: {
            title: 'No disponible en sesiones de soporte',
            body: 'El asistente solo funciona en las sesiones propias de los miembros.',
        },
        not_in_plan: {
            title: 'No incluido en su plan',
            body: 'El plan del espacio de trabajo no incluye el asistente de IA.',
        },
    },
    copy: 'Copiar',
    copied: 'Copiado.',
};
export default assistant;

import type { Messages } from '../en';

/** The in-panel AI assistant. */
const assistant: Messages['assistant'] = {
    title: 'Asistente de IA',
    subtitle:
        'Pregunte sobre su espacio de trabajo. Funciona con los permisos de su rol; los cambios solo se ejecutan cuando usted los aprueba.',
    open: 'Preguntar al asistente',
    openShort: 'Asistente',
    fullPage: 'Abrir como página',
    close: 'Cerrar',
    newChat: 'Nuevo chat',
    threads: 'Chats',
    noThreads: 'Todavía no hay chats.',
    untitled: 'Nuevo chat',
    rename: 'Cambiar nombre',
    renameTitle: 'Cambiar el nombre del chat',
    renameLabel: 'Título',
    renamed: 'Chat renombrado.',
    remove: 'Eliminar',
    removeTitle: '¿Eliminar este chat?',
    removeBody:
        'Se eliminarán el chat y sus mensajes. Esta acción no se puede deshacer.',
    removed: 'Chat eliminado.',
    placeholder: 'Pregunte por contactos, conversaciones, plantillas…',
    send: 'Enviar',
    stop: 'Detener',
    disclaimer:
        'El asistente puede cometer errores; compruebe las respuestas importantes. Cada cambio espera su aprobación.',
    thinking: 'Pensando…',
    welcome: {
        title: 'Hola, {name}. ¿En qué puedo ayudarle?',
        body: 'Puedo consultar información de su espacio de trabajo y preparar cambios para que usted los apruebe.',
        short: 'Pregunte y lo miro. Los cambios se hacen cuando los aprueba.',
    },
    suggestions: {
        unread: {
            title: 'Conversaciones en espera',
            prompt: '¿Qué conversaciones están esperando respuesta? Resúmalas brevemente.',
        },
        contacts: {
            title: 'Contactos nuevos',
            prompt: '¿Qué contactos se han añadido recientemente? Muéstrelos en una tabla.',
        },
        templates: {
            title: 'Plantillas aprobadas',
            prompt: '¿Qué plantillas de mensajes están aprobadas y listas para enviar?',
        },
        campaigns: {
            title: 'Resultados de campañas',
            prompt: '¿Qué resultados han tenido las últimas campañas? Compare sus resultados.',
        },
        extensions: {
            title: 'Extensiones',
            prompt: '¿Qué extensiones hay?',
        },
        installedExtensions: {
            title: 'Extensiones instaladas',
            prompt: '¿Qué extensiones están instaladas y funcionan sus conexiones?',
        },
        aiProfiles: {
            title: 'Perfiles de IA',
            prompt: '¿Qué perfiles de IA tenemos y a qué números responden?',
        },
        aiProfileHandoff: {
            title: 'Traspaso al equipo',
            prompt: '¿Cuándo pasa la IA una conversación al equipo?',
        },
        supportTickets: {
            title: 'Solicitudes de soporte',
            prompt: '¿Qué solicitudes de soporte tenemos abiertas? Resúmalas.',
        },
        supportWaiting: {
            title: 'Respuestas del soporte',
            prompt: '¿Ha respondido el equipo de soporte de Messora a alguna de nuestras solicitudes?',
        },
    },
    tool: {
        running: 'En ejecución',
        done: 'Hecho',
        error: 'Error',
        pending: 'Espera su aprobación',
        denied: 'Rechazada',
        cancelled: 'No ejecutada',
        items: '{count} elemento|{count} elementos',
        write: 'Modifica datos',
        details: 'Detalles',
        args: 'Argumentos',
        result: 'Resultado',
    },
    approval: {
        title: '¿Aprobar esta acción?',
        body: 'El asistente quiere ejecutar «{tool}» en su nombre. Quedará registrado en el registro de auditoría.',
        approve: 'Aprobar y ejecutar',
        deny: 'Rechazar',
        privacy: 'Declaración de privacidad de «{name}» (versión {version})',
        privacyAccept:
            'Al aprobar, se instala y se acepta la declaración completa para el espacio de trabajo.',
        privacyFull: 'Leer la declaración completa',
    },
    status: {
        cancelled: 'Detenido.',
        maxSteps: 'Detenido tras alcanzar el límite de pasos.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED:
            'Se han agotado los créditos de IA del espacio de trabajo.',
        AI_BUDGET_EXCEEDED:
            'Se ha agotado el presupuesto mensual de IA del espacio de trabajo.',
        AI_BUSY:
            'El proveedor de IA está ocupado. Inténtelo de nuevo en un momento.',
        AI_REFUSED: 'El modelo se ha negado a responder.',
        AI_DISABLED: 'La IA está desactivada en el espacio de trabajo.',
        ASSISTANT_BUSY: 'El asistente todavía está respondiendo en este chat.',
        ASSISTANT_RATE_LIMITED:
            'Demasiadas preguntas en un minuto. Espere un momento.',
        ASSISTANT_NOT_CONFIGURED: 'El asistente aún no tiene un modelo de IA.',
        network: 'Se ha perdido la conexión. Inténtelo de nuevo.',
        gone: 'Este chat ya no existe.',
        generic: 'El asistente no ha podido responder. Inténtelo de nuevo.',
    },
    unavailable: {
        ai_disabled: {
            title: 'La IA está desactivada',
            body: 'Active la IA en la configuración de IA del espacio de trabajo para usar el asistente.',
            action: 'Configuración de IA',
        },
        budget_exceeded: {
            title: 'Se ha agotado el presupuesto mensual de IA',
            body: 'Aumente el presupuesto en la configuración de IA o espere al próximo mes.',
            action: 'Configuración de IA',
        },
        credits_exhausted: {
            title: 'Se han agotado los créditos de IA',
            body: 'El asistente se pausa hasta que los créditos se renueven o se añadan más.',
            action: 'Plan y créditos',
        },
        not_configured: {
            title: 'El asistente aún no está configurado',
            body: 'Messora todavía no ha elegido el modelo de IA del asistente. Inténtelo de nuevo más tarde.',
            action: '',
        },
        support_session: {
            title: 'No disponible en sesiones de soporte',
            body: 'El asistente solo funciona en las sesiones propias de los miembros.',
            action: '',
        },
        not_in_plan: {
            title: 'No incluido en su plan',
            body: 'El asistente de IA se incluye en los planes Growth, Pro y Enterprise.',
            action: 'Ver planes',
        },
    },
    usage: '{credits} créditos',
    via: 'mediante el asistente de IA',
    copy: 'Copiar',
    copied: 'Copiado.',
    tools: '{count} herramienta disponible|{count} herramientas disponibles',
    admin: {
        title: 'Uso del asistente',
        description:
            'Cuánto usa cada espacio de trabajo el asistente de IA del panel: respuestas, llamadas a herramientas, tokens y los créditos de IA que cuestan (sin texto de mensajes).',
        days: 'Últimos {count} días',
        search: 'Buscar espacios de trabajo',
        empty: 'Ningún espacio de trabajo ha usado el asistente en este periodo.',
        cols: {
            tenant: 'Espacio de trabajo',
            tenants: 'Espacios de trabajo',
            members: 'Miembros',
            turns: 'Respuestas',
            toolCalls: 'Llamadas a herramientas',
            tokens: 'Tokens (entrada / salida)',
            credits: 'Créditos',
            cost: 'Coste (USD)',
            errors: 'Errores',
            lastUsed: 'Último uso',
        },
        modelTitle: 'Modelo del asistente de IA',
        modelHint:
            'La clave y el modelo con los que responde el asistente del panel. Si no se elige ninguno, usa el modelo predeterminado de arriba. Las llamadas se pagan con los créditos de IA del espacio de trabajo.',
        model: 'Modelo',
        useDefault: 'Modelo predeterminado',
        toolsHint:
            'Elija un modelo que use bien las herramientas (p. ej., Claude Sonnet, GPT-5): el asistente trabaja con las herramientas de MCP.',
    },
};

export default assistant;

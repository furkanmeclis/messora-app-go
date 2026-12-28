import type { Messages } from '../en';

const dashboard: Messages['dashboard'] = {
    title: 'Resumen',
    greeting: {
        morning: 'Buenos días, {name}',
        afternoon: 'Buenas tardes, {name}',
        evening: 'Buenas noches, {name}',
    },
    greetingPlain: {
        morning: 'Buenos días',
        afternoon: 'Buenas tardes',
        evening: 'Buenas noches',
    },
    heading: {
        waiting:
            '{greeting}. Tiene {count} asunto pendiente|{greeting}. Tiene {count} asuntos pendientes',
        calm: '{greeting}. No tiene nada pendiente',
    },
    summary: {
        campaign: '«{name}» va por el {percent} %.',
        aiOnly: 'En los últimos 7 días la IA respondió sola {count} conversación.|En los últimos 7 días la IA respondió sola {count} conversaciones.',
        waiting: '{name} lleva {age} esperando.',
    },
    figures: {
        title: 'Últimos 7 días',
        compare: 'Comparado con los 7 días anteriores',
        inbound: 'Mensajes recibidos',
        firstResponse: 'Tiempo de primera respuesta',
        readRate: 'Tasa de lectura de campañas',
        aiOnly: 'Respondidas solo por la IA',
        closed: 'Conversaciones cerradas',
        points: '{points} pts',
        faster: '{percent} más rápido',
        slower: '{percent} más lento',
        same: 'Sin cambios',
    },
    live: {
        connected: 'Al día, en directo',
        connecting: 'Conectando…',
        disconnected:
            'Sin conexión en directo; se actualiza cada pocos segundos',
    },
    unavailable: 'No se ha podido cargar el resumen',
    nothingToShow:
        'Su rol no tiene operaciones que seguir. Pida a un administrador acceso a campañas o conversaciones.',
    protect: {
        title: 'Proteja su cuenta',
        body: 'Active la verificación en dos pasos: una contraseña robada no bastará.',
    },
    alerts: {
        failedJobs:
            '{count} tarea en segundo plano agotó sus reintentos.|{count} tareas en segundo plano agotaron sus reintentos.',
        accountStatus: {
            error: 'La cuenta de WhatsApp tiene un problema',
            disabled: 'La cuenta de WhatsApp está desactivada',
            disconnected: 'WhatsApp está desconectado',
            active: 'La cuenta de WhatsApp está activa',
        },
        tokenExpires: 'El token de acceso caduca el {date}',
        budget: 'Se ha agotado el presupuesto mensual de IA; las respuestas de IA están en pausa.',
        accountCheck: 'Revise la cuenta de WhatsApp',
        failedJobsWhere: 'Consúltelos en el panel web',
    },
    campaigns: {
        title: 'Campañas',
        all: 'Todas las campañas',
        progress: '{percent} % · {done} de {total}',
        rate: '{rate}/s',
        eta: 'Quedan {time}',
        spam: '{count} mensaje con envío limitado por Meta (131048)|{count} mensajes con envío limitado por Meta (131048)',
        pause: 'Pausar',
        pausing: 'Pausando…',
        paused: 'Campaña pausada',
        scheduledFor: 'Empieza {at}',
        status: {
            draft: 'Borrador',
            scheduled: 'Programada',
            preparing: 'Preparando',
            running: 'Enviando',
            paused: 'En pausa',
            paused_limit: 'Esperando al límite de mensajes',
            completed: 'Completada',
            cancelled: 'Cancelada',
            failed: 'Fallida',
        },
        counts: {
            read: 'Leídos',
            delivered: 'Entregados',
            sent: 'Enviados',
            unknown: 'Desconocido',
            failed: 'Fallidos',
            skipped: 'Omitidos',
        },
    },
    shortcuts: 'Accesos directos',
    units: { s: 's', m: 'min', h: 'h', d: 'd' },
    showAll: 'Ver todos ({count})',
    showFewer: 'Ver menos',
    times: '{count} veces',
    news: 'De Meta, últimos 7 días',
    attention: {
        title: 'Requiere atención',
        calm: 'Todo está en orden',
        calmBody: 'Los problemas y los clientes en espera aparecen aquí solos.',
        awaiting:
            '{count} cliente espera a una persona|{count} clientes esperan a una persona',
        failedRuns:
            '{count} ejecución de automatización falló en las últimas 24 horas|{count} ejecuciones de automatización fallaron en las últimas 24 horas',
        unassigned:
            '{count} conversación no está asignada a nadie|{count} conversaciones no están asignadas a nadie',
        longest: 'Quien más espera lleva {age}',
        campaignPaused: 'La campaña «{name}» está en pausa',
        campaignsFailed:
            '{count} campaña ha fallado hoy|{count} campañas han fallado hoy',
        setup: 'Termine de configurar su espacio de trabajo',
        setupWhere: 'Continúe en el panel web',
    },
};
export default dashboard;

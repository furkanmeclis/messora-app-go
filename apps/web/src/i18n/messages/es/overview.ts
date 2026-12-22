import type { Messages } from '../en';

const overview: Messages['overview'] = {
    title: 'Resumen',
    refresh: 'Actualizar',
    live: {
        connected: 'En directo',
        connecting: 'Conectando…',
        disconnected: 'Sin conexión',
        // Raw API values, shown as they are in English.
        kinds: {
            text: 'texto',
            image: 'imagen',
            video: 'vídeo',
            audio: 'audio',
            document: 'documento',
            sticker: 'sticker',
            location: 'ubicación',
            contacts: 'contactos',
            interactive: 'interactivo',
            template: 'plantilla',
            reaction: 'reacción',
            revoked: 'mensaje eliminado',
            media_placeholder: 'multimedia',
            unsupported: 'mensaje no compatible',
        },
    },
    ops: {
        unavailable: 'Resumen de operaciones no disponible',
        nothingToShow:
            'Su rol no tiene operaciones que seguir. Pida a un administrador acceso a campañas o conversaciones.',
        loadFailed: 'No se ha podido actualizar el resumen: {message}',
        campaigns: {
            empty: 'No hay campañas enviándose, en pausa ni programadas.',
            all: 'Todas las campañas',
            spam: '{count} error de spam/calidad|{count} errores de spam/calidad',
            pause: 'Pausar',
            scheduledFor: 'Empieza {at}',
            perSecond: '{rate}/s',
        },
    },
    home: {
        greeting: {
            morning: 'Buenos días, {name}',
            afternoon: 'Buenas tardes, {name}',
            evening: 'Buenas noches, {name}',
        },
        heading: {
            waiting:
                '{greeting}. Tiene {count} asunto pendiente|{greeting}. Tiene {count} asuntos pendientes',
            calm: '{greeting}. No tiene nada pendiente',
        },
        list: {
            title: 'Pendiente para usted',
            emptyTitle: 'No tiene nada pendiente ahora mismo',
            emptyBody:
                'Lo que requiera su atención aparecerá aquí en cuanto ocurra.',
            dismiss: 'Ocultar',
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
        cards: {
            sending: 'Enviándose ahora',
            news: 'Novedades de Meta',
            newsEmpty: 'Sin novedades de Meta en los últimos 7 días.',
            times: '{count} vez|{count} veces',
            left: 'quedan {time}',
        },
        rows: {
            people: '{count} cliente espera a una persona|{count} clientes esperan a una persona',
            unassigned:
                '{count} conversación no está asignada a nadie|{count} conversaciones no están asignadas a nadie',
            longest: 'Quien más espera lleva {age}',
            accountStatus: {
                error: 'La cuenta de WhatsApp «{name}» tiene un error',
                disabled: 'La cuenta de WhatsApp «{name}» está desactivada',
                disconnected:
                    'La cuenta de WhatsApp «{name}» está desconectada',
            },
            tokenExpires: 'El token de acceso de «{name}» caduca el {date}',
            accountCheck: 'Revise la cuenta de WhatsApp «{name}»',
            budget: 'El presupuesto mensual de IA se ha agotado ({spent} de {limit}); las respuestas de IA están en pausa',
            budgetNoLimit:
                'El presupuesto mensual de IA se ha agotado ({spent} gastados); las respuestas de IA están en pausa',
            campaignPaused: 'La campaña «{name}» está en pausa',
            campaignsFailed:
                '{count} campaña ha fallado hoy|{count} campañas han fallado hoy',
            runs: '{count} ejecución de automatización ha fallado en las últimas 24 horas|{count} ejecuciones de automatización han fallado en las últimas 24 horas',
            jobs: '{count} tarea en segundo plano agotó sus reintentos|{count} tareas en segundo plano agotaron sus reintentos',
            mfa: 'Active la verificación en dos pasos',
            mfaDetail:
                'Así una contraseña robada no basta para iniciar sesión.',
            setup: 'Termine de configurar su espacio de trabajo',
            sector: 'Sugerencias para su sector',
        },
        actions: {
            inbox: 'Abrir bandeja',
            assign: 'Asignar',
            channels: 'Abrir canales',
            templates: 'Abrir plantillas',
            aiUsage: 'Uso de IA',
            campaign: 'Abrir campaña',
            campaigns: 'Abrir campañas',
            automations: 'Abrir automatizaciones',
            jobs: 'Revisar tareas fallidas',
            mfa: 'Configurar ahora',
            setup: 'Continuar configuración',
            sector: 'Ver sugerencias',
        },
        age: {
            minutes: '{count} minuto|{count} minutos',
            hours: '{count} hora|{count} horas',
            days: '{count} día|{count} días',
        },
        summary: {
            campaign: '«{name}» va por el {percent} %.',
            aiOnly: 'En los últimos 7 días la IA respondió sola {count} conversación.|En los últimos 7 días la IA respondió sola {count} conversaciones.',
            waiting: '{name} lleva {age} esperando.',
        },
    },
    error: {
        title: 'No se ha podido cargar esta página',
        body: 'Inténtelo de nuevo en un momento. Si sigue ocurriendo, contacte con soporte.',
        reference: '(referencia {digest})',
    },
};
export default overview;

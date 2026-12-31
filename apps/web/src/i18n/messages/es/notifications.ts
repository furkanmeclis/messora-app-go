import type { Messages } from '../en';

const notifications: Messages['notifications'] = {
    waiting: {
        title: 'Clientes en espera',
        description:
            'Su equipo recibe un aviso cuando una respuesta tarda: una vez por espera. Cada persona puede desactivar estos avisos para sí.',
        late: 'Un cliente lleva demasiado esperando',
        lateHint:
            'Avisa a la persona responsable de la conversación. Este tiempo decide también qué marca la bandeja como retrasado.',
        untaken: 'Nadie ha tomado la conversación',
        untakenHint:
            'Avisa a los miembros del departamento o, si no hay, a todos los que pueden responder. Cuando la IA pasa un cliente al equipo, este aviso sale al momento y se repite una vez al cabo de una hora. Dos horas antes de que se cierre la ventana de 24 horas de un cliente que espera llega un último aviso.',
        after: 'Después de cuántos minutos',
        minutes: 'minutos',
    },
    title: 'Notificaciones',
    description: 'Todo lo que le ha ocurrido en este espacio de trabajo.',
    bell: 'Notificaciones',
    unread: '{count} notificación sin leer|{count} notificaciones sin leer',
    tabs: {
        notifications: 'Notificaciones',
        activity: 'Actividad en directo',
    },
    filter: {
        all: 'Todas',
        unread: 'Sin leer',
    },
    markAllRead: 'Marcar todo como leído',
    allRead: 'Todas las notificaciones están marcadas como leídas',
    markRead: 'Marcar como leída',
    open: 'Abrir',
    live: {
        messages: '{count} mensaje nuevo|{count} mensajes nuevos',
        others: '{count} notificación nueva|{count} notificaciones nuevas',
    },
    seeAll: 'Ver todas las notificaciones',
    settings: 'Configuración de notificaciones',
    empty: 'Está al día.',
    emptyUnread: 'No hay notificaciones sin leer.',
    loadMore: 'Cargar más',
    loadFailed: 'No se han podido cargar las notificaciones.',
    times: '×{count}',
    groups: {
        today: 'Hoy',
        yesterday: 'Ayer',
        earlier: 'Anteriores',
    },
    categories: {
        routines: 'Lo que Ora hace por sí sola',
        assistant: 'Ora',
        compliance: 'Cumplimiento (İYS)',
        inbox: 'Bandeja de entrada',
        campaigns: 'Campañas',
        contacts: 'Contactos',
        automations: 'Automatizaciones',
        channels: 'Canales',
        billing: 'Plan y facturación',
        support: 'Soporte',
        security: 'Seguridad',
        approvals: 'Aprobaciones',
        templates: 'Plantillas',
        ai: 'IA',
        departments: 'Departamentos',
    },
    kinds: {
        'routine.summary': 'Cuando el resumen de Ora está listo',
        'routine.result': 'Cuando Ora ha terminado una tarea',
        'routine.suggestions':
            'Cuando Ora tiene sugerencias para los perfiles de IA',
        'routine.problem': 'Cuando Ora no pudo hacer una tarea',
        'iys.opt_out': 'Hay que comunicar una baja a İYS',
        'iys.report_due': 'Comunicaciones a İYS a punto de vencer',
        'iys.report_failed': 'No se pudo enviar una comunicación a İYS',
        'iys.connection_failed': 'La conexión con İYS deja de funcionar',
        'conversation.assigned': 'Se me asigna una conversación',
        'conversation.waiting': 'Mi cliente lleva demasiado tiempo esperando',
        'conversation.ai_handoff': 'La IA pasa un cliente al equipo',
        'conversation.unassigned': 'Nadie ha tomado una conversación',
        'conversation.bulk_handover':
            'Se me traspasan las conversaciones de un compañero',
        'conversation.message': 'Hay un mensaje nuevo en mi conversación',
        'note.mention': 'Alguien me menciona en una nota',
        'conversation.handoff': 'Se me transfiere una conversación',
        'campaign.awaiting_approval':
            'Un borrador creado a través de la API espera aprobación',
        'campaign.finished': 'Una campaña termina',
        'campaign.failed': 'Una campaña se detiene por un error',
        'campaign.resumed':
            'Una campaña continúa cuando WhatsApp vuelve a conectarse',
        'campaign.category_changed':
            'Cuando una campaña espera aprobación porque cambió la categoría de la plantilla',
        'campaign.not_resumed':
            'Una campaña no continúa aunque WhatsApp vuelva a estar conectado',
        'answer_review.on': 'Las respuestas del equipo se evalúan desde ahora',
        'answer_review.objection': 'Alguien se opone a una evaluación',
        'answer_review.decided':
            'Se decidió sobre mi objeción a una evaluación',
        'assistant.colleague_question': 'Un colega me pregunta algo',
        'assistant.colleague_answer':
            'Mi pregunta a un colega tuvo respuesta o terminó',
        'assistant.team_question': 'La IA hace una pregunta al equipo',
        'assistant.file_ready': 'Un archivo preparado por Ora está listo',
        'assistant.file_failed': 'Ora no pudo preparar un archivo',
        'import.finished': 'Una importación de contactos termina',
        'automation.failed': 'Una automatización falla',
        'channel.disconnected': 'WhatsApp se desconecta',
        'channel.sync_failed':
            'No se transfirieron los datos de WhatsApp del teléfono',
        'plan.limit_approaching': 'Se acerca un límite del plan',
        'plan.limit_reached': 'Se alcanza un límite del plan',
        'billing.payment_due': 'Hay un pago pendiente',
        'billing.payment_failed': 'Un pago falla',
        'billing.extension_pause': 'Unas extensiones se van a pausar',
        'support.reply': 'El soporte responde a mi solicitud',
        'security.new_login': 'Hay un nuevo inicio de sesión en mi cuenta',
        'approval.requested': 'Alguien pide mi aprobación',
        'approval.decided': 'Se decide mi solicitud de aprobación',
        'template.approved': 'Se aprobó una plantilla',
        'template.rejected': 'Se rechazó una plantilla',
        'template.paused': 'Meta pausó una plantilla',
        'template.disabled': 'Meta desactivó una plantilla',
        'template.quality_dropped': 'Bajó la calidad de una plantilla',
        'template.category_changed':
            'Meta cambia la categoría de una plantilla',
        'ai.access_lost': 'La empresa pierde el acceso a la IA',
        'classifier.unavailable':
            'Su propio sistema de enrutamiento deja de responder',
        'conversation.transferred_in':
            'Se transfiere una conversación a mi departamento o a mí',
        'ticket.assigned': 'Se me asigna un ticket',
        'ticket.customer_replied': 'El cliente escribe sobre mi ticket',
        'sla.warning': 'Se acerca un objetivo de respuesta o resolución',
        'sla.breached': 'Se incumplió un objetivo de respuesta o resolución',
        'conversation.window_closing':
            'La ventana de 24 horas de un cliente se está cerrando',
        'note.department_mention': 'Una nota menciona a mi departamento',
        'partner.credit_low':
            'Los créditos de un cliente se agotan (proveedor)',
        'partner.sends_failed': 'Fallan muchos envíos (proveedor)',
    },
    channels: {
        in_app: 'En el panel',
        push: 'Push del navegador',
        mobile_push: 'App móvil',
        email: 'Correo electrónico',
    },
    locked: 'Siempre activado',
    defaultHint: 'Predeterminado: {value}',
    on: 'activado',
    off: 'desactivado',
    prefs: {
        title: 'Notificaciones',
        description: 'Elija de qué y dónde se le avisa.',
        matrix: '¿Qué quiere recibir y dónde?',
        event: 'Evento',
        matrixHint:
            'Sus preferencias solo se aplican en este espacio de trabajo. Lo que no cambie sigue la configuración predeterminada del espacio de trabajo.',
        saved: 'Configuración de notificaciones guardada.',
        save: 'Guardar',
        reset: 'Usar los valores predeterminados del espacio de trabajo',
        digest: {
            title: '¿Con qué frecuencia recibir los correos?',
            hint: 'Para los eventos con correo activado arriba. El panel y las notificaciones push no cambian.',
            immediate: 'Al momento',
            hourly: 'Cada hora',
            daily: 'Una vez al día',
            immediateHint: 'Un correo aparte para cada evento.',
            hourlyHint: 'Los eventos de la última hora en un solo correo.',
            dailyHint:
                'Los eventos del día en un solo correo, cada mañana a las 08:00.',
            none: 'Ningún evento de arriba se envía por correo, así que no se envían correos.',
            default: 'Valor de la empresa',
        },
        quiet: {
            title: 'Horas de silencio',
            hint: 'Sin notificaciones push del navegador o del móvil ni correos inmediatos entre estas horas ({timezone}). Esperan hasta que terminen las horas de silencio; el panel sigue mostrándolo todo.',
            enable: 'Usar horas de silencio',
            from: 'Desde',
            to: 'Hasta',
        },
    },
    mobile: {
        title: 'App móvil',
        description:
            'Notificaciones en los teléfonos y tabletas en los que ha iniciado sesión en la app de Messora.',
        previews: 'Mostrar vista previa de los mensajes',
        previewsHint:
            'Desactivado: la pantalla de bloqueo solo muestra «Tiene una notificación nueva». Activado: muestra el título y el texto, como el mensaje del cliente.',
        devices:
            '{count} dispositivo recibe notificaciones push.|{count} dispositivos reciben notificaciones push.',
        noDevices:
            'Ningún dispositivo con sesión iniciada recibe notificaciones push. Inicie sesión en la app de Messora y permita las notificaciones.',
        manage: 'Gestionar dispositivos',
    },
    push: {
        title: 'Notificaciones push',
        description:
            'Reciba avisos en este dispositivo aunque Messora no esté abierto. Funciona en Chrome, Edge, Firefox y Safari (macOS, e iOS si se añade a la pantalla de inicio).',
        unavailable:
            'Las notificaciones push aún no están configuradas para Messora.',
        unsupported: 'Este navegador no admite notificaciones push.',
        denied: 'Las notificaciones están bloqueadas para este sitio. Permítalas en la configuración del navegador y vuelva a intentarlo.',
        enable: 'Activar en este dispositivo',
        disable: 'Desactivar en este dispositivo',
        enabled: 'Las notificaciones push están activadas en este dispositivo.',
        test: 'Enviar una prueba',
        testSent:
            'Se ha enviado una notificación de prueba a {count} dispositivo.|Se ha enviado una notificación de prueba a {count} dispositivos.',
        testNone: 'Ningún dispositivo ha recibido la prueba.',
        devices: 'Dispositivos',
        noDevices: 'Aún no hay dispositivos que reciban notificaciones push.',
        thisDevice: 'Este dispositivo',
        remove: 'Quitar',
        removed: 'Dispositivo quitado.',
        lastUsed: 'Último uso: {time}',
        neverUsed: 'Aún no se ha usado',
    },
    workspace: {
        tab: 'Notificaciones',
        title: 'Notificaciones predeterminadas',
        description:
            'Lo que reciben los miembros si no han elegido otra cosa. Cada persona puede cambiar las suyas en Cuenta → Notificaciones.',
        saved: 'Notificaciones predeterminadas guardadas.',
        catalog: 'Predeterminado de Messora',
    },
    admin: {
        title: 'Push web',
        description:
            'El par de claves VAPID con el que se suscriben los navegadores. La clave privada se guarda cifrada y nunca se muestra.',
        enabled: 'Push web activado',
        subject: 'Contacto para los servicios push',
        subjectHint: 'Una dirección mailto: o una URL https://.',
        publicKey: 'Clave pública',
        notConfigured: 'Aún no hay par de claves: al guardar se crea uno.',
        regenerate: 'Crear un nuevo par de claves',
        regenerateHint:
            'Los navegadores suscritos con la clave antigua dejan de recibir notificaciones hasta que las vuelvan a activar.',
        saved: 'Configuración de push web guardada.',
    },
    mobileAdmin: {
        title: 'Push móvil',
        description:
            'Las notificaciones a la app móvil de Messora pasan por el servicio push de Expo (FCM y APNs). El token de acceso se guarda cifrado y nunca se muestra.',
        enabled: 'Push móvil activado',
        accessToken: 'Token de acceso de Expo',
        accessTokenHint:
            'Necesario cuando la seguridad push mejorada está activada en el proyecto de Expo (Expo → Project settings → Access tokens).',
        tokenSet: 'Hay un token de acceso guardado.',
        tokenUnset: 'No hay ningún token de acceso guardado.',
        clearToken: 'Quitar el token de acceso',
        saved: 'Configuración de push móvil guardada.',
    },
    platformPage: {
        nav: 'Notificaciones y correo',
        title: 'Configuración de notificaciones',
        description:
            'Las tres vías por las que Messora llega a las personas: correo, navegador y aplicación móvil.',
    },
};

export default notifications;

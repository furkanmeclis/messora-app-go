import type { Messages } from '../en';

const webhooks: Messages['webhooks'] = {
    pausedEvent: 'en pausa',
    title: 'Webhooks',
    description:
        'Messora envía solicitudes HTTPS firmadas a estas URL cuando ocurren eventos. Verifique la cabecera Messora-Signature con el secreto del endpoint.',
    secret: {
        notice: 'Copie ahora el secreto de firma. Por su seguridad, no se volverá a mostrar. Úselo para verificar la cabecera Messora-Signature de cada solicitud.',
        label: 'Secreto de firma',
        copy: 'Copiar secreto',
        copied: 'Secreto copiado',
    },
    fields: {
        url: 'URL',
        urlPlaceholder: 'https://example.com/hooks/messora',
        urlHint: 'Solo HTTPS. Se rechazan las direcciones de redes privadas.',
        description: 'Descripción',
        descriptionPlaceholder: 'Sincronización con el CRM',
        events: 'Eventos',
        active: 'Activo',
    },
    add: {
        button: 'Añadir endpoint',
        title: 'Añadir un endpoint de webhook',
        description: 'Elija los eventos que debe recibir esta URL.',
        done: 'Listo',
    },
    edit: {
        title: 'Editar endpoint de webhook',
        description:
            'Los cambios se aplican a los eventos emitidos a partir de ahora.',
    },
    columns: {
        endpoint: 'Endpoint',
        events: 'Eventos',
        status: 'Estado',
        secret: 'Secreto',
    },
    active: 'Activo',
    disabled: 'Desactivado',
    deliveries: 'Entregas',
    moreActions: 'Más acciones',
    sendTest: 'Enviar evento de prueba',
    enable: 'Activar',
    disable: 'Desactivar',
    rotateSecret: 'Rotar secreto',
    confirmRotateTitle: '¿Rotar el secreto de firma?',
    confirmRotateBody:
        'Se emite un nuevo secreto. Durante el periodo de solapamiento, cada entrega se firma con ambos secretos (dos valores v1), para que pueda actualizar su receptor sin perder eventos; después, el secreto antiguo deja de funcionar, también para los reintentos de eventos anteriores.',
    grace: 'Mantener válido el secreto antiguo durante',
    graceNone: 'Sin solapamiento (deja de valer al instante)',
    graceDay: '24 horas',
    grace3: '3 días',
    graceWeek: '7 días',
    previousUntil: 'Secreto anterior válido hasta el {date}',
    failing:
        '{count} intento fallido seguido|{count} intentos fallidos seguidos',
    disabledAt: 'Desactivado el {date}',
    reEnable: 'Reactivar',
    confirmDeleteTitle: '¿Eliminar este endpoint?',
    confirmDeleteBody:
        'También se elimina su registro de entregas. Ya no se enviarán eventos a esta URL.',
    rotate: 'Rotar',
    newSecret: 'Nuevo secreto de firma',
    empty: 'Aún no hay endpoints de webhook',
    emptyHint:
        'Añada un endpoint para enviar mensajes, cambios de conversaciones y resultados de campañas a otro sistema.',
    deliveryStatuses: {
        succeeded: 'correcta',
        failed: 'fallida',
        retrying: 'reintentando',
        pending: 'pendiente',
        delivering: 'entregando',
    },
    attempts: '{count} intento|{count} intentos',
    nextTry: 'Próximo intento: {time}',
    eventColumn: 'Evento',
    attemptsColumn: 'Intentos',
    responseColumn: 'Respuesta',
    whenColumn: 'Cuándo',
    details: 'Detalles',
    redeliver: 'Volver a entregar',
    event: 'Evento {id}',
    log: {
        title: 'Registro de entregas',
        status: 'Estado',
        allStatuses: 'Todos los estados',
        succeeded: 'Correctas',
        failed: 'Fallidas',
        retrying: 'Reintentando',
        pending: 'Pendientes',
        refresh: 'Actualizar',
        empty: 'Aún no hay entregas. Envíe un evento de prueba para probar el endpoint.',
    },
    groups: {
        messages: 'Mensajes',
        conversations: 'Conversaciones',
        campaigns: 'Campañas',
        contacts: 'Contactos',
        templates: 'Plantillas',
        partner: 'API de socios',
        other: 'Otros',
    },
    events: {
        message_received: 'Un cliente ha enviado un mensaje.',
        message_auto_reply:
            'Se decidió o corrigió si el mensaje de un cliente es una respuesta automática.',
        message_status:
            'Un mensaje que envió ha cambiado de estado: enviado, entregado, leído o fallido.',
        conversation_assigned:
            'Una conversación se ha asignado a alguien o se ha desasignado.',
        conversation_closed: 'Se ha cerrado una conversación.',
        conversation_reopened:
            'Se ha vuelto a abrir una conversación cerrada (por una persona o por un nuevo mensaje del cliente).',
        campaign_scheduled:
            'Se ha programado una campaña o ha cambiado su hora.',
        campaign_unscheduled:
            'Se ha anulado la programación de una campaña; vuelve a ser un borrador.',
        campaign_started: 'Una campaña ha empezado a enviarse (una vez).',
        campaign_completed:
            'Una campaña ha terminado de enviarse a todos los destinatarios.',
        campaign_failed: 'Una campaña se ha detenido por un error.',
        campaign_cancelled: 'Una campaña se ha cancelado antes de terminar.',
        contact_created:
            'Se ha añadido un contacto en el panel o a través de la API.',
        contact_updated:
            'Se ha modificado un contacto en el panel o a través de la API.',
        contact_opted_out:
            'Un contacto se ha dado de baja de los mensajes de marketing.',
        contact_opted_in:
            'Un contacto ha vuelto a aceptar los mensajes de marketing.',
        template_status:
            'Meta ha aprobado, rechazado, pausado o desactivado una plantilla de mensaje.',
        message_sent:
            'Meta ha enviado la notificación de un subcliente (se cobran sus créditos).',
        message_delivered:
            'Se ha entregado una notificación en el teléfono del destinatario.',
        message_read: 'El destinatario ha leído una notificación.',
        message_failed:
            'Ha fallado una notificación (se devuelven sus créditos).',
        credit_low:
            'Los créditos de un subcliente han bajado de su umbral (una vez por cruce).',
        credit_expired: 'Han caducado algunos créditos de un subcliente.',
        recipient_opted_out:
            'Un destinatario se ha dado de baja (palabra de baja o API).',
        reply_received:
            'Un destinatario ha respondido; la respuesta indica el subcliente al que pertenece.',
        approval_requested:
            'Un miembro pidió la aprobación de la empresa (crear o editar una plantilla).',
        approval_decided:
            'Una solicitud de aprobación fue aprobada, rechazada, o aprobada pero su acción falló.',
        department_created: 'Se creó un departamento.',
        department_updated:
            'Cambiaron los campos, los miembros o la marca de predeterminado de un departamento.',
        department_archived: 'Se archivó un departamento.',
        conversation_routed:
            'Una conversación fue asignada a un departamento por el enrutamiento.',
        conversation_routing_requested:
            'El enrutamiento pregunta a su propio sistema el departamento de una nueva conversación.',
        conversation_transferred:
            'Una conversación fue transferida a otro departamento.',
        ticket_created: 'Se abrió un ticket.',
        ticket_updated:
            'Cambió el asunto, la prioridad, el departamento o el responsable de un ticket.',
        ticket_status_changed: 'Cambió el estado de un ticket.',
        sla_warning:
            'Se acerca un objetivo de respuesta o resolución (extensión SLA).',
        sla_breached:
            'Se superó un objetivo de respuesta o resolución (extensión SLA).',
    },
    form: {
        unavailable:
            'No se envía mientras la extensión {extension} no esté activa.',
        steps: {
            address: 'Dirección',
            events: 'Eventos',
            summary: 'Resumen',
        },
        stepOf: 'Paso {current} de {total}',
        next: 'Continuar',
        back: 'Atrás',
        create: 'Añadir endpoint',
        save: 'Guardar cambios',
        urlErrors: {
            empty: 'Introduzca la URL que recibe los eventos.',
            invalid:
                'Introduzca una URL completa, como https://example.com/hooks/messora.',
            scheme: 'La URL debe empezar por https://.',
            credentials:
                'Quite el nombre de usuario y la contraseña de la URL; verifique las solicitudes con la firma.',
        },
        insecure:
            'Use HTTPS. Las direcciones http:// solo funcionan en instalaciones de desarrollo y se rechazan en producción.',
        privateNetwork:
            'Esta dirección está en una red privada. Messora no entrega ahí salvo que su operador permita esa red (WEBHOOK_ALLOWED_CIDRS).',
        urlHint:
            'Messora envía una solicitud POST firmada a esta URL por cada evento.',
        descriptionHint:
            'Solo para usted: se muestra en la lista de endpoints.',
        search: 'Buscar eventos',
        selectAll: 'Seleccionar todo',
        selectedCount:
            '{count} evento seleccionado|{count} eventos seleccionados',
        groupCount: '{selected}/{total}',
        noMatch: 'Ningún evento coincide con «{query}».',
        noneSelected: 'Elija al menos un evento.',
        example: 'Payload de ejemplo',
        hideExample: 'Ocultar ejemplo',
        examplePayloadOf: 'Payload de ejemplo de {type}',
        copy: 'Copiar',
        copied: 'Copiado',
        summaryTitle: 'Revisar y confirmar',
        summaryUrl: 'URL',
        summaryDescription: 'Descripción',
        summaryNoDescription: 'Sin descripción',
        summaryEvents: 'Eventos',
        activeHint:
            'Los endpoints inactivos conservan su configuración, pero no reciben eventos.',
        createdTitle: 'Endpoint añadido',
        createdBody:
            'Copie el secreto de firma y envíe un evento de prueba para comprobar su receptor.',
        editSecret:
            'El secreto de firma no se vuelve a mostrar. Rótelo para obtener uno nuevo.',
        rotate: 'Rotar secreto…',
        unsaved: 'Tiene cambios sin guardar.',
    },
    test: {
        title: 'Entrega de prueba',
        intro: 'Envía un evento webhook.test solo a este endpoint (también si está inactivo) y muestra la respuesta de su receptor.',
        send: 'Enviar prueba',
        sending: 'Esperando a su receptor…',
        again: 'Enviar de nuevo',
        ok: 'Su receptor ha respondido',
        failed: 'La entrega ha fallado',
        retrying: 'La entrega ha fallado y se volverá a intentar',
        timeout:
            'Aún no hay respuesta. La entrega sigue en cola; consulte el registro de entregas en un momento.',
        status: 'Estado',
        latency: 'Latencia',
        body: 'Cuerpo de la respuesta',
        error: 'Error',
        noBody: 'Cuerpo de la respuesta vacío',
    },
    saved: 'Webhook guardado.',
    enabled: 'Webhook activado.',
    disabledToast: 'Webhook desactivado.',
    deleted: 'Webhook eliminado.',
    testQueued:
        'Evento de prueba en cola. Aparecerá en el registro de entregas en un momento.',
    redeliveryQueued: 'Entrega puesta de nuevo en cola.',
};
export default webhooks;

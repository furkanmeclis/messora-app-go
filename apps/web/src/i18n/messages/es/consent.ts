import type { Messages } from '../en';

const consent: Messages['consent'] = {
    statuses: {
        opted_in: 'Suscrito',
        unknown: 'Desconocido',
        opt_out_requested: 'Baja solicitada',
        opted_out: 'Dado de baja',
        resubscribed: 'Suscrito de nuevo',
    },
    categories: {
        marketing: 'Marketing',
        service: 'Servicio',
        all: 'Ambos',
    },
    categoryHints: {
        marketing: 'Campañas, ofertas y otras plantillas de marketing.',
        service:
            'Plantillas de utilidad y autenticación, como avisos de pedidos y códigos.',
        all: 'Marketing y servicio a la vez.',
    },
    flags: {
        metaStopped: 'Detenido en WhatsApp',
        metaStoppedHint:
            'El cliente eligió «Detener» para sus mensajes de marketing en WhatsApp. El marketing sigue bloqueado hasta que elija «Reanudar» allí.',
        undeliverable: 'No entregable',
        undeliverableHint:
            'Meta no pudo entregar a este número. No se envía nada hasta que el cliente vuelva a escribir.',
        undeliverableCode: 'Error de Meta {code}',
    },
    reasons: {
        contact_deleted: 'Contacto eliminado',
        iys_required: 'Sin consentimiento; İYS requerido',
        iys_ret: 'Rechazado en İYS',
        iys_unknown: 'Sin registro en İYS',
        iys_unavailable: 'İYS no disponible',
        iys_no_consent: 'Sin consentimiento (solo con consentimiento)',
        opted_out: 'Dado de baja',
        meta_marketing_stopped: 'Marketing detenido en WhatsApp',
        undeliverable: 'Número no entregable',
        opt_out_requested: 'Pidió la baja',
        consent_unknown: 'Sin consentimiento registrado',
        replied_after_opt_out: 'Volvió a escribir tras darse de baja',
        authentication_needs_phone:
            'Los códigos de un solo uso necesitan un teléfono',
        no_whatsapp_id: 'No se le puede escribir por WhatsApp',
    },
    reasonHelp: {
        iys_required:
            'Un número turco sin consentimiento de marketing registrado, y la plataforma exige İYS.',
        iys_ret:
            'İYS registra que este número rechazó los mensajes de marketing.',
        iys_unknown: 'İYS no tiene registro del número; se envía con un aviso.',
        iys_unavailable:
            'No se pudo consultar İYS; la campaña espera en lugar de enviar.',
        iys_no_consent:
            'La campaña solo va a quienes dieron su consentimiento y este número turco no tiene consentimiento registrado.',
        opted_out: 'Se dio de baja de este tipo de mensajes.',
        meta_marketing_stopped:
            'Desactivó sus mensajes de marketing en WhatsApp.',
        undeliverable:
            'Meta no pudo entregar al número; volverá a estar disponible cuando el cliente escriba.',
        opt_out_requested:
            'Pidió la baja. El marketing queda en espera hasta que un agente confirme la baja o descarte la solicitud.',
        consent_unknown: 'No consta que haya aceptado recibir marketing.',
        replied_after_opt_out:
            'Se dio de baja, pero volvió a escribir, así que se permite responder en esa conversación.',
        authentication_needs_phone:
            'Las plantillas con códigos de un solo uso solo se envían a números de teléfono, y estas personas ocultan el suyo en WhatsApp.',
        no_whatsapp_id:
            'No tienen número de teléfono y WhatsApp no ha dado a este número una forma de escribirles. Esto cambia en cuanto le escriban.',
    },
    events: {
        opt_in: 'Suscrito',
        opt_out: 'Dado de baja',
        opt_out_requested: 'Pidió la baja',
        resubscribed: 'Suscrito de nuevo',
        unknown: 'Marcado como desconocido',
        meta_marketing_stopped: 'Marketing detenido en WhatsApp',
        meta_marketing_resumed: 'Marketing reanudado en WhatsApp',
        undeliverable: 'Marcado como no entregable por Meta',
        deliverable: 'Disponible de nuevo',
    },
    sources: {
        manual: 'manualmente',
        bulk: 'acción masiva',
        api: 'API',
        import: 'importación',
        keyword: 'palabra clave en un mensaje',
        meta_user_preferences: 'ajuste de WhatsApp',
        imported_from_phone: 'importación desde el teléfono',
        meta_error: 'error de Meta',
        automation: 'automatización',
        inbound: 'mensaje del cliente',
    },
    card: {
        title: 'Suscripción y consentimiento',
        description:
            'Las plantillas de marketing requieren consentimiento de marketing; las de utilidad y autenticación, consentimiento de servicio.',
        change: 'Cambiar consentimiento',
        confirmOptOut: 'Confirmar baja',
        clearRequest: 'Mantener suscripción',
        requestPending:
            'Pidió dejar de recibir mensajes. El marketing está en pausa hasta que confirme la baja o descarte la solicitud.',
        updated: 'actualizado {time}',
        reason: 'Motivo: {reason}',
    },
    dialog: {
        title: 'Cambiar consentimiento',
        description:
            'Cada cambio queda en el historial de consentimiento con su nombre y el motivo.',
        category: 'Categoría',
        status: 'Nuevo estado',
        reason: 'Motivo',
        reasonPlaceholder: 'p. ej., pidió por teléfono no recibir más ofertas',
        reasonRequired: 'Indique por qué se dio de baja el contacto.',
        hardNote:
            'Un cliente que detuvo el marketing en WhatsApp, o un número al que Meta no puede entregar, sigue bloqueado elija lo que elija aquí.',
        save: 'Guardar',
        saved: 'Consentimiento actualizado.',
        permission: '¿Cómo dio su permiso?',
        permissionPlaceholder: 'p. ej. Pidió ofertas en la tienda',
        permissionRequired:
            'Esta persona había rechazado los mensajes. Escriba cómo dio ahora su permiso.',
    },
    history: {
        title: 'Historial de consentimiento',
        empty: 'Aún no hay cambios de consentimiento.',
        emptyRecorded:
            'El estado actual no tiene una entrada en el historial; por ejemplo, el contacto pudo importarse desde un teléfono.',
        loadFailed: 'No se ha podido cargar el historial de consentimiento.',
        by: 'por {name}',
        automatic: 'automáticamente',
        via: 'mediante {source}',
        both: 'ambos',
    },
    filters: {
        marketing: 'Consentimiento de marketing',
        service: 'Consentimiento de servicio',
        reachability: 'Disponibilidad',
    },
    preflight: {
        title: 'Quién recibe este mensaje',
        checking: 'Comprobando el consentimiento de la audiencia…',
        failed: 'No se ha podido comprobar el consentimiento: {message}',
        audience:
            'Su audiencia tiene {n} persona|Su audiencia tiene {n} personas',
        refused: '; {n} han indicado que no quieren mensajes.',
        blockedOnly: '; {n} no pueden recibir este mensaje.',
        allClear: '; todas pueden recibir este mensaje.',
        eligible: '{n} lo recibirán',
        eligibleWarned:
            '{n} lo recibirán, {warned} de ellas con una advertencia',
        blocked: 'No enviados ({n})',
        warned: 'Enviados con advertencia ({n})',
        hard: 'Siempre bloqueados',
        category: {
            marketing:
                'Es una plantilla de marketing: va a quienes dieron su consentimiento de marketing, nunca a quienes lo rechazaron.',
            utility:
                'Es una plantilla de utilidad: quienes rechazaron los mensajes de servicio no la reciben; el consentimiento de marketing no influye.',
            authentication:
                'Es una plantilla de autenticación: quienes rechazaron los mensajes de servicio no la reciben; el consentimiento de marketing no influye.',
        },
        hardNote:
            'Nunca se puede enviar a contactos dados de baja, a clientes que detuvieron su marketing en WhatsApp ni a números no entregables: ningún ajuste, llamada a la API ni automatización lo anula.',
        unknownChoice: {
            title: '¿Quién recibe este mensaje de marketing?',
            only: 'Solo quienes dieron su consentimiento',
            onlyHint: 'Recomendado. El resto de la audiencia queda fuera.',
            include:
                'También {n} persona con consentimiento desconocido|También {n} personas con consentimiento desconocido',
            includeHint:
                'Nada indica que aceptaran recibir marketing. Escríbales solo si tiene su consentimiento por otra vía.',
            blocked:
                'Su configuración de consentimiento no permite nunca el marketing a personas con consentimiento desconocido.',
            confirm:
                'Incluye a {n} persona con consentimiento de marketing desconocido.|Incluye a {n} personas con consentimiento de marketing desconocido.',
        },
        changePolicy: 'Cambiar en la configuración de consentimiento',
        newContacts:
            'Contactos nuevos en esta audiencia: {n}. Aún no cuentan en su plan; contarán cuando les escriba (ahora {used} de {limit}).',
        overContactLimit:
            'Esta campaña supera el límite de contactos de su plan: el límite es {limit}, hay {used} en uso y {n} serían nuevos. Reduzca la audiencia o mejore su plan para iniciarla.',
        noneEligible: 'Nadie de esta audiencia puede recibir esta plantilla.',
    },
    settings: {
        tab: 'Suscripción y consentimiento',
        hardTitle: 'Siempre bloqueados',
        hardBody:
            'Los contactos dados de baja de una categoría, los clientes que detuvieron su marketing en WhatsApp y los números a los que Meta no pudo entregar nunca reciben esos mensajes. Ni la configuración, ni la API, ni las automatizaciones pueden anularlo.',
        unknownTitle: 'Marketing sin consentimiento registrado',
        unknownDescription:
            'Los contactos añadidos manualmente, importados o que escribieron primero a menudo no tienen consentimiento de marketing registrado.',
        unknown: {
            allow: 'Solo por elección expresa',
            allowHint:
                'Las campañas y automatizaciones los dejan fuera, salvo que alguien los incluya a propósito; la campaña muestra cuántos son.',
            block: 'Nunca',
            blockHint:
                'Solo reciben marketing los contactos suscritos o suscritos de nuevo.',
        },
        steps: {
            who: {
                title: '¿Quién recibe mensajes de marketing?',
                description:
                    'Los reciben quienes aceptaron, no quienes se dieron de baja. Usted decide sobre quienes no tienen consentimiento registrado.',
            },
            stop: {
                title: '¿Cómo se da de baja un cliente?',
                description:
                    'Escribiéndole. Las palabras exactas actúan al momento; su equipo confirma las frases dudosas.',
            },
            back: {
                title: '¿Cómo vuelve?',
                description:
                    'Un cliente dado de baja vuelve a suscribirse escribiendo una de estas palabras.',
            },
            reply: {
                title: '¿Qué se le responde?',
                description:
                    'La respuesta automática que confirma la baja o el regreso.',
            },
        },
        keywordsDescription:
            'Los mensajes de los clientes se comparan con estas listas. Se ignoran mayúsculas, minúsculas y tildes; hasta 50 entradas por lista.',
        stop: 'Palabras de baja',
        stopHint:
            'Un mensaje que coincida exactamente con una de ellas da de baja al contacto del marketing de inmediato.',
        request: 'Frases de solicitud de baja',
        requestHint:
            'Un mensaje que contenga una de ellas se marca para que un agente lo confirme; mientras tanto, el marketing se pausa. Las frases habituales como «no me escriban más» se reconocen en seis idiomas sin añadirlas.',
        resume: 'Palabras de nueva suscripción',
        resumeHint:
            'Un mensaje que coincida exactamente con una de ellas vuelve a suscribir al contacto al marketing.',
        confirm: 'Responder con una confirmación',
        confirmHint:
            'Tras una palabra de baja o de nueva suscripción, el contacto recibe esta respuesta en el idioma de su empresa.',
        stopMessage: 'Tras una palabra de baja',
        resumeMessage: 'Tras una palabra de nueva suscripción',
        saved: 'Configuración de consentimiento guardada.',
    },
    notification: {
        optOutRequested: 'Un cliente ha pedido dejar de recibir mensajes.',
        open: 'Abrir conversación',
    },
    statusHints: {
        opt_out_requested:
            'Ha pedido la baja y aún no se ha confirmado. Mientras tanto no se envía marketing.',
        opted_out: 'Definitivo: no se envían mensajes de esta categoría.',
    },
};

export default consent;

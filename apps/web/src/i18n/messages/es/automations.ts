import type { Messages } from '../en';

const automations: Messages['automations'] = {
    status: { active: 'Activa', inactive: 'Inactiva' },
    list: {
        title: 'Automatizaciones',
        description:
            'Responda, etiquete, ramifique y espere automáticamente cuando ocurra algo.',
        emptyTitle: 'Aún no hay automatizaciones',
        emptyDescription:
            'Responda a palabras clave, etiquete contactos o haga un seguimiento tras un tiempo sin mover un dedo.',
        createFirst: 'Crear su primera automatización',
        columns: {
            name: 'Nombre',
            trigger: 'Disparador',
            active: 'Activa',
            runs: 'Ejecuciones',
            lastRun: 'Última ejecución',
            actions: 'Acciones',
        },
        never: 'Nunca',
        runsOf: 'Ejecuciones de {name}',
        edit: 'Editar {name}',
        view: 'Ver {name}',
        activeLabel: 'Activa: {name}',
        readyMade: 'Automatizaciones listas para usar',
        readyMadeHint:
            'No tiene que empezar de cero: el Market ofrece automatizaciones listas para instalar y adaptar.',
        turnOnTitle: '¿Activar «{name}»?',
        turnOnBody:
            'Empieza a funcionar enseguida y puede enviar mensajes a sus clientes.',
        turnOn: 'Activar',
    },
    new: {
        title: 'Nueva automatización',
        description:
            'Elija qué la inicia y qué hace. Permanece desactivada hasta que la active.',
    },
    delete: {
        label: 'Eliminar {name}',
        title: '¿Eliminar «{name}»?',
        description:
            'Las ejecuciones en curso se detienen y también se elimina el historial de ejecuciones. Esta acción no se puede deshacer.',
    },
    toast: {
        created: 'Automatización creada.',
        saved: 'Automatización guardada.',
        on: 'Automatización activada.',
        off: 'Automatización desactivada.',
        deleted: 'Automatización eliminada.',
    },
    editor: {
        backToList: 'Volver a la lista',
        metaTitle: 'Automatización',
        version: 'Versión {version} · {status}',
        editLabel: 'Editar automatización',
        newLabel: 'Nueva automatización',
        untitled: 'Automatización sin título',
        readOnly: 'Puede ver esta automatización, pero no modificarla.',
        redefineWarning:
            'Ha cambiado el disparador o los pasos. Al guardar, esta automatización se detiene para los clientes que están a mitad de ella (por ejemplo, en un paso de espera): no recibirán los mensajes restantes. Los nuevos clientes seguirán el flujo modificado.',
        runHistory: 'Historial de ejecuciones',
        save: 'Guardar cambios',
        create: 'Crear automatización',
        nameRequired: 'Ponga un nombre a la automatización.',
        fixProblems: 'Corrija los campos resaltados.',
    },
    canvas: {
        edge: 'Conexión: {from} → {to}',
        edgeOutput: 'Conexión ({output}): {from} → {to}',
        nodeKeys:
            'Intro abre el paso, Supr lo quita, Escape cancela la selección. Las flechas mueven un paso seleccionado.',
        edgeKeys:
            'Intro selecciona la conexión, Supr la quita, Escape cancela la selección.',
        moved: 'Paso movido.',
        undo: 'Deshacer',
        redo: 'Rehacer',
        autoLayout: 'Ordenar el diseño',
        fullscreen: 'Pantalla completa',
        exitFullscreen: 'Salir de pantalla completa',
        deleteEdge: 'Quitar esta conexión',
        controls: 'Controles de la vista del flujo',
        zoomIn: 'Acercar',
        zoomOut: 'Alejar',
        fitView: 'Ajustar a la pantalla',
        minimap: 'Mapa general',
    },
    palette: {
        title: 'Pasos',
        hint: 'Haga clic para añadir tras el paso seleccionado o arrastre al flujo.',
        add: 'Añadir paso: {step}',
        addStep: 'Añadir paso',
        locked: 'Necesita la extensión {extension}',
        openMarket: 'Abrir en el Market',
    },
    inspector: {
        title: 'Inspector',
        back: 'Volver a la automatización',
        trigger: 'Disparador',
        details: 'Automatización',
        detailsHint: 'Haga clic en un paso del flujo para editarlo.',
        name: 'Nombre',
        namePlaceholder: 'Consulta de precio',
        description: 'Descripción',
        active: 'Activa',
        activeHint: 'Las automatizaciones inactivas nunca se inician.',
        duplicate: 'Duplicar paso',
        delete: 'Eliminar paso',
        many: '{count} paso seleccionado.|{count} pasos seleccionados. Pulse Suprimir para quitarlos.',
        howTo: 'Cómo funciona',
        tipAdd: 'Haga clic en un paso de la lista «Pasos» para añadirlo tras el seleccionado o arrástrelo al flujo.',
        tipConnect:
            'Para conectar dos pasos, arrastre desde el punto inferior de uno hasta el punto superior del otro. A cada paso se llega desde un único lugar.',
        tipBranch:
            'Una condición continúa por «sí» o «no»; lo conectado a «en ambos casos» se ejecuta después de los dos.',
        tipKeys:
            '⌘/Ctrl+S guarda, ⌘/Ctrl+Z deshace, ⇧⌘/Ctrl+Shift+Z rehace, Retroceso o Suprimir quita la selección.',
        count: '{count} de {max} pasos usados.',
        onAfterSave: 'Se activará al guardar',
        offAfterSave: 'Se desactivará al guardar',
    },
    node: {
        trigger: 'Disparador',
        empty: 'Aún sin configurar',
        cleared: 'vaciado',
        emailTo: 'Para {to}',
        waitFor: 'Esperar {duration}',
        muteFor: 'Durante {duration}',
        unknownType: 'Se conserva tal cual',
        more: '(+{count} más)',
        toPool: 'Al grupo común del equipo',
        aiAutoReply: 'La IA responde',
        aiApproval: 'La IA redacta, una persona aprueba',
        aiOff: 'La IA está desactivada: este paso no se ejecutará.',
        aiOffLong:
            'La IA está desactivada para la empresa, así que este paso falla con «IA desactivada» hasta que se active.',
        aiSettings: 'Configuración de IA',
        setupNeeded: 'Requiere configuración',
    },
    outputs: { out: 'Siguiente', yes: 'Sí', no: 'No', next: 'En ambos casos' },
    categories: {
        trigger: 'Disparador',
        message: 'Mensaje',
        data: 'Contacto y bandeja',
        flow: 'Flujo',
        ai: 'IA',
        integration: 'Integración',
    },
    triggers: {
        message_received: {
            label: 'Mensaje recibido',
            description: 'Llega un mensaje de un cliente.',
        },
        new_contact: {
            label: 'Nuevo contacto',
            description: 'Llega el primer mensaje de un contacto.',
        },
        tag_added: {
            label: 'Etiqueta añadida',
            description:
                'Una persona o una integración añade una etiqueta a un contacto.',
        },
        message_status: {
            label: 'Estado del mensaje',
            description: 'Un mensaje saliente se entrega, se lee o falla.',
        },
        conversation_closed: {
            label: 'Conversación cerrada',
            description:
                'Una persona o una integración cierra una conversación.',
        },
        subscription_request: {
            label: 'Solicitud de suscripción',
            description:
                'Un cliente escribe una palabra de baja, una solicitud de baja o una palabra de nueva suscripción (consulte Configuración › Suscripción y consentimiento). El consentimiento ya está actualizado cuando se ejecuta; una automatización no puede enviar marketing a quien se ha dado de baja.',
        },
        window_closing: {
            label: 'Cierre de la ventana',
            description:
                'La ventana de atención al cliente de 24 horas de una conversación se cierra pronto y el mensaje del cliente sigue sin respuesta. Se activa una vez por ventana.',
        },
        no_reply: {
            label: 'Sin respuesta',
            description:
                'Nadie ha respondido durante un tiempo: el cliente tras su mensaje, o el equipo tras el del cliente.',
        },
        campaign_reply: {
            label: 'Respuesta a campaña',
            description: 'Un cliente responde a un mensaje de campaña.',
        },
        template_button: {
            label: 'Botón de plantilla',
            description:
                'Un cliente toca, en un mensaje de campaña, un botón que tiene asignada esta automatización.',
        },
        reaction: {
            label: 'Reacción',
            description:
                'Un cliente reacciona a un mensaje, de forma positiva (👍, ❤️ …) o negativa (👎, 😡 …).',
        },
        ai_escalation: {
            label: 'Escalado de la IA',
            description: 'La IA pasa una conversación a una persona.',
        },
        extension_event: {
            label: 'Evento de extensión',
            description:
                'Una extensión instalada informa de un evento, por ejemplo un pedido nuevo o actualizado en una tienda conectada.',
        },
    },
    trigger: {
        cooldownDefault:
            'Fijado en 1 hora para que la misma persona no reciba una respuesta con cada mensaje; puede cambiarlo.',
        cooldownNone:
            'Fijado en 0: el cliente recibe esta respuesta con cada mensaje que escribe. Si no lo desea, elija por ejemplo 1 hora.',
        when: 'Cuándo',
        message: 'Mensaje',
        keywords: 'Palabras clave',
        keywordsHint:
            'Coincide cualquier palabra clave; no se distinguen mayúsculas y minúsculas. Hasta {max}.',
        onNumber: 'En el número',
        anyNumber: 'Cualquier número',
        tagHint: 'Las importaciones de CSV no activan este disparador.',
        status: 'Estado',
        campaign: 'Campaña',
        anyCampaign: 'Cualquier mensaje',
        oneCampaign: 'Una campaña',
        campaignHint: 'Limitar a los mensajes de una campaña.',
        subscription: 'Solicitud',
        subscriptionHint:
            'Las listas de palabras clave se configuran en Configuración › Suscripción y consentimiento.',
        cooldown: 'Tiempo de espera por contacto',
        cooldownHint:
            'Como máximo una ejecución por contacto en este tiempo; 0 significa sin límite.',
        windowMinutes: 'Antes de que se cierre la ventana',
        windowMinutesHint:
            'De 5 minutos a 23 horas antes de que se cierre la ventana de 24 horas (por defecto {minutes} minutos).',
        includeAnswered: 'También si el equipo respondió el último',
        includeAnsweredHint:
            'Desactivado: solo cuando el último mensaje del cliente está sin responder.',
        windowGuidance:
            'Regla de Meta: solo un mensaje del cliente vuelve a abrir la ventana. Úselo para dar al cliente una respuesta realmente útil (o para avisar a su equipo); nunca envíe mensajes de relleno para «mantener la ventana abierta».',
        noReplyFrom: 'Quién no ha respondido',
        noReply: {
            customer: 'El cliente (tras nuestro mensaje)',
            agent: 'El equipo (tras el mensaje del cliente)',
        },
        noReplyMinutes: 'Tiempo de espera',
        includeCampaigns: 'Contar los mensajes de campaña como nuestros',
        includeCampaignsHint:
            'Desactivado: solo los mensajes de conversación inician la espera, no los envíos de campañas.',
        reaction: 'Reacción',
        reactionHint:
            'Reacciones con emoji (👍 ❤️ 🙏 … positivas, 👎 😡 💔 … negativas) y reacciones a campañas: un botón de respuesta rápida asignado, la clasificación de la respuesta por la IA o una etiqueta manual. Una vez por destinatario y polaridad.',
        reasons: 'Motivos de escalado',
        reasonsHint: 'Ninguno seleccionado: cualquier motivo.',
    },
    reactions: {
        any: 'Positiva o negativa',
        positive: 'Positiva',
        negative: 'Negativa',
    },
    escalationReasons: {
        customer_request: 'El cliente pidió una persona',
        no_answer: 'La IA no tenía respuesta',
        low_confidence: 'La IA no estaba segura',
        critical_intent: 'Intención crítica',
        unauthorized_action: 'Acción no permitida',
        window_closed: 'Ventana cerrada',
        ai_error: 'Error de la IA',
    },
    match: {
        any: 'Cualquier mensaje',
        contains: 'Contiene una palabra clave',
        exact: 'Es exactamente una palabra clave',
        starts_with: 'Empieza por una palabra clave',
    },
    messageStatus: { delivered: 'Entregado', read: 'Leído', failed: 'Fallido' },
    subscription: {
        any: 'Cualquier solicitud',
        stop: 'Palabra de baja (dado de baja)',
        request: 'Solicitud de baja (por confirmar)',
        resume: 'Palabra de nueva suscripción',
    },
    summary: {
        anyMessage: 'Cuando llega cualquier mensaje',
        message: {
            contains: 'Cuando un mensaje contiene {words}',
            exact: 'Cuando un mensaje es exactamente {words}',
            starts_with: 'Cuando un mensaje empieza por {words}',
        },
        or: 'o',
        orMore: 'o {count} más',
        onNumber: ' en {number}',
        oneNumber: 'Un número',
        newContact: 'Cuando un nuevo contacto escribe por primera vez',
        tagAdded: 'Cuando se añade la etiqueta «{tag}» a un contacto',
        status: {
            delivered: 'Cuando se entrega un mensaje saliente',
            read: 'Cuando se lee un mensaje saliente',
            failed: 'Cuando falla un mensaje saliente',
        },
        inCampaign: ' en la campaña «{campaign}»',
        inOneCampaign: ' en una campaña',
        conversationClosed: 'Cuando se cierra una conversación',
        subscription: {
            any: 'Cuando un cliente pide dejar de recibir o volver a recibir mensajes',
            stop: 'Cuando un cliente escribe una palabra de baja',
            request: 'Cuando un cliente pide dejar de recibir mensajes',
            resume: 'Cuando un cliente escribe una palabra de nueva suscripción',
        },
        unknown: 'Cuando ocurre {type}',
        cooldown: ' (como máximo una vez por contacto cada {duration})',
        windowClosing:
            'Cuando la ventana de 24 horas se cierra en {duration} y el cliente espera respuesta',
        noReplyCustomer: 'Cuando el cliente no ha respondido en {duration}',
        noReplyAgent: 'Cuando el equipo no ha respondido en {duration}',
        campaignReply: 'Cuando un cliente responde a un mensaje de campaña',
        templateButton:
            'Cuando un cliente toca su botón de plantilla en una campaña',
        reaction: {
            any: 'Cuando un cliente reacciona a un mensaje',
            positive: 'Cuando un cliente reacciona de forma positiva',
            negative: 'Cuando un cliente reacciona de forma negativa',
        },
        aiEscalation: 'Cuando la IA pasa una conversación a una persona',
        aiEscalationFor:
            'Cuando la IA pasa una conversación a una persona ({reasons})',
        extensionEvent: 'Cuando {extension}: {event}',
        withParams: ' ({params})',
        onConnection: ' en {connection}',
        oneConnection: ' en una conexión',
    },
    duration: {
        seconds: '{count} segundo|{count} segundos',
        minutes: '{count} minuto|{count} minutos',
        hours: '{count} hora|{count} horas',
        days: '{count} día|{count} días',
    },
    units: {
        seconds: 'segundos',
        minutes: 'minutos',
        hours: 'horas',
        days: 'días',
    },
    steps: {
        reply: {
            label: 'Responder',
            hint: 'Mensaje libre (solo dentro de la ventana de 24 horas).',
        },
        send_template: {
            label: 'Enviar plantilla',
            hint: 'Un mensaje de plantilla aprobada.',
        },
        add_tag: {
            label: 'Añadir etiqueta',
            hint: 'Añade una etiqueta al cliente.',
        },
        remove_tag: {
            label: 'Quitar etiqueta',
            hint: 'Quita una etiqueta del cliente.',
        },
        add_to_group: {
            label: 'Añadir al grupo',
            hint: 'Añadir el contacto a un grupo.',
        },
        set_field: {
            label: 'Establecer campo',
            hint: 'Cambiar el nombre, el correo electrónico o una variable personalizada.',
        },
        http_request: {
            label: 'Solicitud web (HTTP)',
            hint: 'Envía información a otro programa (dirección https://, espera 15 s como máximo).',
        },
        send_email: {
            label: 'Enviar correo electrónico',
            hint: 'Requiere tener SMTP configurado.',
        },
        delay: {
            label: 'Esperar',
            hint: 'Pausar la ejecución (1 s – 30 días).',
        },
        assign: {
            label: 'Asignar conversación',
            hint: 'Asignar o desasignar la conversación.',
        },
        close_conversation: {
            label: 'Cerrar conversación',
            hint: 'Cierra la conversación.',
        },
        mute: {
            label: 'Silenciar automatizaciones',
            hint: 'No se inicia ninguna automatización para el contacto (1 min – 90 días).',
        },
        condition: {
            label: 'Condición',
            hint: 'Ramificar en caminos de sí y no.',
        },
        handoff_to_human: {
            label: 'Pasar a una persona',
            hint: 'Entregar la conversación a un miembro del equipo o al grupo común del equipo y avisarles.',
        },
        handoff_to_ai: {
            label: 'Pasar a la IA',
            hint: 'Dejar que el perfil de IA del número responda la conversación.',
        },
        add_internal_note: {
            label: 'Nota interna',
            hint: 'Una nota para el equipo; nunca se envía al cliente.',
        },
        transfer_to_department: {
            label: 'Transferir a un departamento',
            hint: 'Mueve la conversación a otro departamento (modo Departamentos).',
        },
        ai_generate_message: {
            label: 'IA: redactar un mensaje',
            hint: 'La IA redacta un mensaje a partir de su instrucción.',
        },
        ai_analyze_message: {
            label: 'IA: analizar mensaje',
            hint: 'Sentimiento y un breve resumen del mensaje del cliente.',
        },
        ai_detect_intent: {
            label: 'IA: detectar intención',
            hint: 'Elige una de sus intenciones (u «other»).',
        },
        ai_extract_fields: {
            label: 'IA: recopilar datos',
            hint: 'Escribe en el contacto los datos que dio el cliente (IA, sin verificar).',
        },
        ai_classify_segment: {
            label: 'IA: elegir segmento',
            hint: 'Asigna el contacto a una de sus etiquetas o grupos.',
        },
        ai_auto_reply: {
            label: 'IA: respuesta automática',
            hint: 'Una respuesta con el perfil de IA del número y sus reglas de transferencia.',
        },
        ai_route_to_agent: {
            label: 'IA: derivar a un agente',
            hint: 'Pasa la conversación a una persona con un resumen de la IA.',
        },
        ai_build_profile: {
            label: 'IA: crear perfil del cliente',
            hint: 'Mantiene un breve perfil del cliente en el contacto.',
        },
        extension_action: {
            label: 'Acción de extensión',
            hint: 'Una extensión instalada actúa en la aplicación conectada, por ejemplo añadiendo una nota a un pedido.',
        },
    },
    contactFields: {
        name: 'Nombre',
        email: 'Correo electrónico',
        var: 'Variable {n}',
    },
    conditionFields: {
        message_body: 'Texto del mensaje',
        message_type: 'Tipo de mensaje',
        contact_name: 'Nombre del contacto',
        contact_email: 'Correo electrónico del contacto',
        contact_phone: 'Teléfono del contacto',
        var: 'Campo «Variable {n}» del contacto',
        contact_tag: 'Etiquetas del contacto',
        contact_opted_out: 'El contacto se ha dado de baja',
        contact_came_from_ad: 'Llegó desde un anuncio',
        contact_ad_source_id: 'ID del anuncio',
        conversation_window_open: 'Ventana de 24 horas abierta',
        conversation_replied_from_phone:
            'Último mensaje del cliente respondido desde el teléfono',
        conversation_department: 'Departamento de la conversación (código)',
        event_tag: 'Etiqueta añadida (disparador)',
        event_status: 'Estado del mensaje (disparador)',
        event_subscription: 'Solicitud de suscripción (disparador)',
        event_reaction: 'Reacción (disparador)',
        event_reason: 'Motivo de escalado (disparador)',
        runVar: 'Resultado de la IA: {name}',
        runVarOption: 'Resultado de un paso de IA anterior',
        eventData: 'Valor del evento {name}',
        eventVar: '{label} (evento)',
        message_outside_hours: 'Hora del mensaje (horario laboral)',
    },
    operators: {
        contains: 'contiene',
        not_contains: 'no contiene',
        equals: 'es igual a',
        not_equals: 'no es igual a',
        starts_with: 'empieza por',
        is_set: 'tiene valor',
        is_not_set: 'no tiene valor',
        is_true: 'es verdadero',
        is_false: 'es falso',
        has_tag: 'tiene la etiqueta',
        not_has_tag: 'no tiene la etiqueta',
        outside_hours: 'fuera del horario laboral',
        inside_hours: 'dentro del horario laboral',
    },
    fields: {
        transferTo: 'Departamento',
        transferHint:
            'La conversación se mueve como una transferencia de la automatización.',
        transferNote: 'Nota para el departamento',
        anotherDepartment: 'Otro departamento',
        message: 'Mensaje',
        replyHint:
            'Solo se envía dentro de la ventana de 24 horas; si no, se omite el paso.',
        tag: 'Etiqueta',
        addTagHint:
            'La etiqueta que recibe el cliente. Elija una de las suyas o escriba un nombre nuevo; se crea si hace falta.',
        group: 'Grupo',
        chooseGroup: 'Elija un grupo',
        noGroups: 'No hay grupos disponibles',
        unknownGroup: 'Grupo desconocido',
        field: 'Campo',
        value: 'Valor',
        valueHint: 'Déjelo vacío para vaciar el campo.',
        to: 'Para',
        toPlaceholder: 'equipo@example.com o {{email}}',
        subject: 'Asunto',
        body: 'Cuerpo',
        emailHint: 'Requiere SMTP; sin él, se omite el paso.',
        waitFor: 'Esperar',
        delayHint:
            'De 1 segundo a 30 días. La espera sobrevive a los reinicios.',
        muteFor: 'Silenciar automatizaciones durante',
        muteHint:
            'Mientras tanto, no se inicia ninguna automatización para este contacto (de 1 minuto a 90 días).',
        assignTo: 'Asignar la conversación a',
        unassign: 'Nadie (desasignar)',
        me: '{name} (yo)',
        anotherUser: 'Otro usuario',
        assignHint:
            'Se omite si la persona ya no está activa o si no hay conversación.',
        assignHintLimited:
            'Solo quienes gestionan usuarios pueden elegir aquí a un miembro del equipo.',
        closeHint:
            'Cierra la conversación del contacto. Se omite si no hay ninguna.',
        unknownStep:
            'El editor no conoce este tipo de paso; se conserva tal cual.',
        if: 'Si',
        operator: 'Operador',
        caseHint:
            'Las comparaciones de texto no distinguen mayúsculas y minúsculas.',
        yesHint:
            'Sí: los pasos conectados aquí se ejecutan cuando la condición es verdadera.',
        noHint: 'No: los pasos conectados aquí se ejecutan cuando es falsa.',
        nextHint:
            'En ambos casos: los pasos conectados aquí se ejecutan después, tanto si la respuesta fue sí como no.',
        method: 'Método',
        url: 'URL',
        urlHint:
            'Solo https. Las direcciones privadas e internas están bloqueadas; tiempo límite de 15 s.',
        headers: 'Cabeceras',
        noHeaders: 'Sin cabeceras.',
        headerName: 'Nombre de la cabecera {n}',
        headerValue: 'Valor de la cabecera {n}',
        headerValueHint: 'Valor (se permiten marcadores)',
        removeHeader: 'Quitar cabecera {n}',
        addHeader: 'Añadir cabecera',
        bodyHint: 'Se envía como application/json si existe.',
        template: 'Plantilla',
        chooseTemplate: 'Elija una plantilla aprobada',
        notApproved: '{name} (no aprobada)',
        templateName: 'Nombre de la plantilla',
        language: 'Idioma',
        noTemplates: 'Aún no hay plantillas aprobadas.',
        cannotListTemplates:
            'No puede ver la lista de plantillas; introduzca el nombre y el idioma exactos.',
        headerVariables: 'Variables del encabezado',
        bodyVariables: 'Variables del cuerpo',
        includeUnknown: 'Enviar también si el consentimiento es desconocido',
        includeUnknownHint:
            'Sin esta opción, una plantilla de marketing solo va a quienes dieron su consentimiento; para el resto se omite el paso. Quien la rechazó no la recibe nunca.',
        templateHint:
            'Se omite la plantilla si una variable resulta en un valor vacío o si el contacto se ha dado de baja.',
        aiMode: 'La IA',
        aiModes: {
            auto_reply: 'Responde por sí misma',
            awaiting_approval: 'Redacta respuestas para su aprobación',
        },
        aiModeHint:
            'Se omite si el número no tiene un perfil de IA activo o si la IA está desactivada.',
        note: 'Nota',
        noteHint: 'Solo la ve su equipo, en la cronología de la conversación.',
        forAI: 'Instrucción para la IA',
        forAIHint: 'La IA lee esta nota como una instrucción del equipo.',
        prompt: '¿Qué debe decir el mensaje?',
        promptPlaceholder:
            'Agradece a {{first_name}} el pedido y pregunta si ha llegado todo bien.',
        output: 'Resultado',
        outputs: {
            variable: 'Guardarlo en una variable',
            send: 'Enviarlo como respuesta',
        },
        outputHint:
            'Una respuesta solo se envía dentro de la ventana de 24 horas. En cualquier caso, el texto está disponible como {{var:…}}.',
        intents: 'Intenciones',
        intentsHint:
            'Palabras en minúsculas con _ (p. ej. order_status, human_request). «other» se añade automáticamente.',
        intentBranchTip:
            'Consejo: ramifique según el resultado con una condición sobre {variable} después de este paso.',
        autoReplyHint:
            'El perfil de IA del número redacta una respuesta (se aplican sus reglas de aviso y transferencia). Sin un perfil activo, el paso falla.',
        attribute: 'Atributo del contacto',
        attributeHint:
            'El perfil se guarda en este atributo (por defecto ai_profile), marcado como «IA, sin verificar».',
        handoffTo: 'Entregar la conversación a',
        pool: 'El grupo común del equipo (cualquiera)',
        handoffHint: 'Se les avisa. Una persona puede tomarla del grupo común.',
        handoffNote: 'Nota para la persona (opcional)',
        routeHint:
            'La IA resume la conversación para la persona; si no puede, se elabora un resumen a partir de los mensajes.',
        variable: 'Nombre de la variable',
        variableHint:
            'Use el resultado como {{var:{name}}} o en una condición.',
        aiWrites: 'Escribe {vars}.',
        extraPrompt: 'Instrucción adicional (opcional)',
        extraPromptHint: 'Cualquier cosa que la IA deba saber para este paso.',
        extractFields: 'Datos que recopilar',
        extractKey: 'Campo {n}',
        extractLabel: 'Descripción para la IA',
        removeField: 'Quitar campo {n}',
        addField: 'Añadir campo',
        extractHint:
            'Solo se escribe lo que el cliente indicó, marcado como «IA, sin verificar». Requiere que el perfil de IA permita actualizar campos del contacto.',
        segmentKind: 'Elegir entre',
        byTags: 'Etiquetas',
        byGroups: 'Grupos',
        segmentGroups: 'Grupos entre los que elegir',
        segmentTags: 'Etiquetas entre las que elegir',
        segmentHint:
            'La IA elige como máximo uno; ninguno si no encaja ninguno.',
        retry: 'Reintentar si falla',
        retryMax: 'Reintentos',
        retryBackoff: 'Espera antes del primer reintento',
        retryHint:
            '0 = sin reintentos. La espera se duplica en cada reintento (como máximo 1 hora). Los mensajes nunca se envían dos veces.',
        conditionVarHint:
            'Una variable que un paso de IA escribió antes en esta ejecución (p. ej. intent, sentiment).',
        workingHours: 'Horario laboral',
        workingHoursHint:
            'En la zona horaria de su espacio de trabajo. Durante las horas de silencio, la respuesta se envía cuando terminan.',
        opensAt: '{day}, apertura',
        closesAt: '{day}, cierre',
    },
    picker: {
        change: 'Cambiar',
        title: '¿Qué inicia esta automatización?',
        description: 'Elige un evento de Messora o de una extensión instalada.',
        search: 'Buscar disparadores',
        builtin: 'Messora',
        empty: 'Ningún disparador coincide con «{query}».',
        noExtensions:
            'Instala una integración como WooCommerce desde el Market para iniciar automatizaciones con sus eventos.',
        openMarket: 'Abrir el Market',
        notInstalled:
            'La extensión de este evento ya no está instalada. Elige otro disparador o vuelve a instalar la extensión.',
        chooseEvent: 'Elige el evento.',
        eventOptions: 'Opciones del evento',
    },
    inputs: {
        names: {
            name: 'Nombre del cliente',
            first_name: 'Solo el primer nombre del cliente',
            phone: 'Número de teléfono',
            email: 'Correo electrónico',
            message: 'Mensaje del cliente',
            attr: 'Campo personalizado del contacto',
            var: 'Resultado de un paso anterior',
        },
        insert: 'Insertar',
        insertInto: 'Insertar marcador en {label}',
        placeholders: 'Dato que se inserta',
        durationRange: 'Elija entre {min} y {max}.',
        unitOf: 'Unidad de {label}',
        keywordPlaceholder: 'Escriba una palabra y pulse Enter',
        removeKeyword: 'Quitar la palabra clave {keyword}',
        eventValues: 'Valores del evento',
    },
    problems: {
        department: 'Elija un departamento.',
        noSteps: 'Añada al menos un paso y conéctelo al disparador.',
        tooMany: 'Una automatización puede tener como máximo {max} pasos.',
        orphan: 'Sin conectar: conéctelo o elimínelo.',
        tooDeep: 'Las condiciones se pueden anidar como máximo {max} niveles.',
        noBranch: 'Conecte un paso de «sí» o «no».',
        text: 'Escriba el mensaje.',
        template: 'Elija una plantilla.',
        tag: 'Introduzca una etiqueta.',
        group: 'Elija el grupo.',
        url: 'Use una URL https://.',
        email: 'El correo electrónico necesita destinatario, asunto y cuerpo.',
        delay: 'Espere entre 1 segundo y 30 días.',
        mute: 'Silencie entre 1 minuto y 90 días.',
        conditionValue: 'La condición necesita un valor.',
        windowMinutes:
            'Elija de 5 minutos a 23 horas antes de que se cierre la ventana.',
        noReplyMinutes: 'Espere de 5 minutos a 30 días.',
        retryMax: 'Los reintentos van de 0 a 10.',
        retryBackoff: 'Espere de 1 segundo a 1 hora antes de un reintento.',
        variable:
            'Un nombre de variable consta de letras minúsculas, dígitos y _ (hasta 40) y empieza por una letra.',
        note: 'Escriba la nota (hasta 4000 caracteres).',
        handoffNote: 'La nota está limitada a 500 caracteres.',
        prompt: 'Escriba qué debe decir el mensaje.',
        intents: 'Indique de 1 a 20 intenciones.',
        intentName:
            'Una intención consta de letras minúsculas, dígitos y _ (hasta 40); «other» va implícito.',
        extractFields:
            'Elija de 1 a 20 campos: name, email, var1–var5 (Variable 1–5) o attr:<nombre> (campo personalizado).',
        segment:
            'Indique de 1 a 20 etiquetas o grupos entre los que elegir (no ambos).',
        attribute:
            'La clave del atributo consta de letras, dígitos, _ . - (hasta 64).',
        extensionEvent: 'Elige el evento.',
        extensionAction: 'Elige la acción.',
        paramRequired: 'Esta opción es obligatoria.',
        paramTooLong: 'Como máximo {max} caracteres.',
        paramPlaceholders: 'Esta opción no admite marcadores.',
        workingHours:
            'Elija al menos un día y escriba las horas como 09:00; el cierre debe ser posterior a la apertura.',
        placeholder:
            '{name} no se puede rellenar y llegaría mal al cliente. Elija un campo del menú «Insertar».',
    },
    extension: {
        event: 'Evento',
        chooseEvent: 'Elige un evento',
        noEvents: 'Ninguna extensión instalada informa de eventos',
        action: 'Acción',
        chooseAction: 'Elige una acción',
        noActions: 'Ninguna extensión instalada ofrece acciones',
        connection: 'Conexión',
        anyConnection: 'Cualquier conexión',
        triggeringConnection: 'La conexión del evento que inició la ejecución',
        connectionHint:
            'Limita a una conexión, por ejemplo una de varias tiendas.',
        actionConnectionHint:
            'Sin elegir, la acción usa la conexión de la que vino el evento que la inició; elige una si la automatización empieza con otro disparador.',
        unknownConnection: 'Otra conexión',
        unknownPoint: '{extension}: {id} (no instalada)',
        notInstalled:
            'Esta extensión o acción ya no está instalada; sus opciones se conservan tal cual.',
        noConnections:
            'Esta extensión aún no tiene conexión. Conéctala primero en Extensiones.',
        any: 'Cualquiera',
        notSet: 'Sin definir',
        yes: 'Sí',
        no: 'No',
        variables: 'Valores de este evento',
        variablesHint:
            'Insértalos en textos y variables de plantilla como {{event:…}} (menú Insertar) o compáralos en una condición («… (evento)»).',
        actionResultHint:
            'La ejecución continúa sin esperar el resultado; el resultado se registra en el log.',
    },
    setup: {
        title: 'Termine la configuración para activar esta automatización:',
        blocksActive:
            'Esta automatización aún necesita configuración (vea los pasos marcados) antes de poder activarse.',
    },
    runs: {
        undelivered: 'Un mensaje no llegó al cliente',
        delivery: {
            onTheWay: 'En camino',
            sent: 'Enviado',
            delivered: 'Entregado',
            read: 'Leído',
            unknown: 'Entrega desconocida',
            undelivered: 'No entregado',
        },
        metaTitle: 'Ejecuciones de la automatización',
        title: 'Ejecuciones · {name}',
        back: 'Automatización',
        emptyTitle: 'Aún no hay ejecuciones',
        emptyDescription:
            'Cada vez que el disparador se activa para un contacto, aquí aparecen la ejecución y cada paso ejecutado.',
        columns: {
            status: 'Estado',
            contact: 'Contacto',
            started: 'Inicio',
            finished: 'Fin',
            error: 'Error',
        },
        status: {
            queued: 'En cola',
            running: 'En ejecución',
            waiting: 'En espera',
            completed: 'Completada',
            failed: 'Fallida',
            cancelled: 'Cancelada',
        },
        outcome: {
            not_run: 'No realizado',
            ok: 'OK',
            skipped: 'Omitido',
            failed: 'Fallido',
            waiting: 'En espera',
            retrying: 'Reintentando',
            waited: 'Esperó',
            retried: 'Reintentado',
            stopped: 'Detenido',
        },
        fields: {
            error: 'Error',
            status: 'Estado',
            tag: 'Etiqueta',
            to: 'Para',
            sentiment: 'Sentimiento',
            segment: 'Segmento',
            seconds: 'Segundos',
            result: 'Resultado',
            reason: 'Motivo',
            message: 'Mensaje',
            until: 'Hasta',
            intent: 'Intención',
            confidence: 'Confianza',
            variable: 'Variable',
            attribute: 'Campo',
            added: 'Añadido',
            retry_in_seconds: 'Reintento en (s)',
            attempt: 'Intento',
            max_retries: 'Máx. reintentos',
            escalated: 'Transferida',
            fields: 'Campos',
            kept: 'Conservado',
            body: 'Mensaje del cliente',
            extension: 'Extensión',
            state: 'Estado de la extensión',
        },
        reason: 'Motivo',
        errorCodes: {
            ai_disabled: 'La IA está desactivada para la empresa.',
            ai_not_configured:
                'No se ha elegido ningún proveedor ni modelo de IA.',
            ai_not_allowed: 'El perfil de IA no permite este paso.',
            ai_no_profile: 'El número no tiene un perfil de IA activo.',
            ai_error: 'La solicitud a la IA ha fallado.',
            retries_exhausted: 'El paso ha fallado tras su último reintento.',
            step_failed: 'Un paso ha fallado.',
        },
        retrying:
            'El intento {attempt} de {max} ha fallado; se reintentará en {duration}.',
        attempt: 'Correcto en el intento {attempt}.',
        until: 'hasta {time}',
        details: 'Detalles',
        detailsOf: 'Detalles de la ejecución iniciada {time}',
        viewOnCanvas: 'Mostrar en el flujo',
        viewOnCanvasOf: 'Mostrar en el flujo la ejecución iniciada {time}',
        loadError: 'No se ha podido cargar la ejecución.',
        loading: 'Cargando la ejecución…',
        detailTitle: 'Detalles de la ejecución',
        detailDescription: 'Pasos ejecutados y su resultado.',
        startedAt: 'Iniciada {time}',
        resumes: 'Se reanuda',
        event: 'Evento desencadenante',
        executedSteps: 'Pasos ejecutados',
        noStepYet: 'Aún no se ha ejecutado ningún paso.',
        conditionTrue:
            'La condición era verdadera: se continuó con los pasos del «sí».',
        conditionFalse:
            'La condición era falsa: se continuó con los pasos del «no».',
        waiting: 'Esperando {duration}.',
        waited: 'Esperó {duration}.',
        reasons: {
            no_conversation: 'El contacto no tiene ninguna conversación.',
            assignee_unavailable: 'La persona ya no está activa.',
            assignee_not_in_department:
                'La persona no es miembro del departamento de la conversación.',
            extension_inactive: 'La extensión Departamentos no está activa.',
            department_archived: 'El departamento está archivado.',
            same_department: 'La conversación ya está en este departamento.',
            email_not_configured:
                'El correo electrónico (SMTP) no está configurado.',
            http_not_configured: 'Las solicitudes HTTP no están configuradas.',
            inbox_unavailable: 'La bandeja de entrada no está disponible.',
            contact_ai_disabled: 'La IA está desactivada para este contacto.',
            ai_unavailable: 'La IA no está disponible para esta conversación.',
            already_owner: 'La conversación ya tiene este responsable.',
            empty_note: 'La nota estaba vacía.',
            no_groups: 'Ya no existe ninguno de los grupos.',
            missing:
                'Una variable de la plantilla no ha dado ningún valor ({name}).',
            quiet_hours:
                'Horas de silencio: el mensaje se envía cuando terminan.',
            automatic_replies_stopped:
                'Las respuestas automáticas de Messora estaban detenidas en esta conversación.',
            replied_from_phone:
                'Ya se había respondido al cliente desde el teléfono.',
            template_params:
                'Faltan variables o el archivo multimedia de la plantilla.',
            window_closed: 'La ventana de 24 horas estaba cerrada.',
            already_with_ai: 'La IA ya tiene la conversación.',
            no_connection: 'La extensión no tiene conexión.',
            connection_removed: 'Se eliminó la conexión de la extensión.',
        },
        startedBy: 'Iniciada por',
        sentMessage: 'Mensaje enviado',
    },
    trace: {
        metaTitle: 'Ejecución en el flujo',
        title: 'Ejecución · {name}',
        description: 'El recorrido de esta ejecución ({status}).',
        backToRuns: 'Todas las ejecuciones',
        run: 'Esta ejecución',
        noTrace:
            'Esta ejecución empezó antes de que se registraran los recorridos, así que no se puede mostrar.',
        changed:
            'La automatización se modificó después de esta ejecución; no se muestran los pasos recorridos que ya no existen.',
        changedText:
            'La automatización cambió después de esta ejecución: el flujo muestra su estado actual; el texto enviado está en los detalles.',
        showAll: 'Mostrar todo',
        notReached: 'La ejecución no llegó a este paso.',
        stop: {
            failed: 'Fallida',
            waiting: 'En espera',
            running: 'En ejecución',
        },
        legend: {
            visited: 'Ejecutado',
            skipped: 'No alcanzado',
            waiting: 'En espera',
            failed: 'Fallido',
        },
    },
    try: {
        button: 'Probar',
        title: 'Probar esta automatización',
        close: 'Cerrar la prueba',
        intro: 'Vea paso a paso lo que haría la automatización, guardada o no. No se envía nada, no cambia ningún contacto y no se gasta crédito de IA.',
        with: 'Probar con',
        sample: 'Datos de ejemplo',
        contact: 'Un contacto',
        chooseContact: 'Elija primero un contacto.',
        searchContact: 'Buscar un contacto',
        otherContact: 'Cambiar',
        tags: 'Etiquetas',
        more: 'Más datos',
        customerMessage: 'Lo que escribe el cliente',
        customerMessageHint:
            'Si se deja vacío, se supone un mensaje que inicia la automatización.',
        reaction: 'La reacción del cliente',
        reactions: {
            positive: 'Positiva',
            negative: 'Negativa',
        },
        run: 'Iniciar la prueba',
        stale: 'La automatización o los datos han cambiado. Pruebe de nuevo para ver el nuevo recorrido.',
        result: 'Qué ocurriría',
        notMatched:
            'La automatización no se iniciaría: el activador no coincide.',
        noSteps: 'Aún no hay pasos.',
        message: 'Mensaje',
        performed: 'Realizado de verdad',
        notRun: 'No se realiza aquí, porque necesita un servicio ajeno a la prueba.',
        uncertain:
            'No es seguro: depende de la respuesta de un paso no realizado.',
        sampleNote:
            'Los mensajes solo pueden enviarse de verdad a un contacto, no a datos de ejemplo.',
        ended: {
            completed: 'La automatización llegaría hasta el final.',
            failed: 'La automatización se detendría en el paso fallido.',
        },
        notices: {
            muted: 'Las automatizaciones están desactivadas por un tiempo para este contacto, así que ahora no se iniciaría.',
            cooldown:
                'Se ejecutó hace poco para este contacto, así que aún no volvería a iniciarse.',
            read_only:
                'El espacio de trabajo es de solo lectura hasta que se pague la suscripción; las automatizaciones no se ejecutan.',
            quiet_hours:
                'Ahora son horas de silencio: los mensajes esperarían a que terminen.',
        },
        perform: {
            ai: {
                button: 'Preguntar de verdad a la IA',
                title: '¿Preguntar una vez a la IA?',
                body: 'Solo se realiza este paso y gasta crédito de IA. La respuesta solo se muestra aquí: no se envía nada y no cambia ningún contacto.',
                confirm: 'Preguntar a la IA',
            },
            http: {
                button: 'Enviar de verdad la solicitud',
                title: '¿Enviar esta solicitud?',
                body: 'El otro sistema recibe una solicitud real con los datos mostrados y puede actuar en consecuencia.',
                confirm: 'Enviar la solicitud',
            },
            email: {
                button: 'Enviar de verdad el correo',
                title: '¿Enviar este correo?',
                body: 'La dirección mostrada recibe un correo real.',
                confirm: 'Enviar el correo',
            },
            message: {
                button: 'Enviar de verdad este mensaje',
                title: '¿Enviar este mensaje?',
                body: '{name} lo recibe de verdad en WhatsApp. Meta puede cobrarlo.',
                confirm: 'Enviar el mensaje',
            },
        },
    },
};
export default automations;

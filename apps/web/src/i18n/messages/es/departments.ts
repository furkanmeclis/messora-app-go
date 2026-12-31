import type { Messages } from '../en';

const departments: Messages['departments'] = {
    title: 'Departamentos',
    description:
        'Dirija cada conversación al equipo adecuado, transfiérala entre equipos y vea quién está disponible.',
    new: 'Nuevo departamento',
    setupTitle: 'Configurar departamentos',
    setupHint:
        'Los departamentos funcionan cuando termina la configuración: hasta entonces la bandeja de entrada funciona como antes.',
    openSetup: 'Abrir la configuración',
    notInstalled:
        'Instale la extensión Departamentos en el Market para usar departamentos.',
    openMarket: 'Abrir el Market',
    active: 'Activo',
    archived: 'Archivado',
    isDefault: 'Predeterminado',
    members: '{count} miembros',
    noDepartments: 'Aún no hay departamentos.',
    fields: {
        name: 'Nombre',
        code: 'Código',
        codeHint:
            'Minúsculas, dígitos, "-" y "_"; se usa en reglas, menciones (@código) y la API.',
        description: 'Descripción',
        descriptionHint:
            'De qué se ocupa el departamento. El enrutamiento por IA lo lee para elegir un departamento.',
        assignmentMode: 'Asignación',
        memberCap: 'Conversaciones abiertas por miembro',
        memberCapHint: 'Vacío: sin límite.',
        businessHours: 'Horario laboral',
        businessHoursHint:
            'Los objetivos de SLA solo cuentan en este horario. Vacío: las 24 horas.',
        reopenRule: 'Cuando se reabre una conversación cerrada',
        reopenDays: 'Días',
        aiProfile: 'Perfil de IA',
        aiProfileNone: 'El perfil del número',
    },
    assignment: {
        pool: 'Cola compartida (los miembros toman conversaciones)',
        round_robin: 'Por turnos',
        least_busy: 'Al menos ocupado',
    },
    reopen: {
        same: 'Se queda en el mismo departamento',
        window: 'Mismo departamento durante los días indicados, después enrutamiento',
        reroute: 'Pasa de nuevo por el enrutamiento',
    },
    hours: {
        days: {
            mon: 'Lunes',
            tue: 'Martes',
            wed: 'Miércoles',
            thu: 'Jueves',
            fri: 'Viernes',
            sat: 'Sábado',
            sun: 'Domingo',
        },
        closed: 'Cerrado',
        addSpan: 'Añadir horario',
        removeSpan: 'Quitar',
        errors: {
            badTime: 'Use horas con formato HH:MM.',
            endBeforeStart: 'Cada tramo termina después de empezar.',
            tooManySpans: 'Como máximo 3 tramos al día.',
            overlap: 'Los tramos de un día se solapan.',
        },
        always: 'Las 24 horas',
    },
    roles: {
        member: 'Miembro',
        lead: 'Responsable',
    },
    membersTitle: 'Miembros',
    membersHint:
        'Los miembros ven y responden las conversaciones del departamento; los responsables además lo gestionan y se enteran de las transferencias.',
    addMember: 'Añadir miembro',
    removeMember: 'Quitar',
    saved: 'Departamento guardado.',
    created: 'Departamento creado.',
    membersSaved: 'Miembros guardados.',
    archive: {
        title: 'Archivar',
        action: 'Archivar departamento',
        hint: 'Sus conversaciones y tickets abiertos pasan al departamento que elija; los cerrados y los informes lo conservan.',
        target: 'Mover el trabajo abierto a',
        targetNone: 'Nada que mover',
        confirm: '¿Archivar {name}?',
        done: '{name} archivado: {conversations} conversaciones y {tickets} tickets movidos.',
        restore: 'Restaurar',
        restored: 'Departamento restaurado.',
        delete: 'Eliminar',
        deleteHint:
            'Solo se puede eliminar un departamento que nunca tuvo conversaciones ni tickets.',
        deleteConfirm: '¿Eliminar {name} definitivamente?',
        deleted: 'Departamento eliminado.',
        confirmTo:
            'Las conversaciones y los tickets abiertos pasan a {target}; sus responsables no cambian. Puede restaurar el departamento más adelante, pero lo movido se queda allí.',
        confirmEmpty:
            'No ha elegido a dónde pasa el trabajo abierto: solo funciona si aquí no hay nada abierto. Puede restaurar el departamento más adelante.',
        chooseTarget:
            'Este departamento aún tiene trabajo abierto. Elija el destino en el campo junto al botón y archive de nuevo.',
    },
    settingsTitle: 'Ajustes de la empresa',
    defaultDepartment: 'Departamento predeterminado',
    defaultHint: 'Aquí llegan las conversaciones que ninguna regla asigna.',
    transferVisibility: 'Después de una transferencia',
    visibility: {
        nobody: 'Solo el nuevo departamento ve la conversación',
        transferrer: 'Quien transfirió conserva acceso de solo lectura',
        old_department:
            'El departamento anterior conserva acceso de solo lectura',
    },
    settingsSaved: 'Ajustes guardados.',
    routing: {
        title: 'Enrutamiento',
        description:
            'Una conversación nueva pasa por los métodos activos en orden; la primera coincidencia la asigna, si no, la toma el departamento predeterminado.',
        methods: {
            number: 'Por el número al que se escribe',
            tag: 'Por las etiquetas del contacto',
            ai: 'Por IA',
            external: 'Con su propio sistema',
        },
        methodHints: {
            number: 'Cada uno de sus números puede llevar a un departamento.',
            tag: 'Gana la primera etiqueta de la lista que coincida.',
            ai: 'La IA lee el mensaje y las descripciones de los departamentos.',
            external: 'Su servicio responde con un código de departamento.',
        },
        aiUnavailable: 'Requiere la IA activada con acceso a un modelo.',
        externalSetup: 'Configurar su sistema',
        up: 'Subir',
        down: 'Bajar',
        defaultLast: 'Después: el departamento predeterminado',
        numberRules: 'Números',
        tagRules: 'Etiquetas',
        addRule: 'Añadir regla',
        none: '—',
        threshold: 'Confianza de la IA',
        thresholdHint: 'Por debajo decide el método siguiente.',
        saved: 'Enrutamiento guardado.',
        noRules: 'Aún no hay reglas: este paso no asigna nada.',
    },
    classifier: {
        title: 'Su propio sistema',
        description:
            'Deje que su propio servicio elija el departamento. Ejemplo: un cliente escribe por el pedido 10482, su servicio lo encuentra devuelto en su ERP y la conversación va a Devoluciones.',
        setup: 'Configuración',
        progress: '{done} de {total} pasos completados',
        stepDone: 'Hecho',
        stepOpen: 'Pendiente',
        paused: 'Su servicio falló {count} veces seguidas. El enrutamiento lo omite hasta {time}.',
        steps: {
            write: 'Escriba el servicio',
            address: 'Introduzca su dirección',
            secret: 'Cree la clave',
            webhook: 'Conecte el webhook y la clave de API',
            test: 'Pruébelo',
            route: 'Actívelo en el enrutamiento',
        },
        mode: '¿Cuándo responde su servicio?',
        modes: {
            direct: 'Al momento',
            webhook: 'Más tarde, mediante la API',
        },
        modeHints: {
            direct: 'Messora pregunta a su servicio y espera la respuesta 5 segundos como máximo. Es lo más sencillo: elíjalo si su sistema puede responder enseguida.',
            webhook:
                'Messora envía un evento de webhook y su servicio envía la respuesta a la API en un plazo de 10 a 300 segundos. Elíjalo si la consulta tarda más.',
        },
        webhookUnavailable: 'Requiere las extensiones Webhooks y Public API.',
        request: 'Qué envía Messora',
        requestHint: {
            direct: 'Una solicitud POST a su dirección por cada conversación nueva que llega a este paso del enrutamiento.',
            webhook:
                'El evento {event} a su webhook por cada conversación nueva que llega a este paso del enrutamiento.',
        },
        sendPhone: 'Enviar el número de teléfono',
        sendFields: 'Campos del contacto que se envían',
        sendFieldsHint:
            'Claves de los campos, separadas por comas. El ejemplo de abajo sigue sus ajustes.',
        savedWithAddress:
            'Estos ajustes se guardan junto con la dirección en el paso 2.',
        exampleRequest: 'Solicitud de ejemplo',
        exampleEvent: 'Evento de ejemplo',
        fields: {
            messages:
                'Hasta {count} mensajes del cliente, del más antiguo al más reciente. media_type se rellena en los archivos.',
            conversation:
                'El número al que escribió el cliente, si la conversación se reabrió y cuándo se cerró por última vez.',
            contact:
                'El cliente: nombre, etiquetas, idioma, número de teléfono y los campos elegidos. Un campo que el contacto no tiene no se envía.',
            previous:
                'Hasta {count} departamentos anteriores de la conversación, primero el más reciente.',
            departments:
                'Sus departamentos activos. Su respuesta indica uno de ellos.',
            before: 'Responda antes de esta hora.',
        },
        signature:
            'Cada solicitud lleva la cabecera {header}: la hora (t) y un HMAC-SHA256 (v1) de la hora, un punto y el cuerpo original, creado con su clave. Los ejemplos la comprueban y rechazan solicitudes de más de 5 minutos.',
        reply: 'Qué responde usted',
        replyHint: {
            direct: 'Estado 200 con este JSON, {size} KB como máximo.',
            webhook:
                'Envíe este JSON a la API con su clave de API. El id de la conversación está en el evento.',
        },
        exampleAnswer: 'Respuesta de ejemplo',
        answerFields: {
            department: 'Código o id de un departamento activo.',
            assignee:
                'Opcional. Correo o id de un miembro de ese departamento; cualquier otra persona se ignora.',
            note: 'Opcional. Un motivo de hasta {count} caracteres, que se guarda con el enrutamiento.',
        },
        code: 'Servicio de ejemplo',
        codeHint:
            'Completo y listo para ejecutar. Busca el número de pedido en datos de ejemplo; sustituya esa parte por su propia consulta.',
        codeWebhook:
            'También responde a la prueba de esta página, que pregunta directamente a la dirección.',
        language: 'Lenguaje de programación',
        start: 'Inícielo',
        curlRequest: 'Pruebe su servicio con curl',
        curlAnswer: 'Envíe la respuesta con curl',
        address: 'Dirección',
        addressHint: {
            direct: 'Una dirección HTTPS pública. No se siguen las redirecciones.',
            webhook:
                'Una dirección HTTPS pública, la misma que en su webhook. En este modo solo la prueba de esta página le pregunta directamente, pero sin ella el enrutamiento omite el paso.',
        },
        timeout: 'Espera máxima de la respuesta',
        seconds: '{n} s',
        wait: 'Espera máxima de la respuesta (segundos)',
        failures: 'Si algo sale mal',
        failureRules: {
            next: 'Sin respuesta a tiempo, un estado de error, JSON no válido o un departamento desconocido: la conversación sigue con el siguiente paso del enrutamiento. Messora no vuelve a preguntar.',
            fallback:
                'Si ningún paso encuentra un departamento, la conversación va al departamento predeterminado.',
            pause: 'Tras {count} fallos seguidos, el enrutamiento omite su servicio durante {minutes} minutos y avisa a quienes gestionan los departamentos. Un departamento desconocido no cuenta como fallo.',
            late: 'Sin respuesta a tiempo: la conversación sigue con el siguiente paso del enrutamiento. Una respuesta tardía recibe el estado 409 y no cambia nada.',
            unknown:
                'Departamento desconocido: la API responde con el estado 422. La conversación sigue esperando, así que puede enviar una respuesta corregida.',
            reply: 'Las automatizaciones y la respuesta de la IA esperan el departamento {seconds} segundos como máximo.',
        },
        secret: 'Clave de firma',
        secretHint:
            'Con ella su servicio comprueba que una solicitud viene realmente de Messora.',
        secretNew:
            'Copie la clave ahora, no se volverá a mostrar. En los ejemplos es MESSORA_SECRET.',
        create: 'Crear clave',
        rotate: 'Renovar clave',
        rotateHint:
            'La clave anterior sigue siendo válida {hours} horas: hasta entonces cada solicitud lleva una firma para ambas.',
        webhookHint:
            'El evento llega a su servicio por un webhook; la respuesta necesita una clave de API.',
        endpoint: 'Webhook para el evento {event}',
        endpointHint:
            'Use la misma dirección. El webhook tiene su propia clave, en los ejemplos MESSORA_WEBHOOK_SECRET.',
        openWebhooks: 'Abrir los webhooks',
        key: 'Clave de API con el permiso {scope}',
        keyHint: 'En los ejemplos es MESSORA_API_KEY.',
        openKeys: 'Abrir las claves de API',
        testHint:
            'Envía una solicitud con un contacto de prueba a la dirección guardada. Ninguna conversación cambia y una prueba fallida no pausa su servicio.',
        testWebhook:
            'La prueba pregunta directamente a la dirección y lee la respuesta recibida. No envía el evento.',
        testDirty:
            'Tiene cambios sin guardar. La prueba usa los ajustes guardados.',
        testNeeds: 'Introduzca primero la dirección y cree la clave.',
        samples: 'Mensajes de ejemplo',
        sampleTexts: {
            returned: 'Quiero devolver el pedido 10482',
            shipped: '¿Dónde está mi pedido 10517?',
            other: 'Hola, ¿qué horario tienen?',
        },
        sample: 'Mensaje',
        run: 'Hacer la prueba',
        testOk: 'Funciona: la conversación iría a {name}.',
        testFailed: 'No se eligió ningún departamento',
        duration: '{ms} ms',
        status: 'HTTP {status}',
        sent: 'Solicitud enviada',
        received: 'Respuesta recibida',
        outcomes: {
            ok: 'Departamento elegido',
            timeout: 'Sin respuesta a tiempo',
            http_error: 'Error o sin conexión',
            invalid_json: 'JSON no válido',
            unknown_department: 'Departamento desconocido',
            breaker_open: 'Omitido, servicio en pausa',
            late: 'La respuesta llegó tarde',
            not_member: 'Persona fuera del departamento',
        },
        fixes: {
            timeout:
                'Su servicio no respondió en {seconds} segundos. Hágalo más rápido, dé más tiempo en el paso 2 o deje que responda más tarde mediante la API.',
            connection:
                'Messora no pudo acceder a la dirección. Compruebe que el servicio está en marcha, que la dirección es pública y que su certificado HTTPS es válido.',
            redirect:
                'La dirección respondió con una redirección ({status}). Introduzca la dirección final.',
            signature:
                'Su servicio rechazó la solicitud ({status}). Compruebe que usa la clave actual y verifica la firma sobre el cuerpo original, antes de leer el JSON.',
            path: 'La dirección respondió {status}. Compruebe la ruta y que acepta POST.',
            status: 'Su servicio respondió {status}. Mire su registro de errores.',
            size: 'La respuesta supera los {size} KB. Envíe solo el JSON del paso 1.',
            json: 'La respuesta no es un objeto JSON como el del paso 1.',
            unknown:
                'Ningún departamento activo tiene el código «{code}». Use uno de estos: {codes}',
            empty: 'La respuesta no indica ningún departamento. Use uno de estos códigos: {codes}',
        },
        routeOn: 'El enrutamiento pregunta a su servicio en el paso {n}.',
        routeOff:
            'El enrutamiento aún no pregunta a su servicio. Active allí el paso «{step}» y elija su lugar en el orden.',
        openRouting: 'Abrir el enrutamiento',
        calls: 'Llamadas recientes',
        callsHint: 'Las últimas 20 llamadas. Las llamadas se guardan 30 días.',
        noCalls: 'Aún no hay llamadas',
        noCallsHint:
            'Aquí aparecen las pruebas y las llamadas de conversaciones reales.',
        way: 'Forma de responder',
        testCall: 'Prueba',
        time: 'Hora',
        result: 'Resultado',
        durationHead: 'Duración',
        codes: 'Códigos de departamento',
        codesHint: 'Su servicio responde con uno de estos.',
        copyCode: 'Copiar el código {code}',
        saved: 'Ajustes guardados.',
    },
    inbox: {
        all: 'Todos mis departamentos',
        pool: 'En espera: {count}',
        routing: 'Enrutando…',
        readOnly: 'Solo lectura',
        take: 'Tomar',
        taken: 'La conversación es suya.',
        reasons: {
            sticky: 'De vuelta a su último departamento',
            number: 'Por el número al que se escribe',
            tag: 'Por una etiqueta del contacto',
            ai: 'Por IA',
            external: 'Por su propio sistema',
            default: 'Departamento predeterminado',
            manual: 'Asignada a mano',
            transfer: 'Transferida',
            campaign: 'Respuesta a una campaña',
            archive: 'Movida desde un departamento archivado',
        },
    },
    transfer: {
        title: 'Transferir',
        department: 'Departamento',
        person: 'Persona',
        anyone: 'Cualquiera del departamento',
        note: 'Nota para el departamento',
        submit: 'Transferir',
        done: 'Transferida a {name}.',
        hint: 'Elija quién continúa con {name}.',
        noTarget: 'No hay otro departamento.',
    },
    status: {
        teamHint:
            'Lo ven sus colegas. Al volver, está disponible de nuevo; la pausa u «Ocupado» que eligió se mantiene.',
        title: 'Mi estado',
        available: 'Disponible',
        busy: 'Ocupado',
        break: 'En pausa',
        offline: 'Desconectado',
        backAt: 'De vuelta a las',
        breakFor: '¿Cuándo vuelve?',
        minutes: '{minutes} min',
        until: 'Vuelve a las {time}',
        saved: 'Estado actualizado.',
        hint: 'Las conversaciones nuevas solo se le asignan automáticamente mientras está disponible.',
    },
    wizard: {
        steps: {
            ai: 'Respuesta de IA',
            departments: 'Departamentos',
            members: 'Miembros',
            default: 'Predeterminado',
            routing: 'Enrutamiento',
            review: 'Revisar',
        },
        aiTitle: '¿Debe responder la IA en los departamentos?',
        aiOn: 'Sí, con el perfil de IA de cada departamento',
        aiOff: 'No, solo responden personas',
        aiNeedsAccess: 'La IA aún no está disponible para su empresa.',
        aiSettings: 'Ajustes de IA',
        departmentsTitle: '¿Qué departamentos tiene?',
        add: 'Añadir departamento',
        remove: 'Quitar',
        membersTitle: '¿Quién trabaja en cada departamento?',
        needsLead: 'Cada departamento necesita un responsable.',
        defaultTitle:
            '¿Adónde van las conversaciones si ninguna regla coincide?',
        routingTitle:
            '¿Cómo deben encontrar su departamento las conversaciones nuevas?',
        reviewTitle: 'Listo',
        reviewHint:
            'Al terminar, las conversaciones abiertas sin departamento se asignan según sus reglas de número y etiqueta, y el resto al departamento predeterminado. Las conversaciones cerradas no cambian.',
        back: 'Atrás',
        next: 'Siguiente',
        finish: 'Terminar y asignar las conversaciones abiertas',
        placing: 'Asignando las conversaciones abiertas…',
        placed: '{placed} conversaciones asignadas.',
        byReason:
            'Por número: {number} · por etiqueta: {tag} · predeterminado: {default}',
        pending: '{pending} se siguen asignando en segundo plano.',
        done: 'Los departamentos están activos.',
        openDepartments: 'Abrir departamentos',
        notInIt: 'No está en este',
        missing: {
            departments:
                'Dé a cada departamento un nombre y un código de al menos dos caracteres, o quite el vacío.',
            members:
                'Elija un responsable para cada departamento para continuar.',
            default: 'Elija el departamento predeterminado para continuar.',
        },
    },
    newHint: 'Los miembros se añaden en el paso siguiente.',
    noDepartmentsHint:
        'Crea el primero y añade a las personas que responden allí.',
    noArchived: 'No hay departamentos archivados.',
    tabs: 'Páginas del departamento',
    tabSettings: 'Ajustes',
    settingsHint: 'Reglas que valen para todos los departamentos.',
    setupDone:
        'La configuración está terminada. Puede repetirla cuando quiera.',
    assignmentShort: {
        pool: 'Bandeja común',
        round_robin: 'Por turnos',
        least_busy: 'El menos ocupado',
    },
    assignmentHint: {
        pool: 'Las conversaciones esperan a que un miembro las tome.',
        round_robin:
            'Cada conversación va al siguiente miembro disponible. «Disponible» es el estado que cada uno elige en su menú de perfil; si nadie lo está, las conversaciones esperan en la cola común.',
        least_busy:
            'Va al miembro disponible con menos conversaciones abiertas. «Disponible» es el estado que cada uno elige en su menú de perfil; si nadie lo está, las conversaciones esperan en la cola común.',
    },
    noMembers: 'Aún no hay miembros',
    noMembersHint: 'Sin miembros nadie ve las conversaciones que llegan aquí.',
    memberAdded: 'Se añadió a {name}.',
    memberRemoved: 'Se quitó a {name}.',
    removeConfirm: '¿Quitar a {name} del departamento?',
    removeConfirmHint:
        'Ya no verá sus conversaciones. Puede volver a añadirla más tarde.',
    removeNamed: 'Quitar a {name}',
    roleOf: 'Rol de {name}',
    openCount: '{count} abiertas',
    searchPeople: 'Buscar personas',
    everyoneIn: 'Todas las personas de su empresa ya son miembros.',
    everyoneInHint:
        'Invite primero a alguien a la empresa. Aparecerá aquí cuando acepte.',
    everyoneInAsk:
        'Pida a un propietario o administrador que invite a alguien.',
    inviteTeam: 'Abrir usuarios',
    facts: {
        title: 'De un vistazo',
        available: 'Disponibles ahora',
        availableOf: '{available} de {total} miembros',
        open: 'Conversaciones abiertas de los miembros',
        noLimit: 'Sin límite',
        always: 'A todas horas',
        change: 'Cambiar ajustes',
    },
};
export default departments;

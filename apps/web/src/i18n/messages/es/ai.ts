import type { Messages } from '../en';

/** AI providers, models, prices, company settings and AI profiles. */
const ai: Messages['ai'] = {
    tab: 'IA',
    title: 'IA',
    description: 'Decida si la IA funciona y qué les dice a sus clientes.',
    kinds: {
        openai: 'OpenAI',
        anthropic: 'Anthropic',
        gemini: 'Google Gemini',
        deepseek: 'DeepSeek',
        fake: 'Simulado (pruebas)',
    },
    unknown: 'desconocido',
    /** Messora's own AI: no provider or model name is ever shown. */
    system: {
        name: 'Messora AI',
        unavailable:
            'Messora AI no está disponible en este momento: no se envían respuestas de IA y las conversaciones pasan a su equipo. Sus ajustes se conservan. Si dura mucho, escriba a soporte.',
    },
    settings: {
        title: 'Configuración de IA de la empresa',
        description:
            'Con la IA desactivada, nada funciona con IA: ni respuestas, ni sugerencias, ni pasos de automatización.',
        enabled: 'Usar la IA',
        enabledHintSystem:
            'Funciona sin configuración: se usa Messora AI, que se paga con créditos de IA.',
        disclosure: 'Aviso de IA',
        disclosureHint:
            'Cómo indica la IA a los clientes que están hablando con un asistente de IA.',
        notice: 'Aviso sobre el uso compartido de datos',
        noticeHint:
            'Explica que los mensajes se envían al proveedor de IA y nunca se usan para entrenamiento.',
        turkish: 'Turco',
        english: 'Inglés',
        chooseModel: 'Elija un modelo',
        saved: 'Configuración de IA guardada.',
        editors: {
            title: 'Quién puede cambiar esta configuración',
            description:
                'El propietario siempre puede. Solo el propietario elige a los demás.',
            owner: 'Propietario',
            readOnly:
                'Solo el propietario y las personas que eligió pueden cambiar esta configuración.',
            saved: 'Se guardaron las personas.',
        },
        maxReplies: 'Respuestas de IA por conversación y hora',
        maxRepliesHint:
            'Protección de ritmo y coste. Por encima, la conversación pasa a una persona.',
        contextMessages: 'Mensajes que lee la IA',
        contextMessagesHint:
            'Cuántos mensajes recientes ve cada turno de la IA.',
        classify: 'Clasificar las respuestas a campañas',
        classifyHint:
            'La IA interpreta la primera respuesta escrita de cada contacto a una campaña como positiva, negativa o neutra y etiqueta al destinatario (una solicitud adicional por respuesta). Se conservan las respuestas rápidas pulsadas y las etiquetas puestas por personas. La ventana de atribución se define en Protección de campañas.',
        training:
            'Messora pide a los proveedores que no conserven ni usen para entrenamiento los datos de las conversaciones cuando ofrecen esa opción.',
    },
    usage: {
        title: 'Uso de IA',
        description:
            'Cuántas solicitudes de IA se hicieron y cuántos créditos de IA se usaron.',
        range: 'Periodo',
        ranges: {
            '7': 'Últimos 7 días',
            '30': 'Últimos 30 días',
            '90': 'Últimos 90 días',
            month: 'Este mes',
        },
        requests: 'Solicitudes',
        replies: 'Respuestas generadas',
        credits: 'Créditos de IA',
        creditsHint: 'Usados en este periodo',
        failed: 'Solicitudes fallidas',
        latency: 'Latencia media',
        handoffReasons: 'Por qué transfirió la IA',
        handoffReasonsEmpty: 'Sin transferencias en este periodo.',
        handoffRate: 'Tasa de derivación',
        handoffHint:
            '{escalations} derivaciones en {conversations} conversaciones con IA',
        dailyCredits: 'Créditos de IA por día',
        dailyCreditsHint: 'Créditos usados por día.',
        byCampaign: 'Por campaña',
        byPurpose: 'Por finalidad',
        outsideCampaigns: 'Fuera de campañas',
        columns: {
            name: 'Nombre',
            requests: 'Solicitudes',
            credits: 'Créditos de IA',
            failed: 'Fallidas',
            latency: 'Latencia media',
        },
        routingLine:
            'Enrutamiento con IA: {n} llamadas, {unsure} dudosas (enviadas al departamento predeterminado).',
        byDepartment: 'Enrutamiento por departamento',
        noDepartment: 'Sin departamento',
        purposes: {
            routine: 'Ora: por sí sola',
            reply: 'Respuesta',
            suggest: 'Sugerencia',
            classify: 'Clasificación',
            extract: 'Extracción',
            summarize: 'Resumen',
            automation: 'Automatización',
            test: 'Prueba',
            assistant: 'Ora',
            route: 'Enrutamiento',
            auto_reply: 'Detección de respuestas automáticas',
            answer_review: 'Evaluación de una respuesta',
        },
        empty: 'No hay solicitudes de IA en este periodo.',
        perReply: 'Gastados en este periodo, unos {credits} por respuesta',
    },
    /** Used by the platform admin panel. */
    providers: {
        kind: 'Proveedor',
        status: {
            unknown: 'Sin comprobar',
            ok: 'Funciona',
            invalid: 'Clave no válida',
            no_balance: 'Sin saldo',
            error: 'Error',
        },
    },
    models: {
        title: 'Catálogo de modelos',
        description:
            'Tal como los indica la lista de cada proveedor. «desconocido» significa que el proveedor no lo indica; Messora nunca lo adivina.',
        empty: 'Aún no hay modelos',
        emptyHint: 'Conecte un proveedor y actualice su lista de modelos.',
        columns: {
            model: 'Modelo',
            provider: 'Proveedor',
            context: 'Contexto',
            output: 'Salida máx.',
            capabilities: 'Capacidades',
            price: 'Precio por 1M (entrada / salida)',
        },
        capabilities: {
            tools: 'Herramientas',
            structured_output: 'Salida estructurada',
            vision: 'Visión',
            thinking: 'Razonamiento',
        },
        noPrice: 'Sin precio',
        confirmed: 'Confirmado',
        unconfirmed: 'Sin confirmar',
        editPrice: 'Editar precio',
        addPrice: 'Añadir precio',
    },
    prices: {
        managedByPlatform:
            'Messora gestiona la tabla de precios para todos los espacios de trabajo; los costes de IA se calculan a partir de ella.',
        title: 'Tabla de precios',
        description:
            'Ningún proveedor publica precios mediante una API. Las filas iniciales e importadas quedan sin confirmar hasta que un administrador las compruebe con la fuente.',
        import: 'Importar lista de precios de LiteLLM',
        importHint:
            'Suba el archivo model_prices_and_context_window.json de LiteLLM (MIT). Messora nunca lo descarga por su cuenta.',
        imported: '{prices} precios importados ({skipped} entradas omitidas).',
        importFailed: 'No se ha importado la lista de precios.',
        effectiveFrom: 'Válido desde',
        effectiveTo: 'Válido hasta (exclusive)',
        pattern: 'ID del modelo o prefijo*',
        patternHint:
            'Un ID de modelo exacto o un prefijo terminado en * (gpt-6*).',
        input: 'Entrada',
        cachedInput: 'Entrada en caché',
        cacheWrite5m: 'Escritura en caché (5 min)',
        cacheWrite1h: 'Escritura en caché (1 h)',
        output: 'Salida',
        currency: 'Moneda',
        perMillion: 'por 1M de tokens',
        sourceUrl: 'Fuente',
        notes: 'Notas',
        rules: 'Reglas (JSON)',
        rulesHint:
            'Umbrales ({"thresholds":[{"input_tokens_over":200000,"input":"4"}]}) y franjas horarias ({"windows":[{"weekdays":[1,2,3,4,5],"start":"01:00","end":"04:00","multiplier":"2"}]}), en UTC salvo que se indique time_zone.',
        rulesInvalid: 'Las reglas deben ser un objeto JSON.',
        confirm: 'He comprobado estas cifras con la fuente',
        saved: 'Precio guardado.',
        created: 'Precio añadido.',
        deleted: 'Precio quitado.',
        delete: 'Quitar precio',
        deleteTitle: '¿Quitar este precio?',
        deleteBody: 'Los costes ya registrados conservan su importe.',
        source: {
            seed: 'Inicial',
            litellm: 'LiteLLM',
            manual: 'Manual',
        },
        rulesCount: '1 regla|{count} reglas',
    },
    profiles: {
        nav: 'Perfiles de IA',
        title: 'Perfiles de IA',
        description:
            'Cómo se comporta la IA en cada número de WhatsApp: sus instrucciones, cuándo deriva y qué datos puede recopilar.',
        new: 'Nuevo perfil',
        empty: 'Aún no hay ningún perfil de IA',
        emptyHint:
            'Un perfil indica a la IA cómo responder en un número de WhatsApp: su negocio, el tono y cuándo toma el relevo una persona.',
        columns: {
            name: 'Perfil',
            number: 'Número',
            autoReply: 'Respuesta automática',
            status: 'Estado',
        },
        status: { active: 'Activo', paused: 'En pausa' },
        noNumber: 'Sin número',
        aiOff: 'La IA está desactivada para la empresa. Los perfiles no hacen nada hasta que se active.',
        warnings: {
            disclosure_off:
                'La IA no dice que es una IA. Los clientes pueden pensar que hablan con una persona.',
            no_number: 'Aún no está vinculado a un número.',
        },
        back: 'Todos los perfiles',
        general: 'General',
        openSettings: 'Abrir configuración de IA',
        name: 'Nombre del perfil',
        number: 'Número de WhatsApp',
        numberHint: 'Cada número tiene como máximo un perfil.',
        systemPrompt: 'Instrucciones',
        systemPromptHint:
            'Quién es la IA, qué sabe del negocio y su tono. Las reglas de la plataforma (derivación, aviso de IA, recopilación de datos) se añaden automáticamente.',
        tokens: '≈ {count} tokens',
        autoReply: 'Responder automáticamente',
        autoReplyHint:
            'Desactivado: la IA solo sugiere respuestas para que las envíe el equipo.',
        profileStatus: 'Estado',
        handoff: 'Derivación a una persona',
        onRequest: 'Cuando el cliente pide hablar con una persona',
        onRequestLocked:
            'Siempre activado. La Política de mensajería empresarial de Meta exige una forma rápida y clara de contactar con una persona.',
        onLowConfidence: 'Cuando la IA está menos segura que (%)',
        onLowConfidenceOff: 'Desactivado',
        onNoAnswer: 'Cuando la IA no sabe responder',
        criticalIntents: 'Temas que siempre pasan a una persona',
        criticalIntentsHint:
            'Sepárelos con comas, por ejemplo: queja, reembolso.',
        onHumanTakeover: 'Cuando una persona se hace cargo',
        onHumanTakeoverHint:
            'Qué hace la IA después de que un agente responda, se haga cargo o haya una derivación.',
        takeoverOff: 'Detener la IA',
        takeoverSuggest: 'Seguir sugiriendo respuestas',
        onUnauthorized:
            'Cuando el cliente necesita una acción que la IA no puede realizar',
        dataCollection: 'Recopilación de información',
        dataEnabled: 'Recopilar información de los clientes',
        dataHint:
            'Solo se piden los campos indicados aquí. Los datos recopilados se marcan como «recopilado por IA, sin verificar».',
        field: 'Campo',
        fieldLabel: 'Cómo lo pide la IA',
        required: 'Obligatorio',
        fieldType: 'Tipo',
        fieldTypes: {
            text: 'Texto',
            email: 'Correo electrónico',
            phone: 'Teléfono',
            select: 'Opción',
            number: 'Número',
            date: 'Fecha',
        },
        options: 'Opciones',
        optionsHint: 'Opciones separadas por comas (Oro, Plata)',
        handoffWhenComplete:
            'Pasar un contacto nuevo al equipo cuando se hayan recopilado los campos obligatorios',
        addField: 'Añadir campo',
        removeField: 'Quitar',
        contactFields: 'Campos del contacto',
        customAttributes: 'Atributos personalizados',
        mayCreate: 'Puede crear un contacto para un número desconocido',
        mayUpdate: 'Puede actualizar campos de contactos existentes',
        lookups: 'Consultas',
        lookupsHint:
            'Lo que la IA puede consultar mientras responde. Solo lee y comparte un pedido únicamente con el número de teléfono con el que se hizo.',
        lookupGroups: {
            crm: {
                title: 'Ficha del CRM',
                hint: 'El comercial, la cita, el presupuesto abierto y la última venta del propio cliente.',
            },
            store: {
                title: 'Tienda en línea',
                hint: 'Productos, precios, existencias y los pedidos del propio cliente.',
            },
        },
        pace: 'Ritmo de respuesta natural',
        paceHint:
            'La IA envía su respuesta tras una breve espera en lugar de hacerlo al instante. Solo cambia el momento del envío; el aviso de IA del perfil sigue igual.',
        paceEnabled: 'Esperar antes de enviar la respuesta',
        paceEnabledHint:
            'Si un cliente escribe varios mensajes, espera al último y responde a todos juntos. Si alguien de tu equipo escribe o toma la conversación mientras tanto, la respuesta no se envía.',
        paceMin: 'Espera mínima (segundos)',
        paceMax: 'Espera máxima (segundos)',
        paceRange:
            'Tras el último mensaje del cliente, como máximo {max} segundos.',
        paceByLength: 'Esperar más en las respuestas largas',
        paceByLengthHint:
            'Si está desactivado, espera un tiempo aleatorio entre ambos.',
        paceTyping: 'Mostrar «escribiendo…» durante la espera',
        paceTypingHint:
            'El indicador marca como leído el mensaje del cliente. No se muestra si las confirmaciones de lectura están desactivadas en los ajustes generales.',
        readFiles: {
            title: 'Archivos de los clientes',
            label: 'Leer los archivos de los clientes',
            hint: 'Lee las imágenes y los archivos PDF, Word, Excel y CSV que envía un cliente y los usa en su respuesta. No decide nada sobre recibos, documentos de identidad o de salud y transfiere la conversación. Un archivo que no puede leer también se transfiere, nunca se adivina.',
        },
        handoffOptions: {
            title: 'Al transferir',
            message: 'Mensaje de transferencia',
            messageHint:
                'Se envía una vez al cliente cuando la IA transfiere la conversación (mientras la ventana de 24 horas esté abierta). Déjalo vacío para no enviar nada. No prometas nada que no puedas cumplir.',
            messagePlaceholder: 'He pasado tu mensaje a nuestro equipo.',
            assignTo: 'Responsable de las conversaciones transferidas',
            assignToHint:
                'Una conversación sin responsable se asigna a esta persona, que recibe un aviso. Los departamentos reparten sus propias conversaciones.',
            assignNobody: 'Nadie (cola del equipo)',
            assignGone: 'Persona que ya no se puede asignar',
            askFirst: 'Hacer antes una pregunta cuando no sabe',
            askFirstHint:
                'Si no sabe la respuesta o no está segura, hace una pregunta aclaratoria antes de transferir; si no basta, transfiere. Las peticiones de una persona, los temas críticos y las acciones no permitidas se transfieren siempre al momento.',
            askTeam: 'Preguntar al equipo cuando no sabe',
            askTeamHint:
                'Todos los que pueden responder al cliente reciben la pregunta. La respuesta llega al cliente y la IA continúa. El cliente puede esperar hasta 10 minutos; sin respuesta, la conversación se transfiere como siempre. Las peticiones de una persona y los temas delicados se transfieren siempre al momento. No funciona en números conectados a ClickFix ni fuera del horario del departamento.',
            askTeamNotice: 'Mensaje al cliente mientras tanto',
            askTeamNoticeHint:
                'Se envía una vez al preguntar al equipo. Déjalo vacío para no enviar nada.',
            askTeamNoticePlaceholder: 'Estoy preguntando a nuestro equipo.',
        },
        lookupsNoStore:
            'Todavía no hay ninguna tienda conectada; la IA la usará en cuanto conecte una.',
        actions: 'Acciones permitidas',
        actionsHint: 'La IA solo puede realizar las acciones permitidas aquí.',
        actionKinds: {
            create_contact: 'Crear contactos',
            update_contact_fields: 'Actualizar campos de contactos',
            add_tag: 'Añadir etiquetas',
            assign_conversation: 'Asignar conversaciones',
            add_internal_note: 'Añadir notas internas',
        },
        automations: 'Automatizaciones que puede ejecutar',
        disclosure: 'Indicar que es una IA',
        disclosureModes: {
            always_first_message: 'En el primer mensaje',
            on_question: 'Cuando se lo pregunten',
            off: 'Nunca',
        },
        save: 'Guardar perfil',
        saved: 'Perfil guardado.',
        created: 'Perfil creado.',
        delete: 'Eliminar perfil',
        deleteTitle: '¿Eliminar {name}?',
        deleteBody: 'El número dejará de recibir respuestas de IA.',
        deleted: 'Perfil eliminado.',
        saveFirst: 'Guarde el perfil para probarlo.',
        promptEmpty:
            'Sin instrucciones, la IA no sabe nada de su negocio: indique horarios, precios, entrega y devoluciones.',
        locked: 'La extensión Agentes de IA no está activa, así que estos perfiles no hacen nada. Se conservan y vuelven a funcionar al instalarla.',
        changedElsewhere:
            'Este perfil se modificó en otro lugar desde que lo abrió. Copie lo que quiera conservar, recargue la página e inténtelo de nuevo.',
        paused: 'Ahora no responde',
    },
    test: {
        title: 'Consola de pruebas',
        description:
            'Pruebe una conversación de ejemplo con el perfil guardado. No se envía nada a los clientes; la solicitud cuenta como uso de IA (prueba).',
        roles: {
            user: 'Cliente',
            assistant: 'IA',
            operator_note: 'Nota interna',
        },
        placeholder: 'Escriba un mensaje…',
        add: 'Añadir',
        run: 'Ejecutar',
        clear: 'Borrar',
        reply: 'Respuesta',
        confidence: 'Confianza',
        intent: 'Intención',
        escalate: 'Derivar',
        yes: 'Sí',
        no: 'No',
        reason: 'Motivo',
        extracted: 'Información recopilada',
        credits: '{credits} créditos de IA consumidos',
        latency: '{ms} ms',
        instructions: 'Instrucciones enviadas al modelo',
        lookups: 'Consultas realizadas',
        lookupsNote: 'Las respuestas eran datos de ejemplo.',
        useReply: 'Añadir a la conversación',
        empty: 'Añada al menos un mensaje del cliente.',
    },
};
export default ai;

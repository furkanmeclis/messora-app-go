import type { Messages } from '../en';

/** Plans, usage and gated features. */
const plans: Messages['plans'] = {
    tab: 'Plan y uso',
    title: 'Plan y uso',
    description:
        'Su plan, lo que incluye y cuánto de él usa el espacio de trabajo.',
    current: 'Plan actual',
    defaultPlan: 'Plan predeterminado',
    trialUntil:
        'Su prueba termina el {date} (queda {count} día).|Su prueba termina el {date} (quedan {count} días).',
    trialEnd:
        'Sin un plan pagado, el espacio de trabajo pasa después a solo lectura: podrá seguir viendo y exportando sus datos, pero los envíos se detienen.',
    overridden: 'Límites personalizados',
    overriddenHint:
        'Messora ha establecido límites propios para este espacio de trabajo.',
    status: {
        trial: 'Prueba',
        active: 'Activo',
        past_due: 'Pago pendiente',
        read_only: 'Solo lectura',
        canceled: 'Cancelado',
    },
    usageTitle: 'Uso',
    usageHint:
        'Las llamadas a la API y los créditos de IA empiezan de nuevo cada mes (UTC). Al llegar a un límite, lo que ya tiene sigue funcionando, pero no puede añadir más. Cuando se agotan las llamadas a la API o los créditos de IA del mes, las solicitudes a la API y las respuestas de IA se detienen hasta el mes siguiente.',
    unlimited: 'Ilimitado',
    fairUse: 'Ilimitado (uso razonable)',
    of: '{used} de {limit}',
    overLimit:
        'Límite superado: lo que ya existe sigue funcionando, pero no se puede añadir más.',
    resources: {
        users: 'Usuarios',
        phone_numbers: 'Números de WhatsApp',
        ai_agents: 'Agentes de IA',
        automation_flows: 'Flujos de automatización activos',
        storage_bytes: 'Almacenamiento',
        knowledge_sources: 'Fuentes de la base de conocimiento',
        knowledge_pages: 'Páginas web de la base de conocimiento',
        knowledge_text_bytes: 'Texto de la base de conocimiento',
        webhook_endpoints: 'Endpoints de webhook',
        contacts: 'Contactos',
    },
    limits: {
        users: 'Usuarios',
        phone_numbers: 'Números de WhatsApp',
        ai_agents: 'Agentes de IA',
        automation_flows: 'Flujos de automatización activos',
        ai_credits_per_month: 'Créditos de IA / mes',
        api_calls_per_month: 'Llamadas a la API / mes',
        storage_bytes: 'Almacenamiento',
        knowledge_sources: 'Fuentes de la base de conocimiento',
        knowledge_pages: 'Páginas web de la base de conocimiento',
        knowledge_text_bytes: 'Texto de la base de conocimiento',
        webhook_endpoints: 'Endpoints de webhook',
        webhook_deliveries_per_minute: 'Entregas de webhook / minuto',
        campaign_messages_per_second: 'Mensajes de campaña / segundo',
        contacts: 'Contactos',
        session_requests_per_minute: 'Solicitudes del panel / minuto',
        api_key_requests_per_minute: 'Solicitudes con clave de API / minuto',
    },
    apiCalls: 'Llamadas a la API este mes',
    apiCallsNone: 'La API pública no forma parte de este plan.',
    credits: {
        title: 'Créditos de IA este mes',
        hint: 'Cada solicitud de IA gasta créditos; las conversaciones largas gastan más. Al llegar a cero, las respuestas de IA se detienen y las conversaciones pasan a su equipo.',
        remaining: 'Quedan {remaining} de {granted} créditos',
        usedThisMonth: '{used} créditos usados este mes',
        resets: 'Se reinicia el {date}',
        unlimited: 'Medido, sin límite en este plan',
        exhausted:
            'Se han agotado los créditos de IA de este mes: las respuestas de IA y los pasos de IA con las claves de Messora están en pausa hasta el {date}.',
    },
    featuresTitle: 'Funciones',
    partnerActive: {
        title: 'Programa de proveedores',
        badge: 'Activo',
        description:
            'Su espacio de trabajo es un proveedor de notificaciones: gestione sus subclientes, sus créditos y el coste en créditos de cada plantilla mediante la Partner API con una clave de API que tenga los ámbitos de socio.',
        docs: 'Documentación de la Partner API',
    },
    included: 'Incluido',
    notIncluded: 'No incluido',
    notInstalled: 'Incluido, aún sin instalar',
    notActive: 'Incluido, ahora no activo',
    features: {
        custom_smtp: {
            name: 'Servidor SMTP propio',
            hint: 'Envíe correos electrónicos a través del servidor de correo propio de su empresa.',
        },
        byo_ai_keys: {
            name: 'Claves de IA propias',
            hint: 'Use sus propias claves de OpenAI, Anthropic, Gemini o DeepSeek; no se consumen créditos.',
        },
        custom_domain: {
            name: 'Dominio personalizado',
            hint: 'Abra el panel y la API en su propio dominio.',
        },
        public_api: {
            name: 'API pública',
            hint: 'Claves de API para sus propios sistemas.',
        },
        webhooks: {
            name: 'Webhooks',
            hint: 'Notificaciones de eventos firmadas a sus sistemas.',
        },
        ai_agents: {
            name: 'Agentes de IA',
            hint: 'Respuestas de IA, borradores y pasos de automatización con IA.',
        },
        mcp_server: {
            name: 'Servidor MCP',
            hint: 'Claude, ChatGPT, Cursor y otras aplicaciones de IA trabajan en el espacio de trabajo mediante MCP.',
        },
        ai_assistant: {
            name: 'Asistente de IA',
            hint: 'Un asistente en el panel que trabaja con sus datos; los cambios requieren su aprobación.',
        },
        mcp_contacts: {
            name: 'MCP: contactos',
            hint: 'Las aplicaciones de IA buscan y editan contactos, etiquetas y grupos.',
        },
        mcp_inbox: {
            name: 'MCP: bandeja de entrada',
            hint: 'Las aplicaciones de IA leen conversaciones, responden y asignan.',
        },
        mcp_messaging: {
            name: 'MCP: mensajes',
            hint: 'Las aplicaciones de IA envían mensajes y plantillas.',
        },
        mcp_templates: {
            name: 'MCP: plantillas y ofertas',
            hint: 'Las aplicaciones de IA crean borradores de plantilla y ofertas.',
        },
        mcp_campaigns: {
            name: 'MCP: campañas',
            hint: 'Las aplicaciones de IA preparan, programan y analizan campañas.',
        },
        mcp_automations: {
            name: 'MCP: automatizaciones',
            hint: 'Las aplicaciones de IA crean, activan y desactivan automatizaciones.',
        },
        mcp_webhooks: {
            name: 'MCP: webhooks',
            hint: 'Las aplicaciones de IA configuran endpoints de webhook.',
        },
        mcp_library: {
            name: 'MCP: biblioteca multimedia',
            hint: 'Las aplicaciones de IA consultan la biblioteca multimedia.',
        },
        mcp_insights: {
            name: 'MCP: búsqueda y analíticas',
            hint: 'Las aplicaciones de IA buscan y leen analíticas.',
        },
        mcp_market: {
            name: 'MCP: Market',
            hint: 'Las aplicaciones de IA leen el Market; la instalación queda en el Market y el asistente.',
        },
        mcp_ai_profiles: {
            name: 'MCP: perfiles de IA',
            hint: 'Las aplicaciones de IA leen y cambian los perfiles de IA (con agentes de IA en el plan).',
        },
        mcp_support: {
            name: 'MCP: soporte',
            hint: 'Las aplicaciones de IA leen, abren y responden las solicitudes de soporte del espacio de trabajo.',
        },
        partner: {
            name: 'Programa de proveedores (Partner API)',
            hint: 'Subclientes, sus créditos con fecha de caducidad y una tarifa en créditos por plantilla, mediante la Partner API.',
        },
    },
    compareTitle: 'Comparar planes',
    compareHint:
        'Los precios están en la moneda de su empresa (TL en Turquía, dólares estadounidenses en el extranjero); la página Facturación muestra el total con impuesto. Anual: 12 meses al precio de 10.',
    monthly: 'Mensual',
    yearly: 'Anual',
    perMonth: '{price} / mes',
    perYear: '{price} / año',
    customPricing: 'Según oferta',
    fromPrice: 'desde {price}',
    yourPlan: 'Su plan',
    change: {
        button: 'Cambiar plan',
        title: 'Solicitar un cambio de plan',
        description:
            'Elija el plan que desea y Messora se pondrá en contacto con usted. Para cambiar sin esperar, compre el plan en la página Facturación.',
        trial: 'La solicitud no cambia la fecha de fin de su prueba.',
        billing: 'Ir a Facturación',
        plan: 'Plan',
        cycle: 'Facturación',
        message: 'Mensaje (opcional)',
        messagePlaceholder:
            'P. ej., cuándo le gustaría cambiar o qué necesita.',
        submit: 'Enviar solicitud',
        sent: 'Solicitud enviada. Le responderemos en breve.',
        open: 'Cambio de plan solicitado: {plan} ({cycle}) el {date}. Le responderemos en breve.',
        ask: 'Enviar una solicitud',
    },
    upgrade: {
        title: 'No incluido en su plan',
        hint: '{feature} no forma parte de su plan.',
        link: 'Ver planes',
        limit: 'Ha alcanzado el límite de su plan ({resource}: {current} de {limit}).',
        limitAdded: 'Contactos nuevos en esta campaña: {added}.',
        limitShort: 'Se ha alcanzado el límite de su plan para {resource}.',
        market: 'Instalar desde el Market',
        marketTitle: 'Una extensión del Market',
        extension: {
            not_installed:
                '{feature} es una extensión del Market: instálela para usarla.',
            not_entitled:
                '{feature} no está incluido en su plan; obténgalo en el Market.',
            paused: '{feature} está en pausa: reanúdelo en el Market.',
            requires_inactive:
                '{feature} necesita otra extensión que no está activa.',
            inactive: '{feature} no está activo en su espacio de trabajo.',
        },
    },
    banner: {
        credits:
            'Se han agotado los créditos de IA de este mes; las respuestas de IA están en pausa.',
        link: 'Plan y uso',
    },
    email: {
        senderTitle: 'Remitente',
        senderHint:
            'Los correos electrónicos salen del remitente de Messora con el nombre de su empresa como nombre del remitente. Las respuestas van a su dirección de respuesta.',
        from: 'Dirección del remitente',
        displayName: 'Nombre del remitente',
        replyTo: 'Dirección de respuesta',
        replyToHint:
            'Adónde van las respuestas a sus correos electrónicos. Vacío: la dirección de Messora.',
        notConfigured: 'El remitente de Messora aún no está configurado.',
        mode: {
            platform: 'Remitente de Messora',
            custom: 'Su servidor SMTP',
        },
        customTitle: 'Su propio servidor SMTP',
        customHint:
            'Los planes Enterprise pueden enviar a través de su propio servidor de correo. Si falla, el correo electrónico sale del remitente de Messora y aquí se muestra una advertencia.',
        customLocked:
            'El envío a través de su propio servidor SMTP forma parte del plan Enterprise.',
        lastFailure:
            'Su servidor SMTP falló el {date} ({error}); el correo electrónico se envió desde el remitente de Messora.',
        saved: 'Configuración de correo electrónico guardada.',
        replyToInvalid:
            'Escriba una dirección de correo completa, por ejemplo info@example.com.',
    },
    ai: {
        storedUnused:
            'Este espacio de trabajo todavía tiene guardadas sus propias claves. Se conservan, pero no se usan en este plan; puede eliminarlas.',
        ownLocked:
            'Las claves de IA propias forman parte del plan Enterprise. Hasta entonces se usan Messora AI y los créditos de IA de su plan.',
        ownFallback:
            'Mientras no se haya elegido ninguna clave propia, o si la clave elegida está desactivada, se usa Messora AI y se contabilizan créditos de IA.',
    },
    gate: {
        apiKeys:
            'La API pública no forma parte de su plan. Las claves de API requieren el plan Growth o superior.',
        webhooks: 'Los webhooks no forman parte de su plan.',
    },
    admin: {
        nav: {
            plans: 'Planes',
            planRequests: 'Solicitudes de plan',
            aiKeys: 'Claves de IA',
        },
        plans: {
            title: 'Planes',
            description:
                'Límites, funciones y precios de tarifa de los planes. Los cambios se aplican a todas las empresas de un plan en 30 segundos.',
            add: 'Añadir plan',
            edit: 'Editar',
            key: 'Clave',
            name: 'Nombre',
            nameTr: 'Nombre (turco)',
            nameEn: 'Nombre (inglés)',
            descriptionTr: 'Descripción (turco)',
            descriptionEn: 'Descripción (inglés)',
            sort: 'Orden',
            tenants: 'Empresas',
            prices: 'Precios',
            priceMonthly: 'Precio mensual',
            priceYearly: 'Precio anual',
            customPricing: 'Precio según oferta',
            active: 'Activo',
            activeHint: 'Se puede asignar a empresas.',
            public: 'Público',
            publicHint:
                'Se muestra en la comparación de planes de los espacios de trabajo.',
            hidden: 'Oculto',
            inactive: 'Inactivo',
            limitsTitle: 'Límites',
            limitsHint: '0 significa sin límite.',
            featuresTitle: 'Funciones',
            saved: 'Plan guardado.',
            created: 'Plan añadido.',
            keyHint:
                'Letras minúsculas, dígitos, - y _ (no se puede cambiar más adelante).',
        },
        tenant: {
            title: 'Plan',
            description: 'El plan de la empresa, su uso y sus créditos de IA.',
            plan: 'Plan',
            assign: 'Guardar plan',
            assigned: 'Plan guardado.',
            downgradeHint:
                'No se elimina nada al bajar de plan: lo que supera un límite sigue funcionando; solo se impide crear más.',
            lots: 'Lotes de créditos',
            lotsEmpty: 'Todavía no hay lotes de créditos.',
            source: { plan: 'Plan', grant: 'Concesión', purchase: 'Compra' },
            granted: 'Concedidos',
            used: 'Usados',
            remaining: 'Restantes',
            expires: 'Caduca',
            never: 'Nunca',
            note: 'Nota',
            grant: 'Conceder créditos de IA',
            grantHint:
                'Se suman a los créditos mensuales del plan; se registran en ambos registros de auditoría.',
            credits: 'Créditos',
            expiresAt: 'Caduca (opcional)',
            grantNote: 'Motivo',
            granted_: 'Créditos concedidos.',
            submitGrant: 'Conceder',
            assignTitle: '¿Cambiar el plan de {from} a {to}?',
            assignText:
                'Los nuevos límites y funciones se aplican de inmediato. El periodo actual, la prueba y las proformas abiertas no cambian; el nuevo precio cuenta desde la próxima proforma. El cambio queda en el registro de auditoría de la empresa.',
        },
        limits: {
            title: 'Límites propios',
            description:
                'Límites y funciones que sustituyen a los del plan para esta empresa.',
            none: 'Sin límites propios. Se aplican los valores del plan.',
            edit: 'Editar',
            dialogHint:
                'Una fila activada sustituye el valor del plan. Una fila desactivada sigue el plan.',
            limitsTab: 'Límites',
            template: 'Plantilla',
            pickTemplate: 'Rellenar con una plantilla',
            noTemplates: 'Aún no hay plantillas',
            templateName: 'Nombre de la plantilla',
            saveTemplate: 'Guardar como plantilla',
            updateTemplate: 'Actualizar plantilla',
            deleteTemplate: 'Eliminar plantilla',
            deleteConfirm:
                '¿Eliminar {name}? Los límites de las empresas rellenadas con ella no cambian.',
            templateHint:
                'La plantilla se copia en la empresa. Cambiarla después no afecta a las empresas.',
            templateSaved: 'Plantilla guardada.',
            templateDeleted: 'Plantilla eliminada.',
            planValue: 'En el plan: {value}',
            useOwn: '{name}: valor propio',
            asPlanOn: 'En el plan: activado',
            asPlanOff: 'En el plan: desactivado',
            plan: 'Plan',
            on: 'Sí',
            off: 'No',
            clear: 'Volver todo al plan',
            save: 'Guardar límites',
            saved: 'Límites propios guardados.',
            count: '{count} valores propios',
            needPlan: 'Primero asigne un plan a la empresa.',
        },
        tenants: { plan: 'Plan' },
        aiKeys: {
            title: 'Claves de IA',
            description:
                'Las claves de proveedor de Messora. La IA de todas las empresas funciona siempre con estas claves y se paga con créditos de IA.',
            alwaysTitle: 'La IA siempre usa la clave de la plataforma',
            alwaysHint:
                'Las empresas no pueden elegir proveedor, modelo ni clave, ni conectar una propia. Se usa la clave predeterminada elegida abajo.',
            add: 'Añadir clave',
            kind: 'Proveedor',
            name: 'Nombre',
            apiKey: 'Clave de API',
            apiKeyKeep: 'Déjelo vacío para conservar la clave guardada.',
            baseUrl: 'Endpoint (opcional)',
            enabled: 'Activada',
            models: '{count} modelos',
            test: 'Probar',
            tested: 'Comprobado: {status}',
            remove: 'Quitar',
            removeConfirm:
                '¿Quitar la clave {name} de Messora? La IA que usa esta clave se detiene hasta que se elija otra clave predeterminada.',
            removed: 'Clave quitada.',
            saved: 'Clave guardada.',
            empty: 'Todavía no hay claves.',
            lastCheck: 'Última comprobación el {date}',
            kindsHint:
                'DeepSeek no está disponible: la lista publicada de subencargados no lo permite para la clave de la plataforma.',
            refusedTitle:
                'Las claves de DeepSeek no pueden servir a Messora AI',
            refusedHint:
                '{name}: la lista publicada de subencargados no permite DeepSeek para la clave de la plataforma, por lo que esta clave no se usa nunca. Elimínela y elija otra clave predeterminada si lo era.',
            creditsTitle: 'Créditos de IA y modelo predeterminado',
            creditsHint:
                'Créditos cobrados por llamada = coste según la tabla de precios de la plataforma (USD) × margen ÷ USD por crédito, redondeado al alza a 0,001 créditos. Un modelo sin precio cuesta el importe fijo por llamada correcta.',
            usdPerCredit: 'USD por crédito',
            markup: 'Margen',
            unpriced: 'Créditos por llamada sin precio',
            defaultProvider: 'Clave predeterminada',
            defaultModel: 'Modelo predeterminado',
            defaultHint:
                'Todos los espacios de trabajo funcionan con esta clave y este modelo. Sin ellos, la IA no funciona. Los espacios de trabajo nunca ven cuáles son.',
            none: 'Ninguno',
            settingsSaved: 'Configuración de IA guardada.',
            example:
                'Ejemplo: una llamada que cuesta 0,002 $ = {credits} créditos.',
            noneWarning:
                'Sin un proveedor predeterminado, las respuestas de IA quedan desactivadas en todos los espacios.',
        },
        email: {
            title: 'Remitente de correo electrónico',
            description:
                'El remitente de la plataforma para todos los correos electrónicos (Resend mediante SMTP). Los correos de los espacios de trabajo salen de él con el nombre de la empresa.',
            source: {
                panel: 'Configurado aquí',
                env: 'Desde el entorno (SMTP_*)',
                none: 'Sin configurar',
            },
            resendHint:
                'Resend: host smtp.resend.com, puerto 465, TLS «tls», usuario «resend», contraseña = la clave de API de Resend; la dirección del remitente debe estar en un dominio verificado en Resend.',
            envTitle: 'Entorno',
            envHint:
                'Sin un remitente configurado aquí, se usan las variables SMTP_* del entorno.',
            host: 'Host',
            port: 'Puerto',
            username: 'Usuario',
            password: 'Contraseña',
            passwordKeep: 'Déjelo vacío para conservar la contraseña guardada.',
            from: 'Remitente',
            tls: 'TLS',
            save: 'Guardar remitente',
            clear: 'Usar el entorno',
            saved: 'Remitente guardado.',
            testTo: 'Enviar un correo de prueba a',
            test: 'Enviar prueba',
            testSent: 'Correo de prueba enviado.',
        },
        requests: {
            title: 'Solicitudes de plan',
            description: 'Empresas que piden otro plan.',
            empty: 'No hay solicitudes.',
            all: 'Todas',
            status: { open: 'Abierta', done: 'Hecha', declined: 'Rechazada' },
            company: 'Empresa',
            from: 'De',
            to: 'A',
            cycle: 'Facturación',
            message: 'Mensaje',
            requestedBy: 'Solicitada por',
            created: 'Solicitada',
            resolve: 'Resolver',
            resolveTitle: 'Resolver la solicitud',
            outcome: 'Resultado',
            note: 'Nota',
            apply: 'Asignar ahora el plan solicitado',
            resolved: 'Solicitud cerrada.',
        },
    },
};

export default plans;

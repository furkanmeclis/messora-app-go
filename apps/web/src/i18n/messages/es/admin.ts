import type { Messages } from '../en';

/** The platform admin panel's shell, lists and settings. */
const admin: Messages['admin'] = {
    shell: {
        home: 'Inicio del administrador de la plataforma',
        detail: 'Detalles',
        shortcuts: 'Atajos de teclado',
        language: 'Idioma',
        light: 'Claro',
        dark: 'Oscuro',
        system: 'Sistema',
    },
    nav: {
        failedJobs: 'Tareas fallidas',
        onboardings: 'Altas de Tech Provider',
    },
    table: {
        all: 'Todos',
        status: 'Estado',
        dates: 'Fechas',
        from: 'Desde',
        to: 'Hasta',
        clearDates: 'Borrar fechas',
        clearFilters: 'Quitar filtros',
        filters: 'Filtros',
        reasonHint: 'Escriba al menos {min} caracteres.',
        csv: 'CSV',
        open: 'Abrir',
        details: 'Detalles',
        copyId: 'Copiar ID',
        emptyHint: 'Pruebe con otra búsqueda o quite los filtros.',
    },
    tenants: {
        allPlans: 'Todos los planes',
        allSubscriptions: 'Todas las suscripciones',
        noPlan: 'Sin plan (predeterminado)',
        visit: 'Abrir el panel de la empresa',
    },
    users: {
        anyMfa: 'Cualquier 2FA',
        mfaOn: '2FA activada',
        mfaOff: '2FA desactivada',
        anyRole: 'Cualquier rol',
        notAdmin: 'No es administrador de la plataforma',
        copyEmail: 'Copiar dirección de correo electrónico',
    },
    audit: {
        search: 'Buscar administrador, acción o cambios',
        allAreas: 'Todas las áreas',
        filterAction: 'Solo esta acción',
        entity: 'Registro',
        areas: {
            tenant: 'Empresas',
            domain: 'Dominios',
            support: 'Soporte',
            user: 'Cuentas',
            plan: 'Planes',
            billing: 'Facturación',
            platform: 'Configuración de la plataforma',
            tech_provider: 'Tech Provider',
        },
    },
    support: {
        ended: 'Finalizado',
        endSelected: 'Finalizar seleccionados',
        opened: 'Abierto',
        expires: 'Caduca',
    },
    requests: { search: 'Buscar empresa o solicitante' },
    payments: {
        search: 'Buscar remitente, concepto o referencia',
        amount: 'Importe',
        received: 'Recibido',
        sender: 'Remitente',
        description: 'Concepto',
        match: 'Coincidencia',
        candidates: '{count} candidata|{count} candidatas',
        matchManually: 'Asociar manualmente',
    },
    proformas: {
        search: 'Buscar número, referencia o empresa',
        due: 'Vencimiento',
        copyReference: 'Copiar referencia de pago',
    },
    invoices: {
        search: 'Buscar número o empresa',
        proforma: 'Proforma',
    },
    aiKeys: { models: 'Modelos', checked: 'Última comprobación' },
    domains: {
        empty: 'Aún no hay direcciones.',
        kind: 'Tipo',
        checked: 'Última comprobación',
        noAction: 'No hay nada que hacer: la dirección está verificada.',
    },
    jobs: { platform: 'Plataforma' },
    onboardings: {
        title: 'Altas de Tech Provider',
        description:
            'El registro integrado (Embedded Signup) de cada empresa con la app de Meta de Messora: en qué punto está, qué ha fallado y cuántas veces se ha intentado.',
        detailHint:
            'Los {count} pasos del registro integrado y lo que ocurrió en cada uno.',
        search: 'Buscar empresa, WABA, número o nombre',
        empty: 'Aún no hay altas.',
        emptyHint:
            'Aparecen aquí en cuanto una empresa conecta WhatsApp a través de Messora.',
        disabled: 'Tech Provider está desactivado',
        disabledHint:
            'Las empresas solo conectan sus propias apps de Meta. Active Tech Provider (tras la aprobación de Meta) para seguir aquí las altas.',
        status: {
            running: 'En curso',
            failed: 'Fallida',
            completed: 'Completada',
            cancelled: 'Abandonada',
        },
        columns: {
            company: 'Empresa',
            phone: 'ID del número de teléfono',
            step: 'Paso',
            status: 'Estado',
            error: 'Error',
            attempts: 'Intentos',
            updated: 'Actualizada',
        },
        done: 'Hecho',
        steps: {
            exchange: {
                name: 'Intercambio del código',
                hint: 'El código de un solo uso de Meta se convierte en el token de la empresa; con él se comprueban la WABA y el número.',
            },
            claim: {
                name: 'Reclamación',
                hint: 'La WABA se asigna a la empresa y se guarda su cuenta (desactivada hasta el final).',
            },
            subscribe: {
                name: 'Suscripción al webhook',
                hint: 'La app de Messora se suscribe a los webhooks de la WABA.',
            },
            register: {
                name: 'Registro del número',
                hint: 'El número se registra en la Cloud API con su PIN de verificación en dos pasos.',
            },
            sync_contacts: {
                name: 'Solicitar los contactos al teléfono',
                hint: 'Solicita los contactos a la aplicación WhatsApp Business. Meta lo acepta una vez por número, en 24 horas.',
            },
            sync_history: {
                name: 'Solicitar el historial de chats al teléfono',
                hint: 'Solicita a la aplicación WhatsApp Business los chats de los últimos 6 meses. Si se rechaza, se reintenta durante 24 horas.',
            },
            finish: {
                name: 'Finalización',
                hint: 'Se leen los números y el estado del token, y la cuenta se activa.',
            },
        },
        timeline: 'Pasos',
        actions: 'Acciones',
        business: 'ID de la empresa',
        pin: 'PIN',
        pinGenerated: 'Generado por Messora',
        pinOwn: 'Elegido por la empresa',
        started: 'Inicio',
        completed: 'Completada',
        openCompany: 'Abrir la empresa',
        retry: 'Reintentar desde el paso fallido',
        retried: 'Alta ejecutada de nuevo.',
        abandon: 'Marcar como abandonada',
        abandoned: 'Alta marcada como abandonada.',
        abandonTitle: '¿Marcar esta alta como abandonada?',
        abandonBody:
            'Se cancela como lo haría la empresa: la app de Messora sale de la WABA, se elimina la ruta y se borra una cuenta sin historial.',
        losesData:
            'Es posible que aún estén llegando contactos y chats del teléfono. Si marca esta conexión como abandonada, lo que está en camino se pierde y no se puede volver a solicitar para este número.',
        reason: 'Motivo (registro de auditoría, opcional)',
        codeRequired:
            'El intercambio del código ha fallado: el código de Meta solo funciona una vez, así que la empresa debe volver a conectarse con Meta desde su panel.',
    },
    plans: {
        month: 'mes',
        tenantCount: '{count} empresa|{count} empresas',
        compare: 'Todos los planes comparados',
        visibility: 'Visibilidad',
        showTenants: 'Empresas con este plan',
        empty: 'Aún no hay planes.',
        editHint:
            'Clave {key} · 1 empresa lo usa. Los cambios le llegan en 30 segundos.|Clave {key} · {count} empresas lo usan. Los cambios les llegan en 30 segundos.',
        saved: 'Todos los cambios guardados',
        fixErrors: 'Corrija primero los campos marcados.',
        publicHint:
            'Aparece en la página de precios y en la comparación de planes de los espacios de trabajo.',
        customPricingHint:
            'Se muestra como «bajo presupuesto»; los precios de abajo se conservan como referencia.',
        yearlyHint: 'Sin precio anual, un año cuesta diez meses.',
        yearlyWarning: 'El precio anual es mayor que doce pagos mensuales.',
        planned: 'Próximamente',
        previewHint: 'Cómo aparece el plan en la página pública de precios.',
        previewHidden: 'No público: oculto en la página de precios',
        previewStart: 'Empezar prueba gratuita',
        previewContact: 'Contactar con ventas',
        tabs: {
            general: 'General',
            pricing: 'Precios',
            limits: 'Límites',
            features: 'Funciones',
            extensions: 'Extensiones',
            tiers: 'Tramos de contactos',
            preview: 'Vista previa',
            history: 'Historial',
        },
        sections: {
            identity: 'Nombre y descripción',
            identityHint:
                'Se muestra a las empresas y en la página de precios en su idioma.',
            visibility: 'Disponibilidad',
            pricing: 'Precios de lista',
            pricingHint:
                'En dólares estadounidenses. La configuración de facturación decide si el impuesto está incluido. Vacío: no se muestra ni se vende.',
        },
        limitGroups: {
            workspace: 'Espacio de trabajo',
            messaging: 'Mensajería',
            ai: 'IA',
            api: 'API y webhooks',
        },
        featureGroups: {
            messaging: 'Mensajería',
            ai: 'IA',
            integrations: 'Integraciones',
            workspace: 'Espacio de trabajo',
            mcp: 'Paquetes de herramientas MCP',
            automation: 'Automatización',
        },
        marketExtension: 'Extensión del Market: {key}',
        featureNames: {
            mcp_server: 'Servidor MCP',
            ai_assistant: 'Asistente de IA',
        },
        featureHints: {
            mcp_server:
                'Claude, ChatGPT, Cursor y otros clientes de IA trabajan con el espacio de trabajo a través de MCP (paquetes de herramientas según el plan).',
            ai_assistant:
                'El asistente del panel que usa las mismas herramientas con las claves y los créditos de IA de Messora.',
        },
        units: {
            count: 'elementos',
            per_second: '/ segundo',
            per_minute: '/ minuto',
            per_month: '/ mes',
            bytes: 'GiB',
            credits: 'créditos / mes',
        },
        errors: {
            key: 'Letras minúsculas, dígitos, - y _; de 2 a 31 caracteres, empezando por una letra.',
            required: 'Obligatorio.',
            tooLong: 'Demasiado largo.',
            price: 'Un precio como 29 o 29.50.',
            limit: 'Un número entero, 0 o mayor.',
        },
        tiers: {
            title: 'Tramos de contactos',
            placeholder:
                'Los rangos de contactos con sus multiplicadores de precio se gestionarán aquí cuando se activen los pagos con tarjeta.',
        },
    },
    admins: {
        nav: 'Administradores de la plataforma',
        title: 'Administradores de la plataforma',
        description:
            'Las personas que pueden iniciar sesión en este panel. Para añadir o quitar a alguien se pide un motivo y un código de autenticación.',
        listTitle: 'Administradores',
        name: 'Nombre',
        email: 'Correo electrónico',
        mfa: 'Doble factor',
        mfaOn: 'Activado',
        mfaOff: 'Aún sin configurar',
        lastLogin: 'Último inicio de sesión',
        since: 'Administrador desde',
        never: 'Nunca',
        you: 'Usted',
        disabled: 'Desactivada',
        addTitle: 'Añadir un administrador',
        addDescription:
            'La persona necesita una cuenta de Messora. No se envía ninguna invitación: quien no tenga cuenta se registra primero.',
        emailPlaceholder: 'nombre@ejemplo.es',
        add: 'Añadir administrador',
        remove: 'Quitar',
        removeTitle: '¿Quitar a {email} como administrador de la plataforma?',
        removeBody:
            'Sus sesiones del panel de administración terminan de inmediato. Su cuenta y sus espacios de trabajo no cambian.',
        selfHint: 'No puede quitarse a sí mismo.',
        lastHint: 'No se puede quitar al último administrador activo.',
        addReason: 'p. ej., se ha unido al equipo de soporte',
        removeReason: 'p. ej., ha dejado el equipo',
        addSummary:
            '{email} podrá ver y cambiar todo en el panel de administración.',
        addedTitle: 'Administrador añadido',
        addedReady:
            '{email} ya puede iniciar sesión aquí con su contraseña y su código de autenticación.',
        addedSetup:
            '{email} ya puede iniciar sesión aquí. En su primer acceso configurará la verificación en dos pasos.',
        removedTitle: 'Administrador quitado',
        removedBody:
            '{email} ya no puede iniciar sesión aquí. Sus sesiones abiertas se han cerrado.',
    },
    stepUp: {
        step: 'Paso {n} de 2',
        reason: 'Motivo',
        reasonHint: 'Al menos 3 caracteres. Queda en el registro de auditoría.',
        code: 'Código de su aplicación de autenticación',
        codeHint:
            'El código de seis dígitos. No se hace nada hasta que confirme con él.',
        codeRetry:
            'No se ha cambiado nada. Cada código sirve una sola vez: espere al siguiente en la aplicación e introdúzcalo.',
    },
    settings: {
        saved: 'Configuración guardada.',
        unsaved: 'Cambios sin guardar',
        reset: 'Descartar',
        leaveUnsaved:
            'Tiene cambios sin guardar. ¿Salir de la página de todos modos?',
        leave: 'Salir sin guardar',
        groups: {
            access: 'Acceso',
            messaging: 'Mensajería e IA',
            billing: 'Facturación',
            website: 'Marca y sitio web',
            platform: 'Plataforma',
            alerts: 'Supervisión',
        },
        nav: {
            general: 'Registro y direcciones',
            flags: 'Indicadores de funciones',
            branding: 'Marca y soporte',
            legal: 'Páginas legales',
            limits: 'Uso razonable',
            media: 'Archivos y multimedia',
            alerts: 'Alertas',
        },
        signup: {
            title: 'Prueba',
            description:
                'Cuánto tiempo prueban Messora los nuevos espacios de trabajo (registro y empresas creadas aquí).',
            trialDays: 'Días de prueba',
            trialDaysHint:
                'De 1 a 90 días. Las empresas que ya están en prueba conservan su fecha de fin.',
        },
        branding: {
            pageTitle: 'Marca y aspectos legales',
            pageDescription:
                'El nombre de Messora, sus enlaces web y de soporte y sus páginas legales. Aparecen en los correos y en las pantallas de inicio de sesión.',
            description:
                'Los encabezados y pies de los correos los usan; los correos de los espacios de trabajo siguen mostrando el nombre de la propia empresa.',
            identity: 'Nombre y empresa',
            links: 'Sitio web y soporte',
            product_name: 'Nombre del producto',
            company_name: 'Razón social',
            company_nameHint: 'En el pie de todos los correos.',
            company_address: 'Dirección postal (opcional)',
            website_url: 'Sitio web',
            support_url: 'Página de soporte',
            support_urlHint:
                'El enlace «¿Necesita ayuda?» de todos los correos.',
            help_url: 'Centro de ayuda',
            help_urlHint:
                'Enlazado desde las pantallas de inicio de sesión. Vacío: la página de soporte.',
            status_url: 'Página de estado (opcional)',
            support_email: 'Correo electrónico de soporte (opcional)',
        },
        legal: {
            description:
                'Las páginas a las que enlazan las pantallas de inicio de sesión y registro y los correos. Solo direcciones https.',
            privacy_url: 'Política de privacidad',
            terms_url: 'Condiciones del servicio',
            cookies_url: 'Política de cookies (opcional)',
            data_request_url: 'Formulario de solicitud de datos (opcional)',
            kvkk_url: 'Aviso KVKK (opcional)',
            kvkk_urlHint:
                'Se muestra a las personas cuya región es Turquía; vacío oculta el enlace.',
            data_request_urlHint:
                'También la dirección de eliminación de datos facilitada a Meta.',
        },
        fairness: {
            pageTitle: 'Uso razonable',
            pageDescription:
                'Todas las empresas comparten los mismos servidores. Estos dos límites evitan que una empresa muy activa haga esperar a las demás.',
            title: 'Límites por empresa',
            description:
                'Iguales para todas las empresas. Un cambio guardado se aplica en medio minuto.',
            share: 'Parte de una empresa en momentos de carga',
            shareHint: '5–100 %. Por defecto, 50 %.',
            mps: 'Máximo de mensajes de campaña por segundo',
            mpsHint:
                'Todas las campañas de la empresa juntas. Por defecto, 200; 0 quita el límite.',
            shareExample:
                'Ejemplo: si el servidor puede hacer 20 tareas a la vez, en momentos de carga una empresa ocupa como máximo {n}.',
            mpsExample:
                'Ejemplo: una campaña para 10.000 personas tarda unos {time} o más.',
            mpsNone: 'Sin límite: solo se aplican los del plan y los de Meta.',
            guide: {
                title: 'Cómo funciona',
                shareTitle: 'Parte',
                share: 'Abarca todo el trabajo en segundo plano: envíos, importaciones y automatizaciones. Solo actúa cuando el servidor está lleno; si hay sitio, la empresa puede superar su parte.',
                mpsTitle: 'Velocidad de campañas',
                mps: 'Se aplica siempre y solo frena las campañas. No afecta a las respuestas de la bandeja de entrada.',
                waitTitle: 'Al llegar al límite',
                wait: 'No se pierde nada ni falla nada. El trabajo espera un momento y se hace cuando le toca.',
                orderTitle: 'Otros límites',
                order: 'Si el plan de la empresa tiene una velocidad menor, se aplica esa. Además rige el límite propio de Meta por número.',
                whenTitle: 'Cuándo cambiarlos',
                when: 'Bájelos si los mensajes de otras empresas se retrasan durante una campaña grande. Suba la velocidad si las campañas van lentas con el servidor libre.',
            },
        },
        media: {
            pageTitle: 'Archivos y multimedia',
            pageDescription:
                'Límites de subida por debajo de los topes del propio servidor (los límites de Meta y de la API siguen siendo el máximo).',
            title: 'Límites de subida',
            description: 'Solo pueden restringir los límites integrados.',
            import_max_mb: 'Archivo de importación de contactos',
            logo_max_kb: 'Logotipo del espacio de trabajo',
            inbound_max_mb: 'Archivo de cliente almacenado',
            range: '{min}–{max} {unit}',
        },
        flags: {
            pageTitle: 'Indicadores de funciones',
            pageDescription:
                'Interruptores para toda la plataforma de funciones que se están desplegando. Los planes deciden quién obtiene una función; un indicador decide si existe.',
            title: 'Indicadores',
            description:
                'Un indicador desactivado oculta la función en toda la plataforma; una vez activado, aparece en los espacios de trabajo cuyo plan la incluye.',
            items: {
                oauth_github: {
                    name: 'Iniciar sesión con GitHub',
                    hint: 'Necesita la app OAuth de GitHub.',
                },
                oauth_google: {
                    name: 'Iniciar sesión con Google',
                    hint: 'Necesita el cliente OAuth de Google.',
                },
                passkeys: {
                    name: 'Llaves de acceso',
                    hint: 'Inicio de sesión sin contraseña con WebAuthn.',
                },
                global_search: {
                    name: 'Búsqueda global',
                    hint: 'La paleta de comandos sobre contactos, conversaciones y más.',
                },
                web_push: {
                    name: 'Notificaciones push web',
                    hint: 'Notificaciones del navegador además del correo y las del panel.',
                },
                support_tickets: {
                    name: 'Solicitudes de soporte',
                    hint: 'Comentarios y solicitudes de soporte desde el panel.',
                },
                media_library: {
                    name: 'Biblioteca multimedia',
                    hint: 'La biblioteca de archivos compartida de la empresa.',
                },
                mcp_server: {
                    name: 'Servidor MCP',
                    hint: 'Un endpoint MCP con OAuth para clientes de IA.',
                },
                ai_assistant: {
                    name: 'Asistente de IA',
                    hint: 'El asistente del panel.',
                },
                status_page: {
                    name: 'Página de estado',
                    hint: 'status.messora.tech con el resumen público.',
                },
            },
        },
    },
};
export default admin;

import type { Messages } from '../en';

const platform: Messages['platform'] = {
    iys: {
        nav: 'İYS',
        title: 'Requisito de İYS',
        description:
            'Si las plantillas de marketing a números turcos (+90) requieren la extensión İYS o un consentimiento registrado, y qué empresas están exentas.',
        requirement: 'Requisito',
        requirementHint:
            'Activado: una empresa sin la extensión İYS envía plantillas de marketing a números +90 solo a personas con consentimiento registrado. Desactivado por defecto.',
        on: 'Activado',
        off: 'Desactivado',
        turnOn: 'Activar el requisito',
        turnOff: 'Desactivar el requisito',
        turnOnWarning:
            'El marketing a números +90 sin consentimiento registrado se detiene de inmediato para toda empresa sin la extensión İYS ni exención.',
        exemptCount: '{n} empresas están exentas.',
        saved: 'Requisito de İYS cambiado',
        exemptions: 'Empresas exentas',
        exemptionsHint:
            'Exime a una empresa desde su página (pestaña Ajustes).',
        noExemptions: 'Ninguna empresa está exenta.',
        tenantTitle: 'İYS',
        tenantHint:
            'Si esta empresa necesita la extensión İYS para los mensajes de marketing.',
        required: 'İYS requerido',
        notRequired: 'İYS no requerido',
        exempt: 'Exenta',
        configured: 'Conexión probada',
        extension: 'Extensión: {state}',
        states: {
            active: 'activa',
            not_installed: 'no instalada',
            not_entitled: 'no incluida',
            paused: 'en pausa',
            requires_inactive: 'necesita otra extensión',
            none: 'ninguna',
        },
        reason: 'Motivo: {reason}',
        exemptAction: 'Eximir de İYS',
        unexempt: 'Retirar la exención',
        exemptHint:
            'Se registra en los registros de auditoría de la plataforma y de la empresa.',
        exempted: 'Empresa eximida de İYS',
        unexempted: 'Exención retirada',
    },
    name: 'Administrador de la plataforma',
    nav: {
        techProvider: 'Meta Tech Provider',
        overview: 'Resumen',
        tenants: 'Empresas',
        users: 'Cuentas',
        settings: 'Configuración de la plataforma',
        metaRates: 'Tarifas de Meta',
        aiPrices: 'Precios de Ora',
        audit: 'Registro de auditoría',
        signOut: 'Cerrar sesión',
        sections: {
            today: 'Hoy',
            customers: 'Clientes',
            support: 'Soporte',
            revenue: 'Ingresos',
            growth: 'Crecimiento',
            product: 'Producto',
            health: 'Estado',
            settings: 'Configuración',
        },
        account: 'Mi cuenta',
        userMenu: 'Menú de la cuenta',
        privacy: 'Privacidad',
        supportAccess: 'Registro de acceso de soporte',
        collections: 'Cobros',
        documents: 'Documentos',
        promotions: 'Promociones',
        acquisition: 'Captación',
        visitors: 'Visitantes',
        prices: 'Precios',
        mobileApp: 'Aplicación móvil',
        systemStatus: 'Estado del sistema',
        mcp: 'MCP',
        fxRate: 'Tipo del banco central',
        revenueSummary: 'Resumen',
        tabs: {
            transfer: 'Transferencia',
            card: 'Tarjeta',
            paytr: 'Registros de PayTR',
            sources: 'Fuentes',
            server: 'Servidor',
            mobile: 'Móvil',
        },
    },
    login: {
        metaTitle: 'Inicio de sesión del administrador de la plataforma',
        title: 'Administrador de la plataforma',
        description:
            'Inicie sesión para gestionar las empresas y la configuración de Messora.',
        submit: 'Iniciar sesión',
        verifyTitle: 'Autenticación en dos pasos',
        verifyDescription:
            'Introduzca el código de 6 dígitos de su aplicación de autenticación o un código de recuperación.',
        verifySubmit: 'Verificar',
        useRecovery: 'Usar un código de recuperación',
        useApp: 'Usar la aplicación de autenticación',
        bootstrapHint:
            'Aún no existe ningún administrador de la plataforma. Abra el enlace que mostró `messora migrate` o ejecute `messora admin create`.',
    },
    bootstrap: {
        metaTitle: 'Crear el administrador de la plataforma',
        title: 'Crear el primer administrador de la plataforma',
        description:
            'Este enlace de un solo uso crea la cuenta que gestiona la plataforma. A continuación se configura la autenticación en dos pasos.',
        submit: 'Crear administrador',
        missing:
            'Este enlace está incompleto. Use el enlace completo del registro de la migración.',
        done: 'Ya existe un administrador de la plataforma. Inicie sesión.',
    },
    enroll: {
        metaTitle: 'Configurar la autenticación en dos pasos',
        title: 'Configurar la autenticación en dos pasos',
        description:
            'Los administradores de la plataforma deben usar una aplicación de autenticación. Escanee el código e introduzca el código de 6 dígitos que muestra.',
        start: 'Mostrar el código QR',
        secret: 'O introduzca esta clave: {secret}',
        code: 'Código de la aplicación',
        confirm: 'Activar',
        codesTitle: 'Guarde sus códigos de recuperación',
        codesBody:
            'Cada código le permite iniciar sesión una vez si pierde su teléfono. Solo se muestran ahora.',
        continue: 'Continuar al panel',
    },
    overview: {
        title: 'Resumen',
    },
    tenants: {
        title: 'Empresas',
        description:
            'Todos los espacios de trabajo de la plataforma, los más recientes primero.',
        search: 'Buscar por nombre, dirección o dominio',
        allStatuses: 'Todos los estados',
        region: {
            source: {
                owner: 'elegida por el propietario',
                signup: 'elegida al registrarse',
                derived: 'deducida del idioma',
                admin: 'fijada por un admin',
                backfill: 'rellenada automáticamente',
            },
            allRegions: 'Todas las regiones',
            allSources: 'Cualquier origen',
            needsReview: 'Por revisar',
            change: 'Cambiar',
            confirm: 'Confirmar',
            title: 'Cambiar la región de la empresa',
            warning:
                'La región determina la moneda y el impuesto. Los documentos existentes conservan su moneda; las nuevas facturas proforma usan la moneda y el impuesto de la nueva región. Ambos registros de auditoría guardan el cambio y el motivo.',
            country: 'País',
            reason: 'Motivo',
            save: 'Cambiar región',
        },
        create: 'Nueva empresa',
        empty: 'Ninguna empresa coincide.',
        more: 'Cargar más',
        columns: {
            name: 'Empresa',
            address: 'Dirección',
            status: 'Estado',
            subscription: 'Suscripción',
            members: 'Miembros',
            created: 'Creada',
            region: 'Región',
        },
        status: {
            active: 'Activa',
            suspended: 'Suspendida',
            deleted: 'Eliminada',
        },
        subscription: {
            trial: 'Prueba',
            active: 'Activa',
            past_due: 'Vencida',
            read_only: 'Solo lectura',
            canceled: 'Cancelada',
        },
        trialEnds: 'La prueba termina el {date}',
        createTitle: 'Nueva empresa',
        createDescription:
            'Abre el espacio de trabajo en su propio subdominio. Si indica la dirección del propietario, se envía una invitación de inmediato.',
        name: 'Nombre de la empresa',
        slug: 'Dirección',
        ownerEmail: 'Correo electrónico del propietario (opcional)',
        trialDays: 'Días de prueba',
        trialDaysHint: '0 empieza sin prueba.',
        language: 'Idioma del espacio de trabajo',
        created: 'Empresa creada.',
        acceptLink: 'Enlace de invitación (se muestra una vez)',
        acceptLinkHint:
            'Se ha enviado por correo electrónico si el correo está configurado. En caso contrario, compártalo usted.',
        copy: 'Copiar',
        copied: 'Copiado.',
    },
    tenant: {
        back: 'Todas las empresas',
        open: 'Abrir el panel',
        details: 'Detalles',
        detailsHint: 'Nombre, estado de la suscripción y prueba de la empresa.',
        rename: 'Cambiar nombre',
        save: 'Guardar',
        saved: 'Guardado.',
        trialEnd: 'Fin de la prueba',
        clearTrial: 'Borrar',
        noTrial: 'Sin fin de prueba',
        subscription: 'Suscripción',
        suspend: 'Suspender',
        unsuspend: 'Levantar la suspensión',
        suspendTitle: '¿Suspender {name}?',
        suspendBody:
            'Todas las direcciones de la empresa responden «suspendida» hasta que levante la suspensión. Sus datos se conservan.',
        reason: 'Motivo',
        suspended: 'Suspendida: {reason}',
        unsuspended: 'Suspensión levantada.',
        inviteOwner: 'Invitar propietario',
        inviteTitle: 'Invitar a un propietario',
        invited: 'Invitación creada.',
        domains: 'Dominios',
        addDomain: 'Añadir dominio personalizado',
        domainName: 'Dominio',
        domainHint: 'p. ej., panel.example.com',
        verify: 'Verificar ahora',
        makePrimary: 'Convertir en dirección principal',
        remove: 'Quitar',
        removeTitle: '¿Quitar {domain}?',
        removeBody: 'La empresa deja de responder en esta dirección.',
        removeAddress: 'Quitar dirección',
        removeMain:
            'Es la dirección principal: los enlaces y correos usarán la dirección restante de la empresa o la compartida.',
        dnsRecords: 'Registros DNS',
        primary: 'Principal',
        verified: 'Verificado',
        pending: 'Esperando al DNS',
        subdomain: 'Subdominio',
        notServing: 'No responde (plan)',
        hosting: 'Direcciones',
        addressesHint:
            'La empresa funciona en la dirección compartida y en sus propias direcciones. Puedes quitar cualquiera de las propias.',
        sharedHint: 'Abierta para todas las empresas, no se puede quitar.',
        ownHosts: 'Direcciones propias (Enterprise)',
        sharedOnly: 'Solo dirección compartida',
        sharedUrl: 'Dirección compartida',
        linksUrl: 'Enlaces y correos electrónicos',
        subdomainSlug: 'Nombre del subdominio',
        subdomainEnable: 'Activar subdominio',
        subdomainRename: 'Cambiar nombre del subdominio',
        subdomainSaved: 'Subdominio guardado.',
        ownHostsKurumsal:
            'Las direcciones propias (subdominio y dominios personalizados) son para el plan Enterprise. Esta empresa funciona en la dirección compartida.',
        ownHostsPaused:
            'El plan ya no incluye direcciones propias: se conservan, pero no responden, y vuelven con el plan Enterprise.',
        custom: 'Personalizado',
        dns: {
            intro: 'Añada estos dos registros en el panel DNS del dominio (Spaceship, GoDaddy, Cloudflare, …).',
            routing: '1. Enrutamiento',
            routingHint: 'Envía a los visitantes a Messora.',
            verification: '2. Comprobación de propiedad',
            verificationHint:
                'Demuestra que el dominio es suyo. Una vez añadido, pulse «Verificar ahora».',
            type: 'Tipo',
            host: 'Nombre (Host)',
            value: 'Valor',
            fullName: 'Nombre completo: {name}',
            hostWarning:
                'Escriba solo el nombre corto. La mayoría de los paneles añaden {zone} por sí solos; el nombre completo crearía el registro con un nombre incorrecto.',
            apex: 'Es un dominio raíz: la mayoría de los paneles no admiten un CNAME en @. Use un registro ALIAS/ANAME si su proveedor lo ofrece, o añada una subdirección como www.',
            lastCheck: 'Última comprobación {time}: {error}',
            verified:
                'Propiedad verificada. La dirección funciona mientras se mantenga el registro de enrutamiento.',
        },
        txtHint:
            'Añada este registro TXT en el proveedor DNS del dominio y después pulse «Verificar ahora»:',
        support: 'Acceso de soporte',
        supportTitle: 'Abrir el panel de la empresa',
        supportBody:
            'Una sesión de duración limitada que queda en el registro de auditoría de la empresa; su panel muestra un aviso durante toda la sesión.',
        supportReason: 'Motivo (visible para la empresa)',
        supportMinutes: 'Minutos',
        supportWrite: 'Permitir cambios (si no, solo lectura)',
        supportStart: 'Abrir panel',
        supportStarted: 'Sesión de soporte abierta en una pestaña nueva.',
        members: '{count} miembro|{count} miembros',
    },
    users: {
        region: 'Región',
        title: 'Cuentas',
        description: 'Personas de todas las empresas.',
        search: 'Buscar por correo electrónico o nombre',
        empty: 'Ninguna cuenta coincide.',
        columns: {
            name: 'Nombre',
            email: 'Correo electrónico',
            status: 'Estado',
            memberships: 'Empresas',
            lastLogin: 'Último inicio de sesión',
        },
        admin: 'Administrador de la plataforma',
        unverified: 'Sin verificar',
        resetRequired: 'Requiere contraseña nueva',
        mfa: '2FA',
        locked: 'Bloqueada',
        active: 'Activa',
        disabled: 'Desactivada',
        never: 'Nunca',
    },
    purge: {
        button: 'Eliminar para siempre',
        section: 'Eliminación permanente',
        sectionHint: 'Para pruebas y cuentas de ensayo. No se puede deshacer.',
        suspendFirst: 'Para eliminarla, suspende antes la empresa.',
        title: '¿Eliminar {name} para siempre?',
        companyBody:
            'Se eliminan todos los registros, archivos y datos de búsqueda de la empresa. Nadie recibe correos ni notificaciones. No se puede deshacer.',
        endedBody:
            'Elimina los contactos, conversaciones y archivos del espacio de trabajo y las cuentas que solo pertenecen a él. La fecha y los pagos se comprueban de nuevo justo antes de eliminar. No se puede deshacer.',
        keepsRecords:
            'Se conservan las facturas, los pagos y los contratos aceptados que exige la ley.',
        accountBody:
            'Se elimina la cuenta y todo lo vinculado a ella. Lo que la persona escribió en las empresas queda sin nombre. No se puede deshacer.',
        checking: 'Contando lo que se eliminaría…',
        checkFailed: 'No se pudo contar. Inténtalo de nuevo.',
        again: 'Reintentar',
        rows: 'Registros',
        files: 'Archivos',
        search: 'Datos de búsqueda',
        accounts: 'Cuentas',
        tables: 'Mostrar {count} tabla|Mostrar {count} tablas',
        includeAccounts:
            'Eliminar también {count} cuenta que solo está en esta empresa|Eliminar también {count} cuentas que solo están en esta empresa',
        includeAccountsHint:
            'Si está desactivado, esas cuentas quedan sin empresa.',
        type: 'Escribe {value} para confirmar',
        running: 'Eliminando…',
        done: '{name} se eliminó para siempre.',
        failed: 'La eliminación no terminó. Puedes iniciarla de nuevo.',
        blocked: 'No se puede eliminar',
        blockers: {
            first_company: 'Es la empresa propia de la plataforma.',
            company_active: 'La empresa está activa. Suspéndela antes.',
            issued_invoices:
                'Tiene {count} factura emitida.|Tiene {count} facturas emitidas.',
            received_payments:
                'Tiene {count} pago recibido.|Tiene {count} pagos recibidos.',
            platform_admin:
                'La cuenta es administradora de la plataforma. Quita antes ese acceso.',
            sole_owner:
                'Única propietaria de {count} empresa. Nombra a otra persona o elimina antes esa empresa.|Única propietaria de {count} empresas. Nombra a otras personas o elimina antes esas empresas.',
            not_due:
                'El espacio de trabajo vuelve a estar activo o su fecha no ha llegado.',
            payment_pending:
                'Hay un pago de esta empresa en proceso. Resuélvalo primero.',
        },
    },
    user: {
        back: 'Todas las cuentas',
        memberships: 'Membresías',
        none: 'No es miembro de ninguna empresa.',
        companies: 'Empresas',
        twoFactor: 'Doble factor',
        sessions: 'Sesiones abiertas',
        sessionsHint: 'Dónde tiene la sesión iniciada ahora.',
        noSessions: 'No hay sesiones abiertas.',
        mobileApp: 'Aplicación móvil',
        devices: 'Dispositivos con la aplicación',
        joined: 'Se unió el {date}',
        account: 'Cuenta',
        number: 'Número de cuenta',
        signIn: 'Métodos de acceso',
        password: 'Contraseña',
        passwordSet: 'Definida',
        linked: 'Cuentas vinculadas',
        history: 'Acciones de administración',
        historyHint: 'Lo que el equipo de la plataforma hizo en esta cuenta.',
        noHistory: 'No se hizo nada en esta cuenta.',
        disable: 'Desactivar cuenta',
        enable: 'Activar cuenta',
        disableTitle: '¿Desactivar {email}?',
        disableBody:
            'Se cierra la sesión de la persona en todas partes y no puede iniciar sesión en ninguna empresa hasta que active la cuenta.',
        resetMfa: 'Restablecer la verificación en dos pasos',
        resetMfaTitle: '¿Restablecer la verificación en dos pasos de {email}?',
        resetMfaBody:
            'Solo para quien perdió su dispositivo y sus códigos de recuperación. Primero compruebe su identidad por un canal distinto al de la solicitud.',
        resetMfaCheck: '¿Cómo se comprobó la identidad?',
        resetMfaCheckExample:
            'P. ej. llamada al número registrado de la empresa, número fiscal comparado',
        resetMfaCheckHint:
            'Al menos 10 caracteres. Solo se ve en el registro de auditoría de la plataforma. No escriba números de identidad ni el contenido de documentos.',
        resetMfaReasonExample:
            'P. ej. perdió el teléfono y los códigos de recuperación',
        resetMfaReasonHint:
            'Al menos 10 caracteres. La empresa de la persona también lo ve en su registro de auditoría.',
        resetMfaSummary:
            '{email}: se cierran todas las sesiones, la persona recibe por correo un enlace para una contraseña nueva y vuelve a configurar la verificación en dos pasos al iniciar sesión.',
        resetMfaDoneTitle: 'Verificación en dos pasos restablecida',
        resetMfaDone:
            'Se envió un correo a {email}. Con el enlace, la persona define una contraseña nueva e inicia sesión.',
        forceReset: 'Exigir una contraseña nueva',
        forceResetTitle: '¿Exigir una contraseña nueva?',
        forceResetBody:
            'Se cierran todas las sesiones y la persona recibe un enlace de restablecimiento. Podrá entrar de nuevo con la contraseña nueva. La verificación en dos pasos sigue activa: esto no ayuda a quien perdió su dispositivo de autenticación.',
        done: 'Hecho.',
    },
    support: {
        title: 'Sesiones de soporte',
        description:
            'Cada vez que un administrador de la plataforma abrió el panel de una empresa.',
        empty: 'Todavía no hay sesiones de soporte.',
        columns: {
            company: 'Empresa',
            admin: 'Administrador',
            reason: 'Motivo',
            access: 'Acceso',
            window: 'Periodo',
        },
        end: 'Finalizar ahora',
        ended: 'Finalizada.',
        active: 'Activa',
        readOnly: 'Solo lectura',
        write: 'Cambios permitidos',
    },
    settings: {
        title: 'Configuración de la plataforma',
        description: 'Ajustes que se aplican a toda la plataforma.',
        signup: 'Registro autónomo',
        signupHint:
            'Cualquiera puede abrir una empresa (prueba de 14 días) en la dirección de la plataforma.',
        addresses: 'Direcciones',
        baseDomain: 'Dominio base',
        adminUrl: 'Panel de administración',
        platformUrl: 'Dirección de registro',
        configured: 'Configurado',
        notConfigured: 'Sin configurar',
        replyTo: 'Dirección de respuesta',
        replyToHint:
            'Adónde van las respuestas a los correos de la plataforma (opcional).',
        saved: 'Configuración guardada.',
        notSet: 'Sin establecer',
    },
    metaRates: {
        title: 'Tarifas de Meta',
        description:
            'Una única tabla de tarifas para toda la plataforma; todas las empresas calculan con ella el precio de sus mensajes.',
    },
    aiPrices: {
        title: 'Precios de Ora',
        description:
            'Una única tabla de precios para toda la plataforma; con ella se calculan los costes de Ora de todas las empresas.',
    },
    audit: {
        title: 'Registro de auditoría',
        description:
            'Lo que han hecho los administradores de la plataforma, lo más reciente primero.',
        empty: 'No hay entradas.',
        columns: {
            when: 'Cuándo',
            who: 'Quién',
            action: 'Acción',
            company: 'Empresa',
            details: 'Detalles',
        },
        more: 'Cargar más',
    },
    techProvider: {
        statuses: { ok: 'Correcto', warning: 'Advertencia', error: 'Error' },
        title: 'Meta Tech Provider',
        description:
            'La aplicación de Meta propia de Messora, con la que las empresas conectan WhatsApp mediante el registro insertado («Conectar con Meta»).',
        switch: 'Conectar con Meta',
        ownApp: 'App de Meta de la empresa',
        ownAppHint:
            'Si está activado, las empresas también pueden conectarse manualmente con su propia app de Meta. Si no, los números nuevos solo se conectan a través de Meta; los números ya conectados siguen funcionando.',
        switchHint:
            'Cuando está activado, todas las empresas ven «Conectar con Meta». Actívelo solo después de que Meta haya aprobado a Messora como Tech Provider. Al desactivarlo también se detienen los eventos de las empresas conectadas de esta forma.',
        ready: 'Configurado',
        incomplete: 'Incompleto',
        app: 'Aplicación de Meta de Messora',
        appHint:
            'ID y secreto de la aplicación (Configuración de la aplicación → Información básica), la configuración del registro insertado (Inicio de sesión con Facebook para empresas → Configuraciones) y un token de usuario del sistema del negocio de Messora. Los secretos se guardan cifrados y nunca se muestran.',
        appId: 'ID de la aplicación',
        configurationId: 'ID de configuración del registro insertado',
        businessId: 'ID del portfolio comercial',
        businessIdHint:
            'El negocio de Meta de Messora. Nuestros propios números se listan desde sus cuentas de WhatsApp.',
        appSecret: 'Secreto de la aplicación',
        systemToken: 'Token de usuario del sistema',
        secretPlaceholder: 'Déjelo vacío para conservarlo',
        version: 'Versión de la API Graph',
        scopes: 'La revisión de aplicaciones debe conceder: {scopes}.',
        saved: 'Configuración de Tech Provider guardada.',
        webhook: 'Webhook',
        webhookHint:
            'Introdúzcalos en WhatsApp → Configuración de la aplicación y suscríbase a los campos (al menos messages). Todas las empresas conectadas a través de Messora usan esta única dirección.',
        callbackUrl: 'URL de devolución de llamada',
        verifyToken: 'Token de verificación',
        rotate: 'Nuevo token de verificación',
        unrouted:
            'Eventos de cuentas desconocidas desde que se inició la API: {count}',
        test: 'Probar con Meta',
        testHint:
            'Comprueba las credenciales de la aplicación y el token de usuario del sistema (debug_token), el ID de configuración y la suscripción al webhook de la aplicación.',
        testButton: 'Probar',
        coexistence: {
            title: 'Números que siguen en el teléfono (coexistencia)',
            hint: 'Las empresas pueden conectar un número y seguir usándolo en la aplicación WhatsApp Business. No lo active para clientes hasta que una prueba con un número turco real haya salido bien. Desactivarlo no afecta a los números conectados.',
            nobody: 'Activado, pero sin espacios de trabajo elegidos; nadie lo ve.',
        },
        keys: {
            coexistence: 'Números que siguen en el teléfono',
            app: 'Aplicación',
            configuration: 'Configuración',
            system_user_token: 'Token de usuario del sistema',
            webhook: 'Webhook',
        },
        codes: {
            tp_coexistence_ok:
                'La aplicación está suscrita a todos los campos de webhook que necesitan estos números.',
            tp_coexistence_fields:
                'Para estos números, suscriba también el webhook a: {missing}.',
            tp_app_ok: 'Meta ha aceptado el ID y el secreto de la aplicación.',
            tp_app_missing:
                'Introduzca el ID y el secreto de la aplicación de Meta de Messora.',
            tp_app_invalid:
                'Meta ha rechazado las credenciales de la aplicación: {detail}',
            tp_configuration_ok:
                'Hay un ID de configuración del registro insertado establecido.',
            tp_configuration_missing:
                'Cree una configuración del registro insertado e introduzca su ID.',
            tp_system_token_ok:
                'El token de usuario del sistema es válido y tiene todos los permisos.',
            tp_system_token_missing:
                'No hay ningún token de usuario del sistema del negocio de Messora guardado.',
            tp_system_token_invalid:
                'Meta indica que el token de usuario del sistema no es válido: {detail}',
            tp_system_token_other_app:
                'El token de usuario del sistema pertenece a la aplicación {token_app}, no a {app_id}.',
            tp_system_token_scopes:
                'Al token de usuario del sistema le falta {missing}.',
            tp_subscription_ok:
                'El webhook de la aplicación apunta a la dirección de Tech Provider de Messora.',
            tp_subscription_missing:
                'La aplicación no tiene webhook para cuentas de WhatsApp Business; introduzca {callback_url} con el token de verificación.',
            tp_subscription_url:
                'El webhook de la aplicación apunta a {current}, no a {callback_url}.',
            tp_subscription_inactive:
                'El webhook de WhatsApp de la aplicación no está activo.',
            tp_subscription_fields:
                'El webhook de la aplicación no está suscrito al campo messages.',
            tp_subscription_error:
                'Meta no ha devuelto las suscripciones al webhook de la aplicación: {detail}',
        },
    },
};
export default platform;

import type { Messages } from '../en';

/** The MCP server: consent screen, connected apps, admin list. */
const mcp: Messages['mcp'] = {
    categories: {
        contacts: {
            name: 'Contactos',
            desc: 'Buscar, añadir, cambiar y restaurar contactos; cambiar su consentimiento; etiquetas, grupos, segmentos, notas.',
        },
        inbox: {
            name: 'Bandeja de entrada',
            desc: 'Leer, responder, asignar, traspasar y cerrar conversaciones; enviar los borradores de la IA; notas internas, respuestas rápidas.',
        },
        messaging: {
            name: 'Mensajes',
            desc: 'Enviar mensajes de WhatsApp y plantillas aprobadas.',
        },
        templates: {
            name: 'Plantillas y ofertas',
            desc: 'Listar plantillas, crear y modificar borradores de plantillas y ofertas.',
        },
        campaigns: {
            name: 'Campañas',
            desc: 'Borradores de campaña, comprobación, mensajes de prueba, iniciar y programar, pausar, cancelar; resultados.',
        },
        automations: {
            name: 'Automatizaciones',
            desc: 'Crear automatizaciones, activarlas y desactivarlas.',
        },
        webhooks: {
            name: 'Webhooks',
            desc: 'Configurar endpoints de webhook y probarlos.',
        },
        library: {
            name: 'Biblioteca multimedia',
            desc: 'Ver los archivos del espacio de trabajo, cambiarles el nombre, moverlos y compartirlos; carpetas.',
        },
        insights: {
            name: 'Búsqueda y análisis',
            desc: 'Resumen y estadísticas, horas de silencio, precios de Meta, referidos, el estado de las solicitudes de datos y, para proveedores, el uso de sus clientes; búsqueda y sus notificaciones en las áreas que permita aquí.',
        },
        market: {
            name: 'Market',
            desc: 'Ver las extensiones del Market con su estado, sus conexiones y lo que añadieron, recomendar una extensión con su enlace al Market, ver y cambiar los ajustes no sensibles de una extensión instalada (instalar, comprar y quitar siguen en el Market).',
        },
        ai_profiles: {
            name: 'Perfiles de IA',
            desc: 'Ver y cambiar perfiles de IA; pasar una conversación a la IA o recuperarla.',
        },
        support: {
            name: 'Soporte',
            desc: 'Las solicitudes de soporte de su espacio de trabajo con Messora: leer, abrir y responder.',
        },
        departments: {
            name: 'Departamentos',
            desc: 'Departamentos, miembros y enrutamiento; transferir o tomar conversaciones y fijar tu estado (tu propio sistema de enrutamiento y los ajustes de toda la empresa quedan en el panel).',
        },
        tickets: {
            name: 'Tickets',
            desc: 'Leer, abrir y cambiar tickets, escribir a su contacto y añadir notas.',
        },
        knowledge: {
            name: 'Base de conocimiento',
            desc: 'Las fuentes, páginas y respuestas que usa tu IA: leer, añadir y cambiar.',
        },
        iys: {
            name: 'İYS',
            desc: 'Si el İYS te afecta, las bajas por comunicar y lo que falta en las plantillas; las credenciales nunca se muestran.',
        },
        stores: {
            name: 'Tiendas',
            desc: 'Tus tiendas en línea conectadas y los pedidos del cliente de una conversación.',
        },
        workspace: {
            name: 'Espacio de trabajo y equipo',
            desc: 'Ajustes, miembros y roles, uso de la IA y tareas fallidas. Solo lectura, sin direcciones de correo.',
        },
    },
    consent: {
        metaTitle: 'Conectar una aplicación',
        title: '{client} quiere trabajar en su espacio de trabajo de Messora',
        subtitle:
            'Actuará en su nombre, exactamente con los permisos de su rol, hasta que la desconecte.',
        verified: 'Aplicación reconocida',
        unverified: 'Aplicación no verificada',
        unverifiedBody:
            'Messora no reconoce esta aplicación. Continúe solo si ha iniciado usted mismo esta conexión y confía en la aplicación.',
        claims: 'Esta aplicación dice ser {brand}, pero sus códigos van a {host}, no a {brand}. No continúe salvo que esté seguro.',
        claimsMetadata:
            'Esta aplicación dice ser {brand}, pero sus datos proceden de {host} y sus códigos van a {redirect}, no a {brand}. No continúe salvo que esté seguro.',
        metadataHost: 'Datos de la aplicación desde',
        workspace: 'Espacio de trabajo',
        signedInAs: 'Sesión iniciada como {name} · {email}',
        switch: 'Usar otro espacio de trabajo',
        accessTitle: 'Podrá',
        accessHint:
            'Solo dentro de su rol. Eliminar el espacio de trabajo, miembros y roles, facturación, claves de API, configuración de seguridad y exportaciones de datos nunca están disponibles para las aplicaciones.',
        tools: '{count} herramienta|{count} herramientas',
        readOnly: 'Solo lectura',
        notInPlan: 'No incluido en su plan',
        noneForRole: 'Nada para su rol',
        redirect: 'Después volverá a {host}.',
        existing:
            'Ya conectó esta aplicación antes: al volver a permitirla se actualiza su acceso.',
        approve: 'Permitir acceso',
        deny: 'Cancelar',
        approving: 'Conectando…',
        planTitle: 'Su plan no incluye el servidor MCP',
        planBody:
            'Mejore el plan del espacio de trabajo para conectar aplicaciones de IA como Claude, ChatGPT o Cursor.',
        errorTitle: 'Esta conexión no puede continuar',
        back: 'Volver a la aplicación',
        toPanel: 'Ir a Messora',
        support:
            'Las sesiones de soporte no pueden conectar aplicaciones. Inicie sesión con su propia cuenta para continuar.',
    },
    page: {
        endpointTitle: 'Dirección MCP',
        endpointHint:
            'Añada esta dirección a su aplicación de IA como servidor MCP remoto (conector personalizado). La aplicación abrirá Messora para que pueda autorizarla.',
        copy: 'Copiar',
        copied: 'Dirección copiada',
        howTitle: 'Cómo conectarse',
        how: {
            claude: 'Settings → Connectors → Add custom connector y pegue la dirección.',
            chatgpt:
                'Settings → Apps & Connectors → Create (modo desarrollador), pegue la dirección y elija la autenticación OAuth.',
            cursor: 'Settings → Tools & MCP → New MCP server e introduzca la dirección como url.',
            vscode: 'Command Palette → “MCP: Add Server” → HTTP y pegue la dirección.',
        },
        packsTitle: 'Paquetes de herramientas',
        packsHint:
            'Con todos los paquetes tiene disponibles {count} herramientas.',
        locked: 'No incluido en el plan',
        notInstalled: 'No instalado',
        paused: 'En pausa',
        requiresInactive: 'Necesita otra extensión',
        mine: 'Mis aplicaciones',
        workspace: 'Todos los miembros',
        listTitle: 'Aplicaciones conectadas',
        columns: {
            app: 'Aplicación',
            member: 'Miembro',
            access: 'Acceso',
            lastUsed: 'Último uso',
            calls: 'Llamadas',
            connected: 'Conectada',
            status: 'Estado',
        },
        active: 'Conectada',
        revoked: 'Desconectada',
        never: 'Nunca',
        disconnect: 'Desconectar',
        confirmTitle: '¿Desconectar {client}?',
        confirmBody:
            'La aplicación pierde el acceso de inmediato. Solo podrá volver a conectarse cuando alguien la autorice de nuevo.',
        disconnected: 'Aplicación desconectada',
        emptyTitle: 'Aún no hay aplicaciones conectadas',
        emptyBody:
            'Añada la dirección MCP a Claude, ChatGPT, Cursor u otra aplicación de IA para trabajar con Messora desde allí.',
        unverified: 'No verificada',
        all: 'Todos los paquetes',
    },
    admin: {
        title: 'Conexiones MCP',
        description:
            'Aplicaciones de IA conectadas a espacios de trabajo mediante el servidor MCP; puede desconectar cualquiera de ellas.',
        search: 'Aplicación, correo del miembro o empresa',
        active: 'Conexiones activas',
        tenants: 'Empresas',
        calls: 'Llamadas a herramientas',
        status: {
            all: 'Todas',
            active: 'Conectadas',
            revoked: 'Desconectadas',
        },
        columns: {
            company: 'Empresa',
            app: 'Aplicación',
            member: 'Miembro',
            access: 'Acceso',
            lastUsed: 'Último uso',
            calls: 'Llamadas',
            connected: 'Conectada',
            status: 'Estado',
        },
        revoke: 'Desconectar',
        confirmTitle: '¿Desconectar esta aplicación?',
        confirmBody:
            'Todos los tokens de la conexión dejan de funcionar de inmediato; queda constancia en el registro de auditoría del espacio de trabajo.',
        revoked: 'Desconectada',
        empty: 'No hay conexiones',
    },
    gate: {
        title: 'MCP de administración',
        description:
            'Conecta una app de IA como Claude al panel de administración: revisa errores, atiende el soporte y lee las cifras, en tu nombre.',
        endpointTitle: 'Dirección MCP de administración',
        endpointHint:
            'Añade esta dirección a tu app de IA como servidor MCP remoto (conector personalizado). La app abre este panel para que la autorices; se exige el inicio de sesión en dos pasos.',
        warning:
            'Las respuestas a tickets que escribe la app llegan a los clientes por correo al instante. Cada llamada, incluidas las lecturas, queda en el registro de auditoría.',
        toolsTitle: 'Herramientas',
        groups: {
            errors: 'Errores',
            mobile: 'App móvil',
            support: 'Soporte',
            companies: 'Empresas y usuarios',
            system: 'Sistema',
            google: 'Google y adquisición',
        },
        readOnly: 'Solo lectura',
        writes: 'Modifica datos',
        connectionsTitle: 'Conexiones',
        columns: {
            app: 'App',
            admin: 'Administrador',
            calls: 'Llamadas',
            lastUsed: 'Último uso',
            connected: 'Conectada',
            status: 'Estado',
        },
        mine: 'Tú',
        status: { active: 'Conectada', revoked: 'Desconectada' },
        revoke: 'Desconectar',
        confirmTitle: '¿Desconectar esta app?',
        confirmBody:
            'Todos los tokens de la conexión caducan al instante; habrá que autorizar la app de nuevo.',
        revoked: 'Conexión terminada',
        empty: 'Aún no hay apps conectadas',
        consent: {
            metaTitle: 'Conectar una app al panel de administración',
            title: '{client} quiere trabajar en el panel de administración de Messora',
            subtitle:
                'Actuará en tu nombre, con permisos de administrador de la plataforma, hasta que la desconectes. El inicio de sesión en dos pasos sigue siendo obligatorio.',
            accessTitle: 'Podrá',
            accessHint:
                'La facturación, los pagos, los planes, las cuentas de administrador y los ajustes nunca están disponibles para las apps.',
            reply: 'Las respuestas de soporte que escriba llegan a los clientes al instante.',
        },
    },
    via: 'a través de {client} (MCP)',
};

export default mcp;

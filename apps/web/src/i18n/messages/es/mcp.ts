import type { Messages } from '../en';

/** The MCP server: consent screen, connected apps, admin list. */
const mcp: Messages['mcp'] = {
    categories: {
        contacts: {
            name: 'Contactos',
            desc: 'Buscar, crear y actualizar contactos; etiquetas, grupos, notas.',
        },
        inbox: {
            name: 'Bandeja de entrada',
            desc: 'Leer conversaciones, responder, asignar, cerrar, notas internas.',
        },
        messaging: {
            name: 'Mensajes',
            desc: 'Enviar mensajes de WhatsApp y plantillas aprobadas.',
        },
        templates: {
            name: 'Plantillas y ofertas',
            desc: 'Listar plantillas, crear borradores de plantillas y ofertas.',
        },
        campaigns: {
            name: 'Campañas',
            desc: 'Borradores de campañas, comprobación previa, programación, resultados.',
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
            desc: 'Listar los archivos del espacio de trabajo.',
        },
        insights: {
            name: 'Búsqueda y análisis',
            desc: 'Buscar en el espacio de trabajo, resumen y estadísticas.',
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
    via: 'a través de {client} (MCP)',
};

export default mcp;

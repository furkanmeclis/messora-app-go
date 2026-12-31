import type { Messages } from '../en';

const aiApps: Messages['aiApps'] = {
    packs: {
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
            desc: 'Departamentos, miembros y enrutamiento; transferir o tomar conversaciones y fijar tu estado (el clasificador y los ajustes de toda la empresa quedan en el panel).',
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
    title: 'Aplicaciones de IA',
    heroTitle: 'Trabaje con Messora desde su aplicación de IA',
    heroBody:
        'Pregunte a Claude, ChatGPT o Cursor quién espera respuesta o pídales que preparen una campaña. Trabajan en este espacio de trabajo en su nombre, con los permisos de su rol.',
    connect: 'Conectar una aplicación',
    connectHint: 'Se hace una vez por aplicación, mejor desde el ordenador.',
    other: 'Otra aplicación',
    otherNote: 'Cualquier aplicación que admita un servidor MCP remoto',
    claudeCodeNote: 'En la terminal',
    setupTitle: 'Conectar {app}',
    step: {
        copy: 'Copie su dirección de Messora',
        run: 'Ejecute esto en la terminal',
        add: 'Añádala en {app}',
        addOther: 'Añádala en la aplicación',
        allow: 'Permítalo en Messora',
        allowBody:
            'La aplicación abre Messora en el navegador. Inicie sesión, revise lo que puede hacer y elija «Permitir acceso».',
        done: 'Después aparece aquí y puede desconectarla cuando quiera.',
    },
    how: {
        other: 'Busque «servidor MCP remoto» o «conector personalizado» en sus ajustes y pegue la dirección. Si pide autenticación, elija OAuth.',
        claude: 'Settings → Connectors → Add custom connector y pegue la dirección.',
        chatgpt:
            'Settings → Apps & Connectors → Create (modo desarrollador), pegue la dirección y elija la autenticación OAuth.',
        cursor: 'Settings → Tools & MCP → New MCP server e introduzca la dirección como url.',
        vscode: 'Command Palette → “MCP: Add Server” → HTTP y pegue la dirección.',
    },
    copy: 'Copiar',
    copied: 'Copiado',
    send: 'Enviar a mi ordenador',
    connected: 'Aplicaciones conectadas',
    none: 'Aún no hay ninguna aplicación conectada.',
    mine: 'Mis aplicaciones',
    everyone: 'Todos los miembros',
    lastUsed: 'Último uso {when}',
    neverUsed: 'Aún sin usar',
    ended: 'Desconectada',
    unverified: 'Sin verificar',
    unverifiedBody:
        'Messora no reconoce esta aplicación. Desconéctela si no la conectó usted.',
    may: 'Puede usar',
    facts: {
        member: 'Miembro',
        since: 'Conectada',
        used: 'Último uso',
        calls: 'Solicitudes hasta ahora',
        host: 'Dirección',
    },
    disconnect: 'Desconectar',
    confirmTitle: '¿Desconectar {app}?',
    confirmBody:
        'La aplicación pierde el acceso de inmediato. Solo podrá volver a conectarse si alguien lo permite de nuevo.',
    disconnected: 'Aplicación desconectada.',
    can: 'Qué pueden hacer las aplicaciones',
    canHint:
        'Al conectar una aplicación elige qué recibe. Eliminar, miembros y roles, pagos, ajustes de seguridad y exportaciones de datos nunca están abiertos a las aplicaciones.',
    readOnly: 'Solo lectura',
    notInPlan: 'No incluido en su plan',
    notForRole: 'Nada para su rol',
    keptTitle: 'Su plan ya no incluye esto',
    keptBody:
        'Las aplicaciones de abajo no pueden funcionar ahora mismo. Aún puede desconectarlas.',
};

export default aiApps;

import type { Messages } from '../en';

const gates: Messages['gates'] = {
    locked: 'No incluido en su plan',
    badge: 'Plan',
    includedIn: 'Incluido en',
    notSoldYet: 'Próximamente como paquete complementario.',
    upgrade: 'Mejorar plan',
    market: {
        badge: 'Extensión del Market',
        install: 'Instalar desde el Market',
        get: 'Obtenerla en el Market',
        resume: 'Reanudar en el Market',
        open: 'Abrir en el Market',
        not_installed:
            'Este módulo es una extensión del Market. Su plan puede usarla: instálela desde el Market.',
        not_entitled:
            'Este módulo es una extensión del Market que su plan no incluye. Puede obtenerla en el Market.',
        paused: 'La extensión del Market de este módulo está en pausa. Reanúdela en el Market para volver a usarla.',
        requires_inactive:
            'La extensión del Market de este módulo necesita otra extensión que no está activa. Revísela en el Market.',
    },
    learnMore: 'Más información',
    close: 'Ahora no',
    existing:
        'Su plan ya no incluye este módulo. Lo que configuró antes sigue visible: puede revisarlo y eliminarlo, pero no modificarlo ni ampliarlo.',
    public_api: {
        title: 'Acceso a la API',
        body: 'Conecte su tienda, su CRM o su propio software con Messora mediante una API REST.',
        b1: 'Envíe mensajes y plantillas y gestione contactos desde sus sistemas',
        b2: 'Claves de API con permisos y cuotas mensuales',
        b3: 'Una referencia interactiva en la dirección de su espacio de trabajo',
    },
    webhooks: {
        title: 'Webhooks',
        body: 'Messora avisa a sus sistemas en cuanto ocurre algo: solicitudes HTTPS firmadas a su dirección.',
        b1: 'Mensajes, conversaciones, campañas y contactos como eventos',
        b2: 'Solicitudes firmadas, reintentos automáticos y registro de entregas',
        b3: 'Entregas de prueba y cargas de ejemplo para cada evento',
    },
    ai_agents: {
        title: 'Agentes de IA',
        body: 'Los agentes de IA atienden a los clientes a cualquier hora con su propio conocimiento y transfieren a su equipo cuando hace falta.',
        b1: 'Respuestas a partir de su base de conocimiento y sus reglas',
        b2: 'Transferencia a una persona con un resumen',
        b3: 'Pasos de IA dentro de sus automatizaciones',
    },
    byo_ai_keys: {
        title: 'Sus propias claves de IA',
        body: 'Use sus propias claves de OpenAI, Anthropic o Gemini en lugar de los créditos de IA de Messora.',
        b1: 'Facturación directa con su proveedor de IA',
        b2: 'Elija los modelos que prefiera',
        b3: 'Sin límite de créditos de IA para sus agentes',
    },
    custom_smtp: {
        title: 'Su propio servidor de correo',
        body: 'Envíe invitaciones y notificaciones desde su propio dominio a través de su servidor SMTP.',
        b1: 'Correos desde su propia dirección y dominio',
        b2: 'La entregabilidad y reputación de su servidor',
        b3: 'Un envío de prueba antes del cambio',
    },
    custom_domain: {
        title: 'Su propia dirección',
        body: 'Su equipo inicia sesión en su propio dominio o subdominio.',
        b1: 'Su marca en la barra de direcciones',
        b2: 'Un certificado configurado automáticamente',
        b3: 'API y referencia de la API en la misma dirección',
    },
    mcp_server: {
        title: 'Servidor MCP',
        body: 'Permita que herramientas de IA como Claude, ChatGPT o Cursor trabajen con su espacio de trabajo de Messora.',
        b1: 'Una dirección segura para todas las herramientas de IA',
        b2: 'Exactamente los permisos de su rol',
        b3: 'Automatizaciones, plantillas y mensajes desde su herramienta de IA',
    },
    ai_assistant: {
        title: 'Asistente de IA',
        body: 'Un asistente dentro del panel que prepara con usted campañas, automatizaciones e informes.',
        b1: 'Pida en lenguaje natural y quede hecho',
        b2: 'Trabaja con sus datos y los permisos de su rol',
        b3: 'Cada paso crítico requiere su aprobación',
    },
};
export default gates;

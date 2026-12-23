import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Secciones de configuración',
    jump: 'Ir a una página de configuración',
    groups: {
        workspace: 'Espacio de trabajo',
        channels: 'Canales',
        messaging: 'Mensajería',
        ai: 'IA',
        developer: 'Desarrolladores',
        email: 'Correo electrónico',
        security: 'Seguridad',
        notifications: 'Notificaciones',
    },
    items: {
        approvals: 'Aprobaciones',
        iys: 'İYS',
        general: 'General',
        regional: 'Idioma y hora',
        team: 'Equipo y roles',
        plan: 'Plan y uso',
        billing: 'Facturación',
        referrals: 'Referidos',
        meta: 'Conexión con WhatsApp',
        'phone-numbers': 'Números',
        'meta-rates': 'Precios de Meta',
        consent: 'Consentimiento y baja',
        'campaign-protection': 'Protección de campañas',
        'quiet-hours': 'Horas de silencio',
        'template-defaults': 'Valores predeterminados de plantillas',
        library: 'Biblioteca multimedia',
        'quick-replies': 'Respuestas rápidas',
        'ai-settings': 'Configuración de IA',
        'ai-profiles': 'Perfiles de IA',
        'ai-providers': 'Proveedores',
        'ai-models': 'Modelos',
        'ai-usage': 'Uso',
        'api-keys': 'Claves de API',
        webhooks: 'Webhooks',
        mcp: 'Aplicaciones conectadas (MCP)',
        'api-docs': 'Referencia de la API',
        email: 'Servidor de correo electrónico',
        security: 'Verificación en dos pasos y sesiones',
        'audit-log': 'Registro de auditoría',
        privacy: 'Datos y privacidad',
        notifications: 'Notificaciones predeterminadas',
    },
    pages: {
        approvals: {
            title: 'Aprobaciones',
            description:
                'Solicitudes de plantilla que esperan a un propietario o administrador.',
        },
        iys: {
            title: 'İYS',
            description:
                'El sistema turco de gestión de mensajes: comprobaciones de consentimiento y comunicación de bajas para números turcos (+90).',
        },
        mcp: {
            title: 'Aplicaciones conectadas',
            description:
                'Clientes de IA como Claude, ChatGPT y Cursor que trabajan en este espacio de trabajo en su nombre.',
        },
        general: {
            title: 'General',
            description: 'El nombre y el logotipo de su organización.',
        },
        regional: {
            title: 'Idioma y hora',
            description:
                'Valores predeterminados para los nuevos miembros: idioma, zona horaria y formatos de fecha y hora.',
        },
        security: {
            title: 'Verificación en dos pasos y sesiones',
            description:
                'Qué roles deben usar la autenticación en dos pasos y cuánto dura una sesión.',
        },
        plan: {
            title: 'Plan y uso',
            description: 'Lo que incluye su plan y cuánto se ha usado.',
        },
        billing: {
            title: 'Facturación',
            description: 'Suscripción, pagos, facturas y saldo de mensajes.',
        },
        meta: {
            title: 'Conexión con WhatsApp',
            description:
                'Cómo se conecta Messora a Meta para sus números de WhatsApp.',
        },
        'meta-rates': {
            title: 'Precios de Meta',
            description:
                'Las tarifas por mensaje de Meta que se usan para estimar costes.',
        },
        consent: {
            title: 'Consentimiento y baja',
            description:
                'Palabras de baja y de reactivación, confirmaciones y cómo se trata el consentimiento desconocido.',
        },
        'campaign-protection': {
            title: 'Protección de campañas',
            description:
                'Cuándo una campaña en curso se pausa sola para proteger su número.',
        },
        'quiet-hours': {
            title: 'Horas de silencio',
            description:
                'Horas en las que las campañas y automatizaciones retienen sus mensajes hasta la mañana.',
        },
        'template-defaults': {
            title: 'Valores predeterminados de plantillas',
            description:
                'Con qué empieza una plantilla nueva en el editor de plantillas: idioma, categoría y pie.',
        },
        library: {
            title: 'Biblioteca multimedia',
            description:
                'Si los archivos nuevos se comparten con todo el equipo de forma predeterminada.',
        },
        'quick-replies': {
            title: 'Respuestas rápidas',
            description:
                'Respuestas guardadas que todo el equipo inserta con "/" en la bandeja de entrada.',
        },
        ai: {
            title: 'IA',
            description:
                'Cómo funciona la IA en su espacio de trabajo: valores predeterminados, proveedores, modelos y uso.',
        },
        email: {
            title: 'Correo electrónico',
            description:
                'El remitente de los correos electrónicos de su espacio de trabajo y su propio servidor SMTP.',
        },
        referrals: {
            title: 'Referidos',
            description:
                'Invite a empresas con su enlace y obtenga recompensas cuando paguen.',
        },
        privacy: {
            title: 'Datos y privacidad',
            description:
                'Solicitudes para exportar, anonimizar o eliminar todos los datos de su empresa.',
        },
        notifications: {
            title: 'Notificaciones predeterminadas',
            description:
                'Lo que reciben de forma predeterminada los miembros de este espacio de trabajo; cada persona puede cambiarlo en su cuenta.',
            body: 'Las notificaciones se configuran por persona: cada miembro las elige en su propia cuenta.',
            open: 'Abrir mis preferencias de notificaciones',
        },
    },
    unsavedTitle: '¿Salir sin guardar?',
    unsavedBody: 'Los cambios de esta página aún no se han guardado.',
    leave: 'Salir',
    stay: 'Quedarse',
};
export default settingsNav;

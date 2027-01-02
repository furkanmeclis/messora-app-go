import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Secciones de configuración',
    jump: 'Ir a una página de configuración',
    groups: {
        company: 'Empresa',
        plan: 'Plan y pagos',
        whatsapp: 'WhatsApp',
        messaging: 'Mensajería',
        ai: 'Ora',
        integrations: 'Integraciones',
        records: 'Registros y datos',
    },
    items: {
        approvals: 'Aprobaciones',
        iys: 'İYS',
        general: 'Configuración de la empresa',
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
        'auto-replies': 'Respuestas automáticas',
        'template-defaults': 'Valores predeterminados de plantillas',
        'quick-replies': 'Respuestas rápidas',
        'ai-settings': 'Configuración de Ora de la empresa',
        'ai-usage': 'Uso',
        'api-keys': 'Claves de API',
        webhooks: 'Webhooks',
        mcp: 'Aplicaciones conectadas (MCP)',
        email: 'Servidor de correo electrónico',
        'audit-log': 'Registro de auditoría',
        'failed-jobs': 'Tareas fallidas',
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
            title: 'Configuración de la empresa',
            description:
                'Nombre y logotipo de la empresa, idioma y hora, reglas de inicio de sesión.',
        },
        plan: {
            title: 'Plan y uso',
            description: 'Lo que incluye su plan y cuánto se ha usado.',
        },
        billing: {
            title: 'Facturación',
            description: 'Suscripción, proformas, pagos y facturas.',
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
                'Quién recibe mensajes de marketing, cómo se dan de baja los clientes y cómo vuelven.',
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
        'auto-replies': {
            title: 'Respuestas automáticas',
            description:
                'Cómo se detectan los mensajes automáticos de bienvenida y ausencia de los clientes y qué se hace con ellos.',
        },
        'template-defaults': {
            title: 'Valores predeterminados de plantillas',
            description:
                'Con qué empieza una plantilla nueva en el editor de plantillas: idioma, categoría y pie.',
        },
        'quick-replies': {
            title: 'Respuestas rápidas',
            description:
                'Respuestas guardadas que todo el equipo inserta con "/" en la bandeja de entrada.',
        },
        ai: {
            title: 'Ora',
            description:
                'Active Ora, fije sus límites y siga los créditos usados.',
        },
        'ai-usage': {
            title: 'Uso de Ora',
            description:
                'Créditos de Ora usados: por día, finalidad y campaña.',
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
        'failed-jobs': {
            title: 'Tareas fallidas',
            description:
                'Tareas en segundo plano que no terminaron tras varios intentos. Reinténtelas o elimínelas.',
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
    leave: 'Salir sin guardar',
    stay: 'Seguir en la página',
};
export default settingsNav;

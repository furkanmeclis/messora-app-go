import type { Messages } from '../en';

const team: Messages['team'] = {
    title: 'Equipo',
    tabs: { members: 'Miembros', invitations: 'Invitaciones', roles: 'Roles' },
    you: 'Usted',
    yourRole: 'Su rol',
    membersHidden:
        'La lista de miembros la ven quienes gestionan el equipo. Pídala a un administrador si la necesita.',
    empty: 'Aún no hay miembros.',
    status: { active: 'Activo', disabled: 'Desactivado' },
    twoFactor: 'Inicio de sesión en dos pasos',
    twoFactorOn: '2FA activada',
    twoFactorOff: '2FA desactivada',
    lastSignIn: 'Último inicio de sesión {when}',
    neverSignedIn: 'Nunca ha iniciado sesión',
    activity: 'Actividad',
    activityHint:
        'Messora muestra cuándo inició sesión cada miembro por última vez; no se registra la presencia en tiempo real.',
    email: 'Correo electrónico',
    role: 'Rol',
    timezone: 'Zona horaria',
    memberSince: 'Miembro desde {date}',
    roles: {
        owner: 'Propietario',
        admin: 'Administrador',
        manager: 'Responsable',
        agent: 'Agente',
    },
    roleSummary: {
        owner: 'Todo, incluido el tema y otros propietarios.',
        admin: 'Dirige el espacio de trabajo: usuarios, canales, configuración y todas las funciones.',
        manager:
            'Dirige la mensajería: contactos, campañas, plantillas y automatizaciones.',
        agent: 'Atiende a los clientes en la bandeja de entrada.',
    },
    permissionCount: '{count} de {total} permisos',
    areas: {
        ai: 'Ora',
        api_keys: 'Claves de API',
        audit: 'Registro de auditoría',
        automations: 'Automatizaciones',
        campaigns: 'Campañas',
        channels: 'Cuentas de WhatsApp',
        contacts: 'Contactos',
        conversations: 'Conversaciones',
        extensions: 'Mercado',
        knowledge: 'Base de conocimiento',
        library: 'Biblioteca',
        messages: 'Mensajes',
        partner: 'API de socios',
        privacy: 'Privacidad',
        search: 'Búsqueda',
        segments: 'Segmentos',
        settings: 'Configuración',
        support: 'Soporte',
        templates: 'Plantillas',
        users: 'Equipo',
        webhooks: 'Webhooks',
    },
    /** What each permission allows (contacts.read → contacts_read). */
    permissions: {
        knowledge_manage:
            'Añadir, actualizar y eliminar fuentes de la base de conocimiento de Ora',
        knowledge_read: 'Ver la base de conocimiento de Ora',
        ai_manage:
            'Conectar proveedores de IA, editar precios, configuración y perfiles de Ora',
        ai_read: 'Ver proveedores, modelos, precios y perfiles de IA',
        api_keys_manage: 'Crear y revocar claves de API',
        audit_read: 'Ver el registro de auditoría',
        automations_manage:
            'Crear, editar, activar y desactivar automatizaciones',
        automations_read: 'Ver automatizaciones',
        campaigns_create: 'Crear y editar campañas en borrador',
        campaigns_delete: 'Eliminar o archivar campañas',
        campaigns_pause: 'Pausar y cancelar campañas',
        campaigns_read: 'Ver campañas y estadísticas',
        campaigns_start: 'Iniciar y reanudar campañas',
        channels_manage: 'Conectar cuentas de WhatsApp y cambiar credenciales',
        channels_read: 'Ver cuentas y números de WhatsApp',
        contacts_create: 'Crear contactos',
        contacts_delete: 'Eliminar contactos',
        contacts_export: 'Exportar contactos',
        contacts_import: 'Importar contactos desde archivos',
        contacts_read: 'Ver contactos, etiquetas y grupos',
        contacts_update: 'Editar contactos, etiquetas, grupos y notas',
        conversations_assign: 'Asignar, cerrar y reabrir conversaciones',
        conversations_read:
            'Ver conversaciones asignadas a uno mismo o sin asignar',
        conversations_read_all: 'Ver todas las conversaciones',
        conversations_reply: 'Enviar mensajes en conversaciones',
        extensions_manage:
            'Instalar y quitar extensiones del mercado en el espacio de trabajo',
        library_manage:
            'Editar, compartir y eliminar todos los archivos del equipo en la biblioteca',
        library_read: 'Ver y usar la biblioteca multimedia',
        library_upload:
            'Subir a la biblioteca multimedia y editar los archivos propios',
        messages_send: 'Enviar mensajes mediante la API para desarrolladores',
        partner_manage:
            'Crear y modificar subclientes, conceder y ajustar créditos y fijar la tarifa de créditos por plantilla',
        partner_read:
            'Ver los subclientes del proveedor, sus créditos y la tarifa de créditos por plantilla',
        partner_send:
            'Enviar notificaciones para subclientes y leer su estado y las plantillas (nada más de la API de socios)',
        privacy_manage:
            'Solicitar la exportación, anonimización o eliminación de los datos de la empresa',
        search_read:
            'Buscar en el espacio de trabajo (cada tipo requiere además su propio permiso de lectura)',
        segments_manage: 'Crear, editar y eliminar segmentos',
        segments_read: 'Ver segmentos',
        settings_read: 'Ver la configuración del espacio de trabajo',
        settings_update: 'Cambiar la configuración del espacio de trabajo',
        support_manage:
            'Responder, cerrar y valorar todas las solicitudes de soporte del espacio de trabajo',
        templates_manage: 'Crear, eliminar y sincronizar plantillas',
        templates_read: 'Ver plantillas de mensajes',
        users_manage: 'Invitar usuarios, cambiar roles y desactivar cuentas',
        webhooks_manage: 'Gestionar webhooks salientes',
    },
    invite: {
        button: 'Invitar',
        title: 'Invitar a un miembro',
        body: 'Recibirá un enlace para crear su cuenta. Las invitaciones caducan a los 7 días.',
        email: 'Correo electrónico',
        emailInvalid: 'Introduzca un correo electrónico válido.',
        role: 'Rol',
        send: 'Enviar invitación',
        emailed:
            'Hemos enviado una invitación a {email}. También puede compartir este enlace:',
        noEmail:
            'El correo electrónico no está configurado. Comparta este enlace con {email}; solo se muestra una vez:',
        link: 'Enlace de invitación',
        copyLink: 'Copiar enlace',
        linkCopied: 'Enlace copiado',
    },
    invitation: {
        empty: 'No hay invitaciones pendientes.',
        expires: 'Caduca {when}',
        expired: 'Caducada',
        revoke: 'Revocar',
        revokeConfirm: '¿Revocar la invitación de {email}?',
        revoked: 'Invitación revocada',
    },
};
export default team;

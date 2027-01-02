import type { Messages } from '../en';

const apiKeys: Messages['apiKeys'] = {
    requiresExtension: 'Requiere la extensión {extension}',
    title: 'Claves de API',
    description:
        'Credenciales para integraciones. Úselas como Authorization: Bearer msk_live_….',
    empty: 'Aún no hay claves de API',
    emptyHint: 'Cree una clave para conectar otro sistema con Messora.',
    columns: {
        name: 'Nombre',
        scopes: 'Permisos',
        lastUsed: 'Último uso',
        expires: 'Caduca',
    },
    base: {
        title: 'Su dirección de API',
        description:
            'Envíe sus solicitudes a esta dirección. Una clave solo abre este espacio de trabajo; en la dirección de otra empresa responde 401.',
        copy: 'Copiar URL base',
        copied: 'URL base copiada',
        sample: 'Probar una clave',
    },
    never: 'Nunca',
    revoke: 'Revocar',
    revoked: 'Clave de API revocada.',
    revokedMany:
        '{count} clave de API revocada.|{count} claves de API revocadas.',
    revokeManyTitle:
        '¿Revocar {count} clave de API?|¿Revocar {count} claves de API?',
    create: {
        button: 'Crear clave',
        title: 'Crear una clave de API',
        description: 'Conceda solo los permisos que necesita la integración.',
        copyNow:
            'Copie la clave ahora. Por su seguridad, no se volverá a mostrar.',
        copyKey: 'Copiar clave',
        keyCopied: 'Clave copiada',
        done: 'Hecho',
        name: 'Nombre',
        namePlaceholder: 'Sincronización del CRM',
        expiresAfter: 'Caduca a los (días)',
        expiresHint: 'Déjelo vacío para una clave que no caduque.',
        scopes: 'Permisos',
        search: 'Buscar un permiso',
        selectedCount:
            '{count} permiso seleccionado|{count} permisos seleccionados',
    },
    /** What each permission allows; the same keys as the API's catalogue. */
    permissions: {
        'answer_reviews.decide':
            'Ver los temas de las evaluaciones de respuestas y decidir objeciones; solo en el panel',
        'knowledge.read': 'Ver la base de conocimiento de Ora',
        'knowledge.answer':
            'Ver y responder las preguntas que Ora no supo responder; sin permiso para gestionar la base de conocimiento, la respuesta espera aprobación',
        'knowledge.manage':
            'Añadir, actualizar y eliminar fuentes de la base de conocimiento de Ora',
        'iys.read':
            'Ver los ajustes de İYS, las comunicaciones de baja y la revisión de plantillas',
        'iys.manage':
            'Cambiar los ajustes de İYS y aprobar o cancelar las comunicaciones a İYS',
        'ai.manage':
            'Editar los perfiles de Ora y, para las personas elegidas por el propietario, la configuración de Ora',
        'ai.read':
            'Ver la configuración de Ora, los perfiles y el uso de créditos',
        'api_keys.manage': 'Crear y revocar claves de API',
        'audit.read': 'Ver el registro de auditoría',
        'automations.manage':
            'Crear, editar, activar y desactivar automatizaciones',
        'automations.read': 'Ver automatizaciones',
        'campaigns.create': 'Crear y editar borradores de campañas',
        'campaigns.delete': 'Eliminar o archivar campañas',
        'campaigns.pause': 'Pausar y cancelar campañas',
        'campaigns.read': 'Ver campañas y estadísticas',
        'campaigns.start': 'Iniciar y reanudar campañas',
        'channels.manage':
            'Conectar cuentas de WhatsApp y cambiar credenciales',
        'channels.read': 'Ver cuentas y números de WhatsApp',
        'contacts.create': 'Crear contactos',
        'contacts.delete': 'Eliminar contactos',
        'contacts.export': 'Exportar contactos',
        'contacts.import': 'Importar contactos desde archivos',
        'contacts.read': 'Ver contactos, etiquetas y grupos',
        'contacts.update': 'Editar contactos, etiquetas, grupos y notas',
        'conversations.assign': 'Asignar, cerrar y reabrir conversaciones',
        'conversations.read':
            'Ver las conversaciones asignadas a uno mismo o sin asignar',
        'conversations.read_all': 'Ver todas las conversaciones',
        'conversations.reply': 'Enviar mensajes en conversaciones',
        'extensions.manage':
            'Instalar y quitar extensiones del mercado en el espacio de trabajo',
        'library.manage':
            'Editar, compartir y eliminar todos los archivos del equipo en la biblioteca',
        'library.read': 'Ver y usar la biblioteca multimedia',
        'library.upload':
            'Subir archivos a la biblioteca multimedia y editar los propios',
        'messages.send':
            'Enviar mensajes a través de la API para desarrolladores',
        'partner.manage':
            'Crear y modificar subclientes, conceder y ajustar créditos y definir la tarifa de créditos por plantilla',
        'partner.read':
            'Ver los subclientes del proveedor, sus créditos y la tarifa de créditos por plantilla',
        'partner.send':
            'Enviar notificaciones para subclientes y consultar su estado y las plantillas (nada más de la API de socios)',
        'privacy.manage':
            'Solicitar la exportación, anonimización o eliminación de los datos de la empresa',
        'search.read':
            'Buscar en el espacio de trabajo (cada tipo requiere además su propio permiso de lectura)',
        'segments.manage': 'Crear, editar y eliminar segmentos',
        'segments.read': 'Ver segmentos',
        'settings.read': 'Ver la configuración del espacio de trabajo',
        'settings.update': 'Cambiar la configuración del espacio de trabajo',
        'support.manage':
            'Responder, cerrar y valorar todas las solicitudes de soporte del espacio de trabajo',
        'templates.manage':
            'Crear, editar, etiquetar, eliminar y sincronizar plantillas',
        'templates.read': 'Ver plantillas de mensajes',
        'users.manage': 'Invitar usuarios, cambiar roles y desactivar cuentas',
        'webhooks.manage': 'Gestionar webhooks salientes',
        'approvals.manage': 'Decidir sobre las solicitudes de aprobación',
        'quick_replies.read': 'Ver y usar las respuestas rápidas del equipo',
        'quick_replies.manage': 'Crear, editar y eliminar respuestas rápidas',
        'departments.read': 'Ver los departamentos y sus miembros',
        'departments.manage':
            'Crear y modificar departamentos, miembros y enrutamiento',
        'conversations.transfer':
            'Transferir conversaciones entre departamentos',
        'conversations.route':
            'Elegir el departamento de una conversación (su propio sistema)',
        'commerce.read': 'Ver las tiendas y los pedidos de los clientes',
        'contact_cards.read':
            'Ver la ficha del cliente en un sistema conectado (CRM) junto a la conversación',
        'contact_cards.write':
            'Añadir notas, tareas y citas a un sistema conectado (CRM) desde la conversación',
        'tickets.read': 'Ver los tickets',
        'tickets.manage': 'Crear y modificar tickets',
        templates: {
            create: 'Crear plantillas; sin permisos de propietario o administrador esperan aprobación',
        },
    },
    revokeOneTitle: '¿Revocar la clave de API «{name}»?',
    revokeOneText:
        'Todo programa que use esta clave dejará de funcionar al instante. No se puede deshacer. Último uso: {used}.',
    neverUsed: 'nunca',
};
export default apiKeys;

import type { Messages } from '../en';

const errors: Messages['errors'] = {
    IYS_EXTENSION_REQUIRED:
        'Las plantillas de marketing a números turcos (+90) requieren la extensión İYS o un consentimiento registrado.',
    IYS_REFUSED: 'Según İYS, este número rechazó los mensajes de marketing.',
    IYS_UNAVAILABLE:
        'No se pudo contactar con İYS. Vuelve a intentarlo en un momento.',
    generic: 'Algo ha fallado. Inténtelo de nuevo.',
    secureStorage:
        'Messora no pudo guardar su inicio de sesión en este dispositivo. Desbloquéelo e inténtelo de nuevo.',
    network:
        'Sin conexión. Compruebe su conexión a internet e inténtelo de nuevo.',
    INVALID_CREDENTIALS:
        'El correo electrónico o la contraseña no son correctos.',
    ACCOUNT_LOCKED:
        'Demasiados intentos. Su cuenta está bloqueada durante un tiempo; inténtelo más tarde.',
    RATE_LIMITED:
        'Demasiadas solicitudes. Espere un momento e inténtelo de nuevo.',
    ACCOUNT_DELETION_OPEN: 'La eliminación de su cuenta ya está programada.',
    PLATFORM_ADMIN:
        'Los administradores de la plataforma no pueden eliminar su propia cuenta. Retire primero el acceso de administrador.',
    MEMBER_UNAVAILABLE:
        'El miembro elegido ya no puede ser propietario. Recargue la página y vuelva a elegir.',
    ACCOUNT_DISABLED: 'Se ha desactivado su acceso a este espacio de trabajo.',
    TENANT_SUSPENDED: 'Este espacio de trabajo está suspendido.',
    MFA_INVALID: 'Ese código no ha funcionado. Revíselo e inténtelo de nuevo.',
    MFA_EXPIRED: 'El inicio de sesión ha tardado demasiado. Vuelva a empezar.',
    MFA_SETUP_REQUIRED:
        'Su rol exige la autenticación en dos pasos. Configúrela primero en el panel web y luego inicie sesión aquí.',
    EMAIL_NOT_VERIFIED:
        'Verifique primero su correo electrónico (consulte el mensaje que le enviamos).',
    PASSWORD_RESET_REQUIRED:
        'Debe cambiar su contraseña. Restablézcala desde el panel web y luego inicie sesión.',
    OAUTH_NO_ACCOUNT:
        'Ninguna cuenta de Messora usa esta dirección. Pida una invitación a su espacio de trabajo.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple oculta su dirección de correo electrónico, por lo que Messora no puede encontrar su cuenta. Inicie sesión con la dirección a la que se envió la invitación y después vincule Apple en el panel web, en Cuenta → Seguridad.',
    OAUTH_EMAIL_UNVERIFIED:
        'Este correo electrónico no está verificado en el proveedor.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Verifique primero su correo electrónico de Messora.',
    OAUTH_NONCE_INVALID:
        'Este intento de inicio de sesión ha caducado. Vuelva a empezar.',
    REFRESH_INVALID: 'Su sesión ha finalizado. Vuelva a iniciar sesión.',
    SESSION_INVALID: 'Su sesión ha finalizado. Vuelva a iniciar sesión.',
    FORBIDDEN: 'Su rol no lo permite.',
    INSUFFICIENT_ROLE: 'Su rol no lo permite.',
    MOBILE_NOT_AVAILABLE: 'Esto aún no está disponible en la app.',
    NOT_FOUND: 'Ya no existe.',
    CONTACT_EXISTS: 'Ya existe un contacto con este número de teléfono.',
    CONTACT_IN_TRASH:
        'Este número pertenece a un contacto eliminado. Restáurelo antes desde la papelera o bórrelo definitivamente.',
    AUTO_REPLIES_OFF:
        'La detección de respuestas automáticas está desactivada para este número.',
    NOT_AN_AUTO_REPLY:
        'Este mensaje no puede ser una respuesta automática: las respuestas a botones y listas, las reacciones, los archivos, las citas y las bajas nunca lo son.',
    NOT_WAITING: 'Nadie espera una respuesta en esta conversación.',
    channel_disconnected:
        'La cuenta de WhatsApp está desconectada. Vuelva a conectarla primero.',
    CONTACT_OPTED_OUT:
        'Este contacto se ha dado de baja de los mensajes. Debe escribirle primero.',
    CONTACT_NOT_REACHABLE:
        'Esta persona oculta su número de teléfono y todavía no se le puede escribir desde este número de WhatsApp. Espere a que escriba a este número o envíe desde el número al que escribió.',
    TEMPLATE_NOT_EDITABLE:
        'Solo se pueden editar plantillas aprobadas, rechazadas o en pausa.',
    TEMPLATE_IN_CAMPAIGN:
        'Una campaña programada, en curso o en pausa usa esta plantilla.',
    TEMPLATE_EDIT_LIMIT:
        'Meta permite editar una plantilla aprobada una vez cada 24 horas y 10 veces en 30 días. Inténtelo más tarde.',
    TEMPLATE_TAG_EXISTS: 'Ya existe una etiqueta con este nombre.',
    TOO_MANY_TAGS: 'Hay demasiadas etiquetas. Elimine una que ya no necesite.',
    TEMPLATE_NEEDS_PHONE:
        'Las plantillas con códigos de un solo uso solo se pueden enviar a un número de teléfono, y esta persona oculta el suyo. Use otro tipo de plantilla.',
    INVALID_TRANSITION:
        'Esto ha cambiado mientras tanto. Actualice e inténtelo de nuevo.',
    NO_PHONE_NUMBER: 'Conecte primero un número de WhatsApp en el panel web.',
    META_UNREACHABLE:
        'WhatsApp no responde en este momento. Inténtelo de nuevo en breve.',
    AI_CREDITS_EXHAUSTED: 'Se han agotado los créditos de Ora de este mes.',
    AI_DISABLED:
        'Ora está desactivada para la empresa. Actívela en Configuración → Ora.',
    AI_RATE_LIMITED:
        'El proveedor de IA está limitando las solicitudes. Inténtelo de nuevo en breve.',
    ASSISTANT_NOT_PENDING: 'Ya se decidió sobre esta acción.',
    CAMPAIGN_ACTIVE: 'La campaña está en curso. Páusela primero.',
    CAMPAIGN_FINISHED: 'Una campaña finalizada no se puede modificar.',
    CAMPAIGN_APPROVED:
        'La campaña ya está programada o iniciada. Para cambiarla se necesita permiso para iniciar campañas.',
    CAMPAIGN_CHANGED:
        'Otra persona ha cambiado esta campaña mientras la consultaba. Recargue la página y revísela de nuevo; no se ha enviado nada.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta ha cambiado la categoría de la plantilla. Revise la nueva categoría y el coste estimado y confirme de nuevo; no se ha enviado nada.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Ahora no se puede consultar a Meta la categoría de la plantilla, así que el envío no ha empezado. Inténtelo de nuevo en un momento.',
    CAMPAIGN_STARTED: 'La campaña ya ha comenzado.',
    EXPORTS_UNAVAILABLE: 'Las exportaciones no están disponibles.',
    EXPORT_NOT_READY: 'La exportación no está lista o su enlace ha caducado.',
    EXPORT_TOO_LARGE:
        'La exportación es demasiado grande para una descarga directa; créela como informe.',
    LAST_DATE_PASSED:
        'La fecha límite de la campaña es anterior al momento en que continuaría. Cambie antes el plan de intentos posteriores.',
    OFFER_EXPIRED:
        'La oferta ha finalizado. Elija una oferta activa o cree una nueva.',
    ACCOUNT_EXISTS: 'Esta cuenta de WhatsApp ya está conectada.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Esta cuenta todavía tiene campañas. Elimínelas o muévalas primero.',
    ACCOUNT_HAS_MESSAGES:
        'Esta cuenta tiene historial de mensajes y no se puede quitar.',
    NUMBER_OWNED_ELSEWHERE: 'Este número pertenece a otra cuenta.',
    PLATFORM_WRITE_DENIED:
        'Solo el administrador de la plataforma puede cambiar la configuración de Tech Provider de Messora.',
    TOO_MANY_DRAFTS:
        'Elimine primero algunos borradores de plantillas (máximo 200).',
    GROUP_EXISTS: 'Ya existe un grupo con este nombre.',
    IMPORT_FINISHED: 'Esta importación ya ha finalizado.',
    IMPORT_STARTED: 'Esta importación ya ha comenzado.',
    SEGMENT_EXISTS: 'Ya existe un segmento con este nombre.',
    TAG_EXISTS: 'Ya existe una etiqueta con este nombre.',
    DRAFT_DECIDED: 'Alguien ya ha decidido sobre este borrador.',
    MEDIA_NOT_STORED: 'Este archivo ya no está almacenado.',
    EMAIL_TAKEN:
        'Ya existe una cuenta con este correo electrónico. Inicie sesión.',
    EMAIL_ALREADY_VERIFIED: 'Este correo electrónico ya está verificado.',
    EMAIL_NOT_CONFIGURED: 'El correo electrónico no está configurado.',
    INVITATION_EXISTS: 'Esta persona ya tiene una invitación pendiente.',
    LAST_OWNER: 'El espacio de trabajo necesita al menos un propietario.',
    MFA_ALREADY_ENABLED: 'La autenticación en dos pasos ya está activada.',
    MFA_NOT_ENABLED: 'La autenticación en dos pasos no está activada.',
    MFA_NOT_STARTED: 'Inicie primero la configuración en dos pasos.',
    MFA_REQUIRED_BY_POLICY: 'Su rol exige la autenticación en dos pasos.',
    OAUTH_ALREADY_LINKED:
        'Ya hay una cuenta de este proveedor vinculada. Desvincúlela primero.',
    OAUTH_IDENTITY_TAKEN:
        'Esta cuenta ya está vinculada a otra cuenta de Messora.',
    PASSKEY_EXISTS: 'Esta llave de acceso ya está registrada.',
    PASSKEY_LIMIT:
        'Ha alcanzado el límite de llaves de acceso. Quite una primero.',
    SCOPE_NOT_ALLOWED: 'Este ámbito de clave de API no está permitido.',
    SELF_MODIFICATION: 'No puede cambiar su propio rol ni su estado.',
    USER_EXISTS: 'Ya existe un usuario con este correo electrónico.',
    MAIL_UNAVAILABLE:
        'La configuración de correo electrónico no está disponible.',
    STORAGE_UNAVAILABLE: 'El almacenamiento de archivos no está disponible.',
    SUPPORT_TICKET_MERGED:
        'Esta solicitud se ha fusionado con otra; continúe allí.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Una solicitud solo se puede valorar cuando está resuelta o cerrada.',
    DELIVERY_IN_PROGRESS:
        'Hay una entrega en curso. Inténtelo de nuevo en breve.',
    ASSET_IN_USE:
        'Este archivo aún se usa en campañas, automatizaciones u ofertas.',
    VALIDATION_FAILED: 'Revise los campos resaltados.',
    /** Other validation errors and conflicts: the API's own English text. */
    rejected: '{message}',
    conflict: '{message}',
    contactLimit:
        'Su espacio de trabajo ha alcanzado su límite de contactos ({used} de {limit}). Pida a un propietario que libere espacio antes de añadir personas nuevas.',
    contactLimitShort:
        'El espacio de trabajo ha alcanzado su límite de contactos.',
    planLimit: 'Su espacio de trabajo ha alcanzado un límite de su plan.',
    featureLocked: 'Esto no está incluido en el plan de su espacio de trabajo.',
    EXTENSION_NOT_ACTIVE:
        'Esta extensión no está activa en su espacio de trabajo.',
    EXTENSION_NOT_OFFERED:
        'Esta extensión no está incluida en el plan de su espacio de trabajo.',
    EXTENSION_REQUIRES: 'Instale primero las extensiones que esta necesita.',
    EXTENSION_PURCHASE_REQUIRED:
        'Esta extensión no está incluida en el plan de su espacio de trabajo.',
    EXTENSION_HAS_DEPENDENTS:
        'Otras extensiones instaladas necesitan esta; quítelas primero.',
    extensionNotInstalled:
        'Esta extensión no está instalada. Un administrador puede instalarla en el Market del panel web.',
    extensionNotEntitled:
        'Esta extensión no está incluida en el plan de su espacio de trabajo.',
    extensionPaused:
        'Esta extensión está en pausa. Un administrador puede reanudarla en el panel web.',
    extensionRequiresInactive:
        'Esta extensión necesita otra extensión que no está activa.',
    ANSWER_WARNINGS:
        'La respuesta parece contener un precio, una fecha o datos personales. Compruébala y confírmala.',
    ANSWER_WAITING:
        'Una respuesta a esta pregunta espera aprobación. Primero hay que decidir sobre ella.',
    ANSWER_DECIDED: 'Ya se decidió sobre esta respuesta.',
    QUESTION_CLOSED: 'Esta pregunta está cerrada. Vuelve a abrirla primero.',
    CONVERSATION_READ_ONLY:
        'Puede leer esta conversación pero no actuar en ella: se transfirió a otro departamento.',
    DEPARTMENTS_MODE_OFF:
        'Primero termine la configuración de los departamentos.',
    CONVERSATION_TAKEN: 'Otra persona ya tiene esta conversación.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Inicie sesión primero con su contraseña para configurar de nuevo el inicio de sesión en dos pasos.',
    EMAIL_CODE_INVALID:
        'El código no es correcto. Introduzca el último código del correo.',
    EMAIL_CODE_EXPIRED: 'El código ha caducado. Pida uno nuevo.',
    EMAIL_SIGN_IN_EXPIRED:
        'El intento de inicio de sesión ha terminado. Inicie sesión de nuevo.',
    EMAIL_CODE_COOLDOWN:
        'Acabamos de enviar un código. Espere un momento antes de pedir otro.',
    EMAIL_CODE_LIMIT:
        'Se han pedido demasiados códigos. Inténtelo más tarde o inicie sesión de otra forma.',
    PASSKEYS_UNAVAILABLE:
        'Las llaves de acceso no están disponibles en esta dirección. Inicie sesión con su contraseña.',
    PASSKEY_INVALID:
        'No se ha podido verificar esta llave de acceso. Inténtelo de nuevo o inicie sesión con su contraseña.',
    REAUTH_REQUIRED: 'Confirme su contraseña para continuar.',
    passkey: {
        none: 'En este teléfono no hay ninguna llave de acceso para Messora. Inicie sesión con su contraseña y añada una en Ajustes › Seguridad.',
        exists: 'Esta llave de acceso ya está registrada.',
        unsupported:
            'Este teléfono no puede guardar llaves de acceso ahora mismo. Active el bloqueo de pantalla y un gestor de contraseñas e inténtelo de nuevo.',
        failed: 'No se ha podido usar la llave de acceso. Inténtelo de nuevo o inicie sesión con su contraseña.',
    },
    LABEL_LIMIT:
        'Un espacio de trabajo tiene como máximo 500 etiquetas de campaña.',
    LABEL_EXISTS: 'Otra etiqueta ya tiene este nombre.',
    COMPARE_TOO_SLOW:
        'Esta comparación tarda demasiado. Vuelve a intentarlo en un momento o elige menos campañas o un periodo más corto.',
    COMPARE_TOO_LARGE:
        'Más de 500 campañas llevan estas etiquetas. Elija un periodo más corto.',
    COMPARE_EMPTY: 'Ninguna de las campañas elegidas ha comenzado aún.',
    TEAM_QUESTION_CLOSED: 'Esta pregunta ya está resuelta.',
    TEAM_QUESTION_CLAIMED: 'Un compañero se encarga de esta pregunta.',
    TEAM_QUESTION_NOT_CLAIMED: 'Encárgate primero de la pregunta.',
    TEAM_QUESTION_EXTENDED: 'El tiempo ya se amplió una vez.',
    TEAM_QUESTION_NOT_ANSWERED: 'Responde primero a la pregunta.',
    CUSTOMER_WROTE_AGAIN:
        'El cliente ha vuelto a escribir. No se ha enviado nada.',
    CONVERSATION_CLOSED: 'La conversación está cerrada.',
    ANSWER_REVIEWS_UNAVAILABLE:
        'La evaluación de respuestas aún no está disponible.',
    ANSWER_REVIEWS_REGION:
        'En su región, Messora debe permitirlo primero para su empresa.',
    ANSWER_REVIEW_OBJECTED: 'Ya se opuso a esta evaluación.',
    ANSWER_REVIEW_DECIDED: 'Ya se decidió sobre esta objeción.',
    ANSWER_REVIEW_OWN: 'Otra persona decide sobre su propia evaluación.',
    COLLEAGUE_TAKES_NO_QUESTIONS:
        'Este colega no acepta preguntas a través de Ora.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'Este colega no puede ver al cliente. Solo se le puede enviar su pregunta.',
    COLLEAGUE_QUESTIONS_FULL:
        'Hay demasiadas preguntas suyas en espera. Retire una primero.',
    COLLEAGUE_QUESTION_CLOSED: 'Esta pregunta ya no espera respuesta.',
    COLLEAGUE_NOBODY_NAMED: 'Su colega no propuso a nadie más.',
    NOT_THE_MEMBERS_WORDS:
        'Una pregunta a un colega solo se envía con sus propias palabras.',
    ROUTINE_NOT_ALLOWED: 'Su rol no lo permite.',
    ROUTINE_EXISTS: 'Ya la tiene. Cámbiela en lugar de añadir otra.',
    ROUTINES_FULL: 'Puede tener diez tareas como máximo. Elimine una primero.',
    ROUTINE_RUNNING: 'Ya se está ejecutando.',
    MEMORY_OFF:
        'La memoria está desactivada. Puede activarla en los ajustes de Ora.',
    MEMORY_FULL:
        'Se guardan cincuenta preferencias como máximo. Elimine una primero.',
    MEMORY_SENSITIVE:
        'Esto no se guarda: los datos de clientes, contraseñas, números personales y datos sensibles como los de salud no van a la memoria.',
    SUGGESTION_DECIDED: 'Ya se decidió sobre esta sugerencia.',
    AI_PROFILE_CHANGED:
        'El texto del perfil de Ora cambió mientras tanto. Vuelva a mirar la sugerencia.',
};
export default errors;

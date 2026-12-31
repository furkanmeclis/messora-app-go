import type { Messages } from '../en';

/** Messages for API error codes. */
const errors: Messages['errors'] = {
    ENTRY_NOT_RETRYABLE: 'Esta entrada no se puede reintentar.',
    WORKSPACE_ADDRESS_MISSING:
        'El espacio de trabajo no tiene dirección; no se puede conectar.',
    ACCOUNT_DELETION_OPEN: 'La eliminación de su cuenta ya está programada.',
    LAST_PLATFORM_ADMIN:
        'La plataforma necesita al menos un administrador activo.',
    PLATFORM_ADMIN:
        'Los administradores de la plataforma no pueden eliminar su propia cuenta. Retire primero el acceso de administrador.',
    MEMBER_UNAVAILABLE:
        'El miembro elegido ya no puede ser propietario. Recargue la página y vuelva a elegir.',
    ACCOUNT_DISABLED: 'Esta cuenta está desactivada.',
    ACCOUNT_EXISTS: 'Esta cuenta de WhatsApp ya está conectada.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Esta cuenta todavía tiene campañas. Elimínelas o muévalas primero.',
    ACCOUNT_HAS_MESSAGES:
        'Esta cuenta tiene historial de mensajes y no se puede eliminar.',
    ACCOUNT_LOCKED:
        'Demasiados intentos fallidos. Inténtelo de nuevo más tarde.',
    API_KEY_INVALID: 'La clave de API no es válida.',
    CAMPAIGN_ACTIVE: 'La campaña está en curso. Páusela primero.',
    CAMPAIGN_APPROVED:
        'La campaña ya está programada o iniciada. Para cambiarla se necesita permiso para iniciar campañas.',
    CAMPAIGN_CHANGED:
        'Otra persona ha cambiado esta campaña mientras la consultaba. Recargue la página y revísela de nuevo; no se ha enviado nada.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta ha cambiado la categoría de la plantilla. Revise la nueva categoría y el coste estimado y confirme de nuevo; no se ha enviado nada.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Ahora no se puede consultar a Meta la categoría de la plantilla, así que el envío no ha empezado. Inténtelo de nuevo en un momento.',
    CAMPAIGN_STARTED: 'La campaña ya ha empezado.',
    CAPTCHA_FAILED:
        'No se ha podido verificar que es usted una persona. Inténtelo de nuevo.',
    CHANNEL_FORBIDDEN: 'No puede usar este canal.',
    CONFLICT:
        'Esto entra en conflicto con el estado actual. Recargue e inténtelo de nuevo.',
    CONTACT_EXISTS: 'Ya existe un contacto con este número de teléfono.',
    CONTACT_IN_TRASH:
        'Este número pertenece a un contacto eliminado. Restáurelo antes desde la papelera o bórrelo definitivamente.',
    AUTO_REPLIES_OFF:
        'La detección de respuestas automáticas está desactivada para este número.',
    NOT_AN_AUTO_REPLY:
        'Este mensaje no puede ser una respuesta automática: las respuestas a botones y listas, las reacciones, los archivos, las citas y las bajas nunca lo son.',
    AUTO_REPLIES_NOT_APPLIED:
        'Las respuestas automáticas cuentan como respuestas a campañas. Active primero el efecto.',
    NOT_WAITING: 'Nadie espera una respuesta en esta conversación.',
    CONTACT_NOT_REACHABLE:
        'Esta persona oculta su número de teléfono y todavía no se le puede escribir desde este número de WhatsApp. Espere a que escriba a este número o envíe desde el número al que escribió.',
    CREDIT_EXPIRY_REQUIRED:
        'Los créditos necesitan una fecha de caducidad futura.',
    DATA_REQUEST_OPEN: 'Ya tiene una solicitud de datos abierta de este tipo.',
    DELIVERY_IN_PROGRESS:
        'Hay una entrega en curso. Inténtelo de nuevo en breve.',
    EMAIL_NOT_CONFIGURED: 'El correo electrónico no está configurado.',
    FORBIDDEN: 'No tiene permiso para hacer esto.',
    GROUP_EXISTS: 'Ya existe un grupo con este nombre.',
    IDEMPOTENCY_IN_PROGRESS: 'La misma solicitud todavía se está procesando.',
    IDEMPOTENCY_KEY_REUSED:
        'Esta solicitud ya se envió con un contenido distinto.',
    IMPORT_FINISHED: 'Esta importación ya ha terminado.',
    IMPORT_STARTED: 'Esta importación ya ha empezado.',
    INSUFFICIENT_CREDITS: 'El cliente no tiene créditos suficientes.',
    INSUFFICIENT_ROLE: 'Su rol no permite hacer esto.',
    INTERNAL_ERROR: 'Algo ha fallado en el servidor. Inténtelo de nuevo.',
    INVALID_CREDENTIALS:
        'La dirección de correo electrónico o la contraseña no son correctas.',
    INVALID_TRANSITION: 'Esta acción no es posible en el estado actual.',
    INVITATION_EXISTS: 'Esta persona ya tiene una invitación pendiente.',
    INVITATION_INVALID: 'Esta invitación no es válida o ha caducado.',
    LAST_OWNER: 'El espacio de trabajo necesita al menos un propietario.',
    MAIL_UNAVAILABLE:
        'La configuración del correo electrónico no está disponible.',
    MEDIA_NOT_STORED: 'Este archivo ya no está almacenado.',
    META_DRY_RUN:
        'Las solicitudes a Meta están desactivadas en este servidor (simulación).',
    META_UNREACHABLE: 'No se ha podido contactar con Meta. Inténtelo de nuevo.',
    METHOD_NOT_ALLOWED: 'Esta acción no es compatible.',
    MFA_ALREADY_ENABLED: 'La autenticación en dos pasos ya está activada.',
    EMAIL_CODE_INVALID:
        'El código no es correcto. Introduzca el último código del correo.',
    EMAIL_CODE_EXPIRED: 'El código ha caducado. Pida uno nuevo.',
    EMAIL_SIGN_IN_EXPIRED:
        'El intento de inicio de sesión ha terminado. Inicie sesión de nuevo.',
    EMAIL_CODE_COOLDOWN:
        'Acabamos de enviar un código. Espere un momento antes de pedir otro.',
    EMAIL_CODE_LIMIT:
        'Se han pedido demasiados códigos. Inténtelo más tarde o inicie sesión de otra forma.',
    SIGN_IN_TO_CONTINUE:
        'Se ha unido al espacio de trabajo. Inicie sesión para continuar.',
    UPDATE_REQUIRED:
        'Actualice la aplicación para iniciar sesión en este dispositivo.',
    MFA_EXPIRED:
        'El paso de inicio de sesión ha caducado. Vuelva a iniciar sesión.',
    MFA_INVALID: 'El código no es correcto o ha caducado.',
    MFA_NOT_ENABLED: 'La autenticación en dos pasos no está activada.',
    MFA_NOT_STARTED:
        'Inicie primero la configuración de la autenticación en dos pasos.',
    MFA_REQUIRED_BY_POLICY: 'Su rol requiere autenticación en dos pasos.',
    MFA_SETUP_REQUIRED:
        'Configure la autenticación en dos pasos para continuar.',
    ASSET_IN_USE:
        'Este archivo todavía se usa en campañas, automatizaciones u ofertas.',
    LIBRARY_ASSET_DELETED:
        'Se ha eliminado el archivo de la biblioteca de este mensaje.',
    NOT_FOUND: 'No se ha encontrado. Puede que se haya eliminado.',
    NO_PHONE_NUMBER: 'Conecte primero un número de WhatsApp.',
    NUMBER_OWNED_ELSEWHERE: 'Este número pertenece a otra cuenta.',
    OWNER_ONLY: 'Solo el propietario puede hacer esto.',
    PAYLOAD_TOO_LARGE: 'El archivo o la solicitud es demasiado grande.',
    SOURCE_MAP_TOO_LARGE:
        'El source map es demasiado grande (64 MB como máximo).',
    PARTNER_APPLICATION_DECIDED:
        'Ya se ha tomado una decisión sobre esta solicitud. Recargue la página.',
    PARTNER_CUSTOMER_SUSPENDED:
        'Este cliente está suspendido y no puede enviar mensajes.',
    PARTNER_DAILY_LIMIT:
        'Este cliente ha alcanzado su límite diario de mensajes. Inténtelo de nuevo mañana.',
    PARTNER_NOT_ENABLED:
        'El programa de proveedores no está activado para este espacio de trabajo.',
    PARTNER_RESERVATION_SETTLED:
        'Estos créditos ya se han cobrado o reembolsado.',
    PLATFORM_ADMIN_ACCOUNT_DISABLED:
        'Esta cuenta está desactivada. Actívela primero.',
    PLATFORM_ADMIN_EXISTS: 'Esta cuenta ya es administrador de la plataforma.',
    PLATFORM_ADMIN_NO_ACCOUNT:
        'Ninguna cuenta usa esta dirección. La persona se registra primero y luego la añade aquí.',
    CONTACT_OPTED_OUT:
        'Esta persona no quiere recibir este tipo de mensajes; no se pueden enviar.',
    MARKETING_STOPPED:
        'El cliente detuvo sus mensajes de marketing en WhatsApp.',
    CONTACT_UNDELIVERABLE:
        'Meta no pudo entregar mensajes a este número. No se envía nada hasta que el cliente vuelva a escribir.',
    OPT_OUT_REQUESTED:
        'El cliente pidió no recibir más mensajes. Confirme o descarte antes la solicitud.',
    CONSENT_UNKNOWN:
        'El consentimiento de marketing de este contacto es desconocido. El marketing solo va a personas con consentimiento registrado, salvo que se incluya a propósito el consentimiento desconocido y la configuración lo permita.',
    CAMPAIGN_TEST_LIMIT:
        'Puede enviar como máximo 20 mensajes de prueba por hora. Inténtelo más tarde.',
    BLOCKED_BY_CONSENT: 'El consentimiento del contacto no permite este envío.',
    RATE_LIMITED:
        'Demasiadas solicitudes. Espere un momento e inténtelo de nuevo.',
    RECIPIENT_OPTED_OUT:
        'El destinatario se ha dado de baja de los mensajes de este cliente.',
    REAUTH_REQUIRED: 'Confirme su contraseña para continuar.',
    RESET_TOKEN_INVALID:
        'Este enlace de restablecimiento no es válido o ha caducado.',
    SCOPE_NOT_ALLOWED: 'Este ámbito de clave de API no está permitido.',
    SEGMENT_EXISTS: 'Ya existe un segmento con este nombre.',
    SELF_MODIFICATION: 'No puede cambiar su propio rol ni su estado.',
    SERVICE_UNAVAILABLE: 'El servicio no está disponible temporalmente.',
    SESSION_INVALID: 'Su sesión ha terminado. Vuelva a iniciar sesión.',
    SETTING_MANAGED_BY_ENV:
        'Este ajuste se gestiona mediante una variable de entorno.',
    SETUP_COMPLETE: 'La configuración ya está completa.',
    SETUP_TOKEN_INVALID:
        'El token de configuración no es válido o ha caducado.',
    SMTP_MANAGED_BY_ENV:
        'El correo electrónico se configura mediante variables de entorno.',
    LABEL_LIMIT:
        'Un espacio de trabajo tiene como máximo 500 etiquetas de campaña.',
    LABEL_EXISTS: 'Otra etiqueta ya tiene este nombre.',
    COMPARE_TOO_SLOW:
        'Esta comparación tarda demasiado. Vuelve a intentarlo en un momento o elige menos campañas o un periodo más corto.',
    COMPARE_TOO_LARGE:
        'Más de 500 campañas llevan estas etiquetas. Elija un periodo más corto.',
    COMPARE_EMPTY: 'Ninguna de las campañas elegidas ha comenzado aún.',
    TAG_EXISTS: 'Ya existe una etiqueta con este nombre.',
    UNAUTHORIZED: 'Inicie sesión para continuar.',
    USER_EXISTS:
        'Ya existe un usuario con esta dirección de correo electrónico.',
    EMAIL_TAKEN:
        'Ya existe una cuenta con este correo electrónico. Inicie sesión.',
    SLUG_TAKEN: 'Esta dirección del panel ya está en uso.',
    SLUG_RESERVED: 'Esta dirección del panel está reservada. Pruebe otra.',
    SIGNUP_DISABLED: 'Los registros están cerrados en este momento.',
    VERIFICATION_TOKEN_EXPIRED: 'Este enlace de verificación ha caducado.',
    VERIFICATION_TOKEN_INVALID:
        'Este enlace de verificación no es válido o ya se ha usado.',
    EMAIL_ALREADY_VERIFIED:
        'Esta dirección de correo electrónico ya está verificada.',
    VALIDATION_ERROR: 'Revise los campos resaltados: {detail}',
    WEBHOOK_LIMIT: 'Se ha alcanzado el límite de webhooks.',
    PLAN_LIMIT_REACHED: 'Ha alcanzado el límite de su plan.',
    FEATURE_NOT_IN_PLAN: 'Su plan no incluye esta función.',
    PLAN_UNAVAILABLE:
        'Ahora mismo no se puede leer el plan del espacio de trabajo. Vuelva a intentarlo en un momento.',
    TEMPLATE_NEEDS_PHONE:
        'Las plantillas con códigos de un solo uso solo se pueden enviar a un número de teléfono, y esta persona oculta el suyo. Use otro tipo de plantilla.',
    TENANT_HOST_NOT_IN_PLAN:
        'Esta dirección es para espacios de trabajo con el plan Enterprise. Use la dirección compartida.',
    PLAN_REQUEST_OPEN: 'Ya hay una solicitud de cambio de plan abierta.',
    AI_CREDITS_EXHAUSTED: 'Se han agotado los créditos de IA de este mes.',
    SUBSCRIPTION_ENDING:
        'La suscripción está cancelada. Deshaga la cancelación antes de cambiar de plan.',
    CONTRACT_CONSENT_REQUIRED:
        'Lea y acepte primero el formulario de información precontractual y el contrato de venta a distancia.',
    CONTRACT_TEXT_CHANGED:
        'Los contratos han cambiado desde que se mostraron. Vuelva a leerlos y aceptarlos.',
    CONTRACT_CONSENT_PERSON_ONLY:
        'Solo un miembro de la empresa con sesión iniciada en el panel puede aceptar los contratos y hacer pedidos.',
    SUBSCRIPTION_OWNER_ONLY:
        'Solo un propietario del espacio de trabajo puede cancelar la suscripción o deshacer la cancelación.',
    SUBSCRIPTION_NOT_RUNNING: 'No hay ninguna suscripción activa que cancelar.',
    SUBSCRIPTION_NOT_ENDING: 'No hay ninguna cancelación que deshacer.',
    CARD_CHARGE_RUNNING:
        'Se está procesando un pago con tarjeta. Inténtelo de nuevo en unos minutos.',
    CONTACT_EXPORT_OPEN:
        'La exportación de esta persona ya se está preparando.',
    TWO_FACTOR_RESET_NOT_ALLOWED:
        'No tiene permiso para restablecer la verificación en dos pasos.',
    MFA_CODE_REQUIRED:
        'Introduzca el código de su aplicación de autenticación o un código de recuperación.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Inicie sesión primero con su contraseña para configurar de nuevo el inicio de sesión en dos pasos.',
    TWO_FACTOR_RESET_NEW_ADDRESS:
        'El correo electrónico de la cuenta se cambió en los últimos 14 días; ahora no se puede restablecer el inicio de sesión en dos pasos.',
    TWO_FACTOR_RESET_MAIL_FAILED:
        'Se ha restablecido el inicio de sesión en dos pasos, pero no se ha podido enviar el correo. Exija una contraseña nueva para volver a enviar el enlace.',
    TWO_FACTOR_RESET_ADMIN:
        'La verificación en dos pasos de un administrador de la plataforma no se puede restablecer aquí.',
    NO_ACTIVE_WORKSPACE:
        'La persona no tiene ningún espacio de trabajo activo en el que iniciar sesión.',
    SUBSCRIPTION_READ_ONLY:
        'El espacio de trabajo está en solo lectura hasta que se pague su suscripción: la consulta y las exportaciones funcionan; los envíos y la creación, no.',
    TRY_RATE_REQUIRED:
        'Aún no se pueden calcular los precios en TL. Vuelva a intentarlo en breve.',
    TRY_RATE_IN_EFFECT:
        'Este tipo ya está en vigor y queda en el historial. Fije un tipo nuevo en su lugar.',
    TCMB_RATE_MISSING:
        'Aún no hay ningún boletín del TCMB guardado. Escriba el tipo u obtenga primero los tipos del TCMB.',
    REGION_LOCKED:
        'La región determina la facturación y esta empresa ya tiene documentos de facturación; pida al soporte de Messora que la cambie.',
    BILLING_COUNTRY_MISMATCH:
        'El país de facturación debe ser la región de la empresa. Cambie primero la región en Ajustes › Idioma y hora.',
    BILLING_PROFILE_REQUIRED: 'Introduzca primero los datos de facturación.',
    CURRENCY_MISMATCH:
        'La transferencia y la proforma están en monedas distintas. Asóciela a la empresa: se conserva como saldo en su propia moneda.',
    NO_TRY_CREDIT: 'Esta empresa no tiene saldo en liras.',
    TAX_RATE_OVERLAP:
        'En algunos de estos días ya está vigente otro tipo para este país u otro predeterminado. Finalícelo primero.',
    TAX_RATE_REQUIRED:
        'No hay ningún tipo impositivo vigente. Sin un tipo predeterminado no se puede vender nada.',
    BILLING_NOT_CONFIGURED: 'Los pagos aún no están configurados.',
    PLAN_NOT_SELF_SERVE:
        'Este plan tiene precio según oferta; solicite una oferta a Messora.',
    RENEWAL_DUE:
        'Pague primero la renovación pendiente; después, cambie el plan.',
    CODE_NOT_FOUND: 'Ese código no existe. Compruebe cómo lo ha escrito.',
    CODE_INACTIVE: 'Este código ya no es válido.',
    CODE_NOT_STARTED: 'Este código aún no es válido.',
    CODE_EXPIRED: 'Este código ha caducado.',
    CODE_LIMIT_REACHED: 'Este código ya se ha agotado.',
    CODE_ALREADY_USED: 'Este espacio de trabajo ya ha usado este código.',
    CODE_NOT_APPLICABLE:
        'Este código no se aplica aquí (reglas de plan, ciclo de facturación, primera compra o prueba).',
    CODE_NOT_STACKABLE:
        'Ya hay un descuento vigente para este espacio de trabajo; los descuentos no se combinan.',
    CODE_EXISTS: 'Este código ya existe.',
    REDEMPTION_RELEASED: 'Este canje ya se ha liberado.',
    PROFORMA_OPEN:
        'Hay una proforma pendiente con un pago parcial; páguela por completo primero.',
    PROFORMA_NOT_OPEN:
        'Solo se puede cancelar una proforma pendiente sin ningún pago.',
    INVOICE_PDF_PENDING:
        'Todavía no se ha adjuntado el PDF de la factura oficial.',
    TRANSFER_NOT_UNMATCHED: 'Esta transferencia ya está asociada o ignorada.',
    PERIOD_ENDING:
        'El periodo termina hoy; elija el plan para el siguiente periodo.',
    QUOTA_EXCEEDED:
        'Se ha agotado la cuota mensual de API de este espacio de trabajo.',
    AI_UNAVAILABLE: 'La IA no está disponible aquí: {detail}',
    DRAFT_DECIDED: 'Alguien ya ha tomado una decisión sobre este borrador.',
    AI_DISABLED:
        'La IA está desactivada para la empresa. Actívela en Configuración → IA.',
    AI_NOT_CONFIGURED:
        'Messora AI no puede responder en este momento. Inténtelo más tarde; si continúa, escriba a soporte.',
    AI_RATE_LIMITED:
        'El proveedor de IA está limitando las solicitudes. Inténtelo de nuevo en breve.',
    AI_QUOTA_EXCEEDED:
        'La cuenta del proveedor de IA no tiene saldo o ha alcanzado su límite de gasto.',
    AI_AUTH_FAILED: 'El proveedor de IA ha rechazado la clave de API.',
    AI_PROVIDER_UNAVAILABLE:
        'El proveedor de IA no está disponible o está sobrecargado. Inténtelo de nuevo en breve.',
    AI_BAD_REQUEST: 'El proveedor de IA ha rechazado la solicitud: {detail}',
    AI_REFUSED: 'El modelo se ha negado a responder.',
    AI_INVALID_OUTPUT: 'La respuesta del modelo no tiene el formato esperado.',
    AI_PROVIDER_ERROR: 'La solicitud al proveedor de IA ha fallado: {detail}',
    NETWORK:
        'No se ha podido contactar con el servidor. Compruebe su conexión.',
    TECH_PROVIDER_DISABLED:
        'La conexión a través de la aplicación de Meta de Messora no está disponible.',
    OWN_META_APP_DISABLED:
        'Las cuentas de WhatsApp se conectan a través de Messora; usa «Conectar con Meta».',
    AI_SETTINGS_NOT_EDITOR:
        'Solo el propietario y las personas que eligió pueden cambiar la configuración de IA.',
    AI_SETTINGS_OWNER_ONLY:
        'Solo el propietario elige quién puede cambiar esta configuración.',
    ONBOARDING_RUNNING: 'Esta cuenta ya se está conectando; espere un momento.',
    ONBOARDING_FINISHED: 'Esta conexión ha terminado; inicie una nueva.',
    TECH_PROVIDER_OFF:
        'Complete primero la configuración de Tech Provider y actívela.',
    SYSTEM_TOKEN_MISSING:
        'No hay ningún token de usuario del sistema en la configuración de Tech Provider.',
    SYSTEM_TOKEN_INVALID:
        'Meta no acepta el token del usuario del sistema: no es válido, pertenece a otra aplicación o le falta whatsapp_business_management o whatsapp_business_messaging.',
    SYSTEM_TOKEN_IN_USE:
        'Hay cuentas de WhatsApp conectadas que usan este token. Sustitúyalo por otro o desconecte antes esas cuentas.',
    WABA_NOT_REACHABLE:
        'El usuario del sistema no tiene acceso a esta cuenta de WhatsApp. Asígnesela en Configuración del negocio de Meta.',
    PHONE_NOT_IN_WABA:
        'Este número no pertenece a la cuenta de WhatsApp elegida.',
    WABA_IN_USE:
        'Esta cuenta de WhatsApp está conectada a otro espacio de trabajo.',
    NUMBER_IN_USE:
        'Un número de esta cuenta está conectado a otro espacio de trabajo.',
    WABA_CONNECTED_OWN_APP:
        'Esta cuenta de WhatsApp está conectada con la aplicación de Meta de la empresa; desactive antes esa cuenta.',
    NUMBER_ALREADY_CONNECTED: 'Este número ya está conectado a esta empresa.',
    TAKEOVER_CONFIRMATION_REQUIRED:
        'El número está en uso en otro lugar. Confirme que pasa a Messora.',
    NUMBER_MANAGED_BY_MESSORA:
        'Messora conectó este número por usted; no hace falta la ventana de Meta.',
    NOT_MANAGED_BY_MESSORA: 'Vuelva a conectar esta cuenta con Meta.',
    MANAGED_BY_MESSORA:
        'Esta cuenta está conectada a través de la aplicación de Meta de Messora; Messora gestiona sus credenciales.',
    TECH_PROVIDER_DISCONNECTED:
        'Esta cuenta se ha desconectado de Messora; vuelva a conectarla con Meta.',
    WABA_CONNECTED_TECH_PROVIDER:
        'Esta cuenta de WhatsApp Business está conectada a través de la aplicación de Meta de Messora; desconéctela allí primero.',
    NOT_TECH_PROVIDER:
        'Esta cuenta está conectada con su propia aplicación de Meta.',
    PLATFORM_WRITE_DENIED:
        'Solo el administrador de la plataforma puede cambiar la configuración de Tech Provider de Messora.',
    GOOGLE_ADS_CONVERSIONS_OFF:
        'Las conversiones de Google Ads están desactivadas. Actívalas en Ajustes de la plataforma → Google para descargar los archivos.',
    GOOGLE_NOT_CONFIGURED:
        'Este servicio de Google no está conectado; añádalo en Configuración de la plataforma → Google.',
    GOOGLE_KEY_INVALID:
        'No se puede usar la clave de la cuenta de servicio: {detail}',
    GOOGLE_AUTH_FAILED:
        'Google ha rechazado la clave de la cuenta de servicio. Puede que se haya eliminado o desactivado; añada una clave nueva.',
    GOOGLE_ACCESS_DENIED:
        'La cuenta de servicio no tiene acceso ahí. Dé acceso a su dirección en el producto de Google.',
    GOOGLE_API_DISABLED:
        'La API está desactivada en el proyecto de Google Cloud de la cuenta de servicio: {detail}',
    GOOGLE_NOT_FOUND:
        'Google no reconoce este ID o la cuenta de servicio no puede verlo. Compruebe la configuración de la conexión.',
    GOOGLE_QUOTA:
        'Se ha alcanzado el límite de solicitudes de Google. Inténtelo de nuevo más tarde.',
    GOOGLE_REJECTED: 'Google ha rechazado la solicitud: {detail}',
    GOOGLE_UNAVAILABLE:
        'Google no ha respondido. Inténtelo de nuevo en un momento.',
    GOOGLE_WORKSPACE_GONE:
        'Este espacio de trabajo ya no existe. Vuelva a leer el contenedor.',
    GOOGLE_TAG_EXISTS: 'El espacio de trabajo ya tiene esta etiqueta: {detail}',
    GOOGLE_CHANGES_OUTDATED:
        'El espacio de trabajo ha cambiado desde que abrió la página. Vuelva a revisar los cambios antes de publicar.',
    GOOGLE_NOTHING_TO_PUBLISH:
        'El espacio de trabajo no tiene cambios que publicar.',
    GOOGLE_TAG_CONFLICTS:
        'El espacio de trabajo entra en conflicto con una versión más reciente. Resuelva primero los conflictos en Tag Manager.',
    GOOGLE_COMPILER_ERROR:
        'Tag Manager no ha podido compilar el contenedor. Ábralo allí para ver qué etiqueta es incorrecta.',
    GOOGLE_VERSION_NOT_PUBLISHED:
        'La versión se ha creado, pero no se ha publicado. Publíquela en Tag Manager, en Versiones. {detail}',
    ACCESS_TOKEN_EXPIRED: 'Su sesión ha terminado. Vuelva a iniciar sesión.',
    API_UNREACHABLE:
        'No se puede acceder a la API de Messora. Inténtelo de nuevo en un momento.',
    AI_BUDGET_EXCEEDED:
        'Se ha agotado el presupuesto mensual de IA del espacio de trabajo.',
    ASSISTANT_TOO_MANY_FILES:
        'Hay demasiados archivos pendientes de envío. Envíe o quite algunos primero.',
    ASSISTANT_FILE_READING:
        'Todavía se está leyendo un archivo. Espere un momento.',
    ASSISTANT_FILE_NOT_READY:
        'El archivo no está listo o su descarga ha caducado.',
    ASSISTANT_BUSY: 'Ora todavía está respondiendo en este chat.',
    ASSISTANT_NOT_CONFIGURED: 'Ora aún no tiene un modelo de IA.',
    ASSISTANT_QUESTION_CLOSED: 'Esta pregunta ya no admite respuesta.',
    ASSISTANT_NOT_PENDING: 'Ya se ha tomado una decisión sobre esta acción.',
    ASSISTANT_RATE_LIMITED:
        'Demasiadas preguntas en un minuto. Espere un momento.',
    ASSISTANT_SUPPORT_SESSION:
        'Ora no está disponible en las sesiones de soporte.',
    BATCH_FAILED:
        'No se han podido generar códigos únicos. Pruebe otro prefijo.',
    BOOTSTRAP_COMPLETE: 'La plataforma ya tiene un administrador.',
    BOOTSTRAP_TOKEN_INVALID:
        'Este enlace no es válido o ha caducado. Cree uno nuevo con `messora admin create`.',
    CALLBACK_NOT_VERIFIED:
        'El hash de esta notificación no coincide; no se puede procesar.',
    CAMPAIGN_FINISHED: 'No se puede modificar una campaña finalizada.',
    CARD_CHECKOUT_FAILED:
        'PayTR no ha abierto la página de pago. Inténtelo de nuevo o pague por transferencia bancaria.',
    CARD_DELETE_FAILED:
        'PayTR no ha eliminado la tarjeta. Inténtelo de nuevo más tarde.',
    CARD_PAYMENTS_DISABLED: 'Los pagos con tarjeta no están disponibles.',
    CARD_PAYMENT_NOT_PAID:
        'Solo se puede reembolsar un pago con tarjeta realizado.',
    CARD_REFUND_FAILED: 'PayTR ha rechazado el reembolso: {detail}',
    CREDITS_UNAVAILABLE: 'Los créditos de IA no están disponibles.',
    DATA_REQUEST_DECIDED: 'La solicitud ya no está pendiente de decisión.',
    DATA_REQUEST_NOT_CANCELLABLE: 'La solicitud ya no se puede cancelar.',
    DECLARATIONS_CHANGED: 'Las declaraciones han cambiado. Vuelva a leerlas.',
    DOMAIN_NOT_VERIFIED: 'Verifique primero el dominio.',
    DOMAIN_REQUIRED:
        'No se puede quitar la dirección principal de la primera empresa.',
    COMPANY_ACTIVE: 'La empresa está activa. Suspéndala primero.',
    PURGE_REFUSED: 'Esto no se puede eliminar definitivamente.',
    DELETION_NOT_DUE:
        'El espacio de trabajo vuelve a estar activo o su fecha de eliminación no ha llegado.',
    PURGE_RUNNING: 'Ya hay una eliminación en curso.',
    DOMAIN_TAKEN: 'Este dominio ya está en uso.',
    EMAIL_CHANGE_INVALID:
        'Este enlace de confirmación no es válido o ha caducado.',
    EMAIL_NOT_VERIFIED:
        'Confirme primero su dirección de correo electrónico: abra el enlace que le hemos enviado o solicite uno nuevo.',
    EXPORTS_UNAVAILABLE: 'Las exportaciones no están disponibles.',
    EXPORT_NOT_READY: 'La exportación no está lista o su enlace ha caducado.',
    EXPORT_TOO_LARGE:
        'La exportación es demasiado grande para descargarla directamente; créela como informe.',
    FEEDBACK_LISTING_EXISTS: 'Su empresa ya está en la lista de clientes.',
    FEEDBACK_NOT_PUBLISHED: 'Este texto nunca se publicó.',
    FEEDBACK_OFF: 'Este formulario no está disponible en este momento.',
    FEEDBACK_PERMISSION_ENDED:
        'El permiso se retiró; este texto no se puede publicar.',
    FEEDBACK_SET_CHANGED:
        'Otra persona cambió estos textos mientras tanto. Vuelva a cargar la página.',
    FEEDBACK_CONVERTED: 'Estos comentarios ya son una solicitud de soporte.',
    HANDOFF_INVALID:
        'Este enlace de inicio de sesión no es válido o ha caducado. Vuelva a iniciar sesión.',
    META_API_ERROR: 'Meta ha rechazado la solicitud: {detail}',
    MOBILE_PUSH_UNAVAILABLE:
        'Las notificaciones push móviles no se pueden configurar aquí.',
    NO_BASE_DOMAIN:
        'Las direcciones de los espacios de trabajo no están configuradas (TENANT_BASE_DOMAIN).',
    NO_SAVED_CARD: 'No hay ninguna tarjeta guardada.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Confirme primero su dirección de correo electrónico de Messora (inicie sesión con su contraseña) y después vincule esta cuenta.',
    OAUTH_ALREADY_LINKED:
        'Ya hay una cuenta de este proveedor vinculada. Desvincúlela primero.',
    OAUTH_EMAIL_UNVERIFIED:
        'El proveedor no tiene una dirección de correo electrónico verificada para esta cuenta. Verifíquela allí primero.',
    OAUTH_FAILED:
        'El proveedor no ha confirmado el inicio de sesión. Inténtelo de nuevo.',
    OAUTH_IDENTITY_TAKEN:
        'Esta cuenta ya está vinculada a otra cuenta de Messora.',
    OAUTH_NONCE_INVALID:
        'Este intento de inicio de sesión ha caducado. Empiece de nuevo.',
    OAUTH_NO_ACCOUNT:
        'No hay ninguna cuenta de Messora para esta dirección. Inicie sesión con su contraseña o solicite una invitación.',
    APPLE_NOTIFICATION_INVALID:
        'No se ha podido verificar la notificación de Apple.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple oculta su dirección de correo electrónico, por lo que Messora no puede encontrar la cuenta o la invitación a la que pertenece. Inicie sesión con la dirección a la que se envió la invitación y después vincule Apple en Cuenta → Seguridad.',
    OAUTH_PROVIDER_DISABLED:
        'Este método de inicio de sesión no está disponible.',
    OAUTH_STATE_INVALID:
        'Este intento de inicio de sesión ha caducado o ya se ha usado. Empiece de nuevo.',
    LAST_DATE_PASSED:
        'La fecha límite de la campaña es anterior al momento en que continuaría. Cambie antes el plan de intentos posteriores.',
    OFFER_EXPIRED:
        'La oferta ha terminado. Elija una oferta en curso o cree una nueva.',
    QUICK_REPLY_SHORTCUT_TAKEN: 'Otra respuesta rápida ya usa este atajo.',
    ONBOARDING_CODE_REQUIRED:
        'El intercambio del código ha fallado: la empresa debe volver a conectar con Meta desde su panel.',
    channel_disconnected:
        'La cuenta de WhatsApp está desconectada. Vuelva a conectarla primero.',
    COEXISTENCE_DISABLED:
        'Conectar un número que sigue en la aplicación WhatsApp Business aún no está disponible en este espacio de trabajo.',
    RECONNECT_OTHER_NUMBER:
        'En la ventana de Meta se eligió un número que no pertenece a esta cuenta. No se cambió nada; vuelva a intentarlo y elija el número desconectado.',
    RECONNECT_OTHER_WABA:
        'En la ventana de Meta se eligió otra cuenta de WhatsApp Business. No se cambió nada; vuelva a intentarlo y elija la misma cuenta. Para añadir la otra, use Conectar con Meta.',
    OUTSIDE_SERVICE_WINDOW:
        'El cliente no ha escrito a este número en las últimas 24 horas; solo se pueden enviar plantillas aprobadas.',
    PARTNERS_UNAVAILABLE: 'Las aprobaciones no están disponibles.',
    PASSKEYS_UNAVAILABLE:
        'Las llaves de acceso no están disponibles en esta dirección. Inicie sesión con su contraseña.',
    PASSKEY_EXISTS: 'Esta llave de acceso ya está registrada.',
    PASSKEY_INVALID:
        'No se ha podido verificar esta llave de acceso. Inténtelo de nuevo o inicie sesión con su contraseña.',
    PASSKEY_LIMIT:
        'Ha alcanzado el límite de llaves de acceso. Quite una primero.',
    PASSWORD_RESET_REQUIRED:
        'Elija una contraseña nueva con «¿Ha olvidado su contraseña?» para continuar.',
    PAYTR_UNAVAILABLE: 'PayTR no ha respondido. Inténtelo de nuevo más tarde.',
    PLAN_EXISTS: 'Ya existe un plan con esta clave.',
    TEMPLATE_EXISTS: 'Ya existe una plantilla con este nombre.',
    TEMPLATE_NOT_EDITABLE:
        'Solo se pueden editar plantillas aprobadas, rechazadas y pausadas.',
    TEMPLATE_IN_CAMPAIGN:
        'Una campaña programada, en curso o en pausa usa esta plantilla.',
    TEMPLATE_EDIT_LIMIT:
        'Meta permite editar una plantilla aprobada una vez en 24 horas y 10 veces en 30 días.',
    TEMPLATE_TAG_EXISTS: 'Otra etiqueta de plantilla tiene este nombre.',
    TOO_MANY_TAGS:
        'Elimine antes algunas etiquetas de plantillas (como máximo 200).',
    PRICE_CHECK_CHANGED:
        'Este precio cambió desde que abrió la página. Revíselo de nuevo.',
    PRICE_HELD: 'Este precio es inusual y necesita su propia confirmación.',
    PLAN_REQUEST_CLOSED: 'La solicitud ya está cerrada.',
    PROVIDER_EXISTS: 'Messora ya tiene una clave para este proveedor; edítela.',
    REFERRAL_DECIDED:
        'Ya se ha tomado una decisión sobre este referido; revoque uno que cuente en su lugar.',
    REFERRAL_NOT_IN_REVIEW:
        'Solo se puede aprobar un referido pendiente de revisión.',
    REFERRAL_NOT_QUALIFIED: 'Solo se puede revocar un referido que cuente.',
    REWARD_REVOKED: 'Esta recompensa ya se ha revocado.',
    SEALER_UNAVAILABLE: 'No se pueden guardar secretos.',
    STORAGE_UNAVAILABLE: 'El almacenamiento de archivos no está disponible.',
    SUPPORT_ACCESS_UNAVAILABLE: 'El acceso de soporte no está disponible.',
    SUPPORT_READ_ONLY: 'Esta sesión de soporte es de solo lectura.',
    SUPPORT_SESSION: 'Esto no es posible en una sesión de soporte.',
    SUPPORT_SESSION_NOT_ALLOWED: 'Esto no es posible en una sesión de soporte.',
    SUPPORT_TICKET_MERGED:
        'Esta solicitud de soporte se ha fusionado con otra; continúe allí.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Una solicitud de soporte se puede valorar cuando está resuelta o cerrada.',
    TENANT_NOT_ACTIVE: 'La empresa no está activa.',
    TENANT_NOT_FOUND:
        'No hay ningún espacio de trabajo de Messora en esta dirección.',
    TENANT_NOT_SUSPENDED: 'La empresa no está suspendida.',
    TENANT_SUSPENDED: 'Este espacio de trabajo está suspendido.',
    PRIVACY_DECLARATION_CHANGED:
        'La declaración de privacidad ha cambiado; vuelve a leerla antes de instalar.',
    ALREADY_INSTALLING:
        'La extensión se está instalando; inténtalo de nuevo en un momento.',
    NOT_INSTALLED: 'Instala primero la extensión.',
    CONNECTIONS_UNAVAILABLE:
        'Las conexiones no están disponibles en esta instalación.',
    CONNECTION_EXISTS: 'Esta dirección ya está conectada.',
    SINGLE_CONNECTION:
        'Esta extensión conecta una sola cuenta; elimina primero la conexión actual.',
    STORE_NOT_CONNECTED:
        'La conexión de la tienda no está activa. Compruebe primero la conexión.',
    CONNECTION_PENDING: 'La conexión espera la aprobación en el otro servicio.',
    TOO_MANY_DRAFTS:
        'Elimine primero algunos borradores de plantilla (200 como máximo).',
    UNEXPECTED_RESPONSE:
        'El servidor ha enviado una respuesta inesperada. Inténtelo de nuevo.',
    WEB_PUSH_DISABLED: 'Las notificaciones push web no están disponibles.',
    WEB_PUSH_UNAVAILABLE:
        'Las notificaciones push web no se pueden configurar aquí.',
    EXTENSION_NOT_ACTIVE:
        'Esta extensión no está activa en su espacio de trabajo.',
    EXTENSION_NOT_OFFERED: 'Su plan no ofrece esta extensión.',
    EXTENSION_REQUIRES: 'Instale primero las extensiones que esta necesita.',
    EXTENSION_NEEDS_PERIOD:
        'Pague primero el plan; las extensiones se compran para un periodo pagado.',
    EXTENSION_NOT_PURCHASABLE:
        'Su plan no vende esta extensión: la incluye, no la ofrece o es gratuita.',
    EXTENSION_TRIAL_USED:
        'Este espacio de trabajo ya ha probado esta extensión.',
    EXTENSION_NO_TRIAL: 'Esta extensión no tiene prueba gratuita.',
    EXTENSION_NOT_PRICED:
        'Esta extensión aún no tiene precio; consulte a Messora.',
    EXTENSION_OWNED:
        'El espacio de trabajo ya tiene esta extensión o espera la primera proforma del plan.',
    EXTENSION_NOT_SUBSCRIBED:
        'El espacio de trabajo no tiene una suscripción comprada de esta extensión.',
    EXTENSION_PURCHASE_REQUIRED:
        'Esta extensión es de pago en su plan; cómprela primero en el Market.',
    EXTENSION_HAS_DEPENDENTS:
        'Otras extensiones instaladas necesitan esta; quítelas primero.',
    REQUESTER_GONE:
        'El miembro que lo pidió ya no puede actuar en el espacio de trabajo.',
    DEPARTMENT_LEAD_NOT_ALLOWED:
        'Los responsables de departamento no pueden cambiar esto; un propietario o administrador sí.',
    DEPARTMENT_LAST_LEAD: 'Un departamento conserva al menos un responsable.',
    DEPARTMENT_CODE_TAKEN: 'Otro departamento ya usa este código.',
    DEPARTMENT_IS_DEFAULT:
        'El departamento predeterminado no se puede archivar; primero haga predeterminado a otro.',
    DEPARTMENT_HAS_OPEN_CONVERSATIONS:
        'El departamento aún tiene conversaciones abiertas; transfiéralas o ciérrelas primero.',
    DEPARTMENT_ARCHIVED:
        'Este departamento está archivado; restáurelo primero.',
    DEPARTMENT_DEFAULT_REQUIRED:
        'Elija un departamento predeterminado antes de terminar la configuración.',
    CONVERSATION_READ_ONLY:
        'Puede leer esta conversación pero no actuar en ella: se transfirió a otro departamento.',
    ROUTING_NOT_PENDING:
        'La conversación ya no está esperando el enrutamiento.',
    DEPARTMENTS_MODE_OFF:
        'Primero termine la configuración de los departamentos.',
    CONVERSATION_TAKEN: 'Otra persona ya tiene esta conversación.',
    DEPARTMENT_IN_USE:
        'El departamento ya tuvo conversaciones o tickets; archívelo en su lugar.',
    IYS_EXTENSION_REQUIRED:
        'Las plantillas de marketing a números turcos (+90) requieren la extensión İYS o un consentimiento de marketing registrado. Instala İYS (gratis) o envía solo a quienes dieron su consentimiento.',
    KNOWLEDGE_READING: 'Esta fuente ya se está leyendo.',
    IYS_REFUSED:
        'Según İYS, este número rechazó los mensajes de marketing (RET).',
    IYS_UNAVAILABLE:
        'No se pudo contactar con İYS, así que el mensaje de marketing no se envió. Vuelve a intentarlo en un momento.',
    IYS_NOT_CONFIGURED:
        'Elige primero tu integrador de İYS e introduce sus credenciales.',
    IYS_NOT_EXEMPT: 'Esta empresa no está exenta del requisito de İYS.',
    IYS_REPORT_STATE: 'Esta comunicación a İYS ya no se puede cambiar.',
    AUTOMATION_CHANGED:
        'Otra persona u otra pestaña cambió esta automatización mientras usted la editaba. Sus cambios no se guardaron; recargue la página y hágalos de nuevo.',
    number_in_use: 'Este número está abierto a otra conexión de ClickFix.',
    CONNECT_REQUEST_EXPIRED:
        'Esta solicitud de conexión ha caducado. Vuelve a empezar en ClickFix.',
    CONNECT_INVALID_CLIENT: 'Esta aplicación no está registrada en Messora.',
    CONNECT_INVALID_REDIRECT_URI:
        'La dirección de retorno no es la registrada. No se ha conectado nada.',
    CONNECT_INVALID_REQUEST:
        'La solicitud de conexión está incompleta. Vuelve a empezar en ClickFix.',
    CONNECT_CLIENT_NOT_ALLOWED:
        'Esta aplicación de prueba solo funciona en los espacios de prueba de Messora.',
    CONNECTION_ENDPOINT_EXISTS:
        'Esta conexión ya tiene sus endpoints de webhook.',
    CONNECTION_NOT_ACTIVE: 'La conexión aún no está activa.',
    CONNECTION_NOT_ALLOWED: 'Esto no está disponible para una conexión.',
    NOT_A_CONNECTION: 'Esta clave de API no pertenece a una conexión.',
    AUTOMATIC_REPLIES_NOT_OWNED:
        'Messora no envía las respuestas automáticas de este número. Puedes cambiarlo en los ajustes de la conexión con ClickFix.',
    AUTOMATIC_REPLIES_PAUSED:
        'Las respuestas automáticas de esta conversación están en pausa.',
    NUMBER_NOT_CONNECTED:
        'El número de la conversación no está abierto a ClickFix.',
    SENDER_REQUIRED: 'No se indica quién escribió el mensaje.',
    CONVERSATION_ADVANCED:
        'Mientras tanto otra persona ha escrito al cliente. Tu mensaje no se ha enviado.',
    ANSWER_WARNINGS:
        'La respuesta parece contener un precio, una fecha o datos personales. Compruébala y confírmala.',
    ANSWER_WAITING:
        'Una respuesta a esta pregunta espera aprobación. Primero hay que decidir sobre ella.',
    ANSWER_DECIDED: 'Ya se decidió sobre esta respuesta.',
    QUESTION_CLOSED: 'Esta pregunta está cerrada. Vuelve a abrirla primero.',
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
    ANSWER_REVIEWS_REGION: 'En su región, Messora debe permitirlo primero.',
    ANSWER_REVIEW_OBJECTED: 'Ya se ha opuesto a esta evaluación.',
    ANSWER_REVIEW_DECIDED: 'Alguien ya ha decidido sobre esta objeción.',
    ANSWER_REVIEW_OWN: 'Sobre su propia evaluación decide otra persona.',
    ROUTINE_NOT_ALLOWED: 'Su rol no lo permite.',
    ROUTINE_EXISTS: 'Ya lo tiene. Cámbielo en lugar de añadir otro.',
    ROUTINES_FULL: 'Tiene diez tareas. Elimine una primero.',
    ROUTINE_RUNNING: 'Ya está en curso.',
    MEMORY_OFF:
        'La memoria está desactivada. Puede activarla en los ajustes de Ora.',
    MEMORY_FULL: 'Se recuerdan cincuenta cosas. Elimine una primero.',
    MEMORY_SENSITIVE:
        'Esto no se recuerda: no se guardan datos de clientes, contraseñas, números y direcciones de una persona, salud ni otros datos sensibles.',
    SUGGESTION_DECIDED: 'Ya se decidió sobre esta sugerencia.',
    AI_PROFILE_CHANGED:
        'Las instrucciones del perfil de IA cambiaron mientras tanto. Mire la sugerencia de nuevo.',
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
};
export default errors;

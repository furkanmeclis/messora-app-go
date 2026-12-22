import type { Messages } from '../en';

const settings: Messages['settings'] = {
    title: 'Configuración',
    description: 'Configuración de todo el espacio de trabajo.',
    tabs: {
        general: 'General',
        email: 'Correo electrónico',
        security: 'Seguridad',
        webhooks: 'Webhooks',
        metaRates: 'Tarifas de Meta',
    },
    metaRates: {
        managedByPlatform:
            'Messora mantiene actualizadas las tarifas de Meta para todos los espacios de trabajo; los costes de los mensajes se calculan a partir de ellas.',
        title: 'Tarifas de Meta',
        description:
            'Meta publica sus precios por mensaje solo como tabla de tarifas, no mediante una API. Impórtela aquí para que cada mensaje facturable se valore en la moneda de su cuenta; los totales diarios de Meta se obtienen por separado para comparar.',
        descriptionReadOnly:
            'Meta publica sus precios por mensaje solo como tabla de tarifas, no mediante una API. Cada mensaje facturable se valora a partir de ella en la moneda de su cuenta; los totales diarios de Meta se obtienen por separado para comparar.',
        hint: 'Archivo CSV de 2 MB como máximo. Las filas sustituyen a las anteriores con la misma moneda, mercado, categoría, tramo y fecha.',
        format: 'Formato del archivo',
        formatHelp:
            'Columnas: market, countries (códigos ISO separados por espacios o ;), category (marketing, utility, authentication, authentication-international, service), price, currency, effective_from (AAAA-MM-DD), opcionalmente tier_lower y tier_upper (número de mensaje dentro del mes) y source. Copie los precios de la tabla de tarifas publicada por Meta; los valores siguientes son de ejemplo.',
        imported: '{rates} tarifas importadas para {markets} países.',
        importFailed: 'No se ha importado la tabla de tarifas.',
        empty: 'Aún no hay tarifas. Hasta que se importe una tabla de tarifas, no se calculan los costes de los mensajes.',
        market: 'Mercado',
        category: 'Categoría',
        price: 'Precio por mensaje',
        tier: 'Tramo mensual',
        validity: 'Vigencia',
        since: 'desde {from}',
        between: '{from} – {to}',
        importedAt: 'Importado',
    },
    logo: {
        title: 'Logotipo',
        hint: 'PNG, JPEG, WebP o SVG, hasta 2 MB. Se muestra en la barra lateral y en la página de inicio de sesión.',
        uploaded: 'Logotipo actualizado',
        removed: 'Logotipo quitado',
        remove: 'Quitar logotipo',
    },
    region: {
        title: 'Región de la empresa',
        description:
            'El país en el que está registrada su empresa. Determina la moneda y el impuesto de sus facturas; el idioma y la zona horaria de su equipo son independientes.',
        country: 'País',
        billingTry:
            'Facturación: liras turcas con {tax}, con tarjeta a través de PayTR o por transferencia.',
        billingUsd: 'Facturación: dólares estadounidenses.',
        locked: 'Su empresa ya tiene documentos de facturación, por lo que la región ya no puede cambiarse aquí.',
        contactSupport: 'Contacte con el soporte de Messora',
        changeNote:
            'Las nuevas facturas proforma usan la moneda y el impuesto de la nueva región.',
        saved: 'Región de la empresa guardada.',
    },
    general: {
        organization: 'Organización',
        organizationName: 'Nombre de la organización',
        organizationHint:
            'Se muestra en el panel, en los correos electrónicos y en la página de inicio de sesión.',
        readReceipts: 'Confirmaciones de lectura e indicador de escritura',
        readReceiptsHint:
            'Avisa a los clientes de WhatsApp de que sus mensajes se leyeron (doble check azul) y de que un agente está escribiendo, en cuanto alguien abre o responde la conversación.',
        regional: 'Idioma y región',
        regionalHint:
            'Valores predeterminados para los usuarios nuevos; cada uno puede elegir los suyos en su perfil.',
        defaultLocale: 'Idioma predeterminado',
        defaultTimezone: 'Zona horaria predeterminada',
        dateFormat: 'Formato de fecha',
        timeFormat: 'Formato de hora',
        timeFormats: { '24h': '24 horas (14:30)', '12h': '12 horas (2:30 PM)' },
        example: 'Ejemplo: {value}',
        saved: 'Configuración guardada',
    },
    security: {
        twoFactor: 'Autenticación en dos pasos',
        twoFactorHint:
            'Los roles seleccionados aquí deben configurar una aplicación de autenticación antes de usar el panel. De forma predeterminada no es obligatoria para nadie.',
        requiredFor: 'Obligatoria para',
        noneRequired: 'No es obligatoria para ningún rol',
        sessions: 'Sesiones',
        idleHours: 'Cerrar sesión tras inactividad (horas)',
        lifetimeDays: 'Duración máxima de la sesión (días)',
        roles: {
            owner: 'Propietario',
            admin: 'Administrador',
            manager: 'Responsable',
            agent: 'Agente',
        },
    },
    email: {
        title: 'Correo saliente',
        description:
            'Se usa para invitaciones, restablecimientos de contraseña y correos de automatizaciones. Sin él, los enlaces de invitación se muestran en el panel para copiarlos.',
        managedByEnv:
            'El correo electrónico se configura con variables de entorno SMTP_* en el servidor. Quite SMTP_HOST para gestionarlo aquí.',
        enabled: 'Correo electrónico activado',
        disabled: 'Correo electrónico desactivado',
        host: 'Servidor SMTP',
        hostPlaceholder: 'smtp.example.com',
        port: 'Puerto',
        portHint:
            'Déjelo vacío para usar el predeterminado del modo de seguridad.',
        security: 'Seguridad',
        tls: {
            starttls: 'STARTTLS (puerto 587)',
            tls: 'TLS (puerto 465)',
            none: 'Ninguna (solo servidores de prueba locales)',
        },
        username: 'Nombre de usuario',
        password: 'Contraseña',
        passwordKeep: 'Guardada: déjela vacía para conservarla',
        from: 'Remitente',
        fromPlaceholder: 'Acme <no-reply@acme.com>',
        test: 'Enviar un correo de prueba',
        testTo: 'Enviar la prueba a',
        testSent: 'Correo de prueba enviado a {to}',
        turnOff: 'Desactivar el correo electrónico',
        saved: 'Configuración de correo guardada',
    },
    quietHours: {
        title: 'Horas de silencio',
        description:
            'Los mensajes de campañas y automatizaciones que caen dentro de la franja esperan hasta que termine.',
        enabled:
            'Retener los mensajes de campañas y automatizaciones durante las horas de silencio',
        start: 'Empieza',
        end: 'Termina',
        overnight: 'Termina al día siguiente.',
        days: 'Días',
        daysHint:
            'Los días en que empieza una franja: 22:00–08:00 el viernes termina el sábado por la mañana.',
        timeZone: 'Zona horaria',
        timeZoneHint:
            'Las horas de silencio siguen la zona horaria del espacio de trabajo.',
        changeTimeZone: 'Cambiar en Idioma y hora',
        status: {
            off: 'Desactivadas',
            active: 'En silencio hasta las {end}',
            next: 'Próxima franja: {start} – {end}',
            none: 'Ninguna franja en la próxima semana',
        },
        whatWaits: 'Qué espera',
        affected:
            'Una campaña en curso se pausa y se reanuda sola cuando termina la franja. El paso de envío de una automatización se aplaza al final de la franja.',
        notAffected:
            'No se ven afectados: las respuestas de la bandeja de entrada, las respuestas de la IA en conversaciones, las confirmaciones de consentimiento y los mensajes enviados a través de la API.',
        saved: 'Horas de silencio guardadas',
    },
};
export default settings;

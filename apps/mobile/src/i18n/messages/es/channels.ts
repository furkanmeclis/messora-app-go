import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Números de teléfono',
    refresh: 'Actualizar',
    readOnly:
        'Los números y las cuentas de WhatsApp se conectan y modifican en el panel web.',
    empty: 'Aún no hay ningún número de WhatsApp conectado.',
    other: 'Otros números',
    default: 'Predeterminado',
    quality: {
        label: 'Calidad',
        GREEN: 'Alta',
        YELLOW: 'Media',
        RED: 'Baja',
        UNKNOWN: 'Desconocida',
        hint: {
            YELLOW: 'Algunos clientes han bloqueado o denunciado este número últimamente. Envíe menos mensajes y mejor dirigidos para que no baje más.',
            RED: 'Muchos clientes han bloqueado o denunciado este número últimamente. Meta puede impedir que crezca su límite de mensajes o restringirlo; pause el marketing durante un tiempo.',
        },
    },
    limit: 'Límite de mensajes',
    limitValue: '{tier} clientes / 24 h',
    unlimited: 'Ilimitado',
    unknown: 'Desconocido',
    limitAssumed:
        'Meta aún no ha comunicado el límite de mensajes. Hasta entonces, las campañas llegan como máximo a {count} personas al día.',
    throughput: 'Rendimiento',
    throughputValue: '{mps} msj/s',
    nameStatus: {
        PENDING_REVIEW: 'Nombre visible en revisión',
        DECLINED: 'Nombre visible rechazado',
        EXPIRED: 'Nombre visible caducado',
    },
    newNameStatus: {
        PENDING_REVIEW: 'Nuevo nombre en revisión',
        DECLINED: 'Nuevo nombre rechazado',
    },
    nameProblem: {
        pending_review:
            'Meta aún está revisando el nombre visible del número. Hasta que lo apruebe, rechaza la mayoría de los mensajes: espere con esta campaña. El estado está en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
        declined:
            'Meta ha rechazado el nombre visible del número y no acepta sus mensajes. Cambie el nombre en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
        expired:
            'La aprobación del nombre visible ha caducado y Meta no acepta los mensajes del número. Vuelva a enviar el nombre en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
    },
    checked: 'Comprobado {when}',
    account: {
        reconnectOnWeb:
            'Para volver a conectarla, abra el panel web de Messora en un ordenador: Ajustes › Canales.',
        disconnected: {
            partner_removed:
                'La conexión se eliminó en la aplicación WhatsApp Business o en Business Manager.',
            app_uninstalled:
                'La aplicación de Messora se quitó de la cuenta de WhatsApp Business.',
            offboarded:
                'WhatsApp finalizó la conexión de este número. Puede ocurrir si la aplicación WhatsApp Business no se abre durante mucho tiempo o pasa a otro teléfono.',
            token_lost: 'Meta ya no acepta el acceso de la cuenta.',
        },
        status: {
            active: 'Activa',
            error: 'Error',
            disabled: 'Desactivada',
            disconnected: 'Desconectado',
        },
        method: {
            own_app: 'App de Meta propia',
            tech_provider: 'A través de Messora',
        },
        synced: 'Sincronizada {when}',
        never: 'Aún no sincronizada',
        tokenExpires: 'El token de acceso caduca {when}',
        tokenNever: 'El token de acceso no caduca',
    },
    meta: {
        says: 'Mensaje de Meta: {text}',
        code: 'Código {code}',
    },
};
export default channels;

import type { Messages } from '../en';

const privacy: Messages['privacy'] = {
    intro: {
        title: 'Cómo funcionan las solicitudes de datos',
        export: 'Exportación: todos los registros del espacio de trabajo como archivos JSON y CSV, con los archivos multimedia almacenados, en un archivo ZIP cifrado con AES-256. Su contraseña solo se muestra aquí, después de volver a introducir la contraseña de su cuenta. El enlace de descarga funciona durante {days} días y cada descarga queda registrada.',
        exportAuto:
            'Las exportaciones empiezan de inmediato; no esperan aprobación.',
        exportApproval:
            'Las exportaciones empiezan cuando Messora las aprueba.',
        erase: 'La anonimización y la eliminación siempre necesitan la aprobación de Messora. Tras la aprobación empieza un periodo de reflexión de {days} días; hasta que termine, puede cancelar la solicitud. Después, el espacio de trabajo se cierra y el cambio no se puede deshacer.',
        invoices:
            'Las facturas, proformas y pagos nunca se eliminan: se conservan anonimizados durante 10 años, como exige la legislación fiscal.',
        backups:
            'Los datos eliminados o anonimizados permanecen en las copias de seguridad cifradas hasta que termina la rotación de copias de {days} días.',
        deadline:
            'Las solicitudes se responden en un plazo máximo de {days} días.',
    },
    kinds: {
        export: 'Exportar todos los datos',
        anonymize: 'Anonimizar',
        delete: 'Eliminar',
    },
    kindHints: {
        export: 'Un archivo ZIP cifrado con todos los registros y archivos del espacio de trabajo.',
        anonymize:
            'Los datos personales se enmascaran definitivamente; las estadísticas agregadas se conservan. El espacio de trabajo se cierra.',
        delete: 'Los datos del espacio de trabajo se eliminan definitivamente. El espacio de trabajo se cierra.',
    },
    statuses: {
        pending_approval: 'Pendiente de aprobación',
        queued: 'En cola',
        running: 'En curso',
        cooling_off: 'Periodo de reflexión',
        ready: 'Lista para descargar',
        completed: 'Completada',
        rejected: 'Rechazada',
        cancelled: 'Cancelada',
        failed: 'Fallida',
        expired: 'Caducada',
    },
    events: {
        requested: 'Solicitada',
        approved: 'Aprobada',
        auto_approved: 'Aprobada automáticamente',
        rejected: 'Rechazada',
        started: 'Iniciada',
        export_ready: 'Exportación lista',
        cooling_off_started: 'Ha empezado el periodo de reflexión',
        cancelled: 'Cancelada',
        completed: 'Completada',
        failed: 'Fallida',
        expired: 'El enlace de descarga ha caducado',
        downloaded: 'Descargada',
        password_viewed: 'Contraseña mostrada',
        retried: 'Reintentada',
    },
    actors: {
        customer: 'Su empresa',
        admin: 'Messora',
        system: 'Sistema',
    },
    list: {
        title: 'Solicitudes',
        empty: 'Todavía no hay solicitudes de datos',
        emptyHint: 'Las solicitudes que haga aparecen aquí con su estado.',
        requested: 'Solicitada',
        due: 'Plazo',
        overdue: 'Vencida',
        coolingOffEnds: 'Fin del periodo de reflexión',
        expires: 'El enlace caduca',
        completed: 'Completada',
        downloads: 'Descargas',
        size: 'Tamaño del archivo',
        timeline: 'Cronología',
        note: 'Su nota',
        reason: 'Motivo',
        error: 'Error',
        by: 'Solicitada por',
        declarations: 'Declaraciones aceptadas',
    },
    new: {
        button: 'Nueva solicitud',
        title: 'Nueva solicitud de datos',
        description:
            'Elija lo que desea, acepte las declaraciones y confirme con la contraseña de su cuenta.',
        kind: 'Solicitud',
        declarations: 'Declaraciones',
        declarationsHint: 'Acepte todas las declaraciones para continuar.',
        password: 'Contraseña de la cuenta',
        code: 'Código de verificación en dos pasos',
        codeHint: 'El código de su aplicación de autenticación.',
        note: 'Nota (opcional)',
        submit: 'Enviar solicitud',
        sent: 'Hemos recibido su solicitud.',
        allRequired: 'Acepte todas las declaraciones.',
        wrongPassword: 'La contraseña no es correcta.',
    },
    password: {
        button: 'Mostrar contraseña',
        title: 'Contraseña del archivo ZIP',
        description:
            'Introduzca la contraseña de su cuenta para ver la contraseña del archivo ZIP de la exportación. Cada visualización queda registrada.',
        accountPassword: 'Contraseña de la cuenta',
        show: 'Mostrar',
        value: 'Contraseña del ZIP',
        copy: 'Copiar',
        copied: 'Contraseña copiada',
        warning:
            'Guárdela en un lugar seguro. Cualquiera que tenga el archivo y esta contraseña puede leer los datos de su empresa.',
    },
    download: 'Descargar',
    cancel: {
        button: 'Cancelar solicitud',
        title: '¿Cancelar esta solicitud?',
        description:
            'No se cambia nada. Puede hacer una nueva solicitud más adelante.',
        done: 'Se ha cancelado la solicitud.',
    },
    admin: {
        nav: 'Solicitudes de datos',
        title: 'Solicitudes de datos',
        description:
            'Solicitudes de exportación, anonimización y eliminación de las empresas, sus declaraciones y el plazo legal.',
        all: 'Todas',
        allKinds: 'Todos los tipos',
        empty: 'No hay solicitudes de datos.',
        columns: {
            company: 'Empresa',
            kind: 'Solicitud',
            status: 'Estado',
            requested: 'Solicitada',
            due: 'Plazo',
            coolingOff: 'Fin del periodo de reflexión',
        },
        detail: {
            title: 'Solicitud de datos',
            requester: 'Solicitante',
            ip: 'Dirección IP',
            declaredAt: 'Fecha de la declaración',
            version: 'Versión de la declaración',
            autoApproved: 'Aprobada automáticamente',
        },
        approve: {
            button: 'Aprobar',
            title: '¿Aprobar esta solicitud?',
            description:
                'Una exportación empieza de inmediato; la anonimización y la eliminación inician su periodo de reflexión.',
            note: 'Nota (opcional)',
            done: 'Se ha aprobado la solicitud.',
        },
        reject: {
            button: 'Rechazar',
            title: 'Rechazar esta solicitud',
            description:
                'La empresa ve el motivo y lo recibe por correo electrónico.',
            reason: 'Motivo',
            done: 'Se ha rechazado la solicitud.',
        },
        settings: {
            title: 'Configuración',
            description:
                'Se aplica a las nuevas solicitudes de todas las empresas.',
            autoApprove: 'Aprobar exportaciones automáticamente',
            autoApproveHint:
                'Las exportaciones empiezan sin aprobación. La anonimización y la eliminación siempre necesitan aprobación.',
            coolingOff: 'Periodo de reflexión (días)',
            coolingOffHint: '1–90 días',
            linkDays: 'Validez del enlace de exportación (días)',
            linkDaysHint: '1–30 días',
            save: 'Guardar',
            saved: 'Configuración guardada.',
        },
    },
    accounts: {
        nav: 'Eliminaciones de cuenta',
        title: 'Eliminaciones de cuenta',
        description:
            'Personas que pidieron eliminar su cuenta: periodo de gracia, decisiones sobre los espacios de trabajo y borrado.',
        empty: 'No hay eliminaciones de cuenta.',
        card: 'Eliminación de la cuenta',
        erased: 'Cuenta borrada',
        openAccount: 'Abrir cuenta',
        columns: {
            person: 'Persona',
            status: 'Estado',
            workspaces: 'Espacios de trabajo',
        },
        requested: 'Solicitada',
        scheduledFor: 'Borrada el',
        client: 'Solicitada desde',
        cancelled: 'Cancelada',
        completed: 'Borrada',
        error: 'Intentos fallidos: {attempts}.',
        statuses: {
            scheduled: 'Programada',
            running: 'Borrando',
            cancelled: 'Cancelada',
            completed: 'Borrada',
            failed: 'Fallida',
        },
        cancelledBy: {
            signed_in: 'volvió a iniciar sesión',
            user: 'por la persona',
            admin: 'por un admin',
        },
    },
};
export default privacy;

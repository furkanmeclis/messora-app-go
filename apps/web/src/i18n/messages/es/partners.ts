import type { Messages } from '../en';

/** Notification providers (the Partner API): the platform admin's queue. */
const partners: Messages['partners'] = {
    admin: {
        nav: 'Proveedores',
        title: 'Proveedores',
        description:
            'Solicitudes al programa de proveedores enviadas desde el sitio web: revíselas, abra el espacio de trabajo del proveedor con un plan que incluya la Partner API, o rechácelas indicando un motivo.',
        search: 'Buscar empresa, contacto, correo electrónico o referencia',
        all: 'Todas',
        empty: 'No hay solicitudes.',
        emptyHint:
            'Aquí aparecen las solicitudes enviadas desde la página del programa de proveedores del sitio web.',
        columns: {
            company: 'Empresa',
            contact: 'Contacto',
            volume: 'Mensajes al mes',
            status: 'Estado',
            received: 'Recibida',
            workspace: 'Espacio de trabajo',
        },
        detail: {
            reference: 'Referencia',
            company: 'Empresa',
            contact: 'Contacto',
            email: 'Correo electrónico',
            phone: 'Teléfono',
            website: 'Sitio web',
            volume: 'Mensajes al mes',
            locale: 'Idioma',
            received: 'Recibida',
            sourcePage: 'Página del formulario',
            ip: 'Dirección IP',
            useCase: 'Caso de uso',
            consents: 'Consentimientos aceptados',
            attribution: 'Origen',
            decision: 'Decisión',
            workspace: 'Espacio de trabajo',
            workspaceMode: 'Abierto como',
            plan: 'Plan',
            decidedBy: 'Decidido por',
            decidedAt: 'Fecha de la decisión',
            reason: 'Motivo',
            timeline: 'Cronología',
            open: 'Abrir solicitud',
        },
        locales: { tr: 'Turco', en: 'Inglés' },
        modes: {
            new: 'Nuevo espacio de trabajo',
            existing: 'Espacio de trabajo existente',
        },
        approve: {
            button: 'Aprobar',
            title: '¿Aprobar esta solicitud?',
            description:
                'El proveedor obtiene un espacio de trabajo con el plan elegido y se envía un correo electrónico al solicitante.',
            plan: 'Plan',
            planHint:
                'Solo planes activos que incluyen el programa de proveedores y la API pública.',
            planPlaceholder: 'Elija un plan',
            noPlan: 'Ningún plan incluye el programa de proveedores',
            noPlanHint:
                'Active primero en un plan las funciones «Programa de proveedores (Partner API)» y «API pública».',
            openPlans: 'Abrir planes',
            workspace: 'Espacio de trabajo',
            name: 'Nombre del espacio de trabajo',
            nameHint:
                'Déjelo vacío para usar el nombre de la empresa. El solicitante recibe una invitación como propietario.',
            existing:
                'Espacio de trabajo del que es propietario el solicitante',
            existingPlaceholder: 'Elija un espacio de trabajo',
            noExisting:
                'Ninguna cuenta con esta dirección de correo electrónico es propietaria de un espacio de trabajo activo.',
            existingHint:
                'Su plan se sustituye por el elegido; no cambia nada más.',
            note: 'Nota interna (opcional)',
            noteHint: 'Se guarda en la cronología; no se envía al solicitante.',
            done: 'Se ha aprobado la solicitud.',
            doneDescription:
                'El espacio de trabajo está abierto. Su propietario se une con el enlace de invitación de abajo.',
            invitation: 'Enlace de invitación del propietario',
            invitationHint:
                'Solo se muestra una vez. La invitación también se ha enviado por correo electrónico al solicitante.',
            close: 'Hecho',
        },
        reject: {
            button: 'Rechazar',
            title: '¿Rechazar esta solicitud?',
            description:
                'El motivo se envía por correo electrónico al solicitante tal como lo escriba: use su idioma ({language}). Puede volver a solicitarlo más adelante.',
            reason: 'Motivo',
            done: 'Se ha rechazado la solicitud.',
        },
    },
    statuses: {
        pending: 'En espera',
        approved: 'Aprobada',
        rejected: 'Rechazada',
    },
    volumes: {
        lt_10k: 'Menos de 10.000',
        '10k_50k': '10.000–50.000',
        '50k_250k': '50.000–250.000',
        '250k_1m': '250.000–1 millón',
        gt_1m: 'Más de 1 millón',
    },
    mailStages: {
        received: 'Correo de solicitud recibida',
        approved: 'Correo de aprobación',
        rejected: 'Correo de rechazo',
    },
    events: {
        received: 'Solicitud recibida',
        approved: 'Aprobada',
        rejected: 'Rechazada',
        workspace_created: 'Espacio de trabajo abierto',
        owner_invited: 'Propietario invitado',
        plan_assigned: 'Plan asignado',
        email_sent: 'Correo electrónico enviado',
        email_failed: 'No se ha podido enviar el correo electrónico',
    },
    actors: {
        applicant: 'Solicitante',
        admin: 'Administrador de la plataforma',
        system: 'Sistema',
    },
};
export default partners;

import type { Messages } from '../en';

const approvals: Messages['approvals'] = {
    title: 'Aprobaciones',
    description:
        'Las plantillas de mensaje creadas por gerentes esperan aquí hasta que un propietario o administrador las apruebe. Nada más requiere aprobación.',
    pending: 'Pendientes',
    decided: 'Decididas',
    nonePending: 'No hay solicitudes pendientes',
    noneDecided: 'Aún no hay solicitudes decididas',
    columns: {
        request: 'Solicitud',
        who: 'Solicitado por',
        when: 'Fecha',
        status: 'Estado',
    },
    decidedBy: 'Decidido por',
    decidedAt: 'Decidido el',
    reasonShort: 'Motivo',
    templateRequest: 'Solicitud de plantilla nueva',
    templateEditRequest: 'Cambio en una plantilla',
    approve: 'Aprobar',
    reject: 'Rechazar',
    reason: 'Motivo (se muestra a quien lo pidió)',
    approved: 'Aprobada: la plantilla se envió a Meta.',
    rejected: 'Rechazada.',
    awaiting:
        'Enviada para aprobación: un propietario o administrador decidirá.',
    requestedBy: '{name} lo pidió {when}',
    statuses: {
        pending: 'Pendiente',
        approved: 'Aprobada',
        rejected: 'Rechazada',
        cancelled: 'Cancelada',
        failed: 'Fallida',
    },
    always: 'Permitir siempre',
    alwaysHint:
        'Estas personas y roles crean plantillas sin esperar aprobación.',
    alwaysNone: 'Nadie por ahora: cada solicitud espera una decisión.',
    addPerson: 'Añadir persona',
    addRole: 'Añadir rol',
    remove: 'Quitar',
    mine: 'Mis solicitudes',
    templateDepartments: 'Departamentos',
    templateDepartmentsHint:
        'En modo Departamentos, los miembros solo ven las plantillas abiertas a su departamento.',
    templateDepartmentsSaved: 'Departamentos guardados.',
    replyDepartment: 'Las respuestas van a',
    replyDepartmentNone: 'Enrutamiento habitual',
    replyWindow: 'Durante (horas)',
};
export default approvals;

import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Registro de auditoría',
    description:
        'Todas las acciones relevantes para la seguridad, de la más reciente a la más antigua. Las entradas no se pueden modificar ni eliminar.',
    filteredBy: 'Filtrado por',
    clearFilter: 'Quitar filtro',
    filterBy: 'Mostrar solo «{action}»',
    columns: {
        when: 'Cuándo',
        who: 'Quién',
        action: 'Acción',
        details: 'Detalles',
    },
    support: {
        title: 'Acceso del soporte de Messora',
        description:
            'Veces que el soporte de Messora ha abierto este espacio de trabajo, siempre durante un tiempo limitado y con un motivo.',
        when: 'Cuándo',
        who: 'Quién',
        reason: 'Motivo',
        access: 'Acceso',
        active: 'Ahora',
    },
    detail: {
        open: 'Abrir detalles',
        changes: 'Qué cambió',
        noChanges: 'Esta entrada no tiene más detalles.',
        before: 'Antes',
        after: 'Después',
        ip: 'Dirección IP',
        record: 'Registro',
        request: 'ID de solicitud',
        filter: 'Mostrar solo esta acción',
        person: 'Persona afectada',
    },
    empty: 'No hay entradas.',
    system: 'Sistema',
    unknown: 'Desconocido',
    anyone: 'Todos',
};
export default audit;

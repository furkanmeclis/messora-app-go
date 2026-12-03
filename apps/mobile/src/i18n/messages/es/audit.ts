import type { Messages } from '../en';

const audit: Messages['audit'] = {
    title: 'Registro de auditoría',
    description:
        'Todas las acciones relevantes para la seguridad, de la más reciente a la más antigua. Las entradas no se pueden modificar ni eliminar.',
    actionFilter: 'Acción',
    actionPlaceholder: 'p. ej., user.login o campaign.',
    everyone: 'Todos',
    filteredBy: 'Solo {action}',
    clearFilter: 'Borrar filtro',
    filterBy: 'Mostrar solo esta acción',
    filterActor: 'Mostrar solo esta persona',
    empty: 'No hay entradas.',
    system: 'Sistema',
    unknown: 'Desconocido',
    apiKey: 'Clave de API',
    assistant: 'Asistente de IA',
    when: 'Cuándo',
    who: 'Quién',
    action: 'Acción',
    entity: 'Elemento',
    ip: 'Dirección IP',
    request: 'Solicitud',
    changes: 'Cambios',
    noChanges: 'No se registraron detalles.',
};
export default audit;

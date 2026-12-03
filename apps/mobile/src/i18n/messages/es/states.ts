import type { Messages } from '../en';

const states: Messages['states'] = {
    errorTitle: 'Algo ha fallado',
    errorBody: 'Compruebe su conexión e inténtelo de nuevo.',
    emptyTitle: 'Aún no hay nada aquí',
    placeholderTitle: '{module} llegará pronto',
    placeholderBody:
        'Esta parte de Messora llegará pronto a la app. Mientras tanto, está disponible en el panel web.',
    noAccess:
        'Su rol no incluye esta parte de Messora. Consulte a un administrador del espacio de trabajo.',
    selectItem: 'Seleccione un elemento para ver sus detalles.',
    crashTitle: 'Esta pantalla ha dejado de funcionar',
    crashBody: 'El resto de la app funciona bien. Vuelva a abrirla.',
    loadMore: 'Cargando más…',
    endOfList: 'No hay nada más.',
};
export default states;

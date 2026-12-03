import type { Messages } from '../en';

const workspace: Messages['workspace'] = {
    switcher: 'Espacios de trabajo',
    switchTo: 'Cambiar a {name}',
    current: 'Espacio de trabajo actual',
    add: 'Añadir un espacio de trabajo',
    addTitle: 'Conectarse a un espacio de trabajo',
    addBody:
        'Introduzca la dirección en la que su empresa abre Messora, por ejemplo suempresa.messora.tech o su propio dominio.',
    hostLabel: 'Dirección del espacio de trabajo',
    hostPlaceholder: 'suempresa.messora.tech',
    hostInvalid: 'Introduzca una dirección como suempresa.messora.tech.',
    hostUnreachable:
        'Messora no ha respondido en {host}. Compruebe la dirección.',
    checking: 'Comprobando la dirección…',
    added: '{name} añadido',
    removeConfirm: '¿Quitar {name} de este dispositivo?',
    removed: '{name} quitado',
    signInLater:
        'El inicio de sesión llegará con la próxima actualización de la app.',
};
export default workspace;

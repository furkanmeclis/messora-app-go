import type { Messages } from '../en';
const workspace: Messages['workspace'] = {
    switcher: 'Espaces de travail',
    switchTo: 'Passer à {name}',
    current: 'Espace de travail actuel',
    add: 'Ajouter un espace de travail',
    addTitle: 'Se connecter à un espace de travail',
    addBody:
        'Saisissez l’adresse où votre entreprise ouvre Messora, par exemple yourcompany.messora.tech ou votre propre domaine.',
    hostLabel: 'Adresse de l’espace de travail',
    hostPlaceholder: 'yourcompany.messora.tech',
    hostInvalid: 'Saisissez une adresse comme yourcompany.messora.tech.',
    hostUnreachable: 'Messora ne répond pas à l’adresse {host}. Vérifiez-la.',
    checking: 'Vérification de l’adresse…',
    added: '{name} ajouté',
    removeConfirm: 'Retirer {name} de cet appareil ?',
    removed: '{name} retiré',
    signInLater: 'La connexion arrive avec la prochaine mise à jour de l’app.',
};
export default workspace;

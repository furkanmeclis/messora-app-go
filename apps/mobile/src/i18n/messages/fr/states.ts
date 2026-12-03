import type { Messages } from '../en';
const states: Messages['states'] = {
    errorTitle: 'Une erreur s’est produite',
    errorBody: 'Vérifiez votre connexion et réessayez.',
    emptyTitle: 'Rien ici pour l’instant',
    placeholderTitle: '{module} arrive bientôt',
    placeholderBody:
        'Cette partie de Messora arrive bientôt dans l’app. En attendant, elle est disponible dans le panneau web.',
    noAccess:
        'Votre rôle ne donne pas accès à cette partie de Messora. Contactez un admin de l’espace de travail.',
    selectItem: 'Sélectionnez un élément pour voir ses détails.',
    crashTitle: 'Cet écran a cessé de fonctionner',
    crashBody: 'Le reste de l’app fonctionne. Essayez de le rouvrir.',
    loadMore: 'Chargement…',
    endOfList: 'C’est tout.',
};
export default states;

import type { Messages } from '../en';

const params: Messages['params'] = {
    fields: {
        name: 'Nom complet',
        first_name: 'Prénom',
        phone: 'Téléphone',
        email: 'E-mail',
        var1: 'Variable 1',
        var2: 'Variable 2',
        var3: 'Variable 3',
        var4: 'Variable 4',
        var5: 'Variable 5',
    },
    modes: {
        field: 'Champ du contact',
        text: 'Texte fixe',
    },
    chooseField: 'Choisir un champ',
    searchField: 'Rechercher des champs',
    noField: 'Aucun champ de ce nom',
    example: 'Exemple : {value}',
    fallback: 'Si vide',
    fallbackHint:
        'Les contacts sans {field} sont ignorés, sauf si vous indiquez une valeur.',
    coupon: 'Copier le code',
    expiration: 'Fin de l’offre',
    otp: 'Code à usage unique',
    card: 'Carte {n}',
    location: {
        title: 'Lieu de l’en-tête',
        latitude: 'Latitude',
        longitude: 'Longitude',
        name: 'Nom du lieu',
        address: 'Adresse',
        hint: 'Degrés décimaux, p. ex. 41.0082 et 28.9784.',
    },
    groups: {
        contact: 'Contact',
        custom: 'Champs personnalisés',
        variables: 'Variables du contact',
    },
    valuesOf: 'Avec les valeurs de {name}',
    emptyField: 'Vide',
    emptyFor: 'Vide pour {name}',
    textLabel: 'Texte pour tout le monde',
    textHint: 'Chaque contact reçoit exactement ce texte.',
    fallbackExample: 'p. ex. cher client',
    skipped: '{name} serait ignoré : le champ est vide.',
    places: {
        header: 'En-tête',
        body: 'Texte du message',
    },
    buttonOf: 'Lien du bouton « {text} »',
    nth: 'variable {index} sur {count}',
    file: 'Fichier en haut du message',
    fileHint:
        'Depuis votre bibliothèque ou votre téléphone. Tout le monde reçoit le même fichier.',
    pickFile: {
        image: 'Choisir une photo',
        video: 'Choisir une vidéo',
        document: 'Choisir un document',
    },
    changeFile: 'Touchez pour changer',
    offer: {
        title: 'Offre',
    },
    expirationHint: 'WhatsApp affiche un compte à rebours jusqu’à cette heure.',
};
export default params;

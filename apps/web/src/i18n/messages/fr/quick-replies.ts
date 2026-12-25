import type { Messages } from '../en';

const quickReplies: Messages['quickReplies'] = {
    title: 'Réponses rapides',
    description:
        'Réponses que toute l’équipe insère avec "/" dans la boîte de réception.',
    add: 'Nouvelle réponse rapide',
    empty: 'Aucune réponse rapide',
    emptyHint:
        'Créez-en une : chaque membre de l’équipe peut taper "/" dans une conversation pour l’utiliser.',
    shortcut: 'Raccourci',
    shortcutHint:
        'Tapé après "/". Lettres, chiffres, - et _ ; unique dans l’espace de travail.',
    titleField: 'Titre',
    body: 'Texte de la réponse',
    updated: 'Dernière modification',
    contactName: 'Nom du client',
    agentName: 'Nom de la personne qui répond',
    preview: 'Aperçu',
    sampleContact: 'Anna',
    attached: 'Fichier joint',
    attachment: 'Pièce jointe',
    attachmentNone: 'Aucun fichier',
    edit: 'Modifier la réponse rapide',
    create: 'Nouvelle réponse rapide',
    remove: 'Supprimer',
    deleteTitle: 'Supprimer cette réponse rapide ?',
    deleteBody: '"/{shortcut}" ne sera plus proposé à l’équipe.',
    created: 'Réponse rapide créée.',
    saved: 'Réponse rapide enregistrée.',
    deleted: 'Réponse rapide supprimée.',
    readOnly:
        'Seuls les propriétaires, administrateurs et responsables peuvent modifier les réponses rapides.',
    pickerLabel: 'Réponses rapides',
    manage: 'Modifier les réponses rapides',
    pickerNone: 'Aucune réponse rapide ne commence par "/{query}".',
    pickerManage: 'Gérer les réponses rapides',
    truncated:
        'La réponse a été raccourcie à 1024 caractères car elle part avec un fichier.',
    pickerHint: 'Entrée pour utiliser',
    unknownVariable:
        '{names} parviendrait tel quel au client. Seuls {{contact.name}} et {{agent.name}} sont utilisables ; ajoutez-les avec les boutons ci-dessus.',
};

export default quickReplies;

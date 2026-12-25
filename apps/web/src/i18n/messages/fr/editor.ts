import type { Messages } from '../en';

const editor: Messages['editor'] = {
    placeholder: 'Écrivez ici. Tapez / pour les titres, listes, tableaux…',
    hint: 'Tapez / pour les blocs. Les raccourcis Markdown fonctionnent : # titre, - liste, **gras**.',
    loading: 'Chargement de l’éditeur…',
    counter: '{count} / {max}',
    tooLong: 'Le texte est trop long : {max} caractères au maximum.',
    mode: {
        label: 'Mode d’édition',
        visual: 'Éditeur',
        source: 'Texte Markdown',
        long: 'Ce texte est long, il est donc modifié en texte brut.',
    },
    toolbar: {
        label: 'Mise en forme du texte',
        focusHint:
            'Tab quitte l’éditeur. Dans une liste, appuyez d’abord sur Échap. Alt+F10 ouvre la barre de mise en forme.',
        bold: 'Gras',
        italic: 'Italique',
        strikethrough: 'Barré',
        code: 'Code en ligne',
        link: 'Lien',
    },
    link: {
        title: 'Lien',
        url: 'Adresse',
        placeholder: 'https://… ou mailto:…',
        apply: 'Appliquer',
        remove: 'Supprimer le lien',
        invalid: 'Utilisez une adresse http://, https:// ou mailto:.',
    },
    image: {
        title: 'Image',
        url: 'Adresse de l’image',
        placeholder: 'https://…/logo.png',
        alt: 'Texte alternatif',
        altPlaceholder: 'Ce que montre l’image',
        insert: 'Insérer',
        cancel: 'Annuler',
        invalid: 'Utilisez une adresse https://.',
        remove: 'Supprimer l’image',
    },
    slash: {
        label: 'Insérer un bloc',
        empty: 'Aucun bloc correspondant',
    },
    blocks: {
        paragraph: 'Texte',
        h1: 'Titre 1',
        h2: 'Titre 2',
        h3: 'Titre 3',
        ul: 'Liste à puces',
        ol: 'Liste numérotée',
        todo: 'Liste de contrôle',
        quote: 'Citation',
        code: 'Bloc de code',
        table: 'Tableau',
        hr: 'Séparateur',
        image: 'Image',
    },
    table: {
        label: 'Outils de tableau',
        addRow: 'Ajouter une ligne',
        addColumn: 'Ajouter une colonne',
        deleteRow: 'Supprimer la ligne',
        deleteColumn: 'Supprimer la colonne',
        deleteTable: 'Supprimer le tableau',
    },
    todo: {
        toggle: 'Marquer comme terminé',
    },
};

export default editor;

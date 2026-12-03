import type { Messages } from '../en';

const library: Messages['library'] = {
    title: 'Médiathèque',
    description:
        'Les images, vidéos et documents de toute l’équipe : importez-les une fois, utilisez-les dans les campagnes, les modèles, la boîte de réception et les automatisations.',
    upload: 'Importer des fichiers',
    dropHint:
        'Déposez des fichiers ici ou parcourez — images, vidéos, audio et documents jusqu’à 100 Mo',
    uploading: 'Import de {done} sur {total}…',
    uploaded:
        '1 fichier ajouté à la bibliothèque.|{count} fichiers ajoutés à la bibliothèque.',
    uploadedOne: '« {name} » ajouté à la bibliothèque.',
    alreadyThere: '« {name} » est déjà dans la bibliothèque.',
    uploadFailed: '« {name} » n’a pas pu être importé : {message}',
    shareNew: 'Partager les nouveaux imports avec l’équipe',
    folderForUpload: 'Dossier pour les nouveaux imports',
    usage: {
        title: 'Stockage',
        library:
            'Bibliothèque : {size} dans 1 fichier|Bibliothèque : {size} dans {count} fichiers',
        workspace: '{used} sur {limit} utilisés par l’espace de travail',
        unlimited: '{used} utilisés par l’espace de travail (sans limite)',
    },
    view: { grid: 'Grille', list: 'Liste' },
    filters: {
        search: 'Rechercher des noms et des étiquettes…',
        kind: 'Type',
        allKinds: 'Tous les types',
        tag: 'Étiquette',
        allTags: 'Toutes les étiquettes',
        folder: 'Dossier',
        allFolders: 'Tous les dossiers',
        owner: 'Propriétaire',
        allOwners: 'Tout le monde',
        mine: 'Les miens',
        visibility: 'Visibilité',
        allVisibility: 'Privés et partagés',
        clear: 'Effacer les filtres',
    },
    kinds: {
        image: 'Image',
        video: 'Vidéo',
        document: 'Document',
        audio: 'Audio',
    },
    visibility: {
        private: 'Moi uniquement',
        team: 'Équipe',
        privateHint: 'Vous seul voyez ce fichier.',
        teamHint:
            'Tous les membres de l’espace de travail peuvent utiliser ce fichier.',
    },
    columns: {
        name: 'Nom',
        kind: 'Type',
        size: 'Taille',
        folder: 'Dossier',
        tags: 'Étiquettes',
        owner: 'Propriétaire',
        visibility: 'Visibilité',
        used: 'Utilisé',
        created: 'Ajouté',
    },
    noFolder: 'Racine',
    empty: {
        title: 'La bibliothèque est vide',
        description:
            'Importez une seule fois les visuels de campagne, les vidéos produit et les documents, puis réutilisez-les partout.',
    },
    noMatch: 'Aucun fichier ne correspond à ces filtres.',
    loadMore: 'Charger plus',
    actions: {
        open: 'Détails',
        rename: 'Renommer',
        tags: 'Modifier les étiquettes',
        move: 'Déplacer vers un dossier',
        share: 'Partager avec l’équipe',
        unshare: 'Rendre privé',
        copyLink: 'Copier le lien',
        download: 'Télécharger',
        delete: 'Supprimer',
    },
    detail: {
        title: 'Détails du fichier',
        preview: 'Aperçu',
        noPreview: 'Aucun aperçu pour ce fichier.',
        metadata: 'Détails',
        type: 'Type',
        size: 'Taille',
        dimensions: 'Dimensions',
        duration: 'Durée',
        owner: 'Importé par',
        created: 'Ajouté',
        lastUsed: 'Dernière utilisation',
        useCount: 'Utilisé une fois|Utilisé {count} fois',
        neverUsed: 'Pas encore utilisé',
        checksum: 'SHA-256',
        uses: 'Où il est utilisé',
        noUses: 'Aucune campagne, automatisation ou offre n’utilise ce fichier.',
        active: 'En cours d’envoi',
        name: 'Nom',
        folder: 'Dossier',
        tags: 'Étiquettes',
        tagsHint: 'Séparez les étiquettes par des virgules.',
        save: 'Enregistrer',
        saved: 'Fichier mis à jour.',
        readOnly:
            'Seule la personne qui l’a importé ou un gestionnaire de la bibliothèque peut modifier ce fichier.',
    },
    useKinds: {
        campaign: 'Campagne',
        automation: 'Automatisation',
        offer: 'Offre',
        template: 'Modèle',
    },
    link: {
        copied: 'Lien copié. Il est valable une heure, uniquement à l’adresse de cet espace de travail.',
        failed: 'Le lien n’a pas pu être créé.',
    },
    delete: {
        title: 'Supprimer « {name} » ?',
        description:
            'Le fichier est retiré de la bibliothèque pour tout le monde.',
        inUseTitle: '« {name} » est toujours utilisé',
        inUse: 'Les éléments suivants ne pourront plus l’envoyer si vous le supprimez :',
        force: 'Supprimer quand même',
        deleted: 'Fichier supprimé.',
    },
    settings: {
        title: 'Paramètres de la bibliothèque',
        shareByDefault:
            'Partager par défaut les nouveaux imports avec l’équipe',
        shareByDefaultHint:
            'L’option « Partager avec l’équipe » est activée par défaut pour tous ceux qui importent. Chacun peut toujours garder un fichier privé.',
        saved: 'Paramètres de la bibliothèque enregistrés.',
    },
    picker: {
        uploadTab: 'Importer',
        libraryTab: 'Bibliothèque',
        saveToLibrary: 'Enregistrer dans la bibliothèque',
        saveHint:
            'Stocké une seule fois ; réutilisez-le dans vos prochaines campagnes et messages.',
        shareWithTeam: 'Partager avec l’équipe',
        shareHint:
            'Tous les membres de l’espace de travail peuvent le choisir.',
        search: 'Rechercher dans la bibliothèque…',
        empty: 'Aucun élément de type {kind} dans la bibliothèque pour le moment.',
        noAccess: 'Vous ne pouvez pas ouvrir la médiathèque.',
        choose: 'Utiliser ce fichier',
        chosen: 'Depuis la bibliothèque : {name}',
        loading: 'Chargement de la bibliothèque…',
        openLibrary: 'Ouvrir la bibliothèque',
    },
    limits: {
        kind: 'Ce fichier est de type {have} ; choisissez un fichier de type {want}.',
        type: {
            image: 'WhatsApp accepte uniquement les images JPEG ou PNG.',
            video: 'WhatsApp accepte uniquement les vidéos MP4 ou 3GPP.',
            audio: 'WhatsApp accepte uniquement l’audio AAC, AMR, MP3, M4A ou OGG (Opus).',
            document:
                'WhatsApp accepte uniquement les documents PDF, Office et texte.',
        },
        size: 'Ce fichier fait {size} Mo ; WhatsApp accepte les fichiers de type {kind} jusqu’à {max} Mo.',
        edge: 'WhatsApp refuse les images dont un côté dépasse {max} pixels.',
        resized: 'Redimensionnée pour WhatsApp lors de l’envoi.',
    },
};
export default library;

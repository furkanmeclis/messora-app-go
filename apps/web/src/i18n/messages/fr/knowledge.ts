import type { Messages } from '../en';

const knowledge: Messages['knowledge'] = {
    title: 'Base de connaissances IA',
    description: 'Les sites, fichiers et réponses que votre IA doit connaître.',
    notInstalled:
        'Installez la Base de connaissances IA depuis le Market pour l’utiliser.',
    soon: 'Cette version réunit et lit votre contenu. Vos profils IA y puiseront leurs réponses à partir de la prochaine version.',
    usage: { sources: 'Sources', pages: 'Pages web', text: 'Texte' },
    add: 'Ajouter une source',
    empty: 'Aucune source pour l’instant',
    emptyHint:
        'Commencez par votre site ou les questions les plus fréquentes de vos clients.',
    columns: {
        name: 'Source',
        status: 'État',
        content: 'Contenu',
        lastRead: 'Dernière lecture',
        page: 'Page',
        question: 'Question',
        text: 'Texte',
    },
    kinds: {
        website: 'Site web',
        file: 'Fichier',
        faq: 'Questions et réponses',
    },
    kindHints: {
        website:
            'Une page ou tout un site. Relu aussi souvent que vous le souhaitez.',
        file: 'PDF, Word (DOCX), TXT ou Markdown, jusqu’à 20 Mo.',
        faq: 'Des questions avec les réponses exactes à donner, saisies ou importées d’un CSV.',
    },
    statuses: {
        waiting: 'En attente',
        reading: 'Lecture en cours',
        ready: 'Prête',
        failed: 'Échec',
    },
    counts: {
        website: '{count} page|{count} pages',
        faq: '{count} question|{count} questions',
        problems: '{count} avec un problème|{count} avec un problème',
        progress: '{done} pages lues sur {total}',
    },
    neverRead: 'Pas encore',
    problems: {
        unreachable: 'Le site n’a pas répondu.',
        timeout: 'Le site a mis trop de temps à répondre.',
        blocked_address: 'Ce n’est pas une adresse https publique.',
        robots: 'Le site n’autorise pas la lecture automatique (robots.txt). S’il est à vous, autorisez-y MessoraBot.',
        not_found: 'La page n’existe pas ou plus.',
        forbidden: 'Le site refuse l’accès à cette page.',
        server_error: 'Le site a renvoyé une erreur. Réessayez plus tard.',
        http_error: 'Le site n’a pas fourni la page.',
        not_html:
            'Cette adresse n’est pas une page web. Ajoutez les fichiers comme source de type fichier.',
        too_large: 'La page est trop volumineuse.',
        too_big: 'Le fichier est trop volumineux.',
        empty: 'Aucun texte lisible trouvé. Les documents numérisés et les pages générées uniquement par script n’en contiennent pas.',
        other_site: 'La page mène à un autre site.',
        not_tried:
            'Non lue, car le site a cessé de répondre. Actualisez pour réessayer.',
        sitemap:
            'Le plan du site (sitemap) n’a pas répondu ; des pages peuvent manquer.',
        type: 'Ce n’est pas un fichier PDF, DOCX, TXT ou MD.',
        broken: 'Le fichier est endommagé et ne peut pas être lu.',
        password:
            'Le fichier est protégé par un mot de passe. Importez-le sans mot de passe.',
        plan_pages:
            'La limite de pages de votre forfait est atteinte ; des pages ont été laissées de côté.',
        plan_text:
            'La limite de texte de votre forfait est atteinte ; ce texte n’a pas été conservé.',
        truncated: 'Très long : seul le début a été conservé.',
        name_required: 'Un nom est requis.',
        empty_file: 'Le fichier est vide.',
        csv_columns:
            'Le fichier doit avoir deux colonnes : la question et la réponse.',
        csv_type:
            'Ce n’est pas un fichier CSV lisible. Enregistrez d’abord la feuille au format CSV.',
        list_full:
            'Une liste contient au plus 2 000 questions. Commencez-en une autre.',
        no_question: 'La question manque.',
        no_answer: 'La réponse manque.',
        question_too_long: 'La question dépasse 500 caractères.',
        answer_too_long: 'La réponse dépasse 8 000 caractères.',
        too_many_rows: 'La liste est pleine (2 000 questions).',
        other: 'La lecture a échoué.',
    },
    refreshEvery: {
        never: 'Seulement quand j’actualise',
        daily: 'Chaque jour',
        weekly: 'Chaque semaine',
        monthly: 'Chaque mois',
    },
    form: {
        kind: 'Que voulez-vous ajouter ?',
        url: 'Adresse du site',
        scope: 'À lire',
        scopePage: 'Cette page seulement',
        scopeSite: 'Tout le site',
        scopeSiteHint:
            'Les pages à cette adresse et en dessous, trouvées par le plan du site ou ses liens.',
        pageLimit: 'Pages au maximum',
        refreshEvery: 'Relire',
        name: 'Nom',
        nameOptional: 'Nom (facultatif)',
        nameHint: 'Seule votre équipe le voit.',
        faqName: 'p. ex. Livraison et retours',
        preview: 'Aperçu',
        previewing: 'Consultation du site…',
        found: '{count} page sera lue|{count} pages seront lues',
        foundMore:
            'Le site compte {found} pages. Votre limite de pages ou votre forfait n’en permet pas plus.',
        byLinks:
            'Ce site n’a pas de sitemap : seules les pages liées depuis cette adresse sont lues.',
        firstText: 'Lecture de la première page',
        morePages: 'et {count} autre|et {count} autres',
        submit: 'Ajouter et lire',
        create: 'Créer la liste',
        chooseFile: 'Choisissez d’abord un fichier.',
        rights: 'N’ajoutez que du contenu que vous pouvez utiliser et que vos clients peuvent voir : ni données personnelles, ni mots de passe, ni documents internes.',
    },
    created: 'Source ajoutée.',
    saved: 'Enregistré.',
    deleted: 'Source supprimée.',
    refresh: 'Actualiser maintenant',
    refreshing: 'La source est relue.',
    edit: 'Modifier',
    delete: 'Supprimer',
    deleteTitle: 'Supprimer « {name} » ?',
    deleteBody:
        'Tout ce qui en a été lu et son fichier enregistré seront supprimés. C’est irréversible.',
    detail: {
        lastRead: 'Dernière lecture : {when}',
        nextRead: 'Prochaine : {when}',
        search: 'Rechercher dans les textes',
        all: 'Tout',
        onlyProblems: 'Avec un problème',
        noText: 'Pas de texte',
        noMatch: 'Aucun résultat.',
        nothing: 'Rien n’a encore été lu.',
        oldText:
            'La dernière lecture a échoué. Voici le texte précédent, du {when}.',
        openPage: 'Ouvrir la page',
        readText: 'Le texte lu par Messora',
    },
    entries: {
        add: 'Ajouter une question',
        edit: 'Modifier la question',
        question: 'Question',
        questionHint: 'Écrivez-la comme vos clients la posent.',
        answer: 'Réponse',
        saved: 'Question enregistrée.',
        deleted: 'Question supprimée.',
        deleteTitle: 'Supprimer cette question ?',
        empty: 'Aucune question pour l’instant',
        emptyHint:
            'Ajoutez les questions les plus fréquentes, une à une ou depuis un fichier CSV.',
    },
    import: {
        button: 'Importer un CSV',
        title: 'Importer des questions depuis un CSV',
        hint: 'Première colonne la question, deuxième la réponse ; ou nommez les colonnes « question » et « réponse ». Une question déjà présente reçoit la nouvelle réponse. 2 Mo et 2 000 lignes au maximum.',
        submit: 'Importer',
        done: '{added} ajoutées, {updated} mises à jour, {unchanged} inchangées, {skipped} ignorées.',
        row: 'Ligne {row} : {problem}',
    },
};

export default knowledge;

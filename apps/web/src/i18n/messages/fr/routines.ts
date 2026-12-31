import type { Messages } from '../en';

/** What Ora does by itself, remembers and suggests (docs/ASSISTANT.md). */
const routines: Messages['routines'] = {
    title: 'Ce qu’Ora fait d’elle-même',
    subtitle:
        'Ce qu’Ora fait seule pour vous. Elle lit et prépare ; rien n’est envoyé ni modifié sans votre approbation.',
    back: 'Retour à Ora',
    link: 'Ce qu’Ora fait d’elle-même',
    settingsLink: 'Réglages d’Ora',
    empty: 'Ora ne fait encore rien d’elle-même.',
    emptyHint:
        'Ajoutez quelque chose ci-dessous ou écrivez à Ora : « Fais-moi un résumé chaque jour ouvré à 10 h ».',
    everyDay: 'Tous les jours',
    weekdays: 'En semaine',
    at: '{days} à {time}',
    zone: 'Fuseau horaire : {zone}',
    next: 'Prochaine fois : {when}',
    kinds: {
        summary: 'Résumé de la nuit',
        suggestions: 'Suggestions pour les profils IA',
        task: 'Votre propre tâche',
    },
    kindHints: {
        summary:
            'Ce que l’IA a répondu, où elle a eu du mal, qui attend encore et quelles questions sont restées ouvertes. Les jours calmes, il n’y a pas de résumé.',
        suggestions:
            'Examine les questions auxquelles l’IA n’a pas su répondre et les réponses de votre équipe, puis propose des textes pour les profils IA. Vous décidez de chacun.',
        task: 'Décrivez avec vos mots ce qu’Ora doit faire à chaque fois.',
    },
    add: 'Ajouter',
    addTitle: 'Ajouter : {kind}',
    edit: 'Modifier',
    editTitle: 'Modifier : {kind}',
    save: 'Enregistrer',
    name: 'Nom',
    instructions: 'Que doit faire Ora ?',
    instructionsHint:
        'Par exemple : Liste les tickets ouverts et dis lesquels sont urgents.',
    days: 'Jours',
    time: 'Heure',
    timezone: 'Fuseau horaire',
    chooseDay: 'Choisissez au moins un jour.',
    cost: 'Environ {run} crédits IA à chaque fois, environ {month} par mois.',
    costUnknown: 'On ne sait pas combien de crédits IA cela utilise.',
    costMeasured:
        'Mesuré sur les dernières exécutions de votre espace de travail.',
    costNote:
        'Quand les crédits baissent, ceci s’arrête en premier : le reste est réservé aux profils IA qui répondent aux clients.',
    added: 'Ajouté.',
    saved: 'Enregistré.',
    deleted: 'Supprimé.',
    pause: 'Mettre en pause',
    start: 'Relancer',
    runNow: 'Exécuter maintenant',
    started: 'C’est lancé. Le résultat apparaîtra ici.',
    delete: 'Supprimer',
    deleteTitle: 'Supprimer ?',
    deleteBody:
        'Ora arrête de le faire et ses exécutions passées sont supprimées. La conversation où elle a écrit reste.',
    status: {
        active: 'Actif',
        paused: 'En pause',
        stopped: 'Arrêté',
    },
    stop: {
        no_access: 'Arrêté : votre rôle ne le permet plus.',
        failing:
            'Arrêté : trois échecs de suite. Relancez pour essayer encore une fois.',
    },
    runs: 'Dernières exécutions',
    noRuns: 'Pas encore exécuté.',
    runStatus: {
        queued: 'Démarre',
        running: 'En cours',
        done: 'Terminé',
        nothing: 'Rien à signaler',
        missed: 'Manqué',
        skipped: 'Ignoré',
        failed: 'Échoué',
    },
    credits: '{credits} crédits',
    openChat: 'Ouvrir dans la conversation',
    waits: 'Une modification attend votre approbation',
    openSummary: 'Ouvrir le résumé',
    why: {
        missed: 'Messora n’était pas joignable à ce moment-là. Ce n’est pas rattrapé.',
        AI_CREDITS_LOW:
            'Les crédits IA sont bas : le reste est réservé aux profils qui répondent aux clients.',
        AI_CREDITS_EXHAUSTED: 'Les crédits IA sont épuisés.',
        AI_DISABLED: 'L’IA est désactivée pour l’espace de travail.',
        ASSISTANT_NOT_CONFIGURED: 'Ora n’a pas de modèle IA pour le moment.',
        NOT_IN_PLAN: 'Ora n’est pas dans votre forfait pour le moment.',
        READ_ONLY: 'L’espace de travail est en lecture seule.',
        NO_ACCESS: 'Votre rôle ne le permet plus.',
        LOST: 'L’exécution a été interrompue.',
        other: 'Un problème est survenu.',
    },
    summary: {
        title: 'Résumé',
        period: '{from} – {to}',
        comment: 'Commentaire d’Ora',
        counted:
            'Les chiffres sont comptés par Messora, le commentaire est écrit par l’IA.',
        reasons: 'Pourquoi l’IA a transféré',
        questions: 'Ce à quoi elle n’a pas su répondre',
        asked: '{count} conversation|{count} conversations',
        conversations: 'dans {count} conversation|dans {count} conversations',
        since: 'la plus longue depuis le {when}',
        close: 'Fermer',
    },
    items: {
        waiting: 'Clients en attente d’une réponse',
        unanswered: 'Questions sans réponse',
        handovers: 'Conversations transférées',
        team_silent: 'Questions restées sans réponse de votre équipe à temps',
        ai_replies: 'Réponses de l’IA',
    },
    personal: {
        title: 'Réglages d’Ora',
        subtitle:
            'Vous seul voyez cette page. Personne d’autre ne la lit, pas même les administrateurs de votre espace de travail.',
        memoryTitle: 'Mémoire',
        memoryHint:
            'Ora retient d’une conversation à l’autre comment vous aimez travailler, par exemple « réponds brièvement ». Elle vous le demande avant. Les données des clients, les mots de passe, la santé et autres données sensibles ne sont pas conservés.',
        memoryLabel: 'Retenir mes préférences',
        memoryOff:
            'Tant qu’elle est désactivée, rien n’est ajouté et rien de ce qui suit n’est utilisé.',
        empty: 'Rien n’est retenu.',
        add: 'Ajouter une préférence',
        placeholder: 'Par exemple : Donne-moi les listes en tableaux',
        edit: 'Corriger',
        remove: 'Oublier',
        removeAll: 'Tout oublier',
        removeAllTitle: 'Tout oublier ?',
        removeAllBody: 'Tout ce qu’Ora a retenu de vous est supprimé.',
        removed: 'Oublié.',
        greetingTitle: 'Accueil',
        greetingHint:
            'Quand vous revenez après 30 minutes, Ora nomme ce qui est ouvert pour vous : questions de collègues, modifications en attente de votre approbation, fichiers terminés. Chacun une fois par jour, et rien quand rien n’est ouvert.',
        greetingLabel: 'M’accueillir après une pause',
    },
    greeting: {
        title: 'Bon retour',
        question:
            'Un collègue attend votre réponse|{count} questions de collègues attendent votre réponse',
        approval:
            'Une modification attend votre approbation|{count} modifications attendent votre approbation',
        file: 'Un fichier est prêt|{count} fichiers sont prêts',
        close: 'Fermer',
        off: 'Ne pas m’accueillir',
        offDone:
            'Ora ne vous accueille plus. Vous pouvez le réactiver dans les réglages d’Ora.',
    },
    suggestions: {
        title: 'Suggestions pour les profils IA',
        subtitle:
            'Ora propose des textes à partir des réponses de votre propre équipe. Rien ne change tant que vous n’en appliquez pas un.',
        link: 'Suggestions d’Ora',
        empty: 'Il n’y a pas de suggestion.',
        emptyHint:
            'Activez « Suggestions pour les profils IA » dans ce qu’Ora fait d’elle-même. Ora examine alors les questions auxquelles l’IA n’a pas su répondre.',
        question: 'Des clients ont demandé',
        asked: '{count} conversation|{count} conversations',
        current: 'Maintenant',
        new: 'Avec la suggestion',
        edit: 'Modifier',
        removedText: 'Retiré : {text}',
        sources: 'Fondé sur ces conversations',
        noSources:
            'Vous ne pouvez pas lire les conversations sur lesquelles elle se fonde.',
        openConversation: 'Ouvrir la conversation',
        apply: 'Appliquer',
        applied: 'Appliqué à « {name} ».',
        dismiss: 'Refuser',
        dismissed: 'Refusé. Les mêmes questions ne seront plus proposées.',
        undo: 'Annuler l’application',
        undone: 'Les instructions précédentes sont de retour.',
        cannotUndo:
            'Les instructions ont changé depuis : impossible de revenir en arrière.',
        decided: '{name}, {when}',
        status: {
            open: 'Nouveau',
            applied: 'Appliqué',
            dismissed: 'Refusé',
            undone: 'Annulé',
        },
        open: '{count} nouvelle|{count} nouvelles',
        earlier: 'Précédentes',
    },
};

export default routines;

import type { Messages } from '../en';

/** What Ora does by itself, its memory and its suggestions (docs/ASSISTANT.md). */
const routines: Messages['routines'] = {
    title: 'Ce qu’Ora fait d’elle-même',
    hint: 'Ora s’en charge aux heures que vous choisissez. Elle ne fait que lire et préparer : un message ou une modification attend toujours votre approbation.',
    none: 'Rien pour l’instant.',
    menu: 'Travail et réglages d’Ora',
    kinds: {
        summary: 'Résumé de la nuit',
        suggestions: 'Suggestions pour les profils IA',
        task: 'Tâche planifiée',
    },
    about: {
        summary:
            'Ce que l’IA a répondu, où elle a eu du mal et qui attend encore.',
        suggestions:
            'Transforme les questions sans réponse en suggestions fondées sur les réponses de l’équipe. Rien ne change sans vous.',
        task: 'Décrivez avec vos mots ce qu’il faut faire.',
    },
    mine: 'Mes tâches',
    add: 'Ajouter',
    edit: 'Modifier',
    name: 'Nom',
    instructions: 'Que faut-il faire ?',
    days: 'Jours',
    everyDay: 'Tous les jours',
    weekdays: 'Du lundi au vendredi',
    time: 'Heure',
    timeHint: 'Par exemple 10:00',
    timezone: 'Fuseau horaire',
    credits:
        'Utilise environ {run} crédits IA à chaque fois, environ {month} par mois.',
    creditsUnknown: 'Le nombre de crédits IA utilisés n’est pas connu.',
    saved: 'Enregistré.',
    next: 'Prochaine fois : {when}',
    status: {
        active: 'Activé',
        paused: 'En pause',
        stopped: 'Arrêté',
    },
    stopReasons: {
        no_access: 'Arrêtée, car votre rôle ne le permet plus.',
        failing: 'Arrêtée après trois échecs de suite.',
    },
    pause: 'Mettre en pause',
    start: 'Relancer',
    runNow: 'Lancer maintenant',
    started: 'C’est parti.',
    removeTitle: 'Supprimer cette tâche ?',
    removeBody:
        'Ses dernières exécutions disparaissent aussi. La discussion reste.',
    removed: 'Supprimé.',
    runs: 'Dernières exécutions',
    noRuns: 'Pas encore exécutée.',
    runStatus: {
        queued: 'En file d’attente',
        running: 'En cours',
        done: 'Terminé',
        nothing: 'Rien à signaler',
        missed: 'Manquée',
        skipped: 'Ignorée',
        failed: 'Échec',
    },
    waits: 'Une modification attend votre approbation',
    used: '{credits} crédits IA',
    openChat: 'Ouvrir la discussion',
    gone: 'Cette exécution n’existe plus.',
    problems: {
        AI_CREDITS_LOW:
            'Les crédits IA sont bas ; le reste est réservé aux profils qui répondent aux clients.',
        NO_ACCESS: 'Votre rôle ne le permet pas.',
        LOST: 'Elle a été interrompue.',
        READ_ONLY: 'L’espace de travail est en lecture seule.',
        NOT_IN_PLAN: 'Ora n’est pas active dans cet espace pour l’instant.',
        NO_COMMENT:
            'Les chiffres sont là, le commentaire n’a pas pu être rédigé.',
        generic: 'Cela n’a pas fonctionné cette fois.',
    },
    summary: {
        period: '{from} – {to}',
        ai_replies: 'Réponses de l’IA',
        handovers: 'Conversations transférées',
        waiting: 'Clients en attente de réponse',
        unanswered: 'Questions sans réponse',
        team_silent: 'Questions restées sans réponse de l’équipe à temps',
        conversations: 'dans {count} conversation|dans {count} conversations',
        since: 'La plus longue depuis {when}',
        reasons: 'Pourquoi elle a transféré',
        questions: 'Ce à quoi elle n’a pas su répondre',
        comment: 'Le commentaire d’Ora',
    },
    reasons: {
        manual: 'À la main',
        ai_budget: 'Le budget mensuel était épuisé',
        ai_credits: 'Les crédits IA étaient épuisés',
        profile_complete: 'Les informations étaient complètes',
        extension_inactive: 'L’extension n’était pas active',
        other: 'Autre',
    },
    personal: {
        title: 'Réglages d’Ora',
        private:
            'Vous seul voyez cela, pas même vos administrateurs. Tout disparaît avec votre compte.',
        memory: 'Mémoire',
        memoryOn: 'Retenir mes préférences',
        memoryHint:
            'Ora suit aussi dans les discussions suivantes les préférences que vous avez approuvées. Les données clients, mots de passe et données sensibles comme la santé ne sont pas conservés.',
        list: 'Ce qui est retenu',
        none: 'Rien pour l’instant.',
        edit: 'Corriger',
        text: 'Préférence à retenir',
        add: 'Ajouter une préférence',
        clear: 'Tout supprimer',
        clearTitle: 'Supprimer tout ce qui est retenu ?',
        clearBody: 'Cette action est irréversible.',
        greeting: 'Accueil',
        greetingOn: 'Me dire ce qui reste ouvert à mon retour',
        greetingHint:
            'Après une demi-heure d’absence, questions en attente, approbations et fichiers prêts sont cités brièvement. Aucun crédit IA n’est utilisé.',
    },
    greeting: {
        title: 'Bon retour',
        question:
            '{count} question d’un collègue vous attend|{count} questions de collègues vous attendent',
        approval:
            '{count} modification attend votre approbation|{count} modifications attendent votre approbation',
        file: '{count} fichier est prêt|{count} fichiers sont prêts',
        off: 'Ne plus m’accueillir',
        offDone:
            'L’accueil est désactivé. Vous pouvez le réactiver dans les réglages d’Ora.',
    },
    suggestions: {
        title: 'Suggestions pour les profils IA',
        none: 'Aucune suggestion.',
        noneBody:
            'Elles viennent des questions sans réponse et des réponses de l’équipe.',
        asked: 'Demandé dans {count} conversation|Demandé dans {count} conversations',
        current: 'Texte actuel',
        before: 'Texte d’avant',
        new: 'Nouveau texte',
        added: 'Ajouté : {text}',
        empty: 'Vide',
        sources: 'Conversations sur lesquelles elle s’appuie',
        edit: 'Modifier le texte',
        apply: 'Appliquer',
        dismiss: 'Pas nécessaire',
        undo: 'Annuler',
        applied: 'Appliquée au profil.',
        dismissed: 'Suggestion fermée.',
        undone: 'Annulée.',
        changed:
            'Le texte du profil a changé entre-temps. La suggestion a été relue : vérifiez-la de nouveau.',
        status: {
            open: 'En attente',
            applied: 'Appliquée',
            dismissed: 'Fermée',
            undone: 'Annulée',
        },
    },
};

export default routines;

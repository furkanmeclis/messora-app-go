import type { Messages } from '../en';

/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md). */
const answerReviews: Messages['answerReviews'] = {
    title: 'Évaluation des réponses',
    description:
        'Des suggestions sur des réponses précises aux clients, chacune avec sa raison. Aucune note, aucune comparaison de personnes.',
    off: 'Les réponses ne sont pas évaluées dans cet espace de travail.',
    offKept:
        'Les réponses ne sont plus évaluées. Vos évaluations précédentes restent ici jusqu’à leur suppression.',
    view: {
        label: 'Affichage',
        mine: 'Mes évaluations',
        topics: 'Thèmes',
        objections: 'Objections',
        settings: 'Paramètres',
    },
    mine: {
        empty: 'Aucune évaluation pour le moment',
        emptyHint:
            'Une évaluation apparaît ici quelque temps après votre réponse à un client. Vous la lisez avant tout le monde.',
        new: 'Nouveau',
        copy: 'Télécharger mes données',
        more: 'Afficher plus',
        private: 'Vous seul les voyez d’abord.',
    },
    topic: {
        price: 'Prix',
        product: 'Produit',
        stock: 'Stock',
        delivery: 'Livraison',
        order: 'Commande',
        return: 'Retour',
        payment: 'Paiement',
        appointment: 'Rendez-vous',
        hours: 'Horaires',
        support: 'Assistance',
        other: 'Autre',
    },
    helped: {
        label: 'Question du client',
        yes: 'Réponse donnée',
        partly: 'Réponse partielle',
        no: 'Sans réponse',
        unknown: 'Inconnu',
    },
    tone: {
        label: 'Ton',
        fits: 'Adapté',
        adjust: 'Peut être plus clair',
        unknown: 'Inconnu',
    },
    facts: {
        label: 'Base de connaissances',
        agrees: 'Conforme',
        contradicts: 'En contradiction',
        unknown: 'Inconnu',
        none: 'Il n’y a pas de source à comparer, rien n’est donc dit à ce sujet.',
        sources: 'Source : {titles}',
    },
    answer: 'Votre réponse',
    theirAnswer: 'La réponse',
    suggestion: 'La suggestion d’Ora',
    open: 'Ouvrir la conversation',
    hidden: 'Vous ne pouvez plus voir cette conversation.',
    objection: {
        action: 'Je ne suis pas d’accord',
        title: 'Pourquoi n’êtes-vous pas d’accord ?',
        hint: 'Une personne lit votre raison et cette évaluation, puis décide. Si elle vous donne raison, l’évaluation est supprimée.',
        reason: 'Votre raison',
        send: 'Envoyer',
        sent: 'Envoyé. Une personne décide.',
        waiting: 'Vous n’êtes pas d’accord. Une personne décide.',
        yours: 'Votre raison : {text}',
        kept: 'L’évaluation est maintenue : {note}',
    },
    topics: {
        empty: 'Aucun thème pour le moment',
        emptyHint:
            'Un thème apparaît quand au moins trois conversations des 30 derniers jours ont le même point commun et que les auteurs ont lu leurs évaluations.',
        off: 'Les thèmes sont désactivés. Un propriétaire ou un administrateur peut les activer dans les paramètres.',
        incomplete: 'Une partie de la question reste ouverte',
        contradicts: 'Des réponses contredisent la base de connaissances',
        wording: 'La formulation peut être plus claire',
        count: '{count} conversation|{count} conversations',
        look: 'Regardez ces conversations :',
        privacy:
            'Il s’agit de thèmes. L’auteur des réponses n’est pas indiqué.',
    },
    objections: {
        empty: 'Aucune objection en attente',
        emptyHint:
            'Quand un membre n’est pas d’accord avec une évaluation, vous décidez ici.',
        reason: 'Raison du désaccord',
        accept: 'Donner raison et supprimer l’évaluation',
        refuse: 'Maintenir l’évaluation',
        why: 'Pourquoi l’évaluation est-elle maintenue ?',
        note: 'Votre raison',
        noteHint: 'Le membre la lit.',
        accepted: 'L’évaluation a été supprimée.',
        refused: 'L’évaluation est maintenue. Le membre lira votre raison.',
        pill: 'Contestée',
    },
    settings: {
        enabled: 'Évaluer les réponses de l’équipe',
        enabledHint:
            'Désactivé par défaut. À l’activation, toute l’équipe est informée. Les réponses antérieures ne sont jamais évaluées.',
        managers: 'Montrer les thèmes aux responsables',
        managersHint:
            'Une seconde étape. Les responsables voient des thèmes, pas des personnes, et seulement à partir d’évaluations lues par leurs auteurs. Vaut pour les réponses à venir.',
        legal: 'Évaluer le travail de salariés peut entraîner des obligations légales propres, comme les informer ou consulter leurs représentants. Le texte ci-dessous est un projet.',
        unavailable: 'Messora n’a pas encore ouvert l’évaluation des réponses.',
        region: 'Dans votre région, Messora doit d’abord l’autoriser pour votre entreprise. Écrivez à l’assistance.',
        credits:
            'Les évaluations utilisent des crédits Ora : au plus 10 réponses par personne et 200 par entreprise par jour.',
        confirmOn: 'Activer et informer l’équipe ?',
        confirmManagers:
            'Montrer les thèmes aux responsables et informer l’équipe ?',
        confirm: 'Activer',
        on: 'Activé. L’équipe a été informée.',
        saved: 'Enregistré.',
        legalTitle: 'Demandez un avis juridique avant d’activer',
    },
    about: {
        title: 'Ce qui est évalué, pourquoi et pendant combien de temps',
        purpose: 'Améliorer les réponses aux clients.',
        scope: 'Des réponses écrites, prises une à une, que les membres envoient aux clients après l’activation. Ora (IA) regarde si la question a reçu une réponse, si le ton convient et si la réponse contredit la base de connaissances approuvée.',
        never: 'Notes, étoiles, classements, comparaison de personnes, conclusions sur l’humeur ou la personnalité, avertissements ou sanctions automatiques.',
        private:
            'Uniquement l’auteur de la réponse. Si vous contestez une évaluation, les personnes qui décident voient celle-ci seulement.',
        managers:
            'L’auteur de la réponse d’abord. Ensuite, les responsables voient un résumé par thème, sans noms.',
        keep: 'Conservée {days} jours, puis supprimée. Elle disparaît aussi avec le client, la conversation, votre adhésion ou l’entreprise.',
        rights: 'Vous lisez chaque évaluation en premier, pouvez la contester et télécharger toutes les vôtres. Une personne tranche votre objection.',
        since: 'Activé depuis le {date}.',
        heads: {
            keep: 'Durée',
            purpose: 'Finalité',
            scope: 'Portée',
            never: 'Jamais',
            who: 'Qui la voit',
            rights: 'Vos droits',
        },
    },
};

export default answerReviews;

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
    suggestion: 'Suggestion',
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
        incomplete: '{topic} : une partie de la question reste ouverte',
        contradicts:
            '{topic} : des réponses contredisent la base de connaissances',
        wording: '{topic} : la formulation peut être plus claire',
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
    },
    settings: {
        enabled: 'Évaluer les réponses de l’équipe',
        enabledHint:
            'Désactivé par défaut. À l’activation, toute l’équipe est informée. Les réponses antérieures ne sont jamais évaluées.',
        managers: 'Montrer les thèmes aux responsables',
        managersHint:
            'Une seconde étape. Les responsables voient des thèmes, pas des personnes, et seulement à partir d’évaluations lues par leurs auteurs. Vaut pour les réponses à venir.',
        legal: 'Évaluer le travail de salariés peut entraîner des obligations légales propres, comme les informer ou consulter leurs représentants. Le texte ci-dessous est un projet. Demandez un avis juridique avant d’activer.',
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
    },
    about: {
        title: 'Ce qui est évalué, pourquoi et pendant combien de temps',
        purpose: 'Finalité : améliorer les réponses aux clients.',
        scope: 'Portée : des réponses écrites, prises une à une, que les membres envoient aux clients après l’activation. Ora (IA) regarde si la question a reçu une réponse, si le ton convient et si la réponse contredit la base de connaissances approuvée.',
        never: 'Jamais : notes, étoiles, classements, comparaison de personnes, conclusions sur l’humeur ou la personnalité, avertissements ou sanctions automatiques.',
        private:
            'Qui la voit : uniquement l’auteur de la réponse. Si vous contestez une évaluation, les personnes qui décident voient celle-ci seulement.',
        managers:
            'Qui la voit : l’auteur de la réponse d’abord. Ensuite, les responsables voient un résumé par thème, sans noms.',
        keep: 'Conservée {days} jours, puis supprimée. Elle disparaît aussi avec le client, la conversation, votre adhésion ou l’entreprise.',
        rights: 'Vos droits : vous lisez chaque évaluation en premier, pouvez la contester et télécharger toutes les vôtres. Une personne tranche votre objection.',
        since: 'Activé depuis le {date}.',
    },
    /** The platform admin panel. */
    admin: {
        nav: 'Évaluation des réponses',
        title: 'Évaluation des réponses',
        description:
            'Si les entreprises peuvent faire évaluer par Ora (IA) les réponses de leur équipe aux clients. Désactivé par défaut, ici et dans chaque entreprise.',
        switch: 'Pour toutes les entreprises',
        on: 'Activé',
        off: 'Désactivé',
        hint: 'Activé : une entreprise hors d’Europe peut activer ses propres évaluations. Désactivé : rien n’est évalué et Ora n’est pas sollicitée.',
        legal: 'Demandez d’abord un avis juridique (KVKK, RGPD, règlement européen sur l’IA). Le texte montré aux salariés est un projet.',
        turnOn: 'Activer',
        turnOff: 'Désactiver',
        saved: 'Enregistré.',
        permits: 'Entreprises en Europe avec une autorisation',
        permitsHint:
            'Une entreprise de l’UE, de l’EEE, de Suisse ou du Royaume-Uni a besoin en plus d’une autorisation. Elle se donne sur la page de l’entreprise, sous Paramètres.',
        none: 'Aucune entreprise n’a d’autorisation.',
        tenantHint:
            'Les réglages de l’entreprise et l’autorisation nécessaire en Europe.',
        companyOn: 'Évaluations activées',
        companyOff: 'Évaluations désactivées',
        managers: 'Les responsables voient les thèmes',
        needed: 'Autorisation nécessaire ({country})',
        notNeeded: 'Autorisation non nécessaire ({country})',
        permitted: 'Autorisée',
        give: 'Autoriser',
        end: 'Retirer l’autorisation',
        endHint: 'Les évaluations s’arrêtent aussitôt.',
    },
};

export default answerReviews;

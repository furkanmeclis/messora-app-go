import type { Messages } from '../en';

const autoReplies: Messages['autoReplies'] = {
    notice: {
        title: 'La détection peut se tromper',
        text: 'WhatsApp n’indique pas qu’un message a été envoyé automatiquement ; Messora le déduit d’indices. Un vrai message de client peut être pris pour un message automatique, et un message automatique peut passer inaperçu. L’équipe peut corriger chaque marquage dans la discussion en un clic.',
    },
    scope: {
        label: 'Réglages pour',
        all: 'Tous les numéros',
        own: 'réglages propres',
        shared: 'Ce numéro utilise les réglages communs. Si vous modifiez et enregistrez quelque chose ici, il aura ses propres réglages.',
        overridden:
            'Ce numéro a ses propres réglages ; les changements des réglages communs ne le concernent pas.',
        reset: 'Utiliser les réglages communs',
        resetConfirm:
            'Les réglages propres à ce numéro sont supprimés et les réglages communs s’appliquent.',
        resetDone: 'Le numéro utilise maintenant les réglages communs',
    },
    title: 'Détection des réponses automatiques',
    description:
        'Pour les messages d’accueil et d’absence que l’application WhatsApp Business des clients envoie d’elle-même.',
    saved: 'Réglages des réponses automatiques enregistrés',
    mode: {
        label: 'Que faire',
        off: {
            title: 'Désactivé',
            hint: 'Aucun message n’est marqué.',
        },
        onlyLabel: {
            title: 'Marquer seulement',
            hint: 'La discussion affiche l’étiquette « Réponse automatique » et le client n’est pas compté comme en attente ; rien d’autre ne change.',
        },
        apply: {
            title: 'Marquer et appliquer les effets',
            hint: 'Les effets choisis ci-dessous s’appliquent aussi.',
        },
    },
    detection: {
        title: 'Indices',
        hint: 'Les réponses aux boutons et aux listes, les réactions, les médias et les désinscriptions ne comptent jamais comme automatiques.',
    },
    signals: {
        timing: {
            title: 'Réponse immédiate',
            hint: 'La réponse est arrivée ce nombre de secondes après la remise de notre message.',
        },
        phrase: {
            title: 'Formule typique',
            hint: 'Le message contient une formule de la liste ci-dessous.',
        },
        repeated: {
            title: 'Même texte à nouveau',
            hint: 'La même personne a déjà envoyé le même texte (20 caractères ou plus).',
        },
        not_read: {
            title: 'Notre message n’était pas encore lu',
            hint: 'La réponse est arrivée en moins de deux minutes, avant la lecture de notre message. C’est aussi le cas des personnes ayant désactivé les confirmations de lecture.',
        },
        from: 'De (s)',
        to: 'À (s)',
    },
    sensitivity: {
        title: 'Combien d’indices doivent concorder',
        hint: 'Un petit nombre trouve plus de messages automatiques mais peut aussi marquer de vrais clients. Recommandé : 2.',
        one: 'Avec un seul indice, de vrais messages de clients risquent fort d’être marqués.',
    },
    phrases: {
        title: 'Formules',
        hint: 'Écrivez du texte simple. La casse, les accents et la ponctuation ne comptent pas, et le dernier mot peut se prolonger.',
        add: 'Nouvelle formule',
        addButton: 'Ajouter',
        exists: 'Cette formule est déjà dans la liste.',
        short: 'Écrivez au moins 3 lettres ou chiffres.',
        own: 'Vos formules',
        remove: 'Retirer « {phrase} »',
        removed: 'Retirées : {count}',
        restore: 'Rétablir',
    },
    effects: {
        title: 'Effets',
        hint: 'Le prochain vrai message de la personne compte toujours normalement.',
        unread: {
            title: 'Non compté comme non lu',
            hint: 'Il ne figure pas non plus parmi ceux qui attendent une réponse.',
        },
        notifications: {
            title: 'Pas de notification',
            hint: 'Personne dans l’équipe n’est averti.',
        },
        campaign: {
            title: 'Pas une réponse à la campagne',
            hint: 'Les résultats de la campagne les affichent à part.',
        },
        automation: {
            title: 'L’IA et les automatisations ne répondent pas',
            hint: 'Le message ne lance aucune automatisation.',
        },
        tag: {
            title: 'Ajouter une étiquette au contact',
            hint: 'Choisissez une étiquette ou saisissez-en une nouvelle. Elle sert seulement à informer et à filtrer ; elle ne bloque aucun envoi.',
            noAccess: 'Voir les étiquettes nécessite l’accès aux contacts.',
        },
    },
    ai: {
        title: 'Demander à l’IA en cas de doute',
        enabled: 'Laisser l’IA juger les messages incertains',
        notice: 'Chaque question consomme des crédits IA et les derniers messages de la conversation sont envoyés à votre fournisseur d’IA. Seuls les messages ayant quelques indices, mais pas assez, sont soumis. Si l’IA hésite, ne répond pas ou s’il n’y a plus de crédit, le message est considéré comme réel.',
        limit: 'Limite mensuelle (messages)',
        used: '{count} message soumis ce mois-ci.|{count} messages soumis ce mois-ci.',
        unavailable:
            'L’IA est désactivée dans l’espace de travail ; rien n’est soumis tant qu’elle l’est.',
        settings: 'Réglages de l’IA',
        shared: 'Le réglage de l’IA et sa limite mensuelle sont communs à tous les numéros ; modifiez-les sous « Tous les numéros ».',
    },
    preview: {
        title: 'Aperçu',
        hint: 'Quels messages des 7 derniers jours les réglages de cette page étiquetteraient. Fonctionne sans enregistrer et ne change rien.',
        run: 'Afficher l’aperçu',
        result: '{marked} messages sur {checked} seraient marqués.',
        undecided:
            '{count} message n’a que quelques indices ; l’IA est consultée si elle est activée.|{count} messages n’ont que quelques indices ; l’IA est consultée si elle est activée.',
        truncated:
            'Les messages étant nombreux, seuls les plus récents ont été examinés.',
        stale: 'Les réglages ont changé ; relancez l’aperçu pour un résultat à jour.',
        hidden: 'Voir les textes nécessite l’accès à toutes les conversations.',
        open: 'Ouvrir la conversation',
    },
    recount: {
        title: 'Recompter les campagnes passées',
        hint: 'Sépare les réponses automatiques des réponses aux campagnes des 30 derniers jours. Seules les campagnes dont les heures de remise sont connues changent ; personne n’est averti et aucune automatisation ne démarre.',
        run: 'Recompter',
        confirm:
            'Le nombre de réponses des campagnes peut changer. L’opération ne peut pas être annulée en bloc ; vous pouvez corriger chaque message dans la discussion.',
        needsEffect:
            'Activez d’abord « Pas une réponse à la campagne » et enregistrez.',
        done: '{checked} réponses examinées ; {changed} étaient automatiques et ne comptent plus.',
        unreliable:
            'Laissées telles quelles, faute d’heures de remise : {names}',
        more: 'Il reste des réponses à examiner ; relancez.',
    },
    chat: {
        label: 'Réponse automatique',
        why: 'Pourquoi ce message est marqué',
        reasons: {
            timing: 'Arrivé {count} s après la remise de votre message',
            timingPlain: 'Arrivé juste après la remise de votre message',
            phrase: 'Contient « {phrase} »',
            phrasePlain: 'Contient une formule typique',
            repeated: 'Cette personne a déjà envoyé le même texte',
            not_read: 'Votre message n’avait pas encore été lu',
            ai: 'L’IA l’a jugé automatique',
            agent: 'Un membre de l’équipe l’a indiqué',
            same_text: 'L’équipe a déjà marqué ce même texte de cette personne',
        },
        guess: 'C’est une supposition, elle peut être fausse.',
        settings: 'Réglages des réponses automatiques',
        markReal: 'Vrai message',
        markAutomatic: 'Marquer comme réponse automatique',
        markedReal: 'Corrigé en vrai message',
        markedAutomatic: 'Marqué comme réponse automatique',
    },
    campaign:
        '{count} personne a envoyé une réponse automatique ; elle ne compte pas comme réponse.|{count} personnes ont envoyé une réponse automatique ; elles ne comptent pas comme réponses.',
};
export default autoReplies;

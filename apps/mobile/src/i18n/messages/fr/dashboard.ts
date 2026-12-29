import type { Messages } from '../en';
const dashboard: Messages['dashboard'] = {
    title: 'Vue d’ensemble',
    greeting: {
        morning: 'Bonjour {name}',
        afternoon: 'Bon après-midi {name}',
        evening: 'Bonsoir {name}',
    },
    greetingPlain: {
        morning: 'Bonjour',
        afternoon: 'Bon après-midi',
        evening: 'Bonsoir',
    },
    heading: {
        waiting:
            '{greeting}, {count} chose vous attend|{greeting}, {count} choses vous attendent',
        calm: '{greeting}, rien ne vous attend',
    },
    summary: {
        campaign: '« {name} » en est à {percent} %.',
        aiOnly: 'Ces 7 derniers jours, l’IA a répondu seule à {count} conversation.|Ces 7 derniers jours, l’IA a répondu seule à {count} conversations.',
        waiting: '{name} attend depuis {age}.',
    },
    figures: {
        title: '7 derniers jours',
        compare: 'Par rapport aux 7 jours précédents',
        inbound: 'Messages reçus',
        firstResponse: 'Délai de première réponse',
        readRate: 'Taux de lecture des campagnes',
        aiOnly: 'Traitées par l’IA seule',
        closed: 'Conversations fermées',
        points: '{points} pts',
        faster: '{percent} plus rapide',
        slower: '{percent} plus lent',
        same: 'Inchangé',
    },
    live: {
        connected: 'À jour, en direct',
        connecting: 'Connexion…',
        disconnected: 'Hors ligne, actualisation toutes les quelques secondes',
    },
    unavailable: 'La vue d’ensemble n’a pas pu être chargée',
    nothingToShow:
        'Votre rôle n’a aucune activité à suivre. Demandez à un admin l’accès aux campagnes ou aux conversations.',
    protect: {
        title: 'Protégez votre compte',
        body: 'Activez la vérification en deux étapes : un mot de passe volé ne suffira pas.',
    },
    alerts: {
        failedJobs:
            '{count} tâche en arrière-plan a épuisé ses tentatives.|{count} tâches en arrière-plan ont épuisé leurs tentatives.',
        accountStatus: {
            error: 'Le compte WhatsApp a un problème',
            disabled: 'Le compte WhatsApp est désactivé',
            disconnected: 'WhatsApp est déconnecté',
            active: 'Le compte WhatsApp est actif',
        },
        tokenExpires: 'Le jeton d’accès expire le {date}',
        budget: 'Le budget IA mensuel est épuisé ; les réponses de l’IA sont en pause.',
        accountCheck: 'Vérifiez le compte WhatsApp',
        failedJobsWhere: 'À consulter dans le panneau web',
    },
    campaigns: {
        title: 'Campagnes',
        all: 'Toutes les campagnes',
        progress: '{percent} % · {done} sur {total}',
        rate: '{rate}/s',
        eta: '{time} restant',
        spam: '{count} message bloqué par la limite d’envoi de Meta (131048)|{count} messages bloqués par la limite d’envoi de Meta (131048)',
        pause: 'Pause',
        pausing: 'Mise en pause…',
        paused: 'Campagne mise en pause',
        scheduledFor: 'Démarre {at}',
        status: {
            draft: 'Brouillon',
            scheduled: 'Programmée',
            preparing: 'En préparation',
            running: 'Envoi en cours',
            paused: 'En pause',
            paused_limit: 'En attente de la limite de messagerie',
            completed: 'Terminée',
            cancelled: 'Annulée',
            failed: 'Échec',
        },
        counts: {
            read: 'Lus',
            delivered: 'Distribués',
            sent: 'Envoyés',
            unknown: 'Inconnus',
            failed: 'Échecs',
            skipped: 'Ignorés',
        },
    },
    shortcuts: 'Raccourcis',
    units: { s: 's', m: 'min', h: 'h', d: 'j' },
    showAll: 'Tout afficher ({count})',
    showFewer: 'Afficher moins',
    times: '{count} fois',
    news: 'De Meta, 7 derniers jours',
    attention: {
        title: 'À traiter',
        calm: 'Tout est en ordre',
        calmBody:
            'Les problèmes et les clients en attente s’affichent ici d’eux-mêmes.',
        awaiting:
            '{count} client attend une personne|{count} clients attendent une personne',
        failedRuns:
            '{count} exécution d’automatisation a échoué en 24 heures|{count} exécutions d’automatisation ont échoué en 24 heures',
        unassigned:
            '{count} conversation n’est attribuée à personne|{count} conversations ne sont attribuées à personne',
        longest: 'Le plus ancien attend depuis {age}',
        campaignPaused: 'La campagne « {name} » est en pause',
        campaignsFailed:
            '{count} campagne a échoué aujourd’hui|{count} campagnes ont échoué aujourd’hui',
        setup: 'Terminez la configuration de votre espace',
        setupWhere: 'Poursuivez dans le panneau web',
    },
};
export default dashboard;

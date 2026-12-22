import type { Messages } from '../en';

const overview: Messages['overview'] = {
    title: 'Vue d’ensemble',
    refresh: 'Actualiser',
    live: {
        connected: 'En direct',
        connecting: 'Connexion…',
        disconnected: 'Hors ligne',
        // Raw API values, shown as they are in English.
        kinds: {
            text: 'texte',
            image: 'image',
            video: 'vidéo',
            audio: 'audio',
            document: 'document',
            sticker: 'sticker',
            location: 'position',
            contacts: 'contacts',
            interactive: 'interactif',
            template: 'modèle',
            reaction: 'réaction',
            revoked: 'message supprimé',
            media_placeholder: 'média',
            unsupported: 'message non pris en charge',
        },
    },
    ops: {
        unavailable: 'Vue des opérations indisponible',
        nothingToShow:
            'Votre rôle n’a aucune opération à suivre. Demandez à un admin l’accès aux campagnes ou aux conversations.',
        loadFailed: 'La vue d’ensemble n’a pas pu être actualisée : {message}',
        campaigns: {
            empty: 'Aucune campagne en cours d’envoi, en pause ou programmée.',
            all: 'Toutes les campagnes',
            spam: '{count} erreur de spam/qualité|{count} erreurs de spam/qualité',
            pause: 'Suspendre',
            scheduledFor: 'Début {at}',
            perSecond: '{rate}/s',
        },
    },
    home: {
        greeting: {
            morning: 'Bonjour {name}',
            afternoon: 'Bon après-midi {name}',
            evening: 'Bonsoir {name}',
        },
        heading: {
            waiting:
                '{greeting}, {count} chose vous attend|{greeting}, {count} choses vous attendent',
            calm: '{greeting}, rien ne vous attend',
        },
        list: {
            title: 'Ce qui vous attend',
            emptyTitle: 'Rien ne vous attend pour le moment',
            emptyBody:
                'Ce qui demande votre attention apparaît ici dès que cela arrive.',
            dismiss: 'Masquer',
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
        cards: {
            sending: 'En cours d’envoi',
            news: 'Nouvelles de Meta',
            newsEmpty: 'Aucune nouvelle de Meta ces 7 derniers jours.',
            times: '{count} fois|{count} fois',
            left: 'encore {time}',
        },
        rows: {
            people: '{count} client attend une personne|{count} clients attendent une personne',
            unassigned:
                '{count} conversation n’est attribuée à personne|{count} conversations ne sont attribuées à personne',
            longest: 'Le plus ancien attend depuis {age}',
            accountStatus: {
                error: 'Le compte WhatsApp « {name} » est en erreur',
                disabled: 'Le compte WhatsApp « {name} » est désactivé',
                disconnected: 'Le compte WhatsApp « {name} » est déconnecté',
            },
            tokenExpires: 'Le jeton d’accès de « {name} » expire le {date}',
            accountCheck: 'Vérifiez le compte WhatsApp « {name} »',
            budget: 'Le budget IA mensuel est épuisé ({spent} sur {limit}) ; les réponses de l’IA sont en pause',
            budgetNoLimit:
                'Le budget IA mensuel est épuisé ({spent} dépensés) ; les réponses de l’IA sont en pause',
            campaignPaused: 'La campagne « {name} » est en pause',
            campaignsFailed:
                '{count} campagne a échoué aujourd’hui|{count} campagnes ont échoué aujourd’hui',
            runs: '{count} exécution d’automatisation a échoué ces dernières 24 heures|{count} exécutions d’automatisation ont échoué ces dernières 24 heures',
            jobs: '{count} tâche de fond a épuisé ses tentatives|{count} tâches de fond ont épuisé leurs tentatives',
            mfa: 'Activez la vérification en deux étapes',
            mfaDetail:
                'Ainsi, un mot de passe volé ne suffit pas pour se connecter.',
            setup: 'Terminez la configuration de votre espace',
            sector: 'Suggestions pour votre secteur',
        },
        actions: {
            inbox: 'Ouvrir la boîte',
            assign: 'Attribuer',
            channels: 'Ouvrir les canaux',
            templates: 'Ouvrir les modèles',
            aiUsage: 'Utilisation de l’IA',
            campaign: 'Ouvrir la campagne',
            campaigns: 'Ouvrir les campagnes',
            automations: 'Ouvrir les automatisations',
            jobs: 'Voir les tâches en échec',
            mfa: 'Configurer',
            setup: 'Reprendre la configuration',
            sector: 'Voir les suggestions',
        },
        age: {
            minutes: '{count} minute|{count} minutes',
            hours: '{count} heure|{count} heures',
            days: '{count} jour|{count} jours',
        },
        summary: {
            campaign: '« {name} » en est à {percent} %.',
            aiOnly: 'Ces 7 derniers jours, l’IA a répondu seule à {count} conversation.|Ces 7 derniers jours, l’IA a répondu seule à {count} conversations.',
            waiting: '{name} attend depuis {age}.',
        },
    },
    error: {
        title: 'Cette page n’a pas pu être chargée',
        body: 'Réessayez dans un instant. Si le problème persiste, contactez le support.',
        reference: '(référence {digest})',
    },
};
export default overview;

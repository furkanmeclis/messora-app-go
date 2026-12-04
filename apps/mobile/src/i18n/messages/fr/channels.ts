import type { Messages } from '../en';
const channels: Messages['channels'] = {
    title: 'Numéros',
    refresh: 'Actualiser',
    readOnly:
        'Les numéros et comptes WhatsApp se connectent et se modifient dans le panneau web.',
    empty: 'Aucun numéro WhatsApp n’est encore connecté.',
    other: 'Autres numéros',
    default: 'Par défaut',
    quality: {
        label: 'Qualité',
        GREEN: 'Élevée',
        YELLOW: 'Moyenne',
        RED: 'Faible',
        UNKNOWN: 'Inconnue',
        hint: {
            YELLOW: 'Des clients ont récemment bloqué ou signalé ce numéro. Envoyez des messages moins nombreux et mieux ciblés pour qu’elle ne baisse pas davantage.',
            RED: 'De nombreux clients ont récemment bloqué ou signalé ce numéro. Meta peut empêcher sa limite d’envoi d’augmenter ou le restreindre ; suspendez le marketing quelque temps.',
        },
    },
    limit: 'Limite de messagerie',
    limitValue: '{tier} clients / 24 h',
    unlimited: 'Illimitée',
    unknown: 'Inconnue',
    throughput: 'Débit',
    throughputValue: '{mps} msg/s',
    checked: 'Vérifié {when}',
    account: {
        status: {
            active: 'Actif',
            error: 'Erreur',
            disabled: 'Désactivé',
        },
        method: {
            own_app: 'Propre app Meta',
            tech_provider: 'Via Messora',
        },
        synced: 'Synchronisé {when}',
        never: 'Pas encore synchronisé',
        tokenExpires: 'Le jeton d’accès expire {when}',
        tokenNever: 'Le jeton d’accès n’expire pas',
    },
    meta: {
        says: 'Message de Meta : {text}',
        code: 'Code {code}',
    },
};
export default channels;

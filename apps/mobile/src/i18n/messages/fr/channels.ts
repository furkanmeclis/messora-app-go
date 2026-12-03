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
        waba: 'Compte WhatsApp Business {id}',
    },
};
export default channels;

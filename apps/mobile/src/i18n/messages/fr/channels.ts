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
    limitAssumed:
        'Meta n’a pas encore communiqué la limite de messagerie. D’ici là, les campagnes touchent au maximum {count} personnes par jour.',
    throughput: 'Débit',
    throughputValue: '{mps} msg/s',
    nameStatus: {
        PENDING_REVIEW: 'Nom affiché en cours d’examen',
        DECLINED: 'Nom affiché refusé',
        EXPIRED: 'Nom affiché expiré',
    },
    newNameStatus: {
        PENDING_REVIEW: 'Nouveau nom en cours d’examen',
        DECLINED: 'Nouveau nom refusé',
    },
    nameProblem: {
        pending_review:
            'Meta examine encore le nom affiché du numéro. Tant qu’il n’est pas approuvé, Meta refuse la plupart des messages : attendez pour cette campagne. Le statut se trouve dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
        declined:
            'Meta a refusé le nom affiché du numéro et n’accepte pas ses messages. Modifiez le nom dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
        expired:
            'L’approbation du nom affiché a expiré et Meta n’accepte pas les messages du numéro. Soumettez de nouveau le nom dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
    },
    checked: 'Vérifié {when}',
    account: {
        reconnectOnWeb:
            'Pour le reconnecter, ouvrez le panneau web de Messora sur un ordinateur : Paramètres › Canaux.',
        disconnected: {
            partner_removed:
                'La connexion a été supprimée dans l’application WhatsApp Business ou dans Business Manager.',
            app_uninstalled:
                'L’application Messora a été retirée du compte WhatsApp Business.',
            offboarded:
                'WhatsApp a mis fin à la connexion de ce numéro. Cela peut arriver si l’application WhatsApp Business n’est pas ouverte pendant longtemps ou change de téléphone.',
            token_lost: 'Meta n’accepte plus l’accès du compte.',
        },
        status: {
            active: 'Actif',
            error: 'Erreur',
            disabled: 'Désactivé',
            disconnected: 'Déconnecté',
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

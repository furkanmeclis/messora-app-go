import type { Messages } from '../en';

const insights: Messages['insights'] = {
    tabs: { insights: 'Statistiques', definition: 'Définition' },
    kpi: {
        contacts: 'Contacts',
        newThisMonth: '+{count} en 30 jours',
        active: 'Actifs (30 jours)',
        active7: '{count} cette semaine',
        delivery: 'Taux de distribution',
        readRate: 'Taux de lecture',
        replyRate: 'Taux de réponse',
        ofSent: 'sur {count} envoyés',
        ofDelivered: 'sur {count} distribués',
        ofMessaged: '{count} contacts sur {total}',
        marketing: 'Peuvent recevoir du marketing',
        refused: '{count} ont refusé le marketing',
    },
    activity: {
        title: 'Activité',
        description:
            'Messages échangés avec ces contacts au cours des 30 derniers jours.',
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        inbound: 'Reçus',
    },
    funnel: {
        title: 'Entonnoir des messages',
        description:
            'Les 90 derniers jours, tous les messages envoyés à ces contacts.',
        sent: 'Envoyés',
        delivered: 'Distribués',
        read: 'Lus',
        replied: 'Ont répondu (contacts)',
        failed: '{count} en échec',
        fromCampaigns: '{count} issus de campagnes',
    },
    campaigns: {
        title: 'Campagnes qui les ont atteints',
        description:
            'Toutes les campagnes ayant envoyé un message à au moins un de ces contacts, mesurées uniquement sur ces contacts.',
        empty: 'Aucune campagne n’a encore atteint ces contacts.',
        name: 'Campagne',
        reach: 'Atteints',
        reachOf: '{reached} sur {total}',
        delivered: 'Distribués',
        read: 'Lus',
        replied: 'Ont répondu',
        failed: 'En échec',
        optOuts: 'Désinscriptions ensuite',
        started: 'Lancée le',
        targeted: 'Ciblée',
        targetedHint: 'Envoyée à cette audience',
        indirect: 'Chevauchement',
        indirectHint:
            'Envoyée à une autre audience qui inclut certains de ces contacts',
        compare: 'Taux de lecture par campagne',
    },
    engaged: {
        title: 'Les plus engagés',
        description:
            'Ceux qui ont le plus écrit au cours des 30 derniers jours.',
        empty: 'Personne n’a écrit au cours des 30 derniers jours.',
        messages: '1 message|{count} messages',
    },
    group: {
        notFound: 'Groupe introuvable',
        back: 'Retour aux groupes',
        summary: '1 membre|{count} membres',
    },
    tag: {
        notFound: 'Étiquette introuvable',
        back: 'Retour aux étiquettes',
        summary: '1 contact étiqueté|{count} contacts étiquetés',
    },
    viewContacts: 'Voir les contacts',
    noAccess:
        'Les statistiques nécessitent l’autorisation de lire les campagnes.',
};

export default insights;

import type { Messages } from '../en';

const acquisition: Messages['acquisition'] = {
    nav: 'Acquisition',
    title: 'Acquisition',
    description:
        'D’où viennent les nouvelles entreprises : le premier point de contact marketing de chaque inscription, la confirmation de l’e-mail et le passage à l’offre payante.',
    from: 'Du',
    to: 'Au',
    export: 'Exporter en CSV',
    truncated:
        'Seules les {count} inscriptions les plus récentes sont affichées. Choisissez une période plus courte.',
    cards: {
        signups: 'Inscriptions',
        verified: 'E-mail confirmé',
        paying: 'Payantes',
        conversion: 'Conversion en payant',
        ofSignups: '{value} des inscriptions',
    },
    bySource: 'Par source',
    byMedium: 'Par support',
    byCampaign: 'Par campagne',
    bucket: {
        key: 'Nom',
        signups: 'Inscriptions',
        paying: 'Payantes',
        rate: 'Taux',
    },
    columns: {
        date: 'Date',
        company: 'Entreprise',
        source: 'Source',
        medium: 'Support',
        campaign: 'Campagne',
        landing: 'Page d’arrivée',
        lastTouch: 'Dernier contact',
        plan: 'Forfait',
        status: 'Statut',
        verified: 'E-mail',
        paying: 'Payante',
    },
    yes: 'Oui',
    no: 'Non',
    verifiedYes: 'Confirmé',
    verifiedNo: 'En attente',
    admin: 'Ouverte par un admin',
    direct: 'Direct',
    none: 'Aucun',
    empty: 'Aucune entreprise n’a été ouverte sur cette période.',
    invalidRange:
        'La date de début ne doit pas être postérieure à la date de fin, et la période ne peut dépasser deux ans. La période par défaut est affichée.',
};

export default acquisition;

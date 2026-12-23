import type { Messages } from '../en';

/** The dashboards of the platform admin panel: home and revenue. */
const dashboard: Messages['dashboard'] = {
    period: {
        label: 'Période',
        custom: 'Choisir les jours',
        compare: 'Comparer à la période précédente',
        before: 'Avant : {range}',
        presets: {
            today: 'Aujourd’hui',
            '7d': '7 derniers jours',
            '30d': '30 derniers jours',
            '90d': '90 derniers jours',
            month: 'Ce mois-ci',
            'last-month': 'Mois dernier',
            year: 'Cette année',
        },
    },
    before: 'Avant : {value}',
    noBefore: 'Aucun avant',
    failed: 'Ces chiffres n’ont pas pu être lus. Rechargez la page pour réessayer.',
    more: '{count} de plus',
    total: 'Total',
    companies: 'entreprises',
    noCompanies: 'Aucune entreprise pour le moment',
    trend: {
        title: 'Évolution',
        now: 'Cette période',
        before: 'Période précédente',
        weekly: 'Chaque point représente sept jours.',
    },
    currency: { USD: 'USD', TRY: 'TRY' },
    revenueIn: {
        USD: 'Encaissements (USD)',
        TRY: 'Encaissements (TRY)',
    },
    refundedIn: {
        USD: 'Remboursements carte (USD)',
        TRY: 'Remboursements carte (TRY)',
    },
    topMessages: 'Entreprises avec le plus de messages',
    topPayers: 'Entreprises ayant le plus payé',
    revenueTrend: 'Évolution des encaissements',
    kinds: 'Objet des paiements',
    payments: 'Paiements',
    paymentCount: '{count} paiement|{count} paiements',
    fromCompanies: 'De {count} entreprise|De {count} entreprises',
    sources: {
        title: 'Moyen de paiement',
        card: 'Carte',
        transfer: 'Virement',
    },
    now: {
        title: 'Situation actuelle',
        hint: 'Ces chiffres ne dépendent pas de la période choisie.',
    },
};

export default dashboard;

/** The dashboards of the platform admin panel: home and revenue. */
const dashboard = {
    period: {
        label: 'Period',
        custom: 'Choose the days',
        compare: 'Compare with the previous period',
        before: 'Before: {range}',
        presets: {
            today: 'Today',
            '7d': 'Last 7 days',
            '30d': 'Last 30 days',
            '90d': 'Last 90 days',
            month: 'This month',
            'last-month': 'Last month',
            year: 'This year',
        },
    },
    before: 'Before: {value}',
    noBefore: 'None before',
    failed: 'These figures could not be read. Reload the page to try again.',
    more: '{count} more',
    total: 'Total',
    companies: 'companies',
    noCompanies: 'No companies yet',
    trend: {
        title: 'Trend',
        now: 'This period',
        before: 'Previous period',
        weekly: 'Each point is seven days.',
    },
    currency: { USD: 'USD', TRY: 'TRY' },
    revenueIn: {
        USD: 'Money received (USD)',
        TRY: 'Money received (TRY)',
    },
    refundedIn: {
        USD: 'Card refunds (USD)',
        TRY: 'Card refunds (TRY)',
    },
    topMessages: 'Companies with the most messages',
    topPayers: 'Companies that paid the most',
    revenueTrend: 'Money received over time',
    kinds: 'What was paid for',
    payments: 'Payments',
    paymentCount: '{count} payment|{count} payments',
    fromCompanies: 'From {count} company|From {count} companies',
    sources: {
        title: 'How it was paid',
        card: 'Card',
        transfer: 'Bank transfer',
    },
    now: {
        title: 'As of now',
        hint: 'These figures do not depend on the chosen period.',
    },
};

export default dashboard;

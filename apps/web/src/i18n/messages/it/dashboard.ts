import type { Messages } from '../en';

/** The dashboards of the platform admin panel: home and revenue. */
const dashboard: Messages['dashboard'] = {
    period: {
        label: 'Periodo',
        custom: 'Scegliere i giorni',
        compare: 'Confronta con il periodo precedente',
        before: 'Prima: {range}',
        presets: {
            today: 'Oggi',
            '7d': 'Ultimi 7 giorni',
            '30d': 'Ultimi 30 giorni',
            '90d': 'Ultimi 90 giorni',
            month: 'Questo mese',
            'last-month': 'Mese scorso',
            year: 'Quest’anno',
        },
    },
    before: 'Prima: {value}',
    noBefore: 'Prima nessuno',
    failed: 'Impossibile leggere questi dati. Ricarichi la pagina per riprovare.',
    more: 'Altri {count}',
    total: 'Totale',
    companies: 'aziende',
    noCompanies: 'Ancora nessuna azienda',
    trend: {
        title: 'Andamento',
        now: 'Questo periodo',
        before: 'Periodo precedente',
        weekly: 'Ogni punto corrisponde a sette giorni.',
    },
    currency: { USD: 'USD', TRY: 'TRY' },
    revenueIn: {
        USD: 'Incassi (USD)',
        TRY: 'Incassi (TRY)',
    },
    refundedIn: {
        USD: 'Rimborsi su carta (USD)',
        TRY: 'Rimborsi su carta (TRY)',
    },
    topMessages: 'Aziende con più messaggi',
    topPayers: 'Aziende che hanno pagato di più',
    revenueTrend: 'Andamento degli incassi',
    kinds: 'Per cosa si è pagato',
    payments: 'Pagamenti',
    paymentCount: '{count} pagamento|{count} pagamenti',
    fromCompanies: 'Da {count} azienda|Da {count} aziende',
    sources: {
        title: 'Come si è pagato',
        card: 'Carta',
        transfer: 'Bonifico',
    },
    now: {
        title: 'Situazione attuale',
        hint: 'Questi dati non dipendono dal periodo scelto.',
    },
};

export default dashboard;

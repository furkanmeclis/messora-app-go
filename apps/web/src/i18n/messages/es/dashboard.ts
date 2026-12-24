import type { Messages } from '../en';

/** The dashboards of the platform admin panel: home and revenue. */
const dashboard: Messages['dashboard'] = {
    period: {
        label: 'Período',
        custom: 'Elegir los días',
        compare: 'Comparar con el período anterior',
        before: 'Antes: {range}',
        presets: {
            today: 'Hoy',
            '7d': 'Últimos 7 días',
            '30d': 'Últimos 30 días',
            '90d': 'Últimos 90 días',
            month: 'Este mes',
            'last-month': 'Mes pasado',
            year: 'Este año',
        },
    },
    before: 'Antes: {value}',
    noBefore: 'Antes, ninguno',
    failed: 'No se pudieron leer estas cifras. Recargue la página para volver a intentarlo.',
    more: '{count} más',
    total: 'Total',
    companies: 'empresas',
    noCompanies: 'Aún no hay empresas',
    trend: {
        title: 'Evolución',
        now: 'Este período',
        before: 'Período anterior',
        weekly: 'Cada punto son siete días.',
    },
    currency: { USD: 'USD', TRY: 'TRY' },
    revenueIn: {
        USD: 'Cobros (USD)',
        TRY: 'Cobros (TRY)',
    },
    refundedIn: {
        USD: 'Reembolsos a tarjeta (USD)',
        TRY: 'Reembolsos a tarjeta (TRY)',
    },
    topMessages: 'Empresas con más mensajes',
    topPayers: 'Empresas que más pagaron',
    revenueTrend: 'Evolución de los cobros',
    kinds: 'Conceptos pagados',
    payments: 'Pagos',
    paymentCount: '{count} pago|{count} pagos',
    fromCompanies: 'De {count} empresa|De {count} empresas',
    sources: {
        title: 'Cómo se pagó',
        card: 'Tarjeta',
        transfer: 'Transferencia',
    },
    now: {
        title: 'Situación actual',
        hint: 'Estas cifras no dependen del período elegido.',
    },
};

export default dashboard;

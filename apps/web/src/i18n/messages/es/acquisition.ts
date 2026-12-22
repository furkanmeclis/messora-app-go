import type { Messages } from '../en';

const acquisition: Messages['acquisition'] = {
    nav: 'Captación',
    title: 'Captación',
    description:
        'De dónde vienen las nuevas empresas: el primer contacto de marketing de cada registro, la confirmación del correo electrónico y la conversión a cliente de pago.',
    from: 'Desde',
    to: 'Hasta',
    export: 'Exportar CSV',
    truncated:
        'Solo se muestran los {count} registros más recientes. Elija un intervalo más corto.',
    cards: {
        signups: 'Registros',
        verified: 'Correo confirmado',
        paying: 'De pago',
        conversion: 'Conversión a pago',
        ofSignups: '{value} de los registros',
    },
    bySource: 'Por fuente',
    byMedium: 'Por medio',
    byCampaign: 'Por campaña',
    bucket: {
        key: 'Nombre',
        signups: 'Registros',
        paying: 'De pago',
        rate: 'Tasa',
    },
    columns: {
        date: 'Fecha',
        company: 'Empresa',
        source: 'Fuente',
        medium: 'Medio',
        campaign: 'Campaña',
        landing: 'Página de destino',
        lastTouch: 'Último contacto',
        plan: 'Plan',
        status: 'Estado',
        verified: 'Correo',
        paying: 'De pago',
    },
    yes: 'Sí',
    no: 'No',
    verifiedYes: 'Confirmado',
    verifiedNo: 'Pendiente',
    admin: 'Abierta por un administrador',
    direct: 'Directo',
    none: 'Ninguno',
    empty: 'No se abrió ninguna empresa en este intervalo.',
    invalidRange:
        'La fecha de inicio no puede ser posterior a la de fin y el periodo puede ser de dos años como máximo. Se muestra el periodo predeterminado.',
};

export default acquisition;

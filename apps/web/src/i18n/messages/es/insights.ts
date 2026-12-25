import type { Messages } from '../en';

const insights: Messages['insights'] = {
    tabs: { insights: 'Análisis', definition: 'Definición' },
    kpi: {
        contacts: 'Contactos',
        newThisMonth: '+{count} en 30 días',
        active: 'Activos (30 días)',
        active7: '{count} esta semana',
        delivery: 'Tasa de entrega',
        readRate: 'Tasa de lectura',
        replyRate: 'Tasa de respuesta',
        ofSent: 'de {count} enviados',
        ofDelivered: 'de {count} entregados',
        ofMessaged: '{count} de {total} contactos',
        marketing: 'Pueden recibir marketing',
        refused: '{count} han rechazado el marketing',
    },
    activity: {
        title: 'Actividad',
        description: 'Mensajes con estos contactos en los últimos 30 días.',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        inbound: 'Recibidos',
    },
    funnel: {
        title: 'Embudo de mensajes',
        description:
            'Los últimos 90 días, todos los mensajes a estos contactos.',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        replied: 'Respondieron (contactos)',
        failed: '{count} fallidos',
        fromCampaigns: '{count} de campañas',
    },
    campaigns: {
        title: 'Campañas que los alcanzaron',
        description:
            'Todas las campañas que enviaron mensajes a al menos uno de estos contactos, medidas solo sobre estos contactos.',
        empty: 'Ninguna campaña ha alcanzado aún a estos contactos.',
        name: 'Campaña',
        reach: 'Alcanzados',
        reachOf: '{reached} de {total}',
        delivered: 'Entregados',
        read: 'Leídos',
        replied: 'Respondieron',
        failed: 'Fallidos',
        optOuts: 'Bajas posteriores',
        started: 'Inicio',
        targeted: 'Dirigida',
        targetedHint: 'Enviada a esta audiencia',
        indirect: 'Coincidencia',
        indirectHint:
            'Enviada a otra audiencia que incluye algunos de estos contactos',
        compare: 'Tasa de lectura por campaña',
    },
    engaged: {
        title: 'Más activos',
        description: 'Quién escribió más en los últimos 30 días.',
        empty: 'Nadie escribió en los últimos 30 días.',
        messages: '1 mensaje|{count} mensajes',
    },
    group: {
        notFound: 'Grupo no encontrado',
        back: 'Volver a los grupos',
        summary: '1 miembro|{count} miembros',
    },
    tag: {
        notFound: 'Etiqueta no encontrada',
        back: 'Volver a las etiquetas',
        summary: '1 contacto etiquetado|{count} contactos etiquetados',
    },
    viewContacts: 'Ver contactos',
    noAccess: 'Para ver los análisis se necesita permiso para leer campañas.',
};

export default insights;

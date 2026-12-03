import type { Messages } from '../en';

const guide: Messages['guide'] = {
    sectors: {
        ecommerce: 'Comercio electrónico',
        retail: 'Comercio minorista',
        health: 'Salud y clínicas',
        education: 'Educación',
        travel: 'Viajes y hoteles',
        realestate: 'Inmobiliaria',
        services: 'Empresas de servicios',
        other: 'Otro',
    },
    choose: 'Su sector',
    chooseHint:
        'Le sugerimos plantillas, automatizaciones y consejos para él. Puede cambiarlo más adelante.',
    title: 'Sugerencias para su sector',
    description:
        'Puntos de partida listos para usar: mensajes de plantilla de ejemplo, automatizaciones preparadas para su sector y consejos rápidos.',
    dashboardCard: 'Sugerencias para su sector',
    dashboardCardBody:
        'Plantillas de ejemplo, automatizaciones y consejos elegidos para {sector}.',
    dashboardCardNone:
        'Elija su sector para obtener plantillas de ejemplo, automatizaciones y consejos.',
    open: 'Ver sugerencias',
    templates: 'Mensajes de plantilla de ejemplo',
    templatesHint:
        'Se guardan como borradores: revíselos en el editor de plantillas y después envíelos a Meta para su aprobación.',
    automations: 'Automatizaciones recomendadas',
    automationsHint:
        'Se instalan desactivadas, con el texto inicial de su sector. Revíselas y actívelas cuando estén listas.',
    tips: 'Consejos rápidos',
    selectAll: 'Seleccionar todo',
    selected: '{count} seleccionados',
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilidad',
    },
    requiresAi: 'Requiere IA',
    create: 'Crear estos',
    creating: 'Creando…',
    created:
        'Se han creado {templates} borradores de plantilla y {automations} automatizaciones.',
    partial: 'No se han podido crear algunos elementos: {errors}',
    needsWhatsApp:
        'Conecte primero WhatsApp: la selección se guarda y podrá crearse cuando haya un número conectado.',
    queued: 'Guardado. Podrá crearlos después de conectar WhatsApp.',
    saveSelection: 'Guardar selección',
    connectWhatsApp: 'Conectar WhatsApp',
    learnMore: 'Más sobre este sector',
    openTemplates: 'Abrir borradores de plantilla',
    openAutomations: 'Abrir automatizaciones',
    noPermission: 'Su rol no puede crear plantillas ni automatizaciones.',
    pickSector: 'Cambiar sector',
    none: 'Todavía no hay sugerencias para este sector.',
    drafts: {
        title: 'Borradores de plantilla',
        hint: 'Aún no se han enviado a Meta. Abra uno en el editor, revíselo y envíelo para su aprobación.',
        open: 'Abrir en el editor',
        remove: 'Eliminar borrador',
        removed: 'Borrador eliminado.',
        noAccount: 'Conecte una cuenta de WhatsApp para enviar borradores.',
    },
};
export default guide;

import type { Messages } from '../en';

const guide: Messages['guide'] = {
    sectors: {
        ecommerce: 'E-commerce',
        retail: 'Vendita al dettaglio',
        health: 'Sanità e cliniche',
        education: 'Istruzione',
        travel: 'Viaggi e hotel',
        realestate: 'Immobiliare',
        services: 'Aziende di servizi',
        other: 'Altro',
    },
    choose: 'Il Suo settore',
    chooseHint:
        'Suggeriamo modelli, automazioni e consigli adatti. Potrà cambiarlo in seguito.',
    title: 'Suggerimenti per il Suo settore',
    description:
        'Punti di partenza pronti: esempi di messaggi modello, automazioni configurate per il Suo settore e consigli rapidi.',
    dashboardCard: 'Suggerimenti per il Suo settore',
    dashboardCardBody:
        'Esempi di modelli, automazioni e consigli scelti per {sector}.',
    dashboardCardNone:
        'Scelga il Suo settore per ricevere esempi di modelli, automazioni e consigli.',
    open: 'Vedi suggerimenti',
    templates: 'Esempi di messaggi modello',
    templatesHint:
        'Salvati come bozze: li controlli nell’editor dei modelli, poi li invii a Meta per l’approvazione.',
    automations: 'Automazioni consigliate',
    automationsHint:
        'Installate disattivate, con il testo iniziale del Suo settore. Le controlli e le attivi quando è pronto.',
    tips: 'Consigli rapidi',
    selectAll: 'Seleziona tutto',
    selected: '{count} selezionati',
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utility',
    },
    requiresAi: 'Richiede IA',
    create: 'Crea questi',
    creating: 'Creazione…',
    created: 'Create {templates} bozze di modelli e {automations} automazioni.',
    partial: 'Alcuni elementi non sono stati creati: {errors}',
    needsWhatsApp:
        'Colleghi prima WhatsApp: la selezione viene salvata e potrà essere creata dopo aver collegato un numero.',
    queued: 'Salvato. Potrà crearli dopo aver collegato WhatsApp.',
    saveSelection: 'Salva selezione',
    connectWhatsApp: 'Collega WhatsApp',
    learnMore: 'Di più su questo settore',
    openTemplates: 'Apri le bozze dei modelli',
    openAutomations: 'Apri le automazioni',
    noPermission: 'Il Suo ruolo non può creare modelli o automazioni.',
    pickSector: 'Cambia settore',
    none: 'Ancora nessun suggerimento per questo settore.',
    drafts: {
        title: 'Bozze di modelli',
        hint: 'Non ancora inviate a Meta. Ne apra una nell’editor, la controlli e la invii per l’approvazione.',
        open: 'Apri nell’editor',
        remove: 'Elimina bozza',
        removed: 'Bozza eliminata.',
        noAccount: 'Colleghi un account WhatsApp per inviare le bozze.',
    },
};
export default guide;

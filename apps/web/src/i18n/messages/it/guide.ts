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
    sectorHints: {
        services: 'Parrucchieri, estetica, riparazioni…',
    },
    choose: 'Il Suo settore',
    chooseHint:
        'Suggeriamo modelli, automazioni e consigli adatti. Potrà cambiarlo in seguito.',
    title: 'Suggerimenti per il Suo settore',
    description:
        'Punti di partenza pronti: esempi di messaggi modello, automazioni configurate per il Suo settore e consigli rapidi.',
    templates: 'Esempi di messaggi modello',
    templatesHint:
        'Salvati come bozze: li controlli nell’editor dei modelli, poi li invii a Meta per l’approvazione.',
    automations: 'Automazioni consigliate',
    automationsHint:
        'Automazioni pronte dal Market: ne apra una e la installi lì accettando la sua informativa sulla privacy. Si installano disattivate; le controlli e le attivi quando è pronto.',
    tips: 'Consigli rapidi',
    selectAll: 'Seleziona tutto',
    selected: '{count} selezionati',
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilità',
    },
    requiresAi: 'Richiede Ora',
    create: 'Crea questi',
    creating: 'Creazione…',
    submitted:
        '{count} modello inviato a Meta per l’approvazione. Di solito bastano pochi minuti.|{count} modelli inviati a Meta per l’approvazione. Di solito bastano pochi minuti.',
    created: 'Create {templates} bozze di modelli.',
    partial: 'Alcuni elementi non sono stati creati: {errors}',
    needsWhatsApp:
        'Colleghi prima WhatsApp: la selezione viene salvata e potrà essere creata dopo aver collegato un numero.',
    queued: 'Salvato. Potrà crearli dopo aver collegato WhatsApp.',
    saveSelection: 'Salva selezione',
    connectWhatsApp: 'Collega WhatsApp',
    learnMore: 'Di più su questo settore',
    openTemplates: 'Apri le bozze dei modelli',
    noPermission: 'Il Suo ruolo non può creare modelli.',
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

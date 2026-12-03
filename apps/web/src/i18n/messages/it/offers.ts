import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Offerte',
    description:
        'Offerte a tempo limitato promosse dalle Sue campagne. I modelli di offerta a tempo limitato mostrano su WhatsApp il conto alla rovescia fino alla scadenza.',
    nav: {
        label: 'Modelli e offerte',
        templates: 'Modelli',
        offers: 'Offerte',
    },
    new: 'Nuova offerta',
    edit: 'Modifica offerta',
    create: 'Crea offerta',
    dialogHint:
        'Le campagne collegate all’offerta ne riprendono scadenza, coupon e immagine; si fermano quando l’offerta termina.',
    status: 'Stato',
    statuses: {
        draft: 'Bozza',
        scheduled: 'Programmata',
        active: 'Attiva',
        expired: 'Terminata',
    },
    fields: {
        title: 'Titolo',
        discount: 'Sconto',
        discountPlaceholder: '25% di sconto',
        coupon: 'Codice coupon',
        starts: 'Inizio',
        ends: 'Fine',
        product: 'Prodotto o servizio',
        description: 'Descrizione',
        image: 'Immagine (https)',
        cta: 'Pagina dell’offerta',
        template: 'Modello',
    },
    noTemplate: 'Nessun modello',
    ltoTag: 'conto alla rovescia',
    publish: 'Pubblica (attiva tra inizio e fine)',
    preview: 'Anteprima',
    ltoNote:
        'Modello di offerta a tempo limitato: WhatsApp mostra il conto alla rovescia fino alla scadenza e il coupon. WhatsApp Web e desktop indicano che l’offerta lì non è supportata.',
    fallbackNote:
        'Solo i modelli di offerta a tempo limitato mostrano il conto alla rovescia di WhatsApp. Con un normale modello di marketing, l’immagine dell’offerta riempie un’intestazione immagine vuota e i segnaposto {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} e {{offer_url}} completano il resto.',
    empty: 'Ancora nessuna offerta',
    emptyHint:
        'Crei un’offerta e la colleghi a una campagna: alla scadenza dell’offerta la campagna si ferma.',
    editLabel: 'Modifica {title}',
    endLabel: 'Termina {title} ora',
    deleteLabel: 'Elimina {title}',
    deleteTitle: 'Eliminare {title}?',
    deleteBody:
        'Le campagne che la usavano mantengono i propri valori; non viene inviato nulla di nuovo.',
    created: 'Offerta creata.',
    saved: 'Offerta salvata.',
    ended: 'Offerta terminata; le campagne che la usano sono in pausa.',
    deleted: 'Offerta eliminata.',
    campaign: {
        label: 'Offerta',
        none: 'Nessuna offerta',
        hint: 'Le offerte collegate impostano la fine del conto alla rovescia, il coupon e l’immagine e mettono in pausa la campagna alla scadenza.',
        ended: 'Questa offerta è terminata; la campagna non può partire con essa.',
    },
};
export default offers;

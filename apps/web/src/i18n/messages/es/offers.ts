import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Ofertas',
    description:
        'Ofertas por tiempo limitado que promocionan sus campañas. Las plantillas de oferta por tiempo limitado muestran en WhatsApp una cuenta atrás hasta el final.',
    nav: {
        label: 'Plantillas y ofertas',
        templates: 'Plantillas',
        offers: 'Ofertas',
    },
    new: 'Nueva oferta',
    edit: 'Editar oferta',
    create: 'Crear oferta',
    dialogHint:
        'Las campañas vinculadas a la oferta toman su fecha de fin, su cupón y su imagen; se detienen cuando termina.',
    status: 'Estado',
    statuses: {
        draft: 'Borrador',
        scheduled: 'Programada',
        active: 'Activa',
        expired: 'Finalizada',
    },
    fields: {
        title: 'Título',
        discount: 'Descuento',
        discountPlaceholder: '25 % de descuento',
        coupon: 'Código de cupón',
        starts: 'Empieza',
        ends: 'Termina',
        product: 'Producto o servicio',
        description: 'Descripción',
        image: 'Imagen (https)',
        cta: 'Página de la oferta',
        template: 'Plantilla',
    },
    noTemplate: 'Sin plantilla',
    ltoTag: 'cuenta atrás',
    publish: 'Publicar (activa entre el inicio y el fin)',
    preview: 'Vista previa',
    ltoNote:
        'Plantilla de oferta por tiempo limitado: WhatsApp muestra la cuenta atrás hasta el final y el cupón. WhatsApp Web y la aplicación de escritorio indican que la oferta no es compatible allí.',
    fallbackNote:
        'Solo las plantillas de oferta por tiempo limitado muestran la cuenta atrás de WhatsApp. Con una plantilla de marketing normal, la imagen de la oferta rellena un encabezado de imagen vacío y los marcadores {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} y {{offer_url}} aportan el resto.',
    empty: 'Todavía no hay ofertas',
    emptyHint:
        'Cree una oferta y vincúlela a una campaña: la oferta detiene la campaña cuando termina.',
    editLabel: 'Editar {title}',
    endLabel: 'Finalizar {title} ahora',
    deleteLabel: 'Eliminar {title}',
    deleteTitle: '¿Eliminar {title}?',
    deleteBody:
        'Las campañas que la usaron conservan sus propios valores; no se vuelve a enviar nada.',
    created: 'Oferta creada.',
    saved: 'Oferta guardada.',
    ended: 'Oferta finalizada; las campañas que la usan están en pausa.',
    deleted: 'Oferta eliminada.',
    campaign: {
        label: 'Oferta',
        none: 'Sin oferta',
        hint: 'Las ofertas vinculadas rellenan el fin de la cuenta atrás, el cupón y la imagen, y pausan la campaña cuando terminan.',
        ended: 'Esta oferta ha finalizado; la campaña no puede empezar con ella.',
    },
};
export default offers;

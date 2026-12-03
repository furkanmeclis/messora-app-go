import type { Messages } from '../en';

const offers: Messages['offers'] = {
    title: 'Ofertas',
    description:
        'Ofertas por tiempo limitado que promocionan sus campañas. Las plantillas de oferta por tiempo limitado muestran una cuenta atrás en WhatsApp.',
    new: 'Nueva oferta',
    edit: 'Editar oferta',
    create: 'Crear oferta',
    save: 'Guardar oferta',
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
        couponHint:
            'Máximo 15 caracteres en plantillas de oferta por tiempo limitado.',
        starts: 'Empieza',
        ends: 'Termina',
        product: 'Producto o servicio',
        description: 'Descripción',
        image: 'Imagen',
        imageUrl: 'Dirección de la imagen (https)',
        cta: 'Página de la oferta',
        template: 'Plantilla',
    },
    chooseImage: 'Elegir de la biblioteca',
    removeImage: 'Quitar imagen',
    libraryImage: 'Imagen de la biblioteca',
    noTemplate: 'Sin plantilla',
    chooseTemplate: 'Elija una plantilla',
    publish: 'Publicar (activa entre el inicio y el fin)',
    dialogHint:
        'Las campañas vinculadas a la oferta toman su fin, cupón e imagen; se detienen cuando termina.',
    fallbackNote:
        'Solo las plantillas de oferta por tiempo limitado muestran la cuenta atrás de WhatsApp. Con una plantilla de marketing normal, la imagen de la oferta rellena un encabezado de imagen vacío.',
    stepper: {
        minusDay: '1 día antes',
        plusDay: '1 día después',
        minusHour: '1 hora antes',
        plusHour: '1 hora después',
    },
    problems: {
        title: 'Dé un título a la oferta.',
        ends: 'El fin debe ser posterior al inicio.',
    },
    empty: 'Aún no hay ofertas',
    searchPlaceholder: 'Título o descuento',
    statusFilter: 'Estado',
    allStatuses: 'Todas',
    noResults: 'No hay ofertas que coincidan',
    details: 'Detalles',
    manage: 'Gestionar',
    emptyHint:
        'Cree una oferta, vincúlela a una campaña y la campaña se detendrá cuando la oferta termine.',
    selectTitle: 'Seleccione una oferta para verla.',
    period: '{start} – {end}',
    created: 'Oferta creada.',
    saved: 'Oferta guardada.',
    end: 'Finalizar ahora',
    endTitle: '¿Finalizar {title} ahora?',
    endBody: 'Las campañas que la usan se pausarán.',
    ended: 'Oferta finalizada; las campañas que la usan están en pausa.',
    delete: 'Eliminar',
    deleteTitle: '¿Eliminar {title}?',
    deleteBody:
        'Las campañas que la usaron conservan sus propios valores; no se vuelve a enviar nada.',
    deleted: 'Oferta eliminada.',
    send: {
        action: 'Enviar en una conversación',
        title: 'Enviar {title}',
        searchLabel: 'Buscar conversaciones',
        searchPlaceholder: 'Nombre o teléfono',
        hint: 'Conversaciones abiertas. Dentro de la ventana de 24 horas, la oferta se envía como mensaje; si no, la conversación se abre con su plantilla.',
        windowOpen: 'Ventana abierta',
        windowClosed: 'Ventana cerrada',
        sent: 'Oferta enviada a {name}.',
        noTemplate:
            'La ventana está cerrada y la oferta no tiene plantilla. Vincule una plantilla para enviarla.',
        openTemplate:
            'La ventana está cerrada: envíe allí la plantilla de la oferta.',
        empty: 'No hay conversaciones abiertas',
        notActive: 'Solo se pueden enviar ofertas activas.',
    },
};
export default offers;

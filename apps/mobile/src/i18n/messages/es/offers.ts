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
    approval: {
        label: 'Aprobación de Meta',
        approved: 'Aprobada',
        pending: 'En revisión',
        rejected: 'Rechazada',
        paused: 'En pausa',
        none: 'Sin plantilla',
    },
    startCampaign: 'Iniciar una campaña',
    startCampaignLabel: 'Iniciar una campaña con {title}',
    guide: {
        title: 'Nueva oferta',
        offer: 'La oferta',
        offerHint:
            'Lo que ven los clientes sobre la cuenta atrás, y hasta cuándo.',
        headline: 'Título de la oferta',
        headlineHint:
            'En negrita sobre la cuenta atrás, p. ej. «Rebajas de invierno» o «-25 % hoy».',
        ends: 'Termina',
        endsHint:
            'WhatsApp cuenta atrás hasta aquí; después las campañas se pausan.',
        buttons: 'Cupón y enlace',
        buttonsHint:
            'El cupón se convierte en el botón «Copiar código» y el enlace en el botón del sitio web.',
        coupon: 'Código de cupón (opcional)',
        couponHint: 'Los clientes lo copian con un toque.',
        recent: 'Usados recientemente',
        url: 'Enlace del sitio web',
        buttonText: 'Texto del botón',
        defaultButton: 'Visitar el sitio web',
        message: 'Mensaje',
        messageHint: 'El texto del mensaje de WhatsApp.',
        modes: {
            new: 'Escribir un mensaje nuevo',
            newHint:
                'Messora crea la plantilla y la envía a Meta para su aprobación.',
            reuse: 'Usar una plantilla aprobada',
            reuseHint: 'Sin revisión: inicia una campaña ahora mismo.',
        },
        template: 'Plantilla aprobada',
        image: 'Imagen (opcional)',
        removeImage: 'Quitar imagen',
        body: 'Texto del mensaje',
        defaultBody:
            '¡Buenas noticias! Nuestra oferta es por tiempo limitado. Usa el código de abajo al pagar antes de que termine la cuenta atrás.',
        bodyHint:
            'Añade {{1}} para un valor distinto por cliente (por ejemplo su nombre) y da un ejemplo.',
        example: 'Ejemplo para {{{n}}}',
        advanced: 'Opciones avanzadas',
        advancedHint:
            'Nombre de la plantilla, idioma, inicio, etiquetas y borrador.',
        account: 'Cuenta de WhatsApp',
        name: 'Nombre de la plantilla',
        namePlaceholder: 'A partir del título',
        language: 'Idioma de la plantilla',
        starts: 'Empieza',
        draft: 'Guardar como borrador (aún no activa)',
        preview: 'Vista previa de WhatsApp',
        previewHint:
            'Se actualiza mientras escribes. La cuenta atrás empieza cuando llega el mensaje.',
        submit: 'Enviar para aprobación',
        create: 'Crear oferta',
        confirmTitle: '¿Enviar la plantilla a Meta?',
        confirmBody:
            'Meta revisa las plantillas nuevas normalmente en 30 minutos y como máximo en 48 horas. La oferta se guarda ahora; podrás iniciar una campaña en cuanto se apruebe la plantilla.',
        confirm: 'Enviar',
        fix: 'Revisa los campos marcados.',
        done: {
            title: 'Oferta creada',
            pending:
                'La plantilla está en revisión en Meta (normalmente de 30 minutos a 48 horas). Las campañas podrán usarla cuando se apruebe.',
            approved:
                'La plantilla está aprobada: ya puedes iniciar una campaña.',
            rejected: 'Meta rechazó la plantilla: {reason}',
            rejectedNoReason: 'Meta rechazó la plantilla.',
            startDisabled: 'Disponible cuando Meta apruebe la plantilla.',
        },
        problems: {
            title: 'Ponle un título a la oferta.',
            titleLong:
                'Como máximo 16 caracteres (el límite de WhatsApp para el título de la oferta).',
            ends: 'La oferta debe terminar en el futuro, después de empezar.',
            couponLong:
                'Como máximo 15 caracteres en una oferta por tiempo limitado.',
            url: 'Introduce una dirección web completa (https://…).',
            body: 'Escribe el mensaje.',
            bodyLong: 'Como máximo 600 caracteres.',
            example: 'Da un ejemplo: Meta revisa el mensaje con él.',
            button: 'El texto del botón es obligatorio (como máximo 25 caracteres).',
            template: 'Elige una plantilla.',
            account: 'Elige la cuenta de WhatsApp.',
        },
    },
    linked: 'Promociona la oferta {title}',
    linkedHint:
        'La cuenta atrás, el cupón y la imagen vienen de la oferta; la campaña se pausa cuando termina.',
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
    changeTemplate: 'Cambiar plantilla',
    removeTemplate: 'Usar sin plantilla',
};
export default offers;

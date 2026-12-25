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
        description:
            'Una sola pantalla: describe la oferta, revisa la vista previa de WhatsApp y envía. Messora crea la oferta y su plantilla de WhatsApp a la vez.',
        back: 'Ofertas',
        offer: 'La oferta',
        offerHint:
            'Lo que ven los clientes sobre la cuenta atrás, y hasta cuándo.',
        headline: 'Título de la oferta',
        headlineHint:
            'En negrita sobre la cuenta atrás, p. ej. «Rebajas de invierno» o «-25 % hoy».',
        ends: 'Termina',
        endsHint:
            'WhatsApp cuenta atrás hasta aquí; después las campañas se pausan.',
        presets: {
            tonight: 'Esta noche',
            days3: 'En 3 días',
            week: 'En una semana',
            weeks2: 'En 2 semanas',
        },
        buttons: 'Cupón y enlace',
        buttonsHint:
            'El cupón se convierte en el botón «Copiar código» y el enlace en el botón del sitio web.',
        coupon: 'Código de cupón (opcional)',
        couponHint: 'Los clientes lo copian con un toque.',
        recent: 'Usados recientemente',
        useCode: 'Usar {code}',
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
        imageHint: 'Se muestra arriba del mensaje.',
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
        namePlaceholder: 'A partir del título: {name}',
        language: 'Idioma de la plantilla',
        starts: 'Empieza',
        textHeader: 'Encabezado de texto en vez de imagen',
        headerText: 'Texto del encabezado',
        draft: 'Guardar como borrador (aún no activa)',
        fromBuilder:
            '¿Preparas una oferta? La pantalla de ofertas crea la oferta y esta plantilla a la vez, con el cupón y la fecha de fin.',
        openGuide: 'Abrir la pantalla de ofertas',
        builder:
            '¿Necesitas otros botones o un carrusel? Abre el editor completo de plantillas.',
        preview: 'Vista previa de WhatsApp',
        previewHint:
            'Se actualiza mientras escribes. La cuenta atrás empieza cuando llega el mensaje.',
        category: 'Plantilla de marketing · oferta por tiempo limitado',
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
            check: 'Comprobar de nuevo',
            startDisabled: 'Disponible cuando Meta apruebe la plantilla.',
            another: 'Crear otra oferta',
            list: 'Ir a ofertas',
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
            bodyEdges:
                'El texto no puede empezar ni terminar con una variable: escriba algo antes y después.',
            example: 'Da un ejemplo: Meta revisa el mensaje con él.',
            button: 'El texto del botón es obligatorio (como máximo 25 caracteres).',
            image: 'Elige una imagen o quita el encabezado de imagen.',
            headerText:
                'El texto del encabezado es obligatorio (como máximo 60 caracteres, sin variables).',
            template: 'Elige una plantilla.',
            account: 'Elige la cuenta de WhatsApp.',
        },
    },
    campaign: {
        label: 'Oferta',
        none: 'Sin oferta',
        hint: 'Las ofertas vinculadas rellenan el fin de la cuenta atrás, el cupón y la imagen, y pausan la campaña cuando terminan.',
        ended: 'Esta oferta ha finalizado; la campaña no puede empezar con ella.',
    },
};
export default offers;

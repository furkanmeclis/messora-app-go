import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Plantillas',
    search: 'Buscar por nombre o idioma',
    new: 'Nueva plantilla',
    filters: 'Filtros',
    allStatuses: 'Todos los estados',
    allCategories: 'Todas las categorías',
    allAccounts: 'Todas las cuentas',
    count: '1 plantilla|{count} plantillas',
    emptyTitle: 'Aún no hay plantillas',
    emptyBody: 'Cree una aquí o en el panel web; Meta la revisa primero.',
    emptyFiltered: 'Ninguna plantilla coincide con estos filtros.',
    select: 'Seleccione una plantilla para verla.',
    statuses: {
        APPROVED: 'Aprobada',
        PENDING: 'Pendiente',
        REJECTED: 'Rechazada',
        PAUSED: 'En pausa',
        DISABLED: 'Desactivada',
        DRAFT: 'Borrador',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilidad',
        AUTHENTICATION: 'Autenticación',
    },
    quality: {
        GREEN: 'Calidad alta',
        YELLOW: 'Calidad media',
        RED: 'Calidad baja',
        UNKNOWN: 'Calidad aún sin valorar',
    },
    detail: {
        account: 'Cuenta',
        language: 'Idioma',
        category: 'Categoría',
        quality: 'Calidad',
        format: 'Variables',
        preview: 'Vista previa',
        synced: 'Sincronizada {time}',
        noEdit: 'Meta no permite editar una plantilla enviada. Cree una nueva.',
        copy: 'Usar como punto de partida',
        facts: 'Detalles',
        actions: 'Acciones',
        metaReason: 'Código de Meta: {code}',
        previewHint: 'Las variables muestran los ejemplos facilitados a Meta.',
    },
    delete: {
        action: 'Eliminar plantilla',
        title: '¿Eliminar {name}?',
        body: 'La plantilla se elimina en Meta en todos los idiomas. Las campañas que la usan ya no podrán enviarla.',
        done: 'Plantilla eliminada',
    },
    drafts: {
        title: 'Borradores',
        open: 'Abrir borrador',
        delete: 'Eliminar borrador',
        deleted: 'Borrador eliminado',
        saved: 'Borrador guardado',
        save: 'Guardar borrador',
        unsupported:
            'Este borrador usa elementos que la app no puede editar (carrusel, oferta, ubicación o Flow). Ábralo en el panel web.',
        updated: 'Editado {time}',
    },
    builder: {
        title: 'Nueva plantilla',
        readOnly:
            'El espacio de trabajo es de solo lectura: ahora no se pueden enviar plantillas.',
        noAccounts: 'Conecte primero una cuenta de WhatsApp en el panel web.',
        scope: 'Plantillas estándar. Los carruseles, las ofertas por tiempo limitado y las plantillas de autenticación se crean en el panel web.',
        account: 'Cuenta de WhatsApp',
        name: 'Nombre',
        nameHint: 'Solo lo ven su equipo y Meta.',
        languageHint:
            'El texto debe estar en este idioma; si no, Meta lo rechaza.',
        format: 'Cómo se escriben las variables',
        positional: 'Numeradas {{1}}',
        named: 'Con nombre {{name}}',
        headerKinds: {
            NONE: 'Ninguno',
            TEXT: 'Texto',
            IMAGE: 'Imagen',
            VIDEO: 'Vídeo',
            DOCUMENT: 'Documento',
        },
        headerText: 'Texto del encabezado',
        headerFile: 'Archivo de ejemplo',
        headerFileHint:
            'Meta revisa la plantilla con este archivo. Cada envío puede usar otro.',
        pickFile: 'Elegir de la biblioteca',
        changeFile: 'Cambiar archivo',
        preparingFile: 'Preparando el archivo para Meta…',
        chooseAccountFirst: 'Elija primero la cuenta.',
        body: 'Cuerpo',
        bodyHint:
            '*negrita*, _cursiva_ y ~tachado~ funcionan como en WhatsApp.',
        examples: 'Valores de ejemplo',
        examplesHint:
            'Meta revisa el mensaje con estos valores. Use valores inventados, no los de un cliente real.',
        example: 'Ejemplo para {name}',
        footer: 'Pie',
        footerHint:
            'Una línea gris pequeña, sin variables. Aquí conviene indicar cómo darse de baja.',
        buttonTypes: {
            QUICK_REPLY: 'Respuesta rápida',
            URL: 'Enlace',
            PHONE_NUMBER: 'Llamar',
            COPY_CODE: 'Copiar código',
        },
        buttonText: 'Texto del botón',
        url: 'Dirección',
        urlHint: 'https://… ; {{1}} al final la personaliza.',
        urlExample: 'Dirección de ejemplo',
        phone: 'Número de teléfono',
        code: 'Código de ejemplo',
        preview: 'Vista previa',
        submit: 'Enviar a revisión',
        submitShort: 'Enviar',
        savedAs: 'Guardada como {name}',
        submitted: 'Enviada. Meta suele revisarla en pocos minutos.',
        steps: {
            purpose: 'Objetivo',
            message: 'Mensaje',
            frame: 'Encabezado y pie',
            buttons: 'Botones',
            review: 'Revisar y enviar',
        },
        stepHints: {
            purpose:
                'Indique para qué es el mensaje. Meta lo revisa según esto.',
            message:
                'Escriba el texto e inserte lo que cambia de una persona a otra.',
            frame: 'Opcional: algo que llame la atención y una línea pequeña al final.',
            buttons: 'Opcional: lo que se puede hacer con un toque.',
            review: 'Un último vistazo antes de la revisión de Meta.',
        },
        categoryTitle: '¿Para qué es?',
        categoryHints: {
            MARKETING: 'Ofertas, novedades, invitaciones, todo lo promocional',
            UTILITY:
                'Sobre algo que hizo el cliente: un pedido, una cita, un pago',
        },
        categoryRule:
            'Meta comprueba la categoría. Un mensaje que también promociona algo es Marketing, y Meta puede cambiarla.',
        languageTitle: 'Elegir el idioma',
        languageOf: 'Idioma del mensaje',
        bodyPlaceholder: 'Hola, su pedido está en camino.',
        personal: 'Insertar un dato variable',
        personalHint:
            'Se inserta donde está el cursor. Su contenido se decide al enviar.',
        variables: {
            name: 'Nombre del cliente',
            order: 'Número de pedido',
            date: 'Fecha',
            amount: 'Importe',
            other: 'Otra cosa',
            nameExample: 'Lucía',
            orderExample: '10482',
            dateExample: '12 de marzo',
            amountExample: '49,90 €',
        },
        formatHint: 'Solo importa a quien envía mediante la API.',
        advice: {
            edge: 'Meta suele rechazar un texto que empieza o termina con una variable. Añada una palabra antes o después.',
            adjacent:
                'Hay dos variables seguidas. Meta suele rechazarlo: ponga palabras entre ellas.',
            many: 'Hay muchas variables para tan poco texto. Meta puede rechazarlo: escriba más alrededor.',
            shortLink:
                'Los enlaces acortados y de wa.me suelen rechazarse. Use su propia dirección.',
        },
        headerTitle: 'Arriba',
        headerHints: {
            NONE: 'Solo el texto',
            TEXT: 'Una línea en negrita sobre el texto',
            IMAGE: 'Una imagen del producto o la oferta',
            VIDEO: 'Un clip corto que se reproduce en el chat',
            DOCUMENT: 'Un PDF, p. ej., una factura o un catálogo',
        },
        addButtonTitle: 'Añadir un botón',
        buttonHints: {
            QUICK_REPLY: 'Responde con un toque; usted lo ve en el chat',
            URL: 'Abre una página',
            PHONE_NUMBER: 'Llama a un número',
            COPY_CODE: 'Copia un código de cupón',
        },
        buttonsRule:
            'Hasta 10 botones: dos enlaces, una llamada, un código. Las respuestas rápidas van juntas.',
        removeThisButton: 'Quitar este botón',
        noButtons: 'Sin botones',
        previewEmpty: 'Su texto aparece aquí a medida que escribe.',
        check: '¿Está todo?',
        fixThis: 'Aquí falta algo. Toque para corregirlo.',
        afterTitle: 'Meta revisa cada plantilla',
        afterBody:
            'Suele tardar minutos, como mucho un día. Hasta entonces no se puede enviar. Si Meta la rechaza, verá el motivo en la plantilla.',
        notSubmitted: 'No se ha enviado la plantilla',
    },
    validation: {
        headerText: 'Escriba el texto del encabezado.',
        headerSample: 'Elija un archivo de ejemplo para el encabezado.',
        chooseAccount: 'Elija una cuenta.',
        name: 'Dele un nombre con letras o cifras.',
        language: 'Elija el idioma.',
        bodyRequired: 'El texto del cuerpo es obligatorio.',
        headerOneVariable: 'Un encabezado puede tener una variable.',
        footerNoVariables: 'El pie no puede contener variables.',
        exampleRequired: 'Meta necesita un valor de ejemplo.',
        buttonTextRequired: 'El texto del botón es obligatorio.',
        https: 'Una dirección https://.',
        urlVariable: 'Solo un {{1}}, al final de la dirección.',
        urlExample: 'Dirección de ejemplo completa.',
        phone: 'Número de teléfono en formato internacional.',
        max: 'Máximo {max} caracteres.',
        tooManyButtons: 'Máximo 10 botones.',
        quickReplyGroup:
            'Mantenga juntas las respuestas rápidas, antes o después de los demás botones.',
        couponRequired: 'Indique un código de ejemplo.',
        positionalNumbers:
            'Las variables posicionales son números: use {{1}}, {{2}} … en lugar de {variable}.',
        positionalOrder:
            'Numere las variables en orden y sin saltos: {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Las variables con nombre usan minúsculas, dígitos y guiones bajos: {variable} no está permitido.',
    },
    allLanguages: 'Todos los idiomas',
    card: {
        offer: 'Oferta por tiempo limitado',
        carousel: '{count} tarjeta|{count} tarjetas',
    },
    picker: {
        title: 'Elegir una plantilla',
        searchPlaceholder: 'Nombre, texto o idioma',
        recent: 'Usadas recientemente',
        all: 'Todas las plantillas',
        more: 'Mostrar {count} más',
        use: 'Usar esta plantilla',
        change: 'Elegir otra plantilla',
        emptyBody:
            'Solo se pueden enviar plantillas aprobadas por Meta. Cree una en Plantillas.',
        pending:
            'Meta todavía la está revisando. Podrá enviarse cuando se apruebe.',
        notApproved: 'Meta no permite enviarla en este momento.',
    },
    rejections: {
        ABUSIVE_CONTENT:
            'Meta consideró el contenido abusivo o engañoso. Redáctelo de forma neutra, sin amenazas ni promesas falsas.',
        INCORRECT_CATEGORY:
            'La categoría no coincide con el contenido. Las ofertas y novedades son marketing; los mensajes sobre un pedido o una cita son de utilidad.',
        INVALID_FORMAT:
            'El formato no es válido. Revise las variables, los caracteres especiales y los saltos de línea.',
        PROMOTIONAL:
            'El contenido es promocional. Cree la plantilla de nuevo en la categoría Marketing.',
        SCAM: 'El contenido parece una estafa. Indique el nombre de su empresa y no pida contraseñas, códigos ni datos de tarjeta.',
        TAG_CONTENT_MISMATCH:
            'El idioma o la categoría no coinciden con el contenido. Compruebe en qué idioma está escrito el texto.',
    },
};
export default templates;

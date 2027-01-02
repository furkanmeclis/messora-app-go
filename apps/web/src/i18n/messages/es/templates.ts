import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Plantillas',
    description:
        'Las plantillas de mensajes aprobadas por Meta se pueden enviar fuera de la ventana de 24 horas y en campañas.',
    loading: 'Cargando',
    syncFromMeta: 'Sincronizar desde Meta',
    synced: 'Sincronizada: 1 plantilla.|Sincronizadas: {count} plantillas.',
    statuses: {
        APPROVED: 'Aprobada',
        PENDING: 'Pendiente',
        REJECTED: 'Rechazada',
        PAUSED: 'En pausa',
        DISABLED: 'Desactivada',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilidad',
        AUTHENTICATION: 'Autenticación',
    },
    defaults: {
        title: 'Plantillas nuevas',
        description:
            'El creador de plantillas rellena estos valores en cada plantilla nueva; allí se pueden seguir cambiando. Las plantillas existentes no se ven afectadas.',
        language: 'Idioma',
        category: 'Categoría',
        categoryHint:
            'Las plantillas de autenticación tienen su propio tipo en el creador.',
        footer: 'Pie (opcional)',
        footerHint:
            'Una línea bajo el mensaje, de 60 caracteres como máximo y sin variables. Déjelo vacío para no usar pie.',
        footerPlaceholder: 'Responda STOP para darse de baja',
        saved: 'Valores predeterminados de plantillas guardados.',
        openBuilder: 'Crear una plantilla',
    },
    filters: {
        account: 'Cuenta',
        allAccounts: 'Todas las cuentas',
        status: 'Estado',
        allStatuses: 'Todos los estados',
        clear: 'Borrar filtros',
    },
    rejections: {
        ABUSIVE_CONTENT: 'el contenido se consideró abusivo o engañoso',
        INCORRECT_CATEGORY: 'la categoría no coincide con el contenido',
        INVALID_FORMAT:
            'el formato incumple una regla. Causas frecuentes: el texto empieza o termina con una variable, dos variables están juntas, un texto corto tiene demasiadas variables o las variables no están numeradas en orden',
        PROMOTIONAL: 'el contenido es promocional; use la categoría Marketing',
        SCAM: 'el contenido parece una estafa',
        TAG_CONTENT_MISMATCH:
            'el idioma o la categoría no coinciden con el contenido',
    },
    list: {
        search: 'Buscar plantillas',
        category: 'Categoría',
        allCategories: 'Todas las categorías',
        language: 'Idioma',
        allLanguages: 'Todos los idiomas',
        headerType: 'Encabezado',
        allHeaders: 'Cualquier encabezado',
        mediaHeader: 'Imagen, vídeo o documento',
        count: '1 plantilla|{count} plantillas',
        useInCampaign: 'Usar en una campaña',
        details: 'Detalles',
        status: 'Estado',
        parameterFormat: 'Variables',
        qualityLabel: 'Calidad',
        syncedLabel: 'Sincronizada',
        variables: 'Variables y ejemplos',
        label: 'Plantillas',
        emptyFiltered: 'Ninguna plantilla coincide con estos filtros',
        empty: 'Aún no hay plantillas',
        emptyFilteredHint: 'Pruebe con otra cuenta u otro estado.',
        emptyHint:
            'Cree una plantilla aquí o sincronice la cuenta para importar las creadas en Meta Business Suite.',
        emptyNoAccounts:
            'Las plantillas aparecen cuando se conecta una cuenta de WhatsApp en Canales.',
        positional: 'numeradas',
        named: 'con nombre',
        rejected: 'Rechazada: {reason}',
        synced: 'Sincronizada {time}',
        quality: ' · calidad {score}',
        qualities: {
            HIGH: 'alta',
            MEDIUM: 'media',
            LOW: 'baja',
            GREEN: 'verde',
            YELLOW: 'amarilla',
            RED: 'roja',
        },
        copy: 'Corregir y volver a enviar',
        startFrom: 'Usar como punto de partida',
    },
    delete: {
        label: 'Eliminar {name} ({language})',
        title: '¿Eliminar {name} ({language})?',
        description:
            'Esta versión de idioma también se elimina en Meta. Las campañas que la usan ya no podrán iniciarse y Meta no permite reutilizar el nombre durante 30 días.',
        done: 'Plantilla eliminada.',
    },
    preview: {
        title: 'Vista previa',
        header: 'Encabezado de {format}',
        formats: {
            IMAGE: 'imagen',
            VIDEO: 'vídeo',
            DOCUMENT: 'documento',
            LOCATION: 'ubicación',
        },
        noBody: 'Sin texto en el cuerpo',
        copyCode: 'Copiar código',
        autofill: 'Autocompletar',
        callNow: 'Llamar ahora',
        seeAll: 'Ver todas las opciones',
        otpBody: 'es tu código de verificación.',
        otpSecurity: 'Por tu seguridad, no compartas este código.',
        otpExpiry: 'Este código caduca en {minutes} minutos.',
        offerHeading: 'Oferta por tiempo limitado',
        offerEndsIn: 'La oferta termina en {time}',
        offerEndsSample: 'La oferta termina en… (se define al enviar)',
        offerEnded: 'Oferta finalizada',
        daysHours: '{days} d {hours} h',
        hoursMinutes: '{hours} h {minutes} min',
        minutes: '{minutes} min',
        buttonTypes: {
            QUICK_REPLY: 'quick_reply',
            URL: 'url',
            PHONE_NUMBER: 'phone_number',
            COPY_CODE: 'copy_code',
            OTP: 'otp',
        },
    },
    create: {
        headerKinds: {
            NONE: 'Ninguno',
            TEXT: 'Texto',
            IMAGE: 'Imagen',
            VIDEO: 'Vídeo',
            DOCUMENT: 'Documento',
        },
        sampleHint:
            'Un archivo de ejemplo para la revisión de Meta (JPEG/PNG, MP4 o PDF).',
        sampleUploaded: 'Ejemplo subido: {name}',
        open: 'Nueva plantilla',
        title: 'Nueva plantilla',
        description:
            'Se envía a Meta para su revisión; se podrá enviar cuando esté aprobada.',
        account: 'Cuenta',
        chooseAccount: 'Elija una cuenta',
        name: 'Nombre',
        nameHint:
            'Letras minúsculas (a–z), cifras y guiones bajos; las demás letras se convierten al escribir.',
        namePlaceholder: 'order_update',
        language: 'Idioma',
        category: 'Categoría',
        variables: 'Variables',
        numbered: 'Numeradas: {example}',
        namedFormat: 'Con nombre: {example}',
        header: 'Texto del encabezado (opcional)',
        body: 'Cuerpo',
        bodyPlaceholderNamed:
            'Hola, {{first_name}}: su pedido {{order_id}} ha sido enviado.',
        bodyPlaceholderPositional:
            'Hola, {{1}}: su pedido {{2}} ha sido enviado.',
        bodyHintNamed: 'Inserte variables como {{name}}.',
        bodyHintPositional: 'Inserte variables como {{1}}, {{2}}… en orden.',
        examples: 'Valores de ejemplo',
        examplesHint:
            'Meta revisa la plantilla con estos valores. Lo que recibe el cliente lo elige al enviarla.',
        exampleHeader: 'Encabezado {variable}',
        exampleBody: 'Cuerpo {variable}',
        footer: 'Pie (opcional)',
        footerPlaceholder: 'Responda STOP para darse de baja',
        buttons: 'Botones (opcional)',
        buttonType: 'Tipo del botón {n}',
        buttonTypes: {
            QUICK_REPLY: 'Respuesta rápida',
            URL: 'Sitio web',
            PHONE_NUMBER: 'Llamar',
        },
        buttonText: 'Texto del botón {n}',
        buttonTextPlaceholder: 'Texto del botón',
        removeButton: 'Quitar botón {n}',
        buttonAddress: 'Dirección del botón {n}',
        buttonPhone: 'Número de teléfono del botón {n}',
        buttonExample: 'Dirección de ejemplo del botón {n}',
        addButton: 'Añadir botón',
        submit: 'Enviar a revisión',
        submitted: 'Plantilla enviada a revisión.',
    },
    builder: {
        description:
            'Cree la plantilla paso a paso; la vista previa la muestra como la verá WhatsApp. Los límites de Meta se comprueban mientras escribe.',
        fix: 'Algunos campos requieren atención.',
        departmentsHint: '¿Qué departamentos pueden usar esta plantilla?',
        departmentsNone:
            'Si no elige ninguno, solo los propietarios y administradores ven la plantilla.',
        departmentsLater:
            'Los departamentos no se guardaron: abra la plantilla y elíjalos allí.',
        basics: 'Tipo, categoría e idioma',
        basicsHint:
            'El tipo determina qué componentes y botones están disponibles.',
        kind: 'Tipo de plantilla',
        kinds: {
            standard: 'Estándar',
            carousel: 'Carrusel',
            lto: 'Oferta por tiempo limitado',
            authentication: 'Contraseña de un solo uso',
        },
        kindHints: {
            standard: 'Encabezado, cuerpo, pie y hasta 10 botones.',
            carousel: 'Marketing: un mensaje y de 2 a 10 tarjetas deslizables.',
            lto: 'Marketing: cuenta atrás hasta el fin de la oferta y un cupón.',
            authentication:
                'Códigos de verificación con un botón para copiar o autocompletar.',
        },
        marketingOnly: 'Este tipo es solo para plantillas de marketing.',
        authOnly:
            'Las plantillas de contraseña de un solo uso son plantillas de autenticación.',
        header: 'Encabezado',
        headerHint:
            'Opcional: texto, imagen, vídeo, documento o un mapa de ubicación.',
        ltoHeaderHint:
            'Opcional: una imagen o un vídeo (sin encabezado de texto).',
        headerKinds: {
            NONE: 'Ninguno',
            TEXT: 'Texto',
            IMAGE: 'Imagen',
            VIDEO: 'Vídeo',
            DOCUMENT: 'Documento',
            LOCATION: 'Ubicación',
        },
        headerText: 'Texto del encabezado',
        headerTextHint: 'Hasta 60 caracteres y una variable.',
        sample: 'Archivo de ejemplo',
        locationHint:
            'El lugar se elige al enviar (latitud, longitud, nombre, dirección); WhatsApp lo muestra como un mapa.',
        body: 'Cuerpo del mensaje',
        addVariable: 'Añadir variable',
        ltoText: 'Texto de la oferta',
        ltoTextHint: 'Se muestra sobre la cuenta atrás, hasta 16 caracteres.',
        ltoTextPlaceholder: '¡Oferta a punto de acabar!',
        ltoExpiration: 'Mostrar la cuenta atrás',
        footer: 'Pie',
        footerHint: 'Texto pequeño opcional bajo el mensaje, sin variables.',
        buttons: 'Botones',
        buttonsHint:
            '{count} de {max}. Solo se ofrecen los tipos que permite esta categoría.',
        buttonTypes: {
            QUICK_REPLY: 'Respuesta rápida',
            URL: 'Sitio web',
            PHONE_NUMBER: 'Llamar al número',
            COPY_CODE: 'Copiar código',
            VOICE_CALL: 'Llamada de WhatsApp',
            FLOW: 'Flow',
        },
        buttonN: 'Botón {n} · {type}',
        valueLabels: {
            URL: 'Dirección',
            PHONE_NUMBER: 'Número de teléfono',
            COPY_CODE: 'Código de ejemplo',
            FLOW: 'ID o nombre del Flow',
        },
        urlHint:
            'Como máximo una variable, al final del todo: https://shop.example/{{1}}',
        flowHint:
            'Un Flow publicado existente; los números se usan como ID del Flow.',
        flowAction: 'Al pulsar',
        flowActions: {
            navigate: 'Abrir pantalla',
            data_exchange: 'Intercambio de datos',
        },
        quickReplyGroup:
            'Las respuestas rápidas van juntas, antes o después de los demás botones.',
        ltoButtons: 'Cupón y enlace',
        ltoButtonsHint:
            'Una oferta por tiempo limitado tiene un botón opcional para copiar el código y un botón de sitio web.',
        couponExample: 'Cupón de ejemplo',
        couponHint:
            'El código real se define al enviar (lo rellena una oferta), hasta 15 caracteres.',
        urlText: 'Texto del botón',
        url: 'Dirección',
        urlExample: 'Dirección completa de ejemplo',
        ltoNote:
            'La hora de fin no forma parte de la plantilla: se envía con cada mensaje (la rellena una oferta vinculada). WhatsApp Web y la versión de escritorio no muestran la oferta.',
        cards: 'Tarjetas',
        cardsHint:
            '{count} de {max} tarjetas (al menos 2). Todas las tarjetas tienen la misma estructura.',
        cardHeader: 'Multimedia de la tarjeta',
        cardBody: 'Las tarjetas tienen texto',
        cardBodyText: 'Texto de la tarjeta',
        cardButtons: 'Botones de la tarjeta (hasta 2)',
        identical:
            'Meta exige tarjetas idénticas: la estructura se aplica a todas; los textos y las direcciones pueden variar.',
        removeCard: 'Quitar tarjeta {n}',
        addCard: 'Añadir tarjeta',
        urlSuffixExample: 'Ejemplo de la variable',
        otp: 'Contraseña de un solo uso',
        otpHint:
            'Meta redacta el mensaje ("<código> es tu código de verificación.") en el idioma de la plantilla; usted elige el botón.',
        otpType: 'Botón',
        otpTypes: {
            COPY_CODE: 'Copiar código',
            ONE_TAP: 'Autocompletar con un toque',
            ZERO_TAP: 'Sin toques',
        },
        otpTypeHints: {
            COPY_CODE: 'Funciona en todas partes: el usuario copia el código.',
            ONE_TAP:
                'Android: rellena el código en su aplicación; otros dispositivos reciben un botón para copiar.',
            ZERO_TAP:
                'Android: el código llega a su aplicación sin tocar nada; requiere su aplicación y las condiciones de Meta.',
        },
        otpSecurity: 'Añadir la recomendación de seguridad',
        otpExpiry: 'El código caduca a los (minutos)',
        otpExpiryHint: '1–90; se muestra bajo el mensaje.',
        otpButtonText: 'Texto del botón de copiar (opcional)',
        otpAutofill: 'Texto del botón de autocompletar (opcional)',
        otpPackage: 'Nombre del paquete de Android',
        otpHash: 'Hash de la firma de la aplicación',
        otpHashHint: '11 caracteres.',
        otpTerms:
            'Acepto las condiciones de Meta para la opción sin toques (el código del usuario se entrega a la aplicación automáticamente).',
        previewNote: 'Los valores de ejemplo sustituyen a las variables.',
        ltoPreviewNote:
            'La cuenta atrás muestra un fin de ejemplo; cada mensaje lleva el real.',
        copied: 'Esta es una copia de la plantilla rechazada «{name}». Corrija lo que Meta objetó y envíela con el nuevo nombre; la plantilla anterior no cambia. Las imágenes, vídeos o documentos de ejemplo deben elegirse de nuevo.',
        variableHint:
            '¿Qué representa la variable? Aquí recibe un ejemplo para la revisión de Meta; el valor real lo elige al enviar la plantilla.',
        variableKinds: {
            customer_name: 'Nombre del cliente',
            order_number: 'Número de pedido',
            date: 'Fecha',
            amount: 'Importe',
            other: 'Otra cosa',
        },
        variableSamples: {
            customer_name: 'Ana',
            order_number: '48213',
            date: '25 de marzo',
            amount: '120 €',
        },
    },
    validation: {
        variableStart:
            'El texto no puede empezar con una variable, Meta lo rechaza: escriba unas palabras antes de {variable}, por ejemplo «Hola».',
        variableEnd:
            'El texto no puede terminar con una variable, Meta lo rechaza: añada unas palabras o un punto después de {variable}.',
        variablesTogether:
            '{first} y {second} están una junto a la otra y Meta puede rechazarlo: escriba texto entre ambas.',
        tooManyVariables:
            'El texto es demasiado corto para {count} variables; Meta lo rechaza. Escriba más texto o use menos variables.',
        nameTaken:
            'Ya existe una plantilla con este nombre en este idioma. Elija otro nombre.',
        unchanged:
            'Solo ha cambiado el nombre; Meta volvería a rechazar el mismo texto. Corrija primero lo que se rechazó.',
        headerText: 'Escriba el texto del encabezado.',
        headerSample: 'Suba un archivo de ejemplo para el encabezado.',
        sampleUploading:
            'Espera a que termine de subirse el archivo de ejemplo.',
        chooseAccount: 'Elija una cuenta.',
        name: 'Use letras minúsculas (a–z), dígitos y guiones bajos.',
        language: 'Elija un idioma.',
        bodyRequired: 'El texto del cuerpo es obligatorio.',
        max1024: 'Como máximo 1024 caracteres.',
        max60: 'Como máximo 60 caracteres.',
        headerOneVariable: 'Un encabezado puede tener una variable.',
        footerNoVariables: 'El pie no puede contener variables.',
        exampleRequired: 'Meta necesita un valor de ejemplo.',
        buttonTextRequired: 'El texto del botón es obligatorio.',
        https: 'Una dirección https://.',
        urlVariable: 'Solo un {{1}}, al final de la dirección.',
        urlExample: 'Dirección de ejemplo completa.',
        phone: 'Número de teléfono en formato internacional.',
        max: 'Como máximo {max} caracteres.',
        tooManyButtons: 'Como máximo 10 botones.',
        quickReplyGroup:
            'Mantenga juntas las respuestas rápidas, antes o después de los demás botones.',
        couponRequired: 'Indique un código de ejemplo.',
        flowRequired: 'Indique el Flow (ID o nombre).',
        ltoText: 'Escriba el texto de la oferta.',
        cardCount: 'Un carrusel tiene de 2 a 10 tarjetas.',
        cardSample: 'Suba un archivo de ejemplo para la tarjeta.',
        otpExpiry: 'Entre 1 y 90 minutos.',
        package: 'Un nombre de paquete de Android como com.example.app.',
        signature: '11 caracteres: letras, dígitos, + / =.',
        zeroTapTerms:
            'La opción sin toques requiere aceptar las condiciones de Meta.',
        positionalNumbers:
            'Las variables posicionales son números: use {{1}}, {{2}}… en lugar de {variable}.',
        positionalOrder:
            'Numere las variables en orden y sin saltos: {{1}}, {{2}}, {{3}}…',
        namedChars:
            'Las variables con nombre usan letras minúsculas, dígitos y guiones bajos: {variable} no está permitido.',
    },
    fee: {
        label: 'Coste estimado de Meta:',
        free: 'ninguno ahora mismo',
        unknown: 'desconocido',
        hint: 'Meta lo cobra a su cuenta de WhatsApp; no forma parte de su plan de Messora.',
        reasons: {
            no_country:
                'Sin número de teléfono no se puede saber el país ni, por tanto, el precio.',
            no_currency:
                'Meta aún no ha indicado la moneda de su cuenta de WhatsApp.',
            no_rate:
                'Aún no hay precio para este país y esta categoría de mensaje. Aun así, Meta puede cobrarlo.',
        },
    },
    sort: {
        label: 'Orden',
        newest: 'Más recientes',
        used: 'Último uso',
        name: 'Por nombre',
    },
    picker: {
        title: 'Elegir una plantilla',
        description: 'Busca, muévete con las flechas y elige con Intro.',
        use: 'Usar esta plantilla',
        chosen: 'Elegida',
        lastUsed: 'Último uso: {date}',
        neverUsed: 'Aún sin usar',
    },
    search: {
        foundIn: 'También aparece en: {parts}',
        parts: {
            moreButtons: 'sus otros botones',
            link: 'el enlace de un botón',
            phone: 'el teléfono de un botón',
            cards: 'sus tarjetas',
        },
    },
    buttonAutomations: {
        title: 'Automatizaciones de los botones',
        hint: 'La automatización que se ejecuta cuando un cliente toca el botón en un mensaje de campaña. No inicia nada por sí sola: al iniciar cada campaña se pregunta si deben ejecutarse.',
        none: 'Sin automatización',
        choose: 'Automatización del botón «{button}»',
        off: '{name} (desactivada)',
        remove: 'Quitar asignación',
        saved: 'Automatización del botón guardada.',
        state: {
            inactive:
                'Esta automatización está desactivada. No se ejecutará al tocar el botón hasta que se active.',
            deleted: '«{name}» se eliminó. Tocar el botón no inicia nada.',
            button_missing:
                'La plantilla ya no tiene este botón; la asignación no tiene efecto.',
        },
    },
    tags: {
        label: 'Etiquetas',
        filter: 'Etiqueta',
        all: 'Todas las etiquetas',
        none: 'Aún no hay etiquetas.',
        manage: 'Gestionar etiquetas',
        edit: 'Editar etiquetas',
        hint: 'Sus propias etiquetas para las plantillas. Se quedan en Messora y nunca van a Meta. Una etiqueta vale para todos los idiomas de una plantilla.',
        new: 'Nueva etiqueta',
        editNamed: 'Editar {name}',
        deleteNamed: 'Eliminar {name}',
        deleteTitle: '¿Eliminar la etiqueta {name}?',
        deleteText:
            'Se quita de todas las plantillas. Las plantillas se quedan.',
        used: '1 plantilla|{count} plantillas',
        saved: 'Etiqueta guardada.',
        deleted: 'Etiqueta eliminada.',
        templateSaved: 'Etiquetas de la plantilla guardadas.',
    },
    detail: {
        fullPage: 'Abrir en página completa',
        back: 'Todas las plantillas',
        account: 'Cuenta de WhatsApp',
        submittedBy: 'Enviada por',
        submittedAt: 'Enviada el',
        metaUpdated: 'Último cambio en Meta',
        since: 'desde {time}',
        statusHints: {
            APPROVED: 'Se puede enviar.',
            PENDING:
                'Meta la está revisando, lo que puede tardar hasta 24 horas. Mientras tanto no se puede enviar.',
            REJECTED: 'Meta la rechazó, por lo que no se puede enviar.',
            PAUSED: 'Meta la pausó porque demasiadas personas la denunciaron, bloquearon o ignoraron. No se puede enviar hasta que termine la pausa.',
            DISABLED: 'Meta la desactivó. Ya no se puede enviar.',
        },
        pauses: {
            FIRST_PAUSE: 'Primera pausa: termina sola a las 3 horas.',
            SECOND_PAUSE:
                'Segunda pausa: termina sola a las 6 horas. La próxima vez Meta desactiva la plantilla.',
            RATE_LIMITING_PAUSE:
                'Por ahora Meta limita con qué frecuencia se puede enviar.',
        },
        disableAt: 'Meta la desactiva el {time}.',
        metaSays: 'Meta dice: {text}',
        recommends: 'Meta recomienda: {text}',
        qualityHints: {
            GREEN: 'Pocas personas la denuncian o bloquean.',
            YELLOW: 'Algunas personas la denuncian o bloquean. Envíela con menos frecuencia y solo a quien la espera.',
            RED: 'Muchas personas la denuncian o bloquean. Meta puede pausarla: cambie el texto o envíela a menos personas.',
        },
        qualityReasons: 'Motivos según Meta: {reasons}',
        categoryChanged:
            'Meta cambió la categoría de {from} a {to}. Con ella cambia el precio de cada mensaje.',
        categoryAnnounced:
            'Meta cambiará la categoría de {from} a {to} el {time}. Con ella cambia el precio de cada mensaje.',
        categoryAnnouncedSoon:
            'Meta cambiará la categoría de {from} a {to}. Con ella cambia el precio de cada mensaje.',
        marketingPrice:
            'Los mensajes de marketing suelen costar más que los de utilidad, y Meta limita cuántos recibe cada persona.',
        figures: 'Cifras',
        figuresHint:
            'Mensajes enviados desde Messora con esta plantilla en el periodo elegido.',
        period: 'Periodo',
        days: 'Último día|Últimos {count} días',
        custom: 'Elegir fechas',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        replied: 'Respondidos',
        failed: 'Fallidos',
        usage: 'Dónde se usa',
        campaigns: 'Campañas',
        automations: 'Automatizaciones',
        offers: 'Ofertas',
        active: 'activa',
        inactive: 'inactiva',
        unused: 'Ninguna campaña, automatización ni oferta la usa.',
        more: 'y {count} más',
        customerMessages:
            'También está configurada para los mensajes a los clientes de sus clientes.',
        history: 'Historial',
        noHistory: 'Aún no hay nada registrado.',
        by: 'por {name}',
        events: {
            submitted: 'Enviada a revisión',
            status: 'Estado: {from} → {to}',
            statusTo: 'Estado: {to}',
            quality: 'Calidad: {from} → {to}',
            qualityTo: 'Calidad: {to}',
            category: 'Categoría: {from} → {to}',
            announced: 'Cambio de categoría anunciado: {from} → {to}',
            announcedAt:
                'Cambio de categoría anunciado: {from} → {to} el {time}',
            edited: 'Editada',
            editedParts: 'Editada: {parts}',
            other: 'Cambiada',
        },
        parts: {
            header: 'encabezado',
            body: 'texto',
            footer: 'pie',
            buttons: 'botones',
            category: 'categoría',
            other: 'otras partes',
        },
    },
    edit: {
        action: 'Editar',
        title: 'Editar plantilla',
        description:
            'Su versión sustituye toda la plantilla en Meta. El nombre y el idioma no se pueden cambiar.',
        left: 'Ediciones restantes: {day} en 24 horas, {month} en 30 días.',
        next: 'La próxima edición será posible el {time}.',
        blocked: {
            status: 'Solo se pueden editar plantillas aprobadas, rechazadas y pausadas.',
            campaign:
                'Una campaña programada, en curso o en pausa usa esta plantilla: {names}. Edítela cuando la campaña haya terminado o se haya cancelado.',
            limit: 'Meta permite editar una plantilla aprobada una vez en 24 horas y 10 veces en 30 días.',
        },
        unsupported:
            'Esta plantilla tiene partes que Messora no puede editar. Edítela en el Administrador de WhatsApp de Meta para no perderlas.',
        review: 'Meta puede revisar la plantilla de nuevo. Hasta que la apruebe no se puede enviar.',
        usedBy: 'Se usa aquí: {names}.',
        variablesChanged:
            'Ha cambiado las variables. Revise después todo lo que usa la plantilla o sus mensajes fallarán.',
        categoryLocked:
            'Meta no permite cambiar la categoría de una plantilla aprobada.',
        currentFile: 'archivo actual',
        save: 'Guardar y enviar a revisión',
        confirm: '¿Enviar este cambio a Meta?',
        done: 'El cambio se envió a Meta.',
        unchanged: 'Aún no ha cambiado nada.',
        sendAsNew: 'Enviar como plantilla nueva',
        carried:
            'Esto es lo que escribió para la plantilla «{name}», con un nombre nuevo. Revíselo antes de enviarlo; la plantilla anterior no cambia. Las imágenes, vídeos o documentos de ejemplo de la plantilla deben elegirse de nuevo.',
    },
};
export default templates;

import type { Messages } from '../en';

/** The provider panel (My customers) and the platform admin's provider report. */
const provider: Messages['provider'] = {
    nav: {
        label: 'Secciones del proveedor',
        customers: 'Clientes',
        usage: 'Uso',
        settings: 'Configuración',
    },
    common: {
        active: 'Activo',
        suspended: 'Suspendido',
        credits: '{count} créditos',
        never: 'Nunca',
        none: '—',
        unlimited: 'Ilimitado',
        estimated: 'Estimación',
        estimatedHint:
            'Es la estimación de Messora por mensaje (categoría de precios de Meta × la tarifa importada). Meta factura estas tarifas a su propia cuenta de WhatsApp Business, con el método de pago añadido en Meta, sea cual sea la forma en que esté conectado el número; Messora no las cobra.',
        unpriced:
            '1 envío sin precio conocido|{count} envíos sin precio conocido',
        loadError:
            'No se han podido cargar los datos. Vuelva a intentarlo en un momento.',
        retry: 'Reintentar',
        statuses: {
            queued: 'En cola',
            accepted: 'Aceptado',
            sent: 'Enviado',
            delivered: 'Entregado',
            read: 'Leído',
            failed: 'Fallido',
            unknown: 'Desconocido',
        },
        creditStates: {
            reserved: 'Reservado',
            consumed: 'Cobrado',
            released: 'Devuelto',
            free: 'Gratis',
            unlimited: 'Ilimitado',
            uncounted: 'No contabilizado',
        },
    },
    customers: {
        title: 'Mis clientes',
        description:
            'Sus subclientes: sus créditos, lo que han enviado este mes y cuándo enviaron por última vez.',
        search: 'Buscar por ID o nombre',
        allStatuses: 'Todos los estados',
        empty: 'Aún no hay clientes.',
        emptyHint:
            'Cree clientes aquí o a través de la API de socios; aparecerán aquí en cuanto existan.',
        noMatch: 'Ningún cliente coincide con el filtro.',
        count: '1 cliente|{count} clientes',
        columns: {
            customer: 'Cliente',
            status: 'Estado',
            balance: 'Saldo',
            month: 'Este mes',
            lastSent: 'Último envío',
        },
        balanceLow: 'Por debajo del umbral',
        balanceEmpty: 'Sin créditos',
        expiringSoon: '{count} caducan en 30 días',
        monthHint: '{delivered} entregados · {failed} fallidos',
        open: 'Abrir',
        create: {
            button: 'Nuevo cliente',
            title: 'Nuevo cliente',
            description:
                'El identificador externo es su propio código para el cliente, por ejemplo el número de cuenta en su ERP (C-1042). Es único y no se puede cambiar. Después vienen los créditos y límites.',
            externalId: 'ID externo',
            name: 'Nombre',
            displayName: 'Nombre visible',
            displayNameHint:
                'El nombre de la empresa que llevan sus mensajes. Por defecto, el nombre.',
            submit: 'Crear',
            done: 'Se ha creado el cliente.',
            exists: 'Ya existe un cliente con este ID externo; se ha abierto.',
        },
    },
    detail: {
        back: 'Mis clientes',
        externalId: 'ID externo',
        created: 'Creado el {date}',
        tabs: {
            overview: 'Resumen',
            credits: 'Créditos',
            sends: 'Envíos',
            optOuts: 'Bajas',
        },
        stats: {
            unlimitedHint: '{count} créditos conservados en el saldo',
            available: 'Disponibles',
            reserved: 'Reservados',
            nextExpiry: 'Próxima caducidad',
            expiringSoon: 'Caducan en 30 días',
            month: 'Envíos este mes',
        },
        profile: {
            title: 'Perfil y límites',
            description:
                'El nombre visible rellena el nombre de la empresa de cada plantilla que envía.',
            displayName: 'Nombre visible',
            dailyLimit: 'Límite diario',
            dailyLimitHint:
                'Envíos al día, contados en la zona horaria del espacio de trabajo. Los envíos que superan el límite se rechazan. Déjelo vacío para no tener límite.',
            threshold: 'Umbral de créditos bajos',
            thresholdHint:
                'El evento de webhook credit.low se envía cuando los créditos disponibles bajan de este valor. Déjelo vacío para usar su valor predeterminado ({value}).',
            thresholdOff: 'desactivado',
            unlimited: 'Créditos ilimitados',
            unlimitedHint:
                'Mientras esté activado, los envíos omiten la comprobación de créditos y no descuentan nada del saldo. El uso se sigue contabilizando en el informe y el límite diario sigue aplicándose. Al desactivarlo, el saldo se usa desde donde estaba.',
            save: 'Guardar',
            saved: 'Se ha guardado el cliente.',
            unchanged: 'No ha cambiado nada.',
        },
        status: {
            suspend: 'Suspender',
            reactivate: 'Reactivar',
            suspendTitle: '¿Suspender este cliente?',
            suspendDescription:
                'Sus envíos se rechazan hasta que lo reactive. Se conservan los créditos, el historial y las bajas. Úselo también cuando deje de trabajar con un cliente.',
            reactivateTitle: '¿Reactivar este cliente?',
            reactivateDescription: 'Sus envíos vuelven a aceptarse.',
            suspended: 'Se ha suspendido el cliente.',
            reactivated: 'Se ha reactivado el cliente.',
            banner: 'Este cliente está suspendido: sus envíos se rechazan.',
        },
        grant: {
            button: 'Conceder créditos',
            title: 'Conceder créditos',
            description:
                'Un crédito paga un mensaje, o lo que indique la tarifa de la plantilla. Usted decide cuánto cobra a su cliente. Primero se gastan los créditos que caducan antes.',
            amount: 'Créditos',
            expires: 'Caduca el',
            expiresHint: 'Los créditos caducan al final de este día.',
            reason: 'Motivo',
            reasonPlaceholder: 'p. ej. Paquete de diciembre',
            submit: 'Conceder',
            done: 'Se ha concedido 1 crédito.|Se han concedido {count} créditos.',
        },
        adjust: {
            button: 'Ajustar',
            title: 'Ajustar créditos',
            description:
                'Una corrección con motivo: una cantidad negativa retira créditos disponibles (primero los que caducan antes) y una positiva añade un lote con caducidad.',
            amount: 'Créditos (+/−)',
            expires: 'Caduca el',
            expiresHint: 'Solo para una cantidad positiva.',
            reason: 'Motivo',
            submit: 'Ajustar',
            done: 'Se han ajustado los créditos.',
        },
        errors: {
            amount: 'Introduzca un número entero de créditos.',
            amountNonZero: 'La cantidad no puede ser 0.',
            expiry: 'Elija el día en que caducan los créditos.',
            expiryPast: 'La caducidad debe ser una fecha futura.',
            reason: 'Indique un motivo.',
            externalId:
                'Introduzca un ID externo (como máximo 128 caracteres).',
            name: 'Introduzca un nombre.',
            limit: 'Use un número entero de al menos 1, o déjelo vacío.',
            reasonHint: 'Obligatorio; aparece en el historial de créditos.',
        },
        lots: {
            title: 'Lotes de créditos',
            description:
                'Lotes con créditos restantes, en orden de gasto (primero los que caducan antes).',
            empty: 'No quedan créditos.',
            columns: {
                created: 'Concedido',
                source: 'Origen',
                amount: 'Cantidad',
                remaining: 'Disponibles',
                reserved: 'Reservados',
                expires: 'Caduca',
                reason: 'Motivo',
            },
            sources: { grant: 'Concesión', adjust: 'Ajuste' },
            expired: 'Caducado',
        },
        entries: {
            title: 'Historial',
            description:
                'Todos los cambios de los créditos, del más reciente al más antiguo.',
            empty: 'Aún no hay entradas.',
            columns: {
                when: 'Cuándo',
                kind: 'Movimiento',
                amount: 'Créditos',
                reason: 'Motivo / referencia',
                actor: 'Por',
            },
            kinds: {
                grant: 'Concesión',
                reserve: 'Reservado',
                consume: 'Cobrado',
                release: 'Devuelto',
                expire: 'Caducado',
                adjust: 'Ajuste',
            },
            actors: {
                user: 'Miembro del equipo',
                api_key: 'Clave de API',
                system: 'Sistema',
            },
        },
        sends: {
            title: 'Envíos recientes',
            description:
                'Los envíos del cliente, del más reciente al más antiguo, con su estado y sus créditos.',
            empty: 'Aún no hay envíos.',
            columns: {
                when: 'Enviado',
                to: 'Destinatario',
                template: 'Plantilla',
                status: 'Estado',
                credits: 'Créditos',
                error: 'Error',
            },
        },
        optOuts: {
            title: 'Bajas',
            description:
                'Destinatarios a los que este cliente ya no puede enviar mensajes. Una palabra de baja se aplica a todo el número (todos los clientes) y aparece en «Todos».',
            empty: 'Nadie se ha dado de baja.',
            columns: {
                phone: 'Destinatario',
                scope: 'Se aplica a',
                source: 'Origen',
                reason: 'Motivo',
                when: 'Cuándo',
            },
            scopes: { customer: 'Este cliente', global: 'Todos' },
            sources: { api: 'API', keyword: 'Palabra de baja' },
            remove: 'Quitar',
            removeTitle: '¿Quitar esta baja?',
            removeDescription:
                'El cliente podrá volver a enviar mensajes a {phone}.',
            removeGlobalDescription:
                'Esta baja abarca a todos sus clientes: sin ella, cualquiera de ellos podrá volver a enviar mensajes a {phone}. Quítela solo si el destinatario lo ha pedido.',
            removed: 'Se ha quitado la baja.',
        },
    },
    usage: {
        title: 'Uso',
        description:
            'Lo que sus clientes han enviado y gastado, por periodo y por cliente.',
        ranges: {
            '7': '7 días',
            '30': '30 días',
            '90': '90 días',
            month: 'Este mes',
        },
        range: 'Periodo',
        from: 'Desde',
        to: 'Hasta',
        groupBy: 'Agrupar por',
        groups: { day: 'Día', week: 'Semana', month: 'Mes' },
        csv: 'Descargar CSV',
        kpi: {
            messages: 'Envíos',
            messagesHint: '{customers} de {total} clientes enviaron',
            delivery: 'Entregados',
            deliveryHint: '{failed} fallidos',
            consumed: 'Créditos cobrados',
            consumedHint: '{released} devueltos · {granted} concedidos',
            unlimitedHint: '{count} de clientes ilimitados',
            cost: 'Coste de Meta (estimación)',
        },
        chart: {
            title: 'Envíos por periodo',
            description: 'Entregados o leídos, todavía en tránsito y fallidos.',
            delivered: 'Entregados',
            sent: 'En tránsito',
            failed: 'Fallidos',
        },
        creditsChart: {
            title: 'Créditos por periodo',
            description: 'Cobrados y devueltos.',
            consumed: 'Cobrados',
            released: 'Devueltos',
        },
        breakdown: {
            title: 'Por cliente',
            empty: 'No hay clientes en este periodo.',
            columns: {
                customer: 'Cliente',
                messages: 'Envíos',
                delivered: 'Entregados',
                failed: 'Fallidos',
                consumed: 'Cobrados',
                released: 'Devueltos',
                unlimited: 'Uso ilimitado',
                cost: 'Coste de Meta',
                balance: 'Saldo',
            },
        },
        noData: 'No hay envíos en este periodo.',
        rangeHint:
            'Días de la zona horaria del espacio de trabajo ({timezone}).',
    },
    warnings: {
        credit: 'Los créditos de 1 cliente están por debajo del umbral.|Los créditos de {count} clientes están por debajo del umbral.',
        failed: 'Envíos fallidos en las últimas 24 horas: {count}.',
        usage: 'Ver el uso',
    },
    settings: {
        title: 'Configuración del proveedor',
        description:
            'Cuánto cuestan los envíos a sus clientes, qué variable de plantilla lleva el nombre de su empresa y cómo se conectan sus sistemas.',
        tariff: {
            title: 'Tarifa de plantillas y nombre de empresa',
            description:
                'Lo que cuesta a un cliente un envío de cada plantilla aprobada (1 crédito sin tarifa) y la variable que rellena el nombre visible del cliente.',
            empty: 'Aún no hay plantillas aprobadas en sus cuentas de WhatsApp.',
            columns: {
                template: 'Plantilla',
                category: 'Categoría',
                credits: 'Créditos por envío',
                companyName: 'Variable del nombre de empresa',
            },
            sources: {
                language: 'este idioma',
                template: 'todos los idiomas',
                default: 'predeterminado',
            },
            companySources: {
                mapped: 'elegida',
                convention: 'automática',
                none: 'sin rellenar',
            },
            none: 'Sin rellenar',
            edit: 'Editar',
            editTitle: 'Editar {name} ({language})',
            credits: 'Créditos por envío',
            creditsHint:
                '0 hace que la plantilla sea gratuita; se aplica a todos los idiomas.',
            creditsHintLanguage:
                '0 hace que la plantilla sea gratuita. Este idioma tiene su propio coste: solo cambia {language}.',
            companyName: 'Variable del nombre de empresa',
            companyNameHint:
                'El nombre visible del cliente la rellena salvo que la solicitud indique un valor.',
            automatic: 'Automática (una variable llamada company_name)',
            save: 'Guardar',
            saved: 'Se ha guardado la plantilla.',
        },
        threshold: {
            title: 'Avisos',
            description:
                'Cuando se cruza un umbral, los miembros que gestionan el área de proveedor reciben un aviso en el panel y por correo. Con créditos bajos se envía además el evento de webhook credit.low.',
            label: 'Umbral de créditos bajos',
            hint: 'Como máximo un aviso al día por cada cliente cuyos créditos disponibles bajen de este valor. El umbral propio del cliente tiene prioridad. Déjelo vacío para no recibir avisos.',
            failedLabel: 'Umbral de envíos fallidos',
            failedHint:
                'Recibe un aviso cuando fallan tantos envíos en las últimas 24 horas, como máximo una vez cada 24 horas. Déjelo vacío para no recibir avisos.',
            save: 'Guardar',
            saved: 'Se han guardado los avisos.',
        },
        numbers: {
            title: 'Números de notificación',
            description:
                'Un número en modo de notificación solo envía notificaciones: sin bandeja de entrada, Ora ni automatizaciones. Las respuestas llegan a sus webhooks como reply.received.',
            empty: 'Aún no hay números de WhatsApp.',
            on: 'Modo de notificación',
            off: 'Normal',
            default: 'Predeterminado',
            manage: 'Cambiar en Números de WhatsApp',
        },
        connect: {
            title: 'Claves de API y webhooks',
            description:
                'Sus sistemas usan la API de socios con una clave de API y reciben avisos de envíos, créditos y respuestas a través de endpoints de webhook.',
            keys: 'Claves de API',
            keysHint:
                'partner.send solo envía y lee envíos y plantillas; partner.manage puede hacerlo todo.',
            webhooks: 'Webhooks',
            webhooksHint:
                'Suscriba un endpoint al grupo de eventos de la API de socios.',
            docs: 'Referencia de la API de socios',
            open: 'Abrir',
            install: 'Incluido en su plan. Instálelo primero desde el Market.',
        },
    },
    admin: {
        nav: 'Informe de proveedores',
        title: 'Informe de proveedores',
        description:
            'Uso de cada proveedor: subclientes, envíos, créditos y estimación de coste de Meta (días UTC).',
        back: 'Informe de proveedores',
        applications: 'Solicitudes',
        report: 'Informe',
        active: {
            tab: 'Proveedores',
            description:
                'Los proveedores que envían para sus propios clientes a través de Messora.',
            waiting: 'Solicitudes pendientes de decisión: {count}.',
            review: 'Revisar solicitudes',
            usage: 'Abrir uso',
            search: 'Buscar proveedores',
            status: 'Estado',
            emptyAction: 'Ir a las solicitudes',
        },
        empty: 'Aún no hay proveedores.',
        emptyHint:
            'Aquí aparecen las solicitudes aprobadas y los espacios de trabajo con la función de proveedor.',
        totals: {
            providers: 'Proveedores',
            customers: 'Subclientes',
            customersHint: '{active} enviaron en el periodo',
            messages: 'Envíos',
            messagesHint: '{failed} fallidos',
            credits: 'Créditos cobrados',
            creditsHint: '{granted} concedidos',
            cost: 'Coste de Meta (estimación)',
        },
        chart: 'Envíos por periodo',
        columns: {
            provider: 'Proveedor',
            plan: 'Plan',
            customers: 'Subclientes',
            messages: 'Envíos',
            failed: 'Fallidos',
            granted: 'Concedidos',
            consumed: 'Cobrados',
            cost: 'Coste de Meta',
            lastSent: 'Último envío',
        },
        detail: {
            topCustomers: 'Clientes principales',
            topEmpty: 'No hay envíos en este periodo.',
            failures: 'Fallos',
            failuresEmpty: 'No hay envíos fallidos en este periodo.',
            code: 'Código',
            reason: 'Motivo',
            count: 'Envíos',
            noCode: 'Sin código',
            company: 'Abrir empresa',
            description:
                'Uso de este proveedor: subclientes, envíos, créditos y estimación de coste de Meta (días UTC).',
        },
    },
};
export default provider;

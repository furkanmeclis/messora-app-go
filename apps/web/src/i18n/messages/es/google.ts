import type { Messages } from '../en';

const google: Messages['google'] = {
    nav: {
        analytics: 'Analytics',
        conversions: 'Conversiones',
        search: 'Search Console',
        tags: 'Tag Manager',
        settings: 'Google',
    },
    common: {
        breakdown: 'Desglose por',
        refresh: 'Volver a leer',
        updated: 'De Google a las {time}',
        settings: 'Configuración de la conexión',
        all: 'Mostrar los {count}',
        less: 'Mostrar menos',
        filter: 'Filtrar',
        noMatch: 'No hay coincidencias.',
        none: 'Nada en este periodo.',
        asTable: 'Mostrar como tabla',
        day: 'Día',
        presets: 'Periodo',
        lastDays: '{count} días',
        before: '{value} en los {count} días anteriores',
        noBefore: 'Nada en los {count} días anteriores',
        synced: 'Cifras guardadas, sincronizadas {time}',
        notSynced: 'Cifras guardadas, aún sin sincronizar',
        syncNow: 'Sincronizar con Google ahora',
        syncRequested: 'La sincronización empieza en un minuto.',
        allTime: 'Todo',
    },
    notConnected: {
        title: 'Aún no está conectado con Google',
        analytics:
            'Añada la cuenta de servicio y el ID de la propiedad de GA4 para ver quién visita el sitio web.',
        search_console:
            'Añada la cuenta de servicio y la propiedad de Search Console para ver cómo le va al sitio web en la Búsqueda de Google.',
        tag_manager:
            'Añada la cuenta de servicio y el contenedor de Tag Manager para ver y cambiar las etiquetas del sitio web.',
        action: 'Conectar Google',
    },
    failed: {
        title: 'Google no ha proporcionado los datos',
    },
    analytics: {
        title: 'Analytics',
        description:
            'Visitantes del sitio web público, según Google Analytics. Los paneles no se miden.',
        visitors: 'Visitantes',
        newVisitors: '{value} de ellos nuevos',
        sessions: 'Sesiones',
        pageViews: 'Vistas de página',
        keyEvents: 'Eventos clave',
        engagement: 'Sesiones con interacción',
        engagementInfo:
            'Sesiones de más de 10 segundos, con un evento clave o con al menos dos páginas.',
        duration: 'Sesión media',
        perDay: '{metric} por día',
        zone: 'Días en la zona horaria {zone}.',
        today: 'Las cifras de hoy están incompletas; Google las completa a lo largo del día.',
        thresholded:
            'Google oculta las filas sobre muy pocas personas, por lo que las listas pueden ser más cortas que los totales.',
        since: {
            title: 'Analytics cuenta desde el {date}',
            description:
                'La conexión funciona. Días con datos hasta ahora: {count}. La comparación con el periodo anterior aparecerá cuando hayan pasado suficientes días.',
        },
        sources: 'Fuentes',
        source: 'Fuente / medio',
        campaigns: 'Campañas',
        campaign: 'Campaña',
        noCampaigns:
            'No hay visitas con campaña. Añada utm_campaign a los enlaces de sus anuncios y publicaciones.',
        pages: 'Páginas',
        page: 'Página',
        events: 'Eventos',
        event: 'Evento',
        count: 'Recuento',
        keyEvent: 'Evento clave',
        channels: 'Canales',
        channel: 'Canal',
        landingPages: 'Páginas de destino',
        landingPage: 'Página de destino',
        countries: 'Países',
        country: 'País',
        devices: 'Dispositivos',
        device: 'Dispositivo',
        visitorsSummed:
            'Los visitantes de cada día sumados: quien vino dos días cuenta dos veces.',
        empty: {
            title: 'La conexión funciona, pero no hay datos de este periodo',
            description:
                'Las visitas se cuentan cuando el sitio web carga la etiqueta y el visitante acepta las cookies de análisis. Google las añade a los informes tras unas horas, o tras uno o dos días en una propiedad nueva; los últimos 30 minutos aparecen arriba al momento.',
            live: 'Ahora mismo hay visitantes en el sitio web. Google los añade a los informes tras unas horas, o tras uno o dos días en una propiedad nueva.',
        },
        live: {
            title: 'Ahora mismo',
            visitors: 'visitantes en los últimos 30 minutos',
            minutes: 'Visitantes por minuto, últimos 30 minutos',
            ago: 'hace {count} min',
            now: 'ahora',
            pages: 'Páginas en las que están',
            countries: 'Países',
            events: 'Eventos',
            nobody: 'Ahora mismo no hay nadie en el sitio web.',
            failed: 'No se han podido leer las cifras en directo.',
        },
    },
    conversions: {
        title: 'Conversiones',
        description:
            'Qué campañas traen registros y primeros pagos. Con los propios datos de Messora, no de Google.',
        signups: 'Registros',
        payments: 'Primeros pagos',
        value: 'Importe de los primeros pagos',
        touch: {
            label: 'Qué visita cuenta',
            last: 'Última visita',
            first: 'Primera visita',
        },
        campaigns: 'Campañas',
        campaign: 'Campaña y fuente',
        noCampaign: 'Sin campaña',
        empty: 'Ningún registro ni primer pago en este periodo.',
        note: 'Un registro cuenta cuando se confirma su dirección de correo electrónico, el día del registro; un primer pago, el día en que se pagó. Importes sin IVA. Los pagos de prueba, los pagos con tarjeta reembolsados por completo y las empresas abiertas por un administrador no cuentan. Los días van en hora de Estambul.',
        switches: {
            title: 'Interruptores',
            description:
                'Desactive una parte de la medición de conversiones al instante, sin desplegar. Cada cambio queda en el registro de auditoría.',
            ads: 'Conversiones de Google Ads',
            adsText:
                'Los registros guardan el ID de clic del anuncio (gclid, gbraid, wbraid, fbclid) de los visitantes que permitieron las cookies de marketing, y los archivos de abajo se pueden descargar. Desactivado: no se guarda ningún ID de clic nuevo y los archivos se rechazan; la campaña y la fuente se siguen registrando.',
            events: 'Evento de registro en Google Analytics',
            eventsText:
                'Los registros guardan los ID de Analytics de los visitantes que permitieron las cookies de análisis, y el servidor envía un evento sign_up. Desactivado: no se guarda ningún ID nuevo y no se envía nada; los ID ya guardados se siguen borrando a las 48 horas.',
        },
        ads: {
            title: 'Importar en Google Ads',
            description:
                'Solo conversiones de personas que permitieron las cookies de marketing en el sitio web y que hicieron clic en un anuncio de Google en los últimos 90 días. El archivo no nombra a ninguna persona ni empresa.',
            signups: 'Registros en el archivo: {count}',
            first_payments: 'Primeros pagos en el archivo: {count}',
            name: 'Acción de conversión en Google Ads: {name}',
            download: 'Descargar CSV',
            hint: 'Cree dos acciones de conversión con estos nombres en Google Ads y suba el archivo en Data Manager. Google no vuelve a contar una conversión que se sube dos veces. Cada descarga queda en el registro de auditoría.',
            switchedOff:
                'Desactivado: no se puede descargar ningún archivo ni se guarda ningún ID de clic nuevo.',
        },
        analytics: {
            title: 'Evento de registro en Google Analytics',
            sent: '{count} de los {total} registros de este periodo se enviaron a Analytics.',
            off: 'No se envía: falta el ID de medición o el secreto de API.',
            hint: 'El servidor envía un evento sign_up por cada registro completado, solo de personas que permitieron las cookies analíticas en el sitio web. Por eso Analytics muestra menos que esta página.',
            switchedOff: 'Desactivado: no se envía nada a Analytics.',
        },
    },
    search: {
        title: 'Search Console',
        description:
            'Cómo le va a {site} en la Búsqueda de Google y cuáles de sus páginas están indexadas.',
        descriptionShort:
            'Cómo le va al sitio web en la Búsqueda de Google y cuáles de sus páginas están indexadas.',
        tabs: {
            results: 'Resultados de búsqueda',
            index: 'Estado de indexación',
        },
        clicks: 'Clics',
        impressions: 'Impresiones',
        ctr: 'CTR',
        position: 'Posición media',
        positionInfo:
            'El puesto en los resultados, siendo 1 el primero; cuanto más bajo, mejor.',
        perDay: '{metric} por día',
        positionPerDay: 'Posición media por día (1 arriba)',
        incomplete: 'Las cifras desde el {date} aún no son definitivas.',
        queries: 'Consultas',
        query: 'Consulta',
        pages: 'Páginas',
        page: 'Página',
        hidden: 'Google omite las consultas poco frecuentes, por lo que la lista suma menos que el total.',
        empty: {
            title: 'Sin presencia en la Búsqueda de Google en este periodo',
            description:
                'Google informa con uno o dos días de retraso. Elija un periodo más largo o compruebe en Estado de indexación si las páginas están indexadas.',
        },
        countries: 'Países',
        country: 'País',
        devices: 'Dispositivos',
        device: 'Dispositivo',
        deviceNames: {
            desktop: 'Ordenador',
            mobile: 'Móvil',
            tablet: 'Tableta',
        },
        openDetail: 'Ver su historial',
        openPage: 'Abrir la página',
        detail: {
            query: 'Consulta de búsqueda',
            page: 'Página en la búsqueda',
            back: 'Resultados de búsqueda',
            queryDescription:
                'Cómo le fue a «{query}» en la búsqueda de Google, según los días guardados.',
            pageDescription:
                'Cómo le fue a {page} en la búsqueda de Google, según los días guardados.',
            rankingPages: 'Páginas que aparecen para ella',
            queries: 'Consultas para las que aparece',
            notStored: {
                title: 'Aún no hay nada guardado',
                description:
                    'Las cifras de búsqueda se guardan cada noche a las 00:00 UTC; la primera sincronización empieza un minuto después de conectar. Vuelva a mirar en unos minutos.',
            },
            empty: {
                title: 'Sin impresiones en este periodo',
                description:
                    'Elija un periodo más largo, o «Todo» para todos los días guardados.',
            },
        },
        sitemaps: {
            title: 'Sitemaps',
            none: 'No se ha enviado ningún sitemap. Enviar uno ayuda a Google a encontrar las páginas.',
            address: 'Dirección del sitemap',
            submit: 'Enviar',
            again: 'Volver a enviar',
            submitted: 'Sitemap enviado. Google lo leerá en breve.',
            confirm: '¿Enviar el sitemap a Google?',
            confirmText:
                'Google Search Console recibirá {url} para la propiedad {site}.',
            pending: 'Esperando a Google',
            read: 'Leído',
            errors: '{count} errores',
            warnings: '{count} advertencias',
            urls: '{count} páginas',
            submittedAt: 'Enviado el {date}',
            readAt: 'Leído por Google el {date}',
            notRead: 'Google aún no lo ha leído',
        },
        index: {
            title: 'Estado de indexación de las páginas',
            description:
                'Las páginas del sitemap y lo que dice Google de cada una. Google permite {limit} comprobaciones al día; cada página se comprueba una vez al día.',
            refresh: 'Comprobar ahora',
            requested:
                'La comprobación empieza en menos de un minuto. Se omiten las páginas comprobadas en la última hora.',
            queued: 'La comprobación empieza en menos de un minuto.',
            running: 'Se están comprobando las páginas.',
            finished: 'Última comprobación: {date}',
            quota: '{used} de {limit} comprobaciones usadas hoy',
            failed: 'La última comprobación se detuvo',
            indexed: 'Indexada',
            not_indexed: 'No indexada',
            problem: 'Error',
            waiting: 'Sin comprobar',
            page: 'Página',
            status: 'Estado',
            reason: 'Según Google',
            crawled: 'Último rastreo',
            checked: 'Comprobada',
            never: 'Nunca',
            inspect: 'Comprobar esta página',
            inspected: 'Página comprobada.',
            open: 'Abrir en Search Console',
            canonical: 'Google muestra {url} en su lugar',
            none: 'Aún no hay páginas. Aparecen cuando la primera comprobación ha leído el sitemap.',
        },
        reasons: {
            indexed: 'Enviada e indexada',
            indexedUnsubmitted: 'Indexada, no está en el sitemap',
            indexedBlocked: 'Indexada aunque robots.txt la bloquea',
            unknown: 'Google aún no conoce la página',
            discovered: 'Descubierta, aún sin rastrear',
            crawled: 'Rastreada, fuera del índice por ahora',
            redirect: 'Redirige a otra página',
            notFound: 'No encontrada (404)',
            soft404: 'Parece una página vacía (soft 404)',
            serverError: 'Error del servidor (5xx)',
            redirectError: 'Error de redirección',
            noindex: 'Excluida a propósito (noindex)',
            robots: 'Bloqueada por robots.txt',
            alternate: 'Otra versión de una página indexada',
            duplicate: 'Duplicada sin página principal elegida',
            otherCanonical:
                'Duplicada; Google ha elegido otra página principal',
        },
    },
    tags: {
        title: 'Tag Manager',
        description:
            'El contenedor de píxeles del sitio web público. Los cambios van a un borrador y se activan cuando los publica.',
        container: 'Contenedor',
        live: 'Versión publicada',
        version: 'Versión {id}',
        nothingLive: 'Aún no se ha publicado nada',
        workspace: 'Espacio de trabajo',
        open: 'Abrir en Tag Manager',
        pending: 'Pendiente de publicar',
        pendingNone: 'Sin cambios. Lo que ve a continuación está publicado.',
        pendingSome:
            'Estos cambios solo están en el borrador; el sitio web aún no los carga.',
        guide: {
            title: 'Cómo funciona',
            intro: 'Tag Manager carga en el sitio web público los pequeños códigos de las redes publicitarias (píxeles). Las visitas las cuenta Analytics, no esta página.',
            done: 'Hecho',
            todo: 'Pendiente',
            check: 'Compruébelo usted',
            steps: {
                connected: {
                    title: 'Conectar el contenedor',
                    text: 'Este panel lee y modifica {name} ({id}).',
                },
                website: {
                    title: 'Cargarlo en el sitio web',
                    text: 'En el servidor del sitio web, GTM_ID debe ser {id}. El panel no puede verlo. El contenedor solo se carga para quienes aceptan las cookies de marketing.',
                },
                tag: {
                    title: 'Añadir un píxel',
                    text: 'Añada el píxel de la red en la que se anuncia. Su identificador está en la cuenta publicitaria de esa red.',
                },
                published: {
                    title: 'Publicar',
                    text: 'Una etiqueta nueva queda como borrador hasta que pulse Publicar. Con redes que no sean Google, el desarrollador del sitio web debe antes permitir la red y añadirla a la política de cookies.',
                },
            },
            blocked:
                'Estas etiquetas no hacen nada en el sitio web, que cuenta las visitas con su propia etiqueta de Google: {names}. Puede eliminarlas en Tag Manager.',
            tags: 'Un código que se ejecuta en el sitio web.',
            triggers:
                'Cuándo se ejecuta una etiqueta, por ejemplo al enviar el formulario de contacto.',
            variables:
                'Valores que usan las etiquetas y los activadores, como la dirección de la página.',
            connect: {
                title: 'Qué hacer en Google',
                account:
                    'En Google Cloud, active la API de Tag Manager, cree una cuenta de servicio y descargue su clave JSON.',
                container:
                    'En Tag Manager, cree un contenedor de tipo «Web» para el sitio web público.',
                access: 'En Tag Manager → Administrador → Gestión de usuarios, añada la dirección de la cuenta de servicio con el permiso de contenedor «Publicar».',
                ids: 'Introduzca la clave y los números de cuenta y de contenedor en Ajustes de la plataforma → Google. Son los dos números de la dirección de Tag Manager, no GTM-….',
            },
        },
        conflicts:
            'El espacio de trabajo entra en conflicto con una versión más reciente. Resuelva los conflictos en Tag Manager y luego publique.',
        list: 'Etiquetas',
        triggers: 'Activadores',
        variables: 'Variables',
        name: 'Nombre',
        type: 'Tipo',
        firesOn: 'Se activa con',
        paused: 'En pausa',
        noTags: 'Aún no hay etiquetas. Añada un píxel para empezar.',
        noTriggers:
            'No hay activadores propios. «All Pages» y los activadores de consentimiento vienen integrados.',
        noVariables: 'No hay variables.',
        change: {
            added: 'Nuevo',
            updated: 'Modificado',
            deleted: 'Eliminado',
        },
        kind: {
            tag: 'Etiqueta',
            trigger: 'Activador',
            variable: 'Variable',
            folder: 'Carpeta',
            misc: 'Otro',
        },
        types: {
            googtag: 'Etiqueta de Google',
            gaawe: 'Evento de GA4',
            awct: 'Conversión de Google Ads',
            sp: 'Remarketing de Google Ads',
            gclidw: 'Enlazador de conversiones',
            html: 'HTML personalizado',
            img: 'Imagen personalizada',
            built_in: 'Integrado',
            v: 'Valor del sitio web',
            customEvent: 'Evento del sitio web',
        },
        add: {
            button: 'Añadir un píxel',
            title: 'Añadir un píxel',
            description:
                'La etiqueta va al borrador de {container}. El sitio web la carga después de que la publique.',
            added: 'La etiqueta está en el borrador. Publíquela para activarla.',
            template: 'Plantilla',
            templates: {
                ga4: 'Google Analytics 4',
                google_ads: 'Conversión de Google Ads',
                meta_pixel: 'Meta Pixel',
                linkedin: 'LinkedIn Insight',
                tiktok: 'TikTok Pixel',
            },
            hints: {
                ga4: 'Cuenta las visitas en todas las páginas.',
                google_ads: 'Notifica una conversión a sus anuncios.',
                meta_pixel: 'Anuncios de Facebook e Instagram.',
                linkedin: 'Anuncios de LinkedIn.',
                tiktok: 'Anuncios de TikTok.',
            },
            ids: {
                ga4: 'ID de medición',
                google_ads: 'ID de conversión',
                meta_pixel: 'ID del píxel',
                linkedin: 'ID de partner',
                tiktok: 'ID del píxel',
            },
            ga4Warning:
                'El sitio web de Messora cuenta las visitas con su propia etiqueta y bloquea las etiquetas GA4 del contenedor, así que esta no hace nada allí.',
            label: 'Etiqueta de conversión',
            value: 'Valor (opcional)',
            currency: 'Moneda',
            event: 'Evento del sitio web',
            eventOptional: 'Evento del sitio web (opcional)',
            eventHint:
                'El nombre del evento en el dataLayer. El sitio web envía generate_lead (formulario de contacto) y sign_up_click.',
            eventHintOptional:
                'Déjelo vacío para que se ejecute en todas las páginas. El sitio web envía generate_lead (formulario de contacto) y sign_up_click.',
            pixelEvent: {
                meta_pixel: 'Evento de Meta',
                tiktok: 'Evento de TikTok',
                linkedin: 'ID de conversión de LinkedIn',
            },
            name: 'Nombre de la etiqueta (opcional)',
            consent:
                'El píxel espera al consentimiento del visitante para las cookies de marketing. Antes de publicar, el sitio web debe permitir las direcciones de la red (server/tags.mjs) y mencionarla en la política de cookies.',
            consentGoogle:
                'La etiqueta sigue la elección de cookies del visitante (modo de consentimiento). El sitio web también puede notificar por sí mismo las conversiones de Google Ads; use una de las dos opciones o se contarán dos veces.',
            submit: 'Añadir al borrador',
            errors: {
                required: 'Este campo es obligatorio.',
                format: 'Esto no parece correcto. Ejemplo: {example}',
                formatPlain: 'Esto no parece correcto.',
            },
        },
        publish: {
            button: 'Publicar',
            title: '¿Publicar en el sitio web?',
            description:
                'Todos los visitantes del sitio web recibirán estos cambios de inmediato. Se puede volver a publicar una versión anterior en Tag Manager.',
            name: 'Nombre de la versión (opcional)',
            notes: 'Notas (opcional)',
            confirm: 'Escriba {id} para confirmar',
            submit: 'Publicar ahora',
            published: 'La versión {version} está publicada.',
        },
    },
    settings: {
        title: 'Google',
        description:
            'Las cuentas de Google del sitio web público: Analytics, Search Console y Tag Manager. Una sola cuenta de servicio lee las tres.',
        saved: 'Configuración de Google guardada.',
        save: 'Guardar',
        account: 'Cuenta de servicio',
        accountNone:
            'Aún no hay cuenta de servicio. Cree una en Google Cloud, descargue su clave JSON y dé acceso a su dirección en cada uno de los productos siguientes.',
        accountPanel: 'Guardada aquí, cifrada.',
        accountEnvironment: 'Del entorno del servidor.',
        accountBroken: 'La clave no se puede usar: {detail}',
        project: 'Proyecto {id}',
        key: 'Clave JSON',
        keyReplace: 'Sustituir la clave JSON',
        keyHint:
            'Pegue el archivo completo o selecciónelo. Se guarda cifrado y no se vuelve a mostrar.',
        keyPlaceholder: 'Pegue el contenido del archivo de clave',
        keyInvalid: 'No es la clave JSON de una cuenta de servicio.',
        remove: 'Quitar la clave',
        removeText:
            'Las páginas dejarán de funcionar, salvo que el entorno del servidor tenga una clave.',
        source: {
            panel: 'Guardado aquí',
            environment: 'Del entorno',
            none: 'Sin definir',
        },
        environmentHint:
            'El entorno del servidor define este valor; un valor aquí tiene prioridad. Vacíe el campo para volver al del entorno.',
        property: 'ID de la propiedad de GA4',
        propertyHint:
            'El número que aparece en Administrar → Detalles de la propiedad. La cuenta de servicio necesita el rol de Lector.',
        measurement: 'ID de medición',
        measurementHint:
            'G-…, del flujo de datos. Lo necesita el evento de registro y se ofrece al añadir una etiqueta; los informes no lo necesitan.',
        signups: 'Evento de registro para Analytics',
        signupsText:
            'Envía los registros completados a Analytics como evento sign_up, solo de personas que permitieron las cookies analíticas en el sitio web y sin nombrar a ninguna persona ni empresa. También necesita el ID de medición de arriba.',
        secret: 'Secreto de API',
        secretReplace: 'Sustituir el secreto de API',
        secretHint:
            'Analytics → Administrar → Flujos de datos → el flujo del sitio web → Secretos de API de Measurement Protocol. Se guarda cifrado y no se vuelve a mostrar. Google parece aceptar también un secreto erróneo: compruebe en Analytics que el evento llega.',
        secretRemove: 'Quitar el secreto',
        secretRemoveText:
            'Los registros dejan de enviarse a Analytics, salvo que el entorno del servidor tenga un secreto.',
        site: 'Propiedad',
        siteHint:
            'sc-domain:example.com para un dominio o https://example.com/ para una dirección. La cuenta de servicio necesita acceso completo para enviar sitemaps.',
        gtmAccount: 'ID de la cuenta',
        gtmContainer: 'ID del contenedor',
        gtmHint:
            'Los dos números de la dirección de Tag Manager: accounts/…/containers/… (no GTM-…). La cuenta de servicio necesita el permiso de Publicar.',
        test: 'Probar la conexión',
        testOk: 'Conectado: {detail}',
        testFailed: 'No conectado',
        unsaved: 'Guarde primero; la prueba usa los valores guardados.',
        ready: 'Configurado, sin probar',
        verified: 'Conexión correcta',
        broken: 'Error de conexión',
        checkedAt: 'Última respuesta: {time}',
        answered: 'Google ha respondido.',
        notReady: 'Incompleto',
    },
};
export default google;

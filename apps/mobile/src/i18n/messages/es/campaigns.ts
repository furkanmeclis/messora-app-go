import type { Messages } from '../en';

const campaigns: Messages['campaigns'] = {
    title: 'Campañas',
    create: 'Nueva campaña',
    filter: 'Estado',
    emptyTitle: 'Aún no hay campañas',
    emptyBody: 'Envíe una plantilla aprobada a una etiqueta, grupo o segmento.',
    emptyFiltered: 'Ninguna campaña con este filtro',
    selectOne: 'Seleccione una campaña para ver su progreso.',
    search: 'Buscar campañas',
    noResults: 'Ninguna campaña coincide con la búsqueda.',
    open: 'Abrir',
    more: 'Acciones de la campaña',
    status: {
        draft: 'Borrador',
        scheduled: 'Programada',
        preparing: 'Preparando',
        running: 'Enviando',
        paused: 'En pausa',
        paused_limit: 'Esperando al límite',
        completed: 'Completada',
        cancelled: 'Cancelada',
        failed: 'Fallida',
    },
    resends: {
        status: 'Enviada, quedan reintentos',
        count: 'Se reintentará más tarde con {count} persona|Se reintentará más tarde con {count} personas',
        next: 'próximo intento {at}',
        why: 'Meta limita cuántos mensajes de marketing recibe una persona. A estas personas se les vuelve a enviar automáticamente.',
        plan: {
            title: 'Personas aplazadas por Meta',
            intro: 'Meta limita cuántos mensajes de marketing recibe una persona y aplaza algunos. ¿Cuándo se debe volver a intentar con estas personas?',
            auto: 'Automáticamente',
            autoHint: '24 horas después del aplazamiento',
            at: 'Elegir fecha y hora',
            atHint: 'Como mínimo 24 horas después',
            off: 'No volver a intentar',
            offHint: 'La campaña termina al acabar el envío',
            when: 'Próximo intento',
            attempts: '¿Cuántos intentos más como máximo?',
            attemptsValue: '{count} intento|{count} intentos',
            attemptsHint:
                'Si Meta vuelve a aplazarlos, el segundo intento es un día después.',
            until: 'Fecha límite',
            untilHint:
                'Después de esta fecha nadie recibe mensajes de esta campaña, ni siquiera quien aún espera el primero.',
            rules: 'Las horas de silencio, los consentimientos y los límites de envío también se aplican a los intentos posteriores.',
            sumAuto:
                'Nuevo intento automático 24 horas después del aplazamiento',
            sumAt: 'Próximo intento {at}',
            sumOff: 'Sin nuevos intentos',
            sumAttempts:
                'como máximo {count} intento más|como máximo {count} intentos más',
            sumUntil: 'fecha límite {at}',
            change: 'Cambiar el plan',
            dialogTitle: 'Planificar los intentos posteriores',
            save: 'Guardar el plan',
            saved: 'Plan guardado.',
            ended: 'La campaña ha terminado.',
            endNow: 'Terminar la campaña',
            offEnds:
                'No se volverá a intentar con {count} persona y la campaña termina enseguida.|No se volverá a intentar con {count} personas y la campaña termina enseguida.',
            offLater:
                'No se volverá a intentar con las personas aplazadas. La campaña termina cuando se haya enviado el mensaje a todas las demás.',
            eAt: 'Elija una hora dentro de 24 horas como mínimo y 30 días como máximo.',
            eUntil: 'La fecha límite debe ser posterior al próximo intento y como máximo dentro de 31 días.',
        },
    },
    rowProgress: '{done} de {total} procesados',
    recipients: '{count} destinatario|{count} destinatarios',
    scheduledFor: 'Empieza {when}',
    eta: 'Quedan unos {time}',
    rate: '{rate} mensajes/s',
    units: {
        h: 'h',
        min: 'min',
        s: 's',
    },
    live: 'En directo',
    progress: 'Progreso',
    stats: {
        total: 'Destinatarios',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        failed: 'Fallidos',
        skipped: 'Omitidos',
        pending: 'Pendientes',
        replied: 'Respondidos',
    },
    suggested: {
        viaApi: 'Creada a través de la API',
        viaKey: 'Creada a través de la API: {key}',
        at: 'Inicio sugerido: {date}',
        hint: 'La campaña no empieza sola a esa hora. Revísela y prográmela o iníciela ahora.',
        passed: 'La hora de inicio sugerida ya ha pasado: {date}',
        passedHint: 'Elija otra hora o inicie la campaña ahora.',
        chosen: 'La hora sugerida está seleccionada ({date}). Puede cambiarla.',
    },
    details: 'Detalles',
    template: 'Plantilla',
    number: 'Número de envío',
    audience: 'Audiencia',
    audienceAll: 'Todos los contactos',
    audienceTag: 'Etiqueta',
    audienceGroup: 'Grupo',
    audienceSegment: 'Segmento',
    audienceContacts: 'Contactos seleccionados',
    audiencePrevious: 'No alcanzados por una campaña anterior',
    createdAt: 'Creada',
    startedAt: 'Iniciada',
    finishedAt: 'Finalizada',
    endedLastDate:
        'La fecha límite de la campaña ha pasado. Las personas a las que no les había llegado el turno no la recibieron.',
    endedOffer:
        'La oferta terminó antes de que acabara la campaña, así que las personas restantes no la recibieron.',
    endedDisconnected:
        'El plazo de la campaña terminó mientras WhatsApp estaba desconectado. La oferta ya había terminado, así que las personas restantes no la recibieron.',
    pausedReason: {
        iys_unavailable: 'No se pudo contactar con İYS',
        manual: 'Pausada por un miembro del equipo.',
        messaging_limit: 'Esperando al límite de mensajes; se reanuda sola.',
        offer_expired: 'La oferta vinculada ha finalizado.',
        channel_disconnected:
            'WhatsApp se desconectó. Continúa sola con las personas restantes cuando la cuenta vuelve a estar conectada.',
        template_category_changed:
            'Meta ha cambiado la categoría de la plantilla; falta su aprobación.',
        template_category_unverified:
            'No se ha podido consultar a Meta la categoría de la plantilla.',
        template_unavailable:
            'WhatsApp está conectado de nuevo, pero allí falta la plantilla o no está aprobada.',
        system: 'Pausada por Messora.',
        spam_protection:
            'Pausada por la protección de campañas (señales de spam y calidad).',
        quiet_hours:
            'Esperando a que terminen las horas de silencio; se reanuda sola.',
        contact_limit:
            'Se alcanzó el límite de contactos del espacio de trabajo y todas las personas que faltan son nuevas. No continúa sola: reanúdela cuando haya espacio, o cancélela y cree una campaña nueva con una audiencia sin personas nuevas.',
        subscription_read_only: 'El espacio de trabajo es de solo lectura.',
        message_balance:
            'Pausada por la antigua comprobación del saldo de mensajes; puede reanudarla.',
        other: 'En pausa: {reason}',
    },
    buttons: {
        title: 'Automatizaciones de los botones',
        question: '¿Ejecutarlas en esta campaña?',
        yes: 'Sí, ejecutarlas',
        no: 'No',
        noneCanRun:
            'Estas automatizaciones no pueden ejecutarse. La campaña se envía igualmente y las respuestas llegan a la bandeja de entrada.',
        unread: 'No se pudieron leer las automatizaciones de los botones. Si inicia ahora, no se ejecutarán en esta campaña.',
        results: 'Botones',
        resultsOn:
            'El primer toque en un botón inicia su automatización una vez por persona.',
        resultsOff:
            'Las automatizaciones de los botones están desactivadas en esta campaña; los toques se cuentan igualmente.',
        missing: 'Elija si deben ejecutarse.',
        started: '{name}: iniciada {count} veces',
        state: {
            inactive:
                'La automatización está desactivada: no se ejecutará hasta que se active',
            deleted: 'La automatización se eliminó: no se ejecutará',
            button_missing: 'La plantilla ya no tiene este botón',
        },
    },
    category: {
        title: 'Meta ha cambiado la categoría de la plantilla',
        moved: 'Categoría: {from} → {to}',
        cost: 'Coste estimado: {from} → {to}',
        spent: 'Coste hasta ahora: {amount}',
        remaining: 'Personas restantes: {count}',
        eligible: 'Se les puede enviar en esta categoría: {count}',
        remainingCost: 'Coste estimado restante: {from} → {to}',
        noCost: 'no se puede estimar',
        confirm: 'Enviar como {category}',
        marketingRules:
            'Si continúa como marketing, se vuelve a comprobar el consentimiento de marketing e İYS de todas las personas restantes; a quien no lo tenga no se le envía nada.',
    },
    resumesAt: 'Se reanuda {when}',
    actions: {
        start: 'Iniciar',
        pause: 'Pausar',
        resume: 'Reanudar',
        cancel: 'Cancelar campaña',
        delete: 'Eliminar',
    },
    confirm: {
        startTitle: '¿Iniciar la campaña?',
        startBody:
            '{count} destinatarios reciben el mensaje de inmediato. Puede pausar o cancelar durante el envío, pero los mensajes enviados no se pueden recuperar.',
        cancelTitle: '¿Cancelar la campaña?',
        cancelBody:
            'Se descartarán los destinatarios a los que aún no se ha enviado. Esta acción no se puede deshacer.',
        deleteTitle: '¿Eliminar la campaña?',
        deleteBody: 'También se eliminarán sus estadísticas.',
        startBodyAll:
            'Toda la audiencia recibe el mensaje de inmediato. Puede pausar o cancelar durante el envío, pero los mensajes enviados no se pueden recuperar.',
    },
    done: {
        start: 'Campaña iniciada',
        pause: 'Campaña pausada',
        resume: 'Campaña reanudada',
        cancel: 'Campaña cancelada',
        delete: 'Campaña eliminada',
    },
    readOnly:
        'El espacio de trabajo es de solo lectura por ahora: no se pueden iniciar ni reanudar campañas.',
    showAnalytics: 'Analítica',
    wizard: {
        iys: {
            title: 'İYS (números turcos)',
            counts: '{inScope} números turcos (+90); {unconsented} sin consentimiento de marketing registrado.',
            consentedOnly: 'Enviar solo a quienes dieron su consentimiento',
            consentedOnlyHint:
                'Se omiten los números turcos sin consentimiento registrado; todos los demás reciben el mensaje.',
            gateTitle: 'Regla de İYS para números turcos',
            gateBody:
                'Las plantillas de marketing solo van a números turcos (+90) con la extensión İYS o un consentimiento registrado. Tu empresa sigue siendo responsable del consentimiento de las personas a las que escribes.',
            openMarket: 'Abrir İYS en el Mercado',
            consentedOnlySet:
                'Solo quienes dieron su consentimiento recibirán esta campaña. Iníciala de nuevo.',
            checked:
                'İYS: {ret} rechazos, {unknown} sin registro, {unavailable} se comprueban al iniciar.',
        },
        title: 'Nueva campaña',
        next: 'Siguiente',
        startShort: 'Iniciar',
        scheduleShort: 'Programar',
        sendLater: 'Enviar más tarde',
        steps: {
            basics: 'Datos básicos',
            audience: 'Audiencia',
            template: 'Plantilla',
            variables: 'Variables',
            review: 'Revisar y enviar',
        },
        name: 'Nombre de la campaña',
        namePlaceholder: 'Rebajas de invierno',
        number: 'Enviar desde',
        noNumbers:
            'No hay ningún número de teléfono conectado. Conecte uno en el panel web.',
        audienceKind: 'Quién la recibe',
        preview: 'Vista previa',
        when: 'Cuándo',
        inAnHour: 'En una hora',
        tomorrowMorning: 'Mañana a las 09:00',
        eligible: 'Lo recibirán',
        estimate: 'Duración estimada',
        finishAt: 'Termina hacia {when}',
        checking: 'Comprobando la audiencia…',
        saveDraft: 'Guardar como borrador',
        schedule: 'Programar campaña',
        missing: {
            resendAt:
                'Elija una hora dentro de 24 horas como mínimo y 30 días como máximo.',
            resendUntil:
                'La fecha límite debe ser posterior al próximo intento y como máximo dentro de 31 días.',
            name: 'Dé un nombre a la campaña.',
            number: 'Elija el número de envío.',
            audience: 'Elija quién la recibe.',
            template: 'Elija una plantilla.',
            values: 'Elija un campo o escriba un texto.',
            schedule: 'Elija una hora futura.',
            classes: 'Elija al menos un motivo.',
            notApproved: 'Meta no ha aprobado esta plantilla. Elija otra.',
            file: 'Elija el archivo.',
            location: 'Indique la latitud y la longitud.',
            expiration:
                'La oferta debe terminar después del inicio de la campaña.',
        },
        reason: {
            iys_required: 'Sin consentimiento; İYS requerido',
            iys_ret: 'Rechazado en İYS',
            iys_unknown: 'Sin registro en İYS',
            iys_unavailable: 'İYS no disponible',
            iys_no_consent: 'Sin consentimiento',
            opted_out: 'Dado de baja',
            meta_marketing_stopped: 'Marketing detenido en WhatsApp',
            undeliverable: 'Número no entregable',
            opt_out_requested: 'Pidió la baja',
            consent_unknown: 'Sin consentimiento registrado',
            replied_after_opt_out: 'Volvió a escribir tras darse de baja',
            authentication_needs_phone:
                'Los códigos de un solo uso necesitan un teléfono',
            no_whatsapp_id: 'No se le puede escribir por WhatsApp',
        },
        kinds: {
            segment: 'Un segmento',
            group: 'Un grupo',
            tag: 'Una etiqueta',
            all: 'Todos los contactos',
            previous: 'No alcanzados antes',
        },
        stepHints: {
            basics: 'Ponga nombre a la campaña y elija el número desde el que se envía.',
            audience:
                'Quién recibe la campaña. Los contactos dados de baja siempre se omiten.',
            template: 'Elija qué enviar. Meta debe aprobar antes la plantilla.',
            variables:
                'Elija qué va en cada variable. La vista previa muestra un contacto real de su audiencia.',
            review: 'Revíselo todo y después guarde como borrador, inicie ahora o programe.',
        },
        kindHints: {
            segment: 'Contactos que cumplen reglas guardadas, siempre al día',
            group: 'Una lista de contactos que usted creó',
            tag: 'Todos los que tienen una etiqueta concreta',
            all: 'Todos los que no se han dado de baja',
            previous:
                'Vuelva a intentarlo con quienes no alcanzó una campaña finalizada',
        },
        none: {
            segment: 'Aún no hay segmentos.',
            group: 'Aún no hay grupos.',
            tag: 'Aún no hay etiquetas.',
        },
        noMatch: 'Sin resultados.',
        showAll: 'Mostrar todos ({count})',
        aboutContacts: 'Unos {count} contactos',
        skipsNote:
            'Los duplicados y los contactos sin consentimiento se omiten al iniciar.',
        nameHint: 'Solo lo ve su equipo.',
        continueTo: 'Continuar: {step}',
        previewFor: 'Vista previa para {name}',
        previewNext: 'Mostrar otro contacto',
        previewLoading: 'Buscando un contacto de su audiencia…',
        previewNobody:
            'No hay ningún contacto de esta audiencia que mostrar; los campos quedan vacíos.',
        forecast: 'Antes de enviar',
        ofTotal: 'de {total} contactos de la audiencia',
        newContacts:
            'Contactos nuevos en esta audiencia: {count}. Aún no cuentan en su espacio de trabajo; contarán cuando les escriba (ahora {used} de {limit}).',
        overContactLimit:
            'Esta campaña supera el límite de contactos de su espacio de trabajo: el límite es {limit}, hay {used} en uso y {count} serían nuevos. Reduzca la audiencia o pida a un propietario que libere espacio.',
        nobody: 'Nadie de esta audiencia puede recibirlo.',
        blockedTitle: '{count} contactos quedan fuera',
        warnedTitle: '{count} de ellos no tienen consentimiento registrado',
        sendNow: 'Enviar ahora',
        sendNowHint: 'Empieza en cuanto confirme',
        sendLaterHint: 'Empieza sola a la hora elegida',
        summary: 'Sus elecciones',
        cannotStart:
            'Puede guardar el borrador; lo enviará alguien con permiso para iniciar campañas.',
        notSaved: 'No se ha guardado la campaña',
        draftSaved: 'Borrador guardado',
        scheduled: 'Campaña programada',
        startCampaign: 'Iniciar campaña',
    },
    analytics: {
        title: 'Analítica',
        pick: 'Mostrando',
        pickTitle: '¿Qué desea ver?',
        noCampaigns:
            'La analítica aparecerá aquí cuando se haya enviado una campaña.',
        reactions: 'Reacciones',
        breakdown: 'Resultados por grupo',
        dimension: {
            tag: 'Etiqueta',
            group: 'Grupo',
            segment: 'Segmento',
            contact_type: 'Tipo de contacto',
        },
        noBreakdown: 'No hay datos para este desglose.',
        forecast: 'Previsión frente a real',
        forecastValue: 'Previsión {forecast} · real {actual}',
        provisional: 'Aún en curso: las cifras son provisionales.',
        quality: 'Calidad en Meta',
        metric: {
            eligible: 'Aptos',
            sent: 'Enviados',
            delivered: 'Entregados',
            read: 'Leídos',
            replied: 'Respondidos',
            positive: 'Positivas',
            negative: 'Negativas',
            neutral: 'Neutras',
            opted_out: 'Bajas',
        },
        all: 'Todas las campañas',
        allHint: 'Todo lo que envió en un período',
        period: 'Período',
        days: '{count} día|{count} días',
        partOf: '{part} de {whole}',
        nothingInPeriod: 'Ninguna campaña empezó en este período.',
        nothingSent: 'Aún no se ha enviado nada',
        comeBack: 'Los números aparecen aquí en cuanto salgan mensajes.',
        capped: 'Solo se incluyen las {count} campañas creadas más recientemente.',
        sentMessages: 'Mensajes enviados: {count}',
        byStartDay:
            'Según el día en que empezó la campaña. Toque una columna para ver su número.',
        byStartWeek:
            'Según la semana en que empezó la campaña. Toque una columna para ver su número.',
        inPeriod: '{count} campaña|{count} campañas',
        summary:
            '{sent} enviados de {recipients} destinatarios · {failed} fallidos',
        overTime: 'A lo largo del tiempo',
        touchHint: 'Toque una columna para ver su número.',
        activity: {
            measures: 'Medidas',
            range: 'Período',
            ranges: {
                first_hour: 'Primera hora',
                first_day: 'Primeras 24 horas',
                all: 'Todo',
                custom: 'Personalizado',
            },
            interval: 'Intervalo',
            auto: 'Automático',
            autoNow: 'Automático ({interval})',
            intervals: {
                '1m': '1 minuto',
                '5m': '5 minutos',
                '10m': '10 minutos',
                '30m': '30 minutos',
                '1h': '1 hora',
                '1d': '1 día',
            },
            every: {
                '1m': 'Minuto a minuto',
                '5m': 'Cada 5 minutos',
                '10m': 'Cada 10 minutos',
                '30m': 'Cada 30 minutos',
                '1h': 'Hora a hora',
                '1d': 'Día a día',
            },
            cumulative: 'Acumulado',
            from: 'Desde',
            to: 'Hasta',
            apply: 'Mostrar',
            endFirst: 'El final debe ser posterior al inicio.',
            tooLong: 'Un período tiene como máximo 366 días.',
            outside: 'Fuera de este período: {list}',
            zone: 'Horas en la zona horaria del espacio de trabajo: {zone}.',
            touch: 'Toque el gráfico para ver los números de un intervalo.',
        },
        reactionsHint:
            'Según los botones de la plantilla tal como los clasificó, o asignadas a mano.',
        noGroup: 'Ninguno',
        cost: 'Coste',
        aiCost: 'Coste de Ora',
        costHint:
            'Estimación según la tarifa de Meta. Prevalece la factura de Meta.',
        qualityHint:
            'Una calidad baja puede reducir su límite de envío o pausar la plantilla.',
        aiCredits: '{credits} créditos de Ora',
    },
    unreached: {
        temporary: 'Error temporal',
        rejected_by_meta: 'Rechazado por Meta',
        ecosystem_limit: 'Límite de marketing por usuario de Meta',
        undeliverable: 'Número no entregable',
        permanent: 'Error permanente',
        never_sent: 'Nunca enviado / cancelado',
        user_stopped_marketing: 'Marketing detenido en WhatsApp',
        blocked_by_consent: 'Bloqueado por consentimiento',
    },
    unreachedHint: {
        temporary:
            'Meta siguió devolviendo errores temporales; volver a intentarlo más tarde suele funcionar.',
        rejected_by_meta:
            'Meta rechazó el mensaje (p. ej., un problema de la plantilla o del número en ese momento).',
        ecosystem_limit:
            'Meta retuvo el mensaje de marketing para este cliente (131049). Espere al menos un día.',
        undeliverable:
            'Meta no pudo entregar al número (131026). Normalmente no tiene sentido reintentarlo.',
        permanent:
            'Problema de cuenta, de carga útil o de variable ausente por nuestra parte; corríjalo antes de reintentar.',
        never_sent: 'La campaña se canceló o detuvo antes de enviarlos.',
        user_stopped_marketing:
            'El cliente detuvo su marketing en WhatsApp; no se le puede dirigir.',
        blocked_by_consent:
            'Las reglas de consentimiento bloquean a estos clientes; no se les puede dirigir.',
    },
    previous: {
        classes: 'A quién volver a dirigirse',
        none: 'Aún no hay campañas finalizadas.',
        hardBlocks:
            'Los contactos que detuvieron su marketing en WhatsApp o no dieron su consentimiento nunca se incluyen.',
    },
    forecast: {
        cost: 'Coste estimado de Meta',
        noCapacity: 'Ahora mismo el número no tiene capacidad.',
        failed: 'No se ha podido calcular la previsión.',
        loading: 'Calculando la previsión…',
        windows:
            'Hoy se puede escribir a {remaining} clientes nuevos más: el envío necesita {windows} ventanas de 24 horas.',
        rates: 'Rendimiento esperado',
        free: '{count} gratis',
        notInRateCard: '{count} sin precio conocido (no incluidos)',
        costHint:
            'Estimación según los países de los destinatarios, la categoría de la plantilla y la tarifa de Meta.',
        basedOn:
            'Según {count} de sus campañas completadas.|Según {count} de sus campañas completadas.',
    },
    failures: {
        '130472':
            'No entregado: la persona forma parte de un experimento de Meta sobre mensajes de marketing.',
        '131026':
            'No entregado: puede que el número no esté en WhatsApp o que no pueda recibir mensajes.',

        '131037':
            'No enviado: Meta no ha aprobado el nombre visible del número. Verá su estado en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
        '131047':
            'Se ha cerrado la ventana de respuesta de 24 horas. Envíe una plantilla para volver a escribir.',
        '131048':
            'Meta limitó los envíos de este número. Según Meta, puede ocurrir cuando mensajes anteriores se bloquearon o se marcaron como spam.',
        '131049':
            'Meta no ha entregado este mensaje porque la persona ha recibido muchos mensajes de marketing.',
        '131050':
            'La persona ha desactivado los mensajes de marketing en WhatsApp.',
        '131051': 'Este tipo de mensaje no es compatible.',
        '131053':
            'No se ha podido subir el archivo multimedia. Compruebe el tipo y el tamaño del archivo.',
        '131056':
            'Demasiados mensajes a esta persona en poco tiempo. Vuelva a intentarlo en breve.',
        '131062':
            'WhatsApp no acepta este tipo de mensaje para personas que ocultan su número de teléfono. Envíe otro tipo de mensaje.',
        '132000':
            'El número de variables de la plantilla no coincide con los valores enviados.',
        '132001':
            'La plantilla no existe en este idioma o todavía no está aprobada.',
        '132015': 'Meta ha pausado la plantilla por su baja calidad.',
        '132016':
            'Meta ha desactivado la plantilla de forma definitiva por su baja calidad.',
        CONTACT_NOT_REACHABLE:
            'Esta persona oculta su número de teléfono y todavía no se le puede escribir desde este número de WhatsApp. Espere a que escriba a este número o envíe desde el número al que escribió.',
        TEMPLATE_NEEDS_PHONE:
            'Las plantillas con códigos de un solo uso solo se pueden enviar a un número de teléfono, y esta persona oculta el suyo. Use otro tipo de plantilla.',
    },
    filters: {
        all: 'Todas',
        ongoing: 'En curso',
        scheduled: 'Programadas',
        draft: 'Borradores',
        completed: 'Completadas',
        stopped: 'Canceladas o fallidas',
    },
    endedOn: 'Finalizó: {when}',
    startedOn: 'Iniciada: {when}',
    createdOn: 'Creada: {when}',
    failedCount: '{count} mensaje fallido|{count} mensajes fallidos',
    results: 'Resultados',
    shareOf: {
        sent: 'Proporción de los destinatarios aptos',
        delivered: 'Proporción de los mensajes enviados',
        read: 'Proporción de los mensajes entregados; las confirmaciones de lectura se pueden desactivar',
        replied: 'Proporción de los mensajes entregados',
        failed: 'Proporción de los destinatarios aptos',
    },
    analyticsHint: 'Por hora, reacciones, coste y grupos',
    draftHint: 'Un borrador: aún no se ha enviado nada.',
    lastErrorTitle: 'Hubo un problema durante el envío',
    deleteCampaign: 'Eliminar campaña',
    message: 'Mensaje',
    messageFor: 'Así lo ve {name}',
    templateGone:
        'La plantilla ya no existe, por lo que no se puede mostrar el mensaje.',
    unreachedTitle: 'No alcanzados: {count}',
    unreachedOther: 'No entregado',
    failedPeople: 'Mensajes fallidos',
    health: {
        title: 'Salud del envío',
        footer: 'Meta no indica qué cliente bloqueó o denunció a la empresa. Estas son las señales que ofrece.',
        stoppedTitle: 'Una señal de peligro detuvo esta campaña',
        stoppedWarning: 'Detenida porque Meta aplazó muchos mensajes',
        runningTitle: 'Meta está aplazando muchos mensajes',
        running: 'La campaña continúa; es solo un aviso.',
        rules: {
            error_131048:
                'Meta limitó los envíos de este número (131048). Según Meta, puede ocurrir cuando mensajes anteriores se bloquearon o se marcaron como spam.',
            account_restriction: 'Meta restringió la cuenta ({event}).',
            deferred_rate:
                'Meta aplazó a otro día a {count} de las últimas {attempts} personas (131049): {rate}, umbral {threshold}.',
            deferred_rate_all:
                'Meta aplazó a otro día a {count} de las {attempts} personas desde que empezó o se reanudó el envío (131049): {rate}, umbral {threshold}.',
            ecosystem_rate:
                'El {rate} de los últimos {attempts} mensajes fue aplazado por Meta o iba a personas que habían desactivado el marketing (131049 y 131050 juntos, una regla anterior; umbral {threshold}).',
            opt_out_rate:
                '{count} de las últimas {attempts} personas se dieron de baja después de esta campaña: {rate}, umbral {threshold}.',
            opt_out_rate_all:
                '{count} de las {attempts} personas desde que empezó o se reanudó el envío se dieron de baja después de esta campaña: {rate}, umbral {threshold}.',
            number_quality: 'La calidad del número es {quality}.',
            number_quality_fell:
                'La calidad del número bajó de {from} a {quality} durante la campaña.',
            template_paused: 'Meta detuvo la plantilla (estado: {status}).',
            template_quality: 'La calidad de la plantilla es {quality}.',
            template_quality_fell:
                'La calidad de la plantilla bajó de {from} a {quality} durante la campaña.',
        },
        advice: {
            error_131048:
                'No continúe de inmediato. Revise el público y el texto, escriba solo a quienes esperan sus mensajes y vuelva a empezar con un grupo pequeño.',
            account_restriction:
                'Abra primero WhatsApp Manager, vea qué está restringido y resuélvalo allí.',
            deferred_rate:
                'No es una penalización: Meta limita cuánto marketing recibe cada persona y la proporción cambia de una lista a otra. Messora vuelve a intentarlo con estas personas al cabo de 24 horas como mínimo.',
            opt_out_rate:
                'Antes de continuar, revise a quién escribe, con qué frecuencia y con qué texto.',
            number_quality:
                'Espere a que la calidad se recupere. Meta tiene en cuenta los últimos 7 días, sobre todo los más recientes.',
            template_paused:
                'Meta no envía esta plantilla ahora. Espere a que vuelva a estar activa o cree una campaña nueva con otra plantilla.',
            template_quality:
                'Mejore el texto o elija otra plantilla antes de continuar.',
        },
        resumeTitle: '¿Reanudar a pesar de la señal de peligro?',
        resumeBody:
            'Una señal de peligro detuvo esta campaña. Continuar sin corregir la causa puede reducir la calidad del número o provocar restricciones en la cuenta.',
        signals: {
            spam_limit: 'Envíos limitados por Meta (131048)',
            account_restriction: 'Restricción de la cuenta',
            template_status: 'Estado de la plantilla',
            number_quality: 'Calidad del número',
            template_quality: 'Calidad de la plantilla',
            opt_out: 'Bajas después de esta campaña',
            deferred: 'Aplazados por Meta (131049)',
            marketing_off: 'Ya habían desactivado el marketing (131050)',
        },
        levels: {
            ok: 'Bien',
            warning: 'Aviso',
            danger: 'Peligro',
            unknown: 'Desconocido',
        },
        ofPeople: '{count} de {attempts} personas',
        none: 'Ninguna',
        history:
            'Esta campaña {rate}, sus {campaigns} campañas anteriores en conjunto {average}.',
        noHistory:
            'No hay suficientes campañas anteriores para comparar: hacen falta {needed} terminadas de esta categoría de plantilla con al menos 50 personas cada una; hay {campaigns}.',
    },
};
export default campaigns;

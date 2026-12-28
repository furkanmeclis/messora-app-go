import type { Messages } from '../en';

const analytics: Messages['analytics'] = {
    title: 'Centro de análisis',
    description:
        'Resultados desde el envío hasta la respuesta y coste de los mensajes. Los pedidos y los ingresos no se miden; siga las ventas en su propio sistema.',
    tabs: {
        overview: 'Resumen',
        cost: 'Coste',
        quality: 'Salud del envío',
        breakdowns: 'Desgloses',
        forecast: 'Previsión y realidad',
        reports: 'Informes',
    },
    source: {
        meta: 'Informado por Meta',
        system: 'Calculado por Messora',
        metaHint:
            'Los estados de entrega, los errores y la categoría de precios vienen de Meta.',
        systemHint:
            'La audiencia, las respuestas, las reacciones, las bajas, las previsiones y los costes según sus tarifas los calcula Messora.',
    },
    metrics: {
        audience: 'Audiencia',
        eligible: 'Aptos',
        blocked: 'Bloqueados por consentimiento',
        pending: 'Pendientes',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        failed: 'Fallidos',
        rejected: 'Rechazados por Meta',
        unknown: 'Desconocidos',
        replied: 'Respondieron',
        positive: 'Positivos',
        negative: 'Negativos',
        neutral: 'Neutros',
        opted_out: 'Bajas',
        err_131048: 'Meta limitó los envíos del número (131048)',
        err_131049: 'Meta lo aplazó a otro día (131049)',
        err_131050: 'Ya había desactivado el marketing en WhatsApp (131050)',
    },
    rates: {
        title: 'Tasas',
        sent: 'Enviados / aptos',
        delivery: 'Entregados / enviados',
        read: 'Leídos / entregados',
        reply: 'Respondieron / entregados',
        positive: 'Positivos / entregados',
        negative: 'Negativos / entregados',
        opt_out: 'Bajas / entregados',
    },
    funnel: {
        title: 'De la audiencia a la respuesta',
        hint: 'Las barras se comparan con la audiencia. Porcentajes: enviados sobre aptos, entregados sobre enviados, leídos y respuestas sobre entregados.',
    },
    reactions: {
        title: 'Reacciones',
        empty: 'Aún no hay reacciones.',
        unclassified:
            '1 respuesta aún sin clasificar|{count} respuestas aún sin clasificar',
    },
    hourly: {
        title: 'Hora a hora',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        replied: 'Respondieron',
        failed: 'Fallidos',
        empty: 'Aún no se ha enviado nada.',
        hour: 'Hora',
    },
    reactionMap: {
        title: 'Asignación positiva / negativa',
        description:
            'Etiquete los botones de respuesta rápida de la plantilla. Un botón pulsado etiqueta al destinatario (cálculo del sistema); una etiqueta manual siempre prevalece.',
        button: 'Botón',
        none: 'No se cuenta',
        save: 'Guardar asignación',
        saved: 'Asignación guardada; las pulsaciones anteriores se han vuelto a etiquetar.',
        noButtons: 'Esta plantilla no tiene botones de respuesta rápida.',
        custom: 'Otra carga útil',
        add: 'Añadir',
    },
    cost: {
        categories: {
            marketing: 'Marketing',
            utility: 'Utilidad',
            authentication: 'Autenticación',
            authentication_international: 'Autenticación (internacional)',
            service: 'Servicio',
        },
        types: {
            regular: 'Con cargo',
            free_customer_service: 'Gratis: atención al cliente',
            free_entry_point: 'Gratis: punto de entrada',
        },
        ai: 'Coste de IA',
        aiHint: 'Solicitudes de IA atribuidas a la campaña (respuestas a ella dentro de la ventana de atribución).',
        aiUsage:
            '{requests} solicitudes de IA · {tokens} tokens · {conversations} conversaciones',
        aiUsageCredits:
            '{requests} solicitudes de IA · {conversations} conversaciones',
        credits: '{credits} créditos de IA',
        total: 'Coste total (Meta + IA)',
        estimate: 'Coste de Meta (total estimado)',
        estimateHint:
            'Cada mensaje con cargo × el precio de su tabla de tarifas.',
        priced: '{priced} de {total} mensajes enviados tienen precio.',
        unpriced:
            '1 mensaje no tiene precio en la tabla de tarifas.|{count} mensajes no tienen precio en la tabla de tarifas.',
        byCategory: 'Por categoría de precios',
        category: 'Categoría',
        type: 'Tipo',
        messages: 'Mensajes',
        amount: 'Importe',
        reconciled: 'Coste diario informado por Meta para el número',
        reconciledHint:
            'Los totales diarios de Meta para el número remitente en los días de la campaña. Incluyen todos los mensajes del número, no solo los de esta campaña.',
        noReconciled: 'Meta aún no ha informado de estos días.',
        day: 'Día',
        volume: 'Mensajes',
        unknown: 'Desconocido',
        atLeast: 'Al menos {amount}',
    },
    quality: {
        noSpamReports:
            'Meta no indica qué cliente bloqueó o denunció a la empresa. Estas son las señales que ofrece.',
        timeline: 'Cronología de calidad',
        noEvents: 'No hubo eventos de calidad ni de cuenta durante la campaña.',
        kinds: {
            quality_rating_change: 'Calidad del número {from} → {to}',
            template_change:
                'Plantilla {template}: {statusFrom} → {statusTo}, calidad {qualityFrom} → {qualityTo}',
            message_template_quality_update:
                'Actualización de calidad de la plantilla',
            other: '{kind}',
        },
    },
    breakdown: {
        group: 'Grupo',
        segment: 'Segmento',
        tag: 'Etiqueta',
        contact_type: 'Tipo de contacto',
        attribute: 'Atributo',
        attributeKey: 'Clave del atributo',
        show: 'Mostrar',
        name: 'Nombre',
        none: '(ninguno)',
        empty: 'No hay destinatarios en este desglose.',
        recipients: 'Destinatarios',
        sent: 'Enviados',
        delivered: 'Entregados',
        read: 'Leídos',
        replied: 'Respondieron',
        positive: 'Positivos',
        negative: 'Negativos',
        opted_out: 'Bajas',
        cost: 'Coste',
        chart: 'Entregados, leídos y respondidos por grupo',
    },
    forecast: {
        title: 'Análisis previo al lanzamiento',
        loading: 'Calculando la previsión…',
        failed: 'No se ha podido calcular la previsión.',
        eligible: 'Lo recibirán',
        blocked: 'Bloqueados',
        duration: 'Duración estimada',
        finish: 'Fin estimado',
        noCapacity: 'Ahora mismo el número no tiene capacidad.',
        share: 'Parte del número',
        sharePerSecond:
            'Envío a {rate}; el número dispone de {capacity} para campañas.',
        others: '1 campaña más en curso comparte el número.|{count} campañas más en curso comparten el número.',
        windows:
            'Hoy se puede escribir a {remaining} clientes nuevos más: el envío necesita {windows} ventanas de 24 horas.',
        limitFits: 'Cabe en el límite de mensajes (quedan {remaining}).',
        noLimit: 'Sin límite de mensajes.',
        cost: 'Coste estimado de Meta',
        notInRateCard:
            'No hay precio en la tabla de tarifas para 1 destinatario.|No hay precio en la tabla de tarifas para {count} destinatarios.',
        free: '{count} gratis: hay una conversación de 24 horas abierta',
        costHint:
            'Según su tabla de tarifas, por país del destinatario y categoría de la plantilla. Meta solo cobra los mensajes entregados.',
        rates: 'Rendimiento esperado',
        insufficient:
            'No hay historial suficiente para prever el rendimiento: {campaigns}/{campaignsNeeded} campañas completadas y {recipients}/{recipientsNeeded} destinatarios con esta categoría de plantilla.',
        basedOn:
            'Basado en {count} campañas completadas ({recipients} destinatarios).',
        expected: 'Esperado',
        snapshotNote: 'La previsión se fija cuando se inicia la campaña.',
    },
    fva: {
        title: 'Previsión y realidad',
        live: 'En directo: la campaña sigue en curso.',
        final: 'Cifras finales.',
        none: 'No se guardó ninguna previsión para esta campaña (se inició antes de que existieran las previsiones).',
        metric: 'Métrica',
        forecast: 'Previsión',
        actual: 'Real',
        delta: 'Diferencia',
        storedAt: 'Previsión fijada el {date}.',
        insufficient:
            'No se previó el rendimiento: no había historial suficiente.',
        names: {
            total: 'Audiencia',
            eligible: 'Aptos',
            blocked: 'Bloqueados',
            sent: 'Enviados',
            delivered: 'Entregados',
            read: 'Leídos',
            replied: 'Respondieron',
            positive: 'Positivos',
            negative: 'Negativos',
            opted_out: 'Bajas',
            sent_rate: 'Tasa de envío',
            delivery_rate: 'Tasa de entrega',
            read_rate: 'Tasa de lectura',
            reply_rate: 'Tasa de respuesta',
            positive_rate: 'Tasa positiva',
            opt_out_rate: 'Tasa de bajas',
            cost: 'Coste de Meta',
            duration_seconds: 'Duración',
        },
    },
    recipients: {
        search: 'Buscar nombre o teléfono',
        status: 'Estado',
        advanced: 'Filtros',
        clear: 'Borrar',
        addTag: 'Añadir etiqueta',
        addToGroup: 'Añadir al grupo',
        followUp: 'Campaña de seguimiento',
        followUpCreated:
            'Borrador de seguimiento creado para 1 contacto.|Borrador de seguimiento creado para {count} contactos.',
        bulkDone: '1 contacto actualizado.|{count} contactos actualizados.',
        export: 'Exportar',
        exportCsv: 'CSV',
        exportXlsx: 'Excel',
        exportQueued:
            'Exportación grande: se prepara en segundo plano (pestaña Informes).',
        attrKey: 'Atributo',
        attrValue: 'Valor',
        contactType: 'Tipo de contacto',
        reaction: 'Reacción',
        setReaction: 'Etiquetar',
        clearReaction: 'Quitar etiqueta',
        noReaction: 'sin definir',
        reactionOf: 'Reacción: {value}, {name}',
        manual: 'manual',
        system: 'sistema',
        empty: 'Ningún destinatario coincide.',
        refresh: 'Actualizar',
        none: 'Aún no hay destinatarios. Se recopilan cuando se inicia la campaña.',
        resends:
            '{count} mensaje nuevo después de que Meta retuviera uno|{count} mensajes nuevos después de que Meta retuviera uno',
        nextAttempt: 'Próximo intento {time}',
        columns: {
            phone: 'Teléfono',
            name: 'Nombre',
            status: 'Estado',
            reason: 'Motivo / error',
            sent: 'Enviado',
            delivered: 'Entregado',
            read: 'Leído',
            replied: 'Respondió',
            reaction: 'Reacción',
            cost: 'Coste',
        },
        statuses: {
            sent: 'Enviado',
            delivered: 'Entregado',
            read: 'Leído',
            read_no_reply: 'Leído, sin respuesta',
            failed: 'Fallido',
            pending: 'Pendiente',
            unknown: 'Desconocido',
            blocked: 'Bloqueado',
            cancelled: 'Cancelado',
            rejected: 'Rechazado por Meta',
            replied: 'Respondió',
            positive: 'Positivo',
            negative: 'Negativo',
            neutral: 'Neutro',
            opted_out: 'Dado de baja',
        },
        failures: {
            title: 'Por qué no llegó',
            people: '1 persona|{count} personas',
        },
    },
    reports: {
        pdfHint: 'Un informe con gráficos, listo para compartir.',
        xlsxHint: 'Resumen, costes y desgloses en hojas separadas.',
        recipientsHint: 'El estado de cada destinatario.',
        title: 'Informes y exportaciones',
        description:
            'El informe contiene las hojas Resumen, Coste, Entrega, Destinatarios, Segmento, Etiqueta y Previsión y realidad. Los archivos se conservan durante 7 días.',
        xlsx: 'Informe (Excel)',
        pdf: 'Resumen (PDF)',
        recipientsXlsx: 'Todos los destinatarios (Excel)',
        queued: 'Se está preparando la exportación.',
        empty: 'Aún no hay exportaciones.',
        download: 'Descargar',
        status: {
            queued: 'En cola',
            running: 'Preparando',
            done: 'Listo',
            failed: 'Fallido',
            expired: 'Caducado',
        },
        kind: { recipients: 'Destinatarios', report: 'Informe' },
        refresh: 'Actualizar',
    },
    health: {
        description:
            'Las señales que vigila la protección de campañas, cada una por separado. No hay una puntuación conjunta.',
        protectionOff:
            'La protección de campañas está desactivada: estas señales no detienen campañas.',
        failed: 'No se pudo cargar la salud del envío.',
        since: 'Las reglas cuentan a las personas intentadas desde el {date}.',
        levels: {
            ok: 'Bien',
            warning: 'Aviso',
            danger: 'Peligro',
            unknown: 'Desconocido',
        },
        stops: 'Puede detener la campaña',
        warns: 'Solo avisa por encima del umbral',
        never: 'Nunca detiene',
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
        hints: {
            deferred:
                'Meta retuvo el mensaje por ahora. A estas personas se les vuelve a intentar más tarde.',
            marketing_off:
                'Habían detenido los mensajes de marketing en WhatsApp antes de esta campaña. Se marcan y se omiten a partir de ahora.',
            opt_out:
                'En el panel, con una palabra de baja o con la opción de detener de WhatsApp.',
        },
        ofPeople: '{count} de {attempts} personas',
        none: 'Ninguna',
        judged: 'Evaluado: {count} de {attempts} personas, {rate}, umbral {threshold}',
        atStart: 'Al empezar: {value}',
        history:
            'Esta campaña {rate}, sus {campaigns} campañas anteriores en conjunto {average}.',
        noHistory:
            'No hay suficientes campañas anteriores para comparar: hacen falta {needed} terminadas de esta categoría de plantilla con al menos 50 personas cada una; hay {campaigns}.',
        timeline: 'A lo largo del tiempo',
        timelineEmpty: 'Aún no se ha enviado nada.',
        time: 'Hora',
        series: {
            attempts: 'Intentadas',
            deferred: 'Aplazadas',
            marketing_off: 'Marketing ya desactivado',
            spam_limited: 'Envío limitado',
            opted_out: 'Bajas',
        },
        stopsTitle: 'Paradas de la protección de campañas',
        noStops: 'La protección de campañas no ha detenido esta campaña.',
        resumedAt: 'Reanudada: {date}',
    },
    spam: {
        title: 'Una señal de peligro detuvo esta campaña',
        titleWarning: 'Detenida porque Meta aplazó muchos mensajes',
        titleRunning: 'Meta está aplazando muchos mensajes',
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
        totals: 'Al detenerse: {attempts} personas intentadas · {deferred} aplazadas por Meta · {marketingOff} ya habían desactivado el marketing · {optedOut} se dieron de baja después de la campaña',
        resumeWarning:
            'Una señal de peligro detuvo esta campaña. Continuar sin corregir la causa puede reducir la calidad del número o provocar restricciones en la cuenta.',
        resumeNote:
            'Esta parada es un aviso, no una señal de peligro. Al continuar, el recuento empieza de nuevo.',
        confirm: 'He revisado la causa y quiero seguir enviando.',
    },
    settings: {
        title: 'Protección de campañas',
        description:
            'Vigila las señales de Meta mientras se envía una campaña. Las señales de peligro reales la detienen; los mensajes que Meta solo aplaza son un aviso.',
        enabled: 'Proteger las campañas en curso',
        stop131048:
            'Detener de inmediato cuando Meta limite los envíos del número (código 131048)',
        stopRestriction: 'Detener cuando Meta restrinja la cuenta',
        window: 'Número de últimos mensajes que se revisan',
        minAttempts: 'Mensajes enviados antes de que cuenten las proporciones',
        ecosystemRate: 'Avisar cuando Meta aplace más de esta proporción (%)',
        optOutRate:
            'Detener cuando se dé de baja más de esta proporción después de la campaña (%)',
        qualityStop:
            'Detener cuando la calidad del número o de la plantilla sea',
        quality: { red: 'Roja', yellow: 'Amarilla o roja', off: 'Nunca' },
        templatePaused: 'Detener cuando Meta pause o desactive la plantilla',
        attribution: 'Días en que una respuesta aún cuenta para la campaña',
        attributionHint:
            'Las respuestas y bajas cuentan para la última campaña que llegó al cliente, hasta que lo alcance la siguiente campaña o pasen estos días.',
        save: 'Guardar',
        saved: 'Protección de campañas guardada.',
        dangerTitle: 'Señales de peligro',
        dangerHint: 'Cada una de ellas detiene la campaña por sí sola.',
        qualityDrop:
            'Detener también cuando la calidad baje respecto al inicio',
        deferredTitle: 'Mensajes que Meta aplaza (131049)',
        deferredHint:
            'Meta retiene algunos mensajes de marketing para que nadie reciba demasiados. La proporción depende de la lista y no es una penalización. Quienes ya habían desactivado el marketing (131050) se cuentan aparte y nunca detienen una campaña.',
        stopOnDeferred:
            'Detener también la campaña por encima de esta proporción',
        countingTitle: 'Cómo se calculan las proporciones',
        history:
            'Sus últimas {campaigns} campañas de marketing terminadas, en conjunto: {deferred} aplazados, {optOut} bajas.',
        suggestion: 'Sugerencia según sus campañas: {value}',
        useSuggestion: 'Usar {value}',
        preview: {
            title: 'Probar estos ajustes en sus últimas campañas',
            hint: 'Se calcula con los registros guardados. No cambia nada ni se detiene ninguna campaña.',
            run: 'Vista previa',
            changed:
                'Ha cambiado los ajustes. Vuelva a abrir la vista previa para ver su efecto.',
            empty: 'Aún no hay ninguna campaña de marketing con la que probar.',
            wouldStop: 'Se habría detenido',
            wouldWarn: 'Solo habría avisado',
            wouldNot: 'No se habría detenido',
            stopAt: 'Después de {attempts} personas, {date}',
            peaks: 'Proporción más alta en algún momento: {deferred} aplazados, {optOut} bajas',
            real: 'Se detuvo realmente {count} vez|Se detuvo realmente {count} veces',
            partial: 'Solo se revisaron las primeras 200.000 personas.',
        },
    },
};

export default analytics;

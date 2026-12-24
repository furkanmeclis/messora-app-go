import type { Messages } from '../en';

/*
 * Card payments (PayTR), stored cards, automatic renewal, the
 * PayTR admin pages, the exchange rate page and contact tiers.
 */
const cards: Messages['cards'] = {
    pay: {
        button: 'Pagar con tarjeta',
        title: 'Pagar con tarjeta',
        description:
            'Paga en la página segura de PayTR; 3-D Secure se ejecuta dentro de ella. Messora nunca ve el número de su tarjeta.',
        amount: 'Importe (impuesto incluido)',
        store: 'Guardar mi tarjeta para las renovaciones automáticas',
        storeHint:
            'Solo se guarda el token de tarjeta de PayTR. Puede eliminar la tarjeta en cualquier momento.',
        continue: 'Continuar al pago',
        opening: 'Abriendo la página de pago…',
        test: 'Modo de prueba: no se cobra dinero real.',
        frameTitle: 'Pago seguro con PayTR',
        disabled:
            'Los pagos con tarjeta aún no están disponibles; pague por transferencia bancaria.',
    },
    result: {
        successTitle: 'Pago recibido',
        success:
            'Gracias. La proforma {number} está pagada; el recibo se enviará a su correo electrónico.',
        pendingTitle: 'Confirmando su pago…',
        pending:
            'PayTR está confirmando el pago. Normalmente tarda unos segundos.',
        failedTitle: 'No se ha podido realizar el pago',
        failed: 'No se ha cobrado nada. Puede intentarlo de nuevo o pagar por transferencia bancaria.',
        reason: 'Motivo: {reason}',
        back: 'Volver a facturación',
        notFound: 'No se ha encontrado este pago.',
        again: 'Volver a facturación e intentarlo de nuevo',
    },
    saved: {
        title: 'Tarjetas guardadas',
        description:
            'Tarjetas guardadas en PayTR para las renovaciones automáticas. Solo se conserva un token; la tarjeta predeterminada paga las renovaciones.',
        none: 'No hay ninguna tarjeta guardada. Pague una proforma con tarjeta y elija «Guardar mi tarjeta».',
        expires: 'Caduca {month}/{year}',
        default: 'Predeterminada',
        makeDefault: 'Establecer como predeterminada',
        delete: 'Eliminar',
        deleteTitle: '¿Eliminar esta tarjeta?',
        deleteBody:
            'La tarjeta también se elimina en PayTR. Sin tarjeta, la renovación automática se desactiva.',
        deleted: 'Tarjeta eliminada.',
        defaultSet: 'Tarjeta predeterminada cambiada.',
    },
    autoRenew: {
        label: 'Renovación automática',
        hint: 'La tarjeta predeterminada paga la renovación {days} días antes de que termine el periodo; los cargos fallidos se reintentan. Puede desactivarla en cualquier momento; mientras esté desactivada, no se cobra nada a la tarjeta.',
        on: 'La renovación automática está activada.',
        off: 'La renovación automática está desactivada.',
        needsCard: 'Primero guarde una tarjeta.',
    },
    tier: {
        label: 'Contactos',
        range: '{min}–{max} contactos',
        unlimited: '{min}+ contactos',
        extra: '+{price}',
        current: 'Tramo de contactos: {range}',
        pending: 'A partir de la próxima renovación: {range}',
    },
    quota: {
        title: 'Contactos en este periodo',
        hint: 'Cuenta cada contacto creado en el periodo de facturación, también los eliminados; el recuento se reinicia con el siguiente periodo.',
    },
    admin: {
        nav: {
            paytr: 'Pagos con tarjeta (PayTR)',
            callbacks: 'Notificaciones de PayTR',
            cardPayments: 'Pagos con tarjeta',
        },
        paytr: {
            title: 'Pagos con tarjeta (PayTR)',
            description:
                'Configuración de comercio de PayTR. La clave y el salt se guardan cifrados y no se vuelven a mostrar.',
            enabled: 'Pagos con tarjeta activados',
            merchantId: 'ID de comercio',
            merchantKey: 'Clave de comercio',
            merchantSalt: 'Salt de comercio',
            secretSet: 'Guardado: introduzca un valor nuevo para sustituirlo',
            secretMissing: 'Sin configurar',
            testMode: 'Modo de prueba',
            testModeHint:
                'Modo de prueba de PayTR: los pagos se simulan (desactívelo para pagos reales).',
            callbackUrl:
                'URL de notificación (panel de PayTR → Settings → Bildirim URL)',
            allowedIps: 'Direcciones de notificación permitidas',
            allowedIpsHint:
                'Una dirección IP o rango CIDR por línea. Vacío: cualquier dirección (el hash se comprueba siempre).',
            autoRenewDays:
                'Cobrar a las tarjetas guardadas estos días antes de que termine el periodo',
            retryDays: 'Reintentar tras (días, separados por comas)',
            saved: 'Configuración de PayTR guardada.',
        },
        callbacks: {
            title: 'Notificaciones de PayTR',
            description:
                'Cada notificación enviada por PayTR, con la comprobación del hash y el resultado del procesamiento. Una fallida puede procesarse de nuevo.',
            received: 'Recibida',
            order: 'N.º de pedido',
            exactOrder: 'N.º de pedido exacto (completo)',
            company: 'Empresa',
            status: 'Estado en PayTR',
            statuses: { success: 'Correcto', failed: 'Fallido' },
            amount: 'Importe',
            hash: 'Hash',
            hashOk: 'válido',
            hashBad: 'no válido',
            ip: 'Remitente',
            outcome: 'Resultado',
            outcomes: {
                processed: 'Procesada',
                duplicate: 'Ya aplicada',
                rejected: 'Rechazada',
                failed: 'Fallida',
                unknown_order: 'Pedido desconocido',
            },
            payload: 'Contenido',
            reprocess: 'Procesar de nuevo',
            reprocessed: 'Procesada de nuevo: {outcome}.',
            all: 'Todos los resultados',
            empty: 'Aún no hay notificaciones de PayTR.',
            emptyHint:
                'Aquí aparece el resultado que PayTR comunica de cada pago.',
        },
        payments: {
            title: 'Pagos con tarjeta',
            description:
                'Pagos en la página de PayTR y cargos de renovación automática de todas las empresas.',
            kind: {
                checkout: 'Página de pago',
                recurring: 'Renovación automática',
            },
            status: { pending: 'Pendiente', paid: 'Pagado', failed: 'Fallido' },
            attempt: 'Intento {n}',
            empty: 'Aún no hay pagos con tarjeta.',
            nextAttempt: 'Próximo intento el {date}',
            refunded: 'Reembolsado {amount}',
            refundedLabel: 'Reembolsado',
            proforma: 'Proforma',
            refund: 'Reembolsar',
            refundTitle: 'Reembolsar a través de PayTR',
            refundBody:
                'El dinero se devuelve a la tarjeta. Lo que aportó el pago (periodo, créditos) no se deshace: ajústelo en la facturación de la empresa.',
            refundAmount: 'Importe ({currency})',
            refundReason: 'Motivo',
            refunded_ok: 'Reembolso enviado a PayTR.',
            inquiry: 'Consultar a PayTR',
            inquiryResult:
                'PayTR: {state} · cobrado {collected} · reembolsado {refunded}',
            paidState: 'pagado',
            notPaidState: 'no pagado',
            all: 'Todos los pagos',
            kindLabel: 'Tipo',
            failedReason: 'Motivo del fallo',
            nextAttemptLabel: 'Próximo intento',
        },
        fx: {
            title: 'Tipo de cambio',
            description:
                'El tipo de compra de divisas USD → TRY del banco central. Las ventas no lo usan directamente: los precios en TL salen del tipo de precios en TL de los ajustes de facturación, que puede rellenar. Con el tipo diario activado, el boletín del TCMB (today.xml) se descarga cada hora.',
            current: 'Tipo actual',
            updated: 'Actualizado el {date}',
            lastBulletin: 'Último boletín del TCMB: {date}',
            fetchError:
                'La última descarga ha fallado: {error}; sigue vigente el último tipo.',
            auto: 'Tipo diario del TCMB',
            rateType: 'Campo del TCMB',
            forexSelling: 'Venta de divisas (döviz satış)',
            banknoteSelling: 'Venta de billetes (efektif satış)',
            fetch: 'Descargar ahora',
            fetched: 'Boletín del TCMB descargado.',
            manual: 'Fijar el tipo manualmente',
            manualHint:
                'Se registra de inmediato. Con el tipo diario activado, el siguiente boletín lo sustituye.',
            apply: 'Aplicar',
            applied: 'Tipo aplicado.',
            settingsSaved: 'Configuración del tipo de cambio guardada.',
            history: 'Historial',
            historyEmpty: 'Aún no hay tipos de cambio.',
            day: 'Día',
            currency: 'Divisa',
            source: 'Origen',
            rate: 'Tipo',
            sources: { tcmb: 'TCMB', manual: 'Manual' },
            inEffect: 'aplicado',
        },
        tiers: {
            title: 'Tramos de contactos',
            description:
                'Rangos en los que se vende este plan. El precio de un tramo se suma al del plan; su límite superior es el límite de contactos de la empresa. Deje la lista vacía para no usar tramos.',
            key: 'Clave',
            max: 'Hasta (contactos; 0 = sin límite)',
            monthly: 'Mensual (USD)',
            yearly: 'Anual (USD, vacío = 10 meses)',
            add: 'Añadir tramo',
            remove: 'Quitar',
            save: 'Guardar tramos',
            saved: 'Tramos de contactos guardados.',
        },
    },
};

export default cards;

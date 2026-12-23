import type { Messages } from '../en';

/** The checks of the published prices (platform admin panel). */
const priceCheck: Messages['priceCheck'] = {
    title: 'Comprobación de precios',
    aiAbout:
        'Las páginas de precios de los proveedores se leen una vez al día. Los precios nunca cambian solos: usted aplica las diferencias.',
    metaAbout:
        'La página de precios de Meta se lee una vez al día para ver si hay una tarifa nueva. Meta no ofrece precios que se puedan leer automáticamente, así que usted importa la tarifa como CSV.',
    check: 'Comprobar ahora',
    checking: 'Comprobando…',
    lastCheck: 'Última comprobación:',
    lastRead: 'Última lectura:',
    lastUpdate: 'Última actualización de precios:',
    notYet: 'todavía no',
    source: 'Página oficial',
    off: 'La comprobación diaria está desactivada en este servidor. Use «Comprobar ahora».',
    failed: 'No se pudo leer la página',
    failedHint:
        'Los precios se quedan como están. Revise la página oficial a mano; se vuelve a intentar cada hora.',
    state: {
        never: 'Sin comprobar',
        failed: 'Comprobación fallida',
        open: 'Precios distintos',
        ok: 'Al día',
    },
    metaState: {
        never: 'Sin comprobar',
        failed: 'Comprobación fallida',
        open: 'Falta una tarifa',
        ok: 'Al día',
    },
    differences: 'Diferencias: {count}',
    inForce: 'En vigor desde',
    upcoming: 'Anunciada para',
    imported: 'Importada',
    missing: 'Sin importar',
    metaTodo: 'Descargue la tarifa de la página de Meta e impórtela abajo.',
    new: 'Sin precio',
    heldBadge: 'Retenido para revisión',
    held: {
        big_change:
            'Un precio subió a más del doble o bajó a menos de la mitad.',
        zero: 'Un precio es cero.',
        output_below_input: 'La salida cuesta menos que la entrada.',
        cache_above_input: 'Leer la caché cuesta más que la entrada.',
        threshold_removed: 'Falta el precio de las solicitudes largas.',
        currency: 'El precio actual no está en dólares.',
    },
    rates: {
        input: 'Entrada',
        output: 'Salida',
        cached_input: 'Lectura de caché',
        cache_write_5m: 'Escritura de caché',
        cache_write_1h: 'Escritura de caché (1 hora)',
    },
    over: 'Solicitudes de más de {count} tokens:',
    apply: 'Aplicar',
    reviewApply: 'Revisar y aplicar',
    applyAll: 'Aplicar todo ({count})',
    applyTitle: '¿Aplicar el precio nuevo? ({count})',
    applyBody: 'Vale desde hoy. Los costes ya registrados no cambian.',
    applyHeld:
        'Este cambio es inusual. Compárelo antes con la página oficial. Vale desde hoy.',
    applied: 'Precios aplicados: {count}',
    showAll: 'Mostrar todo ({count})',
    showLess: 'Mostrar menos',
    unlisted: 'No están en la página, revíselos a mano:',
    notChecked:
        'Dólares por 1M de tokens. Los precios de DeepSeek no se comprueban.',
};

export default priceCheck;

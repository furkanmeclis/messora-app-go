import type { Messages } from '../en';

const mobileApp: Messages['mobileApp'] = {
    nav: {
        group: 'App móvil',
        versions: 'Versiones',
        errors: 'Errores de la app',
        sourceMaps: 'Source maps',
    },
    platform: { ios: 'iOS', android: 'Android' },
    versions: {
        title: 'Versiones de la app',
        description:
            'La versión más reciente en las tiendas y la más antigua que aún puede usarse. Las apps más antiguas muestran una pantalla de actualización.',
        latest: 'Última versión',
        latestHint: 'Si la app es más antigua, sugiere actualizar.',
        minimum: 'Versión mínima',
        minimumHint:
            'Las apps más antiguas deben actualizarse antes de usarse. Vacío: ninguna.',
        storeUrl: 'Enlace de la tienda',
        messageTr: 'Mensaje de actualización (turco)',
        messageEn: 'Mensaje de actualización (inglés)',
        messageHint: 'Opcional. Vacío: el texto de la app.',
        badVersion: 'Escribe las versiones como 1.0.1.',
        aboveLatest:
            'La versión mínima es más reciente que la última versión. A todos los usuarios se les pediría una actualización que aún no está en la tienda.',
        impact: '{below} de {total} dispositivos activos son más antiguos y tendrán que actualizar.',
        impactUnknown: '{count} dispositivos aún no han informado su versión.',
        impactLoading: 'Contando los dispositivos que tendrían que actualizar…',
        noVersion: 'desconocida',
        audited: 'Cada cambio se registra en el registro de auditoría.',
        updatedAt: 'Último cambio {time}.',
        saved: 'Versiones de la app guardadas',
    },
    errors: {
        title: 'Errores de la app',
        description:
            'Errores y cierres inesperados que informó la app móvil, agrupados. Los informes se guardan 90 días y no contienen mensajes ni datos personales.',
        empty: 'No hay errores informados.',
        search: 'Buscar errores',
        version: 'Versión',
        allPlatforms: 'Todas las plataformas',
        allKinds: 'Todos los tipos',
        back: 'Errores de la app',
        saved: 'Error actualizado',
        columns: {
            error: 'Error',
            kind: 'Tipo',
            platforms: 'Plataforma',
            versions: 'Versiones',
            count: 'Informes',
            installs: 'Instalaciones',
            lastSeen: 'Visto por última vez',
            status: 'Estado',
        },
        kinds: {
            js_error: 'Error de JavaScript',
            js_fatal: 'Error fatal de JavaScript',
            native_crash: 'Cierre nativo',
            anr: 'No responde',
        },
        detail: {
            firstSeen: 'Visto por primera vez',
            lastSeen: 'Visto por última vez',
            resolvedIn: 'Resuelto en',
            regressionHint:
                'Se reabre solo cuando una versión más reciente lo informa.',
            versions: 'Versiones',
            version: 'Versión',
            reports: 'Últimos informes',
            occurredAt: 'Hora',
            update: 'Actualización',
            device: 'Dispositivo',
            locale: 'Idioma',
            screen: 'Pantalla',
            signedIn: 'Sesión iniciada',
            stack: 'Pila',
            symbolicated: 'Simbolizada',
            notSymbolicated: 'Sin simbolizar',
            showRaw: 'Mostrar como se envió',
            showSymbolicated: 'Mostrar simbolizada',
            breadcrumbs: 'Pasos antes del error',
            noBreadcrumbs: 'No hay pasos registrados.',
        },
    },
    sourceMaps: {
        title: 'Source maps',
        description:
            'Los source maps de JavaScript de las compilaciones. Las pilas de error de una versión con map muestran los archivos y líneas de la app.',
        token: 'Token de subida',
        tokenSet: 'Existe un token que termina en {hint} (creado {time}).',
        tokenUnset:
            'Aún no hay token. Crea uno para la canalización de compilación (EAS).',
        shownOnce:
            'Copia el token ahora: solo se muestra una vez. Guárdalo como MESSORA_SOURCEMAP_TOKEN en los secretos de compilación.',
        create: 'Crear token',
        rotate: 'Crear un token nuevo',
        rotateTitle: '¿Reemplazar el token de subida?',
        rotateWarning:
            'El token actual deja de funcionar de inmediato. Las compilaciones que lo usan necesitan el nuevo.',
        rotated: 'Nuevo token de subida creado',
        howTo: 'Después de cada compilación o actualización, sube su map:',
        uploaded: 'Maps subidos',
        empty: 'Aún no se ha subido ningún source map.',
        build: 'Compilación',
        size: 'Tamaño',
        uploadedAt: 'Subido',
    },
    prompt: {
        title: 'Descarga la app de Messora',
        body: 'Responde tus conversaciones y sigue tus campañas en iPhone y iPad.',
        cta: 'App Store',
        dismiss: 'Ahora no',
    },
    menu: 'App móvil',
};

export default mobileApp;

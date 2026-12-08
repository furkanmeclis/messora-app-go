import type { Messages } from '../en';

const market: Messages['market'] = {
    title: 'Mercado',
    description:
        'Paquetes e integraciones listos para tu espacio de trabajo. Instalar uno nunca envía mensajes a nadie.',
    empty: 'Todavía no hay ninguna extensión para este espacio de trabajo.',
    installedEmpty: 'No hay ninguna extensión instalada.',
    installedBadge: 'Instalada',
    free: 'Gratis',
    version: 'Versión {version}',
    installedOn: 'Instalada el {date}',
    kinds: {
        content: 'Paquete de contenido',
        integration: 'Integración',
        addon: 'Complemento',
        service: 'Servicio',
    },
    detail: {
        guide: 'Guía',
        adds: 'Qué añade',
        addsHint:
            'Se crea en el idioma del espacio de trabajo. Las etiquetas, grupos y segmentos que ya existen con el mismo nombre se usan en su lugar.',
        privacy: 'Declaración de privacidad',
        privacyVersion: 'Versión {version} de la declaración',
    },
    items: {
        tag: 'Etiquetas',
        group: 'Grupos de contactos',
        segment: 'Segmentos',
        template_draft: 'Borradores de plantillas de WhatsApp',
        automation: 'Automatizaciones (desactivadas)',
    },
    privacy: {
        role: 'Quién trata los datos',
        flows: 'Datos que salen de Messora',
        noFlows: 'Ningún dato sale de Messora.',
        stored: 'Qué guarda Messora',
        notDone: 'Lo que nunca hace',
        responsibility: 'Tu responsabilidad',
        subprocessor: 'Un tercero trata datos en nombre de Messora.',
        noSubprocessor: 'Ningún tercero trata datos.',
        optional: 'opcional',
    },
    install: {
        button: 'Instalar',
        title: 'Instalar {name}',
        intro: 'Los elementos siguientes se añaden al espacio de trabajo. No se envía ningún mensaje y ninguna plantilla se envía a Meta.',
        accept: 'He leído la declaración de privacidad (versión {version}) y la acepto para este espacio de trabajo.',
        confirm: 'Instalar',
        done: '{name} instalada.',
        afterTitle: 'Instalada',
        afterTemplates:
            'Las plantillas de WhatsApp son borradores: ábrelas, revísalas y envíalas tú mismo a Meta. Las automatizaciones siguen desactivadas hasta que las actives.',
        openItem: 'Abrir',
        missing: 'Eliminado',
        reused: 'existente',
    },
    uninstall: {
        button: 'Quitar',
        title: '¿Quitar {name}?',
        description:
            'Se eliminan los elementos que creó y que nadie ha cambiado ni usado desde entonces. Todo lo demás se queda en el espacio de trabajo y se muestra después.',
        confirm: 'Quitar',
        done: '{name} quitada.',
        keptTitle: 'Se quedan en el espacio de trabajo',
        removedTitle: 'Eliminados',
        nothingRemoved: 'No se eliminó nada.',
        reasons: {
            existed: 'existía antes de la instalación',
            modified: 'cambiado después de la instalación',
            has_contacts: 'hay contactos con esta etiqueta',
            has_members: 'el grupo tiene miembros',
            in_use: 'una campaña lo usa',
            enabled: 'la automatización está activada',
            has_runs: 'la automatización se ha ejecutado',
        },
    },
    connections: {
        title: 'Conexiones',
        hint: 'Conecta tu cuenta de {name}.',
        hintMultiple:
            'Conecta una o varias cuentas de {name} (por ejemplo varias tiendas). Las automatizaciones pueden usar una o todas.',
        empty: 'Todavía no hay nada conectado.',
        add: 'Conectar',
        name: 'Nombre',
        save: 'Guardar',
        check: 'Comprobar',
        rename: 'Renombrar',
        remove: 'Quitar',
        removeTitle: '¿Quitar {name}?',
        removeBody:
            'Messora elimina sus webhooks de la cuenta y borra las claves guardadas. Las automatizaciones que usan esta conexión omiten sus pasos.',
        created: 'Conexión añadida; Messora la está comprobando.',
        renamed: 'Conexión renombrada.',
        checking: 'Se está comprobando la conexión.',
        removed: 'Se está quitando la conexión.',
        oauthHint:
            'Introduce la dirección y aprueba el acceso en la página siguiente. Messora nunca ve tu contraseña.',
        keysHint:
            'Pega las claves que creaste. Se guardan cifradas; solo se vuelven a mostrar los últimos caracteres.',
        useKeys: 'Introducir las claves a mano',
        useOAuth: 'Aprobar el acceso en su lugar (recomendado)',
        continue: 'Continuar a la aprobación',
        connect: 'Conectar',
        authorize: 'Aprobar el acceso',
        lastOk: 'Última comprobación correcta',
        webhooks: 'Webhooks',
        webhookCounts: '{processed} procesados, {failed} fallidos',
        lastWebhook: 'Último webhook',
        status: {
            pending: 'Esperando aprobación',
            connecting: 'Conectando',
            active: 'Conectado',
            failing: 'Problema',
            removing: 'Quitando',
        },
        errors: {
            auth: 'Las claves fueron rechazadas.',
            forbidden:
                'Las claves no tienen este permiso; dales acceso de lectura/escritura.',
            unreachable: 'No se puede acceder a la dirección.',
            remote_error: 'El servicio respondió con un error.',
            invalid: 'No se pudo leer la respuesta.',
            rate_limited:
                'Demasiadas solicitudes; Messora lo intentará más tarde.',
        },
    },
    tabs: {
        catalogue: 'Catálogo',
        installed: 'Instaladas',
    },
};
export default market;

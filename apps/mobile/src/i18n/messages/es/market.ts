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
    preview: {
        title: 'Vista previa',
        hint: 'Lo que crea la instalación, tal como se verá. La vista previa no instala nada ni envía nada; las plantillas no se envían a Meta.',
        tabs: {
            automations: 'Automatizaciones',
            templates: 'Plantillas',
            tags: 'Etiquetas',
            segments: 'Segmentos',
        },
        disabled: 'Se crean desactivadas.',
        draft: 'Se crean como borradores, sin enviar.',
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
    tabs: {
        catalogue: 'Catálogo',
        installed: 'Instaladas',
    },
};
export default market;

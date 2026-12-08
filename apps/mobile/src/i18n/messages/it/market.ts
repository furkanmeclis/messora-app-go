import type { Messages } from '../en';

const market: Messages['market'] = {
    title: 'Market',
    description:
        'Pacchetti e integrazioni pronti per il tuo spazio di lavoro. L’installazione non invia messaggi a nessuno.',
    empty: 'Per questo spazio di lavoro non c’è ancora nessuna estensione.',
    installedEmpty: 'Nessuna estensione installata.',
    installedBadge: 'Installata',
    free: 'Gratis',
    version: 'Versione {version}',
    installedOn: 'Installata il {date}',
    kinds: {
        content: 'Pacchetto di contenuti',
        integration: 'Integrazione',
        addon: 'Componente aggiuntivo',
        service: 'Servizio',
    },
    detail: {
        guide: 'Guida',
        adds: 'Cosa aggiunge',
        addsHint:
            'Creato nella lingua dello spazio di lavoro. Tag, gruppi e segmenti già esistenti con lo stesso nome vengono usati al loro posto.',
        privacy: 'Dichiarazione sulla privacy',
        privacyVersion: 'Versione {version} della dichiarazione',
    },
    preview: {
        title: 'Anteprima',
        hint: 'Ciò che l’installazione crea, esattamente come apparirà. L’anteprima non installa nulla e non invia nulla; i modelli non vengono inviati a Meta.',
        tabs: {
            automations: 'Automazioni',
            templates: 'Modelli',
            tags: 'Tag',
            segments: 'Segmenti',
        },
        disabled: 'Create disattivate.',
        draft: 'Creati come bozze, non inviati.',
    },
    items: {
        tag: 'Tag',
        group: 'Gruppi di contatti',
        segment: 'Segmenti',
        template_draft: 'Bozze di modelli WhatsApp',
        automation: 'Automazioni (disattivate)',
    },
    privacy: {
        role: 'Chi tratta i dati',
        flows: 'Dati che escono da Messora',
        noFlows: 'Nessun dato esce da Messora.',
        stored: 'Cosa conserva Messora',
        notDone: 'Cosa non fa mai',
        responsibility: 'La tua responsabilità',
        subprocessor: 'Una terza parte tratta dati per conto di Messora.',
        noSubprocessor: 'Nessuna terza parte tratta dati.',
        optional: 'facoltativo',
    },
    install: {
        button: 'Installa',
        title: 'Installa {name}',
        intro: 'Gli elementi qui sotto vengono aggiunti allo spazio di lavoro. Nessun messaggio viene inviato e nessun modello viene inviato a Meta.',
        accept: 'Ho letto la dichiarazione sulla privacy (versione {version}) e la accetto per questo spazio di lavoro.',
        confirm: 'Installa',
        done: '{name} installata.',
        afterTitle: 'Installata',
        afterTemplates:
            'I modelli WhatsApp sono bozze: aprili, controllali e inviali tu stesso a Meta. Le automazioni restano disattivate finché non le attivi.',
        openItem: 'Apri',
        missing: 'Rimosso',
        reused: 'esistente',
    },
    uninstall: {
        button: 'Rimuovi',
        title: 'Rimuovere {name}?',
        description:
            'Gli elementi che ha creato e che nessuno ha modificato o usato da allora vengono eliminati. Tutto il resto rimane nello spazio di lavoro ed è elencato dopo la rimozione.',
        confirm: 'Rimuovi',
        done: '{name} rimossa.',
        keptTitle: 'Rimasti nello spazio di lavoro',
        removedTitle: 'Eliminati',
        nothingRemoved: 'Non è stato eliminato nulla.',
        reasons: {
            existed: 'esisteva prima dell’installazione',
            modified: 'modificato dopo l’installazione',
            has_contacts: 'dei contatti hanno questo tag',
            has_members: 'il gruppo ha dei membri',
            in_use: 'una campagna lo usa',
            enabled: 'l’automazione è attiva',
            has_runs: 'l’automazione è stata eseguita',
        },
    },
    tabs: {
        catalogue: 'Catalogo',
        installed: 'Installate',
    },
};
export default market;

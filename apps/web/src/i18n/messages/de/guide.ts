import type { Messages } from '../en';

const guide: Messages['guide'] = {
    sectors: {
        ecommerce: 'E-Commerce',
        retail: 'Einzelhandel',
        health: 'Gesundheit und Kliniken',
        education: 'Bildung',
        travel: 'Reisen und Hotels',
        realestate: 'Immobilien',
        services: 'Dienstleister',
        other: 'Sonstige',
    },
    sectorHints: {
        services: 'Friseur, Kosmetik, Reparatur…',
    },
    choose: 'Ihre Branche',
    chooseHint:
        'Wir schlagen dafür Vorlagen, Automatisierungen und Tipps vor. Sie können sie später ändern.',
    title: 'Vorschläge für Ihre Branche',
    description:
        'Fertige Ausgangspunkte: Beispiel-Vorlagennachrichten, für Ihre Branche eingerichtete Automatisierungen und kurze Tipps.',
    templates: 'Beispiel-Vorlagennachrichten',
    templatesHint:
        'Als Entwürfe gespeichert: Prüfen Sie sie im Vorlagen-Editor und reichen Sie sie dann bei Meta zur Genehmigung ein.',
    automations: 'Empfohlene Automatisierungen',
    automationsHint:
        'Fertige Automationen aus dem Markt: Öffnen Sie eine und installieren Sie sie dort mit ihrer Datenschutzerklärung. Sie werden ausgeschaltet installiert; prüfen Sie sie und schalten Sie sie ein, wenn Sie bereit sind.',
    tips: 'Kurze Tipps',
    selectAll: 'Alle auswählen',
    selected: '{count} ausgewählt',
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utility',
    },
    requiresAi: 'Benötigt Ora',
    create: 'Diese erstellen',
    creating: 'Wird erstellt…',
    submitted:
        '{count} Vorlage zur Prüfung an Meta gesendet. Das dauert meist nur wenige Minuten.|{count} Vorlagen zur Prüfung an Meta gesendet. Das dauert meist nur wenige Minuten.',
    created: '{templates} Vorlagenentwürfe erstellt.',
    partial: 'Einige Elemente konnten nicht erstellt werden: {errors}',
    needsWhatsApp:
        'Verbinden Sie zuerst WhatsApp: Die Auswahl wird gespeichert und kann erstellt werden, sobald eine Nummer verbunden ist.',
    queued: 'Gespeichert. Sie können sie nach dem Verbinden von WhatsApp erstellen.',
    saveSelection: 'Auswahl speichern',
    connectWhatsApp: 'WhatsApp verbinden',
    learnMore: 'Mehr über diese Branche',
    openTemplates: 'Vorlagenentwürfe öffnen',
    noPermission: 'Ihre Rolle darf keine Vorlagen erstellen.',
    pickSector: 'Branche ändern',
    none: 'Noch keine Vorschläge für diese Branche.',
    drafts: {
        title: 'Vorlagenentwürfe',
        hint: 'Noch nicht an Meta gesendet. Öffnen Sie einen im Editor, prüfen Sie ihn und reichen Sie ihn zur Genehmigung ein.',
        open: 'Im Editor öffnen',
        remove: 'Entwurf löschen',
        removed: 'Entwurf gelöscht.',
        noAccount:
            'Verbinden Sie ein WhatsApp-Konto, um Entwürfe einzureichen.',
    },
};
export default guide;

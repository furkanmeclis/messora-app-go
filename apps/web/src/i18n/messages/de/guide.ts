import type { Messages } from '../en';

const guide: Messages['guide'] = {
    sectors: {
        ecommerce: 'E-Commerce',
        retail: 'Einzelhandel',
        health: 'Gesundheit und Kliniken',
        education: 'Bildung',
        travel: 'Reisen und Hotels',
        realestate: 'Immobilien',
        services: 'Dienstleistungsunternehmen',
        other: 'Sonstige',
    },
    choose: 'Ihre Branche',
    chooseHint:
        'Wir schlagen dafür Vorlagen, Automatisierungen und Tipps vor. Sie können sie später ändern.',
    title: 'Vorschläge für Ihre Branche',
    description:
        'Fertige Ausgangspunkte: Beispiel-Vorlagennachrichten, für Ihre Branche eingerichtete Automatisierungen und kurze Tipps.',
    dashboardCard: 'Vorschläge für Ihre Branche',
    dashboardCardBody:
        'Beispielvorlagen, Automatisierungen und Tipps, ausgewählt für {sector}.',
    dashboardCardNone:
        'Wählen Sie Ihre Branche, um Beispielvorlagen, Automatisierungen und Tipps zu erhalten.',
    open: 'Vorschläge ansehen',
    templates: 'Beispiel-Vorlagennachrichten',
    templatesHint:
        'Als Entwürfe gespeichert: Prüfen Sie sie im Vorlagen-Editor und reichen Sie sie dann bei Meta zur Genehmigung ein.',
    automations: 'Empfohlene Automatisierungen',
    automationsHint:
        'Ausgeschaltet installiert, mit dem Starttext Ihrer Branche. Prüfen Sie sie und schalten Sie sie ein, wenn Sie bereit sind.',
    tips: 'Kurze Tipps',
    selectAll: 'Alle auswählen',
    selected: '{count} ausgewählt',
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utility',
    },
    requiresAi: 'Benötigt KI',
    create: 'Diese erstellen',
    creating: 'Wird erstellt…',
    created:
        '{templates} Vorlagenentwürfe und {automations} Automatisierungen erstellt.',
    partial: 'Einige Elemente konnten nicht erstellt werden: {errors}',
    needsWhatsApp:
        'Verbinden Sie zuerst WhatsApp: Die Auswahl wird gespeichert und kann erstellt werden, sobald eine Nummer verbunden ist.',
    queued: 'Gespeichert. Sie können sie nach dem Verbinden von WhatsApp erstellen.',
    saveSelection: 'Auswahl speichern',
    connectWhatsApp: 'WhatsApp verbinden',
    learnMore: 'Mehr über diese Branche',
    openTemplates: 'Vorlagenentwürfe öffnen',
    openAutomations: 'Automatisierungen öffnen',
    noPermission:
        'Ihre Rolle darf keine Vorlagen oder Automatisierungen erstellen.',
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

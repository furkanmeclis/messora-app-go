import type { Messages } from '../en';

const market: Messages['market'] = {
    title: 'Markt',
    description:
        'Fertige Pakete und Integrationen für Ihren Arbeitsbereich. Eine Installation sendet niemandem eine Nachricht.',
    empty: 'Für diesen Arbeitsbereich gibt es noch keine Erweiterung.',
    installedEmpty: 'Noch keine Erweiterung installiert.',
    installedBadge: 'Installiert',
    free: 'Kostenlos',
    version: 'Version {version}',
    installedOn: 'Installiert am {date}',
    kinds: {
        content: 'Inhaltspaket',
        integration: 'Integration',
        addon: 'Add-on',
        service: 'Dienst',
    },
    detail: {
        guide: 'Anleitung',
        adds: 'Was hinzugefügt wird',
        addsHint:
            'In der Sprache des Arbeitsbereichs angelegt. Vorhandene Tags, Gruppen und Segmente mit demselben Namen werden stattdessen verwendet.',
        privacy: 'Datenschutzerklärung',
        privacyVersion: 'Version {version} der Erklärung',
    },
    preview: {
        title: 'Vorschau',
        hint: 'Was die Installation anlegt, genau so, wie es aussehen wird. Die Vorschau installiert nichts und sendet nichts; Vorlagen werden nicht bei Meta eingereicht.',
        tabs: {
            automations: 'Automatisierungen',
            templates: 'Vorlagen',
            tags: 'Tags',
            segments: 'Segmente',
        },
        disabled: 'Wird deaktiviert angelegt.',
        draft: 'Wird als Entwurf angelegt, nicht eingereicht.',
    },
    items: {
        tag: 'Tags',
        group: 'Kontaktgruppen',
        segment: 'Segmente',
        template_draft: 'WhatsApp-Vorlagenentwürfe',
        automation: 'Automatisierungen (ausgeschaltet)',
    },
    privacy: {
        role: 'Wer die Daten verarbeitet',
        flows: 'Daten, die Messora verlassen',
        noFlows: 'Keine Daten verlassen Messora.',
        stored: 'Was Messora speichert',
        notDone: 'Was nie geschieht',
        responsibility: 'Ihre Verantwortung',
        subprocessor: 'Ein Dritter verarbeitet Daten im Auftrag von Messora.',
        noSubprocessor: 'Kein Dritter verarbeitet Daten.',
        optional: 'optional',
    },
    install: {
        button: 'Installieren',
        title: '{name} installieren',
        intro: 'Die folgenden Elemente werden dem Arbeitsbereich hinzugefügt. Niemand erhält eine Nachricht und keine Vorlage wird bei Meta eingereicht.',
        accept: 'Ich habe die Datenschutzerklärung (Version {version}) gelesen und akzeptiere sie für diesen Arbeitsbereich.',
        confirm: 'Installieren',
        done: '{name} installiert.',
        afterTitle: 'Installiert',
        afterTemplates:
            'Die WhatsApp-Vorlagen sind Entwürfe: Öffnen und prüfen Sie jede und reichen Sie sie selbst bei Meta ein. Die Automatisierungen bleiben aus, bis Sie sie einschalten.',
        openItem: 'Öffnen',
        missing: 'Entfernt',
        reused: 'vorhanden',
    },
    uninstall: {
        button: 'Entfernen',
        title: '{name} entfernen?',
        description:
            'Elemente, die die Erweiterung angelegt hat und die seitdem niemand geändert oder verwendet hat, werden gelöscht. Alles andere bleibt im Arbeitsbereich und wird danach aufgelistet.',
        confirm: 'Entfernen',
        done: '{name} entfernt.',
        keptTitle: 'Im Arbeitsbereich behalten',
        removedTitle: 'Gelöscht',
        nothingRemoved: 'Nichts wurde gelöscht.',
        reasons: {
            existed: 'bestand schon vor der Installation',
            modified: 'seit der Installation geändert',
            has_contacts: 'Kontakte tragen diesen Tag',
            has_members: 'die Gruppe hat Mitglieder',
            in_use: 'eine Kampagne verwendet es',
            enabled: 'die Automatisierung ist eingeschaltet',
            has_runs: 'die Automatisierung ist gelaufen',
        },
    },
    tabs: {
        catalogue: 'Katalog',
        installed: 'Installiert',
    },
};
export default market;

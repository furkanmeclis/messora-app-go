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
    connections: {
        title: 'Verbindungen',
        hint: 'Verbinden Sie Ihr {name}-Konto.',
        hintMultiple:
            'Verbinden Sie ein oder mehrere {name}-Konten (zum Beispiel mehrere Shops). Automationen können eines oder alle nutzen.',
        empty: 'Noch nichts verbunden.',
        add: 'Verbinden',
        name: 'Name',
        save: 'Speichern',
        check: 'Prüfen',
        rename: 'Umbenennen',
        remove: 'Entfernen',
        removeTitle: '{name} entfernen?',
        removeBody:
            'Messora entfernt seine Webhooks aus dem Konto und löscht die gespeicherten Schlüssel. Automationen mit dieser Verbindung überspringen ihre Schritte.',
        created: 'Verbindung hinzugefügt; Messora prüft sie.',
        renamed: 'Verbindung umbenannt.',
        checking: 'Die Verbindung wird geprüft.',
        removed: 'Die Verbindung wird entfernt.',
        oauthHint:
            'Geben Sie die Adresse ein und bestätigen Sie den Zugriff auf der nächsten Seite. Messora sieht Ihr Passwort nie.',
        keysHint:
            'Fügen Sie die erstellten Schlüssel ein. Sie werden verschlüsselt gespeichert; nur die letzten Zeichen werden wieder angezeigt.',
        useKeys: 'Stattdessen Schlüssel manuell eingeben',
        useOAuth: 'Stattdessen Zugriff bestätigen (empfohlen)',
        continue: 'Weiter zur Bestätigung',
        connect: 'Verbinden',
        authorize: 'Zugriff bestätigen',
        lastOk: 'Letzte erfolgreiche Prüfung',
        webhooks: 'Webhooks',
        webhookCounts: '{processed} verarbeitet, {failed} fehlgeschlagen',
        lastWebhook: 'Letzter Webhook',
        status: {
            pending: 'Wartet auf Bestätigung',
            connecting: 'Wird verbunden',
            active: 'Verbunden',
            failing: 'Problem',
            removing: 'Wird entfernt',
        },
        errors: {
            auth: 'Die Schlüssel wurden abgelehnt.',
            forbidden:
                'Die Schlüssel dürfen das nicht; geben Sie Lese- und Schreibzugriff.',
            unreachable: 'Die Adresse ist nicht erreichbar.',
            remote_error: 'Der Dienst hat mit einem Fehler geantwortet.',
            invalid: 'Die Antwort konnte nicht gelesen werden.',
            rate_limited:
                'Zu viele Anfragen; Messora versucht es später erneut.',
        },
    },
    tabs: {
        catalogue: 'Katalog',
        installed: 'Installiert',
    },
};
export default market;

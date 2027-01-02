import type { Messages } from '../en';

const mobileApp: Messages['mobileApp'] = {
    nav: {
        versions: 'Versionen',
        sourceMaps: 'Source Maps',
    },
    platform: { ios: 'iOS', android: 'Android' },
    versions: {
        title: 'App-Versionen',
        description:
            'Die neueste Version in den Stores und die älteste, die noch genutzt werden darf. Ältere Apps zeigen einen Update-Bildschirm.',
        latest: 'Neueste Version',
        latestHint: 'Ist die App älter, schlägt sie ein Update vor.',
        minimum: 'Mindestversion',
        minimumHint:
            'Ältere Apps müssen vor der Nutzung aktualisiert werden. Leer: keine.',
        storeUrl: 'Store-Link',
        messageTr: 'Update-Hinweis (Türkisch)',
        messageEn: 'Update-Hinweis (Englisch)',
        messageHint: 'Optional. Leer: der Text der App.',
        badVersion: 'Versionen im Format 1.0.1 angeben.',
        aboveLatest:
            'Die Mindestversion ist neuer als die neueste Version. Alle Nutzer würden um ein Update gebeten, das es im Store noch nicht gibt.',
        impact: '{below} von {total} aktiven Geräten sind älter und müssen aktualisieren.',
        impactUnknown: '{count} Geräte haben ihre Version noch nicht gemeldet.',
        impactLoading: 'Geräte, die aktualisieren müssten, werden gezählt…',
        noVersion: 'unbekannt',
        audited: 'Jede Änderung wird im Audit-Log festgehalten.',
        updatedAt: 'Zuletzt geändert {time}.',
        saved: 'App-Versionen gespeichert',
    },
    errors: {
        title: 'App-Fehler',
        description:
            'Von der mobilen App gemeldete Fehler und Abstürze, gruppiert. Berichte werden 90 Tage aufbewahrt und enthalten keine Nachrichteninhalte oder personenbezogenen Daten.',
        empty: 'Keine Fehler gemeldet.',
        search: 'Fehler durchsuchen',
        version: 'Version',
        allPlatforms: 'Alle Plattformen',
        allKinds: 'Alle Arten',
        back: 'App-Fehler',
        saved: 'Fehler aktualisiert',
        columns: {
            error: 'Fehler',
            kind: 'Art',
            platforms: 'Plattform',
            versions: 'Versionen',
            count: 'Berichte',
            installs: 'Installationen',
            lastSeen: 'Zuletzt gesehen',
            status: 'Status',
        },
        kinds: {
            js_error: 'JavaScript-Fehler',
            js_fatal: 'Schwerer JavaScript-Fehler',
            native_crash: 'Nativer Absturz',
            anr: 'Reagiert nicht',
        },
        reasons: {
            background_exit:
                'Konnte im Hintergrund nicht beendet werden (von iOS beendet)',
        },
        detail: {
            firstSeen: 'Zuerst gesehen',
            lastSeen: 'Zuletzt gesehen',
            resolvedIn: 'Behoben in',
            regressionHint:
                'Öffnet sich von selbst wieder, wenn eine neuere Version ihn meldet.',
            versions: 'Versionen',
            version: 'Version',
            reports: 'Neueste Berichte',
            occurredAt: 'Zeit',
            reportPeriodEnd: 'Ende des Berichtszeitraums',
            reportPeriodHint:
                'iOS meldet das Ende des Berichtszeitraums, nicht den Zeitpunkt des Absturzes: Er geschah davor. Das Update ist das, das den Bericht gesendet hat.',
            update: 'Update',
            device: 'Gerät',
            locale: 'Sprache',
            screen: 'Bildschirm',
            signedIn: 'Angemeldet',
            stack: 'Stack',
            symbolicated: 'Symbolisiert',
            notSymbolicated: 'Nicht symbolisiert',
            showRaw: 'Wie gesendet zeigen',
            showSymbolicated: 'Symbolisiert zeigen',
            showReadable: 'Lesbar zeigen',
            crashedThreadEmpty:
                'iOS hat den abgestürzten Thread ohne Frames gesendet, der Bericht zeigt also nicht, wo die App war. Die anderen Threads liefen zu dem Zeitpunkt nur mit.',
            crashedThreadMissing:
                'Der Bericht wurde vor dem abgestürzten Thread abgeschnitten. Die Threads unten liefen zu dem Zeitpunkt nur mit.',
            breadcrumbs: 'Schritte vor dem Fehler',
            noBreadcrumbs: 'Keine Schritte aufgezeichnet.',
        },
    },
    sourceMaps: {
        title: 'Source Maps',
        description:
            'Die JavaScript-Source-Maps der Builds. Fehler-Stacks einer Version mit Map zeigen die eigenen Dateien und Zeilen der App.',
        token: 'Upload-Token',
        tokenSet: 'Ein Token mit Endung {hint} existiert (erstellt {time}).',
        tokenUnset:
            'Noch kein Token. Erstellen Sie eines für die Build-Pipeline (EAS).',
        shownOnce:
            'Kopieren Sie das Token jetzt: Es wird nur einmal angezeigt. Speichern Sie es als MESSORA_SOURCEMAP_TOKEN in den Build-Secrets.',
        create: 'Token erstellen',
        rotate: 'Neues Token erstellen',
        rotateTitle: 'Upload-Token ersetzen?',
        rotateWarning:
            'Das aktuelle Token funktioniert sofort nicht mehr. Builds, die es nutzen, brauchen das neue.',
        rotated: 'Neues Upload-Token erstellt',
        howTo: 'Laden Sie nach jedem Build oder Update die Map hoch:',
        uploaded: 'Hochgeladene Maps',
        empty: 'Noch keine Source Maps hochgeladen.',
        build: 'Build',
        size: 'Größe',
        uploadedAt: 'Hochgeladen',
    },
    prompt: {
        title: 'Holen Sie sich die Messora-App',
        body: 'Beantworten Sie Ihre Gespräche und verfolgen Sie Ihre Kampagnen auf iPhone und iPad.',
        cta: 'App Store',
        dismiss: 'Nicht jetzt',
    },
    menu: 'Mobile App',
};

export default mobileApp;

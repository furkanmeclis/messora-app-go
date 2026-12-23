import type { Messages } from '../en';

/** The platform admin panel's shell, lists and settings. */
const admin: Messages['admin'] = {
    shell: {
        home: 'Startseite Plattform-Admin',
        detail: 'Details',
        shortcuts: 'Tastenkürzel',
        language: 'Sprache',
        light: 'Hell',
        dark: 'Dunkel',
        system: 'System',
    },
    nav: {
        failedJobs: 'Fehlgeschlagene Jobs',
        onboardings: 'Tech-Provider-Onboardings',
    },
    table: {
        all: 'Alle',
        status: 'Status',
        dates: 'Zeitraum',
        from: 'Von',
        to: 'Bis',
        clearDates: 'Zeitraum entfernen',
        clearFilters: 'Filter entfernen',
        filters: 'Filter',
        reasonHint: 'Bitte mindestens {min} Zeichen eingeben.',
        csv: 'CSV',
        open: 'Öffnen',
        details: 'Details',
        copyId: 'ID kopieren',
        emptyHint:
            'Versuchen Sie eine andere Suche oder entfernen Sie die Filter.',
    },
    tenants: {
        allPlans: 'Alle Tarife',
        allSubscriptions: 'Alle Abonnements',
        noPlan: 'Kein Tarif (Standard)',
        visit: 'Panel des Unternehmens öffnen',
    },
    users: {
        anyMfa: 'Beliebige 2FA',
        mfaOn: '2FA an',
        mfaOff: '2FA aus',
        anyRole: 'Beliebige Rolle',
        notAdmin: 'Kein Plattform-Admin',
        copyEmail: 'E-Mail-Adresse kopieren',
    },
    audit: {
        search: 'Admin, Aktion oder Änderungen suchen',
        allAreas: 'Alle Bereiche',
        filterAction: 'Nur diese Aktion',
        entity: 'Datensatz',
        areas: {
            tenant: 'Unternehmen',
            domain: 'Domains',
            support: 'Support',
            user: 'Konten',
            plan: 'Tarife',
            billing: 'Abrechnung',
            platform: 'Plattformeinstellungen',
            tech_provider: 'Tech Provider',
        },
    },
    support: {
        ended: 'Beendet',
        endSelected: 'Auswahl beenden',
        opened: 'Geöffnet',
        expires: 'Läuft ab',
    },
    requests: { search: 'Unternehmen oder Antragsteller suchen' },
    payments: {
        search: 'Absender, Beschreibung oder Referenz suchen',
        amount: 'Betrag',
        received: 'Eingegangen',
        sender: 'Absender',
        description: 'Beschreibung',
        match: 'Zuordnung',
        candidates: '{count} Kandidat|{count} Kandidaten',
        matchManually: 'Manuell zuordnen',
    },
    proformas: {
        search: 'Nummer, Referenz oder Unternehmen suchen',
        due: 'Fällig',
        copyReference: 'Zahlungsreferenz kopieren',
    },
    invoices: {
        search: 'Nummer oder Unternehmen suchen',
        proforma: 'Proforma',
    },
    aiKeys: { models: 'Modelle', checked: 'Letzte Prüfung' },
    domains: {
        empty: 'Noch keine Adressen.',
        kind: 'Art',
        checked: 'Letzte Prüfung',
        noAction: 'Nichts zu tun: Die Adresse ist verifiziert.',
    },
    jobs: { platform: 'Plattform' },
    onboardings: {
        title: 'Tech-Provider-Onboardings',
        description:
            'Das Embedded Signup jedes Unternehmens mit der Meta-App von Messora: Stand, Fehler und Anzahl der Versuche.',
        detailHint:
            'Die {count} Schritte des Embedded Signup und was bei jedem passiert ist.',
        search: 'Unternehmen, WABA, Nummer oder Name suchen',
        empty: 'Noch keine Onboardings.',
        emptyHint:
            'Sie erscheinen hier, sobald ein Unternehmen WhatsApp über Messora verbindet.',
        disabled: 'Tech Provider ist ausgeschaltet',
        disabledHint:
            'Unternehmen verbinden nur ihre eigenen Meta-Apps. Schalten Sie Tech Provider (nach der Freigabe durch Meta) ein, um Onboardings hier zu verfolgen.',
        status: {
            running: 'Läuft',
            failed: 'Fehlgeschlagen',
            completed: 'Abgeschlossen',
            cancelled: 'Abgebrochen',
        },
        columns: {
            company: 'Unternehmen',
            phone: 'Telefonnummern-ID',
            step: 'Schritt',
            status: 'Status',
            error: 'Fehler',
            attempts: 'Versuche',
            updated: 'Aktualisiert',
        },
        done: 'Erledigt',
        steps: {
            exchange: {
                name: 'Code-Austausch',
                hint: 'Der Einmalcode von Meta wird zum Business-Token; WABA und Nummer werden damit geprüft.',
            },
            claim: {
                name: 'Zuordnung',
                hint: 'Die WABA wird dem Unternehmen zugeordnet und sein Konto gespeichert (bis zum Ende deaktiviert).',
            },
            subscribe: {
                name: 'Webhook-Abonnement',
                hint: 'Die App von Messora abonniert die Webhooks der WABA.',
            },
            register: {
                name: 'Nummernregistrierung',
                hint: 'Die Nummer wird mit ihrer PIN für die Bestätigung in zwei Schritten für die Cloud API registriert.',
            },
            sync_contacts: {
                name: 'Kontakte vom Telefon anfordern',
                hint: 'Fordert die Kontakte aus der WhatsApp-Business-App an. Meta nimmt das einmal pro Nummer innerhalb von 24 Stunden an.',
            },
            sync_history: {
                name: 'Chatverlauf vom Telefon anfordern',
                hint: 'Fordert die Chats der letzten 6 Monate aus der WhatsApp-Business-App an. Bei Ablehnung wird es 24 Stunden lang erneut versucht.',
            },
            finish: {
                name: 'Abschluss',
                hint: 'Nummern und Token-Status werden ausgelesen und das Konto geht live.',
            },
        },
        timeline: 'Schritte',
        actions: 'Aktionen',
        business: 'Business-ID',
        pin: 'PIN',
        pinGenerated: 'Von Messora erzeugt',
        pinOwn: 'Vom Unternehmen gewählt',
        started: 'Gestartet',
        completed: 'Abgeschlossen',
        openCompany: 'Unternehmen öffnen',
        retry: 'Ab dem fehlgeschlagenen Schritt wiederholen',
        retried: 'Onboarding erneut gestartet.',
        abandon: 'Als abgebrochen markieren',
        abandoned: 'Onboarding als abgebrochen markiert.',
        abandonTitle: 'Dieses Onboarding als abgebrochen markieren?',
        abandonBody:
            'Es wird so abgebrochen, wie es das Unternehmen tun würde: Die App von Messora verlässt die WABA, die Zuordnung wird entfernt und ein Konto ohne Verlauf wird gelöscht.',
        losesData:
            'Kontakte und Chats vom Telefon kommen möglicherweise noch an. Wenn Sie dies als abgebrochen markieren, geht das, was noch unterwegs ist, verloren und kann für diese Nummer nicht erneut angefordert werden.',
        reason: 'Grund (Audit-Log, optional)',
        codeRequired:
            'Der Code-Austausch ist fehlgeschlagen: Der Code von Meta funktioniert nur einmal, daher muss sich das Unternehmen in seinem Panel erneut mit Meta verbinden.',
    },
    plans: {
        month: 'Monat',
        tenantCount: '{count} Unternehmen|{count} Unternehmen',
        compare: 'Alle Tarife im Vergleich',
        visibility: 'Sichtbarkeit',
        showTenants: 'Unternehmen mit diesem Tarif',
        empty: 'Noch keine Tarife.',
        editHint:
            'Schlüssel {key} · 1 Unternehmen nutzt ihn. Änderungen wirken dort innerhalb von 30 Sekunden.|Schlüssel {key} · {count} Unternehmen nutzen ihn. Änderungen wirken dort innerhalb von 30 Sekunden.',
        saved: 'Alle Änderungen gespeichert',
        fixErrors: 'Korrigieren Sie zuerst die markierten Felder.',
        publicHint:
            'Wird auf der Preisseite und im Tarifvergleich der Workspaces angezeigt.',
        customPricingHint:
            'Wird als „auf Anfrage“ angezeigt; die Preise unten bleiben als Referenz erhalten.',
        yearlyHint: 'Ohne Jahrespreis kostet ein Jahr zehn Monate.',
        yearlyWarning: 'Der Jahrespreis ist höher als zwölf Monatszahlungen.',
        planned: 'Demnächst',
        previewHint: 'So erscheint der Tarif auf der öffentlichen Preisseite.',
        previewHidden: 'Nicht öffentlich: auf der Preisseite ausgeblendet',
        previewStart: 'Kostenlos testen',
        previewContact: 'Vertrieb kontaktieren',
        tabs: {
            general: 'Allgemein',
            pricing: 'Preise',
            limits: 'Limits',
            features: 'Funktionen',
            extensions: 'Erweiterungen',
            tiers: 'Kontaktstufen',
            preview: 'Vorschau',
            history: 'Verlauf',
        },
        sections: {
            identity: 'Name und Beschreibung',
            identityHint:
                'Wird Unternehmen und auf der Preisseite in ihrer Sprache angezeigt.',
            visibility: 'Verfügbarkeit',
            pricing: 'Listenpreise',
            pricingHint:
                'In US-Dollar. Ob die Steuer enthalten ist, legen die Abrechnungseinstellungen fest. Leer: nicht angezeigt und nicht verkauft.',
        },
        limitGroups: {
            workspace: 'Workspace',
            messaging: 'Messaging',
            ai: 'KI',
            api: 'API und Webhooks',
        },
        featureGroups: {
            messaging: 'Messaging',
            ai: 'KI',
            integrations: 'Integrationen',
            workspace: 'Workspace',
            mcp: 'MCP-Tool-Pakete',
            automation: 'Automatisierung',
        },
        marketExtension: 'Market-Erweiterung: {key}',
        featureNames: {
            mcp_server: 'MCP-Server',
            ai_assistant: 'KI-Assistent',
        },
        featureHints: {
            mcp_server:
                'Claude, ChatGPT, Cursor und andere KI-Clients arbeiten über MCP mit dem Workspace (Tool-Pakete je nach Tarif).',
            ai_assistant:
                'Der Assistent im Panel, der dieselben Tools mit den KI-Schlüsseln und KI-Credits von Messora ausführt.',
        },
        units: {
            count: 'Stück',
            per_second: '/ Sekunde',
            per_minute: '/ Minute',
            per_month: '/ Monat',
            bytes: 'GiB',
            credits: 'Credits / Monat',
        },
        errors: {
            key: 'Kleinbuchstaben, Ziffern, - und _; 2–31 Zeichen, beginnend mit einem Buchstaben.',
            required: 'Pflichtfeld.',
            tooLong: 'Zu lang.',
            price: 'Ein Preis wie 29 oder 29.50.',
            limit: 'Eine ganze Zahl, 0 oder größer.',
        },
        tiers: {
            title: 'Kontaktstufen',
            placeholder:
                'Kontaktbereiche mit ihren Preismultiplikatoren werden hier verwaltet, sobald Kartenzahlungen aktiviert sind.',
        },
    },
    admins: {
        nav: 'Plattform-Admins',
        title: 'Plattform-Admins',
        description:
            'Personen, die sich in diesem Admin-Bereich anmelden können. Hinzufügen und Entfernen erfordern einen Grund und einen Authenticator-Code.',
        listTitle: 'Admins',
        name: 'Name',
        email: 'E-Mail',
        mfa: 'Zwei-Faktor',
        mfaOn: 'Aktiv',
        mfaOff: 'Noch nicht eingerichtet',
        lastLogin: 'Letzte Anmeldung',
        since: 'Admin seit',
        never: 'Nie',
        you: 'Sie',
        disabled: 'Deaktiviert',
        addTitle: 'Admin hinzufügen',
        addDescription:
            'Die Person braucht ein Messora-Konto. Es wird keine Einladung verschickt: Wer noch kein Konto hat, registriert sich zuerst.',
        emailPlaceholder: 'name@beispiel.de',
        add: 'Admin hinzufügen',
        remove: 'Entfernen',
        removeTitle: '{email} als Plattform-Admin entfernen?',
        removeBody:
            'Die Sitzungen im Admin-Bereich enden sofort. Konto und Arbeitsbereiche bleiben unverändert.',
        selfHint: 'Sie können sich nicht selbst entfernen.',
        lastHint: 'Der letzte aktive Admin kann nicht entfernt werden.',
        addReason: 'z. B. neu im Support-Team',
        removeReason: 'z. B. hat das Team verlassen',
        addSummary:
            '{email} kann danach im Admin-Bereich alles sehen und ändern.',
        addedTitle: 'Admin hinzugefügt',
        addedReady:
            '{email} kann sich hier jetzt mit dem eigenen Passwort und Authenticator-Code anmelden.',
        addedSetup:
            '{email} kann sich hier jetzt anmelden. Bei der ersten Anmeldung wird die Zwei-Faktor-Authentifizierung eingerichtet.',
        removedTitle: 'Admin entfernt',
        removedBody:
            '{email} kann sich hier nicht mehr anmelden. Offene Sitzungen wurden beendet.',
    },
    stepUp: {
        step: 'Schritt {n} von 2',
        reason: 'Grund',
        reasonHint: 'Mindestens 3 Zeichen. Wird im Audit-Log festgehalten.',
        code: 'Code aus Ihrer Authenticator-App',
        codeHint:
            'Der sechsstellige Code. Erst mit ihm wird die Änderung ausgeführt.',
        codeRetry:
            'Es wurde nichts geändert. Jeder Code gilt nur einmal: Warten Sie auf den nächsten in der App und geben Sie ihn ein.',
    },
    settings: {
        saved: 'Einstellungen gespeichert.',
        unsaved: 'Ungespeicherte Änderungen',
        reset: 'Verwerfen',
        leaveUnsaved:
            'Sie haben ungespeicherte Änderungen. Seite trotzdem verlassen?',
        leave: 'Ohne Speichern verlassen',
        groups: {
            access: 'Zugang',
            messaging: 'Messaging und KI',
            billing: 'Abrechnung',
            website: 'Marke und Website',
            platform: 'Plattform',
            alerts: 'Überwachung',
        },
        nav: {
            general: 'Registrierung und Adressen',
            flags: 'Feature-Flags',
            branding: 'Marke und Support',
            legal: 'Rechtliche Seiten',
            limits: 'Fair Use',
            media: 'Dateien und Medien',
            alerts: 'Warnungen',
        },
        signup: {
            title: 'Testphase',
            description:
                'Wie lange neue Workspaces Messora testen (Registrierung und hier angelegte Unternehmen).',
            trialDays: 'Tage der Testphase',
            trialDaysHint:
                '1–90 Tage. Unternehmen, die sich bereits in der Testphase befinden, behalten ihr Enddatum.',
        },
        branding: {
            pageTitle: 'Marke und Rechtliches',
            pageDescription:
                'Name, Website- und Support-Links sowie rechtliche Seiten von Messora. Sie erscheinen in E-Mails und auf den Anmeldeseiten.',
            description:
                'E-Mail-Kopf- und -Fußzeilen verwenden diese Angaben; E-Mails der Workspaces zeigen weiterhin den eigenen Namen des Unternehmens.',
            identity: 'Name und Unternehmen',
            links: 'Website und Support',
            product_name: 'Produktname',
            company_name: 'Firmenname',
            company_nameHint: 'In der Fußzeile jeder E-Mail.',
            company_address: 'Postanschrift (optional)',
            website_url: 'Website',
            support_url: 'Support-Seite',
            support_urlHint: 'Der Link „Brauchen Sie Hilfe?“ in jeder E-Mail.',
            help_url: 'Hilfe-Center',
            help_urlHint:
                'Auf den Anmeldeseiten verlinkt. Leer: die Support-Seite.',
            status_url: 'Statusseite (optional)',
            support_email: 'Support-E-Mail (optional)',
        },
        legal: {
            description:
                'Die Seiten, auf die Anmelde- und Registrierungsseiten sowie E-Mails verlinken. Nur https-Adressen.',
            privacy_url: 'Datenschutzerklärung',
            terms_url: 'Nutzungsbedingungen',
            cookies_url: 'Cookie-Richtlinie (optional)',
            data_request_url: 'Formular für Datenanfragen (optional)',
            kvkk_url: 'KVKK-Hinweis (optional)',
            kvkk_urlHint:
                'Wird Personen mit der Region Türkei angezeigt; leer blendet den Link aus.',
            data_request_urlHint:
                'Zugleich die Adresse zur Datenlöschung, die Meta angegeben wird.',
        },
        fairness: {
            pageTitle: 'Fair Use',
            pageDescription:
                'Alle Unternehmen teilen sich dieselben Server. Diese zwei Limits verhindern, dass ein stark ausgelastetes Unternehmen die anderen warten lässt.',
            title: 'Limits pro Unternehmen',
            description:
                'Für jedes Unternehmen gleich. Eine gespeicherte Änderung gilt innerhalb einer halben Minute.',
            share: 'Anteil eines Unternehmens bei hoher Last',
            shareHint: '5–100 %. Standard 50 %.',
            mps: 'Höchstzahl Kampagnennachrichten pro Sekunde',
            mpsHint:
                'Alle Kampagnen des Unternehmens zusammen. Standard 200; 0 hebt das Limit auf.',
            shareExample:
                'Beispiel: Kann der Server 20 Aufgaben gleichzeitig erledigen, bekommt ein Unternehmen bei hoher Last höchstens {n} davon.',
            mpsExample:
                'Beispiel: Eine Kampagne an 10.000 Personen dauert etwa {time} oder länger.',
            mpsNone: 'Kein Limit: Es gelten nur die Raten von Tarif und Meta.',
            guide: {
                title: 'So funktioniert es',
                shareTitle: 'Anteil',
                share: 'Umfasst alle Hintergrundaufgaben: Senden, Importe, Automationen. Er greift nur, wenn der Server ausgelastet ist; solange Platz ist, darf ein Unternehmen mehr nutzen.',
                mpsTitle: 'Kampagnentempo',
                mps: 'Gilt immer und bremst nur Kampagnen. Antworten aus dem Posteingang sind nicht betroffen.',
                waitTitle: 'Am Limit',
                wait: 'Nichts geht verloren, nichts schlägt fehl. Die Aufgabe wartet kurz und läuft, wenn sie an der Reihe ist.',
                orderTitle: 'Andere Limits',
                order: 'Hat der Tarif des Unternehmens ein niedrigeres Kampagnentempo, gilt dieses. Zusätzlich gilt Metas eigenes Limit pro Nummer.',
                whenTitle: 'Wann ändern?',
                when: 'Senken, wenn während einer großen Kampagne Nachrichten anderer Unternehmen verspätet sind. Kampagnentempo erhöhen, wenn Kampagnen trotz freiem Server langsam sind.',
            },
        },
        media: {
            pageTitle: 'Dateien und Medien',
            pageDescription:
                'Upload-Limits unterhalb der Obergrenzen des Servers (die Limits von Meta und der API bleiben das Maximum).',
            title: 'Upload-Limits',
            description: 'Sie können die eingebauten Limits nur verschärfen.',
            import_max_mb: 'Datei für Kontaktimport',
            logo_max_kb: 'Workspace-Logo',
            inbound_max_mb: 'Gespeicherte Kundendatei',
            range: '{min}–{max} {unit}',
        },
        flags: {
            pageTitle: 'Feature-Flags',
            pageDescription:
                'Plattformweite Schalter für Funktionen, die gerade eingeführt werden. Tarife entscheiden, wer eine Funktion erhält; ein Flag entscheidet, ob es sie überhaupt gibt.',
            title: 'Flags',
            description:
                'Ein ausgeschaltetes Flag blendet die Funktion plattformweit aus; eingeschaltet erscheint sie in den Workspaces, deren Tarif sie enthält.',
            items: {
                oauth_github: {
                    name: 'Mit GitHub anmelden',
                    hint: 'Erfordert die GitHub-OAuth-App.',
                },
                oauth_google: {
                    name: 'Mit Google anmelden',
                    hint: 'Erfordert den Google-OAuth-Client.',
                },
                passkeys: {
                    name: 'Passkeys',
                    hint: 'Passwortlose Anmeldung mit WebAuthn.',
                },
                global_search: {
                    name: 'Globale Suche',
                    hint: 'Die Befehlspalette für Kontakte, Unterhaltungen und mehr.',
                },
                web_push: {
                    name: 'Web-Push-Benachrichtigungen',
                    hint: 'Browser-Benachrichtigungen zusätzlich zu E-Mail und In-App.',
                },
                support_tickets: {
                    name: 'Support-Anfragen',
                    hint: 'Feedback und Support-Anfragen aus dem Panel.',
                },
                media_library: {
                    name: 'Medienbibliothek',
                    hint: 'Die gemeinsame Dateibibliothek des Unternehmens.',
                },
                mcp_server: {
                    name: 'MCP-Server',
                    hint: 'Ein MCP-Endpunkt mit OAuth für KI-Clients.',
                },
                ai_assistant: {
                    name: 'KI-Assistent',
                    hint: 'Der Assistent im Panel.',
                },
                status_page: {
                    name: 'Statusseite',
                    hint: 'status.messora.tech mit der öffentlichen Übersicht.',
                },
            },
        },
    },
};
export default admin;

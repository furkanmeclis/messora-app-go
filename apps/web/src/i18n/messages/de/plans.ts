import type { Messages } from '../en';

/** Plans, usage and gated features. */
const plans: Messages['plans'] = {
    tab: 'Tarif & Nutzung',
    title: 'Tarif & Nutzung',
    description:
        'Ihr Tarif, was er enthält und wie viel davon der Workspace nutzt.',
    current: 'Aktueller Tarif',
    defaultPlan: 'Standardtarif',
    trialUntil:
        'Ihre Testphase endet am {date} (noch {count} Tag).|Ihre Testphase endet am {date} (noch {count} Tage).',
    trialEnd:
        'Ohne bezahlten Tarif ist der Workspace danach schreibgeschützt: Sie können Ihre Daten weiter ansehen und exportieren, der Versand stoppt.',
    overridden: 'Individuelle Limits',
    overriddenHint:
        'Messora hat für diesen Workspace eigene Limits festgelegt.',
    status: {
        trial: 'Testphase',
        active: 'Aktiv',
        past_due: 'Zahlung fällig',
        read_only: 'Nur Lesen',
        canceled: 'Gekündigt',
    },
    usageTitle: 'Nutzung',
    usageHint:
        'API-Aufrufe und AI-Credits beginnen jeden Monat neu (UTC). An einem Limit wird nichts Vorhandenes abgeschaltet, es kann nur nichts Neues hinzugefügt werden. Sind die monatlichen API-Aufrufe oder AI-Credits aufgebraucht, pausieren API-Anfragen und AI-Antworten bis zum nächsten Monat.',
    unlimited: 'Unbegrenzt',
    fairUse: 'Unbegrenzt (Fair Use)',
    of: '{used} von {limit}',
    overLimit:
        'Über dem Limit: Bestehendes funktioniert weiter, aber es kann nichts mehr hinzugefügt werden.',
    resources: {
        users: 'Benutzer',
        phone_numbers: 'WhatsApp-Nummern',
        ai_agents: 'KI-Agenten',
        automation_flows: 'Aktive Automatisierungs-Flows',
        storage_bytes: 'Speicher',
        knowledge_sources: 'Quellen der Wissensdatenbank',
        knowledge_pages: 'Webseiten der Wissensdatenbank',
        knowledge_text_bytes: 'Text der Wissensdatenbank',
        webhook_endpoints: 'Webhook-Endpunkte',
        contacts: 'Kontakte',
    },
    limits: {
        users: 'Benutzer',
        phone_numbers: 'WhatsApp-Nummern',
        ai_agents: 'KI-Agenten',
        automation_flows: 'Aktive Automatisierungs-Flows',
        ai_credits_per_month: 'KI-Credits / Monat',
        api_calls_per_month: 'API-Aufrufe / Monat',
        storage_bytes: 'Speicher',
        knowledge_sources: 'Quellen der Wissensdatenbank',
        knowledge_pages: 'Webseiten der Wissensdatenbank',
        knowledge_text_bytes: 'Text der Wissensdatenbank',
        webhook_endpoints: 'Webhook-Endpunkte',
        webhook_deliveries_per_minute: 'Webhook-Zustellungen / Minute',
        campaign_messages_per_second: 'Kampagnennachrichten / Sekunde',
        contacts: 'Kontakte',
        session_requests_per_minute: 'Panel-Anfragen / Minute',
        api_key_requests_per_minute: 'API-Schlüssel-Anfragen / Minute',
    },
    apiCalls: 'API-Aufrufe in diesem Monat',
    apiCallsNone: 'Die öffentliche API ist nicht Teil dieses Tarifs.',
    credits: {
        title: 'KI-Credits in diesem Monat',
        hint: 'Jede KI-Anfrage verbraucht Credits, längere Gespräche mehr. Bei null enden die KI-Antworten und Gespräche gehen an Ihr Team.',
        remaining: '{remaining} von {granted} Credits übrig',
        usedThisMonth: '{used} Credits in diesem Monat verbraucht',
        resets: 'Wird am {date} zurückgesetzt',
        unlimited: 'Nach Verbrauch, ohne Limit in diesem Tarif',
        exhausted:
            'Die KI-Credits dieses Monats sind aufgebraucht: KI-Antworten und KI-Schritte mit den Schlüsseln von Messora sind bis {date} pausiert.',
    },
    featuresTitle: 'Funktionen',
    partnerActive: {
        title: 'Anbieterprogramm',
        badge: 'Aktiv',
        description:
            'Ihr Workspace ist ein Benachrichtigungsanbieter: Verwalten Sie Ihre Unterkunden, deren Credits und die Credit-Kosten jeder Vorlage über die Partner API mit einem API-Schlüssel, der die Partner-Berechtigungen hat.',
        docs: 'Dokumentation der Partner API',
    },
    included: 'Enthalten',
    notIncluded: 'Nicht enthalten',
    notInstalled: 'Enthalten, noch nicht installiert',
    notActive: 'Enthalten, derzeit nicht aktiv',
    features: {
        custom_smtp: {
            name: 'Eigener SMTP-Server',
            hint: 'E-Mails über den eigenen Mailserver Ihres Unternehmens senden.',
        },
        byo_ai_keys: {
            name: 'Eigene KI-Schlüssel',
            hint: 'Eigene Schlüssel für OpenAI, Anthropic, Gemini oder DeepSeek verwenden; keine Credits nötig.',
        },
        custom_domain: {
            name: 'Eigene Domain',
            hint: 'Panel und API unter Ihrer eigenen Domain öffnen.',
        },
        public_api: {
            name: 'Öffentliche API',
            hint: 'API-Schlüssel für Ihre eigenen Systeme.',
        },
        webhooks: {
            name: 'Webhooks',
            hint: 'Signierte Ereignisbenachrichtigungen an Ihre Systeme.',
        },
        ai_agents: {
            name: 'KI-Agenten',
            hint: 'KI-Antworten, Entwürfe und KI-Automatisierungsschritte.',
        },
        mcp_server: {
            name: 'MCP-Server',
            hint: 'Claude, ChatGPT, Cursor und andere KI-Apps arbeiten über MCP im Workspace.',
        },
        ai_assistant: {
            name: 'KI-Assistent',
            hint: 'Ein Assistent im Panel, der mit Ihren Daten arbeitet; Änderungen erfordern Ihre Genehmigung.',
        },
        mcp_contacts: {
            name: 'MCP: Kontakte',
            hint: 'KI-Apps suchen und bearbeiten Kontakte, Tags und Gruppen.',
        },
        mcp_inbox: {
            name: 'MCP: Posteingang',
            hint: 'KI-Apps lesen Unterhaltungen, antworten und weisen zu.',
        },
        mcp_messaging: {
            name: 'MCP: Nachrichten',
            hint: 'KI-Apps senden Nachrichten und Vorlagen.',
        },
        mcp_templates: {
            name: 'MCP: Vorlagen und Angebote',
            hint: 'KI-Apps erstellen Vorlagenentwürfe und Angebote.',
        },
        mcp_campaigns: {
            name: 'MCP: Kampagnen',
            hint: 'KI-Apps entwerfen, planen und analysieren Kampagnen.',
        },
        mcp_automations: {
            name: 'MCP: Automatisierungen',
            hint: 'KI-Apps erstellen Automatisierungen und schalten sie um.',
        },
        mcp_webhooks: {
            name: 'MCP: Webhooks',
            hint: 'KI-Apps konfigurieren Webhook-Endpunkte.',
        },
        mcp_library: {
            name: 'MCP: Medienbibliothek',
            hint: 'KI-Apps listen die Medienbibliothek auf.',
        },
        mcp_insights: {
            name: 'MCP: Suche und Analysen',
            hint: 'KI-Apps suchen und lesen Analysen.',
        },
        mcp_market: {
            name: 'MCP: Market',
            hint: 'KI-Apps lesen den Market; installiert wird im Market und im Assistenten.',
        },
        mcp_ai_profiles: {
            name: 'MCP: KI-Profile',
            hint: 'KI-Apps lesen und ändern KI-Profile (mit KI-Agenten im Plan).',
        },
        mcp_support: {
            name: 'MCP: Support',
            hint: 'KI-Apps lesen, eröffnen und beantworten die Support-Tickets des Workspace.',
        },
        partner: {
            name: 'Anbieterprogramm (Partner API)',
            hint: 'Unterkunden, ihre Credits mit Ablaufdatum und ein Credit-Tarif pro Vorlage, über die Partner API.',
        },
    },
    compareTitle: 'Tarife vergleichen',
    compareHint:
        'Die Preise sind in der Währung Ihrer Firma (TL in der Türkei, sonst US-Dollar); den Gesamtbetrag mit Steuer zeigt die Seite „Abrechnung“. Jährlich: 12 Monate zum Preis von 10.',
    monthly: 'Monatlich',
    yearly: 'Jährlich',
    perMonth: '{price} / Monat',
    perYear: '{price} / Jahr',
    customPricing: 'Auf Angebot',
    fromPrice: 'ab {price}',
    yourPlan: 'Ihr Tarif',
    change: {
        button: 'Tarif wechseln',
        title: 'Planwechsel anfragen',
        description:
            'Wählen Sie den gewünschten Tarif; Messora meldet sich bei Ihnen. Ohne Wartezeit wechseln Sie, indem Sie den Tarif auf der Seite „Abrechnung“ kaufen.',
        trial: 'Die Anfrage ändert das Enddatum Ihrer Testphase nicht.',
        billing: 'Zur Abrechnung',
        plan: 'Tarif',
        cycle: 'Abrechnung',
        message: 'Nachricht (optional)',
        messagePlaceholder:
            'Z. B. wann Sie wechseln möchten oder was Sie benötigen.',
        submit: 'Anfrage senden',
        sent: 'Anfrage gesendet. Wir melden uns in Kürze bei Ihnen.',
        open: 'Tarifwechsel angefragt: {plan} ({cycle}) am {date}. Wir melden uns in Kürze bei Ihnen.',
        ask: 'Anfrage senden',
    },
    upgrade: {
        title: 'Nicht in Ihrem Tarif',
        hint: '{feature} ist nicht Teil Ihres Tarifs.',
        link: 'Tarife ansehen',
        limit: 'Das Limit Ihres Plans ist erreicht ({resource}: {current} von {limit}).',
        limitAdded: 'Neue Kontakte in dieser Kampagne: {added}.',
        limitShort: 'Das Limit Ihres Tarifs für {resource} ist erreicht.',
        market: 'Im Market installieren',
        marketTitle: 'Eine Market-Erweiterung',
        extension: {
            not_installed:
                '{feature} ist eine Market-Erweiterung: Installieren Sie sie, um sie zu nutzen.',
            not_entitled:
                '{feature} ist nicht in Ihrem Tarif enthalten; Sie erhalten sie im Market.',
            paused: '{feature} ist pausiert: Setzen Sie sie im Market fort.',
            requires_inactive:
                '{feature} benötigt eine andere Erweiterung, die nicht aktiv ist.',
            inactive: '{feature} ist in Ihrem Workspace nicht aktiv.',
        },
    },
    banner: {
        credits:
            'Die KI-Credits dieses Monats sind aufgebraucht; KI-Antworten sind pausiert.',
        link: 'Tarif & Nutzung',
    },
    email: {
        senderTitle: 'Absender',
        senderHint:
            'E-Mails werden vom Absender von Messora mit dem Namen Ihres Unternehmens als Absendername gesendet. Antworten gehen an Ihre Antwortadresse.',
        from: 'Absenderadresse',
        displayName: 'Absendername',
        replyTo: 'Antwortadresse',
        replyToHint:
            'Wohin Antworten auf Ihre E-Mails gehen. Leer: die Adresse von Messora.',
        notConfigured: 'Der Absender von Messora ist noch nicht konfiguriert.',
        mode: {
            platform: 'Messora-Absender',
            custom: 'Ihr SMTP-Server',
        },
        customTitle: 'Ihr eigener SMTP-Server',
        customHint:
            'Enterprise-Tarife können über ihren eigenen Mailserver senden. Schlägt dieser fehl, wird die E-Mail vom Absender von Messora gesendet und hier eine Warnung angezeigt.',
        customLocked:
            'Das Senden über Ihren eigenen SMTP-Server ist Teil des Enterprise-Tarifs.',
        lastFailure:
            'Ihr SMTP-Server ist am {date} fehlgeschlagen ({error}); die E-Mail wurde vom Absender von Messora gesendet.',
        saved: 'E-Mail-Einstellungen gespeichert.',
        replyToInvalid:
            'Geben Sie eine vollständige E-Mail-Adresse ein, z. B. info@example.com.',
    },
    ai: {
        storedUnused:
            'Dieser Workspace hat noch eigene Schlüssel gespeichert. Sie bleiben erhalten, werden in diesem Tarif aber nicht verwendet; Sie können sie löschen.',
        ownLocked:
            'Eigene KI-Schlüssel sind Teil des Enterprise-Tarifs. Bis dahin werden Messora AI und die KI-Credits Ihres Tarifs verwendet.',
        ownFallback:
            'Solange kein eigener Schlüssel gewählt oder der gewählte Schlüssel deaktiviert ist, wird Messora AI verwendet, und KI-Credits werden gezählt.',
    },
    gate: {
        apiKeys:
            'Die öffentliche API ist nicht Teil Ihres Tarifs. API-Schlüssel erfordern den Tarif Growth oder höher.',
        webhooks: 'Webhooks sind nicht Teil Ihres Tarifs.',
    },
    admin: {
        nav: {
            plans: 'Tarife',
            planRequests: 'Tarifanfragen',
            aiKeys: 'KI-Schlüssel',
        },
        plans: {
            title: 'Tarife',
            description:
                'Limits, Funktionen und Listenpreise der Tarife. Änderungen gelten innerhalb von 30 Sekunden für jedes Unternehmen in einem Tarif.',
            add: 'Tarif hinzufügen',
            edit: 'Bearbeiten',
            key: 'Schlüssel',
            name: 'Name',
            nameTr: 'Name (Türkisch)',
            nameEn: 'Name (Englisch)',
            descriptionTr: 'Beschreibung (Türkisch)',
            descriptionEn: 'Beschreibung (Englisch)',
            sort: 'Reihenfolge',
            tenants: 'Unternehmen',
            prices: 'Preise',
            priceMonthly: 'Monatspreis',
            priceYearly: 'Jahrespreis',
            customPricing: 'Preis auf Angebot',
            active: 'Aktiv',
            activeHint: 'Kann Unternehmen zugewiesen werden.',
            public: 'Öffentlich',
            publicHint: 'Wird im Tarifvergleich der Workspaces angezeigt.',
            hidden: 'Verborgen',
            inactive: 'Inaktiv',
            limitsTitle: 'Limits',
            limitsHint: '0 bedeutet kein Limit.',
            featuresTitle: 'Funktionen',
            saved: 'Tarif gespeichert.',
            created: 'Tarif hinzugefügt.',
            keyHint:
                'Kleinbuchstaben, Ziffern, - und _ (später nicht änderbar).',
        },
        tenant: {
            title: 'Tarif',
            description:
                'Der Tarif des Unternehmens, seine Nutzung und KI-Credits.',
            plan: 'Tarif',
            assign: 'Tarif speichern',
            assigned: 'Tarif gespeichert.',
            downgradeHint:
                'Beim Herabstufen eines Tarifs wird nichts gelöscht: Was über einem Limit liegt, funktioniert weiter, nur das Erstellen weiterer Elemente wird abgelehnt.',
            lots: 'Credit-Kontingente',
            lotsEmpty: 'Noch keine Credit-Kontingente.',
            source: { plan: 'Tarif', grant: 'Gutschrift', purchase: 'Kauf' },
            granted: 'Gewährt',
            used: 'Verbraucht',
            remaining: 'Übrig',
            expires: 'Läuft ab',
            never: 'Nie',
            note: 'Notiz',
            grant: 'KI-Credits gewähren',
            grantHint:
                'Zusätzlich zu den monatlichen Credits des Tarifs; in beiden Audit-Logs festgehalten.',
            credits: 'Credits',
            expiresAt: 'Läuft ab (optional)',
            grantNote: 'Grund',
            granted_: 'Credits gewährt.',
            submitGrant: 'Gewähren',
            assignTitle: 'Tarif von {from} auf {to} ändern?',
            assignText:
                'Die neuen Limits und Funktionen gelten sofort. Der laufende Zeitraum, eine Testphase und offene Proformas bleiben unverändert; der neue Preis gilt ab der nächsten Proforma. Die Änderung steht im Audit-Log der Firma.',
        },
        limits: {
            title: 'Eigene Limits',
            description:
                'Limits und Funktionen, die für dieses Unternehmen die des Tarifs ersetzen.',
            none: 'Keine eigenen Limits. Es gelten die Werte des Tarifs.',
            edit: 'Bearbeiten',
            dialogHint:
                'Eine eingeschaltete Zeile ersetzt den Wert des Tarifs. Eine ausgeschaltete folgt dem Tarif.',
            limitsTab: 'Limits',
            template: 'Vorlage',
            pickTemplate: 'Aus Vorlage füllen',
            noTemplates: 'Noch keine Vorlagen',
            templateName: 'Name der Vorlage',
            saveTemplate: 'Als Vorlage speichern',
            updateTemplate: 'Vorlage aktualisieren',
            deleteTemplate: 'Vorlage löschen',
            deleteConfirm:
                '{name} löschen? Die Limits der damit gefüllten Unternehmen bleiben unverändert.',
            templateHint:
                'Eine Vorlage wird in das Unternehmen kopiert. Spätere Änderungen an der Vorlage ändern keine Unternehmen.',
            templateSaved: 'Vorlage gespeichert.',
            templateDeleted: 'Vorlage gelöscht.',
            planValue: 'Im Tarif: {value}',
            useOwn: '{name}: eigener Wert',
            asPlanOn: 'Im Tarif: ein',
            asPlanOff: 'Im Tarif: aus',
            plan: 'Tarif',
            on: 'Ein',
            off: 'Aus',
            clear: 'Alles auf den Tarif zurücksetzen',
            save: 'Limits speichern',
            saved: 'Eigene Limits gespeichert.',
            count: '{count} eigene Werte',
            needPlan: 'Geben Sie dem Unternehmen zuerst einen Tarif.',
        },
        tenants: { plan: 'Tarif' },
        aiKeys: {
            title: 'KI-Schlüssel',
            description:
                'Die Anbieterschlüssel von Messora. Die KI aller Unternehmen läuft immer über diese Schlüssel und wird mit KI-Credits bezahlt.',
            alwaysTitle: 'KI läuft immer über den Plattformschlüssel',
            alwaysHint:
                'Unternehmen können weder Anbieter noch Modell noch Schlüssel wählen und keinen eigenen Schlüssel verbinden. Verwendet wird der unten gewählte Standardschlüssel.',
            add: 'Schlüssel hinzufügen',
            kind: 'Anbieter',
            name: 'Name',
            apiKey: 'API-Schlüssel',
            apiKeyKeep:
                'Leer lassen, um den gespeicherten Schlüssel zu behalten.',
            baseUrl: 'Endpunkt (optional)',
            enabled: 'Aktiviert',
            models: '{count} Modelle',
            test: 'Testen',
            tested: 'Geprüft: {status}',
            remove: 'Entfernen',
            removeConfirm:
                'Den Schlüssel {name} von Messora entfernen? KI, die über diesen Schlüssel läuft, steht still, bis ein anderer Standardschlüssel gewählt ist.',
            removed: 'Schlüssel entfernt.',
            saved: 'Schlüssel gespeichert.',
            empty: 'Noch keine Schlüssel.',
            lastCheck: 'Letzte Prüfung {date}',
            kindsHint:
                'DeepSeek ist nicht verfügbar: Die veröffentlichte Liste der Unterauftragsverarbeiter erlaubt es für den Plattformschlüssel nicht.',
            refusedTitle:
                'DeepSeek-Schlüssel sind für Messora AI nicht zulässig',
            refusedHint:
                '{name}: Die veröffentlichte Liste der Unterauftragsverarbeiter erlaubt DeepSeek für den Plattformschlüssel nicht, daher wird dieser Schlüssel nie verwendet. Entfernen Sie ihn und wählen Sie einen anderen Standardschlüssel, falls er der Standard war.',
            creditsTitle: 'KI-Credits und Standardmodell',
            creditsHint:
                'Pro Aufruf berechnete Credits = Kosten laut Preistabelle der Plattform (USD) × Aufschlag ÷ USD pro Credit, aufgerundet auf 0,001 Credit. Ein Modell ohne Preis kostet pro erfolgreichem Aufruf den Pauschalbetrag.',
            usdPerCredit: 'USD pro Credit',
            markup: 'Aufschlag',
            unpriced: 'Credits pro Aufruf ohne Preis',
            defaultProvider: 'Standardschlüssel',
            defaultModel: 'Standardmodell',
            defaultHint:
                'Jeder Workspace verwendet diesen Schlüssel und dieses Modell. Ohne sie funktioniert die KI nicht. Workspaces sehen nie, welche es sind.',
            none: 'Keiner',
            settingsSaved: 'KI-Einstellungen gespeichert.',
            example: 'Beispiel: Ein Aufruf für 0,002 $ = {credits} Credits.',
            noneWarning:
                'Ohne Standardanbieter bleiben KI-Antworten in allen Workspaces aus.',
        },
        email: {
            title: 'E-Mail-Absender',
            description:
                'Der Absender der Plattform für jede E-Mail (Resend über SMTP). E-Mails der Workspaces werden darüber mit dem Namen des Unternehmens gesendet.',
            source: {
                panel: 'Hier festgelegt',
                env: 'Aus der Umgebung (SMTP_*)',
                none: 'Nicht konfiguriert',
            },
            resendHint:
                'Resend: Host smtp.resend.com, Port 465, TLS „tls“, Benutzer „resend“, Passwort = der Resend-API-Schlüssel; die Absenderadresse muss auf einer in Resend verifizierten Domain liegen.',
            envTitle: 'Umgebung',
            envHint:
                'Ohne hier festgelegten Absender werden die SMTP_*-Werte der Umgebung verwendet.',
            host: 'Host',
            port: 'Port',
            username: 'Benutzer',
            password: 'Passwort',
            passwordKeep:
                'Leer lassen, um das gespeicherte Passwort zu behalten.',
            from: 'Von',
            tls: 'TLS',
            save: 'Absender speichern',
            clear: 'Umgebung verwenden',
            saved: 'Absender gespeichert.',
            testTo: 'Test-E-Mail senden an',
            test: 'Test senden',
            testSent: 'Test-E-Mail gesendet.',
        },
        requests: {
            title: 'Tarifanfragen',
            description: 'Unternehmen, die einen anderen Tarif wünschen.',
            empty: 'Keine Anfragen.',
            all: 'Alle',
            status: { open: 'Offen', done: 'Erledigt', declined: 'Abgelehnt' },
            company: 'Unternehmen',
            from: 'Von',
            to: 'Nach',
            cycle: 'Abrechnung',
            message: 'Nachricht',
            requestedBy: 'Angefragt von',
            created: 'Angefragt',
            resolve: 'Bearbeiten',
            resolveTitle: 'Anfrage abschließen',
            outcome: 'Ergebnis',
            note: 'Notiz',
            apply: 'Angefragten Tarif jetzt zuweisen',
            resolved: 'Anfrage geschlossen.',
        },
    },
};

export default plans;

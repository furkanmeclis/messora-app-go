import type { Messages } from '../en';

const platform: Messages['platform'] = {
    iys: {
        nav: 'İYS',
        title: 'İYS-Pflicht',
        description:
            'Ob Marketingvorlagen an türkische (+90) Nummern die İYS-Erweiterung oder eine erfasste Einwilligung erfordern und welche Unternehmen ausgenommen sind.',
        requirement: 'Pflicht',
        requirementHint:
            'An: Ein Unternehmen ohne İYS-Erweiterung sendet Marketingvorlagen an +90-Nummern nur an Personen mit erfasster Einwilligung. Standardmäßig aus.',
        on: 'An',
        off: 'Aus',
        turnOn: 'Pflicht einschalten',
        turnOff: 'Pflicht ausschalten',
        turnOnWarning:
            'Marketing an +90-Nummern ohne erfasste Einwilligung stoppt sofort für jedes Unternehmen ohne İYS-Erweiterung oder Ausnahme.',
        exemptCount: '{n} Unternehmen sind ausgenommen.',
        saved: 'İYS-Pflicht geändert',
        exemptions: 'Ausgenommene Unternehmen',
        exemptionsHint:
            'Nehmen Sie ein Unternehmen auf seiner Seite aus (Reiter Einstellungen).',
        noExemptions: 'Kein Unternehmen ist ausgenommen.',
        tenantTitle: 'İYS',
        tenantHint:
            'Ob dieses Unternehmen für Marketingnachrichten die İYS-Erweiterung braucht.',
        required: 'İYS erforderlich',
        notRequired: 'İYS nicht erforderlich',
        exempt: 'Ausgenommen',
        configured: 'Verbindung getestet',
        extension: 'Erweiterung: {state}',
        states: {
            active: 'aktiv',
            not_installed: 'nicht installiert',
            not_entitled: 'nicht enthalten',
            paused: 'pausiert',
            requires_inactive: 'benötigt eine andere Erweiterung',
            none: 'keine',
        },
        reason: 'Grund: {reason}',
        exemptAction: 'Von İYS ausnehmen',
        unexempt: 'Ausnahme entfernen',
        exemptHint:
            'Wird im Prüfprotokoll der Plattform und des Unternehmens erfasst.',
        exempted: 'Unternehmen von İYS ausgenommen',
        unexempted: 'Ausnahme entfernt',
    },
    name: 'Plattform-Admin',
    nav: {
        techProvider: 'Meta Tech Provider',
        overview: 'Übersicht',
        tenants: 'Unternehmen',
        users: 'Konten',
        settings: 'Plattformeinstellungen',
        metaRates: 'Meta-Preisliste',
        aiPrices: 'Ora-Preise',
        audit: 'Audit-Log',
        signOut: 'Abmelden',
        sections: {
            today: 'Heute',
            customers: 'Kunden',
            support: 'Support',
            revenue: 'Umsatz',
            growth: 'Wachstum',
            product: 'Produkt',
            health: 'Zustand',
            settings: 'Einstellungen',
        },
        account: 'Mein Konto',
        userMenu: 'Kontomenü',
        privacy: 'Datenschutz',
        supportAccess: 'Support-Zugriffsprotokoll',
        collections: 'Zahlungseingänge',
        documents: 'Belege',
        promotions: 'Aktionen',
        acquisition: 'Akquise',
        visitors: 'Besucher',
        prices: 'Preise',
        mobileApp: 'Mobile App',
        systemStatus: 'Systemstatus',
        mcp: 'MCP',
        fxRate: 'Zentralbankkurs',
        revenueSummary: 'Übersicht',
        tabs: {
            transfer: 'Überweisung',
            card: 'Karte',
            paytr: 'PayTR-Einträge',
            sources: 'Quellen',
            server: 'Server',
            mobile: 'Mobil',
        },
    },
    login: {
        metaTitle: 'Anmeldung Plattform-Admin',
        title: 'Plattform-Admin',
        description:
            'Melden Sie sich an, um Unternehmen und Einstellungen von Messora zu verwalten.',
        submit: 'Anmelden',
        verifyTitle: 'Zwei-Faktor-Authentifizierung',
        verifyDescription:
            'Geben Sie den 6-stelligen Code aus Ihrer Authenticator-App oder einen Wiederherstellungscode ein.',
        verifySubmit: 'Bestätigen',
        useRecovery: 'Wiederherstellungscode verwenden',
        useApp: 'Authenticator-App verwenden',
        bootstrapHint:
            'Es gibt noch keinen Plattform-Admin. Öffnen Sie den von `messora migrate` ausgegebenen Link oder führen Sie `messora admin create` aus.',
    },
    bootstrap: {
        metaTitle: 'Plattform-Admin erstellen',
        title: 'Ersten Plattform-Admin erstellen',
        description:
            'Dieser einmalige Link erstellt das Konto, das die Plattform verwaltet. Anschließend wird die Zwei-Faktor-Authentifizierung eingerichtet.',
        submit: 'Admin erstellen',
        missing:
            'Dieser Link ist unvollständig. Verwenden Sie den vollständigen Link aus dem Migrationsprotokoll.',
        done: 'Es gibt bereits einen Plattform-Admin. Melden Sie sich stattdessen an.',
    },
    enroll: {
        metaTitle: 'Zwei-Faktor-Authentifizierung einrichten',
        title: 'Zwei-Faktor-Authentifizierung einrichten',
        description:
            'Plattform-Admins müssen eine Authenticator-App verwenden. Scannen Sie den Code und geben Sie dann den angezeigten 6-stelligen Code ein.',
        start: 'QR-Code anzeigen',
        secret: 'Oder geben Sie diesen Schlüssel ein: {secret}',
        code: 'Code aus der App',
        confirm: 'Einschalten',
        codesTitle: 'Speichern Sie Ihre Wiederherstellungscodes',
        codesBody:
            'Jeder Code meldet Sie einmal an, falls Sie Ihr Telefon verlieren. Sie werden nur jetzt angezeigt.',
        continue: 'Weiter zum Panel',
    },
    overview: {
        title: 'Übersicht',
    },
    tenants: {
        title: 'Unternehmen',
        description: 'Alle Workspaces der Plattform, neueste zuerst.',
        search: 'Nach Name, Adresse oder Domain suchen',
        allStatuses: 'Alle Status',
        region: {
            source: {
                owner: 'vom Inhaber gewählt',
                signup: 'bei der Registrierung gewählt',
                derived: 'aus der Sprache abgeleitet',
                admin: 'von einem Admin festgelegt',
                backfill: 'automatisch ausgefüllt',
            },
            allRegions: 'Alle Regionen',
            allSources: 'Jede Herkunft',
            needsReview: 'Zu prüfen',
            change: 'Ändern',
            confirm: 'Bestätigen',
            title: 'Region des Unternehmens ändern',
            warning:
                'Die Region bestimmt Währung und Steuer. Bestehende Belege behalten ihre Währung; neue Proformarechnungen verwenden Währung und Steuer der neuen Region. Beide Audit-Logs erfassen die Änderung und den Grund.',
            country: 'Land',
            reason: 'Grund',
            save: 'Region ändern',
        },
        create: 'Neues Unternehmen',
        empty: 'Keine passenden Unternehmen.',
        more: 'Mehr laden',
        columns: {
            name: 'Unternehmen',
            address: 'Adresse',
            status: 'Status',
            subscription: 'Abonnement',
            members: 'Mitglieder',
            created: 'Erstellt',
            region: 'Region',
        },
        status: {
            active: 'Aktiv',
            suspended: 'Gesperrt',
            deleted: 'Gelöscht',
        },
        subscription: {
            trial: 'Testphase',
            active: 'Aktiv',
            past_due: 'Überfällig',
            read_only: 'Nur Lesen',
            canceled: 'Gekündigt',
        },
        trialEnds: 'Testphase endet {date}',
        createTitle: 'Neues Unternehmen',
        createDescription:
            'Eröffnet den Workspace unter einer eigenen Subdomain. Mit einer Inhaberadresse wird sofort eine Einladung verschickt.',
        name: 'Unternehmensname',
        slug: 'Adresse',
        ownerEmail: 'E-Mail des Inhabers (optional)',
        trialDays: 'Testtage',
        trialDaysHint: '0 startet ohne Testphase.',
        language: 'Sprache des Workspace',
        created: 'Unternehmen erstellt.',
        acceptLink: 'Einladungslink (wird einmal angezeigt)',
        acceptLinkHint:
            'Er wurde per E-Mail gesendet, sofern E-Mail konfiguriert ist. Andernfalls teilen Sie ihn selbst.',
        copy: 'Kopieren',
        copied: 'Kopiert.',
    },
    tenant: {
        back: 'Alle Unternehmen',
        open: 'Panel öffnen',
        details: 'Details',
        detailsHint: 'Name, Abostatus und Testphase des Unternehmens.',
        rename: 'Umbenennen',
        save: 'Speichern',
        saved: 'Gespeichert.',
        trialEnd: 'Ende der Testphase',
        clearTrial: 'Leeren',
        noTrial: 'Kein Ende der Testphase',
        subscription: 'Abonnement',
        suspend: 'Sperren',
        unsuspend: 'Sperre aufheben',
        suspendTitle: '{name} sperren?',
        suspendBody:
            'Jede Adresse des Unternehmens antwortet mit „gesperrt“, bis Sie die Sperre aufheben. Die Daten bleiben erhalten.',
        reason: 'Grund',
        suspended: 'Gesperrt: {reason}',
        unsuspended: 'Sperre aufgehoben.',
        inviteOwner: 'Inhaber einladen',
        inviteTitle: 'Inhaber einladen',
        invited: 'Einladung erstellt.',
        domains: 'Domains',
        addDomain: 'Eigene Domain hinzufügen',
        domainName: 'Domain',
        domainHint: 'z. B. panel.example.com',
        verify: 'Jetzt prüfen',
        makePrimary: 'Als Hauptadresse festlegen',
        remove: 'Entfernen',
        removeTitle: '{domain} entfernen?',
        removeBody:
            'Das Unternehmen ist unter dieser Adresse nicht mehr erreichbar.',
        removeAddress: 'Adresse entfernen',
        removeMain:
            'Das ist die Hauptadresse: Links und E-Mails nutzen dann die verbleibende eigene oder die gemeinsame Adresse.',
        dnsRecords: 'DNS-Einträge',
        primary: 'Haupt',
        verified: 'Verifiziert',
        pending: 'Wartet auf DNS',
        subdomain: 'Subdomain',
        notServing: 'Nicht erreichbar (Tarif)',
        hosting: 'Adressen',
        addressesHint:
            'Das Unternehmen arbeitet unter der gemeinsamen Adresse und unter eigenen Adressen. Jede eigene Adresse lässt sich entfernen.',
        sharedHint: 'Für jedes Unternehmen offen, nicht entfernbar.',
        ownHosts: 'Eigene Adressen (Enterprise)',
        sharedOnly: 'Nur gemeinsame Adresse',
        sharedUrl: 'Gemeinsame Adresse',
        linksUrl: 'Links und E-Mails',
        subdomainSlug: 'Name der Subdomain',
        subdomainEnable: 'Subdomain einschalten',
        subdomainRename: 'Subdomain umbenennen',
        subdomainSaved: 'Subdomain gespeichert.',
        ownHostsKurumsal:
            'Eigene Adressen (Subdomain und eigene Domains) gibt es im Enterprise-Tarif. Dieses Unternehmen arbeitet unter der gemeinsamen Adresse.',
        ownHostsPaused:
            'Der Tarif enthält keine eigenen Adressen mehr: Sie bleiben gespeichert, sind aber nicht erreichbar und kehren mit dem Enterprise-Tarif zurück.',
        custom: 'Eigene',
        dns: {
            intro: 'Fügen Sie diese beiden Einträge im DNS-Panel der Domain hinzu (Spaceship, GoDaddy, Cloudflare, …).',
            routing: '1. Weiterleitung',
            routingHint: 'Leitet Besucher zu Messora.',
            verification: '2. Inhaberschaftsprüfung',
            verificationHint:
                'Belegt, dass die Domain Ihnen gehört. Klicken Sie nach dem Hinzufügen auf „Jetzt prüfen“.',
            type: 'Typ',
            host: 'Name (Host)',
            value: 'Wert',
            fullName: 'Vollständiger Name: {name}',
            hostWarning:
                'Geben Sie nur den Kurznamen ein. Die meisten Panels hängen {zone} selbst an; der vollständige Name würde den Eintrag unter dem falschen Namen anlegen.',
            apex: 'Dies ist eine Root-Domain: Die meisten Panels lehnen einen CNAME bei @ ab. Verwenden Sie einen ALIAS-/ANAME-Eintrag, falls Ihr Anbieter einen hat, oder fügen Sie eine Unteradresse wie www hinzu.',
            lastCheck: 'Letzte Prüfung {time}: {error}',
            verified:
                'Inhaberschaft verifiziert. Die Adresse funktioniert, solange der Weiterleitungseintrag bestehen bleibt.',
        },
        txtHint:
            'Fügen Sie diesen TXT-Eintrag beim DNS-Anbieter der Domain hinzu und klicken Sie dann auf „Jetzt prüfen“:',
        support: 'Support-Zugriff',
        supportTitle: 'Panel des Unternehmens öffnen',
        supportBody:
            'Eine zeitlich begrenzte Sitzung, die im Audit-Log des Unternehmens festgehalten wird; sein Panel zeigt währenddessen ein Banner.',
        supportReason: 'Grund (für das Unternehmen sichtbar)',
        supportMinutes: 'Minuten',
        supportWrite: 'Änderungen erlauben (sonst nur Lesen)',
        supportStart: 'Panel öffnen',
        supportStarted: 'Support-Sitzung in einem neuen Tab geöffnet.',
        members: '{count} Mitglied|{count} Mitglieder',
    },
    users: {
        region: 'Region',
        title: 'Konten',
        description: 'Personen aller Unternehmen.',
        search: 'Nach E-Mail oder Name suchen',
        empty: 'Keine passenden Konten.',
        columns: {
            name: 'Name',
            email: 'E-Mail',
            status: 'Status',
            memberships: 'Unternehmen',
            lastLogin: 'Letzte Anmeldung',
        },
        admin: 'Plattform-Admin',
        unverified: 'Nicht verifiziert',
        resetRequired: 'Neues Passwort erforderlich',
        mfa: '2FA',
        locked: 'Gesperrt',
        active: 'Aktiv',
        disabled: 'Deaktiviert',
        never: 'Nie',
    },
    purge: {
        button: 'Endgültig löschen',
        section: 'Endgültige Löschung',
        sectionHint: 'Für Tests und Probekonten. Nicht rückgängig zu machen.',
        suspendFirst: 'Zum Löschen zuerst das Unternehmen sperren.',
        title: '{name} endgültig löschen?',
        companyBody:
            'Alle Datensätze, Dateien und Sucheinträge des Unternehmens werden gelöscht. Niemand erhält eine E-Mail oder Benachrichtigung. Das lässt sich nicht rückgängig machen.',
        endedBody:
            'Löscht die Kontakte, Unterhaltungen und Dateien des Workspace und die Konten, die nur zu ihm gehören. Datum und Zahlungen werden unmittelbar vor der Löschung erneut geprüft. Das kann nicht rückgängig gemacht werden.',
        keepsRecords:
            'Rechnungen, Zahlungen und angenommene Verträge, die gesetzlich aufzubewahren sind, bleiben erhalten.',
        accountBody:
            'Das Konto und alles, was damit verknüpft ist, wird gelöscht. Beiträge der Person in Unternehmen bleiben ohne Namen. Das lässt sich nicht rückgängig machen.',
        checking: 'Zu Löschendes wird gezählt…',
        checkFailed: 'Zählen fehlgeschlagen. Bitte erneut versuchen.',
        again: 'Erneut versuchen',
        rows: 'Datensätze',
        files: 'Dateien',
        search: 'Sucheinträge',
        accounts: 'Konten',
        tables: '{count} Tabelle anzeigen|{count} Tabellen anzeigen',
        includeAccounts:
            'Auch {count} Konto löschen, das nur in diesem Unternehmen ist|Auch {count} Konten löschen, die nur in diesem Unternehmen sind',
        includeAccountsHint: 'Wenn aus, bleiben diese Konten ohne Unternehmen.',
        type: 'Zur Bestätigung {value} eingeben',
        running: 'Wird gelöscht…',
        done: '{name} wurde endgültig gelöscht.',
        failed: 'Die Löschung wurde nicht abgeschlossen. Sie können sie erneut starten.',
        blocked: 'Löschen nicht möglich',
        blockers: {
            first_company: 'Das ist das eigene Unternehmen der Plattform.',
            company_active: 'Das Unternehmen ist aktiv. Zuerst sperren.',
            issued_invoices:
                'Es gibt {count} ausgestellte Rechnung.|Es gibt {count} ausgestellte Rechnungen.',
            received_payments:
                'Es gibt {count} erhaltene Zahlung.|Es gibt {count} erhaltene Zahlungen.',
            platform_admin:
                'Das Konto ist Plattform-Admin. Zuerst den Adminzugang entziehen.',
            sole_owner:
                'Einziger Inhaber von {count} Unternehmen. Zuerst einen anderen Inhaber bestimmen oder das Unternehmen löschen.|Einziger Inhaber von {count} Unternehmen. Zuerst andere Inhaber bestimmen oder die Unternehmen löschen.',
            not_due:
                'Der Workspace läuft wieder oder sein Datum ist noch nicht erreicht.',
            payment_pending:
                'Eine Zahlung dieses Unternehmens wird noch bearbeitet. Schließen Sie sie zuerst ab.',
        },
    },
    user: {
        back: 'Alle Konten',
        memberships: 'Mitgliedschaften',
        none: 'Kein Mitglied eines Unternehmens.',
        companies: 'Unternehmen',
        twoFactor: 'Zwei-Faktor',
        sessions: 'Offene Sitzungen',
        sessionsHint: 'Wo die Person gerade angemeldet ist.',
        noSessions: 'Keine offenen Sitzungen.',
        mobileApp: 'Mobile App',
        devices: 'Geräte mit der App',
        joined: 'Beigetreten am {date}',
        account: 'Konto',
        number: 'Kontonummer',
        signIn: 'Anmeldemethoden',
        password: 'Passwort',
        passwordSet: 'Festgelegt',
        linked: 'Verknüpfte Konten',
        history: 'Admin-Aktionen',
        historyHint: 'Was das Plattformteam an diesem Konto getan hat.',
        noHistory: 'An diesem Konto wurde nichts geändert.',
        disable: 'Konto deaktivieren',
        enable: 'Konto aktivieren',
        disableTitle: '{email} deaktivieren?',
        disableBody:
            'Die Person wird überall abgemeldet und kann sich bei keinem Unternehmen anmelden, bis Sie das Konto aktivieren.',
        resetMfa: 'Zwei-Faktor-Anmeldung zurücksetzen',
        resetMfaTitle: 'Zwei-Faktor-Anmeldung von {email} zurücksetzen?',
        resetMfaBody:
            'Nur für Personen, die ihr Gerät und ihre Wiederherstellungscodes verloren haben. Prüfen Sie zuerst die Identität, und zwar auf einem anderen Weg als dem der Anfrage.',
        resetMfaCheck: 'Wie wurde die Identität geprüft?',
        resetMfaCheckExample:
            'Z. B. Rückruf unter der hinterlegten Firmennummer, Steuernummer verglichen',
        resetMfaCheckHint:
            'Mindestens 10 Zeichen. Nur im Plattform-Audit-Log sichtbar. Schreiben Sie keine Ausweisnummern oder Dokumentinhalte.',
        resetMfaReasonExample:
            'Z. B. Telefon und Wiederherstellungscodes verloren',
        resetMfaReasonHint:
            'Mindestens 10 Zeichen. Auch das Unternehmen der Person sieht ihn im Audit-Log.',
        resetMfaSummary:
            '{email}: Alle Sitzungen enden, die Person erhält per E-Mail einen Link für ein neues Passwort und richtet bei der nächsten Anmeldung die Zwei-Faktor-Anmeldung neu ein.',
        resetMfaDoneTitle: 'Zwei-Faktor-Anmeldung zurückgesetzt',
        resetMfaDone:
            'Eine E-Mail ging an {email}. Mit dem Link darin legt die Person ein neues Passwort fest und meldet sich an.',
        forceReset: 'Neues Passwort verlangen',
        forceResetTitle: 'Neues Passwort verlangen?',
        forceResetBody:
            'Alle Sitzungen enden und die Person erhält einen Link zum Zurücksetzen. Nach dem neuen Passwort klappt die Anmeldung wieder. Die Zwei-Faktor-Anmeldung bleibt an: Wer sein Authenticator-Gerät verloren hat, kommt damit nicht weiter.',
        done: 'Erledigt.',
    },
    support: {
        title: 'Support-Sitzungen',
        description:
            'Jedes Mal, wenn ein Plattform-Admin das Panel eines Unternehmens geöffnet hat.',
        empty: 'Noch keine Support-Sitzungen.',
        columns: {
            company: 'Unternehmen',
            admin: 'Admin',
            reason: 'Grund',
            access: 'Zugriff',
            window: 'Zeitfenster',
        },
        end: 'Jetzt beenden',
        ended: 'Beendet.',
        active: 'Aktiv',
        readOnly: 'Nur Lesen',
        write: 'Änderungen erlaubt',
    },
    settings: {
        title: 'Plattformeinstellungen',
        description: 'Einstellungen, die für die gesamte Plattform gelten.',
        signup: 'Selbstregistrierung',
        signupHint:
            'Jeder kann unter der Plattformadresse ein Unternehmen eröffnen (14-tägige Testphase).',
        addresses: 'Adressen',
        baseDomain: 'Basisdomain',
        adminUrl: 'Admin-Panel',
        platformUrl: 'Registrierungsadresse',
        configured: 'Konfiguriert',
        notConfigured: 'Nicht konfiguriert',
        replyTo: 'Antwortadresse',
        replyToHint: 'Wohin Antworten auf Plattform-E-Mails gehen (optional).',
        saved: 'Einstellungen gespeichert.',
        notSet: 'Nicht festgelegt',
    },
    metaRates: {
        title: 'Meta-Preisliste',
        description:
            'Eine Preisliste für die gesamte Plattform; jedes Unternehmen berechnet seine Nachrichten damit.',
    },
    aiPrices: {
        title: 'Ora-Preise',
        description:
            'Eine Preistabelle für die gesamte Plattform; die Ora-Kosten jedes Unternehmens werden daraus berechnet.',
    },
    audit: {
        title: 'Audit-Log',
        description: 'Was Plattform-Admins getan haben, neueste zuerst.',
        empty: 'Keine Einträge.',
        columns: {
            when: 'Wann',
            who: 'Wer',
            action: 'Aktion',
            company: 'Unternehmen',
            details: 'Details',
        },
        more: 'Mehr laden',
    },
    techProvider: {
        statuses: { ok: 'OK', warning: 'Warnung', error: 'Fehler' },
        title: 'Meta Tech Provider',
        description:
            'Die eigene Meta-App von Messora, mit der Unternehmen WhatsApp über Embedded Signup („Mit Meta verbinden“) verbinden.',
        switch: 'Mit Meta verbinden',
        ownApp: 'Eigene Meta-App der Firma',
        ownAppHint:
            'Wenn aktiv, können Firmen sich auch manuell mit einer eigenen Meta-App verbinden. Wenn aus, werden neue Nummern nur über Meta verbunden; bereits verbundene Nummern funktionieren weiter.',
        switchHint:
            'Wenn aktiviert, sieht jedes Unternehmen „Mit Meta verbinden“. Schalten Sie es erst ein, nachdem Meta Messora als Tech Provider genehmigt hat. Das Ausschalten stoppt auch die Ereignisse der auf diesem Weg verbundenen Unternehmen.',
        ready: 'Eingerichtet',
        incomplete: 'Unvollständig',
        app: 'Meta-App von Messora',
        appHint:
            'App-ID und App-Geheimcode (App-Einstellungen → Allgemeines), die Embedded-Signup-Konfiguration (Facebook Login for Business → Konfigurationen) und ein System-User-Token des Unternehmens von Messora. Geheimnisse werden verschlüsselt gespeichert und nie angezeigt.',
        appId: 'App-ID',
        configurationId: 'Konfigurations-ID für Embedded Signup',
        businessId: 'ID des Unternehmensportfolios',
        businessIdHint:
            'Das Meta-Unternehmen von Messora. Unsere eigenen Nummern werden aus dessen WhatsApp-Konten aufgelistet.',
        appSecret: 'App-Geheimcode',
        systemToken: 'System-User-Token',
        secretPlaceholder: 'Leer lassen, um beizubehalten',
        version: 'Graph-API-Version',
        scopes: 'App Review muss gewähren: {scopes}.',
        saved: 'Tech-Provider-Einstellungen gespeichert.',
        webhook: 'Webhook',
        webhookHint:
            'Tragen Sie diese unter WhatsApp → Konfiguration der App ein und abonnieren Sie die Felder (mindestens messages). Jedes über Messora verbundene Unternehmen nutzt diese eine Adresse.',
        callbackUrl: 'Callback-URL',
        verifyToken: 'Verifizierungstoken',
        rotate: 'Neues Verifizierungstoken',
        unrouted:
            'Ereignisse für unbekannte Konten seit dem Start der API: {count}',
        test: 'Mit Meta testen',
        testHint:
            'Prüft die App-Zugangsdaten und das System-User-Token (debug_token), die Konfigurations-ID und das Webhook-Abonnement der App.',
        testButton: 'Testen',
        coexistence: {
            title: 'Nummern, die auf dem Telefon bleiben (Koexistenz)',
            hint: 'Unternehmen können eine Nummer verbinden und sie weiter in der WhatsApp-Business-App nutzen. Für Kunden erst einschalten, wenn ein Test mit einer echten türkischen Nummer erfolgreich war. Ausschalten wirkt sich nicht auf verbundene Nummern aus.',
            nobody: 'Eingeschaltet, aber kein Arbeitsbereich ist ausgewählt; niemand sieht es.',
        },
        keys: {
            coexistence: 'Nummern, die auf dem Telefon bleiben',
            app: 'App',
            configuration: 'Konfiguration',
            system_user_token: 'System-User-Token',
            webhook: 'Webhook',
        },
        codes: {
            tp_coexistence_ok:
                'Die App hat alle Webhook-Felder abonniert, die diese Nummern brauchen.',
            tp_coexistence_fields:
                'Abonnieren Sie für diese Nummern im Webhook zusätzlich: {missing}.',
            tp_app_ok: 'Meta hat App-ID und App-Geheimcode akzeptiert.',
            tp_app_missing:
                'Geben Sie App-ID und App-Geheimcode der Meta-App von Messora ein.',
            tp_app_invalid: 'Meta hat die App-Zugangsdaten abgelehnt: {detail}',
            tp_configuration_ok:
                'Eine Konfigurations-ID für Embedded Signup ist festgelegt.',
            tp_configuration_missing:
                'Erstellen Sie eine Embedded-Signup-Konfiguration und geben Sie deren ID ein.',
            tp_system_token_ok:
                'Das System-User-Token ist gültig und hat alle Berechtigungen.',
            tp_system_token_missing:
                'Es ist kein System-User-Token des Unternehmens von Messora gespeichert.',
            tp_system_token_invalid:
                'Laut Meta ist das System-User-Token ungültig: {detail}',
            tp_system_token_other_app:
                'Das System-User-Token gehört zur App {token_app}, nicht zu {app_id}.',
            tp_system_token_scopes: 'Dem System-User-Token fehlt {missing}.',
            tp_subscription_ok:
                'Der Webhook der App zeigt auf die Tech-Provider-Adresse von Messora.',
            tp_subscription_missing:
                'Die App hat keinen Webhook für WhatsApp-Business-Konten; tragen Sie {callback_url} mit dem Verifizierungstoken ein.',
            tp_subscription_url:
                'Der Webhook der App zeigt auf {current}, nicht auf {callback_url}.',
            tp_subscription_inactive:
                'Der WhatsApp-Webhook der App ist nicht aktiv.',
            tp_subscription_fields:
                'Der Webhook der App abonniert das Feld messages nicht.',
            tp_subscription_error:
                'Meta hat die Webhook-Abonnements der App nicht zurückgegeben: {detail}',
        },
    },
};
export default platform;

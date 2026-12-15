import type { Messages } from '../en';

const platform: Messages['platform'] = {
    name: 'Plattform-Admin',
    nav: {
        techProvider: 'Meta Tech Provider',
        overview: 'Übersicht',
        tenants: 'Unternehmen',
        users: 'Konten',
        support: 'Support-Sitzungen',
        settings: 'Plattformeinstellungen',
        metaRates: 'Meta-Preisliste',
        aiPrices: 'KI-Preise',
        audit: 'Audit-Log',
        signOut: 'Abmelden',
        catalogue: 'Katalog',
        operations: 'Betrieb',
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
        primary: 'Haupt',
        verified: 'Verifiziert',
        pending: 'Wartet auf DNS',
        subdomain: 'Subdomain',
        notServing: 'Nicht erreichbar (Tarif)',
        hosting: 'Adressen',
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
    user: {
        back: 'Alle Konten',
        memberships: 'Mitgliedschaften',
        none: 'Kein Mitglied eines Unternehmens.',
        disable: 'Konto deaktivieren',
        enable: 'Konto aktivieren',
        disableTitle: '{email} deaktivieren?',
        disableBody:
            'Die Person wird überall abgemeldet und kann sich bei keinem Unternehmen anmelden, bis Sie das Konto aktivieren.',
        forceReset: 'Neues Passwort verlangen',
        forceResetTitle: 'Neues Passwort verlangen?',
        forceResetBody:
            'Alle Sitzungen enden, und die Person erhält einen Link zum Zurücksetzen. Die Anmeldung funktioniert wieder, sobald ein neues Passwort festgelegt ist.',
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
        email: 'Absender',
        emailHint:
            'Plattform-E-Mails laufen über die SMTP-Einstellungen der Installation (in Produktion Resend).',
        configured: 'Konfiguriert',
        notConfigured: 'Nicht konfiguriert',
        from: 'Von',
        host: 'Server',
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
        title: 'KI-Preise',
        description:
            'Eine Preistabelle für die gesamte Plattform; die KI-Kosten jedes Unternehmens werden daraus berechnet.',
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
        switchHint:
            'Wenn aktiviert, sieht jedes Unternehmen „Mit Meta verbinden“. Schalten Sie es erst ein, nachdem Meta Messora als Tech Provider genehmigt hat. Das Ausschalten stoppt auch die Ereignisse der auf diesem Weg verbundenen Unternehmen.',
        ready: 'Eingerichtet',
        incomplete: 'Unvollständig',
        app: 'Meta-App von Messora',
        appHint:
            'App-ID und App-Geheimcode (App-Einstellungen → Allgemeines), die Embedded-Signup-Konfiguration (Facebook Login for Business → Konfigurationen) und ein System-User-Token des Unternehmens von Messora. Geheimnisse werden verschlüsselt gespeichert und nie angezeigt.',
        appId: 'App-ID',
        configurationId: 'Konfigurations-ID für Embedded Signup',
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

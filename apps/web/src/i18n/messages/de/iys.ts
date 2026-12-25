import type { Messages } from '../en';

const iys: Messages['iys'] = {
    notInstalled: {
        title: 'Installieren Sie zuerst die İYS-Erweiterung',
        body: 'İYS ist eine kostenlose Erweiterung im Markt. Sie gilt nur in der Türkei und nur für die Telefonnummern von Kunden in der Türkei (+90).',
        open: 'İYS im Markt öffnen',
    },
    scope: 'İYS-Prüfungen gelten nur für Marketingvorlagen an türkische (+90) Nummern. Andere Länder und Servicenachrichten sind nicht betroffen.',
    requirement: {
        required:
            'Die Plattform verlangt İYS oder eine erfasste Einwilligung für Marketing an +90-Nummern.',
        exempt: 'Ihr Unternehmen ist von der İYS-Pflicht ausgenommen.',
    },
    settings: {
        title: 'Verbindung',
        description:
            'Ihr İYS-Integrator, Ihre İYS- und Markencodes und wer die Nachrichten sendet.',
        provider: 'Integrator',
        providers: {
            iletimerkezi: 'İleti Merkezi',
            netgsm: 'NetGSM',
            direct: 'Direkter İYS-Zugang',
        },
        providerHints: {
            iletimerkezi:
                'API-Schlüssel und Hash aus Ihrem İleti-Merkezi-Konto.',
            netgsm: 'Ihr NetGSM-Benutzercode und Passwort; NetGSM meldet Messora auch Änderungen der Einwilligung.',
            direct: 'Ihr eigener İYS-API-Benutzer (für Unternehmen mit direktem Zugang).',
        },
        iysCode: 'İYS-Code',
        brandCode: 'Markencode',
        credentials: 'Zugangsdaten',
        credentialsSet:
            'Gespeichert (endet auf {hint}). Geben Sie neue Werte ein, um sie zu ersetzen.',
        credentialsSetNoHint:
            'Gespeichert. Geben Sie neue Werte ein, um sie zu ersetzen.',
        clearCredentials: 'Gespeicherte Zugangsdaten entfernen',
        sender: 'Absender',
        senderKinds: {
            company: 'Unternehmen',
            sole_trader: 'Einzelunternehmen',
        },
        tradeName: 'Firma',
        mersis: 'MERSİS-Nummer',
        soleTraderName: 'Name des Inhabers',
        soleTraderId: 'Identitätsnummer des Inhabers (T.C.)',
        soleTraderIdSet: 'Gespeichert; nur zum Ändern erneut eingeben.',
        recipientType: 'Empfänger',
        recipientTypes: {
            BIREYSEL: 'Privatpersonen (BİREYSEL)',
            TACIR: 'Unternehmen (TACİR)',
        },
        reportMode: 'Widerspruchsmeldungen an İYS',
        reportModes: {
            approval: 'Nach meiner Freigabe',
            automatic: 'Automatisch',
            off: 'Nicht durch Messora',
        },
        reportModeHints: {
            approval:
                'Jeder Widerspruch wartet auf Sie; die Frist endet drei Werktage nach dem Widerspruch.',
            automatic: 'Widersprüche werden bei Eingang an İYS gesendet.',
            off: 'Sie melden Widersprüche selbst; Messora informiert Sie trotzdem über jeden.',
        },
        notify: 'Wer benachrichtigt wird',
        notifyHint: 'Niemand gewählt: Inhaber und Administratoren.',
        saved: 'İYS-Einstellungen gespeichert',
        test: 'Verbindung testen',
        testOk: 'Die Verbindung funktioniert.',
        testFailed: 'Die Verbindung hat nicht funktioniert: {message}',
        verified: 'Geprüft am {date}',
        notVerified: 'Noch nicht getestet',
        webhook: 'Adresse für NetGSM',
        webhookHint:
            'Geben Sie diese Adresse NetGSM für İYS-Einwilligungsänderungen. Halten Sie sie geheim.',
        copy: 'Kopieren',
        copied: 'Kopiert',
        keywords: 'Widerspruchswörter',
        keywordsBody:
            'Kunden beenden Marketing mit Ihren Stoppwörtern (Einstellungen › Einwilligung und Abmeldung). Fügen Sie türkische Ausdrücke wie „istemiyorum“ hinzu, damit türkische Kunden verstanden werden.',
        addPhrases: 'Vorgeschlagene türkische Ausdrücke hinzufügen',
        phrasesAdded: 'Ausdrücke zu Ihren Stoppwörtern hinzugefügt',
        openConsent: 'Einwilligungseinstellungen öffnen',
        testErrors: {
            not_configured:
                'Wählen Sie zuerst Ihren İYS-Integrator, geben Sie die Zugangsdaten ein und speichern Sie.',
            auth: 'Der Integrator hat die Zugangsdaten abgelehnt, der API-Zugang ist aus oder die İYS-Marke ist nicht aktiv.',
            rate_limited:
                'Der Integrator meldet zu viele Anfragen; versuchen Sie es in einer Minute erneut.',
            invalid:
                'Der Integrator hat die Anfrage abgelehnt; prüfen Sie den İYS-Code und den Markencode.',
            other: 'Der Integrator ist nicht erreichbar; versuchen Sie es später erneut.',
        },
    },
    field: {
        api_key: 'API-Schlüssel',
        api_hash: 'API-Hash',
        user_code: 'Benutzercode',
        password: 'Passwort',
        username: 'Benutzername',
        sandbox: 'Testumgebung (ja/nein)',
    },
    reports: {
        title: 'Widerspruchsmeldungen',
        description:
            'WhatsApp-Widersprüche türkischer Nummern, binnen drei Werktagen an İYS zu melden.',
        empty: 'Noch keine Meldungen.',
        all: 'Alle',
        columns: {
            phone: 'Nummer',
            consentAt: 'Widerspruch',
            source: 'Quelle',
            due: 'Frist',
            state: 'Status',
        },
        states: {
            awaiting_approval: 'Wartet auf Freigabe',
            queued: 'In Warteschlange',
            sent: 'Gesendet',
            failed: 'Fehlgeschlagen',
            cancelled: 'Storniert',
        },
        sources: {
            keyword: 'Schlüsselwort',
            manual: 'Von einem Mitglied geändert',
            import: 'Import',
            api: 'API',
            automation: 'Automatisierung',
            meta_user_preferences: 'In WhatsApp gestoppt',
        },
        approve: 'An İYS senden',
        approved: 'Für İYS in die Warteschlange gestellt',
        cancel: 'Nicht senden',
        cancelTitle: 'Diesen Widerspruch nicht melden?',
        cancelBody:
            'Geben Sie den Grund an. Er wird im Prüfprotokoll gespeichert.',
        cancelReason: 'Grund',
        cancelled: 'Meldung storniert',
        overdue: 'Überfällig',
        attempts: '{n} Versuche; letzter Fehler: {error}',
        more: 'Mehr anzeigen',
    },
    templates: {
        title: 'Prüfung der Marketingvorlagen',
        description:
            'Nur Hinweise: was jeder Marketingvorlage für İYS zu fehlen scheint. Nichts wird blockiert.',
        empty: 'Keine Marketingvorlagen.',
        ok: 'Nichts scheint zu fehlen',
        findings: {
            missing_trade_name: 'Ihre Firma erscheint nicht',
            missing_mersis: 'Ihre MERSİS-Nummer erscheint nicht',
            missing_opt_out:
                'Keine Abmeldemöglichkeit (z. B. „RET antworten zum Abbestellen“)',
            missing_contact:
                'Keine Telefonnummer, Adresse oder Link, um Sie zu erreichen',
        },
    },
    evidence: {
        title: 'Einwilligungsnachweise',
        description:
            'Eine CSV-Datei der türkischen Nummern, deren Einwilligung, İYS-Status oder Meldung sich im Zeitraum geändert hat (höchstens 366 Tage). Zugangsdaten sind nie enthalten.',
        from: 'Von',
        to: 'Bis',
        download: 'CSV herunterladen',
    },
    preflight: {
        title: 'İYS (türkische Nummern)',
        inScope: '{n} türkische (+90) Nummern erhalten diese Marketingvorlage.',
        unconsented: '{n} davon haben keine erfasste Marketingeinwilligung.',
        checked:
            'İYS: {ret} abgelehnt (übersprungen), {unknown} ohne Eintrag (mit Warnung gesendet), {unavailable} beim Start der Kampagne geprüft.',
        consentedOnly: 'Nur an Personen mit Einwilligung senden',
        consentedOnlyHint:
            '{n} türkische Nummern ohne erfasste Einwilligung werden übersprungen. Andernfalls erhalten sie sie auch.',
        gateNeeded:
            'Der Start stoppt hier, bis Sie wählen: İYS installieren oder nur an Personen mit Einwilligung senden.',
        choose: 'Auswählen',
        suggested:
            'Ihre Zielgruppe enthält türkische Nummern. Die kostenlose İYS-Erweiterung prüft sie vor dem Senden bei İYS.',
        findings: 'Der Vorlage scheint zu fehlen:',
    },
    gate: {
        later: 'Nicht jetzt',
        consentedOnlySet:
            'Nur Personen mit Einwilligung erhalten diese Kampagne. Starten Sie sie erneut.',
    },
    recommend: {
        title: 'Kunden in der Türkei? İYS installieren (kostenlos)',
        body: 'Ihre Kontakte enthalten türkische (+90) Nummern. Die İYS-Erweiterung prüft die Marketingeinwilligung bei İYS und meldet Widersprüche. Sie gilt nur in der Türkei.',
        open: 'İYS im Markt öffnen',
    },
    openSettings: 'İYS-Einstellungen öffnen',
};
export default iys;

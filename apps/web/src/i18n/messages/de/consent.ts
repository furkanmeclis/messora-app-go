import type { Messages } from '../en';

const consent: Messages['consent'] = {
    statuses: {
        opted_in: 'Eingewilligt',
        unknown: 'Unbekannt',
        opt_out_requested: 'Abmeldung angefragt',
        opted_out: 'Abgemeldet',
        resubscribed: 'Wieder angemeldet',
    },
    categories: {
        marketing: 'Marketing',
        service: 'Service',
        all: 'Beide',
    },
    categoryHints: {
        marketing: 'Kampagnen, Angebote und andere Marketing-Vorlagen.',
        service:
            'Utility- und Authentifizierungsvorlagen, etwa Bestellupdates und Codes.',
        all: 'Marketing und Service gleichzeitig.',
    },
    flags: {
        metaStopped: 'In WhatsApp gestoppt',
        metaStoppedHint:
            'Der Kunde hat in WhatsApp „Stopp“ für Ihre Marketingnachrichten gewählt. Marketing bleibt gesperrt, bis er dort „Fortsetzen“ wählt.',
        undeliverable: 'Nicht zustellbar',
        undeliverableHint:
            'Meta konnte an diese Nummer nicht zustellen. Es wird nichts gesendet, bis der Kunde wieder schreibt.',
        undeliverableCode: 'Meta-Fehler {code}',
    },
    reasons: {
        iys_required: 'Keine Einwilligung; İYS erforderlich',
        iys_ret: 'In İYS abgelehnt',
        iys_unknown: 'Kein Eintrag in İYS',
        iys_unavailable: 'İYS nicht erreichbar',
        iys_no_consent: 'Ohne Einwilligung (nur mit Einwilligung)',
        opted_out: 'Abgemeldet',
        meta_marketing_stopped: 'Marketing in WhatsApp gestoppt',
        undeliverable: 'Nicht zustellbare Nummer',
        opt_out_requested: 'Bat um Abmeldung',
        consent_unknown: 'Keine erfasste Einwilligung',
        replied_after_opt_out: 'Nach Abmeldung wieder geschrieben',
        authentication_needs_phone: 'Einmalcodes benötigen eine Telefonnummer',
        no_whatsapp_id: 'Über WhatsApp nicht erreichbar',
    },
    reasonHelp: {
        iys_required:
            'Eine türkische Nummer ohne erfasste Marketingeinwilligung, und die Plattform verlangt İYS.',
        iys_ret:
            'İYS verzeichnet, dass diese Nummer Marketingnachrichten abgelehnt hat.',
        iys_unknown:
            'İYS hat keinen Eintrag zu der Nummer; sie wird mit Warnung gesendet.',
        iys_unavailable:
            'İYS konnte nicht befragt werden; die Kampagne wartet, statt zu senden.',
        iys_no_consent:
            'Die Kampagne geht nur an Personen mit Einwilligung, und diese türkische Nummer hat keine erfasste Einwilligung.',
        opted_out:
            'Der Kontakt hat sich von dieser Art von Nachrichten abgemeldet.',
        meta_marketing_stopped:
            'Der Kontakt hat Ihre Marketingnachrichten in WhatsApp deaktiviert.',
        undeliverable:
            'Meta konnte nicht an die Nummer zustellen; sie ist wieder erreichbar, sobald der Kunde schreibt.',
        opt_out_requested:
            'Der Kontakt bat um Abmeldung. Marketing wartet, bis ein Agent die Abmeldung bestätigt oder die Anfrage verwirft.',
        consent_unknown:
            'Es gibt keinen Nachweis, dass der Kontakt Marketing zugestimmt hat.',
        replied_after_opt_out:
            'Der Kontakt hat sich abgemeldet, aber wieder geschrieben, daher ist eine Antwort in dieser Unterhaltung erlaubt.',
        authentication_needs_phone:
            'Vorlagen mit Einmalcodes gehen nur an Telefonnummern, und diese Personen verbergen ihre in WhatsApp.',
        no_whatsapp_id:
            'Sie haben keine Telefonnummer, und WhatsApp hat dieser Nummer keinen Weg gegeben, ihnen zu schreiben. Das ändert sich, sobald sie ihr schreiben.',
    },
    events: {
        opt_in: 'Eingewilligt',
        opt_out: 'Abgemeldet',
        opt_out_requested: 'Bat um Abmeldung',
        resubscribed: 'Wieder angemeldet',
        unknown: 'Auf unbekannt gesetzt',
        meta_marketing_stopped: 'Marketing in WhatsApp gestoppt',
        meta_marketing_resumed: 'Marketing in WhatsApp fortgesetzt',
        undeliverable: 'Von Meta als nicht zustellbar markiert',
        deliverable: 'Wieder erreichbar',
    },
    sources: {
        manual: 'manuell',
        bulk: 'Sammelaktion',
        api: 'API',
        import: 'Import',
        keyword: 'Schlüsselwort in einer Nachricht',
        meta_user_preferences: 'WhatsApp-Einstellung',
        imported_from_phone: 'Import vom Handy',
        meta_error: 'Meta-Fehler',
        automation: 'Automatisierung',
        inbound: 'Kundennachricht',
    },
    card: {
        title: 'Abonnement & Einwilligung',
        description:
            'Marketing-Vorlagen erfordern eine Marketing-Einwilligung; Utility- und Authentifizierungsvorlagen eine Service-Einwilligung.',
        change: 'Einwilligung ändern',
        confirmOptOut: 'Abmeldung bestätigen',
        clearRequest: 'Angemeldet lassen',
        requestPending:
            'Der Kontakt möchte keine Nachrichten mehr erhalten. Marketing ist pausiert, bis Sie die Abmeldung bestätigen oder die Anfrage verwerfen.',
        updated: 'aktualisiert {time}',
        reason: 'Grund: {reason}',
    },
    dialog: {
        title: 'Einwilligung ändern',
        description:
            'Jede Änderung wird mit Ihrem Namen und dem Grund im Einwilligungsverlauf gespeichert.',
        category: 'Kategorie',
        status: 'Neuer Status',
        reason: 'Grund',
        reasonPlaceholder:
            'z. B. Telefonisch gebeten, keine Angebote mehr zu senden',
        reasonRequired: 'Geben Sie an, warum sich der Kontakt abgemeldet hat.',
        hardNote:
            'Ein Kunde, der Marketing in WhatsApp gestoppt hat, oder eine Nummer, an die Meta nicht zustellen kann, bleibt unabhängig von der Auswahl hier gesperrt.',
        save: 'Speichern',
        saved: 'Einwilligung aktualisiert.',
    },
    history: {
        title: 'Einwilligungsverlauf',
        empty: 'Noch keine Einwilligungsänderungen.',
        emptyRecorded:
            'Zum aktuellen Status gibt es keinen Verlaufseintrag; der Kontakt wurde zum Beispiel möglicherweise von einem Telefon übernommen.',
        loadFailed: 'Der Einwilligungsverlauf konnte nicht geladen werden.',
        by: 'von {name}',
        automatic: 'automatisch',
        via: 'über {source}',
        both: 'beide',
    },
    filters: {
        marketing: 'Marketing-Einwilligung',
        service: 'Service-Einwilligung',
        reachability: 'Erreichbarkeit',
    },
    preflight: {
        title: 'Wer diese Nachricht erhält',
        checking: 'Einwilligung der Zielgruppe wird geprüft…',
        failed: 'Die Einwilligung konnte nicht geprüft werden: {message}',
        audience:
            'Ihre Zielgruppe umfasst {n} Person|Ihre Zielgruppe umfasst {n} Personen',
        refused: '; {n} möchten keine Nachrichten erhalten.',
        blockedOnly: '; {n} können diese Nachricht nicht erhalten.',
        allClear: '; alle können diese Nachricht erhalten.',
        eligible: '{n} erhalten sie',
        eligibleWarned: '{n} erhalten sie, davon {warned} mit Warnung',
        blocked: 'Nicht gesendet ({n})',
        warned: 'Mit Warnung gesendet ({n})',
        hard: 'Immer gesperrt',
        category: {
            marketing:
                'Dies ist eine Marketing-Vorlage: Sie erfordert eine Marketing-Einwilligung.',
            utility:
                'Dies ist eine Utility-Vorlage: Sie erfordert eine Service-Einwilligung, keine Marketing-Einwilligung.',
            authentication:
                'Dies ist eine Authentifizierungsvorlage: Sie erfordert eine Service-Einwilligung, keine Marketing-Einwilligung.',
        },
        hardNote:
            'An abgemeldete Kontakte, Kunden, die Ihr Marketing in WhatsApp gestoppt haben, und nicht zustellbare Nummern kann nie gesendet werden: Keine Einstellung, kein API-Aufruf und keine Automatisierung hebt das auf.',
        unknownPolicy: {
            allow: 'Ihr Unternehmen sendet Marketing an Kontakte ohne erfasste Einwilligung, mit einer Warnung.',
            block: 'Ihr Unternehmen sendet kein Marketing an Kontakte ohne erfasste Einwilligung.',
        },
        changePolicy: 'In den Einwilligungseinstellungen ändern',
        newContacts:
            'Neue Kontakte in dieser Zielgruppe: {n}. Sie zählen noch nicht zu Ihrem Tarif, sondern erst, wenn Sie ihnen schreiben (derzeit {used} von {limit}).',
        overContactLimit:
            'Diese Kampagne überschreitet das Kontaktlimit Ihres Tarifs: Das Limit ist {limit}, belegt sind {used}, neu wären {n}. Verkleinern Sie die Zielgruppe oder wechseln Sie in einen höheren Tarif, um sie zu starten.',
        noneEligible:
            'Niemand in dieser Zielgruppe kann diese Vorlage erhalten.',
        confirmEligible:
            '{n} Kontakt erhält „{template}“ sofort. |{n} Kontakte erhalten „{template}“ sofort. ',
    },
    settings: {
        tab: 'Abonnement & Einwilligung',
        hardTitle: 'Immer gesperrt',
        hardBody:
            'Kontakte, die sich von einer Kategorie abgemeldet haben, Kunden, die Ihr Marketing in WhatsApp gestoppt haben, und Nummern, an die Meta nicht zustellen konnte, erhalten diese Nachrichten nie. Einstellungen, die API und Automatisierungen können das nicht aufheben.',
        unknownTitle: 'Marketing ohne erfasste Einwilligung',
        unknownDescription:
            'Manuell hinzugefügte, importierte oder selbst zuerst schreibende Kontakte haben oft keine erfasste Marketing-Einwilligung.',
        unknown: {
            allow: 'Mit Warnung senden',
            allowHint:
                'Für den Anfang empfohlen. Die Kampagnenprüfung zeigt, wie viele keine erfasste Einwilligung haben.',
            block: 'Nicht senden',
            blockHint:
                'Nur Kontakte, die eingewilligt haben oder wieder angemeldet sind, erhalten Marketing.',
        },
        steps: {
            who: {
                title: 'Wer erhält Marketing-Nachrichten?',
                description:
                    'Wer zugestimmt hat, erhält sie; wer sich abgemeldet hat, nicht. Über Kontakte ohne erfasste Einwilligung entscheiden Sie.',
            },
            stop: {
                title: 'Wie meldet sich ein Kunde ab?',
                description:
                    'Indem er Ihnen schreibt. Eindeutige Wörter wirken sofort, unklare Formulierungen bestätigt Ihr Team.',
            },
            back: {
                title: 'Wie kommt er zurück?',
                description:
                    'Ein abgemeldeter Kunde meldet sich mit einem dieser Wörter wieder an.',
            },
            reply: {
                title: 'Welche Antwort erhält er?',
                description:
                    'Die automatische Antwort, die Ab- oder Wiederanmeldung bestätigt.',
            },
        },
        keywordsDescription:
            'Nachrichten von Kunden werden mit diesen Listen abgeglichen. Groß- und Kleinschreibung sowie Akzente werden ignoriert; bis zu 50 Einträge pro Liste.',
        stop: 'Stoppwörter',
        stopHint:
            'Eine Nachricht, die genau einem dieser Wörter entspricht, meldet den Kontakt sofort vom Marketing ab.',
        request: 'Formulierungen für Abmeldeanfragen',
        requestHint:
            'Eine Nachricht, die eine dieser Formulierungen enthält, wird zur Bestätigung durch einen Agenten markiert; Marketing pausiert solange.',
        resume: 'Wörter für erneute Anmeldung',
        resumeHint:
            'Eine Nachricht, die genau einem dieser Wörter entspricht, meldet den Kontakt wieder für Marketing an.',
        confirm: 'Mit einer Bestätigung antworten',
        confirmHint:
            'Nach einem Stopp- oder Anmeldewort erhält der Kontakt diese Antwort in seiner Sprache.',
        stopMessage: 'Nach einem Stoppwort',
        resumeMessage: 'Nach einem Wort für erneute Anmeldung',
        tr: 'Türkisch',
        en: 'Englisch',
        saved: 'Einwilligungseinstellungen gespeichert.',
    },
    notification: {
        optOutRequested: 'Ein Kunde möchte keine Nachrichten mehr erhalten.',
        open: 'Unterhaltung öffnen',
    },
    failureClasses: {
        rejected_by_meta: 'Von Meta abgelehnt',
        temporary: 'Vorübergehender Fehler',
        permanent: 'Dauerhafter Fehler',
        user_stopped_marketing: 'Kunde hat Marketing gestoppt',
        undeliverable: 'Nicht zustellbar',
        ecosystem_limit: 'Von Meta zurückgehalten',
        blocked_by_consent: 'Durch Einwilligung gesperrt',
        cancelled: 'Abgebrochen',
    },
    statusHints: {
        opt_out_requested:
            'Hat um Abmeldung gebeten, noch nicht bestätigt. Bis dahin wird kein Marketing gesendet.',
        opted_out:
            'Endgültig: Nachrichten dieser Kategorie werden nicht gesendet.',
    },
};

export default consent;

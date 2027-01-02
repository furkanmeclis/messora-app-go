import type { Messages } from '../en';

const analytics: Messages['analytics'] = {
    title: 'Analysezentrum',
    description:
        'Ergebnisse vom Versand bis zur Antwort und die Nachrichtenkosten. Bestellungen und Umsatz werden nicht gemessen; verfolgen Sie Verkäufe in Ihrem eigenen System.',
    tabs: {
        overview: 'Übersicht',
        cost: 'Kosten',
        quality: 'Versandzustand',
        breakdowns: 'Aufschlüsselungen',
        forecast: 'Prognose vs. Ist',
        reports: 'Berichte',
    },
    source: {
        meta: 'Von Meta gemeldet',
        system: 'Von Messora berechnet',
        metaHint: 'Zustellstatus, Fehler und Preiskategorie stammen von Meta.',
        systemHint:
            'Zielgruppe, Antworten, Reaktionen, Abmeldungen, Prognosen und Kosten laut Preisliste berechnet Messora.',
    },
    metrics: {
        audience: 'Zielgruppe',
        eligible: 'Berechtigt',
        blocked: 'Durch Einwilligung gesperrt',
        pending: 'Ausstehend',
        retry_waiting: 'Späterer Versuch',
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        failed: 'Fehlgeschlagen',
        rejected: 'Von Meta abgelehnt',
        unknown: 'Unbekannt',
        replied: 'Geantwortet',
        positive: 'Positiv',
        negative: 'Negativ',
        neutral: 'Neutral',
        opted_out: 'Abgemeldet',
        err_131048: 'Meta hat den Versand der Nummer begrenzt (131048)',
        err_131049: 'Von Meta auf einen späteren Tag verschoben (131049)',
        err_131050:
            'Hatte Marketing in WhatsApp schon vorher abgestellt (131050)',
    },
    rates: {
        title: 'Quoten',
        sent: 'Gesendet / berechtigt',
        delivery: 'Zugestellt / gesendet',
        read: 'Gelesen / zugestellt',
        reply: 'Geantwortet / zugestellt',
        positive: 'Positiv / zugestellt',
        negative: 'Negativ / zugestellt',
        opt_out: 'Abgemeldet / zugestellt',
    },
    funnel: {
        title: 'Von der Zielgruppe zur Antwort',
        hint: 'Die Balken beziehen sich auf die Zielgruppe. Prozentwerte: gesendet von berechtigt, zugestellt von gesendet, gelesen und geantwortet von zugestellt.',
    },
    reactions: {
        title: 'Reaktionen',
        empty: 'Noch keine Reaktionen.',
        unclassified:
            '1 Antwort ist noch nicht eingeordnet|{count} Antworten sind noch nicht eingeordnet',
    },
    hourly: {
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        replied: 'Geantwortet',
        failed: 'Fehlgeschlagen',
        empty: 'Noch nichts gesendet.',
    },
    activity: {
        title: 'Zeitverlauf',
        measures: 'Messwerte',
        range: 'Zeitraum',
        ranges: {
            first_hour: 'Erste Stunde',
            first_day: 'Erste 24 Stunden',
            all: 'Alles',
            custom: 'Eigener',
        },
        interval: 'Intervall',
        auto: 'Automatisch',
        autoNow: 'Automatisch ({interval})',
        intervals: {
            '1m': '1 Minute',
            '5m': '5 Minuten',
            '10m': '10 Minuten',
            '30m': '30 Minuten',
            '1h': '1 Stunde',
            '1d': '1 Tag',
        },
        every: {
            '1m': 'Minute für Minute',
            '5m': 'Alle 5 Minuten',
            '10m': 'Alle 10 Minuten',
            '30m': 'Alle 30 Minuten',
            '1h': 'Stunde für Stunde',
            '1d': 'Tag für Tag',
        },
        view: 'Ansicht',
        views: {
            each: 'Pro Intervall',
            total: 'Kumuliert',
        },
        from: 'Von',
        to: 'Bis',
        apply: 'Anzeigen',
        endFirst: 'Das Ende muss nach dem Beginn liegen.',
        tooLong: 'Ein Zeitraum hat höchstens 366 Tage.',
        outside: 'Außerhalb dieses Zeitraums: {list}',
        zone: 'Zeiten in der Zeitzone des Arbeitsbereichs: {zone}.',
        time: 'Zeit',
        day: 'Tag',
    },
    reactionMap: {
        title: 'Zuordnung positiv / negativ',
        description:
            'Kennzeichnen Sie die Schnellantwort-Buttons der Vorlage. Ein angetippter Button kennzeichnet den Empfänger (Systemberechnung); eine manuelle Kennzeichnung hat immer Vorrang.',
        button: 'Button',
        none: 'Nicht gezählt',
        save: 'Zuordnung speichern',
        saved: 'Zuordnung gespeichert; frühere Antippvorgänge wurden neu gekennzeichnet.',
        noButtons: 'Diese Vorlage hat keine Schnellantwort-Buttons.',
        custom: 'Anderer Payload',
        add: 'Hinzufügen',
    },
    cost: {
        categories: {
            marketing: 'Marketing',
            utility: 'Utility',
            authentication: 'Authentifizierung',
            authentication_international: 'Authentifizierung (international)',
            service: 'Service',
        },
        types: {
            regular: 'Berechnet',
            free_customer_service: 'Kostenlos: Kundenservice',
            free_entry_point: 'Kostenlos: Einstiegspunkt',
        },
        ai: 'Ora-Kosten',
        aiHint: 'Der Kampagne zugeordnete Ora-Anfragen (Antworten darauf innerhalb des Zuordnungszeitraums).',
        aiUsage:
            '{requests} Ora-Anfragen · {tokens} Tokens · {conversations} Unterhaltungen',
        aiUsageCredits:
            '{requests} Ora-Anfragen · {conversations} Unterhaltungen',
        credits: '{credits} Ora-Credits',
        total: 'Gesamtkosten (Meta + Ora)',
        estimate: 'Meta-Kosten (geschätzte Summe)',
        estimateHint: 'Jede berechnete Nachricht × Preis in Ihrer Preisliste.',
        priced: '{priced} von {total} gesendeten Nachrichten sind bepreist.',
        unpriced:
            '1 Nachricht hat keinen Preis in der Preisliste.|{count} Nachrichten haben keinen Preis in der Preisliste.',
        byCategory: 'Nach Preiskategorie',
        category: 'Kategorie',
        type: 'Typ',
        messages: 'Nachrichten',
        amount: 'Betrag',
        reconciled: 'Tageskosten, die Meta für die Nummer gemeldet hat',
        reconciledHint:
            'Die täglichen Summen von Meta für die sendende Nummer an den Kampagnentagen. Sie umfassen alle Nachrichten der Nummer, nicht nur die dieser Kampagne.',
        noReconciled: 'Meta hat diese Tage noch nicht gemeldet.',
        day: 'Tag',
        volume: 'Nachrichten',
        unknown: 'Unbekannt',
        atLeast: 'Mindestens {amount}',
    },
    quality: {
        noSpamReports:
            'Meta sagt nicht, welcher Kunde das Unternehmen blockiert oder gemeldet hat. Dies sind die Signale, die Meta liefert.',
        timeline: 'Qualitätsverlauf',
        noEvents: 'Keine Qualitäts- oder Kontoereignisse während der Kampagne.',
        kinds: {
            quality_rating_change: 'Nummernqualität {from} → {to}',
            template_change:
                'Vorlage {template}: {statusFrom} → {statusTo}, Qualität {qualityFrom} → {qualityTo}',
            message_template_quality_update: 'Update der Vorlagenqualität',
            other: '{kind}',
        },
    },
    breakdown: {
        group: 'Gruppe',
        segment: 'Segment',
        tag: 'Tag',
        contact_type: 'Kontakttyp',
        attribute: 'Attribut',
        attributeKey: 'Attributschlüssel',
        show: 'Anzeigen',
        name: 'Name',
        none: '(keine)',
        empty: 'Keine Empfänger in dieser Aufschlüsselung.',
        recipients: 'Empfänger',
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        replied: 'Geantwortet',
        positive: 'Positiv',
        negative: 'Negativ',
        opted_out: 'Abgemeldet',
        cost: 'Kosten',
        chart: 'Zugestellt, gelesen und geantwortet nach Gruppe',
    },
    forecast: {
        title: 'Analyse vor dem Start',
        loading: 'Prognose wird berechnet…',
        failed: 'Die Prognose konnte nicht berechnet werden.',
        eligible: 'Werden erhalten',
        blocked: 'Gesperrt',
        duration: 'Geschätzte Dauer',
        finish: 'Geschätztes Ende',
        noCapacity: 'Derzeit keine Kapazität auf der Nummer.',
        share: 'Anteil an der Nummer',
        sharePerSecond:
            'Versand mit {rate}; die Nummer hat {capacity} für Kampagnen.',
        others: '1 weitere laufende Kampagne teilt sich die Nummer.|{count} weitere laufende Kampagnen teilen sich die Nummer.',
        windows:
            'Heute können noch {remaining} neue Kunden angeschrieben werden: Der Versand benötigt {windows} 24-Stunden-Zeitfenster.',
        limitFits: 'Passt in das Nachrichtenlimit (noch {remaining}).',
        noLimit: 'Kein Nachrichtenlimit.',
        cost: 'Geschätzte Meta-Kosten',
        notInRateCard:
            'Für 1 Empfänger fehlt der Preis in der Preisliste.|Für {count} Empfänger fehlt der Preis in der Preisliste.',
        free: '{count} kostenlos: ein 24-Stunden-Gespräch ist offen',
        costHint:
            'Aus Ihrer Preisliste, nach Land des Empfängers und Kategorie der Vorlage. Meta berechnet nur zugestellte Nachrichten.',
        rates: 'Erwartete Leistung',
        insufficient:
            'Nicht genug Verlauf für eine Leistungsprognose: {campaigns}/{campaignsNeeded} abgeschlossene Kampagnen und {recipients}/{recipientsNeeded} Empfänger mit dieser Vorlagenkategorie.',
        basedOn:
            'Basierend auf {count} abgeschlossenen Kampagnen ({recipients} Empfänger).',
        expected: 'Erwartet',
        snapshotNote:
            'Die Prognose wird beim Start der Kampagne festgeschrieben.',
    },
    fva: {
        title: 'Prognose vs. Ist',
        live: 'Live: Die Kampagne läuft noch.',
        final: 'Endgültige Zahlen.',
        none: 'Für diese Kampagne wurde keine Prognose gespeichert (sie startete, bevor es Prognosen gab).',
        metric: 'Kennzahl',
        forecast: 'Prognose',
        actual: 'Ist',
        delta: 'Differenz',
        storedAt: 'Prognose festgeschrieben am {date}.',
        insufficient:
            'Die Leistung wurde nicht prognostiziert: Es gab nicht genug Verlauf.',
        names: {
            total: 'Zielgruppe',
            eligible: 'Berechtigt',
            blocked: 'Gesperrt',
            sent: 'Gesendet',
            delivered: 'Zugestellt',
            read: 'Gelesen',
            replied: 'Geantwortet',
            positive: 'Positiv',
            negative: 'Negativ',
            opted_out: 'Abgemeldet',
            sent_rate: 'Sendequote',
            delivery_rate: 'Zustellquote',
            read_rate: 'Lesequote',
            reply_rate: 'Antwortquote',
            positive_rate: 'Positivquote',
            opt_out_rate: 'Abmeldequote',
            cost: 'Meta-Kosten',
            duration_seconds: 'Dauer',
        },
    },
    recipients: {
        search: 'Name oder Telefonnummer suchen',
        status: 'Status',
        advanced: 'Filter',
        clear: 'Zurücksetzen',
        addTag: 'Tag hinzufügen',
        addToGroup: 'Zu Gruppe hinzufügen',
        followUp: 'Folgekampagne',
        followUpCreated:
            'Folgeentwurf für 1 Kontakt erstellt.|Folgeentwurf für {count} Kontakte erstellt.',
        bulkDone: '1 Kontakt aktualisiert.|{count} Kontakte aktualisiert.',
        export: 'Exportieren',
        exportCsv: 'CSV',
        exportXlsx: 'Excel',
        exportQueued:
            'Großer Export: Er wird im Hintergrund vorbereitet (Tab Berichte).',
        attrKey: 'Attribut',
        attrValue: 'Wert',
        contactType: 'Kontakttyp',
        reaction: 'Reaktion',
        setReaction: 'Kennzeichnen',
        clearReaction: 'Kennzeichnung entfernen',
        noReaction: 'nicht gesetzt',
        reactionOf: 'Reaktion: {value}, {name}',
        manual: 'manuell',
        system: 'System',
        empty: 'Kein Empfänger passt.',
        refresh: 'Aktualisieren',
        none: 'Noch keine Empfänger. Sie werden beim Start der Kampagne erfasst.',
        resends:
            '{count} neue Nachricht, nachdem Meta eine zurückgehalten hat|{count} neue Nachrichten, nachdem Meta eine zurückgehalten hat',
        nextAttempt: 'Nächster Versuch {time}',
        columns: {
            phone: 'Telefon',
            name: 'Name',
            status: 'Status',
            reason: 'Grund / Fehler',
            sent: 'Gesendet',
            delivered: 'Zugestellt',
            read: 'Gelesen',
            replied: 'Geantwortet',
            reaction: 'Reaktion',
            cost: 'Kosten',
        },
        statuses: {
            sent: 'Gesendet',
            delivered: 'Zugestellt',
            read: 'Gelesen',
            read_no_reply: 'Gelesen, keine Antwort',
            failed: 'Fehlgeschlagen',
            pending: 'Ausstehend',
            unknown: 'Unbekannt',
            blocked: 'Gesperrt',
            cancelled: 'Abgebrochen',
            rejected: 'Von Meta abgelehnt',
            replied: 'Geantwortet',
            positive: 'Positiv',
            negative: 'Negativ',
            neutral: 'Neutral',
            opted_out: 'Abgemeldet',
        },
        failures: {
            title: 'Warum es nicht ankam',
            people: '1 Person|{count} Personen',
        },
    },
    reports: {
        pdfHint: 'Ein Bericht mit Diagrammen, fertig zum Teilen.',
        xlsxHint:
            'Übersicht, Kosten und Aufschlüsselungen auf eigenen Blättern.',
        recipientsHint: 'Der Status jedes einzelnen Empfängers.',
        title: 'Berichte und Exporte',
        description:
            'Der Bericht enthält die Blätter Zusammenfassung, Kosten, Zustellung, Empfänger, Segment, Tag und Prognose vs. Ist. Dateien werden 7 Tage aufbewahrt.',
        xlsx: 'Bericht (Excel)',
        pdf: 'Zusammenfassung (PDF)',
        recipientsXlsx: 'Alle Empfänger (Excel)',
        queued: 'Der Export wird vorbereitet.',
        empty: 'Noch keine Exporte.',
        download: 'Herunterladen',
        status: {
            queued: 'In Warteschlange',
            running: 'Wird vorbereitet',
            done: 'Bereit',
            failed: 'Fehlgeschlagen',
            expired: 'Abgelaufen',
        },
        kind: { recipients: 'Empfänger', report: 'Bericht' },
        refresh: 'Aktualisieren',
    },
    health: {
        description:
            'Die Signale, die der Kampagnenschutz beobachtet, jedes für sich. Es gibt keine Gesamtnote.',
        protectionOff:
            'Der Kampagnenschutz ist aus: Diese Signale stoppen keine Kampagnen.',
        failed: 'Der Versandzustand konnte nicht geladen werden.',
        since: 'Die Regeln zählen Personen, die seit {date} versucht wurden.',
        levels: {
            ok: 'In Ordnung',
            warning: 'Warnung',
            danger: 'Gefahr',
            unknown: 'Unbekannt',
        },
        stops: 'Kann die Kampagne stoppen',
        warns: 'Warnt nur über der Schwelle',
        never: 'Stoppt nie',
        signals: {
            spam_limit: 'Versand von Meta begrenzt (131048)',
            account_restriction: 'Kontoeinschränkung',
            template_status: 'Vorlagenstatus',
            number_quality: 'Nummernqualität',
            template_quality: 'Vorlagenqualität',
            opt_out: 'Nach dieser Kampagne abgemeldet',
            deferred: 'Von Meta verschoben (131049)',
            marketing_off: 'Marketing schon vorher abgestellt (131050)',
        },
        hints: {
            deferred:
                'Meta hat die Nachricht vorerst zurückgehalten. Diese Personen werden später erneut versucht.',
            marketing_off:
                'Sie hatten Marketingnachrichten in WhatsApp schon vor dieser Kampagne abgestellt. Sie werden markiert und ab jetzt übersprungen.',
            opt_out:
                'Im Panel, mit einem Stoppwort oder mit der Stopp-Funktion von WhatsApp.',
        },
        ofPeople: '{count} von {attempts} Personen',
        none: 'Keine',
        judged: 'Bewertet: {count} von {attempts} Personen, {rate}, Schwelle {threshold}',
        atStart: 'Zu Beginn: {value}',
        history:
            'Diese Kampagne {rate}, Ihre {campaigns} früheren Kampagnen zusammen {average}.',
        noHistory:
            'Nicht genug frühere Kampagnen zum Vergleich: Nötig sind {needed} beendete dieser Vorlagenkategorie mit je mindestens 50 Personen; vorhanden: {campaigns}.',
        timeline: 'Im Zeitverlauf',
        timelineEmpty: 'Noch nichts gesendet.',
        time: 'Zeit',
        series: {
            attempts: 'Versucht',
            deferred: 'Verschoben',
            marketing_off: 'Marketing vorher aus',
            spam_limited: 'Versand begrenzt',
            opted_out: 'Abgemeldet',
        },
        stopsTitle: 'Stopps durch den Kampagnenschutz',
        noStops: 'Der Kampagnenschutz hat diese Kampagne nicht gestoppt.',
        resumedAt: 'Fortgesetzt: {date}',
    },
    spam: {
        title: 'Ein Gefahrenzeichen hat diese Kampagne gestoppt',
        titleWarning: 'Gestoppt, weil Meta viele Nachrichten verschoben hat',
        titleRunning: 'Meta verschiebt viele Nachrichten',
        running: 'Die Kampagne läuft weiter; dies ist nur eine Warnung.',
        rules: {
            error_131048:
                'Meta hat den Versand dieser Nummer begrenzt (131048). Laut Meta kann das passieren, wenn frühere Nachrichten blockiert oder als Spam markiert wurden.',
            account_restriction: 'Meta hat das Konto eingeschränkt ({event}).',
            deferred_rate:
                'Meta hat {count} der letzten {attempts} Personen auf einen späteren Tag verschoben (131049): {rate}, Schwelle {threshold}.',
            deferred_rate_all:
                'Meta hat {count} der {attempts} Personen seit Beginn oder Fortsetzung des Versands auf einen späteren Tag verschoben (131049): {rate}, Schwelle {threshold}.',
            ecosystem_rate:
                '{rate} der letzten {attempts} Nachrichten wurden von Meta verschoben oder gingen an Personen, die Marketing abgestellt hatten (131049 und 131050 zusammen, eine frühere Regel; Schwelle {threshold}).',
            opt_out_rate:
                '{count} der letzten {attempts} Personen haben sich nach dieser Kampagne abgemeldet: {rate}, Schwelle {threshold}.',
            opt_out_rate_all:
                '{count} der {attempts} Personen seit Beginn oder Fortsetzung des Versands haben sich nach dieser Kampagne abgemeldet: {rate}, Schwelle {threshold}.',
            number_quality: 'Die Qualität der Nummer ist {quality}.',
            number_quality_fell:
                'Die Qualität der Nummer ist während der Kampagne von {from} auf {quality} gefallen.',
            template_paused:
                'Meta hat die Vorlage gestoppt (Status: {status}).',
            template_quality: 'Die Qualität der Vorlage ist {quality}.',
            template_quality_fell:
                'Die Qualität der Vorlage ist während der Kampagne von {from} auf {quality} gefallen.',
        },
        advice: {
            error_131048:
                'Setzen Sie nicht sofort fort. Prüfen Sie Zielgruppe und Text, schreiben Sie nur Personen, die Ihre Nachrichten erwarten, und beginnen Sie mit einer kleinen Gruppe neu.',
            account_restriction:
                'Öffnen Sie zuerst den WhatsApp Manager, sehen Sie nach, was eingeschränkt ist, und klären Sie es dort.',
            deferred_rate:
                'Das ist keine Strafe: Meta begrenzt, wie viel Werbung eine Person bekommt, und der Anteil ist von Liste zu Liste verschieden. Messora versucht es bei diesen Personen nach frühestens 24 Stunden erneut.',
            opt_out_rate:
                'Prüfen Sie vor dem Fortsetzen, wem Sie wie oft und mit welchem Text schreiben.',
            number_quality:
                'Warten Sie, bis sich die Qualität erholt. Meta betrachtet die letzten 7 Tage, die neuesten am stärksten.',
            template_paused:
                'Meta sendet diese Vorlage derzeit nicht. Warten Sie, bis sie wieder aktiv ist, oder erstellen Sie eine neue Kampagne mit einer anderen Vorlage.',
            template_quality:
                'Verbessern Sie den Text oder wählen Sie eine andere Vorlage, bevor Sie fortsetzen.',
        },
        totals: 'Beim Stopp: {attempts} Personen versucht · {deferred} von Meta verschoben · {marketingOff} hatten Marketing vorher abgestellt · {optedOut} nach der Kampagne abgemeldet',
        resumeWarning:
            'Ein Gefahrenzeichen hat diese Kampagne gestoppt. Wenn Sie fortsetzen, ohne die Ursache zu beheben, kann die Qualität der Nummer sinken oder das Konto eingeschränkt werden.',
        resumeNote:
            'Dieser Stopp ist eine Warnung, kein Gefahrenzeichen. Beim Fortsetzen beginnt die Zählung neu.',
        confirm: 'Ich habe mir die Ursache angesehen und möchte weiter senden.',
    },
    settings: {
        title: 'Kampagnenschutz',
        description:
            'Beobachtet beim Versand einer Kampagne die Signale von Meta. Echte Gefahrenzeichen stoppen sie; Nachrichten, die Meta nur verschiebt, sind eine Warnung.',
        enabled: 'Laufende Kampagnen schützen',
        stop131048:
            'Sofort stoppen, wenn Meta den Versand der Nummer begrenzt (Code 131048)',
        stopRestriction: 'Stoppen, wenn Meta das Konto einschränkt',
        window: 'Anzahl der zuletzt gesendeten Nachrichten, die geprüft werden',
        minAttempts: 'Gesendete Nachrichten, bevor die Anteile zählen',
        ecosystemRate:
            'Warnen, wenn Meta mehr als diesen Anteil verschiebt (%)',
        optOutRate:
            'Stoppen, wenn sich nach der Kampagne mehr als dieser Anteil abmeldet (%)',
        qualityStop:
            'Stoppen, wenn die Qualität der Nummer oder der Vorlage so ist',
        quality: { red: 'Rot', yellow: 'Gelb oder rot', off: 'Nie' },
        templatePaused:
            'Stoppen, wenn Meta die Vorlage pausiert oder deaktiviert',
        attribution: 'Tage, an denen eine Antwort noch zur Kampagne zählt',
        attributionHint:
            'Antworten und Abmeldungen zählen für die Kampagne, die den Kunden zuletzt erreicht hat, bis die nächste Kampagne ihn erreicht oder so viele Tage vergangen sind.',
        save: 'Speichern',
        saved: 'Kampagnenschutz gespeichert.',
        dangerTitle: 'Gefahrenzeichen',
        dangerHint: 'Jedes davon stoppt die Kampagne für sich allein.',
        qualityDrop:
            'Auch stoppen, wenn die Qualität unter den Stand zu Beginn fällt',
        deferredTitle: 'Nachrichten, die Meta verschiebt (131049)',
        deferredHint:
            'Meta hält manche Marketingnachrichten zurück, damit niemand zu viele bekommt. Der Anteil hängt von der Liste ab und ist keine Strafe. Personen, die Marketing vorher abgestellt hatten (131050), werden getrennt gezählt und stoppen nie eine Kampagne.',
        stopOnDeferred: 'Über diesem Anteil die Kampagne auch stoppen',
        countingTitle: 'Wie die Anteile gezählt werden',
        history:
            'Ihre letzten {campaigns} beendeten Marketingkampagnen zusammen: {deferred} verschoben, {optOut} abgemeldet.',
        suggestion: 'Vorschlag aus Ihren Kampagnen: {value}',
        useSuggestion: '{value} übernehmen',
        preview: {
            title: 'Diese Einstellungen an Ihren letzten Kampagnen testen',
            hint: 'Aus gespeicherten Daten berechnet. Nichts wird geändert und keine Kampagne gestoppt.',
            run: 'Vorschau',
            changed:
                'Sie haben die Einstellungen geändert. Starten Sie die Vorschau erneut, um die Wirkung zu sehen.',
            empty: 'Es gibt noch keine Marketingkampagne zum Testen.',
            wouldStop: 'Wäre gestoppt worden',
            wouldWarn: 'Hätte nur gewarnt',
            wouldNot: 'Wäre nicht gestoppt worden',
            stopAt: 'Nach {attempts} Personen, {date}',
            peaks: 'Höchster Anteil zu irgendeinem Zeitpunkt: {deferred} verschoben, {optOut} abgemeldet',
            real: 'Tatsächlich {count} Mal gestoppt|Tatsächlich {count} Mal gestoppt',
            partial: 'Nur die ersten 200.000 Personen wurden geprüft.',
        },
    },
};

export default analytics;

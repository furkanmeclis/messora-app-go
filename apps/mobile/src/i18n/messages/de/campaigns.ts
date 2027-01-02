import type { Messages } from '../en';

const campaigns: Messages['campaigns'] = {
    title: 'Kampagnen',
    create: 'Neue Kampagne',
    filter: 'Status',
    emptyTitle: 'Noch keine Kampagnen',
    emptyBody:
        'Senden Sie eine genehmigte Vorlage an einen Tag, eine Gruppe oder ein Segment.',
    emptyFiltered: 'Keine Kampagnen für diesen Filter',
    selectOne: 'Wählen Sie eine Kampagne aus, um ihren Fortschritt zu sehen.',
    search: 'Kampagnen durchsuchen',
    noResults: 'Keine Kampagne entspricht der Suche.',
    open: 'Öffnen',
    more: 'Kampagnenaktionen',
    status: {
        draft: 'Entwurf',
        scheduled: 'Geplant',
        preparing: 'Wird vorbereitet',
        running: 'Wird gesendet',
        paused: 'Pausiert',
        paused_limit: 'Wartet auf das Limit',
        completed: 'Abgeschlossen',
        cancelled: 'Abgebrochen',
        failed: 'Fehlgeschlagen',
    },
    resends: {
        status: 'Gesendet, neue Versuche stehen aus',
        count: '{count} Person wird später erneut versucht|{count} Personen werden später erneut versucht',
        next: 'nächster Versuch {at}',
        why: 'Meta begrenzt, wie viele Marketingnachrichten eine Person erhält. An diese Personen wird automatisch erneut gesendet.',
        plan: {
            title: 'Von Meta zurückgestellte Personen',
            intro: 'Meta begrenzt, wie viele Marketingnachrichten eine Person erhält, und stellt manche Nachrichten zurück. Wann soll es bei diesen Personen erneut versucht werden?',
            auto: 'Automatisch',
            autoHint: '24 Stunden nach der Zurückstellung',
            at: 'Datum und Uhrzeit wählen',
            atHint: 'Frühestens 24 Stunden später',
            off: 'Nicht erneut versuchen',
            offHint: 'Die Kampagne endet, sobald der Versand fertig ist',
            when: 'Nächster Versuch',
            attempts: 'Wie viele weitere Versuche höchstens?',
            attemptsValue: '{count} Versuch|{count} Versuche',
            attemptsHint:
                'Stellt Meta sie erneut zurück, folgt der zweite Versuch einen Tag später.',
            until: 'Letztes Datum',
            untilHint:
                'Danach erhält niemand mehr eine Nachricht dieser Kampagne, auch nicht, wer noch auf die erste wartet.',
            rules: 'Ruhezeiten, Einwilligungen und Versandlimits gelten auch für die späteren Versuche.',
            sumAuto:
                'Automatischer neuer Versuch 24 Stunden nach der Zurückstellung',
            sumAt: 'Nächster Versuch {at}',
            sumOff: 'Kein neuer Versuch',
            sumAttempts:
                'höchstens {count} weiterer Versuch|höchstens {count} weitere Versuche',
            sumUntil: 'letztes Datum {at}',
            change: 'Plan ändern',
            dialogTitle: 'Spätere Versuche planen',
            save: 'Plan speichern',
            saved: 'Plan gespeichert.',
            ended: 'Die Kampagne ist beendet.',
            endNow: 'Kampagne beenden',
            offEnds:
                'Bei {count} Person wird es nicht erneut versucht, und die Kampagne endet sofort.|Bei {count} Personen wird es nicht erneut versucht, und die Kampagne endet sofort.',
            offLater:
                'Bei zurückgestellten Personen wird es nicht erneut versucht. Die Kampagne endet, sobald alle anderen die Nachricht erhalten haben.',
            eAt: 'Wählen Sie eine Zeit, die mindestens 24 Stunden und höchstens 30 Tage entfernt ist.',
            eUntil: 'Das letzte Datum muss nach dem nächsten Versuch liegen und höchstens 31 Tage entfernt sein.',
        },
    },
    rowProgress: '{done} von {total} bearbeitet',
    recipients: '{count} Empfänger|{count} Empfänger',
    scheduledFor: 'Beginnt {when}',
    eta: 'Noch etwa {time}',
    rate: '{rate} Nachrichten/s',
    units: {
        h: 'Std.',
        min: 'Min.',
        s: 's',
    },
    live: 'Live',
    progress: 'Fortschritt',
    stats: {
        total: 'Empfänger',
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        failed: 'Fehlgeschlagen',
        skipped: 'Übersprungen',
        pending: 'Ausstehend',
        replied: 'Beantwortet',
    },
    suggested: {
        viaApi: 'Über die API erstellt',
        viaKey: 'Über die API erstellt: {key}',
        at: 'Vorgeschlagener Start: {date}',
        hint: 'Die Kampagne startet zu dieser Zeit nicht von selbst. Prüfen Sie sie und planen oder starten Sie sie.',
        passed: 'Der vorgeschlagene Start ist vorbei: {date}',
        passedHint: 'Wählen Sie eine neue Zeit oder starten Sie jetzt.',
        chosen: 'Die vorgeschlagene Zeit ist ausgewählt ({date}). Sie können sie ändern.',
    },
    details: 'Details',
    template: 'Vorlage',
    number: 'Absendernummer',
    audience: 'Zielgruppe',
    audienceAll: 'Alle Kontakte',
    audienceTag: 'Tag',
    audienceGroup: 'Gruppe',
    audienceSegment: 'Segment',
    audienceContacts: 'Ausgewählte Kontakte',
    audiencePrevious: 'Von einer früheren Kampagne nicht erreicht',
    createdAt: 'Erstellt',
    startedAt: 'Gestartet',
    finishedAt: 'Beendet',
    endedLastDate:
        'Das letzte Datum der Kampagne ist vorbei. Wer bis dahin nicht an der Reihe war, hat sie nicht erhalten.',
    endedOffer:
        'Das Angebot endete, bevor die Kampagne fertig war, deshalb haben die übrigen Personen es nicht erhalten.',
    endedDisconnected:
        'Die Zeit der Kampagne lief ab, während WhatsApp getrennt war. Das Angebot war beendet, deshalb haben die übrigen Personen es nicht erhalten.',
    pausedReason: {
        iys_unavailable: 'İYS war nicht erreichbar',
        manual: 'Von einem Teammitglied pausiert.',
        messaging_limit:
            'Wartet auf das Nachrichtenlimit; wird automatisch fortgesetzt.',
        offer_expired: 'Das verknüpfte Angebot ist beendet.',
        channel_disconnected:
            'WhatsApp wurde getrennt. Sie geht von selbst an die übrigen Personen weiter, sobald das Konto wieder verbunden ist.',
        template_category_changed:
            'Meta hat die Kategorie der Vorlage geändert; Ihre Bestätigung steht aus.',
        template_category_unverified:
            'Die Kategorie der Vorlage konnte nicht bei Meta abgefragt werden.',
        template_unavailable:
            'WhatsApp ist wieder verbunden, aber die Vorlage fehlt dort oder ist nicht genehmigt.',
        system: 'Von Messora pausiert.',
        spam_protection:
            'Vom Kampagnenschutz pausiert (Spam- und Qualitätssignale).',
        quiet_hours:
            'Wartet auf das Ende der Ruhezeit; wird automatisch fortgesetzt.',
        contact_limit:
            'Das Kontaktlimit des Workspace ist erreicht und alle übrigen Personen sind neu. Sie geht nicht von selbst weiter: Setzen Sie sie fort, sobald Platz ist, oder brechen Sie sie ab und erstellen Sie eine neue Kampagne mit einer Zielgruppe ohne neue Personen.',
        subscription_read_only: 'Der Workspace ist schreibgeschützt.',
        message_balance:
            'Durch die frühere Prüfung des Nachrichtenguthabens pausiert; Sie können sie fortsetzen.',
        other: 'Pausiert: {reason}',
    },
    buttons: {
        title: 'Automatisierungen der Schaltflächen',
        question: 'Für diese Kampagne ausführen?',
        yes: 'Ja, ausführen',
        no: 'Nein',
        noneCanRun:
            'Diese Automatisierungen können nicht laufen. Die Kampagne wird trotzdem gesendet, und Antworten landen im Posteingang.',
        unread: 'Die Automatisierungen der Schaltflächen konnten nicht gelesen werden. Wenn Sie jetzt starten, laufen sie für diese Kampagne nicht.',
        results: 'Schaltflächen',
        resultsOn:
            'Das erste Tippen auf eine Schaltfläche startet ihre Automatisierung einmal pro Person.',
        resultsOff:
            'Die Automatisierungen sind für diese Kampagne aus; das Tippen wird trotzdem gezählt.',
        missing: 'Wählen Sie, ob sie laufen sollen.',
        started: '{name}: {count}-mal gestartet',
        state: {
            inactive:
                'Die Automatisierung ist aus und läuft erst, wenn sie eingeschaltet ist',
            deleted: 'Die Automatisierung wurde gelöscht und läuft nicht',
            button_missing: 'Die Vorlage hat diese Schaltfläche nicht mehr',
        },
    },
    category: {
        title: 'Meta hat die Kategorie der Vorlage geändert',
        moved: 'Kategorie: {from} → {to}',
        cost: 'Geschätzte Kosten: {from} → {to}',
        spent: 'Bisherige Kosten: {amount}',
        remaining: 'Verbleibende Personen: {count}',
        eligible: 'In dieser Kategorie erreichbar: {count}',
        remainingCost: 'Geschätzte Restkosten: {from} → {to}',
        noCost: 'nicht schätzbar',
        confirm: 'Als {category} senden',
        marketingRules:
            'Wird sie als Marketing fortgesetzt, werden Marketing-Einwilligung und İYS für alle verbleibenden Personen erneut geprüft; ohne Einwilligung wird nicht gesendet.',
    },
    resumesAt: 'Wird fortgesetzt {when}',
    actions: {
        start: 'Starten',
        pause: 'Pausieren',
        resume: 'Fortsetzen',
        cancel: 'Kampagne abbrechen',
        delete: 'Löschen',
    },
    confirm: {
        startTitle: 'Kampagne starten?',
        startBody:
            '{count} Empfänger erhalten die Nachricht sofort. Sie können währenddessen pausieren oder abbrechen, gesendete Nachrichten aber nicht zurückholen.',
        cancelTitle: 'Kampagne abbrechen?',
        cancelBody:
            'Empfänger, an die noch nicht gesendet wurde, entfallen. Das kann nicht rückgängig gemacht werden.',
        deleteTitle: 'Kampagne löschen?',
        deleteBody: 'Ihre Statistiken werden ebenfalls gelöscht.',
        startBodyAll:
            'Die gesamte Zielgruppe erhält die Nachricht sofort. Sie können währenddessen pausieren oder abbrechen, gesendete Nachrichten aber nicht zurückholen.',
    },
    done: {
        start: 'Kampagne gestartet',
        pause: 'Kampagne pausiert',
        resume: 'Kampagne fortgesetzt',
        cancel: 'Kampagne abgebrochen',
        delete: 'Kampagne gelöscht',
    },
    readOnly:
        'Der Workspace ist vorerst schreibgeschützt: Kampagnen können nicht gestartet oder fortgesetzt werden.',
    showAnalytics: 'Analysen',
    wizard: {
        iys: {
            title: 'İYS (türkische Nummern)',
            counts: '{inScope} türkische (+90) Nummern; {unconsented} ohne erfasste Marketingeinwilligung.',
            consentedOnly: 'Nur an Personen mit Einwilligung senden',
            consentedOnlyHint:
                'Türkische Nummern ohne erfasste Einwilligung werden übersprungen; alle anderen erhalten die Nachricht.',
            gateTitle: 'İYS-Regel für türkische Nummern',
            gateBody:
                'Marketingvorlagen gehen an türkische (+90) Nummern nur mit der İYS-Erweiterung oder einer erfassten Einwilligung. Ihr Unternehmen bleibt für die Einwilligung der angeschriebenen Personen verantwortlich.',
            openMarket: 'İYS im Markt öffnen',
            consentedOnlySet:
                'Nur Personen mit Einwilligung erhalten diese Kampagne. Starten Sie sie erneut.',
            checked:
                'İYS: {ret} abgelehnt, {unknown} ohne Eintrag, {unavailable} beim Start geprüft.',
        },
        title: 'Neue Kampagne',
        next: 'Weiter',
        startShort: 'Starten',
        scheduleShort: 'Planen',
        sendLater: 'Später senden',
        steps: {
            basics: 'Grundlagen',
            audience: 'Zielgruppe',
            template: 'Vorlage',
            variables: 'Variablen',
            review: 'Prüfen und senden',
        },
        name: 'Kampagnenname',
        namePlaceholder: 'Winterschlussverkauf',
        number: 'Senden von',
        noNumbers:
            'Keine Telefonnummer verbunden. Verbinden Sie eine im Web-Panel.',
        audienceKind: 'Wer sie erhält',
        preview: 'Vorschau',
        when: 'Wann',
        inAnHour: 'Innerhalb einer Stunde',
        tomorrowMorning: 'Morgen 09:00',
        eligible: 'Werden erhalten',
        estimate: 'Geschätzte Dauer',
        finishAt: 'Endet gegen {when}',
        checking: 'Zielgruppe wird geprüft…',
        saveDraft: 'Als Entwurf speichern',
        schedule: 'Kampagne planen',
        missing: {
            resendAt:
                'Wählen Sie eine Zeit, die mindestens 24 Stunden und höchstens 30 Tage entfernt ist.',
            resendUntil:
                'Das letzte Datum muss nach dem nächsten Versuch liegen und höchstens 31 Tage entfernt sein.',
            name: 'Geben Sie der Kampagne einen Namen.',
            number: 'Wählen Sie die Absendernummer.',
            audience: 'Wählen Sie die Empfänger.',
            template: 'Wählen Sie eine Vorlage.',
            values: 'Wählen Sie ein Feld oder geben Sie einen Text ein.',
            schedule: 'Wählen Sie einen Zeitpunkt in der Zukunft.',
            classes: 'Wählen Sie mindestens einen Grund.',
            notApproved:
                'Meta hat diese Vorlage nicht genehmigt. Wählen Sie eine andere.',
            file: 'Wählen Sie die Datei.',
            location: 'Geben Sie Breiten- und Längengrad ein.',
            expiration: 'Das Angebot muss nach dem Start der Kampagne enden.',
        },
        reason: {
            iys_required: 'Keine Einwilligung; İYS erforderlich',
            iys_ret: 'In İYS abgelehnt',
            iys_unknown: 'Kein Eintrag in İYS',
            iys_unavailable: 'İYS nicht erreichbar',
            iys_no_consent: 'Ohne Einwilligung',
            opted_out: 'Abgemeldet',
            meta_marketing_stopped: 'Marketing in WhatsApp gestoppt',
            undeliverable: 'Nicht zustellbare Nummer',
            opt_out_requested: 'Bat um Abmeldung',
            consent_unknown: 'Keine erfasste Einwilligung',
            replied_after_opt_out: 'Nach Abmeldung wieder geschrieben',
            authentication_needs_phone:
                'Einmalcodes benötigen eine Telefonnummer',
            no_whatsapp_id: 'Über WhatsApp nicht erreichbar',
        },
        kinds: {
            segment: 'Ein Segment',
            group: 'Eine Gruppe',
            tag: 'Ein Tag',
            all: 'Alle Kontakte',
            previous: 'Zuvor nicht erreicht',
        },
        stepHints: {
            basics: 'Benennen Sie die Kampagne und wählen Sie die Nummer, von der sie gesendet wird.',
            audience:
                'Wer die Kampagne erhält. Abgemeldete Kontakte werden immer übersprungen.',
            template:
                'Wählen Sie, was Sie senden. Meta muss eine Vorlage vorher genehmigen.',
            variables:
                'Wählen Sie, was in jeder Variable steht. Die Vorschau zeigt einen echten Kontakt Ihrer Zielgruppe.',
            review: 'Prüfen Sie alles und speichern Sie dann als Entwurf, starten Sie sofort oder planen Sie.',
        },
        kindHints: {
            segment: 'Kontakte nach gespeicherten Regeln, immer aktuell',
            group: 'Eine von Ihnen zusammengestellte Kontaktliste',
            tag: 'Alle mit einem bestimmten Tag',
            all: 'Alle, die sich nicht abgemeldet haben',
            previous:
                'Empfänger einer beendeten Kampagne erneut ansprechen, die nicht erreicht wurden',
        },
        none: {
            segment: 'Noch keine Segmente.',
            group: 'Noch keine Gruppen.',
            tag: 'Noch keine Tags.',
        },
        noMatch: 'Keine Treffer.',
        showAll: 'Alle anzeigen ({count})',
        aboutContacts: 'Etwa {count} Kontakte',
        skipsNote:
            'Duplikate und Kontakte ohne Einwilligung werden beim Start übersprungen.',
        nameHint: 'Nur Ihr Team sieht ihn.',
        continueTo: 'Weiter: {step}',
        previewFor: 'Vorschau für {name}',
        previewNext: 'Anderen Kontakt anzeigen',
        previewLoading: 'Ein Kontakt Ihrer Zielgruppe wird gesucht…',
        previewNobody:
            'Für diese Zielgruppe kann kein Kontakt gezeigt werden; Felder bleiben leer.',
        forecast: 'Vor dem Senden',
        ofTotal: 'von {total} Kontakten der Zielgruppe',
        newContacts:
            'Neue Kontakte in dieser Zielgruppe: {count}. Sie zählen noch nicht zu den Kontakten Ihres Workspace, sondern erst, wenn Sie ihnen schreiben (derzeit {used} von {limit}).',
        overContactLimit:
            'Diese Kampagne überschreitet das Kontaktlimit Ihres Workspace: Das Limit ist {limit}, belegt sind {used}, neu wären {count}. Verkleinern Sie die Zielgruppe oder bitten Sie einen Workspace-Inhaber, Platz zu schaffen.',
        nobody: 'Niemand in dieser Zielgruppe kann sie erhalten.',
        blockedTitle: '{count} Kontakte werden ausgelassen',
        warnedTitle: 'Bei {count} davon ist keine Einwilligung erfasst',
        sendNow: 'Jetzt senden',
        sendNowHint: 'Beginnt, sobald Sie bestätigen',
        sendLaterHint: 'Startet zur gewählten Zeit von selbst',
        summary: 'Ihre Auswahl',
        cannotStart:
            'Sie können den Entwurf speichern; jemand mit Berechtigung zum Starten von Kampagnen sendet ihn.',
        notSaved: 'Die Kampagne wurde nicht gespeichert',
        draftSaved: 'Entwurf gespeichert',
        scheduled: 'Kampagne geplant',
        startCampaign: 'Kampagne starten',
    },
    analytics: {
        title: 'Analysen',
        pick: 'Angezeigt',
        pickTitle: 'Was möchten Sie sehen?',
        noCampaigns:
            'Analysen erscheinen hier, sobald eine Kampagne gesendet wurde.',
        reactions: 'Reaktionen',
        breakdown: 'Ergebnis nach Gruppen',
        dimension: {
            tag: 'Tag',
            group: 'Gruppe',
            segment: 'Segment',
            contact_type: 'Kontakttyp',
        },
        noBreakdown: 'Keine Daten für diese Aufschlüsselung.',
        forecast: 'Prognose vs. Ist',
        forecastValue: 'Prognose {forecast} · Ist {actual}',
        provisional: 'Läuft noch: Die Zahlen sind vorläufig.',
        quality: 'Qualität bei Meta',
        metric: {
            eligible: 'Berechtigt',
            sent: 'Gesendet',
            delivered: 'Zugestellt',
            read: 'Gelesen',
            replied: 'Beantwortet',
            positive: 'Positiv',
            negative: 'Negativ',
            neutral: 'Neutral',
            opted_out: 'Abgemeldet',
        },
        all: 'Alle Kampagnen',
        allHint: 'Alles, was Sie in einem Zeitraum gesendet haben',
        period: 'Zeitraum',
        days: '{count} Tag|{count} Tage',
        partOf: '{part} von {whole}',
        nothingInPeriod: 'In diesem Zeitraum wurde keine Kampagne gestartet.',
        nothingSent: 'Noch nichts gesendet',
        comeBack:
            'Die Zahlen erscheinen hier, sobald Nachrichten versendet werden.',
        capped: 'Nur die {count} zuletzt erstellten Kampagnen sind enthalten.',
        sentMessages: 'Gesendete Nachrichten: {count}',
        byStartDay:
            'Nach dem Starttag der Kampagne. Tippen Sie auf eine Säule, um ihre Zahl zu sehen.',
        byStartWeek:
            'Nach der Startwoche der Kampagne. Tippen Sie auf eine Säule, um ihre Zahl zu sehen.',
        inPeriod: '{count} Kampagne|{count} Kampagnen',
        summary:
            '{sent} gesendet an {recipients} Empfänger · {failed} fehlgeschlagen',
        overTime: 'Zeitlicher Verlauf',
        touchHint: 'Tippen Sie auf eine Säule, um ihre Zahl zu sehen.',
        activity: {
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
            cumulative: 'Kumuliert',
            from: 'Von',
            to: 'Bis',
            apply: 'Anzeigen',
            endFirst: 'Das Ende muss nach dem Beginn liegen.',
            tooLong: 'Ein Zeitraum hat höchstens 366 Tage.',
            outside: 'Außerhalb dieses Zeitraums: {list}',
            zone: 'Zeiten in der Zeitzone des Arbeitsbereichs: {zone}.',
            touch: 'Tippen Sie auf das Diagramm, um die Zahlen eines Intervalls zu sehen.',
        },
        reactionsHint:
            'Nach den Schaltflächen der Vorlage, wie Sie sie zugeordnet haben, oder von Hand gesetzt.',
        noGroup: 'Ohne',
        cost: 'Kosten',
        aiCost: 'Ora-Kosten',
        costHint:
            'Geschätzt nach der Preisliste von Meta. Maßgeblich ist die Rechnung von Meta.',
        qualityHint:
            'Niedrige Qualität kann Ihr Sendelimit senken oder die Vorlage pausieren.',
        aiCredits: '{credits} Ora-Credits',
    },
    unreached: {
        temporary: 'Vorübergehender Fehler',
        rejected_by_meta: 'Von Meta abgelehnt',
        ecosystem_limit: 'Marketinglimit von Meta pro Nutzer',
        undeliverable: 'Nicht zustellbare Nummer',
        permanent: 'Dauerhafter Fehler',
        never_sent: 'Nie gesendet / abgebrochen',
        user_stopped_marketing: 'Marketing in WhatsApp gestoppt',
        blocked_by_consent: 'Durch Einwilligung gesperrt',
    },
    unreachedHint: {
        temporary:
            'Meta hat wiederholt vorübergehende Fehler zurückgegeben; ein späterer Versuch funktioniert oft.',
        rejected_by_meta:
            'Meta hat die Nachricht abgelehnt (z. B. ein Vorlagen- oder Nummernproblem zu diesem Zeitpunkt).',
        ecosystem_limit:
            'Meta hat die Marketingnachricht für diesen Kunden zurückgehalten (131049). Warten Sie mindestens einen Tag.',
        undeliverable:
            'Meta konnte nicht an die Nummer zustellen (131026). Ein erneuter Versuch ist meist zwecklos.',
        permanent:
            'Problem mit Konto, Payload oder fehlender Variable auf unserer Seite; beheben Sie es vor einem erneuten Versuch.',
        never_sent:
            'Die Kampagne wurde abgebrochen oder gestoppt, bevor diese gesendet wurden.',
        user_stopped_marketing:
            'Der Kunde hat Ihr Marketing in WhatsApp gestoppt – kann nicht angesprochen werden.',
        blocked_by_consent:
            'Einwilligungsregeln sperren diese Kunden – können nicht angesprochen werden.',
    },
    previous: {
        classes: 'Wen erneut ansprechen',
        none: 'Noch keine abgeschlossenen Kampagnen.',
        hardBlocks:
            'Kontakte, die Ihr Marketing in WhatsApp gestoppt oder nicht eingewilligt haben, sind nie dabei.',
    },
    forecast: {
        cost: 'Geschätzte Meta-Kosten',
        noCapacity: 'Derzeit keine Kapazität auf der Nummer.',
        failed: 'Die Prognose konnte nicht berechnet werden.',
        loading: 'Prognose wird berechnet…',
        windows:
            'Heute können noch {remaining} neue Kunden angeschrieben werden: Der Versand benötigt {windows} 24-Stunden-Zeitfenster.',
        rates: 'Erwartete Leistung',
        free: '{count} kostenlos',
        notInRateCard: '{count} ohne bekannten Preis (nicht enthalten)',
        costHint:
            'Eine Schätzung nach Ländern der Empfänger, Vorlagenkategorie und Preisliste von Meta.',
        basedOn:
            'Basiert auf {count} Ihrer abgeschlossenen Kampagnen.|Basiert auf {count} Ihrer abgeschlossenen Kampagnen.',
    },
    failures: {
        '130472':
            'Nicht zugestellt: Die Person nimmt an einem Meta-Experiment zu Marketingnachrichten teil.',
        '131026':
            'Nicht zugestellt: Die Nummer ist möglicherweise nicht bei WhatsApp oder kann keine Nachrichten empfangen.',

        '131037':
            'Nicht gesendet: Meta hat den Anzeigenamen der Nummer nicht genehmigt. Den Status sehen Sie im WhatsApp Manager unter Konto-Tools, Telefonnummern.',
        '131047':
            'Das 24-Stunden-Antwortfenster ist geschlossen. Senden Sie eine Vorlage, um erneut zu schreiben.',
        '131048':
            'Meta hat den Versand dieser Nummer begrenzt. Laut Meta kann das passieren, wenn frühere Nachrichten blockiert oder als Spam markiert wurden.',
        '131049':
            'Meta hat dies nicht zugestellt, weil die Person viele Marketingnachrichten erhalten hat.',
        '131050':
            'Die Person hat Marketingnachrichten in WhatsApp deaktiviert.',
        '131051': 'Dieser Nachrichtentyp wird nicht unterstützt.',
        '131053':
            'Die Mediendatei konnte nicht hochgeladen werden. Prüfen Sie Dateityp und -größe.',
        '131056':
            'Zu viele Nachrichten an diese Person in kurzer Zeit. Versuchen Sie es in Kürze erneut.',
        '131062':
            'WhatsApp nimmt diese Art von Nachricht nicht für Personen an, die ihre Telefonnummer verbergen. Senden Sie eine andere Art von Nachricht.',
        '132000':
            'Die Anzahl der Vorlagenvariablen stimmt nicht mit den gesendeten Werten überein.',
        '132001':
            'Die Vorlage existiert in dieser Sprache nicht oder ist noch nicht genehmigt.',
        '132015': 'Meta hat die Vorlage wegen geringer Qualität pausiert.',
        '132016':
            'Meta hat die Vorlage wegen geringer Qualität dauerhaft deaktiviert.',
        CONTACT_NOT_REACHABLE:
            'Diese Person verbirgt ihre Telefonnummer und ist von dieser WhatsApp-Nummer aus noch nicht erreichbar. Warten Sie, bis sie an diese Nummer schreibt, oder senden Sie von der Nummer, an die sie geschrieben hat.',
        TEMPLATE_NEEDS_PHONE:
            'Vorlagen mit Einmalcodes können nur an eine Telefonnummer gesendet werden, und diese Person verbirgt ihre. Verwenden Sie eine andere Art von Vorlage.',
    },
    filters: {
        all: 'Alle',
        ongoing: 'Laufend',
        scheduled: 'Geplant',
        draft: 'Entwürfe',
        completed: 'Abgeschlossen',
        stopped: 'Abgebrochen oder fehlgeschlagen',
    },
    endedOn: 'Beendet: {when}',
    startedOn: 'Gestartet: {when}',
    createdOn: 'Erstellt: {when}',
    failedCount:
        '{count} Nachricht fehlgeschlagen|{count} Nachrichten fehlgeschlagen',
    results: 'Ergebnisse',
    shareOf: {
        sent: 'Anteil an den zulässigen Empfängern',
        delivered: 'Anteil an den gesendeten Nachrichten',
        read: 'Anteil an den zugestellten Nachrichten; Lesebestätigungen können abgeschaltet sein',
        replied: 'Anteil an den zugestellten Nachrichten',
        failed: 'Anteil an den zulässigen Empfängern',
    },
    analyticsHint: 'Nach Stunde, Reaktionen, Kosten und Gruppen',
    draftHint: 'Ein Entwurf: Es wurde noch nichts gesendet.',
    lastErrorTitle: 'Beim Senden gab es ein Problem',
    deleteCampaign: 'Kampagne löschen',
    message: 'Nachricht',
    messageFor: 'So sieht es {name}',
    templateGone:
        'Die Vorlage existiert nicht mehr, daher kann die Nachricht nicht gezeigt werden.',
    unreachedTitle: 'Nicht erreicht: {count}',
    unreachedOther: 'Nicht zugestellt',
    failedPeople: 'Fehlgeschlagene Nachrichten',
    health: {
        title: 'Versandzustand',
        footer: 'Meta sagt nicht, welcher Kunde das Unternehmen blockiert oder gemeldet hat. Dies sind die Signale, die Meta liefert.',
        stoppedTitle: 'Ein Gefahrenzeichen hat diese Kampagne gestoppt',
        stoppedWarning: 'Gestoppt, weil Meta viele Nachrichten verschoben hat',
        runningTitle: 'Meta verschiebt viele Nachrichten',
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
        resumeTitle: 'Trotz Gefahrenzeichen fortsetzen?',
        resumeBody:
            'Ein Gefahrenzeichen hat diese Kampagne gestoppt. Wenn Sie fortsetzen, ohne die Ursache zu beheben, kann die Qualität der Nummer sinken oder das Konto eingeschränkt werden.',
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
        levels: {
            ok: 'In Ordnung',
            warning: 'Warnung',
            danger: 'Gefahr',
            unknown: 'Unbekannt',
        },
        ofPeople: '{count} von {attempts} Personen',
        none: 'Keine',
        history:
            'Diese Kampagne {rate}, Ihre {campaigns} früheren Kampagnen zusammen {average}.',
        noHistory:
            'Nicht genug frühere Kampagnen zum Vergleich: Nötig sind {needed} beendete dieser Vorlagenkategorie mit je mindestens 50 Personen; vorhanden: {campaigns}.',
    },
};
export default campaigns;

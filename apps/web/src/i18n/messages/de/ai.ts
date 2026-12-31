import type { Messages } from '../en';

/** AI providers, models, prices, company settings and AI profiles. */
const ai: Messages['ai'] = {
    tab: 'KI',
    title: 'KI',
    description:
        'Legen Sie fest, ob die KI arbeitet und was sie Ihren Kunden sagt.',
    kinds: {
        openai: 'OpenAI',
        anthropic: 'Anthropic',
        gemini: 'Google Gemini',
        deepseek: 'DeepSeek',
        fake: 'Fake (Tests)',
    },
    unknown: 'unbekannt',
    /** Messora's own AI: no provider or model name is ever shown. */
    system: {
        name: 'Messora AI',
        unavailable:
            'Messora AI ist derzeit nicht erreichbar. Es werden keine KI-Antworten gesendet, Gespräche gehen an Ihr Team. Ihre Einstellungen bleiben erhalten. Dauert es länger, schreiben Sie dem Support.',
    },
    settings: {
        title: 'KI-Einstellungen des Unternehmens',
        description:
            'Ist die KI aus, läuft nirgends etwas mit KI: keine Antworten, keine Vorschläge, keine Automatisierungsschritte.',
        enabled: 'KI verwenden',
        enabledHintSystem:
            'Funktioniert ohne Einrichtung: Messora AI wird verwendet und mit KI-Credits bezahlt.',
        disclosure: 'KI-Hinweis',
        disclosureHint:
            'Wie die KI Kunden mitteilt, dass sie mit einem KI-Assistenten sprechen.',
        notice: 'Hinweis zur Datenweitergabe',
        noticeHint:
            'Erklärt, dass Nachrichten an den KI-Anbieter gehen und nie für Training verwendet werden.',
        turkish: 'Türkisch',
        english: 'Englisch',
        chooseModel: 'Modell wählen',
        saved: 'KI-Einstellungen gespeichert.',
        editors: {
            title: 'Wer diese Einstellungen ändern darf',
            description:
                'Der Inhaber darf es immer. Nur der Inhaber wählt die anderen aus.',
            owner: 'Inhaber',
            readOnly:
                'Nur der Inhaber und die von ihm gewählten Personen können diese Einstellungen ändern.',
            saved: 'Die Personen wurden gespeichert.',
        },
        maxReplies: 'KI-Antworten pro Unterhaltung und Stunde',
        maxRepliesHint:
            'Schutz für Rate und Kosten. Darüber geht die Unterhaltung an eine Person.',
        contextMessages: 'Nachrichten, die die KI liest',
        contextMessagesHint:
            'Wie viele der letzten Nachrichten ein KI-Durchlauf sieht.',
        classify: 'Antworten auf Kampagnen klassifizieren',
        classifyHint:
            'Die KI bewertet die erste geschriebene Antwort jedes Kontakts auf eine Kampagne als positiv, negativ oder neutral und kennzeichnet den Empfänger (eine zusätzliche Anfrage pro Antwort). Angetippte Schnellantworten und von Personen gesetzte Kennzeichnungen bleiben erhalten. Der Zuordnungszeitraum wird im Kampagnenschutz festgelegt.',
        training:
            'Messora bittet Anbieter, Unterhaltungsdaten nicht zu speichern oder zum Training zu verwenden, wo sie diese Option anbieten.',
    },
    usage: {
        title: 'KI-Nutzung',
        description:
            'Wie viele KI-Anfragen gestellt und wie viele KI-Credits verbraucht wurden.',
        range: 'Zeitraum',
        ranges: {
            '7': 'Letzte 7 Tage',
            '30': 'Letzte 30 Tage',
            '90': 'Letzte 90 Tage',
            month: 'Dieser Monat',
        },
        requests: 'Anfragen',
        replies: 'Erzeugte Antworten',
        credits: 'KI-Credits',
        creditsHint: 'In diesem Zeitraum verbraucht',
        failed: 'Fehlgeschlagene Anfragen',
        latency: 'Durchschnittliche Latenz',
        handoffReasons: 'Warum die KI übergeben hat',
        handoffReasonsEmpty: 'Keine Übergaben in diesem Zeitraum.',
        handoffRate: 'Übergabequote',
        handoffHint:
            '{escalations} Übergaben in {conversations} KI-Unterhaltungen',
        dailyCredits: 'Tägliche KI-Credits',
        dailyCreditsHint: 'Verbrauchte Credits pro Tag.',
        byCampaign: 'Nach Kampagne',
        byPurpose: 'Nach Zweck',
        outsideCampaigns: 'Außerhalb von Kampagnen',
        columns: {
            name: 'Name',
            requests: 'Anfragen',
            credits: 'KI-Credits',
            failed: 'Fehlgeschlagen',
            latency: 'Ø Latenz',
        },
        routingLine:
            'KI-Weiterleitung: {n} Aufrufe, {unsure} unsicher (an die Standardabteilung).',
        byDepartment: 'Weiterleitung nach Abteilung',
        noDepartment: 'Keine Abteilung',
        purposes: {
            routine: 'Ora: von sich aus',
            reply: 'Antwort',
            suggest: 'Vorschlag',
            classify: 'Klassifizierung',
            extract: 'Extraktion',
            summarize: 'Zusammenfassung',
            automation: 'Automatisierung',
            test: 'Test',
            assistant: 'Ora',
            route: 'Weiterleitung',
            auto_reply: 'Prüfung automatischer Antworten',
            answer_review: 'Bewertung einer Antwort',
        },
        empty: 'Keine KI-Anfragen in diesem Zeitraum.',
        perReply: 'In diesem Zeitraum verbraucht, etwa {credits} pro Antwort',
    },
    /** Used by the platform admin panel. */
    providers: {
        kind: 'Anbieter',
        status: {
            unknown: 'Nicht geprüft',
            ok: 'Funktioniert',
            invalid: 'Ungültiger Schlüssel',
            no_balance: 'Kein Guthaben',
            error: 'Fehler',
        },
    },
    models: {
        title: 'Modellkatalog',
        description:
            'So, wie die Liste jedes Anbieters sie meldet. „unbekannt“ bedeutet, dass der Anbieter es nicht angibt; Messora rät nie.',
        empty: 'Noch keine Modelle',
        emptyHint:
            'Verbinden Sie einen Anbieter und aktualisieren Sie seine Modellliste.',
        columns: {
            model: 'Modell',
            provider: 'Anbieter',
            context: 'Kontext',
            output: 'Max. Ausgabe',
            capabilities: 'Fähigkeiten',
            price: 'Preis pro 1 Mio. (Ein / Aus)',
        },
        capabilities: {
            tools: 'Tools',
            structured_output: 'Strukturierte Ausgabe',
            vision: 'Bilderkennung',
            thinking: 'Reasoning',
        },
        noPrice: 'Kein Preis',
        confirmed: 'Bestätigt',
        unconfirmed: 'Unbestätigt',
        editPrice: 'Preis bearbeiten',
        addPrice: 'Preis hinzufügen',
    },
    prices: {
        managedByPlatform:
            'Messora verwaltet die Preistabelle für jeden Workspace; daraus werden die KI-Kosten berechnet.',
        title: 'Preistabelle',
        description:
            'Kein Anbieter veröffentlicht Preise über eine API. Vorbelegte und importierte Zeilen sind unbestätigt, bis ein Admin sie mit der Quelle abgeglichen hat.',
        import: 'LiteLLM-Preisliste importieren',
        importHint:
            'Laden Sie die model_prices_and_context_window.json von LiteLLM (MIT) hoch. Messora lädt sie nie selbst herunter.',
        imported:
            '{prices} Preise importiert ({skipped} Einträge übersprungen).',
        importFailed: 'Die Preisliste wurde nicht importiert.',
        effectiveFrom: 'Gültig ab',
        effectiveTo: 'Gültig bis (exklusiv)',
        pattern: 'Modell-ID oder Präfix*',
        patternHint:
            'Eine exakte Modell-ID oder ein Präfix, das auf * endet (gpt-6*).',
        input: 'Eingabe',
        cachedInput: 'Gecachte Eingabe',
        cacheWrite5m: 'Cache-Schreiben (5 Min.)',
        cacheWrite1h: 'Cache-Schreiben (1 Std.)',
        output: 'Ausgabe',
        currency: 'Währung',
        perMillion: 'pro 1 Mio. Tokens',
        sourceUrl: 'Quelle',
        notes: 'Notizen',
        rules: 'Regeln (JSON)',
        rulesHint:
            'Schwellen ({"thresholds":[{"input_tokens_over":200000,"input":"4"}]}) und Zeitfenster ({"windows":[{"weekdays":[1,2,3,4,5],"start":"01:00","end":"04:00","multiplier":"2"}]}), UTC, sofern time_zone nicht gesetzt ist.',
        rulesInvalid: 'Regeln müssen ein JSON-Objekt sein.',
        confirm: 'Ich habe diese Zahlen mit der Quelle abgeglichen',
        saved: 'Preis gespeichert.',
        created: 'Preis hinzugefügt.',
        deleted: 'Preis entfernt.',
        delete: 'Preis entfernen',
        deleteTitle: 'Diesen Preis entfernen?',
        deleteBody: 'Bereits erfasste Kosten behalten ihren Betrag.',
        source: {
            seed: 'Vorbelegt',
            litellm: 'LiteLLM',
            manual: 'Manuell',
        },
        rulesCount: '1 Regel|{count} Regeln',
    },
    profiles: {
        nav: 'KI-Profile',
        title: 'KI-Profile',
        description:
            'Wie sich die KI auf jeder WhatsApp-Nummer verhält: Anweisungen, Übergaberegeln und welche Angaben sie erfassen darf.',
        new: 'Neues Profil',
        empty: 'Noch kein KI-Profil',
        emptyHint:
            'Ein Profil legt fest, wie die KI auf einer WhatsApp-Nummer antwortet: Ihr Geschäft, der Ton und wann ein Mensch übernimmt.',
        columns: {
            name: 'Profil',
            number: 'Nummer',
            autoReply: 'Automatische Antwort',
            status: 'Status',
        },
        status: { active: 'Aktiv', paused: 'Pausiert' },
        noNumber: 'Keine Nummer',
        aiOff: 'KI ist für das Unternehmen deaktiviert. Profile bewirken nichts, bis sie aktiviert wird.',
        warnings: {
            disclosure_off:
                'Die KI gibt nicht an, dass sie eine KI ist. Kunden könnten glauben, mit einer Person zu sprechen.',
            no_number: 'Noch an keine Nummer gebunden.',
        },
        back: 'Alle Profile',
        general: 'Allgemein',
        openSettings: 'KI-Einstellungen öffnen',
        name: 'Profilname',
        number: 'WhatsApp-Nummer',
        numberHint: 'Jede Nummer hat höchstens ein Profil.',
        systemPrompt: 'Anweisungen',
        systemPromptHint:
            'Wer die KI ist, was sie über das Unternehmen weiß, ihr Tonfall. Plattformregeln (Übergabe, KI-Hinweis, Datenerfassung) werden automatisch ergänzt.',
        tokens: '≈ {count} Tokens',
        autoReply: 'Automatisch antworten',
        autoReplyHint:
            'Aus: Die KI schlägt nur Antworten vor, die das Team sendet.',
        profileStatus: 'Status',
        handoff: 'Übergabe an eine Person',
        onRequest: 'Wenn der Kunde nach einer Person fragt',
        onRequestLocked:
            'Immer aktiv. Die Business Messaging Policy von Meta verlangt einen schnellen und klaren Weg zu einer Person.',
        onLowConfidence: 'Wenn die KI weniger sicher ist als (%)',
        onLowConfidenceOff: 'Aus',
        onNoAnswer: 'Wenn die KI nicht antworten kann',
        criticalIntents: 'Themen, die immer an einen Menschen gehen',
        criticalIntentsHint:
            'Mit Kommas trennen, zum Beispiel: Beschwerde, Rückerstattung.',
        onHumanTakeover: 'Wenn eine Person übernimmt',
        onHumanTakeoverHint:
            'Was die KI tut, nachdem ein Agent antwortet, übernimmt oder eskaliert wird.',
        takeoverOff: 'KI stoppen',
        takeoverSuggest: 'Weiter Antworten vorschlagen',
        onUnauthorized:
            'Wenn der Kunde eine Aktion braucht, die die KI nicht ausführen darf',
        dataCollection: 'Informationserfassung',
        dataEnabled: 'Informationen von Kunden erfassen',
        dataHint:
            'Nur die hier aufgeführten Felder werden abgefragt. Erfasste Daten werden als „von KI erfasst, nicht verifiziert“ markiert.',
        field: 'Feld',
        fieldLabel: 'Wie die KI danach fragt',
        required: 'Erforderlich',
        fieldType: 'Typ',
        fieldTypes: {
            text: 'Text',
            email: 'E-Mail',
            phone: 'Telefon',
            select: 'Auswahl',
            number: 'Zahl',
            date: 'Datum',
        },
        options: 'Auswahlmöglichkeiten',
        optionsHint:
            'Auswahlmöglichkeiten, durch Kommas getrennt (Gold, Silber)',
        handoffWhenComplete:
            'Neuen Kontakt an das Team übergeben, sobald die Pflichtfelder erfasst sind',
        addField: 'Feld hinzufügen',
        removeField: 'Entfernen',
        contactFields: 'Kontaktfelder',
        customAttributes: 'Benutzerdefinierte Attribute',
        mayCreate: 'Darf einen Kontakt für eine unbekannte Nummer anlegen',
        mayUpdate: 'Darf bestehende Kontaktfelder aktualisieren',
        lookups: 'Abfragen',
        lookupsHint:
            'Was die KI beim Antworten nachschlagen darf. Sie liest nur und teilt eine Bestellung nur mit der Telefonnummer, mit der sie aufgegeben wurde.',
        lookupGroups: {
            crm: {
                title: 'CRM-Datensatz',
                hint: 'Der eigene Betreuer, Termin, das offene Angebot und der letzte Kauf des Kunden.',
            },
            store: {
                title: 'Onlineshop',
                hint: 'Produkte, Preise, Bestand und die eigenen Bestellungen des Kunden.',
            },
        },
        pace: 'Natürliches Antworttempo',
        paceHint:
            'Die KI sendet ihre Antwort nach einer kurzen Wartezeit statt sofort. Das ändert nur den Zeitpunkt; der KI-Hinweis des Profils bleibt unverändert.',
        paceEnabled: 'Vor dem Senden warten',
        paceEnabledHint:
            'Schreibt ein Kunde mehrere Nachrichten, wartet sie auf die letzte und beantwortet alle zusammen. Schreibt oder übernimmt währenddessen jemand aus Ihrem Team, wird die Antwort nicht gesendet.',
        paceMin: 'Kürzeste Wartezeit (Sekunden)',
        paceMax: 'Längste Wartezeit (Sekunden)',
        paceRange:
            'Nach der letzten Nachricht des Kunden, höchstens {max} Sekunden.',
        paceByLength: 'Bei längeren Antworten länger warten',
        paceByLengthHint:
            'Ausgeschaltet wartet sie zufällig zwischen beiden Zeiten.',
        paceTyping: 'Währenddessen „schreibt …“ anzeigen',
        paceTypingHint:
            'Die Anzeige markiert die Nachricht des Kunden als gelesen. Sind Lesebestätigungen in den allgemeinen Einstellungen ausgeschaltet, erscheint sie nicht.',
        readFiles: {
            title: 'Dateien der Kunden',
            label: 'Dateien der Kunden lesen',
            hint: 'Liest Bilder, PDF-, Word-, Excel- und CSV-Dateien, die ein Kunde sendet, und nutzt sie in der Antwort. Bei Zahlungsbelegen, Ausweisen und Gesundheitsdokumenten entscheidet die KI nichts und übergibt das Gespräch. Auch eine unlesbare Datei wird übergeben, nie erraten.',
        },
        handoffOptions: {
            title: 'Bei der Übergabe',
            message: 'Übergabenachricht',
            messageHint:
                'Wird dem Kunden einmal gesendet, wenn die KI die Unterhaltung übergibt (solange das 24-Stunden-Fenster offen ist). Leer lassen, um nichts zu senden. Versprechen Sie nichts, was Sie nicht halten können.',
            messagePlaceholder:
                'Ich habe Ihre Nachricht an unser Team weitergegeben.',
            assignTo: 'Zuständig für übergebene Unterhaltungen',
            assignToHint:
                'Eine Unterhaltung ohne Zuständigen wird dieser Person zugewiesen, die benachrichtigt wird. Abteilungen verteilen ihre Unterhaltungen selbst.',
            assignNobody: 'Niemand (Pool des Teams)',
            assignGone: 'Person, die nicht mehr zugewiesen werden kann',
            askFirst: 'Bei Unwissen zuerst eine Frage stellen',
            askFirstHint:
                'Kennt sie die Antwort nicht oder ist sie unsicher, stellt sie vor der Übergabe eine klärende Frage; hilft das nicht, übergibt sie. Der Wunsch nach einem Menschen, kritische Themen und nicht erlaubte Aktionen werden immer sofort übergeben.',
            askTeam: 'Bei Unwissen das Team fragen',
            askTeamHint:
                'Alle, die dem Kunden antworten können, erhalten die Frage. Die Antwort geht an den Kunden, und die KI macht weiter. Der Kunde wartet eventuell bis zu 10 Minuten; ohne Antwort wird wie üblich übergeben. Der Wunsch nach einem Menschen und heikle Themen werden immer sofort übergeben. Gilt nicht für mit ClickFix verbundene Nummern und außerhalb der Geschäftszeiten der Abteilung.',
            askTeamNotice: 'Nachricht an den Kunden währenddessen',
            askTeamNoticeHint:
                'Wird einmal gesendet, wenn das Team gefragt wird. Leer lassen, um nichts zu senden.',
            askTeamNoticePlaceholder: 'Ich frage unser Team.',
        },
        lookupsNoStore:
            'Noch ist kein Shop verbunden; die KI nutzt ihn, sobald Sie einen verbinden.',
        actions: 'Erlaubte Aktionen',
        actionsHint:
            'Die KI darf nur Aktionen ausführen, die hier erlaubt sind.',
        actionKinds: {
            create_contact: 'Kontakte anlegen',
            update_contact_fields: 'Kontaktfelder aktualisieren',
            add_tag: 'Tags hinzufügen',
            assign_conversation: 'Unterhaltungen zuweisen',
            add_internal_note: 'Interne Notizen hinzufügen',
        },
        automations: 'Automatisierungen, die sie ausführen darf',
        disclosure: 'Angeben, dass sie eine KI ist',
        disclosureModes: {
            always_first_message: 'In der ersten Nachricht',
            on_question: 'Auf Nachfrage',
            off: 'Nie',
        },
        save: 'Profil speichern',
        saved: 'Profil gespeichert.',
        created: 'Profil erstellt.',
        delete: 'Profil löschen',
        deleteTitle: '{name} löschen?',
        deleteBody: 'Die Nummer erhält keine KI-Antworten mehr.',
        deleted: 'Profil gelöscht.',
        saveFirst: 'Speichern Sie das Profil, um es auszuprobieren.',
        promptEmpty:
            'Ohne Anweisungen weiß die KI nichts über Ihr Geschäft: Nennen Sie Öffnungszeiten, Preise, Lieferung und Rückgabe.',
        locked: 'Die Erweiterung KI-Agenten ist nicht aktiv, daher tun diese Profile nichts. Sie bleiben erhalten und arbeiten nach der Installation weiter.',
        changedElsewhere:
            'Dieses Profil wurde seit dem Öffnen anderswo geändert. Kopieren Sie, was Sie behalten möchten, laden Sie die Seite neu und versuchen Sie es erneut.',
        paused: 'Antwortet gerade nicht',
    },
    test: {
        title: 'Testkonsole',
        description:
            'Probieren Sie eine Beispielunterhaltung mit dem gespeicherten Profil aus. An Kunden wird nichts gesendet; die Anfrage zählt als KI-Nutzung (Test).',
        roles: {
            user: 'Kunde',
            assistant: 'KI',
            operator_note: 'Interne Notiz',
        },
        placeholder: 'Nachricht schreiben…',
        add: 'Hinzufügen',
        run: 'Ausführen',
        clear: 'Leeren',
        reply: 'Antwort',
        confidence: 'Konfidenz',
        intent: 'Absicht',
        escalate: 'Übergeben',
        yes: 'Ja',
        no: 'Nein',
        reason: 'Grund',
        extracted: 'Erfasste Informationen',
        credits: '{credits} KI-Credits verbraucht',
        latency: '{ms} ms',
        instructions: 'An das Modell gesendete Anweisungen',
        lookups: 'Nachgeschlagen',
        lookupsNote: 'Die Antworten waren Beispieldaten.',
        useReply: 'Zur Unterhaltung hinzufügen',
        empty: 'Fügen Sie mindestens eine Kundennachricht hinzu.',
    },
};
export default ai;

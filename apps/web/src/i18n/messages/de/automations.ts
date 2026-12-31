import type { Messages } from '../en';

const automations: Messages['automations'] = {
    status: { active: 'Aktiv', inactive: 'Inaktiv' },
    list: {
        title: 'Automatisierungen',
        description:
            'Automatisch antworten, taggen, verzweigen und warten, wenn etwas passiert.',
        emptyTitle: 'Noch keine Automatisierungen',
        emptyDescription:
            'Auf Schlüsselwörter antworten, Kontakte taggen oder nach einer Wartezeit nachfassen – ganz ohne Handarbeit.',
        createFirst: 'Erste Automatisierung erstellen',
        columns: {
            name: 'Name',
            trigger: 'Auslöser',
            active: 'Aktiv',
            runs: 'Ausführungen',
            lastRun: 'Letzte Ausführung',
            actions: 'Aktionen',
        },
        never: 'Nie',
        runsOf: 'Ausführungen von {name}',
        edit: '{name} bearbeiten',
        view: '{name} ansehen',
        activeLabel: 'Aktiv: {name}',
        readyMade: 'Fertige Automatisierungen',
        readyMadeHint:
            'Sie müssen nicht bei null anfangen: Im Market gibt es fertige Automatisierungen zum Installieren und Anpassen.',
        turnOnTitle: '„{name}“ einschalten?',
        turnOnBody:
            'Die Automatisierung läuft sofort und kann Nachrichten an Ihre Kunden senden.',
        turnOn: 'Einschalten',
    },
    new: {
        title: 'Neue Automatisierung',
        description:
            'Wählen Sie, was sie startet und was sie tut. Sie bleibt aus, bis Sie sie einschalten.',
    },
    delete: {
        label: '{name} löschen',
        title: '„{name}“ löschen?',
        description:
            'Laufende Ausführungen werden gestoppt und der Ausführungsverlauf wird ebenfalls gelöscht. Dies kann nicht rückgängig gemacht werden.',
    },
    toast: {
        created: 'Automatisierung erstellt.',
        saved: 'Automatisierung gespeichert.',
        on: 'Automatisierung eingeschaltet.',
        off: 'Automatisierung ausgeschaltet.',
        deleted: 'Automatisierung gelöscht.',
    },
    editor: {
        backToList: 'Zurück zur Liste',
        metaTitle: 'Automatisierung',
        version: 'Version {version} · {status}',
        editLabel: 'Automatisierung bearbeiten',
        newLabel: 'Neue Automatisierung',
        untitled: 'Unbenannte Automatisierung',
        readOnly:
            'Sie können diese Automatisierung ansehen, aber nicht ändern.',
        redefineWarning:
            'Sie haben den Auslöser oder die Schritte geändert. Beim Speichern endet diese Automatisierung für Kunden, die gerade mittendrin sind (z. B. bei einem Warteschritt): Sie erhalten die restlichen Nachrichten nicht. Neue Kunden durchlaufen den geänderten Ablauf.',
        runHistory: 'Ausführungsverlauf',
        save: 'Änderungen speichern',
        create: 'Automatisierung erstellen',
        nameRequired: 'Geben Sie der Automatisierung einen Namen.',
        fixProblems: 'Bitte korrigieren Sie die markierten Felder.',
    },
    canvas: {
        edge: 'Verbindung: {from} → {to}',
        edgeOutput: 'Verbindung ({output}): {from} → {to}',
        nodeKeys:
            'Enter öffnet den Schritt, Entf entfernt ihn, Escape hebt die Auswahl auf. Die Pfeiltasten verschieben einen ausgewählten Schritt.',
        edgeKeys:
            'Enter wählt die Verbindung aus, Entf entfernt sie, Escape hebt die Auswahl auf.',
        moved: 'Schritt verschoben.',
        undo: 'Rückgängig',
        redo: 'Wiederholen',
        autoLayout: 'Layout aufräumen',
        fullscreen: 'Vollbild',
        exitFullscreen: 'Vollbild beenden',
        deleteEdge: 'Diese Verbindung entfernen',
        controls: 'Steuerung der Ablaufansicht',
        zoomIn: 'Vergrößern',
        zoomOut: 'Verkleinern',
        fitView: 'An Bildschirm anpassen',
        minimap: 'Übersichtskarte',
    },
    palette: {
        title: 'Schritte',
        hint: 'Klicken, um nach dem ausgewählten Schritt hinzuzufügen, oder in den Ablauf ziehen.',
        add: 'Schritt hinzufügen: {step}',
        addStep: 'Schritt hinzufügen',
        locked: 'Benötigt die Erweiterung {extension}',
        openMarket: 'Im Market öffnen',
    },
    inspector: {
        title: 'Inspektor',
        back: 'Zurück zur Automatisierung',
        trigger: 'Auslöser',
        details: 'Automatisierung',
        detailsHint:
            'Klicken Sie im Ablauf auf einen Schritt, um ihn zu bearbeiten.',
        name: 'Name',
        namePlaceholder: 'Preisanfrage',
        description: 'Beschreibung',
        active: 'Aktiv',
        activeHint: 'Inaktive Automatisierungen starten nie.',
        duplicate: 'Schritt duplizieren',
        delete: 'Schritt löschen',
        many: '{count} Schritt ausgewählt.|{count} Schritte ausgewählt. Drücken Sie Entf, um sie zu entfernen.',
        howTo: 'So funktioniert es',
        tipAdd: 'Klicken Sie in der Liste „Schritte“ auf einen Schritt, um ihn nach dem ausgewählten einzufügen, oder ziehen Sie ihn in den Ablauf.',
        tipConnect:
            'Um zwei Schritte zu verbinden, ziehen Sie vom Punkt unter dem einen zum Punkt über dem anderen. Jeder Schritt wird nur von einer Stelle erreicht.',
        tipBranch:
            'Eine Bedingung geht bei „Ja“ oder „Nein“ weiter; was an „In jedem Fall“ hängt, läuft nach beiden.',
        tipKeys:
            '⌘/Ctrl+S speichert, ⌘/Ctrl+Z macht rückgängig, ⇧⌘/Ctrl+Shift+Z wiederholt, Backspace oder Delete entfernt die Auswahl.',
        count: '{count} von {max} Schritten verwendet.',
        onAfterSave: 'Wird beim Speichern eingeschaltet',
        offAfterSave: 'Wird beim Speichern ausgeschaltet',
    },
    node: {
        trigger: 'Auslöser',
        empty: 'Noch nicht eingerichtet',
        cleared: 'geleert',
        emailTo: 'An {to}',
        waitFor: '{duration} warten',
        muteFor: 'Für {duration}',
        unknownType: 'Unverändert beibehalten',
        more: '(+{count} weitere)',
        toPool: 'An den Pool des Teams',
        aiAutoReply: 'Die KI antwortet',
        aiApproval: 'Die KI entwirft, eine Person gibt frei',
        aiOff: 'KI ist aus – dieser Schritt wird nicht ausgeführt.',
        aiOffLong:
            'KI ist für das Unternehmen ausgeschaltet, daher schlägt dieser Schritt mit „KI deaktiviert“ fehl, bis sie eingeschaltet wird.',
        aiSettings: 'KI-Einstellungen',
        setupNeeded: 'Einrichtung erforderlich',
    },
    outputs: { out: 'Weiter', yes: 'Ja', no: 'Nein', next: 'In jedem Fall' },
    categories: {
        trigger: 'Auslöser',
        message: 'Nachricht',
        data: 'Kontakt & Posteingang',
        flow: 'Flow',
        ai: 'KI',
        integration: 'Integration',
    },
    triggers: {
        message_received: {
            label: 'Nachricht empfangen',
            description: 'Eine Kundennachricht trifft ein.',
        },
        new_contact: {
            label: 'Neuer Kontakt',
            description: 'Die allererste Nachricht eines Kontakts trifft ein.',
        },
        tag_added: {
            label: 'Tag hinzugefügt',
            description:
                'Eine Person oder Integration fügt einem Kontakt einen Tag hinzu.',
        },
        message_status: {
            label: 'Nachrichtenstatus',
            description:
                'Eine ausgehende Nachricht wird zugestellt, gelesen oder schlägt fehl.',
        },
        conversation_closed: {
            label: 'Unterhaltung geschlossen',
            description:
                'Eine Person oder Integration schließt eine Unterhaltung.',
        },
        subscription_request: {
            label: 'Abo-Anfrage',
            description:
                'Ein Kunde schreibt ein Stoppwort, eine Abmeldeanfrage oder ein Wort zur erneuten Anmeldung (siehe Einstellungen › Abonnement & Einwilligung). Die Einwilligung ist bereits aktualisiert, wenn dies ausgeführt wird; eine Automatisierung kann niemandem Marketing senden, der sich abgemeldet hat.',
        },
        window_closing: {
            label: 'Fenster schließt',
            description:
                'Das 24-Stunden-Kundenservicefenster einer Unterhaltung schließt bald und die Nachricht des Kunden ist noch unbeantwortet. Wird einmal pro Fenster ausgelöst.',
        },
        no_reply: {
            label: 'Keine Antwort',
            description:
                'Eine Weile hat niemand geantwortet: der Kunde nach Ihrer Nachricht oder das Team nach der des Kunden.',
        },
        campaign_reply: {
            label: 'Antwort auf Kampagne',
            description: 'Ein Kunde antwortet auf eine Kampagnennachricht.',
        },
        template_button: {
            label: 'Vorlagen-Schaltfläche',
            description:
                'Ein Kunde tippt in einer Kampagnennachricht auf eine Schaltfläche, der diese Automatisierung zugewiesen ist.',
        },
        reaction: {
            label: 'Reaktion',
            description:
                'Ein Kunde reagiert auf eine Nachricht, positiv (👍, ❤️ …) oder negativ (👎, 😡 …).',
        },
        ai_escalation: {
            label: 'KI-Eskalation',
            description: 'Die KI übergibt eine Unterhaltung an eine Person.',
        },
        extension_event: {
            label: 'Erweiterungsereignis',
            description:
                'Eine installierte Erweiterung meldet ein Ereignis, etwa eine neue oder geänderte Bestellung in einem verbundenen Shop.',
        },
    },
    trigger: {
        cooldownDefault:
            'Auf 1 Stunde gesetzt, damit dieselbe Person nicht bei jeder Nachricht erneut eine Antwort erhält; Sie können es ändern.',
        cooldownNone:
            'Auf 0 gesetzt: Der Kunde erhält diese Antwort bei jeder seiner Nachrichten erneut. Wenn Sie das nicht möchten, wählen Sie zum Beispiel 1 Stunde.',
        when: 'Wenn',
        message: 'Nachricht',
        keywords: 'Schlüsselwörter',
        keywordsHint:
            'Jedes Schlüsselwort passt; Groß- und Kleinschreibung wird ignoriert. Bis zu {max}.',
        onNumber: 'Auf Nummer',
        anyNumber: 'Beliebige Nummer',
        tagHint: 'CSV-Importe lösen diesen Auslöser nicht aus.',
        status: 'Status',
        campaign: 'Kampagne',
        anyCampaign: 'Beliebige Nachricht',
        oneCampaign: 'Eine Kampagne',
        campaignHint: 'Auf Nachrichten einer Kampagne beschränken.',
        subscription: 'Anfrage',
        subscriptionHint:
            'Die Schlüsselwortlisten werden unter Einstellungen › Abonnement & Einwilligung festgelegt.',
        cooldown: 'Sperrzeit pro Kontakt',
        cooldownHint:
            'Höchstens eine Ausführung pro Kontakt innerhalb dieser Zeit; 0 bedeutet kein Limit.',
        windowMinutes: 'Bevor das Fenster schließt',
        windowMinutesHint:
            '5 Minuten bis 23 Stunden bevor das 24-Stunden-Fenster schließt (Standard {minutes} Minuten).',
        includeAnswered: 'Auch wenn das Team zuletzt geantwortet hat',
        includeAnsweredHint:
            'Aus: nur wenn die letzte Nachricht des Kunden unbeantwortet ist.',
        windowGuidance:
            'Regel von Meta: Nur eine Nachricht des Kunden öffnet das Fenster erneut. Nutzen Sie dies, um dem Kunden eine wirklich hilfreiche Antwort zu geben (oder Ihr Team zu alarmieren) – senden Sie nie Füllnachrichten, um „das Fenster offen zu halten“.',
        noReplyFrom: 'Wer nicht geantwortet hat',
        noReply: {
            customer: 'Der Kunde (nach unserer Nachricht)',
            agent: 'Das Team (nach der Nachricht des Kunden)',
        },
        noReplyMinutes: 'Wartezeit',
        includeCampaigns: 'Kampagnennachrichten als unsere zählen',
        includeCampaignsHint:
            'Aus: Nur Nachrichten in Unterhaltungen starten die Wartezeit, keine Kampagnensendungen.',
        reaction: 'Reaktion',
        reactionHint:
            'Emoji-Reaktionen (👍 ❤️ 🙏 … positiv, 👎 😡 💔 … negativ) und Kampagnenreaktionen: eine zugeordnete Schnellantwort-Schaltfläche, die Einstufung der Antwort durch die KI oder ein manuelles Label. Einmal pro Empfänger und Polarität.',
        reasons: 'Eskalationsgründe',
        reasonsHint: 'Keiner ausgewählt: beliebiger Grund.',
    },
    reactions: {
        any: 'Positiv oder negativ',
        positive: 'Positiv',
        negative: 'Negativ',
    },
    escalationReasons: {
        customer_request: 'Kunde wollte eine Person',
        no_answer: 'KI hatte keine Antwort',
        low_confidence: 'KI war unsicher',
        critical_intent: 'Kritische Absicht',
        unauthorized_action: 'Aktion nicht erlaubt',
        window_closed: 'Fenster geschlossen',
        ai_error: 'KI-Fehler',
    },
    match: {
        any: 'Beliebige Nachricht',
        contains: 'Enthält ein Schlüsselwort',
        exact: 'Ist genau ein Schlüsselwort',
        starts_with: 'Beginnt mit einem Schlüsselwort',
    },
    messageStatus: {
        delivered: 'Zugestellt',
        read: 'Gelesen',
        failed: 'Fehlgeschlagen',
    },
    subscription: {
        any: 'Beliebige Anfrage',
        stop: 'Stoppwort (abgemeldet)',
        request: 'Abmeldeanfrage (zu bestätigen)',
        resume: 'Wort zur erneuten Anmeldung',
    },
    summary: {
        anyMessage: 'Wenn eine beliebige Nachricht eintrifft',
        message: {
            contains: 'Wenn eine Nachricht {words} enthält',
            exact: 'Wenn eine Nachricht genau {words} lautet',
            starts_with: 'Wenn eine Nachricht mit {words} beginnt',
        },
        or: 'oder',
        orMore: 'oder {count} weitere',
        onNumber: ' auf {number}',
        oneNumber: 'Eine Nummer',
        newContact: 'Wenn ein neuer Kontakt zum ersten Mal schreibt',
        tagAdded: 'Wenn einem Kontakt der Tag „{tag}“ hinzugefügt wird',
        status: {
            delivered: 'Wenn eine ausgehende Nachricht zugestellt wird',
            read: 'Wenn eine ausgehende Nachricht gelesen wird',
            failed: 'Wenn eine ausgehende Nachricht fehlschlägt',
        },
        inCampaign: ' in der Kampagne „{campaign}“',
        inOneCampaign: ' in einer Kampagne',
        conversationClosed: 'Wenn eine Unterhaltung geschlossen wird',
        subscription: {
            any: 'Wenn ein Kunde Nachrichten abbestellen oder wieder erhalten möchte',
            stop: 'Wenn ein Kunde ein Stoppwort schreibt',
            request: 'Wenn ein Kunde Nachrichten abbestellen möchte',
            resume: 'Wenn ein Kunde ein Wort zur erneuten Anmeldung schreibt',
        },
        unknown: 'Wenn {type} eintritt',
        cooldown: ' (höchstens einmal pro Kontakt alle {duration})',
        windowClosing:
            'Wenn das 24-Stunden-Fenster innerhalb von {duration} schließt und der Kunde auf eine Antwort wartet',
        noReplyCustomer: 'Wenn der Kunde seit {duration} nicht geantwortet hat',
        noReplyAgent: 'Wenn das Team seit {duration} nicht geantwortet hat',
        campaignReply: 'Wenn ein Kunde auf eine Kampagnennachricht antwortet',
        templateButton:
            'Wenn ein Kunde in einer Kampagne auf ihre Vorlagen-Schaltfläche tippt',
        reaction: {
            any: 'Wenn ein Kunde auf eine Nachricht reagiert',
            positive: 'Wenn ein Kunde positiv reagiert',
            negative: 'Wenn ein Kunde negativ reagiert',
        },
        aiEscalation: 'Wenn die KI eine Unterhaltung an eine Person übergibt',
        aiEscalationFor:
            'Wenn die KI eine Unterhaltung an eine Person übergibt ({reasons})',
        extensionEvent: 'Wenn {extension}: {event}',
        withParams: ' ({params})',
        onConnection: ' bei {connection}',
        oneConnection: ' bei einer Verbindung',
    },
    duration: {
        seconds: '{count} Sekunde|{count} Sekunden',
        minutes: '{count} Minute|{count} Minuten',
        hours: '{count} Stunde|{count} Stunden',
        days: '{count} Tag|{count} Tage',
    },
    units: {
        seconds: 'Sekunden',
        minutes: 'Minuten',
        hours: 'Stunden',
        days: 'Tage',
    },
    steps: {
        reply: {
            label: 'Antworten',
            hint: 'Freie Nachricht (nur innerhalb des 24-Stunden-Fensters).',
        },
        send_template: {
            label: 'Vorlage senden',
            hint: 'Eine genehmigte Vorlagennachricht.',
        },
        add_tag: {
            label: 'Tag hinzufügen',
            hint: 'Fügt dem Kunden einen Tag hinzu.',
        },
        remove_tag: {
            label: 'Tag entfernen',
            hint: 'Entfernt einen Tag vom Kunden.',
        },
        add_to_group: {
            label: 'Zu Gruppe hinzufügen',
            hint: 'Den Kontakt zu einer Gruppe hinzufügen.',
        },
        set_field: {
            label: 'Feld setzen',
            hint: 'Name, E-Mail oder eine benutzerdefinierte Variable ändern.',
        },
        http_request: {
            label: 'Web-Anfrage (HTTP)',
            hint: 'Sendet Informationen an ein anderes System (https://-Adresse, wartet höchstens 15 s).',
        },
        send_email: {
            label: 'E-Mail senden',
            hint: 'Erfordert eine SMTP-Konfiguration.',
        },
        delay: {
            label: 'Warten',
            hint: 'Die Ausführung pausieren (1 s – 30 Tage).',
        },
        assign: {
            label: 'Unterhaltung zuweisen',
            hint: 'Die Unterhaltung zuweisen oder die Zuweisung aufheben.',
        },
        close_conversation: {
            label: 'Unterhaltung schließen',
            hint: 'Schließt die Unterhaltung.',
        },
        mute: {
            label: 'Automatisierungen stummschalten',
            hint: 'Für den Kontakt startet keine Automatisierung (1 Min. – 90 Tage).',
        },
        condition: {
            label: 'Bedingung',
            hint: 'In Ja- und Nein-Pfade verzweigen.',
        },
        handoff_to_human: {
            label: 'An eine Person übergeben',
            hint: 'Die Unterhaltung an ein Teammitglied oder den Pool des Teams übergeben und benachrichtigen.',
        },
        handoff_to_ai: {
            label: 'An die KI übergeben',
            hint: 'Das KI-Profil der Nummer die Unterhaltung beantworten lassen.',
        },
        add_internal_note: {
            label: 'Interne Notiz',
            hint: 'Eine Notiz für das Team; wird nie an den Kunden gesendet.',
        },
        transfer_to_department: {
            label: 'An eine Abteilung übergeben',
            hint: 'Verschiebt das Gespräch in eine andere Abteilung (Abteilungsmodus).',
        },
        ai_generate_message: {
            label: 'KI: Nachricht schreiben',
            hint: 'Die KI schreibt eine Nachricht nach Ihrer Anweisung.',
        },
        ai_analyze_message: {
            label: 'KI: Nachricht analysieren',
            hint: 'Stimmung und eine kurze Zusammenfassung der Kundennachricht.',
        },
        ai_detect_intent: {
            label: 'KI: Absicht erkennen',
            hint: 'Wählt eine Ihrer Absichten (oder „other“).',
        },
        ai_extract_fields: {
            label: 'KI: Angaben erfassen',
            hint: 'Schreibt Angaben des Kunden in den Kontakt (KI, ungeprüft).',
        },
        ai_classify_segment: {
            label: 'KI: Segment wählen',
            hint: 'Ordnet den Kontakt einem Ihrer Tags oder einer Ihrer Gruppen zu.',
        },
        ai_auto_reply: {
            label: 'KI: automatisch antworten',
            hint: 'Eine Antwort mit dem KI-Profil der Nummer und dessen Übergaberegeln.',
        },
        ai_route_to_agent: {
            label: 'KI: an Agent weiterleiten',
            hint: 'Übergibt die Unterhaltung mit einer KI-Zusammenfassung an eine Person.',
        },
        ai_build_profile: {
            label: 'KI: Kundenprofil erstellen',
            hint: 'Führt ein kurzes Profil des Kunden im Kontakt.',
        },
        extension_action: {
            label: 'Erweiterungsaktion',
            hint: 'Eine installierte Erweiterung handelt in der verbundenen App, etwa indem sie einer Bestellung eine Notiz hinzufügt.',
        },
    },
    contactFields: { name: 'Name', email: 'E-Mail', var: 'Variable {n}' },
    conditionFields: {
        message_body: 'Nachrichtentext',
        message_type: 'Nachrichtentyp',
        contact_name: 'Kontaktname',
        contact_email: 'Kontakt-E-Mail',
        contact_phone: 'Kontakt-Telefonnummer',
        var: 'Feld „Variable {n}“ des Kontakts',
        contact_tag: 'Kontakt-Tags',
        contact_opted_out: 'Kontakt abgemeldet',
        contact_came_from_ad: 'Kam über eine Anzeige',
        contact_ad_source_id: 'Anzeigen-ID',
        conversation_window_open: '24-Stunden-Fenster offen',
        conversation_replied_from_phone:
            'Letzte Kundennachricht am Handy beantwortet',
        conversation_department: 'Abteilung des Gesprächs (Code)',
        event_tag: 'Hinzugefügter Tag (Auslöser)',
        event_status: 'Nachrichtenstatus (Auslöser)',
        event_subscription: 'Abo-Anfrage (Auslöser)',
        event_reaction: 'Reaktion (Auslöser)',
        event_reason: 'Eskalationsgrund (Auslöser)',
        runVar: 'KI-Ergebnis: {name}',
        runVarOption: 'Ergebnis eines früheren KI-Schritts',
        eventData: 'Ereigniswert {name}',
        eventVar: '{label} (Ereignis)',
        message_outside_hours: 'Uhrzeit der Nachricht (Arbeitszeiten)',
    },
    operators: {
        contains: 'enthält',
        not_contains: 'enthält nicht',
        equals: 'ist gleich',
        not_equals: 'ist ungleich',
        starts_with: 'beginnt mit',
        is_set: 'ist gesetzt',
        is_not_set: 'ist nicht gesetzt',
        is_true: 'ist wahr',
        is_false: 'ist falsch',
        has_tag: 'hat den Tag',
        not_has_tag: 'hat den Tag nicht',
        outside_hours: 'außerhalb der Arbeitszeiten',
        inside_hours: 'innerhalb der Arbeitszeiten',
    },
    fields: {
        transferTo: 'Abteilung',
        transferHint:
            'Das Gespräch wird als Übergabe der Automation verschoben.',
        transferNote: 'Notiz für die Abteilung',
        anotherDepartment: 'Eine andere Abteilung',
        message: 'Nachricht',
        replyHint:
            'Wird nur innerhalb des 24-Stunden-Fensters gesendet; andernfalls wird der Schritt übersprungen.',
        tag: 'Tag',
        addTagHint:
            'Der Tag, den der Kunde erhält. Wählen Sie einen Ihrer Tags oder geben Sie einen neuen Namen ein; er wird bei Bedarf erstellt.',
        group: 'Gruppe',
        chooseGroup: 'Gruppe auswählen',
        noGroups: 'Keine Gruppen verfügbar',
        unknownGroup: 'Unbekannte Gruppe',
        field: 'Feld',
        value: 'Wert',
        valueHint: 'Leer lassen, um das Feld zu leeren.',
        to: 'An',
        toPlaceholder: 'team@example.com oder {{email}}',
        subject: 'Betreff',
        body: 'Text',
        emailHint: 'Erfordert SMTP; ohne SMTP wird der Schritt übersprungen.',
        waitFor: 'Warten für',
        delayHint: '1 Sekunde bis 30 Tage. Die Wartezeit übersteht Neustarts.',
        muteFor: 'Automatisierungen stummschalten für',
        muteHint:
            'In dieser Zeit startet für diesen Kontakt keine Automatisierung (1 Minute bis 90 Tage).',
        assignTo: 'Unterhaltung zuweisen an',
        unassign: 'Niemand (Zuweisung aufheben)',
        me: '{name} (ich)',
        anotherUser: 'Anderer Benutzer',
        assignHint:
            'Wird übersprungen, wenn die Person nicht mehr aktiv ist oder es keine Unterhaltung gibt.',
        assignHintLimited:
            'Nur Personen, die Benutzer verwalten, können hier ein Teammitglied auswählen.',
        closeHint:
            'Schließt die Unterhaltung des Kontakts. Wird übersprungen, wenn es keine gibt.',
        unknownStep:
            'Der Editor kennt diesen Schritttyp nicht; er wird unverändert beibehalten.',
        if: 'Wenn',
        operator: 'Operator',
        caseHint: 'Textvergleiche ignorieren Groß- und Kleinschreibung.',
        yesHint:
            'Ja: Die hier verbundenen Schritte laufen, wenn die Bedingung wahr ist.',
        noHint: 'Nein: Die hier verbundenen Schritte laufen, wenn sie falsch ist.',
        nextHint:
            'In jedem Fall: Die hier verbundenen Schritte laufen danach, egal ob die Antwort Ja oder Nein war.',
        method: 'Methode',
        url: 'URL',
        urlHint:
            'Nur https. Private und interne Adressen sind gesperrt; 15 s Timeout.',
        headers: 'Header',
        noHeaders: 'Keine Header.',
        headerName: 'Name von Header {n}',
        headerValue: 'Wert von Header {n}',
        headerValueHint: 'Wert (Platzhalter erlaubt)',
        removeHeader: 'Header {n} entfernen',
        addHeader: 'Header hinzufügen',
        bodyHint: 'Wird als application/json gesendet, wenn vorhanden.',
        template: 'Vorlage',
        chooseTemplate: 'Genehmigte Vorlage auswählen',
        notApproved: '{name} (nicht genehmigt)',
        templateName: 'Vorlagenname',
        language: 'Sprache',
        noTemplates: 'Noch keine genehmigten Vorlagen.',
        cannotListTemplates:
            'Sie können keine Vorlagen auflisten; geben Sie den genauen Namen und die Sprache ein.',
        headerVariables: 'Header-Variablen',
        bodyVariables: 'Textvariablen',
        includeUnknown: 'Auch bei unbekannter Einwilligung senden',
        includeUnknownHint:
            'Ohne diese Option geht eine Marketing-Vorlage nur an Personen mit Einwilligung; für alle anderen wird der Schritt übersprungen. Wer abgelehnt hat, erhält sie nie.',
        templateHint:
            'Eine Vorlage wird übersprungen, wenn eine Variable einen leeren Wert ergibt oder der Kontakt sich abgemeldet hat.',
        aiMode: 'Die KI',
        aiModes: {
            auto_reply: 'Antwortet selbstständig',
            awaiting_approval: 'Entwirft Antworten zur Freigabe',
        },
        aiModeHint:
            'Wird übersprungen, wenn die Nummer kein aktives KI-Profil hat oder KI aus ist.',
        note: 'Notiz',
        noteHint: 'Nur Ihr Team sieht sie, im Verlauf der Unterhaltung.',
        forAI: 'Anweisung für die KI',
        forAIHint: 'Die KI liest diese Notiz als Anweisung des Teams.',
        prompt: 'Was soll die Nachricht sagen?',
        promptPlaceholder:
            'Bei {{first_name}} für die Bestellung bedanken und fragen, ob alles angekommen ist.',
        output: 'Ergebnis',
        outputs: {
            variable: 'In einer Variablen speichern',
            send: 'Als Antwort senden',
        },
        outputHint:
            'Eine Antwort wird nur innerhalb des 24-Stunden-Fensters gesendet. In jedem Fall ist der Text als {{var:…}} verfügbar.',
        intents: 'Absichten',
        intentsHint:
            'Kleingeschriebene Wörter mit _ (z. B. order_status, human_request). „other“ wird automatisch hinzugefügt.',
        intentBranchTip:
            'Tipp: Verzweigen Sie nach diesem Schritt mit einer Bedingung auf {variable}.',
        autoReplyHint:
            'Das KI-Profil der Nummer schreibt eine Antwort (dessen Offenlegungs- und Übergaberegeln gelten). Ohne aktives Profil schlägt der Schritt fehl.',
        attribute: 'Kontaktattribut',
        attributeHint:
            'Das Profil wird in dieses Attribut geschrieben (Standard ai_profile), markiert als „KI, ungeprüft“.',
        handoffTo: 'Unterhaltung übergeben an',
        pool: 'Den Pool des Teams (beliebige Person)',
        handoffHint:
            'Sie werden benachrichtigt. Eine Person kann sie aus dem Pool übernehmen.',
        handoffNote: 'Notiz für die Person (optional)',
        routeHint:
            'Die KI fasst die Unterhaltung für die Person zusammen; wenn das nicht möglich ist, wird eine Zusammenfassung aus den Nachrichten erstellt.',
        variable: 'Variablenname',
        variableHint:
            'Verwenden Sie das Ergebnis als {{var:{name}}} oder in einer Bedingung.',
        aiWrites: 'Schreibt {vars}.',
        extraPrompt: 'Zusätzliche Anweisung (optional)',
        extraPromptHint: 'Alles, was die KI für diesen Schritt wissen sollte.',
        extractFields: 'Zu erfassende Angaben',
        extractKey: 'Feld {n}',
        extractLabel: 'Beschreibung für die KI',
        removeField: 'Feld {n} entfernen',
        addField: 'Feld hinzufügen',
        extractHint:
            'Nur was der Kunde angegeben hat, wird geschrieben, markiert als „KI, ungeprüft“. Das KI-Profil muss das Aktualisieren von Kontaktfeldern erlauben.',
        segmentKind: 'Auswählen aus',
        byTags: 'Tags',
        byGroups: 'Gruppen',
        segmentGroups: 'Gruppen zur Auswahl',
        segmentTags: 'Tags zur Auswahl',
        segmentHint: 'Die KI wählt höchstens eines; nichts, wenn keines passt.',
        retry: 'Bei Fehler wiederholen',
        retryMax: 'Wiederholungen',
        retryBackoff: 'Wartezeit vor der ersten Wiederholung',
        retryHint:
            '0 = keine Wiederholung. Die Wartezeit verdoppelt sich mit jeder Wiederholung (höchstens 1 Stunde). Nachrichten werden nie doppelt gesendet.',
        conditionVarHint:
            'Eine Variable, die ein KI-Schritt früher in dieser Ausführung geschrieben hat (z. B. intent, sentiment).',
        workingHours: 'Arbeitszeiten',
        workingHoursHint:
            'In der Zeitzone Ihres Arbeitsbereichs. Während der Ruhezeiten wird die Antwort erst nach deren Ende gesendet.',
        opensAt: '{day}, Beginn',
        closesAt: '{day}, Ende',
    },
    picker: {
        change: 'Ändern',
        title: 'Was startet diese Automatisierung?',
        description:
            'Wählen Sie ein Messora-Ereignis oder ein Ereignis einer installierten Erweiterung.',
        search: 'Auslöser suchen',
        builtin: 'Messora',
        empty: 'Kein Auslöser passt zu „{query}“.',
        noExtensions:
            'Installieren Sie eine Integration wie WooCommerce aus dem Market, um Automatisierungen mit ihren Ereignissen zu starten.',
        openMarket: 'Market öffnen',
        notInstalled:
            'Die Erweiterung dieses Ereignisses ist nicht mehr installiert. Wählen Sie einen anderen Auslöser oder installieren Sie die Erweiterung erneut.',
        chooseEvent: 'Wählen Sie das Ereignis.',
        eventOptions: 'Optionen des Ereignisses',
    },
    inputs: {
        names: {
            name: 'Name des Kunden',
            first_name: 'Vorname des Kunden',
            phone: 'Telefonnummer',
            email: 'E-Mail-Adresse',
            message: 'Nachricht des Kunden',
            attr: 'Eigenes Feld des Kontakts',
            var: 'Ergebnis eines früheren Schritts',
        },
        insert: 'Einfügen',
        insertInto: 'Platzhalter in {label} einfügen',
        placeholders: 'Einzufügende Angabe',
        durationRange: 'Wählen Sie zwischen {min} und {max}.',
        unitOf: 'Einheit für {label}',
        keywordPlaceholder: 'Wort eingeben, Enter drücken',
        removeKeyword: 'Schlüsselwort {keyword} entfernen',
        eventValues: 'Ereigniswerte',
    },
    problems: {
        department: 'Wählen Sie eine Abteilung.',
        noSteps:
            'Fügen Sie mindestens einen Schritt hinzu und verbinden Sie ihn mit dem Auslöser.',
        tooMany: 'Eine Automatisierung kann höchstens {max} Schritte haben.',
        orphan: 'Nicht verbunden: verbinden oder löschen.',
        tooDeep:
            'Bedingungen können höchstens {max} Ebenen tief verschachtelt werden.',
        noBranch: 'Verbinden Sie einen „Ja“- oder „Nein“-Schritt.',
        text: 'Schreiben Sie die Nachricht.',
        template: 'Wählen Sie eine Vorlage.',
        tag: 'Geben Sie einen Tag ein.',
        group: 'Wählen Sie die Gruppe.',
        url: 'Verwenden Sie eine https://-URL.',
        email: 'Eine E-Mail benötigt Empfänger, Betreff und Text.',
        delay: 'Warten Sie zwischen 1 Sekunde und 30 Tagen.',
        mute: 'Stummschalten zwischen 1 Minute und 90 Tagen.',
        conditionValue: 'Die Bedingung benötigt einen Wert.',
        windowMinutes:
            'Wählen Sie 5 Minuten bis 23 Stunden, bevor das Fenster schließt.',
        noReplyMinutes: 'Warten Sie 5 Minuten bis 30 Tage.',
        retryMax: 'Wiederholungen: 0 bis 10.',
        retryBackoff:
            'Warten Sie 1 Sekunde bis 1 Stunde vor einer Wiederholung.',
        variable:
            'Ein Variablenname besteht aus Kleinbuchstaben, Ziffern und _ (bis zu 40) und beginnt mit einem Buchstaben.',
        note: 'Schreiben Sie die Notiz (bis zu 4000 Zeichen).',
        handoffNote: 'Die Notiz ist auf 500 Zeichen begrenzt.',
        prompt: 'Schreiben Sie, was die Nachricht sagen soll.',
        intents: 'Geben Sie 1 bis 20 Absichten an.',
        intentName:
            'Eine Absicht besteht aus Kleinbuchstaben, Ziffern und _ (bis zu 40); „other“ ist implizit.',
        extractFields:
            'Wählen Sie 1 bis 20 Felder: name, email, var1–var5 (Variable 1–5) oder attr:<Name> (eigenes Feld).',
        segment:
            'Geben Sie 1 bis 20 Tags oder Gruppen zur Auswahl an (nicht beides).',
        attribute:
            'Der Attributschlüssel besteht aus Buchstaben, Ziffern, _ . - (bis zu 64).',
        extensionEvent: 'Wählen Sie das Ereignis.',
        extensionAction: 'Wählen Sie die Aktion.',
        paramRequired: 'Diese Option ist erforderlich.',
        paramTooLong: 'Höchstens {max} Zeichen.',
        paramPlaceholders: 'Diese Option nimmt keine Platzhalter an.',
        workingHours:
            'Wählen Sie mindestens einen Tag und schreiben Sie Uhrzeiten wie 09:00; das Ende muss nach dem Beginn liegen.',
        placeholder:
            '{name} kann nicht ausgefüllt werden und käme falsch beim Kunden an. Wählen Sie ein Feld aus dem Menü „Einfügen“.',
    },
    extension: {
        event: 'Ereignis',
        chooseEvent: 'Ereignis wählen',
        noEvents: 'Keine installierte Erweiterung meldet Ereignisse',
        action: 'Aktion',
        chooseAction: 'Aktion wählen',
        noActions: 'Keine installierte Erweiterung bietet Aktionen',
        connection: 'Verbindung',
        anyConnection: 'Beliebige Verbindung',
        triggeringConnection: 'Die Verbindung des auslösenden Ereignisses',
        connectionHint:
            'Auf eine Verbindung beschränken, z. B. einen von mehreren Shops.',
        actionConnectionHint:
            'Ohne Auswahl nutzt die Aktion die Verbindung, von der das auslösende Ereignis kam; wählen Sie eine, wenn die Automatisierung mit einem anderen Auslöser beginnt.',
        unknownConnection: 'Eine andere Verbindung',
        unknownPoint: '{extension}: {id} (nicht installiert)',
        notInstalled:
            'Diese Erweiterung oder Aktion ist nicht mehr installiert; ihre Optionen bleiben unverändert erhalten.',
        noConnections:
            'Diese Erweiterung hat noch keine Verbindung. Verbinden Sie sie zuerst unter Erweiterungen.',
        any: 'Beliebig',
        notSet: 'Nicht gesetzt',
        yes: 'Ja',
        no: 'Nein',
        variables: 'Werte dieses Ereignisses',
        variablesHint:
            'Fügen Sie sie als {{event:…}} in Texte und Vorlagenvariablen ein (Menü „Einfügen“) oder vergleichen Sie sie in einer Bedingung („… (Ereignis)“).',
        actionResultHint:
            'Die Ausführung läuft weiter, ohne auf das Ergebnis zu warten; das Ergebnis wird protokolliert.',
    },
    setup: {
        title: 'Schließen Sie die Einrichtung ab, um diese Automatisierung einzuschalten:',
        blocksActive:
            'Diese Automatisierung muss noch eingerichtet werden (siehe markierte Schritte), bevor sie eingeschaltet werden kann.',
    },
    runs: {
        undelivered: 'Nachricht nicht zugestellt',
        delivery: {
            onTheWay: 'Unterwegs',
            sent: 'Gesendet',
            delivered: 'Zugestellt',
            read: 'Gelesen',
            unknown: 'Zustellung unbekannt',
            undelivered: 'Nicht zugestellt',
        },
        metaTitle: 'Automatisierungsläufe',
        title: 'Ausführungen · {name}',
        back: 'Automatisierung',
        emptyTitle: 'Noch keine Ausführungen',
        emptyDescription:
            'Jedes Mal, wenn der Auslöser für einen Kontakt ausgelöst wird, erscheinen hier die Ausführung und jeder ausgeführte Schritt.',
        columns: {
            status: 'Status',
            contact: 'Kontakt',
            started: 'Gestartet',
            finished: 'Beendet',
            error: 'Fehler',
        },
        status: {
            queued: 'In der Warteschlange',
            running: 'Läuft',
            waiting: 'Wartet',
            completed: 'Abgeschlossen',
            failed: 'Fehlgeschlagen',
            cancelled: 'Abgebrochen',
        },
        outcome: {
            not_run: 'Nicht ausgeführt',
            ok: 'OK',
            skipped: 'Übersprungen',
            failed: 'Fehlgeschlagen',
            waiting: 'Wartet',
            retrying: 'Wird wiederholt',
            waited: 'Gewartet',
            retried: 'Wiederholt',
            stopped: 'Angehalten',
        },
        fields: {
            error: 'Fehler',
            status: 'Status',
            tag: 'Tag',
            to: 'An',
            sentiment: 'Stimmung',
            segment: 'Segment',
            seconds: 'Sekunden',
            result: 'Ergebnis',
            reason: 'Grund',
            message: 'Nachricht',
            until: 'Bis',
            intent: 'Absicht',
            confidence: 'Konfidenz',
            variable: 'Variable',
            attribute: 'Feld',
            added: 'Hinzugefügt',
            retry_in_seconds: 'Wiederholung in (s)',
            attempt: 'Versuch',
            max_retries: 'Max. Wiederholungen',
            escalated: 'Übergeben',
            fields: 'Felder',
            kept: 'Beibehalten',
            body: 'Nachricht des Kunden',
            extension: 'Erweiterung',
            state: 'Status der Erweiterung',
        },
        reason: 'Grund',
        errorCodes: {
            ai_disabled: 'KI ist für das Unternehmen ausgeschaltet.',
            ai_not_configured: 'Kein KI-Anbieter oder Modell ausgewählt.',
            ai_not_allowed: 'Das KI-Profil erlaubt diesen Schritt nicht.',
            ai_no_profile: 'Die Nummer hat kein aktives KI-Profil.',
            ai_error: 'Die KI-Anfrage ist fehlgeschlagen.',
            retries_exhausted:
                'Der Schritt ist nach seiner letzten Wiederholung fehlgeschlagen.',
            step_failed: 'Ein Schritt ist fehlgeschlagen.',
        },
        retrying:
            'Versuch {attempt} von {max} fehlgeschlagen; Wiederholung in {duration}.',
        attempt: 'Erfolgreich bei Versuch {attempt}.',
        until: 'bis {time}',
        details: 'Details',
        detailsOf: 'Details der Ausführung, gestartet {time}',
        viewOnCanvas: 'Im Ablauf anzeigen',
        viewOnCanvasOf: 'Die Ausführung, gestartet {time}, im Ablauf anzeigen',
        loadError: 'Die Ausführung konnte nicht geladen werden.',
        loading: 'Ausführung wird geladen …',
        detailTitle: 'Ausführungsdetails',
        detailDescription: 'Ausgeführte Schritte und ihr Ergebnis.',
        startedAt: 'Gestartet {time}',
        resumes: 'Wird fortgesetzt',
        event: 'Auslösendes Ereignis',
        executedSteps: 'Ausgeführte Schritte',
        noStepYet: 'Es wurde noch kein Schritt ausgeführt.',
        conditionTrue: 'Bedingung war wahr: weiter mit den Dann-Schritten.',
        conditionFalse: 'Bedingung war falsch: weiter mit den Sonst-Schritten.',
        waiting: 'Wartet {duration}.',
        waited: '{duration} gewartet.',
        reasons: {
            no_conversation: 'Der Kontakt hat keine Unterhaltung.',
            assignee_unavailable: 'Die Person ist nicht mehr aktiv.',
            assignee_not_in_department:
                'Die Person gehört nicht zur Abteilung des Gesprächs.',
            extension_inactive: 'Die Erweiterung Abteilungen ist nicht aktiv.',
            department_archived: 'Die Abteilung ist archiviert.',
            same_department: 'Das Gespräch ist bereits in dieser Abteilung.',
            email_not_configured: 'E-Mail (SMTP) ist nicht konfiguriert.',
            http_not_configured: 'HTTP-Anfragen sind nicht konfiguriert.',
            inbox_unavailable: 'Der Posteingang ist nicht verfügbar.',
            contact_ai_disabled: 'KI ist für diesen Kontakt deaktiviert.',
            ai_unavailable:
                'Die KI ist für diese Unterhaltung nicht verfügbar.',
            already_owner: 'Die Unterhaltung hat bereits diesen Zuständigen.',
            empty_note: 'Die Notiz war leer.',
            no_groups: 'Keine der Gruppen existiert mehr.',
            missing: 'Eine Vorlagenvariable hat keinen Wert ergeben ({name}).',
            quiet_hours:
                'Ruhezeiten: Die Nachricht wird nach deren Ende gesendet.',
            automatic_replies_stopped:
                'Die automatischen Antworten von Messora waren in dieser Unterhaltung angehalten.',
            replied_from_phone:
                'Dem Kunden wurde bereits vom Handy aus geantwortet.',
            template_params: 'Variablen oder Medien der Vorlage fehlen.',
            window_closed: 'Das 24-Stunden-Fenster war geschlossen.',
            already_with_ai: 'Die KI führt das Gespräch bereits.',
            no_connection: 'Die Erweiterung hat keine Verbindung.',
            connection_removed:
                'Die Verbindung der Erweiterung wurde entfernt.',
        },
        startedBy: 'Ausgelöst durch',
        sentMessage: 'Gesendete Nachricht',
    },
    trace: {
        metaTitle: 'Ausführung im Ablauf',
        title: 'Ausführung · {name}',
        description: 'Der Weg dieser Ausführung ({status}).',
        backToRuns: 'Alle Ausführungen',
        run: 'Diese Ausführung',
        noTrace:
            'Diese Ausführung startete, bevor Ausführungen aufgezeichnet wurden, daher kann ihr Weg nicht angezeigt werden.',
        changed:
            'Die Automatisierung wurde nach dieser Ausführung geändert; durchlaufene Schritte, die nicht mehr existieren, werden nicht angezeigt.',
        changedText:
            'Die Automatisierung wurde nach diesem Lauf geändert: Der Ablauf zeigt den heutigen Stand, der gesendete Text steht in den Details.',
        showAll: 'Alle anzeigen',
        notReached: 'Die Ausführung hat diesen Schritt nicht erreicht.',
        stop: { failed: 'Fehlgeschlagen', waiting: 'Wartet', running: 'Läuft' },
        legend: {
            visited: 'Ausgeführt',
            skipped: 'Nicht erreicht',
            waiting: 'Wartet',
            failed: 'Fehlgeschlagen',
        },
    },
    try: {
        button: 'Testen',
        title: 'Diese Automatisierung testen',
        close: 'Test schließen',
        intro: 'Sehen Sie Schritt für Schritt, was die Automatisierung tun würde, gespeichert oder nicht. Es wird nichts gesendet, kein Kontakt geändert und kein KI-Guthaben verbraucht.',
        with: 'Testen mit',
        sample: 'Beispieldaten',
        contact: 'Einem Kontakt',
        chooseContact: 'Wählen Sie zuerst einen Kontakt.',
        searchContact: 'Kontakt suchen',
        otherContact: 'Ändern',
        tags: 'Tags',
        more: 'Weitere Angaben',
        customerMessage: 'Was der Kunde schreibt',
        customerMessageHint:
            'Bleibt das Feld leer, wird eine Nachricht angenommen, die die Automatisierung startet.',
        reaction: 'Die Reaktion des Kunden',
        reactions: {
            positive: 'Positiv',
            negative: 'Negativ',
        },
        run: 'Test starten',
        stale: 'Die Automatisierung oder die Daten haben sich geändert. Testen Sie erneut, um den neuen Weg zu sehen.',
        result: 'Was passieren würde',
        notMatched:
            'Die Automatisierung würde nicht starten: Der Auslöser passt nicht.',
        noSteps: 'Es gibt noch keine Schritte.',
        message: 'Nachricht',
        performed: 'Wirklich ausgeführt',
        notRun: 'Hier nicht ausgeführt, weil dafür ein Dienst außerhalb des Tests nötig ist.',
        uncertain:
            'Nicht sicher: Es hängt von der Antwort eines Schritts ab, der nicht ausgeführt wurde.',
        sampleNote:
            'Nachrichten lassen sich nur an einen Kontakt wirklich senden, nicht an Beispieldaten.',
        ended: {
            completed: 'Die Automatisierung würde bis zum Ende laufen.',
            failed: 'Die Automatisierung würde beim fehlgeschlagenen Schritt anhalten.',
        },
        notices: {
            muted: 'Automatisierungen sind für diesen Kontakt vorübergehend ausgeschaltet; sie würde jetzt nicht starten.',
            cooldown:
                'Sie lief für diesen Kontakt vor Kurzem und würde noch nicht erneut starten.',
            read_only:
                'Der Arbeitsbereich ist schreibgeschützt, bis das Abonnement bezahlt ist; Automatisierungen laufen nicht.',
            quiet_hours:
                'Gerade ist Ruhezeit: Nachrichten würden bis zu ihrem Ende warten.',
        },
        perform: {
            ai: {
                button: 'KI wirklich fragen',
                title: 'Die KI einmal fragen?',
                body: 'Nur dieser Schritt wird ausgeführt und verbraucht KI-Guthaben. Die Antwort wird nur hier gezeigt: Es wird nichts gesendet und kein Kontakt geändert.',
                confirm: 'KI fragen',
            },
            http: {
                button: 'Anfrage wirklich senden',
                title: 'Diese Anfrage senden?',
                body: 'Das andere System erhält eine echte Anfrage mit den gezeigten Daten und kann darauf reagieren.',
                confirm: 'Anfrage senden',
            },
            email: {
                button: 'E-Mail wirklich senden',
                title: 'Diese E-Mail senden?',
                body: 'Die gezeigte Adresse erhält eine echte E-Mail.',
                confirm: 'E-Mail senden',
            },
            message: {
                button: 'Diese Nachricht wirklich senden',
                title: 'Diese Nachricht senden?',
                body: '{name} erhält sie wirklich über WhatsApp. Meta kann eine Gebühr berechnen.',
                confirm: 'Nachricht senden',
            },
        },
    },
};
export default automations;

import type { Messages } from '../en';

const departments: Messages['departments'] = {
    title: 'Abteilungen',
    description:
        'Leiten Sie jedes Gespräch an das richtige Team, übergeben Sie zwischen Teams und sehen Sie, wer verfügbar ist.',
    new: 'Neue Abteilung',
    setupTitle: 'Abteilungen einrichten',
    setupHint:
        'Abteilungen arbeiten, sobald die Einrichtung abgeschlossen ist: bis dahin funktioniert der Posteingang wie bisher.',
    openSetup: 'Einrichtung öffnen',
    notInstalled:
        'Installieren Sie die Erweiterung Abteilungen im Market, um Abteilungen zu nutzen.',
    openMarket: 'Market öffnen',
    active: 'Aktiv',
    archived: 'Archiviert',
    isDefault: 'Standard',
    members: '{count} Mitglieder',
    noDepartments: 'Noch keine Abteilungen.',
    fields: {
        name: 'Name',
        code: 'Code',
        codeHint:
            'Kleinbuchstaben, Ziffern, "-" und "_"; verwendet in Regeln, Erwähnungen (@code) und der API.',
        description: 'Beschreibung',
        descriptionHint:
            'Worum sich die Abteilung kümmert. Die Ora-Weiterleitung liest das, um eine Abteilung zu wählen.',
        assignmentMode: 'Zuweisung',
        memberCap: 'Offene Gespräche pro Mitglied',
        memberCapHint: 'Leer: keine Grenze.',
        businessHours: 'Geschäftszeiten',
        businessHoursHint:
            'SLA-Ziele zählen nur in diesen Zeiten. Leer: rund um die Uhr.',
        reopenRule: 'Wenn ein geschlossenes Gespräch wieder geöffnet wird',
        reopenDays: 'Tage',
        aiProfile: 'Ora-Profil',
        aiProfileNone: 'Das Profil der Nummer',
    },
    assignment: {
        pool: 'Gemeinsamer Pool (Mitglieder nehmen Gespräche)',
        round_robin: 'Reihum',
        least_busy: 'Am wenigsten ausgelastet',
    },
    reopen: {
        same: 'Es bleibt in derselben Abteilung',
        window: 'Dieselbe Abteilung innerhalb der Tage unten, dann Weiterleitung',
        reroute: 'Es durchläuft die Weiterleitung erneut',
    },
    hours: {
        days: {
            mon: 'Montag',
            tue: 'Dienstag',
            wed: 'Mittwoch',
            thu: 'Donnerstag',
            fri: 'Freitag',
            sat: 'Samstag',
            sun: 'Sonntag',
        },
        closed: 'Geschlossen',
        addSpan: 'Zeiten hinzufügen',
        removeSpan: 'Entfernen',
        errors: {
            badTime: 'Verwenden Sie Zeiten im Format HH:MM.',
            endBeforeStart: 'Jeder Zeitraum endet nach seinem Beginn.',
            tooManySpans: 'Höchstens 3 Zeiträume pro Tag.',
            overlap: 'Die Zeiträume eines Tages überschneiden sich.',
        },
        always: 'Rund um die Uhr',
    },
    roles: {
        member: 'Mitglied',
        lead: 'Leitung',
    },
    membersTitle: 'Mitglieder',
    membersHint:
        'Mitglieder sehen und beantworten die Gespräche der Abteilung; die Leitung verwaltet sie außerdem und erfährt von Übergaben.',
    addMember: 'Mitglied hinzufügen',
    removeMember: 'Entfernen',
    saved: 'Abteilung gespeichert.',
    created: 'Abteilung erstellt.',
    membersSaved: 'Mitglieder gespeichert.',
    archive: {
        title: 'Archivieren',
        action: 'Abteilung archivieren',
        hint: 'Offene Gespräche und Tickets gehen an die gewählte Abteilung; geschlossene und Berichte behalten sie.',
        target: 'Offene Arbeit verschieben nach',
        targetNone: 'Nichts zu verschieben',
        confirm: '{name} archivieren?',
        done: '{name} archiviert: {conversations} Gespräche und {tickets} Tickets verschoben.',
        restore: 'Wiederherstellen',
        restored: 'Abteilung wiederhergestellt.',
        delete: 'Löschen',
        deleteHint:
            'Nur eine Abteilung, die nie ein Gespräch oder Ticket hatte, kann gelöscht werden.',
        deleteConfirm: '{name} endgültig löschen?',
        deleted: 'Abteilung gelöscht.',
        confirmTo:
            'Offene Unterhaltungen und Tickets gehen an {target}; die Zuständigen bleiben. Sie können die Abteilung später wiederherstellen, Verschobenes bleibt am neuen Ort.',
        confirmEmpty:
            'Sie haben kein Ziel für offene Arbeit gewählt: Das geht nur, wenn hier nichts offen ist. Sie können die Abteilung später wiederherstellen.',
        chooseTarget:
            'Diese Abteilung hat noch offene Arbeit. Wählen Sie im Feld neben der Schaltfläche ein Ziel und archivieren Sie erneut.',
    },
    settingsTitle: 'Unternehmenseinstellungen',
    defaultDepartment: 'Standardabteilung',
    defaultHint: 'Gespräche, die keine Regel zuordnet, landen hier.',
    transferVisibility: 'Nach einer Übergabe',
    visibility: {
        nobody: 'Nur die neue Abteilung sieht das Gespräch',
        transferrer: 'Die übergebende Person behält Lesezugriff',
        old_department: 'Die alte Abteilung behält Lesezugriff',
    },
    settingsSaved: 'Einstellungen gespeichert.',
    routing: {
        title: 'Weiterleitung',
        description:
            'Ein neues Gespräch durchläuft die aktivierten Methoden der Reihe nach; der erste Treffer ordnet es zu, sonst übernimmt die Standardabteilung.',
        methods: {
            number: 'Nach der angeschriebenen Nummer',
            tag: 'Nach den Tags des Kontakts',
            ai: 'Per Ora',
            external: 'Mit Ihrem eigenen System',
        },
        methodHints: {
            number: 'Jede Ihrer Nummern kann zu einer Abteilung führen.',
            tag: 'Das erste passende Tag der Liste gewinnt.',
            ai: 'Ora liest die Nachricht und die Beschreibungen der Abteilungen.',
            external: 'Ihr Dienst antwortet mit einem Abteilungscode.',
        },
        aiUnavailable:
            'Ora muss eingeschaltet sein, mit Zugriff auf ein Modell.',
        externalSetup: 'Ihr System einrichten',
        up: 'Nach oben',
        down: 'Nach unten',
        defaultLast: 'Danach: die Standardabteilung',
        numberRules: 'Nummern',
        tagRules: 'Tags',
        addRule: 'Regel hinzufügen',
        none: '—',
        threshold: 'Ora-Sicherheit',
        thresholdHint: 'Darunter entscheidet die nächste Methode.',
        saved: 'Weiterleitung gespeichert.',
        noRules: 'Noch keine Regeln: Dieser Schritt ordnet nichts zu.',
    },
    classifier: {
        title: 'Ihr eigenes System',
        description:
            'Lassen Sie Ihren eigenen Dienst die Abteilung wählen. Beispiel: Ein Kunde schreibt zur Bestellung 10482, Ihr Dienst findet sie in Ihrem ERP als retourniert, und das Gespräch geht an die Abteilung Retouren.',
        setup: 'Einrichtung',
        progress: '{done} von {total} Schritten erledigt',
        stepDone: 'Erledigt',
        stepOpen: 'Offen',
        paused: 'Ihr Dienst ist {count}-mal hintereinander fehlgeschlagen. Die Weiterleitung überspringt ihn bis {time}.',
        steps: {
            write: 'Dienst schreiben',
            address: 'Adresse eintragen',
            secret: 'Schlüssel erstellen',
            webhook: 'Webhook und API-Schlüssel verbinden',
            test: 'Testen',
            route: 'In der Weiterleitung einschalten',
        },
        mode: 'Wann antwortet Ihr Dienst?',
        modes: {
            direct: 'Sofort',
            webhook: 'Später, über die API',
        },
        modeHints: {
            direct: 'Messora fragt Ihren Dienst und wartet höchstens 5 Sekunden auf die Antwort. Der einfachste Weg: passend, wenn Ihr System sofort antworten kann.',
            webhook:
                'Messora sendet ein Webhook-Ereignis, und Ihr Dienst schickt die Antwort innerhalb von 10 bis 300 Sekunden an die API. Passend, wenn die Abfrage länger dauert.',
        },
        webhookUnavailable:
            'Erfordert die Erweiterungen Webhooks und Public API.',
        request: 'Was Messora sendet',
        requestHint: {
            direct: 'Eine POST-Anfrage an Ihre Adresse für jedes neue Gespräch, das diesen Schritt der Weiterleitung erreicht.',
            webhook:
                'Das Ereignis {event} an Ihren Webhook für jedes neue Gespräch, das diesen Schritt der Weiterleitung erreicht.',
        },
        sendPhone: 'Telefonnummer senden',
        sendFields: 'Zu sendende Kontaktfelder',
        sendFieldsHint:
            'Feldschlüssel, durch Kommas getrennt. Das Beispiel unten folgt Ihren Einstellungen.',
        savedWithAddress:
            'Diese Einstellungen werden zusammen mit der Adresse in Schritt 2 gespeichert.',
        exampleRequest: 'Beispielanfrage',
        exampleEvent: 'Beispielereignis',
        fields: {
            messages:
                'Bis zu {count} Nachrichten des Kunden, die älteste zuerst. media_type ist bei Dateien ausgefüllt.',
            conversation:
                'Die angeschriebene Nummer, ob das Gespräch wieder geöffnet wurde und wann es zuletzt geschlossen wurde.',
            contact:
                'Der Kunde: Name, Tags, Sprache, Telefonnummer und die gewählten Felder. Ein Feld, das der Kontakt nicht hat, fehlt.',
            previous:
                'Bis zu {count} frühere Abteilungen des Gesprächs, die letzte zuerst.',
            departments:
                'Ihre aktiven Abteilungen. Ihre Antwort nennt eine davon.',
            before: 'Antworten Sie vor diesem Zeitpunkt.',
        },
        signature:
            'Jede Anfrage trägt den Header {header}: die Zeit (t) und einen HMAC-SHA256 (v1) über Zeit, Punkt und unveränderten Body, erzeugt mit Ihrem Schlüssel. Die Beispiele prüfen ihn und lehnen Anfragen ab, die älter als 5 Minuten sind.',
        reply: 'Was Sie antworten',
        replyHint: {
            direct: 'Status 200 mit diesem JSON, höchstens {size} KB.',
            webhook:
                'Senden Sie dieses JSON mit Ihrem API-Schlüssel an die API. Die ID des Gesprächs steht im Ereignis.',
        },
        exampleAnswer: 'Beispielantwort',
        answerFields: {
            department: 'Code oder ID einer aktiven Abteilung.',
            assignee:
                'Optional. E-Mail-Adresse oder ID eines Mitglieds dieser Abteilung; andere Personen werden ignoriert.',
            note: 'Optional. Eine Begründung mit bis zu {count} Zeichen, die im Protokoll der Weiterleitung bleibt.',
        },
        code: 'Beispieldienst',
        codeHint:
            'Vollständig und sofort lauffähig. Er sucht die Bestellnummer in Beispieldaten; ersetzen Sie diesen Teil durch Ihre eigene Abfrage.',
        codeWebhook:
            'Er beantwortet auch den Test auf dieser Seite, der die Adresse direkt fragt.',
        language: 'Programmiersprache',
        start: 'Starten',
        curlRequest: 'Ihren Dienst mit curl ausprobieren',
        curlAnswer: 'Die Antwort mit curl senden',
        address: 'Adresse',
        addressHint: {
            direct: 'Eine öffentliche HTTPS-Adresse. Umleitungen werden nicht verfolgt.',
            webhook:
                'Eine öffentliche HTTPS-Adresse, dieselbe wie in Ihrem Webhook. In dieser Variante fragt nur der Test auf dieser Seite sie direkt; ohne Adresse überspringt die Weiterleitung den Schritt.',
        },
        timeout: 'Längste Wartezeit auf die Antwort',
        seconds: '{n} s',
        wait: 'Längste Wartezeit auf die Antwort (Sekunden)',
        failures: 'Wenn etwas schiefgeht',
        failureRules: {
            next: 'Keine rechtzeitige Antwort, ein Fehlerstatus, ungültiges JSON oder eine unbekannte Abteilung: Das Gespräch geht mit dem nächsten Schritt der Weiterleitung weiter. Messora fragt nicht noch einmal.',
            fallback:
                'Findet kein Schritt eine Abteilung, übernimmt die Standardabteilung das Gespräch.',
            pause: 'Nach {count} Fehlern hintereinander überspringt die Weiterleitung Ihren Dienst {minutes} Minuten lang und benachrichtigt alle, die Abteilungen verwalten. Eine unbekannte Abteilung zählt nicht als Fehler.',
            late: 'Keine rechtzeitige Antwort: Das Gespräch geht mit dem nächsten Schritt der Weiterleitung weiter. Eine spätere Antwort erhält Status 409 und ändert nichts.',
            unknown:
                'Unbekannte Abteilung: Die API antwortet mit Status 422. Das Gespräch wartet weiter, Sie können die Antwort also korrigieren.',
            reply: 'Automatisierungen und die Ora-Antwort warten höchstens {seconds} Sekunden auf die Abteilung.',
        },
        secret: 'Signaturschlüssel',
        secretHint:
            'Damit prüft Ihr Dienst, dass eine Anfrage wirklich von Messora kommt.',
        secretNew:
            'Kopieren Sie den Schlüssel jetzt, er wird nicht erneut angezeigt. In den Beispielen heißt er MESSORA_SECRET.',
        create: 'Schlüssel erstellen',
        rotate: 'Schlüssel erneuern',
        rotateHint:
            'Der alte Schlüssel gilt noch {hours} Stunden: Bis dahin trägt jede Anfrage eine Signatur für beide.',
        webhookHint:
            'Das Ereignis erreicht Ihren Dienst über einen Webhook; für die Antwort brauchen Sie einen API-Schlüssel.',
        endpoint: 'Webhook für das Ereignis {event}',
        endpointHint:
            'Verwenden Sie dieselbe Adresse. Der Webhook hat einen eigenen Schlüssel, in den Beispielen MESSORA_WEBHOOK_SECRET.',
        openWebhooks: 'Webhooks öffnen',
        key: 'API-Schlüssel mit der Berechtigung {scope}',
        keyHint: 'In den Beispielen heißt er MESSORA_API_KEY.',
        openKeys: 'API-Schlüssel öffnen',
        testHint:
            'Sendet eine Anfrage mit einem Testkontakt an die gespeicherte Adresse. Kein Gespräch ändert sich, und ein fehlgeschlagener Test pausiert Ihren Dienst nicht.',
        testWebhook:
            'Der Test fragt die Adresse direkt und liest die Antwort aus der Rückmeldung. Das Ereignis sendet er nicht.',
        testDirty:
            'Sie haben nicht gespeicherte Änderungen. Der Test verwendet die gespeicherten Einstellungen.',
        testNeeds:
            'Tragen Sie zuerst die Adresse ein und erstellen Sie den Schlüssel.',
        samples: 'Beispielnachrichten',
        sampleTexts: {
            returned: 'Ich möchte die Bestellung 10482 zurückgeben',
            shipped: 'Wo ist meine Bestellung 10517?',
            other: 'Hallo, wann haben Sie geöffnet?',
        },
        sample: 'Nachricht',
        run: 'Test starten',
        testOk: 'Es funktioniert: Das Gespräch ginge an {name}.',
        testFailed: 'Keine Abteilung gewählt',
        duration: '{ms} ms',
        status: 'HTTP {status}',
        sent: 'Gesendete Anfrage',
        received: 'Erhaltene Antwort',
        outcomes: {
            ok: 'Abteilung gewählt',
            timeout: 'Keine rechtzeitige Antwort',
            http_error: 'Fehler oder keine Verbindung',
            invalid_json: 'Ungültiges JSON',
            unknown_department: 'Unbekannte Abteilung',
            breaker_open: 'Übersprungen, Dienst pausiert',
            late: 'Antwort kam zu spät',
            not_member: 'Person nicht in der Abteilung',
        },
        fixes: {
            timeout:
                'Ihr Dienst hat nicht innerhalb von {seconds} Sekunden geantwortet. Machen Sie ihn schneller, erlauben Sie in Schritt 2 mehr Zeit oder lassen Sie ihn später über die API antworten.',
            connection:
                'Messora konnte die Adresse nicht erreichen. Prüfen Sie, ob der Dienst läuft, die Adresse öffentlich und das HTTPS-Zertifikat gültig ist.',
            redirect:
                'Die Adresse antwortete mit einer Umleitung ({status}). Tragen Sie die endgültige Adresse ein.',
            signature:
                'Ihr Dienst hat die Anfrage abgelehnt ({status}). Prüfen Sie, ob er den aktuellen Schlüssel verwendet und die Signatur über den unveränderten Body prüft, bevor das JSON gelesen wird.',
            path: 'Die Adresse antwortete mit {status}. Prüfen Sie den Pfad und ob sie POST annimmt.',
            status: 'Ihr Dienst antwortete mit {status}. Sehen Sie in sein Fehlerprotokoll.',
            size: 'Die Antwort ist größer als {size} KB. Senden Sie nur das JSON aus Schritt 1.',
            json: 'Die Antwort ist kein JSON-Objekt wie in Schritt 1.',
            unknown:
                'Keine aktive Abteilung hat den Code „{code}“. Verwenden Sie einen von diesen: {codes}',
            empty: 'Die Antwort nennt keine Abteilung. Verwenden Sie einen von diesen Codes: {codes}',
        },
        routeOn: 'Die Weiterleitung fragt Ihren Dienst in Schritt {n}.',
        routeOff:
            'Die Weiterleitung fragt Ihren Dienst noch nicht. Schalten Sie dort den Schritt „{step}“ ein und wählen Sie seinen Platz in der Reihenfolge.',
        openRouting: 'Weiterleitung öffnen',
        calls: 'Letzte Aufrufe',
        callsHint: 'Die letzten 20 Aufrufe. Aufrufe werden 30 Tage aufbewahrt.',
        noCalls: 'Noch keine Aufrufe',
        noCallsHint: 'Tests und die Aufrufe echter Gespräche erscheinen hier.',
        way: 'Antwortweg',
        testCall: 'Test',
        time: 'Zeit',
        result: 'Ergebnis',
        durationHead: 'Dauer',
        codes: 'Abteilungscodes',
        codesHint: 'Ihr Dienst antwortet mit einem davon.',
        copyCode: 'Code {code} kopieren',
        saved: 'Einstellungen gespeichert.',
    },
    inbox: {
        all: 'Alle meine Abteilungen',
        pool: 'Wartend: {count}',
        routing: 'Wird weitergeleitet…',
        readOnly: 'Nur lesen',
        take: 'Übernehmen',
        taken: 'Das Gespräch gehört jetzt Ihnen.',
        reasons: {
            sticky: 'Zurück in seine letzte Abteilung',
            number: 'Nach der angeschriebenen Nummer',
            tag: 'Nach einem Kontakt-Tag',
            ai: 'Per Ora',
            external: 'Durch Ihr eigenes System',
            default: 'Standardabteilung',
            manual: 'Von Hand zugeordnet',
            transfer: 'Übergeben',
            campaign: 'Antwort auf eine Kampagne',
            archive: 'Aus einer archivierten Abteilung verschoben',
        },
    },
    transfer: {
        title: 'Übergeben',
        department: 'Abteilung',
        person: 'Person',
        anyone: 'Jemand aus der Abteilung',
        note: 'Notiz für die Abteilung',
        submit: 'Übergeben',
        done: 'An {name} übergeben.',
        hint: 'Wählen Sie, wer mit {name} weitermacht.',
        noTarget: 'Es gibt keine andere Abteilung.',
    },
    status: {
        teamHint:
            'Ihr Team sieht ihn. Wenn Sie zurückkommen, sind Sie wieder verfügbar; eine gewählte Pause oder „Beschäftigt“ bleibt.',
        title: 'Mein Status',
        available: 'Verfügbar',
        busy: 'Beschäftigt',
        break: 'In der Pause',
        offline: 'Offline',
        backAt: 'Zurück um',
        breakFor: 'Wann sind Sie zurück?',
        minutes: '{minutes} Min.',
        until: 'Zurück um {time}',
        saved: 'Status aktualisiert.',
        hint: 'Neue Unterhaltungen werden Ihnen nur automatisch zugewiesen, solange Sie verfügbar sind.',
    },
    wizard: {
        steps: {
            ai: 'Ora-Antwort',
            departments: 'Abteilungen',
            members: 'Mitglieder',
            default: 'Standard',
            routing: 'Weiterleitung',
            review: 'Prüfen',
        },
        aiTitle: 'Soll Ora in den Abteilungen antworten?',
        aiOn: 'Ja, mit dem Ora-Profil jeder Abteilung',
        aiOff: 'Nein, nur Menschen antworten',
        aiNeedsAccess: 'Ora ist für Ihr Unternehmen noch nicht verfügbar.',
        aiSettings: 'Ora-Einstellungen',
        departmentsTitle: 'Welche Abteilungen haben Sie?',
        add: 'Abteilung hinzufügen',
        remove: 'Entfernen',
        membersTitle: 'Wer arbeitet in welcher Abteilung?',
        needsLead: 'Jede Abteilung braucht eine Leitung.',
        defaultTitle: 'Wohin gehen Gespräche, wenn keine Regel passt?',
        routingTitle: 'Wie sollen neue Gespräche ihre Abteilung finden?',
        reviewTitle: 'Fertig',
        reviewHint:
            'Beim Abschließen werden offene Gespräche ohne Abteilung nach Ihren Nummern- und Tag-Regeln zugeordnet, der Rest der Standardabteilung. Geschlossene Gespräche bleiben unverändert.',
        back: 'Zurück',
        next: 'Weiter',
        finish: 'Abschließen und offene Gespräche zuordnen',
        placing: 'Offene Gespräche werden zugeordnet…',
        placed: '{placed} Gespräche zugeordnet.',
        byReason:
            'Nach Nummer: {number} · nach Tag: {tag} · Standard: {default}',
        pending: '{pending} werden im Hintergrund noch zugeordnet.',
        done: 'Abteilungen sind aktiv.',
        openDepartments: 'Abteilungen öffnen',
        notInIt: 'Nicht dabei',
        missing: {
            departments:
                'Geben Sie jeder Abteilung einen Namen und einen Code mit mindestens zwei Zeichen oder entfernen Sie die leere.',
            members:
                'Wählen Sie für jede Abteilung eine Leitung, um fortzufahren.',
            default: 'Wählen Sie die Standardabteilung, um fortzufahren.',
        },
    },
    newHint: 'Die Mitglieder fügen Sie im nächsten Schritt hinzu.',
    noDepartmentsHint:
        'Erstellen Sie die erste und fügen Sie die Personen hinzu, die dort antworten.',
    noArchived: 'Keine archivierten Abteilungen.',
    tabs: 'Abteilungsseiten',
    tabSettings: 'Einstellungen',
    settingsHint: 'Regeln, die für alle Abteilungen gelten.',
    setupDone:
        'Die Einrichtung ist abgeschlossen. Sie können sie jederzeit erneut durchgehen.',
    assignmentShort: {
        pool: 'Gemeinsamer Pool',
        round_robin: 'Reihum',
        least_busy: 'Am wenigsten ausgelastet',
    },
    assignmentHint: {
        pool: 'Gespräche warten, bis Mitglieder sie übernehmen.',
        round_robin:
            'Jede Unterhaltung geht an das nächste verfügbare Mitglied. „Verfügbar“ stellt jede Person im Profilmenü ein; ist niemand verfügbar, warten Unterhaltungen im gemeinsamen Pool.',
        least_busy:
            'Geht an das verfügbare Mitglied mit den wenigsten offenen Unterhaltungen. „Verfügbar“ stellt jede Person im Profilmenü ein; ist niemand verfügbar, warten Unterhaltungen im gemeinsamen Pool.',
    },
    noMembers: 'Noch keine Mitglieder',
    noMembersHint:
        'Ohne Mitglieder sieht niemand die Gespräche, die hier ankommen.',
    memberAdded: '{name} hinzugefügt.',
    memberRemoved: '{name} entfernt.',
    removeConfirm: '{name} aus der Abteilung entfernen?',
    removeConfirmHint:
        'Die Person sieht die Gespräche der Abteilung nicht mehr. Sie können sie später wieder hinzufügen.',
    removeNamed: '{name} entfernen',
    roleOf: 'Rolle von {name}',
    openCount: '{count} offen',
    searchPeople: 'Personen suchen',
    everyoneIn: 'Alle in Ihrem Unternehmen sind bereits Mitglied.',
    everyoneInHint:
        'Laden Sie zuerst jemanden in das Unternehmen ein. Die Person erscheint hier, sobald sie annimmt.',
    everyoneInAsk:
        'Bitten Sie einen Inhaber oder Admin, jemanden in das Unternehmen einzuladen.',
    inviteTeam: 'Benutzer öffnen',
    facts: {
        title: 'Auf einen Blick',
        available: 'Jetzt verfügbar',
        availableOf: '{available} von {total} Mitgliedern',
        open: 'Offene Gespräche bei Mitgliedern',
        noLimit: 'Kein Limit',
        always: 'Rund um die Uhr',
        change: 'Einstellungen ändern',
    },
};
export default departments;

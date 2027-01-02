import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Vorlagen',
    description:
        'Von Meta genehmigte Nachrichtenvorlagen können außerhalb des 24-Stunden-Fensters und in Kampagnen gesendet werden.',
    loading: 'Wird geladen',
    syncFromMeta: 'Mit Meta synchronisieren',
    synced: 'Synchronisiert: 1 Vorlage.|Synchronisiert: {count} Vorlagen.',
    statuses: {
        APPROVED: 'Genehmigt',
        PENDING: 'Ausstehend',
        REJECTED: 'Abgelehnt',
        PAUSED: 'Pausiert',
        DISABLED: 'Deaktiviert',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utility',
        AUTHENTICATION: 'Authentifizierung',
    },
    defaults: {
        title: 'Neue Vorlagen',
        description:
            'Der Vorlagen-Builder setzt diese Werte für jede neue Vorlage ein; dort können sie weiterhin geändert werden. Bestehende Vorlagen sind nicht betroffen.',
        language: 'Sprache',
        category: 'Kategorie',
        categoryHint:
            'Authentifizierungsvorlagen haben im Builder einen eigenen Typ.',
        footer: 'Fußzeile (optional)',
        footerHint:
            'Eine Zeile unter der Nachricht, höchstens 60 Zeichen, keine Variablen. Leer lassen für keine.',
        footerPlaceholder: 'Antworten Sie STOP, um sich abzumelden',
        saved: 'Vorlagen-Standards gespeichert.',
        openBuilder: 'Vorlage erstellen',
    },
    filters: {
        account: 'Konto',
        allAccounts: 'Alle Konten',
        status: 'Status',
        allStatuses: 'Alle Status',
        clear: 'Filter zurücksetzen',
    },
    rejections: {
        ABUSIVE_CONTENT:
            'der Inhalt wurde als missbräuchlich oder irreführend eingestuft',
        INCORRECT_CATEGORY: 'die Kategorie passt nicht zum Inhalt',
        INVALID_FORMAT:
            'das Format verstößt gegen eine Regel. Häufige Ursachen: Der Text beginnt oder endet mit einer Variablen, zwei Variablen stehen direkt nebeneinander, ein kurzer Text enthält zu viele Variablen oder die Variablen sind nicht der Reihe nach nummeriert',
        PROMOTIONAL:
            'der Inhalt ist werblich; verwenden Sie die Kategorie Marketing',
        SCAM: 'der Inhalt wirkt betrügerisch',
        TAG_CONTENT_MISMATCH: 'Sprache oder Kategorie passen nicht zum Inhalt',
    },
    list: {
        search: 'Vorlagen suchen',
        category: 'Kategorie',
        allCategories: 'Alle Kategorien',
        language: 'Sprache',
        allLanguages: 'Alle Sprachen',
        headerType: 'Kopfzeile',
        allHeaders: 'Beliebige Kopfzeile',
        mediaHeader: 'Bild, Video oder Dokument',
        count: '1 Vorlage|{count} Vorlagen',
        useInCampaign: 'In einer Kampagne verwenden',
        details: 'Details',
        status: 'Status',
        parameterFormat: 'Variablen',
        qualityLabel: 'Qualität',
        syncedLabel: 'Synchronisiert',
        variables: 'Variablen und Beispiele',
        label: 'Vorlagen',
        emptyFiltered: 'Keine Vorlagen entsprechen diesen Filtern',
        empty: 'Noch keine Vorlagen',
        emptyFilteredHint:
            'Versuchen Sie ein anderes Konto oder einen anderen Status.',
        emptyHint:
            'Erstellen Sie hier eine Vorlage oder synchronisieren Sie das Konto, um die im Meta Business Suite erstellten zu importieren.',
        emptyNoAccounts:
            'Vorlagen erscheinen, sobald unter Kanäle ein WhatsApp-Konto verbunden ist.',
        positional: 'nummeriert',
        named: 'benannt',
        rejected: 'Abgelehnt: {reason}',
        synced: 'Synchronisiert {time}',
        quality: ' · Qualität {score}',
        qualities: {
            HIGH: 'hoch',
            MEDIUM: 'mittel',
            LOW: 'niedrig',
            GREEN: 'grün',
            YELLOW: 'gelb',
            RED: 'rot',
        },
        copy: 'Korrigieren und neu einreichen',
        startFrom: 'Als Ausgangspunkt verwenden',
    },
    delete: {
        label: '{name} ({language}) löschen',
        title: '{name} ({language}) löschen?',
        description:
            'Diese Sprachversion wird auch bei Meta gelöscht. Kampagnen, die sie verwenden, können nicht mehr starten, und Meta erlaubt die Wiederverwendung des Namens erst nach 30 Tagen.',
        done: 'Vorlage gelöscht.',
    },
    preview: {
        title: 'Vorschau',
        header: 'Kopfzeile: {format}',
        formats: {
            IMAGE: 'Bild',
            VIDEO: 'Video',
            DOCUMENT: 'Dokument',
            LOCATION: 'Standort',
        },
        noBody: 'Kein Nachrichtentext',
        copyCode: 'Code kopieren',
        autofill: 'Automatisch ausfüllen',
        callNow: 'Jetzt anrufen',
        seeAll: 'Alle Optionen ansehen',
        otpBody: 'ist Ihr Bestätigungscode.',
        otpSecurity: 'Geben Sie diesen Code zu Ihrer Sicherheit nicht weiter.',
        otpExpiry: 'Dieser Code läuft in {minutes} Minuten ab.',
        offerHeading: 'Zeitlich begrenztes Angebot',
        offerEndsIn: 'Angebot endet in {time}',
        offerEndsSample: 'Angebot endet in … (beim Senden festgelegt)',
        offerEnded: 'Angebot beendet',
        daysHours: '{days} T {hours} Std.',
        hoursMinutes: '{hours} Std. {minutes} Min.',
        minutes: '{minutes} Min.',
        buttonTypes: {
            QUICK_REPLY: 'quick_reply',
            URL: 'url',
            PHONE_NUMBER: 'phone_number',
            COPY_CODE: 'copy_code',
            OTP: 'otp',
        },
    },
    create: {
        headerKinds: {
            NONE: 'Keine',
            TEXT: 'Text',
            IMAGE: 'Bild',
            VIDEO: 'Video',
            DOCUMENT: 'Dokument',
        },
        sampleHint:
            'Eine Beispieldatei für die Prüfung durch Meta (JPEG/PNG, MP4 oder PDF).',
        sampleUploaded: 'Beispiel hochgeladen: {name}',
        open: 'Neue Vorlage',
        title: 'Neue Vorlage',
        description:
            'Wird Meta zur Prüfung vorgelegt; sie kann gesendet werden, sobald sie genehmigt ist.',
        account: 'Konto',
        chooseAccount: 'Konto wählen',
        name: 'Name',
        nameHint:
            'Kleinbuchstaben (a–z), Ziffern und Unterstriche; andere Buchstaben werden beim Tippen umgewandelt.',
        namePlaceholder: 'order_update',
        language: 'Sprache',
        category: 'Kategorie',
        variables: 'Variablen',
        numbered: 'Nummeriert: {example}',
        namedFormat: 'Benannt: {example}',
        header: 'Kopfzeilentext (optional)',
        body: 'Nachrichtentext',
        bodyPlaceholderNamed:
            'Hallo {{first_name}}, Ihre Bestellung {{order_id}} wurde versandt.',
        bodyPlaceholderPositional:
            'Hallo {{1}}, Ihre Bestellung {{2}} wurde versandt.',
        bodyHintNamed: 'Fügen Sie Variablen als {{name}} ein.',
        bodyHintPositional:
            'Fügen Sie Variablen der Reihe nach als {{1}}, {{2}} … ein.',
        examples: 'Beispielwerte',
        examplesHint:
            'Meta prüft die Vorlage mit diesen Werten. Was der Kunde erhält, wählen Sie beim Senden.',
        exampleHeader: 'Kopfzeile {variable}',
        exampleBody: 'Nachrichtentext {variable}',
        footer: 'Fußzeile (optional)',
        footerPlaceholder: 'Antworten Sie STOP, um sich abzumelden',
        buttons: 'Buttons (optional)',
        buttonType: 'Typ von Button {n}',
        buttonTypes: {
            QUICK_REPLY: 'Schnellantwort',
            URL: 'Website',
            PHONE_NUMBER: 'Anrufen',
        },
        buttonText: 'Text von Button {n}',
        buttonTextPlaceholder: 'Button-Text',
        removeButton: 'Button {n} entfernen',
        buttonAddress: 'Adresse von Button {n}',
        buttonPhone: 'Telefonnummer von Button {n}',
        buttonExample: 'Beispieladresse von Button {n}',
        addButton: 'Button hinzufügen',
        submit: 'Zur Prüfung einreichen',
        submitted: 'Vorlage zur Prüfung eingereicht.',
    },
    builder: {
        description:
            'Erstellen Sie die Vorlage Schritt für Schritt; die Vorschau zeigt sie so, wie WhatsApp sie anzeigt. Die Limits von Meta werden während der Eingabe geprüft.',
        fix: 'Einige Felder erfordern Ihre Aufmerksamkeit.',
        departmentsHint: 'Welche Abteilungen dürfen diese Vorlage nutzen?',
        departmentsNone:
            'Ohne Auswahl sehen nur Inhaber und Administratoren die Vorlage.',
        departmentsLater:
            'Die Abteilungen wurden nicht gespeichert: Öffnen Sie die Vorlage und wählen Sie sie dort.',
        basics: 'Typ, Kategorie und Sprache',
        basicsHint:
            'Der Typ bestimmt, welche Komponenten und Buttons verfügbar sind.',
        kind: 'Vorlagentyp',
        kinds: {
            standard: 'Standard',
            carousel: 'Karussell',
            lto: 'Zeitlich begrenztes Angebot',
            authentication: 'Einmalpasswort',
        },
        kindHints: {
            standard:
                'Kopfzeile, Nachrichtentext, Fußzeile und bis zu 10 Buttons.',
            carousel: 'Marketing: eine Nachricht und 2–10 wischbare Karten.',
            lto: 'Marketing: Countdown bis zum Angebotsende und ein Gutschein.',
            authentication:
                'Bestätigungscodes mit einem Kopier- oder Autofill-Button.',
        },
        marketingOnly: 'Dieser Typ ist nur für Marketing-Vorlagen.',
        authOnly: 'Einmalpasswort-Vorlagen sind Authentifizierungsvorlagen.',
        header: 'Kopfzeile',
        headerHint:
            'Optional: Text, Bild, Video, Dokument oder eine Standortkarte.',
        ltoHeaderHint:
            'Optional: ein Bild oder ein Video (keine Text-Kopfzeile).',
        headerKinds: {
            NONE: 'Keine',
            TEXT: 'Text',
            IMAGE: 'Bild',
            VIDEO: 'Video',
            DOCUMENT: 'Dokument',
            LOCATION: 'Standort',
        },
        headerText: 'Kopfzeilentext',
        headerTextHint: 'Bis zu 60 Zeichen und eine Variable.',
        sample: 'Beispieldatei',
        locationHint:
            'Der Ort wird beim Senden gewählt (Breitengrad, Längengrad, Name, Adresse); WhatsApp zeigt ihn als Karte an.',
        body: 'Nachrichtentext',
        addVariable: 'Variable hinzufügen',
        ltoText: 'Angebotstext',
        ltoTextHint: 'Wird über dem Countdown angezeigt, bis zu 16 Zeichen.',
        ltoTextPlaceholder: 'Angebot endet bald!',
        ltoExpiration: 'Countdown anzeigen',
        footer: 'Fußzeile',
        footerHint:
            'Optionaler kleiner Text unter der Nachricht, ohne Variablen.',
        buttons: 'Buttons',
        buttonsHint:
            '{count} von {max}. Nur die Typen, die diese Kategorie erlaubt, werden angeboten.',
        buttonTypes: {
            QUICK_REPLY: 'Schnellantwort',
            URL: 'Website',
            PHONE_NUMBER: 'Nummer anrufen',
            COPY_CODE: 'Code kopieren',
            VOICE_CALL: 'WhatsApp-Anruf',
            FLOW: 'Flow',
        },
        buttonN: 'Button {n} · {type}',
        valueLabels: {
            URL: 'Adresse',
            PHONE_NUMBER: 'Telefonnummer',
            COPY_CODE: 'Beispielcode',
            FLOW: 'Flow-ID oder -Name',
        },
        urlHint:
            'Höchstens eine Variable, ganz am Ende: https://shop.example/{{1}}',
        flowHint:
            'Ein vorhandener, veröffentlichter Flow; Zahlen werden als Flow-ID verwendet.',
        flowAction: 'Beim Antippen',
        flowActions: {
            navigate: 'Bildschirm öffnen',
            data_exchange: 'Datenaustausch',
        },
        quickReplyGroup:
            'Schnellantworten bleiben zusammen, vor oder nach den anderen Buttons.',
        ltoButtons: 'Gutschein und Link',
        ltoButtonsHint:
            'Ein zeitlich begrenztes Angebot hat einen optionalen Button zum Kopieren des Codes und einen Website-Button.',
        couponExample: 'Beispielgutschein',
        couponHint:
            'Der echte Code wird beim Senden festgelegt (ein Angebot füllt ihn aus), bis zu 15 Zeichen.',
        urlText: 'Button-Text',
        url: 'Adresse',
        urlExample: 'Vollständige Beispieladresse',
        ltoNote:
            'Die Endzeit ist nicht Teil der Vorlage: Sie wird mit jeder Nachricht gesendet (ein verknüpftes Angebot füllt sie aus). WhatsApp Web und Desktop zeigen das Angebot nicht an.',
        cards: 'Karten',
        cardsHint:
            '{count} von {max} Karten (mindestens 2). Jede Karte hat dieselbe Struktur.',
        cardHeader: 'Kartenmedien',
        cardBody: 'Karten haben Text',
        cardBodyText: 'Kartentext',
        cardButtons: 'Karten-Buttons (bis zu 2)',
        identical:
            'Meta verlangt identische Karten: Die Struktur gilt für alle, Texte und Adressen können sich unterscheiden.',
        removeCard: 'Karte {n} entfernen',
        addCard: 'Karte hinzufügen',
        urlSuffixExample: 'Beispiel für die Variable',
        otp: 'Einmalpasswort',
        otpHint:
            'Meta schreibt die Nachricht („<code> ist Ihr Bestätigungscode.“) in der Sprache der Vorlage; Sie wählen den Button.',
        otpType: 'Button',
        otpTypes: {
            COPY_CODE: 'Code kopieren',
            ONE_TAP: 'Autofill mit einem Tippen',
            ZERO_TAP: 'Ohne Tippen',
        },
        otpTypeHints: {
            COPY_CODE: 'Funktioniert überall: Der Nutzer kopiert den Code.',
            ONE_TAP:
                'Android: Füllt den Code in Ihre App ein; andere Geräte erhalten einen Kopier-Button.',
            ZERO_TAP:
                'Android: Der Code erreicht Ihre App ohne Tippen; erfordert Ihre App und die Bedingungen von Meta.',
        },
        otpSecurity: 'Sicherheitsempfehlung hinzufügen',
        otpExpiry: 'Code läuft ab nach (Minuten)',
        otpExpiryHint: '1–90; wird unter der Nachricht angezeigt.',
        otpButtonText: 'Text des Kopier-Buttons (optional)',
        otpAutofill: 'Text des Autofill-Buttons (optional)',
        otpPackage: 'Android-Paketname',
        otpHash: 'Signatur-Hash der App',
        otpHashHint: '11 Zeichen.',
        otpTerms:
            'Ich akzeptiere die Zero-Tap-Bedingungen von Meta (der Code des Nutzers wird automatisch an die App übermittelt).',
        previewNote: 'Beispielwerte ersetzen die Variablen.',
        ltoPreviewNote:
            'Der Countdown zeigt ein Beispielende; jede Nachricht enthält das echte.',
        copied: 'Dies ist eine Kopie der abgelehnten Vorlage „{name}“. Korrigieren Sie, was Meta beanstandet hat, und reichen Sie sie unter dem neuen Namen ein; die alte Vorlage bleibt unverändert. Beispielbilder, -videos oder -dokumente müssen neu gewählt werden.',
        variableHint:
            'Wofür steht die Variable? Hier erhält sie ein Beispiel für die Prüfung durch Meta; den echten Wert wählen Sie beim Senden der Vorlage.',
        variableKinds: {
            customer_name: 'Name des Kunden',
            order_number: 'Bestellnummer',
            date: 'Datum',
            amount: 'Betrag',
            other: 'Etwas anderes',
        },
        variableSamples: {
            customer_name: 'Anna',
            order_number: '48213',
            date: '25. März',
            amount: '120 €',
        },
    },
    validation: {
        variableStart:
            'Der Text darf nicht mit einer Variablen beginnen, Meta lehnt ihn sonst ab: Schreiben Sie vor {variable} ein paar Wörter, z. B. „Hallo“.',
        variableEnd:
            'Der Text darf nicht mit einer Variablen enden, Meta lehnt ihn sonst ab: Ergänzen Sie nach {variable} ein paar Wörter oder einen Punkt.',
        variablesTogether:
            '{first} und {second} stehen direkt nebeneinander, das kann Meta ablehnen: Schreiben Sie Text dazwischen.',
        tooManyVariables:
            'Der Text ist für {count} Variablen zu kurz; Meta lehnt ihn ab. Schreiben Sie mehr Text oder verwenden Sie weniger Variablen.',
        nameTaken:
            'Eine Vorlage mit diesem Namen und dieser Sprache gibt es schon. Wählen Sie einen anderen Namen.',
        unchanged:
            'Außer dem Namen wurde nichts geändert; Meta würde denselben Text wieder ablehnen. Korrigieren Sie zuerst, was abgelehnt wurde.',
        headerText: 'Geben Sie den Kopfzeilentext ein.',
        headerSample: 'Laden Sie eine Beispieldatei für die Kopfzeile hoch.',
        sampleUploading: 'Warten Sie, bis die Beispieldatei hochgeladen ist.',
        chooseAccount: 'Wählen Sie ein Konto.',
        name: 'Verwenden Sie Kleinbuchstaben (a–z), Ziffern und Unterstriche.',
        language: 'Wählen Sie eine Sprache.',
        bodyRequired: 'Nachrichtentext ist erforderlich.',
        max1024: 'Höchstens 1024 Zeichen.',
        max60: 'Höchstens 60 Zeichen.',
        headerOneVariable: 'Eine Kopfzeile kann eine Variable haben.',
        footerNoVariables: 'Die Fußzeile darf keine Variablen enthalten.',
        exampleRequired: 'Meta benötigt einen Beispielwert.',
        buttonTextRequired: 'Button-Text ist erforderlich.',
        https: 'Eine https://-Adresse.',
        urlVariable: 'Nur ein {{1}}, am Ende der Adresse.',
        urlExample: 'Vollständige Beispieladresse.',
        phone: 'Telefonnummer im internationalen Format.',
        max: 'Höchstens {max} Zeichen.',
        tooManyButtons: 'Höchstens 10 Buttons.',
        quickReplyGroup:
            'Halten Sie Schnellantworten zusammen, vor oder nach den anderen Buttons.',
        couponRequired: 'Geben Sie einen Beispielcode an.',
        flowRequired: 'Benennen Sie den Flow (ID oder Name).',
        ltoText: 'Geben Sie den Angebotstext ein.',
        cardCount: 'Ein Karussell hat 2 bis 10 Karten.',
        cardSample: 'Laden Sie eine Beispieldatei für die Karte hoch.',
        otpExpiry: 'Zwischen 1 und 90 Minuten.',
        package: 'Ein Android-Paketname wie com.example.app.',
        signature: '11 Zeichen: Buchstaben, Ziffern, + / =.',
        zeroTapTerms:
            'Zero-Tap erfordert die Annahme der Bedingungen von Meta.',
        positionalNumbers:
            'Positionelle Variablen sind Zahlen: Verwenden Sie {{1}}, {{2}} … statt {variable}.',
        positionalOrder:
            'Nummerieren Sie Variablen der Reihe nach ohne Lücken: {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Benannte Variablen verwenden Kleinbuchstaben, Ziffern und Unterstriche: {variable} ist nicht erlaubt.',
    },
    fee: {
        label: 'Geschätzte Meta-Gebühr:',
        free: 'derzeit keine',
        unknown: 'unbekannt',
        hint: 'Meta berechnet sie Ihrem WhatsApp-Konto; sie gehört nicht zu Ihrem Messora-Tarif.',
        reasons: {
            no_country:
                'Ohne Telefonnummer lassen sich das Land und damit der Preis nicht bestimmen.',
            no_currency:
                'Meta hat die Währung Ihres WhatsApp-Kontos noch nicht mitgeteilt.',
            no_rate:
                'Für dieses Land und diese Nachrichtenkategorie liegt noch kein Preis vor. Meta kann trotzdem eine Gebühr berechnen.',
        },
    },
    sort: {
        label: 'Sortierung',
        newest: 'Neueste',
        used: 'Zuletzt verwendet',
        name: 'Nach Name',
    },
    picker: {
        title: 'Vorlage wählen',
        description:
            'Suchen, mit den Pfeiltasten bewegen und mit Enter wählen.',
        use: 'Diese Vorlage verwenden',
        chosen: 'Ausgewählt',
        lastUsed: 'Zuletzt verwendet: {date}',
        neverUsed: 'Noch nicht verwendet',
    },
    search: {
        foundIn: 'Auch gefunden in: {parts}',
        parts: {
            moreButtons: 'weiteren Schaltflächen',
            link: 'dem Link einer Schaltfläche',
            phone: 'der Telefonnummer einer Schaltfläche',
            cards: 'den Karten',
        },
    },
    buttonAutomations: {
        title: 'Automatisierungen der Schaltflächen',
        hint: 'Die Automatisierung, die läuft, wenn ein Kunde in einer Kampagnennachricht auf die Schaltfläche tippt. Von selbst startet nichts: Beim Start jeder Kampagne wird gefragt, ob sie laufen sollen.',
        none: 'Keine Automatisierung',
        choose: 'Automatisierung der Schaltfläche „{button}“',
        off: '{name} (aus)',
        remove: 'Zuweisung entfernen',
        saved: 'Automatisierung der Schaltfläche gespeichert.',
        state: {
            inactive:
                'Diese Automatisierung ist aus. Sie läuft beim Tippen erst, wenn sie eingeschaltet ist.',
            deleted:
                '„{name}“ wurde gelöscht. Ein Tippen auf die Schaltfläche startet nichts.',
            button_missing:
                'Die Vorlage hat diese Schaltfläche nicht mehr; die Zuweisung ist unwirksam.',
        },
    },
    tags: {
        label: 'Tags',
        filter: 'Tag',
        all: 'Alle Tags',
        none: 'Noch keine Tags.',
        manage: 'Tags verwalten',
        edit: 'Tags bearbeiten',
        hint: 'Ihre eigenen Kennzeichen für Vorlagen. Sie bleiben in Messora und gehen nie an Meta. Ein Tag gilt für alle Sprachen einer Vorlage.',
        new: 'Neuer Tag',
        editNamed: '{name} bearbeiten',
        deleteNamed: '{name} löschen',
        deleteTitle: 'Tag {name} löschen?',
        deleteText:
            'Er wird von allen Vorlagen entfernt. Die Vorlagen bleiben.',
        used: '1 Vorlage|{count} Vorlagen',
        saved: 'Tag gespeichert.',
        deleted: 'Tag gelöscht.',
        templateSaved: 'Tags der Vorlage gespeichert.',
    },
    detail: {
        fullPage: 'Als ganze Seite öffnen',
        back: 'Alle Vorlagen',
        account: 'WhatsApp-Konto',
        submittedBy: 'Eingereicht von',
        submittedAt: 'Eingereicht am',
        metaUpdated: 'Zuletzt bei Meta geändert',
        since: 'seit {time}',
        statusHints: {
            APPROVED: 'Sie kann gesendet werden.',
            PENDING:
                'Meta prüft sie, das kann bis zu 24 Stunden dauern. Solange kann sie nicht gesendet werden.',
            REJECTED:
                'Meta hat sie abgelehnt, daher kann sie nicht gesendet werden.',
            PAUSED: 'Meta hat sie pausiert, weil zu viele Personen sie gemeldet, blockiert oder ignoriert haben. Bis zum Ende der Pause kann sie nicht gesendet werden.',
            DISABLED:
                'Meta hat sie abgeschaltet. Sie kann nicht mehr gesendet werden.',
        },
        pauses: {
            FIRST_PAUSE: 'Erste Pause: Sie endet von selbst nach 3 Stunden.',
            SECOND_PAUSE:
                'Zweite Pause: Sie endet von selbst nach 6 Stunden. Beim nächsten Mal deaktiviert Meta die Vorlage.',
            RATE_LIMITING_PAUSE:
                'Meta begrenzt vorerst, wie oft sie gesendet werden darf.',
        },
        disableAt: 'Meta deaktiviert sie am {time}.',
        metaSays: 'Meta schreibt: {text}',
        recommends: 'Meta empfiehlt: {text}',
        qualityHints: {
            GREEN: 'Wenige Personen melden oder blockieren sie.',
            YELLOW: 'Einige Personen melden oder blockieren sie. Senden Sie sie seltener und nur an Personen, die sie erwarten.',
            RED: 'Viele Personen melden oder blockieren sie. Meta könnte sie pausieren: Ändern Sie den Text oder senden Sie sie an weniger Personen.',
        },
        qualityReasons: 'Gründe laut Meta: {reasons}',
        categoryChanged:
            'Meta hat die Kategorie von {from} auf {to} geändert. Damit ändert sich der Preis jeder Nachricht.',
        categoryAnnounced:
            'Meta ändert die Kategorie am {time} von {from} auf {to}. Damit ändert sich der Preis jeder Nachricht.',
        categoryAnnouncedSoon:
            'Meta ändert die Kategorie von {from} auf {to}. Damit ändert sich der Preis jeder Nachricht.',
        marketingPrice:
            'Marketing-Nachrichten kosten meist mehr als Service-Nachrichten, und Meta begrenzt, wie viele davon eine Person erhält.',
        figures: 'Zahlen',
        figuresHint:
            'Nachrichten, die im gewählten Zeitraum aus Messora mit dieser Vorlage gesendet wurden.',
        period: 'Zeitraum',
        days: 'Letzter Tag|Letzte {count} Tage',
        custom: 'Zeitraum wählen',
        sent: 'Gesendet',
        delivered: 'Zugestellt',
        read: 'Gelesen',
        replied: 'Beantwortet',
        failed: 'Fehlgeschlagen',
        usage: 'Wo sie verwendet wird',
        campaigns: 'Kampagnen',
        automations: 'Automationen',
        offers: 'Angebote',
        active: 'an',
        inactive: 'aus',
        unused: 'Keine Kampagne, keine Automation und kein Angebot verwendet sie.',
        more: 'und {count} weitere',
        customerMessages:
            'Sie ist auch für Nachrichten an die Kunden Ihrer Kunden eingerichtet.',
        history: 'Verlauf',
        noHistory: 'Noch nichts aufgezeichnet.',
        by: 'von {name}',
        events: {
            submitted: 'Zur Prüfung eingereicht',
            status: 'Status: {from} → {to}',
            statusTo: 'Status: {to}',
            quality: 'Qualität: {from} → {to}',
            qualityTo: 'Qualität: {to}',
            category: 'Kategorie: {from} → {to}',
            announced: 'Kategorieänderung angekündigt: {from} → {to}',
            announcedAt:
                'Kategorieänderung angekündigt: {from} → {to} am {time}',
            edited: 'Bearbeitet',
            editedParts: 'Bearbeitet: {parts}',
            other: 'Geändert',
        },
        parts: {
            header: 'Kopfzeile',
            body: 'Text',
            footer: 'Fußzeile',
            buttons: 'Schaltflächen',
            category: 'Kategorie',
            other: 'andere Teile',
        },
    },
    edit: {
        action: 'Bearbeiten',
        title: 'Vorlage bearbeiten',
        description:
            'Ihre Fassung ersetzt die gesamte Vorlage bei Meta. Name und Sprache lassen sich nicht ändern.',
        left: 'Verbleibende Bearbeitungen: {day} in 24 Stunden, {month} in 30 Tagen.',
        next: 'Die nächste Bearbeitung ist am {time} möglich.',
        blocked: {
            status: 'Nur genehmigte, abgelehnte und pausierte Vorlagen können bearbeitet werden.',
            campaign:
                'Eine geplante, laufende oder pausierte Kampagne verwendet diese Vorlage: {names}. Bearbeiten Sie sie, wenn die Kampagne beendet oder abgebrochen ist.',
            limit: 'Meta erlaubt bei einer genehmigten Vorlage eine Bearbeitung in 24 Stunden und 10 in 30 Tagen.',
        },
        unsupported:
            'Diese Vorlage hat Teile, die Messora nicht bearbeiten kann. Bearbeiten Sie sie im WhatsApp Manager von Meta, sonst gingen sie verloren.',
        review: 'Meta prüft die Vorlage möglicherweise erneut. Bis zur Genehmigung kann sie nicht gesendet werden.',
        usedBy: 'Sie wird hier verwendet: {names}.',
        variablesChanged:
            'Sie haben die Variablen geändert. Prüfen Sie danach alles, was die Vorlage verwendet, sonst schlagen die Nachrichten fehl.',
        categoryLocked:
            'Meta lässt die Kategorie einer genehmigten Vorlage nicht ändern.',
        currentFile: 'aktuelle Datei',
        save: 'Speichern und zur Prüfung senden',
        confirm: 'Diese Änderung an Meta senden?',
        done: 'Die Änderung wurde an Meta gesendet.',
        unchanged: 'Sie haben noch nichts geändert.',
        sendAsNew: 'Als neue Vorlage einreichen',
        carried:
            'Das haben Sie für die Vorlage „{name}“ eingegeben, jetzt unter einem neuen Namen. Prüfen Sie es vor dem Einreichen; die alte Vorlage bleibt unverändert. Die eigenen Beispielbilder, -videos oder -dokumente der Vorlage müssen neu gewählt werden.',
    },
};
export default templates;

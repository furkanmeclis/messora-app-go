import type { Messages } from '../en';

const templates: Messages['templates'] = {
    title: 'Vorlagen',
    search: 'Nach Name oder Sprache suchen',
    new: 'Neue Vorlage',
    filters: 'Filter',
    allStatuses: 'Alle Status',
    allCategories: 'Alle Kategorien',
    allAccounts: 'Alle Konten',
    count: '1 Vorlage|{count} Vorlagen',
    emptyTitle: 'Noch keine Vorlagen',
    emptyBody:
        'Erstellen Sie eine hier oder im Web-Panel; Meta prüft sie zuerst.',
    emptyFiltered: 'Keine Vorlagen entsprechen diesen Filtern.',
    select: 'Wählen Sie eine Vorlage aus, um sie anzusehen.',
    statuses: {
        APPROVED: 'Genehmigt',
        PENDING: 'In Prüfung',
        REJECTED: 'Abgelehnt',
        PAUSED: 'Pausiert',
        DISABLED: 'Deaktiviert',
        DRAFT: 'Entwurf',
    },
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utility',
        AUTHENTICATION: 'Authentication',
    },
    quality: {
        GREEN: 'Hohe Qualität',
        YELLOW: 'Mittlere Qualität',
        RED: 'Niedrige Qualität',
        UNKNOWN: 'Qualität noch nicht bewertet',
    },
    detail: {
        account: 'Konto',
        language: 'Sprache',
        category: 'Kategorie',
        quality: 'Qualität',
        format: 'Variablen',
        preview: 'Vorschau',
        synced: 'Synchronisiert {time}',
        noEdit: 'Meta erlaubt keine Bearbeitung einer eingereichten Vorlage. Erstellen Sie stattdessen eine neue.',
        copy: 'Als Ausgangspunkt verwenden',
        facts: 'Details',
        actions: 'Aktionen',
        metaReason: 'Code von Meta: {code}',
        previewHint:
            'Variablen zeigen die bei Meta hinterlegten Beispielwerte.',
    },
    delete: {
        action: 'Vorlage löschen',
        title: '{name} löschen?',
        body: 'Die Vorlage wird bei Meta in allen Sprachen gelöscht. Kampagnen, die sie verwenden, können sie nicht mehr senden.',
        done: 'Vorlage gelöscht',
    },
    drafts: {
        title: 'Entwürfe',
        open: 'Entwurf öffnen',
        delete: 'Entwurf löschen',
        deleted: 'Entwurf gelöscht',
        saved: 'Entwurf gespeichert',
        save: 'Entwurf speichern',
        unsupported:
            'Dieser Entwurf enthält Teile, die die App nicht bearbeiten kann (Karussell, Angebot, Standort oder Flow). Öffnen Sie ihn im Web-Panel.',
        updated: 'Bearbeitet {time}',
    },
    builder: {
        title: 'Neue Vorlage',
        readOnly:
            'Der Workspace ist schreibgeschützt: Vorlagen können jetzt nicht eingereicht werden.',
        noAccounts: 'Verbinden Sie zuerst im Web-Panel ein WhatsApp-Konto.',
        scope: 'Standardvorlagen. Karussells, befristete Angebote und Authentifizierungsvorlagen werden im Web-Panel erstellt.',
        account: 'WhatsApp-Konto',
        name: 'Name',
        nameHint: 'Nur Ihr Team und Meta sehen ihn.',
        languageHint:
            'Der Text muss in dieser Sprache sein, sonst lehnt Meta ihn ab.',
        format: 'Schreibweise der Variablen',
        positional: 'Nummeriert {{1}}',
        named: 'Benannt {{name}}',
        headerKinds: {
            NONE: 'Keine',
            TEXT: 'Text',
            IMAGE: 'Bild',
            VIDEO: 'Video',
            DOCUMENT: 'Dokument',
        },
        headerText: 'Kopfzeilentext',
        headerFile: 'Beispieldatei',
        headerFileHint:
            'Meta prüft die Vorlage mit dieser Datei. Jeder Versand kann eine andere verwenden.',
        pickFile: 'Aus der Bibliothek wählen',
        changeFile: 'Datei ändern',
        preparingFile: 'Datei wird für Meta vorbereitet…',
        chooseAccountFirst: 'Wählen Sie zuerst das Konto.',
        body: 'Text',
        bodyHint:
            '*fett*, _kursiv_ und ~durchgestrichen~ funktionieren wie in WhatsApp.',
        examples: 'Beispielwerte',
        examplesHint:
            'Meta prüft die Nachricht damit. Verwenden Sie erfundene Werte, keine echten Kundendaten.',
        example: 'Beispiel für {name}',
        footer: 'Fußzeile',
        footerHint:
            'Eine kleine graue Zeile ohne Variablen. Hier passt ein Hinweis zum Abmelden.',
        buttonTypes: {
            QUICK_REPLY: 'Schnellantwort',
            URL: 'Link',
            PHONE_NUMBER: 'Anrufen',
            COPY_CODE: 'Code kopieren',
        },
        buttonText: 'Button-Text',
        url: 'Adresse',
        urlHint: 'https://… ; {{1}} am Ende personalisiert sie.',
        urlExample: 'Beispieladresse',
        phone: 'Telefonnummer',
        code: 'Beispielcode',
        preview: 'Vorschau',
        submit: 'Zur Prüfung einreichen',
        submitShort: 'Einreichen',
        savedAs: 'Gespeichert als {name}',
        submitted:
            'Eingereicht. Meta prüft sie meist innerhalb weniger Minuten.',
        steps: {
            purpose: 'Zweck',
            message: 'Nachricht',
            frame: 'Kopf- und Fußzeile',
            buttons: 'Schaltflächen',
            review: 'Prüfen und einreichen',
        },
        stepHints: {
            purpose:
                'Sagen Sie, wofür die Nachricht ist. Danach prüft Meta sie.',
            message:
                'Schreiben Sie den Text und fügen Sie ein, was sich je Person ändert.',
            frame: 'Optional: ein Blickfang oben und eine kleine Zeile am Ende.',
            buttons: 'Optional: was man mit einem Tipp tun kann.',
            review: 'Ein letzter Blick, bevor Meta prüft.',
        },
        categoryTitle: 'Wofür ist sie?',
        categoryHints: {
            MARKETING: 'Angebote, Neuigkeiten, Einladungen, alles Werbliche',
            UTILITY:
                'Zu etwas, das der Kunde getan hat: Bestellung, Termin, Zahlung',
        },
        categoryRule:
            'Meta prüft die Kategorie. Eine Nachricht, die auch wirbt, ist Marketing, und Meta kann sie ändern.',
        languageTitle: 'Sprache wählen',
        languageOf: 'Sprache der Nachricht',
        bodyPlaceholder: 'Guten Tag, Ihre Bestellung ist unterwegs.',
        personal: 'Persönliches einfügen',
        personalHint:
            'Wird an der Cursorposition eingefügt. Was dort steht, legen Sie beim Senden fest.',
        variables: {
            name: 'Name des Kunden',
            order: 'Bestellnummer',
            date: 'Datum',
            amount: 'Betrag',
            other: 'Etwas anderes',
            nameExample: 'Anna',
            orderExample: '10482',
            dateExample: '12. März',
            amountExample: '49,90 €',
        },
        formatHint: 'Nur wichtig für den Versand über die API.',
        advice: {
            edge: 'Meta lehnt Texte oft ab, die mit einer Variable beginnen oder enden. Setzen Sie ein Wort davor oder dahinter.',
            adjacent:
                'Zwei Variablen stehen direkt nebeneinander. Meta lehnt das oft ab: Setzen Sie Wörter dazwischen.',
            many: 'Viele Variablen für so wenig Text. Meta kann das ablehnen: Schreiben Sie mehr darum herum.',
            shortLink:
                'Verkürzte Links und wa.me-Links werden oft abgelehnt. Verwenden Sie Ihre eigene Adresse.',
        },
        headerTitle: 'Oben',
        headerHints: {
            NONE: 'Nur der Text',
            TEXT: 'Eine fette Zeile über dem Text',
            IMAGE: 'Ein Bild des Produkts oder Angebots',
            VIDEO: 'Ein kurzer Clip, der im Chat läuft',
            DOCUMENT: 'Ein PDF, z. B. Rechnung oder Katalog',
        },
        addButtonTitle: 'Schaltfläche hinzufügen',
        buttonHints: {
            QUICK_REPLY: 'Antwort mit einem Tipp; Sie sehen sie im Chat',
            URL: 'Öffnet eine Seite',
            PHONE_NUMBER: 'Ruft eine Nummer an',
            COPY_CODE: 'Kopiert einen Gutscheincode',
        },
        buttonsRule:
            'Bis zu 10 Schaltflächen: zwei Links, ein Anruf, ein Code. Schnellantworten stehen zusammen.',
        removeThisButton: 'Diese Schaltfläche entfernen',
        noButtons: 'Keine Schaltflächen',
        previewEmpty: 'Ihr Text erscheint hier beim Tippen.',
        check: 'Ist alles da?',
        fixThis: 'Hier fehlt etwas. Tippen Sie, um es zu beheben.',
        afterTitle: 'Meta prüft jede Vorlage',
        afterBody:
            'Das dauert oft Minuten, höchstens einen Tag. Bis dahin kann sie nicht gesendet werden. Lehnt Meta sie ab, sehen Sie den Grund in der Vorlage.',
        notSubmitted: 'Die Vorlage wurde nicht eingereicht',
    },
    validation: {
        headerText: 'Geben Sie den Kopfzeilentext ein.',
        headerSample: 'Wählen Sie eine Beispieldatei für die Kopfzeile.',
        chooseAccount: 'Wählen Sie ein Konto.',
        name: 'Geben Sie einen Namen mit Buchstaben oder Ziffern ein.',
        language: 'Wählen Sie die Sprache.',
        bodyRequired: 'Text ist erforderlich.',
        headerOneVariable: 'Eine Kopfzeile kann eine Variable enthalten.',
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
        positionalNumbers:
            'Positionsvariablen sind Zahlen: Verwenden Sie {{1}}, {{2}} … statt {variable}.',
        positionalOrder:
            'Nummerieren Sie Variablen der Reihe nach ohne Lücken: {{1}}, {{2}}, {{3}} …',
        namedChars:
            'Benannte Variablen verwenden Kleinbuchstaben, Ziffern und Unterstriche: {variable} ist nicht erlaubt.',
    },
    allLanguages: 'Alle Sprachen',
    card: {
        offer: 'Zeitlich begrenztes Angebot',
        carousel: '{count} Karte|{count} Karten',
    },
    picker: {
        title: 'Vorlage wählen',
        searchPlaceholder: 'Name, Text oder Sprache',
        recent: 'Zuletzt verwendet',
        all: 'Alle Vorlagen',
        more: '{count} weitere anzeigen',
        use: 'Diese Vorlage verwenden',
        change: 'Andere Vorlage wählen',
        emptyBody:
            'Nur von Meta genehmigte Vorlagen können gesendet werden. Erstellen Sie eine unter „Vorlagen“.',
        pending:
            'Meta prüft sie noch. Nach der Genehmigung kann sie gesendet werden.',
        notApproved: 'Meta erlaubt den Versand derzeit nicht.',
    },
    rejections: {
        ABUSIVE_CONTENT:
            'Meta hält den Inhalt für missbräuchlich oder irreführend. Formulieren Sie ihn sachlich, ohne Drohungen oder falsche Versprechen.',
        INCORRECT_CATEGORY:
            'Die Kategorie passt nicht zum Inhalt. Angebote und Neuigkeiten sind Marketing, Nachrichten zu Bestellung oder Termin sind Utility.',
        INVALID_FORMAT:
            'Das Format ist ungültig. Prüfen Sie Variablen, Sonderzeichen und Zeilenumbrüche.',
        PROMOTIONAL:
            'Der Inhalt ist werblich. Erstellen Sie die Vorlage in der Kategorie Marketing neu.',
        SCAM: 'Der Inhalt wirkt betrügerisch. Nennen Sie Ihr Unternehmen und fragen Sie nicht nach Passwörtern, Codes oder Kartendaten.',
        TAG_CONTENT_MISMATCH:
            'Sprache oder Kategorie passen nicht zum Inhalt. Prüfen Sie, in welcher Sprache der Text geschrieben ist.',
    },
};
export default templates;

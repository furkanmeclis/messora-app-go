import type { Messages } from '../en';

/** What Ora does by itself, remembers and suggests (docs/ASSISTANT.md). */
const routines: Messages['routines'] = {
    title: 'Was Ora selbst erledigt',
    subtitle:
        'Was Ora von sich aus für Sie tut. Ora liest und bereitet vor; ohne Ihre Freigabe wird nichts gesendet oder geändert.',
    back: 'Zurück zu Ora',
    link: 'Was Ora selbst erledigt',
    settingsLink: 'Ora-Einstellungen',
    empty: 'Ora erledigt noch nichts von sich aus.',
    emptyHint:
        'Fügen Sie unten etwas hinzu oder schreiben Sie Ora: „Fasse jeden Werktag um 10 Uhr zusammen“.',
    everyDay: 'Jeden Tag',
    weekdays: 'Werktags',
    at: '{days} um {time}',
    zone: 'Zeitzone: {zone}',
    next: 'Nächstes Mal: {when}',
    kinds: {
        summary: 'Zusammenfassung der Nacht',
        suggestions: 'Vorschläge für die KI-Profile',
        task: 'Eigene Aufgabe',
    },
    kindHints: {
        summary:
            'Was die KI beantwortet hat, wo sie Mühe hatte, wer noch wartet und welche Fragen offen blieben. An ruhigen Tagen gibt es keine Zusammenfassung.',
        suggestions:
            'Sieht sich Fragen an, die die KI nicht beantworten konnte, und die Antworten Ihres Teams, und schlägt Texte für die KI-Profile vor. Sie entscheiden über jeden.',
        task: 'Beschreiben Sie in eigenen Worten, was Ora jedes Mal tun soll.',
    },
    add: 'Hinzufügen',
    addTitle: 'Hinzufügen: {kind}',
    edit: 'Ändern',
    editTitle: 'Ändern: {kind}',
    save: 'Speichern',
    name: 'Name',
    instructions: 'Was soll Ora tun?',
    instructionsHint:
        'Zum Beispiel: Liste die offenen Tickets auf und sage, welche dringend sind.',
    days: 'Tage',
    time: 'Uhrzeit',
    timezone: 'Zeitzone',
    chooseDay: 'Wählen Sie mindestens einen Tag.',
    cost: 'Etwa {run} KI-Credits pro Mal, etwa {month} im Monat.',
    costUnknown: 'Wie viele KI-Credits das braucht, ist nicht bekannt.',
    costMeasured: 'Gemessen an den letzten Läufen Ihres Arbeitsbereichs.',
    costNote:
        'Werden die Credits knapp, stoppt dies zuerst: Der Rest bleibt für die KI-Profile, die Kunden antworten.',
    added: 'Hinzugefügt.',
    saved: 'Gespeichert.',
    deleted: 'Gelöscht.',
    pause: 'Pausieren',
    start: 'Wieder starten',
    runNow: 'Jetzt ausführen',
    started: 'Gestartet. Das Ergebnis erscheint hier.',
    delete: 'Löschen',
    deleteTitle: 'Löschen?',
    deleteBody:
        'Ora hört damit auf, und die bisherigen Läufe werden gelöscht. Ein Chat, in den Ora geschrieben hat, bleibt.',
    status: {
        active: 'Aktiv',
        paused: 'Pausiert',
        stopped: 'Gestoppt',
    },
    stop: {
        no_access: 'Gestoppt: Ihre Rolle erlaubt es nicht mehr.',
        failing:
            'Gestoppt: Es schlug dreimal hintereinander fehl. Starten Sie es wieder, um es noch einmal zu versuchen.',
    },
    runs: 'Letzte Läufe',
    noRuns: 'Noch nicht gelaufen.',
    runStatus: {
        queued: 'Startet',
        running: 'Läuft',
        done: 'Fertig',
        nothing: 'Nichts zu berichten',
        missed: 'Verpasst',
        skipped: 'Übersprungen',
        failed: 'Fehlgeschlagen',
    },
    credits: '{credits} Credits',
    openChat: 'Im Chat öffnen',
    waits: 'Eine Änderung wartet auf Ihre Freigabe',
    openSummary: 'Zusammenfassung öffnen',
    why: {
        missed: 'Messora war zu dieser Zeit nicht erreichbar. Es wird nicht nachgeholt.',
        AI_CREDITS_LOW:
            'Die KI-Credits sind knapp: Der Rest bleibt für die Profile, die Kunden antworten.',
        AI_CREDITS_EXHAUSTED: 'Die KI-Credits sind aufgebraucht.',
        AI_DISABLED: 'KI ist für den Arbeitsbereich ausgeschaltet.',
        ASSISTANT_NOT_CONFIGURED: 'Ora hat im Moment kein KI-Modell.',
        NOT_IN_PLAN: 'Ora ist im Moment nicht in Ihrem Tarif.',
        READ_ONLY: 'Der Arbeitsbereich ist schreibgeschützt.',
        NO_ACCESS: 'Ihre Rolle erlaubt es nicht mehr.',
        LOST: 'Es wurde unterbrochen.',
        other: 'Etwas ist schiefgegangen.',
    },
    summary: {
        title: 'Zusammenfassung',
        period: '{from} – {to}',
        comment: 'Kommentar von Ora',
        counted: 'Die Zahlen zählt Messora, den Kommentar schreibt die KI.',
        reasons: 'Warum die KI übergeben hat',
        questions: 'Was sie nicht beantworten konnte',
        asked: '{count} Konversation|{count} Konversationen',
        conversations: 'in {count} Konversation|in {count} Konversationen',
        since: 'am längsten seit {when}',
        close: 'Schließen',
    },
    items: {
        waiting: 'Kunden, die auf Antwort warten',
        unanswered: 'Fragen ohne Antwort',
        handovers: 'Übergebene Konversationen',
        team_silent: 'Fragen, die Ihr Team nicht rechtzeitig beantwortet hat',
        ai_replies: 'Antworten der KI',
    },
    personal: {
        title: 'Ora-Einstellungen',
        subtitle:
            'Nur Sie sehen diese Seite. Niemand sonst liest sie, auch nicht die Admins Ihres Arbeitsbereichs.',
        memoryTitle: 'Gedächtnis',
        memoryHint:
            'Ora merkt sich über Chats hinweg, wie Sie arbeiten möchten, zum Beispiel „antworte kurz“. Vorher fragt Ora Sie. Kundendaten, Passwörter, Gesundheits- und andere sensible Daten werden nicht gespeichert.',
        memoryLabel: 'Meine Vorlieben merken',
        memoryOff:
            'Solange es aus ist, kommt nichts hinzu und nichts davon wird verwendet.',
        empty: 'Nichts gemerkt.',
        add: 'Vorliebe hinzufügen',
        placeholder: 'Zum Beispiel: Gib mir Listen als Tabellen',
        edit: 'Berichtigen',
        remove: 'Vergessen',
        removeAll: 'Alles vergessen',
        removeAllTitle: 'Alles vergessen?',
        removeAllBody:
            'Alles, was Ora sich über Sie gemerkt hat, wird gelöscht.',
        removed: 'Vergessen.',
        greetingTitle: 'Begrüßung',
        greetingHint:
            'Wenn Sie nach 30 Minuten zurückkommen, nennt Ora, was für Sie offen ist: Fragen aus dem Team, Änderungen, die auf Ihre Freigabe warten, fertige Dateien. Jedes einmal am Tag, und nichts, wenn nichts offen ist.',
        greetingLabel: 'Mich nach einer Pause begrüßen',
    },
    greeting: {
        title: 'Willkommen zurück',
        question:
            'Eine Frage aus dem Team wartet auf Ihre Antwort|{count} Fragen aus dem Team warten auf Ihre Antwort',
        approval:
            'Eine Änderung wartet auf Ihre Freigabe|{count} Änderungen warten auf Ihre Freigabe',
        file: 'Eine Datei ist fertig|{count} Dateien sind fertig',
        close: 'Schließen',
        off: 'Mich nicht begrüßen',
        offDone:
            'Ora begrüßt Sie nicht mehr. In den Ora-Einstellungen können Sie es wieder einschalten.',
    },
    suggestions: {
        title: 'Vorschläge für die KI-Profile',
        subtitle:
            'Ora schlägt Texte aus den Antworten Ihres eigenen Teams vor. Nichts ändert sich, bis Sie einen übernehmen.',
        link: 'Vorschläge von Ora',
        empty: 'Es gibt keine Vorschläge.',
        emptyHint:
            'Schalten Sie unter „Was Ora selbst erledigt“ die „Vorschläge für die KI-Profile“ ein. Ora sieht sich dann die Fragen an, die die KI nicht beantworten konnte.',
        question: 'Kunden fragten',
        asked: '{count} Konversation|{count} Konversationen',
        current: 'Jetzt',
        new: 'Mit dem Vorschlag',
        edit: 'Bearbeiten',
        removedText: 'Entfernt: {text}',
        sources: 'Beruht auf diesen Konversationen',
        noSources:
            'Sie dürfen die Konversationen nicht lesen, auf denen es beruht.',
        openConversation: 'Konversation öffnen',
        apply: 'Übernehmen',
        applied: 'In „{name}“ übernommen.',
        dismiss: 'Ablehnen',
        dismissed:
            'Abgelehnt. Dieselben Fragen werden nicht noch einmal vorgeschlagen.',
        undo: 'Zurücknehmen',
        undone: 'Die vorherigen Anweisungen sind wieder da.',
        cannotUndo:
            'Die Anweisungen wurden seither geändert, deshalb lässt es sich nicht zurücknehmen.',
        decided: '{name}, {when}',
        status: {
            open: 'Neu',
            applied: 'Übernommen',
            dismissed: 'Abgelehnt',
            undone: 'Zurückgenommen',
        },
        open: '{count} neu|{count} neu',
        earlier: 'Frühere',
    },
};

export default routines;

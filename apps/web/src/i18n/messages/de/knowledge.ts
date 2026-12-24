import type { Messages } from '../en';

const knowledge: Messages['knowledge'] = {
    title: 'KI-Wissensdatenbank',
    description: 'Websites, Dateien und Antworten, die Ihre KI kennen soll.',
    notInstalled:
        'Installieren Sie die KI-Wissensdatenbank im Market, um sie zu nutzen.',
    soon: 'Diese Version sammelt und liest Ihre Inhalte. Ihre KI-Profile antworten ab der nächsten Version daraus.',
    usage: { sources: 'Quellen', pages: 'Webseiten', text: 'Text' },
    add: 'Quelle hinzufügen',
    empty: 'Noch keine Quellen',
    emptyHint:
        'Beginnen Sie mit Ihrer Website oder den häufigsten Fragen Ihrer Kunden.',
    columns: {
        name: 'Quelle',
        status: 'Status',
        content: 'Inhalt',
        lastRead: 'Zuletzt gelesen',
        page: 'Seite',
        question: 'Frage',
        text: 'Text',
    },
    kinds: { website: 'Website', file: 'Datei', faq: 'Fragen und Antworten' },
    kindHints: {
        website:
            'Eine Seite oder eine ganze Website. Wird so oft neu gelesen, wie Sie möchten.',
        file: 'PDF, Word (DOCX), TXT oder Markdown, bis 20 MB.',
        faq: 'Fragen mit genau den Antworten, die Sie möchten, getippt oder aus CSV importiert.',
    },
    statuses: {
        waiting: 'Wartet',
        reading: 'Wird gelesen',
        ready: 'Bereit',
        failed: 'Fehlgeschlagen',
    },
    counts: {
        website: '{count} Seite|{count} Seiten',
        faq: '{count} Frage|{count} Fragen',
        problems: '{count} mit Problem|{count} mit Problem',
        progress: '{done} von {total} Seiten gelesen',
    },
    neverRead: 'Noch nicht',
    problems: {
        unreachable: 'Die Website hat nicht geantwortet.',
        timeout: 'Die Website hat zu lange gebraucht.',
        blocked_address: 'Das ist keine öffentliche https-Adresse.',
        robots: 'Die Website erlaubt kein automatisches Lesen (robots.txt). Ist es Ihre Website, erlauben Sie dort MessoraBot.',
        not_found: 'Die Seite gibt es nicht (mehr).',
        forbidden: 'Die Website verweigert den Zugriff auf diese Seite.',
        server_error:
            'Die Website meldete einen eigenen Fehler. Versuchen Sie es später erneut.',
        http_error: 'Die Website hat die Seite nicht geliefert.',
        not_html:
            'Diese Adresse ist keine Webseite. Fügen Sie Dateien als Dateiquelle hinzu.',
        too_large: 'Die Seite ist zu groß.',
        too_big: 'Die Datei ist zu groß.',
        empty: 'Kein lesbarer Text gefunden. Gescannte Dokumente und nur per Skript erzeugte Seiten enthalten keinen.',
        other_site: 'Die Seite führt zu einer anderen Website.',
        not_tried:
            'Nicht gelesen, weil die Website nicht mehr antwortete. Aktualisieren Sie, um es erneut zu versuchen.',
        sitemap:
            'Die Seitenliste der Website (Sitemap) antwortete nicht; einige Seiten könnten fehlen.',
        type: 'Das ist keine PDF-, DOCX-, TXT- oder MD-Datei.',
        broken: 'Die Datei ist beschädigt und kann nicht gelesen werden.',
        password:
            'Die Datei ist passwortgeschützt. Laden Sie sie ohne Passwort hoch.',
        plan_pages:
            'Das Seitenlimit Ihres Tarifs ist erreicht; einige Seiten fehlen.',
        plan_text:
            'Das Textlimit Ihres Tarifs ist erreicht; dieser Text wurde nicht gespeichert.',
        truncated: 'Sehr lang: Nur der Anfang wurde gespeichert.',
        name_required: 'Ein Name ist erforderlich.',
        empty_file: 'Die Datei ist leer.',
        csv_columns: 'Die Datei braucht zwei Spalten: Frage und Antwort.',
        csv_type:
            'Das ist keine lesbare CSV-Datei. Speichern Sie die Tabelle zuerst als CSV.',
        list_full:
            'Eine Liste enthält höchstens 2.000 Fragen. Beginnen Sie eine weitere.',
        no_question: 'Die Frage fehlt.',
        no_answer: 'Die Antwort fehlt.',
        question_too_long: 'Die Frage ist länger als 500 Zeichen.',
        answer_too_long: 'Die Antwort ist länger als 8.000 Zeichen.',
        too_many_rows: 'Die Liste ist voll (2.000 Fragen).',
        other: 'Es konnte nicht gelesen werden.',
    },
    refreshEvery: {
        never: 'Nur wenn ich aktualisiere',
        daily: 'Täglich',
        weekly: 'Wöchentlich',
        monthly: 'Monatlich',
    },
    form: {
        kind: 'Was möchten Sie hinzufügen?',
        url: 'Adresse der Website',
        scope: 'Was gelesen wird',
        scopePage: 'Nur diese Seite',
        scopeSite: 'Die ganze Website',
        scopeSiteHint:
            'Seiten unter dieser Adresse, gefunden über die Sitemap oder die Links der Website.',
        pageLimit: 'Höchstens Seiten',
        refreshEvery: 'Erneut lesen',
        name: 'Name',
        nameOptional: 'Name (optional)',
        nameHint: 'Nur Ihr Team sieht ihn.',
        faqName: 'z. B. Versand und Rückgabe',
        preview: 'Vorschau',
        previewing: 'Website wird geprüft …',
        found: '{count} Seite wird gelesen|{count} Seiten werden gelesen',
        foundMore:
            'Die Website hat {found} Seiten. Ihr Seitenlimit oder Tarif erlaubt nicht mehr.',
        byLinks:
            'Diese Website hat keine Sitemap: Nur von dieser Adresse verlinkte Seiten werden gelesen.',
        firstText: 'So wird die erste Seite gelesen',
        morePages: 'und {count} weitere|und {count} weitere',
        submit: 'Hinzufügen und lesen',
        create: 'Liste anlegen',
        chooseFile: 'Wählen Sie zuerst eine Datei.',
        rights: 'Fügen Sie nur Inhalte hinzu, die Sie verwenden und Kunden sehen dürfen: keine personenbezogenen Daten, Passwörter oder internen Dokumente.',
    },
    created: 'Quelle hinzugefügt.',
    saved: 'Gespeichert.',
    deleted: 'Quelle gelöscht.',
    refresh: 'Jetzt aktualisieren',
    refreshing: 'Die Quelle wird neu gelesen.',
    edit: 'Bearbeiten',
    delete: 'Löschen',
    deleteTitle: '„{name}“ löschen?',
    deleteBody:
        'Alles daraus Gelesene und die gespeicherte Datei werden gelöscht. Das lässt sich nicht rückgängig machen.',
    detail: {
        lastRead: 'Zuletzt gelesen: {when}',
        nextRead: 'Nächstes Mal: {when}',
        search: 'In den Texten suchen',
        all: 'Alle',
        onlyProblems: 'Mit Problem',
        noText: 'Kein Text',
        noMatch: 'Keine Treffer.',
        nothing: 'Es wurde noch nichts gelesen.',
        oldText:
            'Das letzte Lesen ist fehlgeschlagen. Dies ist der frühere Text vom {when}.',
        openPage: 'Seite öffnen',
        readText: 'Der von Messora gelesene Text',
    },
    entries: {
        add: 'Frage hinzufügen',
        edit: 'Frage bearbeiten',
        question: 'Frage',
        questionHint: 'Schreiben Sie sie so, wie Kunden fragen.',
        answer: 'Antwort',
        saved: 'Frage gespeichert.',
        deleted: 'Frage gelöscht.',
        deleteTitle: 'Diese Frage löschen?',
        empty: 'Noch keine Fragen',
        emptyHint:
            'Fügen Sie die häufigsten Fragen einzeln oder aus einer CSV-Datei hinzu.',
    },
    import: {
        button: 'CSV importieren',
        title: 'Fragen aus CSV importieren',
        hint: 'Erste Spalte die Frage, zweite die Antwort; oder nennen Sie die Spalten „Frage“ und „Antwort“. Eine bereits vorhandene Frage erhält die neue Antwort. Höchstens 2 MB und 2.000 Zeilen.',
        submit: 'Importieren',
        done: '{added} hinzugefügt, {updated} aktualisiert, {unchanged} unverändert, {skipped} ausgelassen.',
        row: 'Zeile {row}: {problem}',
    },
};

export default knowledge;

import type { Messages } from '../en';

/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md). */
const answerReviews: Messages['answerReviews'] = {
    title: 'Bewertung von Antworten',
    description:
        'Vorschläge zu einzelnen Antworten an Kunden, jeweils mit Begründung. Keine Punkte, kein Vergleich von Personen.',
    off: 'In diesem Arbeitsbereich werden Antworten nicht bewertet.',
    offKept:
        'Antworten werden nicht mehr bewertet. Ihre früheren Bewertungen bleiben hier, bis sie gelöscht werden.',
    view: {
        label: 'Ansicht',
        mine: 'Meine Bewertungen',
        topics: 'Themen',
        objections: 'Einwände',
        settings: 'Einstellungen',
    },
    mine: {
        empty: 'Noch keine Bewertungen',
        emptyHint:
            'Einige Zeit nach Ihrer Antwort an einen Kunden erscheint hier eine Bewertung. Sie lesen sie vor allen anderen.',
        new: 'Neu',
        copy: 'Meine Daten herunterladen',
        more: 'Mehr anzeigen',
    },
    topic: {
        price: 'Preis',
        product: 'Produkt',
        stock: 'Bestand',
        delivery: 'Lieferung',
        order: 'Bestellung',
        return: 'Rückgabe',
        payment: 'Zahlung',
        appointment: 'Termin',
        hours: 'Öffnungszeiten',
        support: 'Support',
        other: 'Sonstiges',
    },
    helped: {
        label: 'Frage des Kunden',
        yes: 'Beantwortet',
        partly: 'Teilweise beantwortet',
        no: 'Nicht beantwortet',
        unknown: 'Unbekannt',
    },
    tone: {
        label: 'Ton',
        fits: 'Passt',
        adjust: 'Kann klarer sein',
        unknown: 'Unbekannt',
    },
    facts: {
        label: 'Wissensdatenbank',
        agrees: 'Stimmt überein',
        contradicts: 'Widerspricht',
        unknown: 'Unbekannt',
        none: 'Es gibt keine Quelle zum Vergleichen, deshalb wird dazu nichts gesagt.',
        sources: 'Quelle: {titles}',
    },
    answer: 'Ihre Antwort',
    theirAnswer: 'Die Antwort',
    suggestion: 'Vorschlag',
    open: 'Unterhaltung öffnen',
    hidden: 'Sie können diese Unterhaltung nicht mehr sehen.',
    objection: {
        action: 'Ich stimme nicht zu',
        title: 'Warum stimmen Sie nicht zu?',
        hint: 'Ein Mensch liest Ihre Begründung und diese Bewertung und entscheidet. Gibt er Ihnen recht, wird die Bewertung entfernt.',
        reason: 'Ihre Begründung',
        send: 'Senden',
        sent: 'Gesendet. Ein Mensch entscheidet.',
        waiting: 'Sie haben widersprochen. Ein Mensch entscheidet.',
        yours: 'Ihre Begründung: {text}',
        kept: 'Die Bewertung bleibt: {note}',
    },
    topics: {
        empty: 'Noch kein Thema',
        emptyHint:
            'Ein Thema erscheint, wenn mindestens drei Unterhaltungen der letzten 30 Tage dasselbe gemeinsam haben und die Bewertungen von den Verfassern gelesen wurden.',
        off: 'Themen sind ausgeschaltet. Inhaber oder Administratoren können sie in den Einstellungen einschalten.',
        incomplete: '{topic}: Ein Teil der Frage bleibt offen',
        contradicts: '{topic}: Antworten widersprechen der Wissensdatenbank',
        wording: '{topic}: Die Formulierung kann klarer sein',
        count: '{count} Unterhaltung|{count} Unterhaltungen',
        look: 'Sehen Sie sich diese Unterhaltungen an:',
        privacy:
            'Hier geht es um Themen. Wer die Antworten geschrieben hat, steht hier nicht.',
    },
    objections: {
        empty: 'Kein Einwand wartet',
        emptyHint:
            'Wenn ein Teammitglied einer Bewertung widerspricht, entscheiden Sie hier.',
        reason: 'Grund des Einwands',
        accept: 'Zustimmen und Bewertung entfernen',
        refuse: 'Bewertung behalten',
        why: 'Warum bleibt die Bewertung?',
        note: 'Ihre Begründung',
        noteHint: 'Das Teammitglied liest sie.',
        accepted: 'Die Bewertung wurde entfernt.',
        refused:
            'Die Bewertung bleibt. Das Teammitglied liest Ihre Begründung.',
    },
    settings: {
        enabled: 'Antworten des Teams bewerten',
        enabledHint:
            'Standardmäßig aus. Beim Einschalten wird das ganze Team informiert. Frühere Antworten werden nie bewertet.',
        managers: 'Führungskräften Themen zeigen',
        managersHint:
            'Ein zweiter Schritt. Führungskräfte sehen Themen, keine Personen, und nur aus Bewertungen, die gelesen wurden. Gilt für Antworten ab jetzt.',
        legal: 'Die Arbeit von Beschäftigten zu bewerten kann eigene rechtliche Pflichten auslösen, etwa Information oder Beteiligung des Betriebsrats. Der Text unten ist ein Entwurf. Holen Sie vor dem Einschalten Rechtsrat ein.',
        unavailable:
            'Messora hat die Bewertung von Antworten noch nicht freigegeben.',
        region: 'In Ihrer Region muss Messora dies zuerst für Ihr Unternehmen erlauben. Schreiben Sie dem Support.',
        credits:
            'Bewertungen verbrauchen Ora-Guthaben: höchstens 10 Antworten pro Person und 200 pro Unternehmen am Tag.',
        confirmOn: 'Einschalten und das Team informieren?',
        confirmManagers:
            'Führungskräften Themen zeigen und das Team informieren?',
        confirm: 'Einschalten',
        on: 'Eingeschaltet. Das Team wurde informiert.',
        saved: 'Gespeichert.',
    },
    about: {
        title: 'Was bewertet wird, wozu und wie lange',
        purpose: 'Zweck: Antworten an Kunden verbessern.',
        scope: 'Umfang: einzelne Textantworten, die Teammitglieder nach dem Einschalten an Kunden schreiben. Ora (KI) prüft, ob die Frage beantwortet ist, ob der Ton passt und ob die Antwort der freigegebenen Wissensdatenbank widerspricht.',
        never: 'Niemals: Punkte, Sterne, Ranglisten, Vergleich von Personen, Schlüsse auf Stimmung oder Persönlichkeit, automatische Warnungen oder Sanktionen.',
        private:
            'Wer sie sieht: nur wer die Antwort geschrieben hat. Widersprechen Sie einer Bewertung, sehen nur diese eine auch die Personen, die entscheiden.',
        managers:
            'Wer sie sieht: zuerst, wer die Antwort geschrieben hat. Danach sehen Führungskräfte eine Übersicht nach Themen ohne Namen.',
        keep: '{days} Tage gespeichert, dann gelöscht. Bewertungen verschwinden auch mit dem Kunden, der Unterhaltung, Ihrer Mitgliedschaft oder dem Unternehmen.',
        rights: 'Ihre Rechte: Sie lesen jede Bewertung zuerst, können widersprechen und alle Ihre Bewertungen herunterladen. Über Ihren Einwand entscheidet ein Mensch.',
        since: 'Eingeschaltet seit {date}.',
    },
    /** The platform admin panel. */
    admin: {
        nav: 'Bewertung von Antworten',
        title: 'Bewertung von Antworten',
        description:
            'Ob Unternehmen die Antworten ihres Teams an Kunden von Ora (KI) bewerten lassen dürfen. Standardmäßig aus, hier und in jedem Unternehmen.',
        switch: 'Für alle Unternehmen',
        on: 'Ein',
        off: 'Aus',
        hint: 'Ein: Ein Unternehmen außerhalb Europas kann die eigenen Bewertungen einschalten. Aus: Nirgends wird bewertet und Ora wird nicht gefragt.',
        legal: 'Holen Sie zuerst Rechtsrat ein (KVKK, DSGVO, EU-KI-Verordnung). Der Text für die Beschäftigten ist ein Entwurf.',
        turnOn: 'Einschalten',
        turnOff: 'Ausschalten',
        saved: 'Gespeichert.',
        permits: 'Unternehmen in Europa mit Erlaubnis',
        permitsHint:
            'Ein Unternehmen in der EU, im EWR, in der Schweiz oder im Vereinigten Königreich braucht zusätzlich eine Erlaubnis. Sie wird auf der Seite des Unternehmens unter Einstellungen erteilt.',
        none: 'Kein Unternehmen hat eine Erlaubnis.',
        tenantHint:
            'Die Schalter des Unternehmens und die Erlaubnis, die es in Europa braucht.',
        companyOn: 'Bewertung ein',
        companyOff: 'Bewertung aus',
        managers: 'Führungskräfte sehen Themen',
        needed: 'Braucht eine Erlaubnis ({country})',
        notNeeded: 'Braucht keine Erlaubnis ({country})',
        permitted: 'Hat eine Erlaubnis',
        give: 'Erlaubnis erteilen',
        end: 'Erlaubnis beenden',
        endHint: 'Die Bewertung endet sofort.',
    },
};

export default answerReviews;

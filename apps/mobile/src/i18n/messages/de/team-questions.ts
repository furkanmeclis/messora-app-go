import type { Messages } from '../en';

/** The AI's questions to the team. */
const teamQuestions: Messages['teamQuestions'] = {
    title: 'Die KI fragt das Team',
    count: '{count} Frage|{count} Fragen',
    minimize: 'Verkleinern',
    left: 'Noch {time}',
    customer: 'Kunde',
    we: 'Wir',
    claim: 'Ich kümmere mich',
    claimedBy: '{name} kümmert sich darum.',
    still: 'Ich warte noch auf Ihre Antwort.',
    extend: 'Noch 2 Minuten',
    release: 'Ich gebe sie ab',
    answer: 'Antwort',
    answerHint: 'Geht wörtlich an den Kunden. Die KI behält die Unterhaltung.',
    suggestion: 'Vorschlag aus der Wissensdatenbank',
    source: 'Quelle: {names}',
    edit: 'Bearbeiten',
    send: 'Senden',
    sendAnyway: 'Trotzdem senden',
    wroteAgain:
        'Der Kunde hat noch einmal geschrieben. Ihr Entwurf ist noch da.',
    takeOver: 'Ich übernehme',
    research: 'Ich recherchiere',
    open: 'Unterhaltung öffnen',
    settledBy: 'Mit {name} erledigt.',
    handedOver:
        'Niemand hat rechtzeitig geantwortet. Die Unterhaltung wartet auf das Team.',
    sent: 'Ihre Antwort geht an den Kunden.',
    done: 'Fertig',
    notNow: 'Jetzt nicht',
    same: {
        title: '{count} Kunde fragte dasselbe|{count} Kunden fragten dasselbe',
        hint: 'Lesen Sie jede Frage und wählen Sie, wer dieselbe Antwort bekommt.',
        send: 'An {count} senden',
        result: '{sent} gesendet, {failed} nicht gesendet',
        gone: 'inzwischen beantwortet, geschlossen oder die 24 Stunden sind um',
        wrote_again: 'der Kunde hat noch einmal geschrieben',
        refused: 'WhatsApp oder die Einwilligung des Kunden lässt es nicht zu',
    },
    knowledge: {
        title: 'In die Wissensdatenbank aufnehmen?',
        hint: 'Die KI beantwortet diese Frage dann selbst, für jeden Kunden.',
        question: 'Frage',
        add: 'Hinzufügen',
        propose: 'Zur Freigabe senden',
        warnings:
            'Bitte prüfen: Sie enthält offenbar einen Preis, ein Datum oder persönliche Daten und geht an jeden Kunden.',
        anyway: 'So hinzufügen',
        added: 'In die Wissensdatenbank aufgenommen.',
        proposed: 'Zur Freigabe gesendet.',
    },
};
export default teamQuestions;

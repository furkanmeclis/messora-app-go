import type { Messages } from '../en';

const autoReplies: Messages['autoReplies'] = {
    notice: {
        title: 'Die Erkennung kann sich irren',
        text: 'WhatsApp teilt nicht mit, dass eine Nachricht automatisch gesendet wurde; Messora schließt es aus Anzeichen. Eine echte Kundennachricht kann für automatisch gehalten und eine automatische übersehen werden. Das Team kann jede Markierung im Chat mit einem Klick korrigieren.',
    },
    scope: {
        label: 'Einstellungen für',
        all: 'Alle Nummern',
        own: 'eigene Einstellungen',
        shared: 'Diese Nummer nutzt die gemeinsamen Einstellungen. Wenn Sie hier etwas ändern und speichern, erhält sie eigene.',
        overridden:
            'Diese Nummer hat eigene Einstellungen; Änderungen an den gemeinsamen betreffen sie nicht.',
        reset: 'Gemeinsame Einstellungen verwenden',
        resetConfirm:
            'Die eigenen Einstellungen dieser Nummer werden gelöscht, es gelten die gemeinsamen.',
        resetDone: 'Die Nummer nutzt jetzt die gemeinsamen Einstellungen',
    },
    title: 'Automatische Antworten erkennen',
    description:
        'Für Begrüßungs- und Abwesenheitsnachrichten, die die WhatsApp Business App von Kunden selbst sendet.',
    saved: 'Einstellungen für automatische Antworten gespeichert',
    mode: {
        label: 'Was geschehen soll',
        off: {
            title: 'Aus',
            hint: 'Keine Nachricht wird markiert.',
        },
        onlyLabel: {
            title: 'Nur markieren',
            hint: 'Der Chat zeigt das Etikett „Automatische Antwort“ und der Kunde gilt nicht als wartend; sonst ändert sich nichts.',
        },
        apply: {
            title: 'Markieren und Wirkungen anwenden',
            hint: 'Auch die unten gewählten Wirkungen gelten.',
        },
    },
    detection: {
        title: 'Anzeichen',
        hint: 'Antworten auf Schaltflächen und Listen, Reaktionen, Medien und Abmeldungen gelten nie als automatisch.',
    },
    signals: {
        timing: {
            title: 'Sofortige Antwort',
            hint: 'Die Antwort kam so viele Sekunden nach der Zustellung unserer Nachricht.',
        },
        phrase: {
            title: 'Typische Formulierung',
            hint: 'Die Nachricht enthält eine Formulierung aus der Liste unten.',
        },
        repeated: {
            title: 'Derselbe Text noch einmal',
            hint: 'Dieselbe Person hat denselben Text schon gesendet (ab 20 Zeichen).',
        },
        not_read: {
            title: 'Unsere Nachricht war noch ungelesen',
            hint: 'Die Antwort kam innerhalb von zwei Minuten, bevor unsere Nachricht gelesen wurde. Bei Personen ohne Lesebestätigung sieht es genauso aus.',
        },
        from: 'Von (s)',
        to: 'Bis (s)',
    },
    sensitivity: {
        title: 'Wie viele Anzeichen zutreffen müssen',
        hint: 'Eine kleine Zahl findet mehr automatische Nachrichten, markiert aber auch eher echte Kunden. Empfohlen: 2.',
        one: 'Mit nur einem Anzeichen werden wahrscheinlich auch echte Kundennachrichten markiert.',
    },
    phrases: {
        title: 'Formulierungen',
        hint: 'Schreiben Sie einfachen Text. Groß-/Kleinschreibung, Akzente und Satzzeichen sind egal; das letzte Wort darf weitergehen.',
        add: 'Neue Formulierung',
        addButton: 'Hinzufügen',
        exists: 'Diese Formulierung steht schon in der Liste.',
        short: 'Schreiben Sie mindestens 3 Buchstaben oder Ziffern.',
        own: 'Ihre Formulierungen',
        remove: '„{phrase}“ entfernen',
        removed: '{count} entfernt',
        restore: 'Wiederherstellen',
    },
    effects: {
        title: 'Wirkungen',
        hint: 'Die nächste echte Nachricht der Person zählt immer normal.',
        unread: {
            title: 'Zählt nicht als ungelesen',
            hint: 'Steht auch nicht unter den Wartenden.',
        },
        notifications: {
            title: 'Keine Benachrichtigungen',
            hint: 'Niemand im Team wird darüber benachrichtigt.',
        },
        campaign: {
            title: 'Keine Kampagnenantwort',
            hint: 'Die Kampagnenergebnisse zeigen sie als eigene Zahl.',
        },
        automation: {
            title: 'KI und Automationen antworten nicht',
            hint: 'Die Nachricht startet keine Automation.',
        },
        tag: {
            title: 'Kontakt mit Tag versehen',
            hint: 'Wählen Sie einen Tag oder geben Sie einen neuen ein. Er dient nur zur Information und zum Filtern und verhindert keinen Versand.',
            noAccess: 'Für Tags ist der Zugriff auf Kontakte nötig.',
        },
    },
    ai: {
        title: 'Bei Unsicherheit die KI fragen',
        enabled: 'Unklare Nachrichten von der KI beurteilen lassen',
        notice: 'Jede Frage verbraucht KI-Guthaben, und die letzten Nachrichten der Unterhaltung gehen an Ihren KI-Anbieter. Gefragt wird nur bei Nachrichten mit einigen, aber zu wenigen Anzeichen. Ist die KI unsicher, antwortet sie nicht oder fehlt Guthaben, gilt die Nachricht als echt.',
        limit: 'Monatliches Limit (Nachrichten)',
        used: 'Diesen Monat {count} Nachricht geprüft.|Diesen Monat {count} Nachrichten geprüft.',
        unavailable:
            'KI ist im Arbeitsbereich aus; bis sie an ist, wird nichts gefragt.',
        settings: 'KI-Einstellungen',
        shared: 'Die KI-Einstellung und ihr Monatslimit gelten für alle Nummern; ändern Sie sie unter „Alle Nummern“.',
    },
    preview: {
        title: 'Vorschau',
        hint: 'Welche Nachrichten der letzten 7 Tage die Einstellungen auf dieser Seite markieren würden. Geht ohne Speichern und ändert nichts.',
        run: 'Vorschau anzeigen',
        result: '{marked} von {checked} Nachrichten würden markiert.',
        undecided:
            '{count} Nachricht hat nur einige Anzeichen; ist die KI an, wird sie gefragt.|{count} Nachrichten haben nur einige Anzeichen; ist die KI an, wird sie gefragt.',
        truncated:
            'Wegen der vielen Nachrichten wurden nur die neuesten geprüft.',
        stale: 'Die Einstellungen wurden geändert; für das aktuelle Ergebnis erneut anzeigen.',
        hidden: 'Um die Texte zu sehen, ist der Zugriff auf alle Unterhaltungen nötig.',
        open: 'Unterhaltung öffnen',
    },
    recount: {
        title: 'Frühere Kampagnen neu zählen',
        hint: 'Trennt die automatischen von den Kampagnenantworten der letzten 30 Tage. Nur Kampagnen mit bekannten Zustellzeiten ändern sich; niemand wird benachrichtigt, keine Automation startet.',
        run: 'Neu zählen',
        confirm:
            'Die Antwortzahlen von Kampagnen können sich ändern. Das lässt sich nicht im Ganzen rückgängig machen; einzelne Nachrichten können Sie im Chat korrigieren.',
        needsEffect:
            'Aktivieren Sie zuerst „Keine Kampagnenantwort“ und speichern Sie.',
        done: '{checked} Antworten geprüft; {changed} waren automatisch und zählen nicht mehr.',
        unreliable: 'Unverändert, weil Zustellzeiten fehlen: {names}',
        more: 'Es gibt noch weitere Antworten; starten Sie erneut.',
    },
    chat: {
        label: 'Automatische Antwort',
        why: 'Warum markiert',
        reasons: {
            timing: 'Kam {count} s nach Zustellung Ihrer Nachricht',
            timingPlain: 'Kam direkt nach Zustellung Ihrer Nachricht',
            phrase: 'Enthält „{phrase}“',
            phrasePlain: 'Enthält eine typische Formulierung',
            repeated: 'Diese Person hat denselben Text schon gesendet',
            not_read: 'Ihre Nachricht war da noch nicht gelesen',
            ai: 'Die KI hielt sie für automatisch',
            agent: 'Ein Teammitglied hat sie so markiert',
            same_text:
                'Das Team hat denselben Text dieser Person schon so markiert',
        },
        guess: 'Das ist eine Vermutung und kann falsch sein.',
        settings: 'Einstellungen für automatische Antworten',
        markReal: 'Echte Nachricht',
        markAutomatic: 'Als automatische Antwort markieren',
        markedReal: 'Als echte Nachricht korrigiert',
        markedAutomatic: 'Als automatische Antwort markiert',
    },
    campaign:
        '{count} Person hat eine automatische Antwort gesendet; sie zählt nicht als Antwort.|{count} Personen haben eine automatische Antwort gesendet; sie zählen nicht als Antworten.',
};
export default autoReplies;

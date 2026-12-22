import type { Messages } from '../en';

const overview: Messages['overview'] = {
    title: 'Übersicht',
    refresh: 'Aktualisieren',
    live: {
        connected: 'Live',
        connecting: 'Verbindung wird hergestellt…',
        disconnected: 'Offline',
        // Raw API values, shown as they are in English.
        kinds: {
            text: 'Text',
            image: 'Bild',
            video: 'Video',
            audio: 'Audio',
            document: 'Dokument',
            sticker: 'Sticker',
            location: 'Standort',
            contacts: 'Kontaktkarte',
            interactive: 'interaktiv',
            template: 'Vorlage',
            reaction: 'Reaktion',
            revoked: 'gelöschte Nachricht',
            media_placeholder: 'Medien',
            unsupported: 'nicht unterstützte Nachricht',
        },
    },
    ops: {
        unavailable: 'Betriebsübersicht nicht verfügbar',
        nothingToShow:
            'Für Ihre Rolle gibt es keine Vorgänge zu verfolgen. Bitten Sie einen Admin um Zugriff auf Kampagnen oder Unterhaltungen.',
        loadFailed: 'Die Übersicht konnte nicht aktualisiert werden: {message}',
        campaigns: {
            empty: 'Keine Kampagne wird gesendet, ist pausiert oder geplant.',
            all: 'Alle Kampagnen',
            spam: '{count} Spam-/Qualitätsfehler|{count} Spam-/Qualitätsfehler',
            pause: 'Pausieren',
            scheduledFor: 'Beginnt {at}',
            perSecond: '{rate}/s',
        },
    },
    home: {
        greeting: {
            morning: 'Guten Morgen, {name}',
            afternoon: 'Guten Tag, {name}',
            evening: 'Guten Abend, {name}',
        },
        heading: {
            waiting:
                '{greeting}. {count} Sache wartet auf Sie|{greeting}. {count} Dinge warten auf Sie',
            calm: '{greeting}. Nichts wartet auf Sie',
        },
        list: {
            title: 'Wartet auf Sie',
            emptyTitle: 'Gerade wartet nichts auf Sie',
            emptyBody: 'Was Sie braucht, erscheint hier, sobald es passiert.',
            dismiss: 'Ausblenden',
        },
        figures: {
            title: 'Letzte 7 Tage',
            compare: 'Im Vergleich zu den 7 Tagen davor',
            inbound: 'Eingehende Nachrichten',
            firstResponse: 'Zeit bis zur ersten Antwort',
            readRate: 'Leserate der Kampagnen',
            aiOnly: 'Allein von der KI beantwortet',
            closed: 'Geschlossene Unterhaltungen',
            points: '{points} Pkt.',
            faster: '{percent} schneller',
            slower: '{percent} langsamer',
            same: 'Unverändert',
        },
        cards: {
            sending: 'Wird gerade gesendet',
            news: 'Neues von Meta',
            newsEmpty: 'Keine Neuigkeiten von Meta in den letzten 7 Tagen.',
            times: '{count}-mal|{count}-mal',
            left: 'noch {time}',
        },
        rows: {
            people: '{count} Kunde wartet auf eine Person|{count} Kunden warten auf eine Person',
            unassigned:
                '{count} Unterhaltung ist niemandem zugewiesen|{count} Unterhaltungen sind niemandem zugewiesen',
            longest: 'Am längsten wartet jemand seit {age}',
            accountStatus: {
                error: 'WhatsApp-Konto „{name}“ meldet einen Fehler',
                disabled: 'WhatsApp-Konto „{name}“ ist deaktiviert',
                disconnected: 'WhatsApp-Konto „{name}“ ist getrennt',
            },
            tokenExpires: 'Das Zugriffstoken von „{name}“ läuft am {date} ab',
            accountCheck: 'WhatsApp-Konto „{name}“ prüfen',
            budget: 'Das monatliche KI-Budget ist aufgebraucht ({spent} von {limit}); KI-Antworten sind pausiert',
            budgetNoLimit:
                'Das monatliche KI-Budget ist aufgebraucht ({spent} ausgegeben); KI-Antworten sind pausiert',
            campaignPaused: 'Kampagne „{name}“ ist pausiert',
            campaignsFailed:
                '{count} Kampagne ist heute fehlgeschlagen|{count} Kampagnen sind heute fehlgeschlagen',
            runs: '{count} Automationslauf ist in den letzten 24 Stunden fehlgeschlagen|{count} Automationsläufe sind in den letzten 24 Stunden fehlgeschlagen',
            jobs: '{count} Hintergrundjob hat keine Wiederholungen mehr|{count} Hintergrundjobs haben keine Wiederholungen mehr',
            mfa: 'Zwei-Schritt-Verifizierung einschalten',
            mfaDetail:
                'Dann reicht ein gestohlenes Passwort allein nicht zur Anmeldung.',
            setup: 'Einrichtung des Arbeitsbereichs abschließen',
            sector: 'Vorschläge für Ihre Branche',
        },
        actions: {
            inbox: 'Posteingang öffnen',
            assign: 'Zuweisen',
            channels: 'Kanäle öffnen',
            templates: 'Vorlagen öffnen',
            aiUsage: 'KI-Nutzung',
            campaign: 'Kampagne öffnen',
            campaigns: 'Kampagnen öffnen',
            automations: 'Automationen öffnen',
            jobs: 'Fehlgeschlagene Jobs prüfen',
            mfa: 'Jetzt einrichten',
            setup: 'Einrichtung fortsetzen',
            sector: 'Vorschläge ansehen',
        },
        age: {
            minutes: '{count} Minute|{count} Minuten',
            hours: '{count} Stunde|{count} Stunden',
            days: '{count} Tag|{count} Tagen',
        },
        summary: {
            campaign: '„{name}“ steht bei {percent} %.',
            aiOnly: 'In den letzten 7 Tagen hat die KI {count} Unterhaltung allein beantwortet.|In den letzten 7 Tagen hat die KI {count} Unterhaltungen allein beantwortet.',
            waiting: '{name} wartet seit {age}.',
        },
    },
    error: {
        title: 'Diese Seite konnte nicht geladen werden',
        body: 'Versuchen Sie es gleich noch einmal. Falls es weiterhin passiert, wenden Sie sich an den Support.',
        reference: '(Referenz {digest})',
    },
};
export default overview;

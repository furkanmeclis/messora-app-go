import type { Messages } from '../en';

const dashboard: Messages['dashboard'] = {
    title: 'Übersicht',
    greeting: {
        morning: 'Guten Morgen, {name}',
        afternoon: 'Guten Tag, {name}',
        evening: 'Guten Abend, {name}',
    },
    greetingPlain: {
        morning: 'Guten Morgen',
        afternoon: 'Guten Tag',
        evening: 'Guten Abend',
    },
    heading: {
        waiting:
            '{greeting}. {count} Sache wartet auf Sie|{greeting}. {count} Dinge warten auf Sie',
        calm: '{greeting}. Nichts wartet auf Sie',
    },
    summary: {
        campaign: '„{name}“ steht bei {percent} %.',
        aiOnly: 'In den letzten 7 Tagen hat die KI {count} Unterhaltung allein beantwortet.|In den letzten 7 Tagen hat die KI {count} Unterhaltungen allein beantwortet.',
        waiting: '{name} wartet seit {age}.',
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
    live: {
        connected: 'Aktuell, live',
        connecting: 'Verbindung wird hergestellt…',
        disconnected: 'Offline, Aktualisierung alle paar Sekunden',
    },
    unavailable: 'Die Übersicht konnte nicht geladen werden',
    nothingToShow:
        'Ihre Rolle hat keine Abläufe zu verfolgen. Bitten Sie einen Admin um Zugriff auf Kampagnen oder Unterhaltungen.',
    protect: {
        title: 'Schützen Sie Ihr Konto',
        body: 'Schalten Sie die Zwei-Faktor-Anmeldung ein, damit ein gestohlenes Passwort nicht genügt.',
    },
    alerts: {
        failedJobs:
            '{count} Hintergrundjob hat alle Wiederholungen aufgebraucht.|{count} Hintergrundjobs haben alle Wiederholungen aufgebraucht.',
        accountStatus: {
            error: 'Das WhatsApp-Konto hat ein Problem',
            disabled: 'Das WhatsApp-Konto ist deaktiviert',
            disconnected: 'WhatsApp ist getrennt',
            active: 'Das WhatsApp-Konto ist aktiv',
        },
        tokenExpires: 'Das Zugriffstoken läuft am {date} ab',
        budget: 'Das monatliche KI-Budget ist aufgebraucht; KI-Antworten sind pausiert.',
        accountCheck: 'WhatsApp-Konto prüfen',
        failedJobsWhere: 'Im Web-Panel ansehen',
    },
    campaigns: {
        title: 'Kampagnen',
        all: 'Alle Kampagnen',
        progress: '{percent} % · {done} von {total}',
        rate: '{rate}/s',
        eta: 'noch {time}',
        spam: '{count} Nachricht an Metas Versandgrenze (131048)|{count} Nachrichten an Metas Versandgrenze (131048)',
        pause: 'Pausieren',
        pausing: 'Wird pausiert…',
        paused: 'Kampagne pausiert',
        scheduledFor: 'Beginnt {at}',
        status: {
            draft: 'Entwurf',
            scheduled: 'Geplant',
            preparing: 'Wird vorbereitet',
            running: 'Wird gesendet',
            paused: 'Pausiert',
            paused_limit: 'Wartet auf das Nachrichtenlimit',
            completed: 'Abgeschlossen',
            cancelled: 'Abgebrochen',
            failed: 'Fehlgeschlagen',
        },
        counts: {
            read: 'Gelesen',
            delivered: 'Zugestellt',
            sent: 'Gesendet',
            unknown: 'Unbekannt',
            failed: 'Fehlgeschlagen',
            skipped: 'Übersprungen',
        },
    },
    shortcuts: 'Verknüpfungen',
    units: { s: 's', m: 'Min.', h: 'Std.', d: 'T' },
    showAll: 'Alle anzeigen ({count})',
    showFewer: 'Weniger anzeigen',
    times: '{count}-mal',
    news: 'Von Meta, letzte 7 Tage',
    attention: {
        title: 'Braucht Aufmerksamkeit',
        calm: 'Alles in Ordnung',
        calmBody: 'Probleme und wartende Kunden erscheinen hier von selbst.',
        awaiting:
            '{count} Kunde wartet auf eine Person|{count} Kunden warten auf eine Person',
        failedRuns:
            '{count} Automationslauf ist in den letzten 24 Stunden fehlgeschlagen|{count} Automationsläufe sind in den letzten 24 Stunden fehlgeschlagen',
        unassigned:
            '{count} Unterhaltung ist niemandem zugewiesen|{count} Unterhaltungen sind niemandem zugewiesen',
        longest: 'Am längsten wartet jemand seit {age}',
        campaignPaused: 'Kampagne „{name}“ ist pausiert',
        campaignsFailed:
            '{count} Kampagne ist heute fehlgeschlagen|{count} Kampagnen sind heute fehlgeschlagen',
        setup: 'Einrichtung des Arbeitsbereichs abschließen',
        setupWhere: 'Im Web-Panel fortsetzen',
    },
};
export default dashboard;

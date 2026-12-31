import type { Messages } from '../en';

const clickfix: Messages['clickfix'] = {
<<<<<<< HEAD
    suggest: {
        title: 'Support-Anfragen an einem Ort bündeln?',
        line: 'Sie brauchen einen vollständigen Support-Posteingang? ClickFix lässt sich ohne Programmierung mit Messora verbinden.',
        price: 'Die Verbindung ist kostenlos; ein Messora-Tarif ist kostenpflichtig.',
        open: 'Verbindung ansehen',
        dismiss: 'ClickFix-Vorschlag ausblenden',
    },
=======
>>>>>>> origin/main
    connect: {
        metaTitle: 'ClickFix verbinden',
        title: 'ClickFix möchte sich mit Ihren WhatsApp-Nummern in Messora verbinden',
        about: 'ClickFix ist eine KI-gestützte Kundensupport-Plattform, die Anfragen aus WhatsApp, E-Mail, Webchat und anderen Kanälen in einem Posteingang bündelt.',
        organization: 'ClickFix-Organisation',
        organizationHint:
            'Der von ClickFix übermittelte Name. Stimmen Sie nur zu, wenn Sie die Verbindung selbst gestartet haben.',
        workspace: 'Arbeitsbereich',
        switch: 'Anderen Arbeitsbereich verwenden',
        test: 'Test',
        accessTitle: 'Was ClickFix auf den freigegebenen Nummern kann',
        access: {
            read: 'Unterhaltungen, Nachrichten, Dateien und Kontakte dieser Nummern sehen',
            write: 'Kunden schreiben und genehmigte Vorlagen senden',
            close: 'Unterhaltungen schließen und wieder öffnen; das ist auf beiden Seiten sichtbar',
            never: 'Ihre anderen Nummern, Kampagnen, Abrechnung und Mitglieder bleiben verschlossen.',
        },
        replaces:
            'Diese Organisation ist bereits verbunden. Die neue Verbindung ersetzt die alte, sobald ClickFix die Einrichtung abgeschlossen hat.',
        planTitle: 'Ihr Plan enthält diese Verbindung nicht',
        planBody:
            'Die Verbindung nutzt die öffentliche API und Webhooks. Wählen Sie einen Plan mit beidem und kehren Sie dann zu ClickFix zurück.',
        planButton: 'Pläne ansehen',
        installTitle: 'Installieren Sie zuerst die ClickFix-Erweiterung',
        installBody:
            'Sie ist mit einem kostenpflichtigen Messora-Plan kostenlos. Ihre Anfrage bleibt 30 Minuten gespeichert; nach der Installation geht es hier weiter.',
        installButton: 'ClickFix im Market öffnen',
        noNumbers:
            'Dieser Arbeitsbereich hat noch keine WhatsApp-Nummer. Verbinden Sie zuerst eine und beginnen Sie dann in ClickFix erneut.',
        support: 'In Support-Sitzungen können keine Apps verbunden werden.',
        approve: 'Verbinden',
        approving: 'Wird verbunden …',
        deny: 'Abbrechen',
        redirect: 'Danach kehren Sie zu ClickFix (getclickfix.com) zurück.',
        errorTitle: 'ClickFix konnte nicht verbunden werden',
        noPermission:
            'Nur Mitglieder, die Erweiterungen verwalten dürfen, können ClickFix verbinden. Bitten Sie einen Administrator dieses Arbeitsbereichs.',
        toPanel: 'Zum Panel',
    },
    numbers: {
        title: 'Für ClickFix freigegebene Nummern',
        hint: 'Auf diesen Nummern können Mitarbeitende beider Seiten immer schreiben.',
        inUse: 'Für eine andere Verbindung freigegeben',
        owner: 'Wer soll automatisch antworten?',
        ownerHint:
            'Nur eine Seite antwortet automatisch, damit ein Kunde nie zwei Antworten erhält. Schaltflächen von Messora-Nachrichten funktionieren immer in Messora.',
        owners: { messora: 'Messora', clickfix: 'ClickFix', off: 'Niemand' },
        advanced: 'Erweitert',
        ai: 'KI-Antworten',
        automations: 'Automatisierungen (Begrüßung, außerhalb der Zeiten)',
    },
    panel: {
        title: 'Verbindungen',
        empty: 'Noch keine ClickFix-Organisation ist verbunden. Starten Sie die Verbindung in ClickFix: Kanäle → WhatsApp → Messora.',
        open: 'ClickFix öffnen',
        waiting: '{organization} wartet auf die Verbindung.',
        continue: 'Weiter',
        since: 'Verbunden seit {date}',
        save: 'Speichern',
        saved: 'Gespeichert. ClickFix wurde informiert.',
        disconnect: 'Trennen',
        disconnectTitle: '{organization} trennen?',
        disconnectBody:
            'ClickFix sieht und beantwortet die Unterhaltungen dieser Nummern nicht mehr. Ihre Unterhaltungen und Nachrichten bleiben in Messora, und Messora antwortet wieder automatisch.',
        disconnected: 'Getrennt.',
    },
    thread: {
        byClickfix: 'Automatische Antworten durch ClickFix',
        pause: 'Automatische Antworten anhalten',
        pauseHint:
            'Die KI und die Automatisierungen von Messora und ClickFix schweigen in dieser Unterhaltung.',
        resume: 'Automatische Antworten fortsetzen',
        resumeHint:
            'Die automatischen Antworten beider Seiten wurden angehalten, weil ein Mitarbeiter geschrieben hat. Sie laufen auch von selbst weiter, wenn die Unterhaltung geschlossen wird und der Kunde erneut schreibt.',
        paused: 'Automatische Antworten sind angehalten.',
        resumed: 'Automatische Antworten laufen wieder.',
    },
    advanced: {
        title: 'Inzwischen hat jemand anderes geantwortet',
        body: '{author} hat dem Kunden geschrieben, während Sie tippten. Ihre Nachricht wurde nicht gesendet.',
        send: 'Trotzdem senden',
        back: 'Zurück zu meiner Nachricht',
    },
    authors: {
        ai: 'KI',
        automation: 'Automatisierung',
        phone: 'WhatsApp-Business-App',
    },
};

export default clickfix;

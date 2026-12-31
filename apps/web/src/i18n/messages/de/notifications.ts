import type { Messages } from '../en';

const notifications: Messages['notifications'] = {
    waiting: {
        title: 'Wartende Kunden',
        description:
            'Ihr Team erfährt, wenn eine Antwort zu lange dauert: einmal je Wartezeit. Jede Person kann diese Benachrichtigungen für sich abschalten.',
        late: 'Ein Kunde wartet zu lange',
        lateHint:
            'Geht an die zuständige Person. Diese Zeit bestimmt auch, was der Posteingang als überfällig markiert.',
        untaken: 'Niemand hat die Unterhaltung übernommen',
        untakenHint:
            'Geht an die Mitglieder der Abteilung, ohne Abteilung an alle, die antworten können. Übergibt die KI einen Kunden, geht diese Benachrichtigung sofort hinaus und wird nach einer Stunde einmal wiederholt. Zwei Stunden bevor das 24-Stunden-Fenster eines wartenden Kunden endet, folgt eine letzte Warnung.',
        after: 'Nach wie vielen Minuten',
        minutes: 'Minuten',
    },
    title: 'Benachrichtigungen',
    description: 'Alles, was in diesem Workspace für Sie passiert ist.',
    bell: 'Benachrichtigungen',
    unread: '{count} ungelesene Benachrichtigung|{count} ungelesene Benachrichtigungen',
    tabs: {
        notifications: 'Benachrichtigungen',
        activity: 'Live-Aktivität',
    },
    filter: {
        all: 'Alle',
        unread: 'Ungelesen',
    },
    markAllRead: 'Alle als gelesen markieren',
    allRead: 'Alle Benachrichtigungen sind als gelesen markiert',
    markRead: 'Als gelesen markieren',
    open: 'Öffnen',
    live: {
        messages: '{count} neue Nachricht|{count} neue Nachrichten',
        others: '{count} neue Benachrichtigung|{count} neue Benachrichtigungen',
    },
    seeAll: 'Alle Benachrichtigungen anzeigen',
    settings: 'Benachrichtigungseinstellungen',
    empty: 'Sie sind auf dem neuesten Stand.',
    emptyUnread: 'Keine ungelesenen Benachrichtigungen.',
    loadMore: 'Mehr laden',
    loadFailed: 'Benachrichtigungen konnten nicht geladen werden.',
    times: '×{count}',
    groups: {
        today: 'Heute',
        yesterday: 'Gestern',
        earlier: 'Früher',
    },
    categories: {
        routines: 'Was Ora selbst erledigt',
        assistant: 'Ora',
        compliance: 'Compliance (İYS)',
        inbox: 'Posteingang',
        campaigns: 'Kampagnen',
        contacts: 'Kontakte',
        automations: 'Automatisierungen',
        channels: 'Kanäle',
        billing: 'Tarif und Abrechnung',
        support: 'Support',
        security: 'Sicherheit',
        approvals: 'Freigaben',
        templates: 'Vorlagen',
        ai: 'KI',
        departments: 'Abteilungen',
    },
    kinds: {
        'routine.summary': 'Wenn die Zusammenfassung von Ora da ist',
        'routine.result': 'Wenn Ora eine Aufgabe erledigt hat',
        'routine.suggestions': 'Wenn Ora Vorschläge für die KI-Profile hat',
        'routine.problem': 'Wenn Ora eine Aufgabe nicht erledigen konnte',
        'iys.opt_out': 'Ein Widerspruch ist an İYS zu melden',
        'iys.report_due': 'İYS-Meldungen sind kurz vor der Frist',
        'iys.report_failed': 'Eine İYS-Meldung konnte nicht gesendet werden',
        'iys.connection_failed': 'Die İYS-Verbindung funktioniert nicht mehr',
        'conversation.assigned': 'Mir wird eine Unterhaltung zugewiesen',
        'conversation.waiting': 'Mein Kunde wartet zu lange',
        'conversation.ai_handoff': 'Die KI übergibt einen Kunden an das Team',
        'conversation.unassigned': 'Niemand hat eine Unterhaltung übernommen',
        'conversation.bulk_handover':
            'Unterhaltungen eines Teammitglieds werden mir übergeben',
        'conversation.message': 'Neue Nachricht in meiner Unterhaltung',
        'note.mention': 'Jemand erwähnt mich in einer Notiz',
        'conversation.handoff': 'Eine Unterhaltung wird an mich übergeben',
        'campaign.awaiting_approval':
            'Ein über die API erstellter Entwurf wartet auf Freigabe',
        'campaign.finished': 'Eine Kampagne ist abgeschlossen',
        'campaign.failed': 'Eine Kampagne stoppt mit einem Fehler',
        'campaign.resumed':
            'Eine Kampagne geht weiter, nachdem WhatsApp wieder verbunden ist',
        'campaign.category_changed':
            'Wenn eine Kampagne auf Bestätigung wartet, weil sich die Kategorie der Vorlage geändert hat',
        'campaign.not_resumed':
            'Eine Kampagne geht nicht weiter, obwohl WhatsApp wieder verbunden ist',
        'answer_review.on': 'Antworten des Teams werden ab jetzt bewertet',
        'answer_review.objection': 'Jemand widerspricht einer Bewertung',
        'answer_review.decided': 'Über meinen Einwand wurde entschieden',
        'assistant.colleague_question': 'Jemand aus dem Team fragt mich etwas',
        'assistant.colleague_answer':
            'Meine Frage ans Team wurde beantwortet oder ist abgelaufen',
        'assistant.team_question': 'Die KI stellt dem Team eine Frage',
        'assistant.file_ready': 'Eine von Ora erstellte Datei ist fertig',
        'assistant.file_failed': 'Ora konnte eine Datei nicht erstellen',
        'import.finished': 'Ein Kontaktimport ist abgeschlossen',
        'automation.failed': 'Eine Automatisierung schlägt fehl',
        'channel.disconnected': 'WhatsApp wird getrennt',
        'channel.sync_failed':
            'WhatsApp-Daten vom Telefon wurden nicht übertragen',
        'plan.limit_approaching': 'Ein Tariflimit ist fast erreicht',
        'plan.limit_reached': 'Ein Tariflimit ist erreicht',
        'billing.payment_due': 'Eine Zahlung ist fällig',
        'billing.payment_failed': 'Eine Zahlung schlägt fehl',
        'billing.extension_pause': 'Erweiterungen werden bald pausiert',
        'support.reply': 'Der Support antwortet auf meine Anfrage',
        'security.new_login': 'Neue Anmeldung bei meinem Konto',
        'approval.requested': 'Jemand bittet um meine Freigabe',
        'approval.decided': 'Über meine Freigabeanfrage wurde entschieden',
        'template.approved': 'Eine Vorlage wurde genehmigt',
        'template.rejected': 'Eine Vorlage wurde abgelehnt',
        'template.paused': 'Meta hat eine Vorlage pausiert',
        'template.disabled': 'Meta hat eine Vorlage deaktiviert',
        'template.quality_dropped': 'Die Qualität einer Vorlage ist gesunken',
        'template.category_changed': 'Meta ändert die Kategorie einer Vorlage',
        'ai.access_lost': 'Das Unternehmen verliert den KI-Zugang',
        'classifier.unavailable':
            'Ihr eigenes Routing-System antwortet nicht mehr',
        'conversation.transferred_in':
            'Ein Gespräch wird an meine Abteilung oder an mich übergeben',
        'ticket.assigned': 'Mir wird ein Ticket zugewiesen',
        'ticket.customer_replied': 'Der Kunde schreibt zu meinem Ticket',
        'sla.warning': 'Ein Antwort- oder Lösungsziel naht',
        'sla.breached': 'Ein Antwort- oder Lösungsziel wurde verfehlt',
        'conversation.window_closing':
            'Das 24-Stunden-Fenster eines Kunden schließt sich',
        'note.department_mention': 'Eine Notiz erwähnt meine Abteilung',
        'partner.credit_low': 'Credits eines Kunden werden knapp (Anbieter)',
        'partner.sends_failed': 'Viele Sendungen schlagen fehl (Anbieter)',
    },
    channels: {
        in_app: 'Im Panel',
        push: 'Browser-Push',
        mobile_push: 'Mobile App',
        email: 'E-Mail',
    },
    locked: 'Immer an',
    defaultHint: 'Standard: {value}',
    on: 'an',
    off: 'aus',
    prefs: {
        title: 'Benachrichtigungen',
        description: 'Wählen Sie, worüber und wo Sie informiert werden.',
        matrix: 'Was möchten Sie wo erhalten?',
        event: 'Ereignis',
        matrixHint:
            'Ihre Auswahl gilt nur in diesem Workspace. Alles, was Sie unverändert lassen, folgt dem Standard des Workspace.',
        saved: 'Benachrichtigungseinstellungen gespeichert.',
        save: 'Speichern',
        reset: 'Standards des Workspace verwenden',
        digest: {
            title: 'Wie oft sollen E-Mails kommen?',
            hint: 'Gilt für die Ereignisse, bei denen oben E-Mail aktiviert ist. Panel- und Push-Benachrichtigungen bleiben gleich.',
            immediate: 'Sofort',
            hourly: 'Stündlich',
            daily: 'Einmal am Tag',
            immediateHint: 'Eine eigene E-Mail für jedes Ereignis.',
            hourlyHint: 'Die Ereignisse der letzten Stunde in einer E-Mail.',
            dailyHint:
                'Die Ereignisse des Tages jeden Morgen um 08:00 Uhr in einer E-Mail.',
            none: 'Oben ist für kein Ereignis E-Mail aktiviert, daher werden keine E-Mails gesendet.',
            default: 'Firmenstandard',
        },
        quiet: {
            title: 'Ruhezeiten',
            hint: 'Keine Browser- oder Mobile-Push-Benachrichtigungen und keine sofortigen E-Mails in diesem Zeitraum ({timezone}). Sie werden nach den Ruhezeiten zugestellt; das Panel zeigt weiterhin alles an.',
            enable: 'Ruhezeiten verwenden',
            from: 'Von',
            to: 'Bis',
        },
    },
    mobile: {
        title: 'Mobile App',
        description:
            'Benachrichtigungen auf den Smartphones und Tablets, auf denen Sie in der Messora-App angemeldet sind.',
        previews: 'Nachrichtenvorschau anzeigen',
        previewsHint:
            'Aus: Der Sperrbildschirm zeigt nur „Sie haben eine neue Benachrichtigung“. An: Er zeigt Titel und Text, etwa die Nachricht des Kunden.',
        devices:
            '{count} Gerät empfängt Push-Benachrichtigungen.|{count} Geräte empfangen Push-Benachrichtigungen.',
        noDevices:
            'Kein angemeldetes Gerät empfängt Push-Benachrichtigungen. Melden Sie sich in der Messora-App an und erlauben Sie Benachrichtigungen.',
        manage: 'Geräte verwalten',
    },
    push: {
        title: 'Push-Benachrichtigungen',
        description:
            'Werden Sie auf diesem Gerät benachrichtigt, auch wenn Messora nicht geöffnet ist. Funktioniert in Chrome, Edge, Firefox und Safari (macOS sowie iOS, wenn zum Home-Bildschirm hinzugefügt).',
        unavailable:
            'Push-Benachrichtigungen sind für Messora noch nicht eingerichtet.',
        unsupported:
            'Dieser Browser unterstützt keine Push-Benachrichtigungen.',
        denied: 'Benachrichtigungen sind für diese Website blockiert. Erlauben Sie sie in Ihren Browsereinstellungen und versuchen Sie es dann erneut.',
        enable: 'Für dieses Gerät einschalten',
        disable: 'Für dieses Gerät ausschalten',
        enabled: 'Push-Benachrichtigungen sind für dieses Gerät eingeschaltet.',
        test: 'Test senden',
        testSent:
            'Eine Testbenachrichtigung wurde an {count} Gerät gesendet.|Eine Testbenachrichtigung wurde an {count} Geräte gesendet.',
        testNone: 'Kein Gerät hat den Test empfangen.',
        devices: 'Geräte',
        noDevices: 'Noch kein Gerät empfängt Push-Benachrichtigungen.',
        thisDevice: 'Dieses Gerät',
        remove: 'Entfernen',
        removed: 'Gerät entfernt.',
        lastUsed: 'Zuletzt verwendet {time}',
        neverUsed: 'Noch nicht verwendet',
    },
    workspace: {
        tab: 'Benachrichtigungen',
        title: 'Standardbenachrichtigungen',
        description:
            'Was Mitglieder erhalten, wenn sie nichts anderes gewählt haben. Jede Person kann ihre eigenen unter Konto → Benachrichtigungen ändern.',
        saved: 'Standardbenachrichtigungen gespeichert.',
        catalog: 'Messora-Standard',
    },
    admin: {
        title: 'Web-Push',
        description:
            'Das VAPID-Schlüsselpaar, mit dem Browser sich anmelden. Der private Schlüssel wird versiegelt gespeichert und nie angezeigt.',
        enabled: 'Web-Push ist an',
        subject: 'Kontakt für Push-Dienste',
        subjectHint: 'Eine mailto:-Adresse oder eine https://-URL.',
        publicKey: 'Öffentlicher Schlüssel',
        notConfigured:
            'Noch kein Schlüsselpaar: Beim Speichern wird eines erstellt.',
        regenerate: 'Neues Schlüsselpaar erstellen',
        regenerateHint:
            'Browser, die mit dem alten Schlüssel angemeldet sind, erhalten keine Benachrichtigungen mehr, bis sie sie erneut einschalten.',
        saved: 'Web-Push-Einstellungen gespeichert.',
    },
    mobileAdmin: {
        title: 'Mobile Push',
        description:
            'Benachrichtigungen an die mobile Messora-App laufen über den Push-Dienst von Expo (FCM und APNs). Das Zugriffstoken wird versiegelt gespeichert und nie angezeigt.',
        enabled: 'Mobile Push ist an',
        accessToken: 'Expo-Zugriffstoken',
        accessTokenHint:
            'Erforderlich, wenn die erweiterte Push-Sicherheit für das Expo-Projekt aktiviert ist (Expo → Project settings → Access tokens).',
        tokenSet: 'Ein Zugriffstoken ist gespeichert.',
        tokenUnset: 'Kein Zugriffstoken gespeichert.',
        clearToken: 'Zugriffstoken entfernen',
        saved: 'Mobile-Push-Einstellungen gespeichert.',
    },
    platformPage: {
        nav: 'Benachrichtigungen und E-Mail',
        title: 'Benachrichtigungseinstellungen',
        description:
            'Die drei Wege, auf denen Messora Personen erreicht: E-Mail, Browser und mobile App.',
    },
};

export default notifications;

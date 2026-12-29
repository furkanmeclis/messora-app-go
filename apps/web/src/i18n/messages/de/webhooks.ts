import type { Messages } from '../en';

const webhooks: Messages['webhooks'] = {
    pausedEvent: 'pausiert',
    title: 'Webhooks',
    description:
        'Messora sendet signierte HTTPS-Anfragen an diese URLs, wenn Ereignisse eintreten. Prüfen Sie den Header Messora-Signature mit dem Secret des Endpunkts.',
    secret: {
        notice: 'Kopieren Sie das Signatur-Secret jetzt. Zu Ihrer Sicherheit wird es nicht erneut angezeigt. Prüfen Sie damit den Header Messora-Signature jeder Anfrage.',
        label: 'Signatur-Secret',
        copy: 'Secret kopieren',
        copied: 'Secret kopiert',
    },
    fields: {
        url: 'URL',
        urlPlaceholder: 'https://example.com/hooks/messora',
        urlHint: 'Nur HTTPS. Adressen in privaten Netzwerken werden abgelehnt.',
        description: 'Beschreibung',
        descriptionPlaceholder: 'CRM-Synchronisierung',
        events: 'Ereignisse',
        active: 'Aktiv',
    },
    add: {
        button: 'Endpunkt hinzufügen',
        title: 'Webhook-Endpunkt hinzufügen',
        description: 'Wählen Sie die Ereignisse, die diese URL empfangen soll.',
        done: 'Fertig',
    },
    edit: {
        title: 'Webhook-Endpunkt bearbeiten',
        description: 'Änderungen gelten für ab jetzt ausgelöste Ereignisse.',
    },
    columns: {
        endpoint: 'Endpunkt',
        events: 'Ereignisse',
        status: 'Status',
        secret: 'Secret',
    },
    active: 'Aktiv',
    disabled: 'Deaktiviert',
    deliveries: 'Zustellungen',
    moreActions: 'Weitere Aktionen',
    sendTest: 'Testereignis senden',
    enable: 'Aktivieren',
    disable: 'Deaktivieren',
    rotateSecret: 'Secret erneuern',
    confirmRotateTitle: 'Signatur-Secret erneuern?',
    confirmRotateBody:
        'Ein neues Secret wird ausgestellt. Während der Übergangszeit wird jede Zustellung mit beiden Secrets signiert (zwei v1-Werte), sodass Sie Ihren Empfänger ohne Ereignisverlust aktualisieren können; danach funktioniert das alte Secret nicht mehr, auch nicht für Wiederholungen früherer Ereignisse.',
    grace: 'Altes Secret gültig lassen für',
    graceNone: 'Keine Übergangszeit (endet sofort)',
    graceDay: '24 Stunden',
    grace3: '3 Tage',
    graceWeek: '7 Tage',
    previousUntil: 'Vorheriges Secret gültig bis {date}',
    failing:
        '{count} fehlgeschlagener Versuch in Folge|{count} fehlgeschlagene Versuche in Folge',
    disabledAt: 'Ausgeschaltet am {date}',
    reEnable: 'Wieder aktivieren',
    confirmDeleteTitle: 'Diesen Endpunkt löschen?',
    confirmDeleteBody:
        'Auch sein Zustellprotokoll wird gelöscht. Ereignisse werden nicht mehr an diese URL gesendet.',
    rotate: 'Erneuern',
    newSecret: 'Neues Signatur-Secret',
    empty: 'Noch keine Webhook-Endpunkte',
    emptyHint:
        'Fügen Sie einen Endpunkt hinzu, um Nachrichten, Änderungen an Unterhaltungen und Kampagnenergebnisse an ein anderes System zu übertragen.',
    deliveryStatuses: {
        succeeded: 'erfolgreich',
        failed: 'fehlgeschlagen',
        retrying: 'wird wiederholt',
        pending: 'ausstehend',
        delivering: 'wird zugestellt',
    },
    attempts: '{count} Versuch|{count} Versuche',
    nextTry: 'Nächster Versuch {time}',
    eventColumn: 'Ereignis',
    attemptsColumn: 'Versuche',
    responseColumn: 'Antwort',
    whenColumn: 'Wann',
    details: 'Details',
    redeliver: 'Erneut zustellen',
    event: 'Ereignis {id}',
    log: {
        title: 'Zustellprotokoll',
        status: 'Status',
        allStatuses: 'Alle Status',
        succeeded: 'Erfolgreich',
        failed: 'Fehlgeschlagen',
        retrying: 'Wird wiederholt',
        pending: 'Ausstehend',
        refresh: 'Aktualisieren',
        empty: 'Noch keine Zustellungen. Senden Sie ein Testereignis, um den Endpunkt auszuprobieren.',
    },
    groups: {
        messages: 'Nachrichten',
        conversations: 'Unterhaltungen',
        campaigns: 'Kampagnen',
        contacts: 'Kontakte',
        templates: 'Vorlagen',
        partner: 'Partner-API',
        other: 'Sonstige',
    },
    events: {
        message_received: 'Ein Kunde hat eine Nachricht gesendet.',
        message_auto_reply:
            'Es wurde entschieden oder korrigiert, ob eine Kundennachricht eine automatische Antwort ist.',
        message_status:
            'Eine von Ihnen gesendete Nachricht hat ihren Status geändert: gesendet, zugestellt, gelesen oder fehlgeschlagen.',
        conversation_assigned:
            'Eine Unterhaltung wurde jemandem zugewiesen oder die Zuweisung aufgehoben.',
        conversation_closed: 'Eine Unterhaltung wurde geschlossen.',
        conversation_reopened:
            'Eine geschlossene Unterhaltung wurde wieder geöffnet (von einer Person oder durch eine neue Kundennachricht).',
        campaign_scheduled:
            'Eine Kampagne wurde geplant oder ihre Zeit geändert.',
        campaign_unscheduled:
            'Die Planung einer Kampagne wurde entfernt; sie ist wieder ein Entwurf.',
        campaign_started:
            'Eine Kampagne hat mit dem Versand begonnen (einmal).',
        campaign_completed:
            'Eine Kampagne hat den Versand an alle Empfänger abgeschlossen.',
        campaign_failed: 'Eine Kampagne wurde wegen eines Fehlers gestoppt.',
        campaign_cancelled:
            'Eine Kampagne wurde vor dem Abschluss abgebrochen.',
        contact_created:
            'Ein Kontakt wurde im Panel oder über die API hinzugefügt.',
        contact_updated:
            'Ein Kontakt wurde im Panel oder über die API geändert.',
        contact_opted_out: 'Ein Kontakt hat Marketingnachrichten abbestellt.',
        contact_opted_in:
            'Ein Kontakt hat Marketingnachrichten wieder zugestimmt.',
        template_status:
            'Meta hat eine Nachrichtenvorlage genehmigt, abgelehnt, pausiert oder deaktiviert.',
        message_sent:
            'Meta hat die Benachrichtigung eines Unterkunden gesendet (ihre Credits werden belastet).',
        message_delivered:
            'Eine Benachrichtigung wurde an das Telefon des Empfängers zugestellt.',
        message_read: 'Der Empfänger hat eine Benachrichtigung gelesen.',
        message_failed:
            'Eine Benachrichtigung ist fehlgeschlagen (ihre Credits werden zurückerstattet).',
        credit_low:
            'Die Credits eines Unterkunden sind unter seinen Schwellenwert gefallen (einmal pro Unterschreitung).',
        credit_expired: 'Ein Teil der Credits eines Unterkunden ist verfallen.',
        recipient_opted_out:
            'Ein Empfänger hat sich abgemeldet (Stoppwort oder API).',
        reply_received:
            'Ein Empfänger hat geantwortet; die Antwort nennt den zugehörigen Unterkunden.',
        approval_requested:
            'Ein Mitglied hat um die Freigabe des Unternehmens gebeten (Vorlage erstellen oder bearbeiten).',
        approval_decided:
            'Eine Freigabeanfrage wurde genehmigt, abgelehnt oder genehmigt, aber ihre Aktion schlug fehl.',
        department_created: 'Eine Abteilung wurde erstellt.',
        department_updated:
            'Felder, Mitglieder oder Standardkennzeichen einer Abteilung haben sich geändert.',
        department_archived: 'Eine Abteilung wurde archiviert.',
        conversation_routed:
            'Ein Gespräch wurde durch das Routing einer Abteilung zugewiesen.',
        conversation_routing_requested:
            'Das Routing fragt Ihr eigenes System nach der Abteilung eines neuen Gesprächs.',
        conversation_transferred:
            'Ein Gespräch wurde an eine andere Abteilung übergeben.',
        ticket_created: 'Ein Ticket wurde eröffnet.',
        ticket_updated:
            'Betreff, Priorität, Abteilung oder Zuständige eines Tickets haben sich geändert.',
        ticket_status_changed: 'Der Status eines Tickets hat sich geändert.',
        sla_warning: 'Ein Antwort- oder Lösungsziel naht (SLA-Erweiterung).',
        sla_breached:
            'Ein Antwort- oder Lösungsziel wurde überschritten (SLA-Erweiterung).',
    },
    form: {
        unavailable:
            'Wird nicht zugestellt, solange die Erweiterung {extension} nicht aktiv ist.',
        steps: {
            address: 'Adresse',
            events: 'Ereignisse',
            summary: 'Zusammenfassung',
        },
        stepOf: 'Schritt {current} von {total}',
        next: 'Weiter',
        back: 'Zurück',
        create: 'Endpunkt hinzufügen',
        save: 'Änderungen speichern',
        urlErrors: {
            empty: 'Geben Sie die URL ein, die die Ereignisse empfängt.',
            invalid:
                'Geben Sie eine vollständige URL ein, z. B. https://example.com/hooks/messora.',
            scheme: 'Die URL muss mit https:// beginnen.',
            credentials:
                'Entfernen Sie Benutzername und Passwort aus der URL; prüfen Sie Anfragen stattdessen über die Signatur.',
        },
        insecure:
            'Verwenden Sie HTTPS. Einfache http://-Adressen funktionieren nur in Entwicklungsinstallationen und werden in der Produktion abgelehnt.',
        privateNetwork:
            'Diese Adresse liegt in einem privaten Netzwerk. Messora stellt dorthin nur zu, wenn Ihr Betreiber das Netzwerk freigibt (WEBHOOK_ALLOWED_CIDRS).',
        urlHint:
            'Messora sendet für jedes Ereignis eine signierte POST-Anfrage an diese URL.',
        descriptionHint:
            'Nur für Sie: wird in der Liste der Endpunkte angezeigt.',
        search: 'Ereignisse suchen',
        selectAll: 'Alle auswählen',
        selectedCount:
            '{count} Ereignis ausgewählt|{count} Ereignisse ausgewählt',
        groupCount: '{selected}/{total}',
        noMatch: 'Kein Ereignis entspricht „{query}“.',
        noneSelected: 'Wählen Sie mindestens ein Ereignis.',
        example: 'Beispiel-Payload',
        hideExample: 'Beispiel ausblenden',
        examplePayloadOf: 'Beispiel-Payload von {type}',
        copy: 'Kopieren',
        copied: 'Kopiert',
        summaryTitle: 'Prüfen und bestätigen',
        summaryUrl: 'URL',
        summaryDescription: 'Beschreibung',
        summaryNoDescription: 'Keine Beschreibung',
        summaryEvents: 'Ereignisse',
        activeHint:
            'Inaktive Endpunkte behalten ihre Einstellungen, empfangen aber keine Ereignisse.',
        createdTitle: 'Endpunkt hinzugefügt',
        createdBody:
            'Kopieren Sie das Signatur-Secret und senden Sie dann ein Testereignis, um Ihren Empfänger zu prüfen.',
        editSecret:
            'Das Signatur-Secret wird nicht erneut angezeigt. Erneuern Sie es, um ein neues zu erhalten.',
        rotate: 'Secret erneuern …',
        unsaved: 'Sie haben ungespeicherte Änderungen.',
    },
    test: {
        title: 'Testzustellung',
        intro: 'Sendet ein Ereignis webhook.test nur an diesen Endpunkt (auch wenn er inaktiv ist) und zeigt die Antwort Ihres Empfängers.',
        send: 'Test senden',
        sending: 'Warten auf Ihren Empfänger …',
        again: 'Erneut senden',
        ok: 'Ihr Empfänger hat geantwortet',
        failed: 'Die Zustellung ist fehlgeschlagen',
        retrying: 'Die Zustellung ist fehlgeschlagen und wird wiederholt',
        timeout:
            'Noch keine Antwort. Die Zustellung steht noch in der Warteschlange; prüfen Sie gleich das Zustellprotokoll.',
        status: 'Status',
        latency: 'Latenz',
        body: 'Antworttext',
        error: 'Fehler',
        noBody: 'Leerer Antworttext',
    },
    saved: 'Webhook gespeichert.',
    enabled: 'Webhook aktiviert.',
    disabledToast: 'Webhook deaktiviert.',
    deleted: 'Webhook gelöscht.',
    testQueued:
        'Testereignis in der Warteschlange. Es erscheint gleich im Zustellprotokoll.',
    redeliveryQueued: 'Zustellung erneut in die Warteschlange gestellt.',
};
export default webhooks;

import type { Messages } from '../en';

const apiKeys: Messages['apiKeys'] = {
    requiresExtension: 'Erfordert die Erweiterung {extension}',
    title: 'API-Schlüssel',
    description:
        'Zugangsdaten für Integrationen. Verwenden Sie sie als Authorization: Bearer msk_live_….',
    empty: 'Noch keine API-Schlüssel',
    emptyHint:
        'Erstellen Sie einen Schlüssel, um ein anderes System mit Messora zu verbinden.',
    columns: {
        name: 'Name',
        scopes: 'Berechtigungen',
        lastUsed: 'Zuletzt verwendet',
        expires: 'Läuft ab',
    },
    base: {
        title: 'Ihre API-Adresse',
        description:
            'Senden Sie Ihre Anfragen an diese Adresse. Ein Schlüssel öffnet nur diesen Arbeitsbereich; an der Adresse einer anderen Firma erhalten Sie 401.',
        copy: 'Basis-URL kopieren',
        copied: 'Basis-URL kopiert',
        sample: 'Schlüssel testen',
    },
    never: 'Nie',
    revoke: 'Widerrufen',
    revoked: 'API-Schlüssel widerrufen.',
    revokedMany:
        '{count} API-Schlüssel widerrufen.|{count} API-Schlüssel widerrufen.',
    revokeManyTitle:
        '{count} API-Schlüssel widerrufen?|{count} API-Schlüssel widerrufen?',
    create: {
        button: 'Schlüssel erstellen',
        title: 'API-Schlüssel erstellen',
        description:
            'Gewähren Sie nur die Berechtigungen, die die Integration benötigt.',
        copyNow:
            'Kopieren Sie den Schlüssel jetzt. Aus Sicherheitsgründen wird er nicht erneut angezeigt.',
        copyKey: 'Schlüssel kopieren',
        keyCopied: 'Schlüssel kopiert',
        done: 'Fertig',
        name: 'Name',
        namePlaceholder: 'CRM-Synchronisierung',
        expiresAfter: 'Läuft ab nach (Tagen)',
        expiresHint: 'Leer lassen für einen Schlüssel ohne Ablauf.',
        scopes: 'Berechtigungen',
        search: 'Berechtigung suchen',
        selectedCount:
            '{count} Berechtigung ausgewählt|{count} Berechtigungen ausgewählt',
    },
    /** What each permission allows; the same keys as the API's catalogue. */
    permissions: {
        'answer_reviews.decide':
            'Themen der Antwortbewertungen sehen und über Einwände entscheiden; nur im Panel',
        'knowledge.read': 'Ora-Wissensdatenbank ansehen',
        'knowledge.answer':
            'Fragen sehen und beantworten, die Ora nicht beantworten konnte; ohne das Recht, die Wissensdatenbank zu verwalten, wartet eine Antwort auf Freigabe',
        'knowledge.manage':
            'Quellen der Ora-Wissensdatenbank hinzufügen, aktualisieren und löschen',
        'iys.read':
            'İYS-Einstellungen, Widerspruchsmeldungen und Vorlagenprüfungen ansehen',
        'iys.manage':
            'İYS-Einstellungen ändern und İYS-Meldungen freigeben oder stornieren',
        'ai.manage':
            'Ora-Profile bearbeiten und, für vom Inhaber gewählte Personen, die Ora-Einstellungen',
        'ai.read': 'Ora-Einstellungen, Profile und Credit-Nutzung ansehen',
        'api_keys.manage': 'API-Schlüssel erstellen und widerrufen',
        'audit.read': 'Audit-Log ansehen',
        'automations.manage':
            'Automatisierungen erstellen, bearbeiten und ein-/ausschalten',
        'automations.read': 'Automatisierungen ansehen',
        'campaigns.create': 'Kampagnenentwürfe erstellen und bearbeiten',
        'campaigns.delete': 'Kampagnen löschen oder archivieren',
        'campaigns.pause': 'Kampagnen pausieren und abbrechen',
        'campaigns.read': 'Kampagnen und Statistiken ansehen',
        'campaigns.start': 'Kampagnen starten und fortsetzen',
        'channels.manage': 'WhatsApp-Konten verbinden und Zugangsdaten ändern',
        'channels.read': 'WhatsApp-Konten und Telefonnummern ansehen',
        'contacts.create': 'Kontakte erstellen',
        'contacts.delete': 'Kontakte löschen',
        'contacts.export': 'Kontakte exportieren',
        'contacts.import': 'Kontakte aus Dateien importieren',
        'contacts.read': 'Kontakte, Tags und Gruppen ansehen',
        'contacts.update': 'Kontakte, Tags, Gruppen und Notizen bearbeiten',
        'conversations.assign':
            'Unterhaltungen zuweisen, schließen und wieder öffnen',
        'conversations.read':
            'Eigene oder nicht zugewiesene Unterhaltungen ansehen',
        'conversations.read_all': 'Alle Unterhaltungen ansehen',
        'conversations.reply': 'Nachrichten in Unterhaltungen senden',
        'extensions.manage':
            'Erweiterungen aus dem Markt im Arbeitsbereich installieren und entfernen',
        'library.manage':
            'Alle Teamdateien der Mediathek bearbeiten, teilen und löschen',
        'library.read': 'Mediathek ansehen und nutzen',
        'library.upload':
            'In die Mediathek hochladen und eigene Dateien bearbeiten',
        'messages.send': 'Nachrichten über die Entwickler-API senden',
        'partner.manage':
            'Unterkunden anlegen und ändern, Credits gewähren und anpassen und den Credit-Tarif für Vorlagen festlegen',
        'partner.read':
            'Unterkunden des Anbieters, ihre Credits und den Credit-Tarif für Vorlagen ansehen',
        'partner.send':
            'Benachrichtigungen für Unterkunden senden und deren Status sowie die Vorlagen lesen (sonst nichts aus der Partner-API)',
        'privacy.manage':
            'Export, Anonymisierung oder Löschung der Unternehmensdaten beantragen',
        'search.read':
            'Den Workspace durchsuchen (jeder Typ benötigt zusätzlich seine eigene Leseberechtigung)',
        'segments.manage': 'Segmente erstellen, bearbeiten und löschen',
        'segments.read': 'Segmente ansehen',
        'settings.read': 'Workspace-Einstellungen ansehen',
        'settings.update': 'Workspace-Einstellungen ändern',
        'support.manage':
            'Alle Support-Anfragen des Workspace beantworten, schließen und bewerten',
        'templates.manage':
            'Vorlagen erstellen, bearbeiten, mit Tags versehen, löschen und synchronisieren',
        'templates.read': 'Nachrichtenvorlagen ansehen',
        'users.manage':
            'Benutzer einladen, Rollen ändern und Konten deaktivieren',
        'webhooks.manage': 'Ausgehende Webhooks verwalten',
        'approvals.manage': 'Über Freigabeanfragen entscheiden',
        'quick_replies.read':
            'Schnellantworten des Teams ansehen und verwenden',
        'quick_replies.manage':
            'Schnellantworten erstellen, bearbeiten und löschen',
        'departments.read': 'Abteilungen und ihre Mitglieder ansehen',
        'departments.manage':
            'Abteilungen, Mitglieder und Weiterleitung ändern',
        'conversations.transfer':
            'Konversationen zwischen Abteilungen übergeben',
        'conversations.route':
            'Die Abteilung einer Konversation bestimmen (Ihr eigenes System)',
        'commerce.read': 'Shops und Bestellungen der Kunden ansehen',
        'contact_cards.read':
            'Datensatz des Kunden in einem verbundenen System (CRM) neben der Unterhaltung sehen',
        'contact_cards.write':
            'Aus der Unterhaltung Notizen, Aufgaben und Termine in ein verbundenes System (CRM) eintragen',
        'tickets.read': 'Tickets ansehen',
        'tickets.manage': 'Tickets erstellen und ändern',
        templates: {
            create: 'Vorlagen erstellen; ohne Inhaber- oder Adminrechte warten sie auf Freigabe',
        },
    },
    revokeOneTitle: 'Den API-Schlüssel „{name}“ widerrufen?',
    revokeOneText:
        'Jedes Programm, das diesen Schlüssel nutzt, funktioniert sofort nicht mehr. Das lässt sich nicht rückgängig machen. Zuletzt verwendet: {used}.',
    neverUsed: 'nie',
};
export default apiKeys;

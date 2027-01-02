import type { Messages } from '../en';

const team: Messages['team'] = {
    title: 'Team',
    tabs: {
        members: 'Mitglieder',
        invitations: 'Einladungen',
        roles: 'Rollen',
    },
    you: 'Sie',
    yourRole: 'Ihre Rolle',
    membersHidden:
        'Die Mitgliederliste ist für Personen sichtbar, die das Team verwalten. Fragen Sie einen Admin, wenn Sie sie brauchen.',
    empty: 'Noch keine Mitglieder.',
    status: { active: 'Aktiv', disabled: 'Deaktiviert' },
    twoFactor: 'Anmeldung in zwei Schritten',
    twoFactorOn: '2FA an',
    twoFactorOff: '2FA aus',
    lastSignIn: 'Letzte Anmeldung {when}',
    neverSignedIn: 'Nie angemeldet',
    activity: 'Aktivität',
    activityHint:
        'Messora zeigt, wann sich jedes Mitglied zuletzt angemeldet hat; die Live-Anwesenheit wird nicht erfasst.',
    email: 'E-Mail',
    role: 'Rolle',
    timezone: 'Zeitzone',
    memberSince: 'Mitglied seit {date}',
    roles: {
        owner: 'Inhaber',
        admin: 'Admin',
        manager: 'Manager',
        agent: 'Agent',
    },
    roleSummary: {
        owner: 'Alles, einschließlich des Designs und anderer Inhaber.',
        admin: 'Leitet den Workspace: Benutzer, Kanäle, Einstellungen und alle Funktionen.',
        manager:
            'Leitet die Kommunikation: Kontakte, Kampagnen, Vorlagen und Automatisierungen.',
        agent: 'Beantwortet Kunden im Posteingang.',
    },
    permissionCount: '{count} von {total} Berechtigungen',
    areas: {
        ai: 'Ora',
        api_keys: 'API-Schlüssel',
        audit: 'Audit-Log',
        automations: 'Automatisierungen',
        campaigns: 'Kampagnen',
        channels: 'WhatsApp-Konten',
        contacts: 'Kontakte',
        conversations: 'Unterhaltungen',
        extensions: 'Markt',
        knowledge: 'Wissensdatenbank',
        library: 'Bibliothek',
        messages: 'Nachrichten',
        partner: 'Partner-API',
        privacy: 'Datenschutz',
        search: 'Suche',
        segments: 'Segmente',
        settings: 'Einstellungen',
        support: 'Support',
        templates: 'Vorlagen',
        users: 'Team',
        webhooks: 'Webhooks',
    },
    /** What each permission allows (contacts.read → contacts_read). */
    permissions: {
        knowledge_manage:
            'Quellen der Ora-Wissensdatenbank hinzufügen, aktualisieren und löschen',
        knowledge_read: 'Ora-Wissensdatenbank ansehen',
        ai_manage:
            'KI-Anbieter verbinden, Preise, Ora-Einstellungen und Profile bearbeiten',
        ai_read: 'KI-Anbieter, Modelle, Preise und Profile ansehen',
        api_keys_manage: 'API-Schlüssel erstellen und widerrufen',
        audit_read: 'Audit-Log ansehen',
        automations_manage:
            'Automatisierungen erstellen, bearbeiten und schalten',
        automations_read: 'Automatisierungen ansehen',
        campaigns_create: 'Kampagnenentwürfe erstellen und bearbeiten',
        campaigns_delete: 'Kampagnen löschen oder archivieren',
        campaigns_pause: 'Kampagnen pausieren und abbrechen',
        campaigns_read: 'Kampagnen und Statistiken ansehen',
        campaigns_start: 'Kampagnen starten und fortsetzen',
        channels_manage: 'WhatsApp-Konten verbinden und Zugangsdaten ändern',
        channels_read: 'WhatsApp-Konten und Nummern ansehen',
        contacts_create: 'Kontakte erstellen',
        contacts_delete: 'Kontakte löschen',
        contacts_export: 'Kontakte exportieren',
        contacts_import: 'Kontakte aus Dateien importieren',
        contacts_read: 'Kontakte, Tags und Gruppen ansehen',
        contacts_update: 'Kontakte, Tags, Gruppen und Notizen bearbeiten',
        conversations_assign:
            'Unterhaltungen zuweisen, schließen und wieder öffnen',
        conversations_read:
            'Eigene oder nicht zugewiesene Unterhaltungen ansehen',
        conversations_read_all: 'Alle Unterhaltungen ansehen',
        conversations_reply: 'Nachrichten in Unterhaltungen senden',
        extensions_manage:
            'Erweiterungen aus dem Markt im Arbeitsbereich installieren und entfernen',
        library_manage:
            'Alle Team-Dateien der Bibliothek bearbeiten, teilen und löschen',
        library_read: 'Medienbibliothek ansehen und verwenden',
        library_upload:
            'In die Medienbibliothek hochladen und eigene Dateien bearbeiten',
        messages_send: 'Nachrichten über die Entwickler-API senden',
        partner_manage:
            'Unterkunden erstellen und ändern, Guthaben vergeben und anpassen und den Vorlagen-Credit-Tarif festlegen',
        partner_read:
            'Unterkunden des Anbieters, ihr Guthaben und den Vorlagen-Credit-Tarif ansehen',
        partner_send:
            'Benachrichtigungen für Unterkunden senden und deren Status und Vorlagen lesen (sonst nichts von der Partner-API)',
        privacy_manage:
            'Export, Anonymisierung oder Löschung der Unternehmensdaten beantragen',
        search_read:
            'Workspace durchsuchen (jeder Typ braucht zusätzlich seine eigene Leseberechtigung)',
        segments_manage: 'Segmente erstellen, bearbeiten und löschen',
        segments_read: 'Segmente ansehen',
        settings_read: 'Workspace-Einstellungen ansehen',
        settings_update: 'Workspace-Einstellungen ändern',
        support_manage:
            'Alle Support-Anfragen des Workspace beantworten, schließen und bewerten',
        templates_manage: 'Vorlagen erstellen, löschen und synchronisieren',
        templates_read: 'Nachrichtenvorlagen ansehen',
        users_manage:
            'Benutzer einladen, Rollen ändern und Konten deaktivieren',
        webhooks_manage: 'Ausgehende Webhooks verwalten',
    },
    invite: {
        button: 'Einladen',
        title: 'Mitglied einladen',
        body: 'Die Person erhält einen Link zum Erstellen ihres Kontos. Einladungen laufen nach 7 Tagen ab.',
        email: 'E-Mail',
        emailInvalid: 'Geben Sie eine gültige E-Mail-Adresse ein.',
        role: 'Rolle',
        send: 'Einladung senden',
        emailed:
            'Wir haben eine Einladung an {email} gesendet. Sie können auch diesen Link teilen:',
        noEmail:
            'E-Mail ist nicht eingerichtet. Teilen Sie diesen Link mit {email}; er wird nur einmal angezeigt:',
        link: 'Einladungslink',
        copyLink: 'Link kopieren',
        linkCopied: 'Link kopiert',
    },
    invitation: {
        empty: 'Keine offenen Einladungen.',
        expires: 'Läuft ab {when}',
        expired: 'Abgelaufen',
        revoke: 'Widerrufen',
        revokeConfirm: 'Einladung für {email} widerrufen?',
        revoked: 'Einladung widerrufen',
    },
};
export default team;

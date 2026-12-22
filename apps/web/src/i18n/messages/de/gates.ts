import type { Messages } from '../en';

const gates: Messages['gates'] = {
    locked: 'Nicht in Ihrem Tarif',
    badge: 'Tarif',
    includedIn: 'Enthalten in',
    notSoldYet: 'Bald als Zusatzpaket erhältlich.',
    upgrade: 'Tarif upgraden',
    market: {
        badge: 'Market-Erweiterung',
        install: 'Im Market installieren',
        get: 'Im Market erhalten',
        resume: 'Im Market fortsetzen',
        open: 'Im Market öffnen',
        not_installed:
            'Dieses Modul ist eine Market-Erweiterung. Ihr Tarif kann sie nutzen: Installieren Sie sie im Market.',
        not_entitled:
            'Dieses Modul ist eine Market-Erweiterung, die Ihr Tarif nicht enthält. Sie erhalten sie im Market.',
        paused: 'Die Market-Erweiterung dieses Moduls ist pausiert. Setzen Sie sie im Market fort, um sie wieder zu nutzen.',
        requires_inactive:
            'Die Market-Erweiterung dieses Moduls benötigt eine andere Erweiterung, die nicht aktiv ist. Prüfen Sie sie im Market.',
    },
    learnMore: 'Mehr erfahren',
    close: 'Nicht jetzt',
    existing:
        'Ihr Tarif enthält dieses Modul nicht mehr. Was Sie zuvor eingerichtet haben, bleibt sichtbar: Sie können es ansehen und löschen, aber nicht ändern oder erweitern.',
    public_api: {
        title: 'API-Zugriff',
        body: 'Verbinden Sie Ihren Shop, Ihr CRM oder Ihre eigene Software über eine REST-API mit Messora.',
        b1: 'Nachrichten und Vorlagen senden, Kontakte aus Ihren Systemen verwalten',
        b2: 'API-Schlüssel mit Berechtigungen und monatlichen Kontingenten',
        b3: 'Eine interaktive Referenz unter der Adresse Ihres Workspace',
    },
    webhooks: {
        title: 'Webhooks',
        body: 'Messora informiert Ihre Systeme, sobald etwas passiert: signierte HTTPS-Anfragen an Ihre Adresse.',
        b1: 'Nachrichten, Unterhaltungen, Kampagnen und Kontakte als Ereignisse',
        b2: 'Signierte Anfragen, automatische Wiederholungen und ein Zustellprotokoll',
        b3: 'Testzustellungen und Beispiel-Payloads für jedes Ereignis',
    },
    ai_agents: {
        title: 'KI-Agenten',
        body: 'KI-Agenten beantworten Kundenanfragen rund um die Uhr mit Ihrem eigenen Wissen und übergeben bei Bedarf an Ihr Team.',
        b1: 'Antworten aus Ihrer Wissensdatenbank und Ihren Regeln',
        b2: 'Übergabe an eine Person mit Zusammenfassung',
        b3: 'KI-Schritte in Ihren Automatisierungen',
    },
    byo_ai_keys: {
        title: 'Eigene KI-Schlüssel',
        body: 'Nutzen Sie Ihre eigenen OpenAI-, Anthropic- oder Gemini-Schlüssel statt der KI-Credits von Messora.',
        b1: 'Abrechnung direkt mit Ihrem KI-Anbieter',
        b2: 'Wählen Sie die Modelle, die Sie bevorzugen',
        b3: 'Kein KI-Guthabenlimit für Ihre Agenten',
    },
    custom_smtp: {
        title: 'Eigener E-Mail-Server',
        body: 'Senden Sie Einladungen und Benachrichtigungen von Ihrer eigenen Domain über Ihren SMTP-Server.',
        b1: 'E-Mails von Ihrer eigenen Adresse und Domain',
        b2: 'Zustellung und Reputation Ihres Servers',
        b3: 'Ein Testversand vor der Umstellung',
    },
    custom_domain: {
        title: 'Eigene Adresse',
        body: 'Ihr Team meldet sich unter Ihrer eigenen Domain oder Subdomain an.',
        b1: 'Ihre Marke in der Adressleiste',
        b2: 'Ein automatisch eingerichtetes Zertifikat',
        b3: 'API und API-Referenz unter derselben Adresse',
    },
    mcp_server: {
        title: 'MCP-Server',
        body: 'Lassen Sie KI-Tools wie Claude, ChatGPT oder Cursor mit Ihrem Messora-Workspace arbeiten.',
        b1: 'Eine sichere Adresse für jedes KI-Tool',
        b2: 'Genau die Rechte Ihrer Rolle',
        b3: 'Automatisierungen, Vorlagen und Nachrichten aus Ihrem KI-Tool',
    },
    ai_assistant: {
        title: 'KI-Assistent',
        body: 'Ein Assistent im Panel, der mit Ihnen Kampagnen, Automatisierungen und Berichte vorbereitet.',
        b1: 'In einfacher Sprache fragen, erledigt bekommen',
        b2: 'Arbeitet mit Ihren Daten und den Rechten Ihrer Rolle',
        b3: 'Jeder kritische Schritt braucht Ihre Freigabe',
    },
};
export default gates;

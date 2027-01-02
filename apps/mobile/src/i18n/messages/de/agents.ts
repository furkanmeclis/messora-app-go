import type { Messages } from '../en';

const agents: Messages['agents'] = {
    title: 'Ora-Profile',
    description:
        'Wie sich Ora auf jeder WhatsApp-Nummer verhält: Anweisungen, Modell und Übergabe.',
    empty: 'Noch kein Ora-Profil',
    emptyHint:
        'Ein Profil bindet Ora an eine Nummer. Erstellen Sie eines im Web-Panel.',
    select: 'Wählen Sie einen Agenten aus, um seine Einstellungen zu sehen.',
    status: { active: 'Aktiv', paused: 'Pausiert' },
    active: 'Aktiv',
    activeHint:
        'Pausierte Agenten antworten nicht und schlagen keine Antworten vor.',
    companyDefault: 'Unternehmensstandard',
    systemAI: 'Ora',
    noNumber: 'Keine Nummer',
    number: 'WhatsApp-Nummer',
    model: 'Modell',
    autoReply: 'Automatisch antworten',
    autoReplyOn: 'Antwortet Kunden selbstständig',
    autoReplyOff: 'Schlägt dem Team nur Antworten vor',
    warnings: {
        disclosure_off:
            'Ora gibt sich nicht als KI zu erkennen. Kunden halten Ora evtl. für eine Person.',
        no_number: 'Noch an keine Nummer gebunden.',
    },
    instructions: 'Anweisungen',
    instructionsHint:
        'Wer Ora ist, was sie über das Unternehmen weiß, ihr Tonfall. Plattformregeln (Übergabe, Offenlegung, Datenerfassung) werden automatisch ergänzt.',
    instructionsEmpty: 'Noch keine Anweisungen.',
    editInstructions: 'Anweisungen bearbeiten',
    tokens: '≈ {count} Tokens',
    saved: 'Agent gespeichert.',
    handoff: 'Übergabe an eine Person',
    onRequest: 'Wenn der Kunde nach einer Person fragt (immer)',
    onLowConfidence: 'Wenn die Konfidenz unter {value} liegt',
    onNoAnswer: 'Wenn Ora nicht antworten kann',
    onUnauthorized: 'Wenn eine Aktion nicht erlaubt ist',
    criticalIntents: 'Immer bei: {intents}',
    takeover: {
        off: 'Stoppt, wenn eine Person übernimmt',
        suggest: 'Schlägt nach einer Übernahme weiter Antworten vor',
    },
    dataCollection: 'Datenerfassung',
    dataOff: 'Erfasst keine Daten',
    dataFields: '{count} Feld|{count} Felder',
    actions: 'Erlaubte Aktionen',
    actionsNone: 'Keine Aktionen',
    actionKinds: {
        create_contact: 'Kontakte erstellen',
        update_contact_fields: 'Kontaktfelder aktualisieren',
        add_tag: 'Tags hinzufügen',
        assign_conversation: 'Unterhaltungen zuweisen',
        add_internal_note: 'Interne Notizen hinzufügen',
        automation: 'Automatisierung ausführen',
    },
    disclosure: 'Hinweis, dass es eine KI ist',
    disclosureModes: {
        always_first_message: 'In der ersten Nachricht',
        on_question: 'Auf Nachfrage',
        off: 'Nie',
    },
    webOnly:
        'Modell, Übergabe, Datenerfassung und Aktionen werden im Web-Panel bearbeitet.',
    conversation: {
        title: 'Ora in dieser Unterhaltung',
        modes: {
            off: 'Aus',
            suggest: 'Antworten vorschlagen',
            auto_reply: 'Automatisch antworten',
            awaiting_approval: 'Antworten zur Freigabe schreiben',
        },
        hints: {
            off: 'Ora ist in dieser Unterhaltung aus.',
            suggest: 'Ora entwirft Antworten für das Team.',
            auto_reply: 'Ora antwortet dem Kunden.',
            awaiting_approval:
                'Ora schreibt Antworten, die ein Teammitglied vor dem Senden freigibt.',
        },
        changed: 'Ora-Modus geändert.',
        unavailable:
            'Ora kann hier nicht arbeiten: Sie ist aus, die Nummer hat kein aktives Profil oder Ora ist für den Kontakt deaktiviert.',
    },
};
export default agents;

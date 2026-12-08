import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Telefonnummern',
    refresh: 'Aktualisieren',
    readOnly:
        'Nummern und WhatsApp-Konten werden im Web-Panel verbunden und geändert.',
    empty: 'Noch keine WhatsApp-Nummer verbunden.',
    other: 'Weitere Nummern',
    default: 'Standard',
    quality: {
        label: 'Qualität',
        GREEN: 'Hoch',
        YELLOW: 'Mittel',
        RED: 'Niedrig',
        UNKNOWN: 'Unbekannt',
        hint: {
            YELLOW: 'Einige Kunden haben diese Nummer zuletzt blockiert oder gemeldet. Senden Sie weniger und gezieltere Nachrichten, damit sie nicht weiter sinkt.',
            RED: 'Viele Kunden haben diese Nummer zuletzt blockiert oder gemeldet. Meta kann das Wachstum des Nachrichtenlimits stoppen oder die Nummer einschränken; pausieren Sie Marketing für eine Weile.',
        },
    },
    limit: 'Nachrichtenlimit',
    limitValue: '{tier} Kunden / 24 Std.',
    unlimited: 'Unbegrenzt',
    unknown: 'Unbekannt',
    throughput: 'Durchsatz',
    throughputValue: '{mps} Nachr./s',
    checked: 'Geprüft {when}',
    account: {
        status: {
            active: 'Aktiv',
            error: 'Fehler',
            disabled: 'Deaktiviert',
        },
        method: {
            own_app: 'Eigene Meta-App',
            tech_provider: 'Über Messora',
        },
        synced: 'Synchronisiert {when}',
        never: 'Noch nicht synchronisiert',
        tokenExpires: 'Zugriffstoken läuft {when} ab',
        tokenNever: 'Zugriffstoken läuft nicht ab',
    },
    meta: {
        says: 'Meta meldet: {text}',
        code: 'Code {code}',
    },
};
export default channels;

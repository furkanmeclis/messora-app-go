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
    limitAssumed:
        'Meta hat das Nachrichtenlimit noch nicht gemeldet. Bis dahin gehen Kampagnen an höchstens {count} Personen pro Tag.',
    throughput: 'Durchsatz',
    throughputValue: '{mps} Nachr./s',
    nameStatus: {
        PENDING_REVIEW: 'Anzeigename in Prüfung',
        DECLINED: 'Anzeigename abgelehnt',
        EXPIRED: 'Anzeigename abgelaufen',
    },
    newNameStatus: {
        PENDING_REVIEW: 'Neuer Name in Prüfung',
        DECLINED: 'Neuer Name abgelehnt',
    },
    nameProblem: {
        pending_review:
            'Meta prüft den Anzeigenamen der Nummer noch. Bis zur Genehmigung lehnt Meta die meisten Nachrichten ab, warten Sie also mit dieser Kampagne. Den Status zeigt der WhatsApp Manager unter Konto-Tools, Telefonnummern.',
        declined:
            'Meta hat den Anzeigenamen der Nummer abgelehnt und nimmt ihre Nachrichten nicht an. Ändern Sie den Namen im WhatsApp Manager unter Konto-Tools, Telefonnummern.',
        expired:
            'Die Genehmigung des Anzeigenamens ist abgelaufen und Meta nimmt die Nachrichten der Nummer nicht an. Reichen Sie den Namen im WhatsApp Manager unter Konto-Tools, Telefonnummern erneut ein.',
    },
    checked: 'Geprüft {when}',
    account: {
        reconnectOnWeb:
            'Um es wieder zu verbinden, öffnen Sie das Web-Panel von Messora am Computer: Einstellungen › Kanäle.',
        disconnected: {
            partner_removed:
                'Die Verbindung wurde in der WhatsApp Business App oder im Business Manager entfernt.',
            app_uninstalled:
                'Die Messora-App wurde aus dem WhatsApp-Business-Konto entfernt.',
            offboarded:
                'WhatsApp hat die Verbindung dieser Nummer beendet. Das kann passieren, wenn die WhatsApp Business App lange nicht geöffnet oder auf ein anderes Telefon übertragen wurde.',
            token_lost: 'Meta akzeptiert den Zugriff des Kontos nicht mehr.',
        },
        status: {
            active: 'Aktiv',
            error: 'Fehler',
            disabled: 'Deaktiviert',
            disconnected: 'Getrennt',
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

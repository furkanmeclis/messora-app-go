import type { Messages } from '../en';

const privacy: Messages['privacy'] = {
    intro: {
        title: 'So funktionieren Datenanträge',
        export: 'Export: alle Datensätze des Workspace als JSON- und CSV-Dateien, mit den gespeicherten Medien, in einer mit AES-256 verschlüsselten ZIP-Datei. Das Passwort wird nur hier angezeigt, nachdem Sie Ihr Kontopasswort erneut eingegeben haben. Der Download-Link gilt {days} Tage, und jeder Download wird protokolliert.',
        exportAuto:
            'Exporte starten sofort; sie warten nicht auf eine Genehmigung.',
        exportApproval: 'Exporte starten, nachdem Messora sie genehmigt hat.',
        erase: 'Anonymisierung und Löschung erfordern immer die Genehmigung von Messora. Nach der Genehmigung beginnt eine Karenzzeit von {days} Tagen; bis zu deren Ende können Sie den Antrag zurückziehen. Danach wird der Workspace geschlossen, und die Änderung kann nicht rückgängig gemacht werden.',
        invoices:
            'Rechnungen, Proforma-Rechnungen und Zahlungen werden nie gelöscht: Sie werden gemäß Steuerrecht 10 Jahre lang anonymisiert aufbewahrt.',
        backups:
            'Gelöschte oder anonymisierte Daten verbleiben in verschlüsselten Backups, bis die {days}-tägige Backup-Rotation endet.',
        deadline:
            'Anträge werden spätestens innerhalb von {days} Tagen beantwortet.',
    },
    kinds: {
        export: 'Alle Daten exportieren',
        anonymize: 'Anonymisieren',
        delete: 'Löschen',
    },
    kindHints: {
        export: 'Eine verschlüsselte ZIP-Datei mit allen Datensätzen und Dateien des Workspace.',
        anonymize:
            'Personenbezogene Daten werden dauerhaft maskiert; aggregierte Statistiken bleiben. Der Workspace wird geschlossen.',
        delete: 'Die Daten des Workspace werden dauerhaft entfernt. Der Workspace wird geschlossen.',
    },
    statuses: {
        pending_approval: 'Wartet auf Genehmigung',
        queued: 'In der Warteschlange',
        running: 'In Bearbeitung',
        cooling_off: 'Karenzzeit',
        ready: 'Bereit zum Download',
        completed: 'Abgeschlossen',
        rejected: 'Abgelehnt',
        cancelled: 'Zurückgezogen',
        failed: 'Fehlgeschlagen',
        expired: 'Abgelaufen',
    },
    events: {
        requested: 'Beantragt',
        approved: 'Genehmigt',
        auto_approved: 'Automatisch genehmigt',
        rejected: 'Abgelehnt',
        started: 'Gestartet',
        export_ready: 'Export bereit',
        cooling_off_started: 'Karenzzeit begonnen',
        cancelled: 'Zurückgezogen',
        completed: 'Abgeschlossen',
        failed: 'Fehlgeschlagen',
        expired: 'Download-Link abgelaufen',
        downloaded: 'Heruntergeladen',
        password_viewed: 'Passwort angezeigt',
        retried: 'Erneut versucht',
    },
    actors: {
        customer: 'Ihr Unternehmen',
        admin: 'Messora',
        system: 'System',
    },
    list: {
        title: 'Anträge',
        empty: 'Noch keine Datenanträge',
        emptyHint: 'Ihre Anträge erscheinen hier mit ihrem Status.',
        requested: 'Beantragt',
        due: 'Frist',
        overdue: 'Überfällig',
        coolingOffEnds: 'Ende der Karenzzeit',
        expires: 'Link läuft ab',
        completed: 'Abgeschlossen',
        downloads: 'Downloads',
        size: 'Dateigröße',
        timeline: 'Verlauf',
        note: 'Ihre Notiz',
        reason: 'Begründung',
        error: 'Fehler',
        by: 'Beantragt von',
        declarations: 'Akzeptierte Erklärungen',
    },
    new: {
        button: 'Neuer Antrag',
        title: 'Neuer Datenantrag',
        description:
            'Wählen Sie, was Sie möchten, akzeptieren Sie die Erklärungen und bestätigen Sie mit Ihrem Kontopasswort.',
        kind: 'Antrag',
        declarations: 'Erklärungen',
        declarationsHint: 'Akzeptieren Sie alle Erklärungen, um fortzufahren.',
        password: 'Kontopasswort',
        code: 'Zwei-Faktor-Code',
        codeHint: 'Der Code aus Ihrer Authenticator-App.',
        note: 'Notiz (optional)',
        submit: 'Antrag senden',
        sent: 'Ihr Antrag ist eingegangen.',
        allRequired: 'Akzeptieren Sie alle Erklärungen.',
        wrongPassword: 'Das Passwort ist falsch.',
    },
    password: {
        button: 'Passwort anzeigen',
        title: 'Passwort der ZIP-Datei',
        description:
            'Geben Sie Ihr Kontopasswort ein, um das Passwort der ZIP-Datei des Exports zu sehen. Jede Anzeige wird protokolliert.',
        accountPassword: 'Kontopasswort',
        show: 'Anzeigen',
        value: 'ZIP-Passwort',
        copy: 'Kopieren',
        copied: 'Passwort kopiert',
        warning:
            'Bewahren Sie es sicher auf. Wer sowohl die Datei als auch dieses Passwort hat, kann die Daten Ihres Unternehmens lesen.',
    },
    download: 'Herunterladen',
    cancel: {
        button: 'Antrag zurückziehen',
        title: 'Diesen Antrag zurückziehen?',
        description:
            'Es wird nichts geändert. Sie können später einen neuen Antrag stellen.',
        done: 'Der Antrag wurde zurückgezogen.',
    },
    admin: {
        nav: 'Datenanträge',
        title: 'Datenanträge',
        description:
            'Export-, Anonymisierungs- und Löschanträge von Unternehmen, ihre Erklärungen und die gesetzliche Frist.',
        all: 'Alle',
        allKinds: 'Alle Arten',
        empty: 'Keine Datenanträge.',
        columns: {
            company: 'Unternehmen',
            kind: 'Antrag',
            status: 'Status',
            requested: 'Beantragt',
            due: 'Frist',
            coolingOff: 'Ende der Karenzzeit',
        },
        detail: {
            title: 'Datenantrag',
            requester: 'Antragsteller',
            ip: 'IP-Adresse',
            declaredAt: 'Erklärt am',
            version: 'Version der Erklärung',
            autoApproved: 'Automatisch genehmigt',
        },
        approve: {
            button: 'Genehmigen',
            title: 'Diesen Antrag genehmigen?',
            description:
                'Ein Export startet sofort; bei Anonymisierung und Löschung beginnt die Karenzzeit.',
            note: 'Notiz (optional)',
            done: 'Der Antrag wurde genehmigt.',
        },
        reject: {
            button: 'Ablehnen',
            title: 'Diesen Antrag ablehnen',
            description:
                'Das Unternehmen sieht die Begründung und erhält sie per E-Mail.',
            reason: 'Begründung',
            done: 'Der Antrag wurde abgelehnt.',
        },
        settings: {
            title: 'Einstellungen',
            description: 'Gilt für neue Anträge aller Unternehmen.',
            autoApprove: 'Exporte automatisch genehmigen',
            autoApproveHint:
                'Exporte starten ohne Genehmigung. Anonymisierung und Löschung erfordern immer eine Genehmigung.',
            coolingOff: 'Karenzzeit (Tage)',
            coolingOffHint: '1–90 Tage',
            linkDays: 'Gültigkeit des Export-Links (Tage)',
            linkDaysHint: '1–30 Tage',
            save: 'Speichern',
            saved: 'Einstellungen gespeichert.',
        },
    },
};
export default privacy;

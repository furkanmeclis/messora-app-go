import type { Messages } from '../en';

/** The provider panel (My customers) and the platform admin's provider report. */
const provider: Messages['provider'] = {
    nav: {
        label: 'Anbieterbereiche',
        customers: 'Kunden',
        usage: 'Nutzung',
        settings: 'Einstellungen',
    },
    common: {
        active: 'Aktiv',
        suspended: 'Gesperrt',
        credits: '{count} Credits',
        never: 'Nie',
        none: '—',
        unlimited: 'Unbegrenzt',
        estimated: 'Schätzung',
        estimatedHint:
            'Dies ist die Schätzung von Messora pro Nachricht (Preiskategorie von Meta × importierte Preisliste). Meta stellt diese Gebühren Ihrem eigenen WhatsApp Business-Konto über die bei Meta hinterlegte Zahlungsmethode in Rechnung, unabhängig davon, wie die Nummer verbunden ist; Messora berechnet sie nicht.',
        unpriced:
            '1 Sendung ohne bekannten Preis|{count} Sendungen ohne bekannten Preis',
        loadError:
            'Die Daten konnten nicht geladen werden. Versuchen Sie es gleich noch einmal.',
        retry: 'Erneut versuchen',
        statuses: {
            queued: 'In der Warteschlange',
            accepted: 'Angenommen',
            sent: 'Gesendet',
            delivered: 'Zugestellt',
            read: 'Gelesen',
            failed: 'Fehlgeschlagen',
            unknown: 'Unbekannt',
        },
        creditStates: {
            reserved: 'Reserviert',
            consumed: 'Belastet',
            released: 'Zurückerstattet',
            free: 'Kostenlos',
            unlimited: 'Unbegrenzt',
            uncounted: 'Nicht gezählt',
        },
    },
    customers: {
        title: 'Meine Kunden',
        description:
            'Ihre Unterkunden: ihre Credits, was sie diesen Monat gesendet haben und wann sie zuletzt gesendet haben.',
        search: 'Nach ID oder Name suchen',
        allStatuses: 'Alle Status',
        empty: 'Noch keine Kunden.',
        emptyHint:
            'Erstellen Sie Kunden hier oder über die Partner-API; sie erscheinen hier, sobald sie existieren.',
        noMatch: 'Kein Kunde entspricht dem Filter.',
        count: '1 Kunde|{count} Kunden',
        columns: {
            customer: 'Kunde',
            status: 'Status',
            balance: 'Guthaben',
            month: 'Dieser Monat',
            lastSent: 'Letzte Sendung',
        },
        balanceLow: 'Unter dem Schwellenwert',
        balanceEmpty: 'Keine Credits',
        expiringSoon: '{count} verfallen in 30 Tagen',
        monthHint: '{delivered} zugestellt · {failed} fehlgeschlagen',
        open: 'Öffnen',
        create: {
            button: 'Neuer Kunde',
            title: 'Neuer Kunde',
            description:
                'Die externe Kennung ist Ihre eigene Nummer für den Kunden, etwa die Kundennummer in Ihrem ERP (C-1042). Sie ist eindeutig und nicht änderbar. Guthaben und Grenzen folgen danach.',
            externalId: 'Externe ID',
            name: 'Name',
            displayName: 'Anzeigename',
            displayNameHint:
                'Der Firmenname, den seine Nachrichten tragen. Standardmäßig der Name.',
            submit: 'Erstellen',
            done: 'Der Kunde wurde erstellt.',
            exists: 'Ein Kunde mit dieser externen ID existiert bereits; er wurde geöffnet.',
        },
    },
    detail: {
        back: 'Meine Kunden',
        externalId: 'Externe ID',
        created: 'Erstellt am {date}',
        tabs: {
            overview: 'Übersicht',
            credits: 'Credits',
            sends: 'Sendungen',
            optOuts: 'Abmeldungen',
        },
        stats: {
            unlimitedHint: '{count} Credits im Guthaben vorgehalten',
            available: 'Verfügbar',
            reserved: 'Reserviert',
            nextExpiry: 'Nächster Verfall',
            expiringSoon: 'Verfallen in 30 Tagen',
            month: 'Sendungen diesen Monat',
        },
        profile: {
            title: 'Profil und Limits',
            description:
                'Der Anzeigename füllt den Firmennamen jeder Vorlage, die er sendet.',
            displayName: 'Anzeigename',
            dailyLimit: 'Tageslimit',
            dailyLimitHint:
                'Sendungen pro Tag, gezählt in der Zeitzone des Workspace. Sendungen über dem Limit werden abgelehnt. Leer lassen für kein Limit.',
            threshold: 'Schwellenwert für niedrige Credits',
            thresholdHint:
                'Das Webhook-Ereignis credit.low wird gesendet, wenn die verfügbaren Credits darunter fallen. Leer lassen, um Ihren Standard zu verwenden ({value}).',
            thresholdOff: 'aus',
            unlimited: 'Unbegrenzte Credits',
            unlimitedHint:
                'Solange aktiviert, überspringen Sendungen die Credit-Prüfung und belasten das Guthaben nicht. Die Nutzung wird im Bericht weiterhin gezählt und das Tageslimit gilt weiterhin. Wenn Sie es ausschalten, wird das Guthaben ab dem vorherigen Stand verwendet.',
            save: 'Speichern',
            saved: 'Der Kunde wurde gespeichert.',
            unchanged: 'Nichts geändert.',
        },
        status: {
            suspend: 'Sperren',
            reactivate: 'Reaktivieren',
            suspendTitle: 'Diesen Kunden sperren?',
            suspendDescription:
                'Sendungen werden bis zur Reaktivierung abgelehnt. Guthaben, Verlauf und Abmeldungen bleiben erhalten. Nutzen Sie dies auch, wenn Sie die Zusammenarbeit beenden.',
            reactivateTitle: 'Diesen Kunden reaktivieren?',
            reactivateDescription: 'Seine Sendungen werden wieder angenommen.',
            suspended: 'Der Kunde wurde gesperrt.',
            reactivated: 'Der Kunde wurde reaktiviert.',
            banner: 'Dieser Kunde ist gesperrt: Seine Sendungen werden abgelehnt.',
        },
        grant: {
            button: 'Credits vergeben',
            title: 'Credits vergeben',
            description:
                'Ein Guthabenpunkt bezahlt eine Nachricht oder so viele, wie der Tarif der Vorlage vorgibt. Was Sie dafür berechnen, entscheiden Sie. Was zuerst abläuft, wird zuerst verbraucht.',
            amount: 'Credits',
            expires: 'Verfällt am',
            expiresHint: 'Die Credits verfallen am Ende dieses Tages.',
            reason: 'Grund',
            reasonPlaceholder: 'z. B. Dezember-Paket',
            submit: 'Vergeben',
            done: '1 Credit wurde vergeben.|{count} Credits wurden vergeben.',
        },
        adjust: {
            button: 'Anpassen',
            title: 'Credits anpassen',
            description:
                'Eine Korrektur mit Grund: Ein negativer Betrag zieht verfügbare Credits ab (frühester Verfall zuerst), ein positiver fügt ein Kontingent mit Verfallsdatum hinzu.',
            amount: 'Credits (+/−)',
            expires: 'Verfällt am',
            expiresHint: 'Nur bei positivem Betrag.',
            reason: 'Grund',
            submit: 'Anpassen',
            done: 'Die Credits wurden angepasst.',
        },
        errors: {
            amount: 'Geben Sie eine ganze Zahl an Credits ein.',
            amountNonZero: 'Der Betrag darf nicht 0 sein.',
            expiry: 'Wählen Sie den Tag, an dem die Credits verfallen.',
            expiryPast: 'Das Verfallsdatum muss in der Zukunft liegen.',
            reason: 'Geben Sie einen Grund an.',
            externalId:
                'Geben Sie eine externe ID ein (höchstens 128 Zeichen).',
            name: 'Geben Sie einen Namen ein.',
            limit: 'Verwenden Sie eine ganze Zahl ab 1 oder lassen Sie das Feld leer.',
            reasonHint: 'Pflichtfeld; steht im Guthabenverlauf.',
        },
        lots: {
            title: 'Credit-Kontingente',
            description:
                'Kontingente mit verbleibenden Credits in Verbrauchsreihenfolge (frühester Verfall zuerst).',
            empty: 'Keine Credits übrig.',
            columns: {
                created: 'Vergeben',
                source: 'Quelle',
                amount: 'Betrag',
                remaining: 'Verfügbar',
                reserved: 'Reserviert',
                expires: 'Verfällt',
                reason: 'Grund',
            },
            sources: { grant: 'Vergabe', adjust: 'Anpassung' },
            expired: 'Verfallen',
        },
        entries: {
            title: 'Verlauf',
            description: 'Jede Änderung der Credits, neueste zuerst.',
            empty: 'Noch keine Einträge.',
            columns: {
                when: 'Wann',
                kind: 'Eintrag',
                amount: 'Credits',
                reason: 'Grund / Referenz',
                actor: 'Von',
            },
            kinds: {
                grant: 'Vergabe',
                reserve: 'Reserviert',
                consume: 'Belastet',
                release: 'Zurückerstattet',
                expire: 'Verfallen',
                adjust: 'Anpassung',
            },
            actors: {
                user: 'Teammitglied',
                api_key: 'API-Schlüssel',
                system: 'System',
            },
        },
        sends: {
            title: 'Letzte Sendungen',
            description:
                'Die Sendungen des Kunden, neueste zuerst, mit Status und Credits.',
            empty: 'Noch keine Sendungen.',
            columns: {
                when: 'Gesendet',
                to: 'Empfänger',
                template: 'Vorlage',
                status: 'Status',
                credits: 'Credits',
                error: 'Fehler',
            },
        },
        optOuts: {
            title: 'Abmeldungen',
            description:
                'Empfänger, denen dieser Kunde keine Nachrichten mehr senden darf. Ein Stoppwort gilt für die ganze Nummer (alle Kunden) und wird unter „Alle“ aufgeführt.',
            empty: 'Niemand hat sich abgemeldet.',
            columns: {
                phone: 'Empfänger',
                scope: 'Gilt für',
                source: 'Quelle',
                reason: 'Grund',
                when: 'Wann',
            },
            scopes: { customer: 'Diesen Kunden', global: 'Alle' },
            sources: { api: 'API', keyword: 'Stoppwort' },
            remove: 'Entfernen',
            removeTitle: 'Diese Abmeldung entfernen?',
            removeDescription:
                'Der Kunde kann {phone} wieder Nachrichten senden.',
            removeGlobalDescription:
                'Diese Abmeldung gilt für alle Ihre Kunden: Ohne sie kann jeder von ihnen {phone} wieder Nachrichten senden. Entfernen Sie sie nur, wenn der Empfänger darum gebeten hat.',
            removed: 'Die Abmeldung wurde entfernt.',
        },
    },
    usage: {
        title: 'Nutzung',
        description:
            'Was Ihre Kunden gesendet und verbraucht haben, nach Zeitraum und nach Kunde.',
        ranges: {
            '7': '7 Tage',
            '30': '30 Tage',
            '90': '90 Tage',
            month: 'Dieser Monat',
        },
        range: 'Zeitraum',
        from: 'Von',
        to: 'Bis',
        groupBy: 'Gruppieren nach',
        groups: { day: 'Tag', week: 'Woche', month: 'Monat' },
        csv: 'CSV herunterladen',
        kpi: {
            messages: 'Sendungen',
            messagesHint: '{customers} von {total} Kunden haben gesendet',
            delivery: 'Zugestellt',
            deliveryHint: '{failed} fehlgeschlagen',
            consumed: 'Belastete Credits',
            consumedHint: '{released} zurückerstattet · {granted} vergeben',
            unlimitedHint: '{count} durch unbegrenzte Kunden',
            cost: 'Meta-Kosten (Schätzung)',
        },
        chart: {
            title: 'Sendungen nach Zeitraum',
            description:
                'Zugestellt oder gelesen, noch unterwegs und fehlgeschlagen.',
            delivered: 'Zugestellt',
            sent: 'Unterwegs',
            failed: 'Fehlgeschlagen',
        },
        creditsChart: {
            title: 'Credits nach Zeitraum',
            description: 'Belastet und zurückerstattet.',
            consumed: 'Belastet',
            released: 'Zurückerstattet',
        },
        breakdown: {
            title: 'Nach Kunde',
            empty: 'Keine Kunden in diesem Zeitraum.',
            columns: {
                customer: 'Kunde',
                messages: 'Sendungen',
                delivered: 'Zugestellt',
                failed: 'Fehlgeschlagen',
                consumed: 'Belastet',
                released: 'Zurückerstattet',
                unlimited: 'Unbegrenzte Nutzung',
                cost: 'Meta-Kosten',
                balance: 'Guthaben',
            },
        },
        noData: 'Keine Sendungen in diesem Zeitraum.',
        rangeHint: 'Tage in der Zeitzone des Workspace ({timezone}).',
    },
    warnings: {
        credit: 'Die Credits von 1 Kunden liegen unter dem Schwellenwert.|Die Credits von {count} Kunden liegen unter dem Schwellenwert.',
        failed: 'Fehlgeschlagene Sendungen in den letzten 24 Stunden: {count}.',
        usage: 'Nutzung ansehen',
    },
    settings: {
        title: 'Anbietereinstellungen',
        description:
            'Was Sendungen Ihre Kunden kosten, welche Vorlagenvariable ihren Firmennamen enthält und wie sich Ihre Systeme verbinden.',
        tariff: {
            title: 'Vorlagentarif und Firmenname',
            description:
                'Was eine Sendung jeder genehmigten Vorlage einen Kunden kostet (1 Credit ohne Tarif) und die Variable, die der Anzeigename des Kunden füllt.',
            empty: 'Noch keine genehmigten Vorlagen in Ihren WhatsApp-Konten.',
            columns: {
                template: 'Vorlage',
                category: 'Kategorie',
                credits: 'Credits pro Sendung',
                companyName: 'Variable für Firmenname',
            },
            sources: {
                language: 'diese Sprache',
                template: 'alle Sprachen',
                default: 'Standard',
            },
            companySources: {
                mapped: 'gewählt',
                convention: 'automatisch',
                none: 'nicht gefüllt',
            },
            none: 'Nicht gefüllt',
            edit: 'Bearbeiten',
            editTitle: '{name} ({language}) bearbeiten',
            credits: 'Credits pro Sendung',
            creditsHint:
                '0 macht die Vorlage kostenlos; gilt für alle Sprachen.',
            creditsHintLanguage:
                '0 macht die Vorlage kostenlos. Diese Sprache hat eigene Kosten: Nur {language} ändert sich.',
            companyName: 'Variable für Firmenname',
            companyNameHint:
                'Der Anzeigename des Kunden füllt sie, sofern die Anfrage keinen Wert angibt.',
            automatic: 'Automatisch (eine Variable namens company_name)',
            save: 'Speichern',
            saved: 'Die Vorlage wurde gespeichert.',
        },
        threshold: {
            title: 'Warnungen',
            description:
                'Wird ein Schwellenwert überschritten, werden die Mitglieder, die den Anbieterbereich verwalten, im Panel und per E-Mail informiert. Bei niedrigen Credits wird zusätzlich das Webhook-Ereignis credit.low gesendet.',
            label: 'Schwellenwert für niedrige Credits',
            hint: 'Höchstens eine Warnung pro Tag und Kunde, dessen verfügbare Credits darunter fallen. Ein eigener Schwellenwert des Kunden geht vor. Leer lassen für keine Warnung.',
            failedLabel: 'Schwellenwert für fehlgeschlagene Sendungen',
            failedHint:
                'Sie werden gewarnt, wenn in den letzten 24 Stunden so viele Sendungen fehlgeschlagen sind, höchstens einmal in 24 Stunden. Leer lassen für keine Warnung.',
            save: 'Speichern',
            saved: 'Die Warnungen wurden gespeichert.',
        },
        numbers: {
            title: 'Benachrichtigungsnummern',
            description:
                'Eine Nummer im Benachrichtigungsmodus sendet nur Benachrichtigungen: kein Posteingang, keine KI, keine Automatisierungen. Antworten erreichen Ihre Webhooks als reply.received.',
            empty: 'Noch keine WhatsApp-Nummern.',
            on: 'Benachrichtigungsmodus',
            off: 'Normal',
            default: 'Standard',
            manage: 'Unter WhatsApp-Nummern ändern',
        },
        connect: {
            title: 'API-Schlüssel und Webhooks',
            description:
                'Ihre Systeme nutzen die Partner-API mit einem API-Schlüssel und erfahren über Webhook-Endpunkte von Sendungen, Credits und Antworten.',
            keys: 'API-Schlüssel',
            keysHint:
                'partner.send sendet nur und liest Sendungen und Vorlagen; partner.manage darf alles.',
            webhooks: 'Webhooks',
            webhooksHint:
                'Abonnieren Sie mit einem Endpunkt die Ereignisgruppe Partner-API.',
            docs: 'Partner-API-Referenz',
            open: 'Öffnen',
            install:
                'In Ihrem Tarif enthalten. Installieren Sie es zuerst aus dem Market.',
        },
    },
    admin: {
        nav: 'Anbieterbericht',
        title: 'Anbieterbericht',
        description:
            'Nutzung aller Anbieter: Unterkunden, Sendungen, Credits und die Kostenschätzung von Meta (UTC-Tage).',
        back: 'Anbieterbericht',
        applications: 'Bewerbungen',
        report: 'Bericht',
        active: {
            tab: 'Anbieter',
            description:
                'Die Anbieter, die über Messora für ihre eigenen Kunden senden.',
            waiting: 'Bewerbungen, die auf eine Entscheidung warten: {count}.',
            review: 'Bewerbungen prüfen',
            usage: 'Nutzung öffnen',
            search: 'Anbieter suchen',
            status: 'Status',
            emptyAction: 'Zu den Bewerbungen',
        },
        empty: 'Noch keine Anbieter.',
        emptyHint:
            'Genehmigte Bewerbungen und Workspaces mit der Anbieterfunktion erscheinen hier.',
        totals: {
            providers: 'Anbieter',
            customers: 'Unterkunden',
            customersHint: '{active} haben im Zeitraum gesendet',
            messages: 'Sendungen',
            messagesHint: '{failed} fehlgeschlagen',
            credits: 'Belastete Credits',
            creditsHint: '{granted} vergeben',
            cost: 'Meta-Kosten (Schätzung)',
        },
        chart: 'Sendungen nach Zeitraum',
        columns: {
            provider: 'Anbieter',
            plan: 'Tarif',
            customers: 'Unterkunden',
            messages: 'Sendungen',
            failed: 'Fehlgeschlagen',
            granted: 'Vergeben',
            consumed: 'Belastet',
            cost: 'Meta-Kosten',
            lastSent: 'Letzte Sendung',
        },
        detail: {
            topCustomers: 'Top-Kunden',
            topEmpty: 'Keine Sendungen in diesem Zeitraum.',
            failures: 'Fehler',
            failuresEmpty:
                'Keine fehlgeschlagenen Sendungen in diesem Zeitraum.',
            code: 'Code',
            reason: 'Grund',
            count: 'Sendungen',
            noCode: 'Kein Code',
            company: 'Unternehmen öffnen',
            description:
                'Nutzung dieses Anbieters: Unterkunden, Sendungen, Credits und die Kostenschätzung von Meta (UTC-Tage).',
        },
    },
};
export default provider;

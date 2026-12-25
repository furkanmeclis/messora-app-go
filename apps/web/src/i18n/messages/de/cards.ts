import type { Messages } from '../en';

/*
 * Card payments (PayTR), stored cards, automatic renewal, the
 * PayTR admin pages, the exchange rate page and contact tiers.
 */
const cards: Messages['cards'] = {
    pay: {
        button: 'Mit Karte zahlen',
        title: 'Mit Karte zahlen',
        description:
            'Sie zahlen auf der sicheren Seite von PayTR; 3-D Secure läuft darin. Messora sieht Ihre Kartennummer nie.',
        amount: 'Betrag (inkl. Steuer)',
        store: 'Meine Karte für automatische Verlängerungen speichern',
        storeHint:
            'Nur das Karten-Token von PayTR wird gespeichert. Sie können die Karte jederzeit löschen.',
        continue: 'Weiter zur Zahlung',
        opening: 'Zahlungsseite wird geöffnet…',
        test: 'Testmodus: Es wird kein echtes Geld belastet.',
        frameTitle: 'Sichere Zahlung über PayTR',
        disabled:
            'Kartenzahlungen sind noch nicht verfügbar; zahlen Sie per Banküberweisung.',
    },
    result: {
        successTitle: 'Zahlung eingegangen',
        success:
            'Vielen Dank. Proforma-Rechnung {number} ist bezahlt; der Beleg ist per E-Mail unterwegs.',
        pendingTitle: 'Ihre Zahlung wird bestätigt…',
        pending:
            'PayTR bestätigt die Zahlung. Das dauert in der Regel wenige Sekunden.',
        failedTitle: 'Die Zahlung ist nicht durchgegangen',
        failed: 'Es wurde nichts belastet. Sie können es erneut versuchen oder per Banküberweisung zahlen.',
        reason: 'Grund: {reason}',
        back: 'Zurück zur Abrechnung',
        notFound: 'Diese Zahlung wurde nicht gefunden.',
        again: 'Zur Abrechnung und erneut versuchen',
    },
    saved: {
        title: 'Gespeicherte Karten',
        description:
            'Bei PayTR für automatische Verlängerungen gespeicherte Karten. Nur ein Token wird gespeichert; die Standardkarte bezahlt Verlängerungen.',
        none: 'Keine gespeicherte Karte. Bezahlen Sie eine Proforma-Rechnung per Karte und wählen Sie „Meine Karte speichern“.',
        expires: 'Gültig bis {month}/{year}',
        default: 'Standard',
        makeDefault: 'Als Standard festlegen',
        delete: 'Löschen',
        deleteTitle: 'Diese Karte löschen?',
        deleteBody:
            'Die Karte wird auch bei PayTR gelöscht. Ohne Karte schaltet sich die automatische Verlängerung aus.',
        deleted: 'Karte gelöscht.',
        defaultSet: 'Standardkarte geändert.',
    },
    autoRenew: {
        label: 'Automatische Verlängerung',
        hint: 'Die Standardkarte bezahlt die Verlängerung {days} Tage vor Ende des Zeitraums; fehlgeschlagene Belastungen werden wiederholt. Sie können sie jederzeit ausschalten; solange sie aus ist, wird die Karte nicht belastet.',
        on: 'Automatische Verlängerung ist eingeschaltet.',
        off: 'Automatische Verlängerung ist ausgeschaltet.',
        needsCard: 'Speichern Sie zuerst eine Karte.',
    },
    tier: {
        label: 'Kontakte',
        range: '{min}–{max} Kontakte',
        unlimited: '{min}+ Kontakte',
        extra: '+{price}',
        current: 'Kontaktstufe: {range}',
        pending: 'Ab der nächsten Verlängerung: {range}',
    },
    quota: {
        title: 'Kontakte in diesem Zeitraum',
        hint: 'Jeder im Abrechnungszeitraum angelegte Kontakt zählt, auch gelöschte; die Zählung beginnt mit dem nächsten Zeitraum neu.',
    },
    admin: {
        nav: {
            paytr: 'Kartenzahlungen (PayTR)',
            callbacks: 'PayTR-Callbacks',
            cardPayments: 'Kartenzahlungen',
        },
        paytr: {
            title: 'Kartenzahlungen (PayTR)',
            description:
                'Händlereinstellungen von PayTR. Schlüssel und Salt werden versiegelt gespeichert und nie wieder angezeigt.',
            enabled: 'Kartenzahlungen aktiv',
            merchantId: 'Händler-ID',
            merchantKey: 'Händlerschlüssel',
            merchantSalt: 'Händler-Salt',
            secretSet:
                'Gespeichert – geben Sie einen neuen Wert ein, um ihn zu ersetzen',
            secretMissing: 'Nicht festgelegt',
            testMode: 'Testmodus',
            testModeHint:
                'Testmodus von PayTR: Zahlungen werden simuliert (für echte Zahlungen ausschalten).',
            callbackUrl:
                'Callback-URL (PayTR-Panel → Einstellungen → Bildirim URL)',
            allowedIps: 'Zulässige Callback-Adressen',
            allowedIpsHint:
                'Eine IP-Adresse oder ein CIDR-Bereich pro Zeile. Leer: jede Adresse (der Hash wird immer geprüft).',
            autoRenewDays:
                'Gespeicherte Karten so viele Tage vor Ende des Zeitraums belasten',
            retryDays: 'Wiederholen nach (Tage, kommagetrennt)',
            saved: 'PayTR-Einstellungen gespeichert.',
        },
        callbacks: {
            title: 'PayTR-Callbacks',
            description:
                'Jede von PayTR gesendete Benachrichtigung mit der Hash-Prüfung und dem Ergebnis der Verarbeitung. Eine fehlgeschlagene kann erneut verarbeitet werden.',
            received: 'Eingegangen',
            order: 'Bestell-Nr.',
            exactOrder: 'Exakte Bestell-Nr. (vollständig)',
            company: 'Unternehmen',
            status: 'PayTR-Status',
            statuses: { success: 'Erfolgreich', failed: 'Fehlgeschlagen' },
            amount: 'Betrag',
            hash: 'Hash',
            hashOk: 'gültig',
            hashBad: 'ungültig',
            ip: 'Absender',
            outcome: 'Ergebnis',
            outcomes: {
                processed: 'Verarbeitet',
                duplicate: 'Bereits angewendet',
                rejected: 'Abgelehnt',
                failed: 'Fehlgeschlagen',
                unknown_order: 'Unbekannte Bestellung',
            },
            payload: 'Payload',
            reprocess: 'Erneut verarbeiten',
            reprocessed: 'Erneut verarbeitet: {outcome}.',
            all: 'Alle Ergebnisse',
            empty: 'Noch keine PayTR-Benachrichtigungen.',
            emptyHint:
                'Hier erscheint das Ergebnis, das PayTR zu jeder Zahlung meldet.',
        },
        payments: {
            title: 'Kartenzahlungen',
            description:
                'Zahlungen auf der Seite von PayTR und Belastungen für automatische Verlängerungen aller Unternehmen.',
            kind: {
                checkout: 'Zahlungsseite',
                recurring: 'Automatische Verlängerung',
            },
            status: {
                pending: 'Ausstehend',
                paid: 'Bezahlt',
                failed: 'Fehlgeschlagen',
            },
            attempt: 'Versuch {n}',
            empty: 'Noch keine Kartenzahlungen.',
            nextAttempt: 'Nächster Versuch {date}',
            refunded: '{amount} erstattet',
            refundedLabel: 'Erstattet',
            proforma: 'Proforma-Rechnung',
            refund: 'Erstatten',
            refundTitle: 'Über PayTR erstatten',
            refundBody:
                'Das Geld geht zurück auf die Karte. Was die Zahlung geliefert hat (Zeitraum, Credits), wird nicht rückgängig gemacht: Passen Sie es in der Abrechnung des Unternehmens an.',
            refundAmount: 'Betrag ({currency})',
            refundReason: 'Grund',
            refunded_ok: 'Erstattung an PayTR gesendet.',
            inquiry: 'Bei PayTR abfragen',
            inquiryResult:
                'PayTR: {state} · eingezogen {collected} · erstattet {refunded}',
            paidState: 'bezahlt',
            notPaidState: 'nicht bezahlt',
            all: 'Alle Zahlungen',
            kindLabel: 'Art',
            failedReason: 'Fehlergrund',
            nextAttemptLabel: 'Nächster Versuch',
        },
        fx: {
            title: 'Wechselkurs',
            description:
                'Der USD → TRY-Devisenankaufskurs der Zentralbank. Verkäufe nutzen ihn nicht direkt: TL-Preise kommen aus dem TL-Preiskurs in den Abrechnungseinstellungen, den er vorausfüllen kann. Mit aktivem Tageskurs wird das TCMB-Bulletin (today.xml) stündlich abgerufen.',
            current: 'Aktueller Kurs',
            updated: 'Aktualisiert {date}',
            lastBulletin: 'Letztes TCMB-Bulletin: {date}',
            fetchError:
                'Letzter Abruf fehlgeschlagen: {error} – der letzte Kurs bleibt gültig.',
            auto: 'Täglicher TCMB-Kurs',
            rateType: 'TCMB-Feld',
            forexSelling: 'Devisenverkaufskurs (döviz satış)',
            banknoteSelling: 'Sortenverkaufskurs (efektif satış)',
            fetch: 'Jetzt abrufen',
            fetched: 'TCMB-Bulletin abgerufen.',
            manual: 'Kurs manuell festlegen',
            manualHint:
                'Wird sofort übernommen. Mit aktivem Tageskurs ersetzt ihn das nächste Bulletin.',
            apply: 'Anwenden',
            applied: 'Kurs angewendet.',
            settingsSaved: 'Wechselkurseinstellungen gespeichert.',
            history: 'Verlauf',
            historyEmpty: 'Noch keine Kurse.',
            day: 'Tag',
            currency: 'Währung',
            source: 'Quelle',
            rate: 'Kurs',
            sources: { tcmb: 'TCMB', manual: 'Manuell' },
            inEffect: 'angewendet',
        },
        tiers: {
            title: 'Kontaktstufen',
            description:
                'Bereiche, in denen dieser Tarif verkauft wird. Der Preis einer Stufe wird zum Tarifpreis addiert; ihre Obergrenze ist das Kontaktlimit des Unternehmens. Lassen Sie die Liste leer, um keine Stufen zu verwenden.',
            key: 'Schlüssel',
            max: 'Bis (Kontakte; 0 = unbegrenzt)',
            monthly: 'Monatlich (USD)',
            yearly: 'Jährlich (USD, leer = 10 Monate)',
            add: 'Stufe hinzufügen',
            remove: 'Entfernen',
            save: 'Stufen speichern',
            saved: 'Kontaktstufen gespeichert.',
        },
    },
};

export default cards;

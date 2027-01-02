import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Kanäle',
    description: 'Ihre verbundenen WhatsApp-Konten und Telefonnummern.',
    loading: 'Wird geladen',
    accounts: {
        title: 'WhatsApp-Konten',
        description:
            'Die WhatsApp-Business-Konten, zu denen Ihre Nummern gehören.',
        label: 'WhatsApp-Konten',
        empty: 'Kein WhatsApp-Konto verbunden',
        emptyManage:
            'Verbinden Sie ein WhatsApp-Business-Konto, um Nachrichten, Vorlagen und Kampagnen zu senden.',
        emptyAsk:
            'Bitten Sie einen Administrator, ein WhatsApp-Business-Konto zu verbinden.',
        statuses: {
            active: 'Aktiv',
            error: 'Fehler',
            disabled: 'Deaktiviert',
            disconnected: 'Getrennt',
        },
        disconnected: {
            reconnect: 'Wieder verbinden',
            reconnectHint:
                'Wählen Sie im Fenster von Meta dasselbe WhatsApp-Business-Konto und dieselbe Nummer. Wartende Antworten werden gesendet und pausierte Kampagnen gehen dort weiter, wo sie aufgehört haben.',
            reconnectManaged: 'Erneut verbinden',
            reconnectManagedHint:
                'Messora hat diese Nummer für Sie verbunden; das Fenster von Meta öffnet sich nicht. Wartende Antworten werden gesendet und pausierte Kampagnen gehen dort weiter, wo sie aufgehört haben.',
            reconnectOwnHint:
                'Geben Sie ein neues Zugriffstoken ein. Wartende Antworten werden gesendet und pausierte Kampagnen gehen dort weiter, wo sie aufgehört haben.',
            since: 'Seit {when} wird nichts gesendet. Antworten aus dem Posteingang warten, Kampagnen sind pausiert.',
            reasons: {
                partner_removed:
                    'Die Verbindung wurde in der WhatsApp Business App oder im Business Manager entfernt.',
                app_uninstalled:
                    'Die Messora-App wurde aus dem WhatsApp-Business-Konto entfernt.',
                offboarded:
                    'WhatsApp hat die Verbindung dieser Nummer beendet. Das kann passieren, wenn die WhatsApp Business App lange nicht geöffnet oder auf ein anderes Telefon übertragen wurde.',
                token_lost:
                    'Meta akzeptiert den Zugriff des Kontos nicht mehr.',
            },
        },
        noAppSecret: 'Kein App-Geheimcode',
        wabaId: 'WABA-ID',
        appId: 'App-ID',
        lastSynced: 'Zuletzt synchronisiert',
        connected: 'Verbunden',
        sync: 'Synchronisieren',
        synced: '{numbers} Telefonnummer(n) und {templates} Vorlage(n) synchronisiert.',
        enable: 'Aktivieren',
        disable: 'Deaktivieren',
        lastErrorHint:
            'Bis die Verbindung wieder funktioniert, schlagen Sendungen sofort fehl.',
        viewTemplates: 'Vorlagen ansehen',
    },
    connect: {
        open: 'Konto verbinden',
        title: 'WhatsApp-Business-Konto verbinden',
        description:
            'Verwenden Sie ein dauerhaftes System-User-Token mit den Berechtigungen whatsapp_business_messaging und whatsapp_business_management. Messora prüft es bei Meta, bevor etwas gespeichert wird.',
        name: 'Name',
        namePlaceholder: 'Hauptmarke',
        wabaId: 'WhatsApp-Business-Konto-ID',
        digitsOnly: 'Nur Ziffern',
        wabaIdHint: 'Nur Ziffern, aus Meta Business Suite → WhatsApp-Konten.',
        accessToken: 'Zugriffstoken',
        accessTokenHint:
            'Wird verschlüsselt gespeichert und nie wieder angezeigt.',
        appId: 'App-ID',
        appIdHint: 'Ihre Meta-App: App-Einstellungen → Allgemeines.',
        appSecret: 'App-Geheimcode',
        appSecretHint:
            'Auf derselben Seite wie die App-ID. Damit wird die Signatur jedes Webhooks Ihrer App geprüft; verschlüsselt gespeichert, nie wieder angezeigt.',
        submit: 'Verbinden',
        done: 'Konto verbunden. Telefonnummern und Vorlagen wurden importiert.',
    },
    edit: {
        open: 'Bearbeiten / Token ersetzen',
        title: '{name} bearbeiten',
        description:
            'Lassen Sie ein Geheimnis leer, um das aktuelle zu behalten. Ein neues Token wird zuerst bei Meta geprüft.',
        nameHint: 'Dieser Name erscheint nur in Messora.',
        name: 'Name',
        accessToken: 'Neues Zugriffstoken',
        accessTokenHint:
            'Wird zuerst bei Meta geprüft (Gültigkeit, Berechtigungen, Ablauf). Ein funktionierendes Token reaktiviert das Konto sofort.',
        appIdHint:
            'Mit App-ID und Geheimcode kann Messora den Ablauf des Tokens lesen und kurzlebige User-Tokens in 60-Tage-Tokens umwandeln.',
        appSecret: 'Neuer App-Geheimcode',
        secretConfigured: 'Ein App-Geheimcode ist konfiguriert.',
        noSecret:
            'Noch kein App-Geheimcode: Webhooks werden abgelehnt, bis Sie einen hinzufügen.',
        disabled: 'Konto deaktiviert.',
        enabled: 'Konto aktiviert.',
        credentialsUpdated: 'Zugangsdaten aktualisiert.',
        updated: 'Konto aktualisiert.',
    },
    token: {
        permanent: 'Dauerhaftes Token',
        until: 'Gültig bis {date}',
        expired: 'Token abgelaufen',
        unknown: 'Token nicht geprüft',
        systemUser: 'System-User-Token',
        type: '{type}-Token',
        checkedAt: 'Geprüft {date}',
        neverChecked: 'Nie geprüft',
        check: 'Verbindung prüfen',
        checkOk: 'Die Verbindung funktioniert.',
        checkFailed: 'Meta hat das Token abgelehnt; siehe Konto.',
        replace: 'Token ersetzen',
        code: 'Code {code}',
        metaSays: 'Meta meldet: {text}',
        problemHint:
            'Von diesem Konto kann nichts gesendet werden, bis die Verbindung erneuert ist. Wartende Nachrichten schlagen deshalb fehl.',
    },
    guide: {
        title: 'Ein Token erhalten, das nie abläuft',
        why: 'Aus dem App-Dashboard oder dem Graph Explorer kopierte Tokens laufen innerhalb von Stunden oder Tagen ab, und das Konto sendet dann nicht mehr. Ein System-User-Token läuft nicht ab.',
        step1: 'Öffnen Sie Meta-Unternehmenseinstellungen → Nutzer → Systemnutzer und fügen Sie einen Systemnutzer mit der Rolle Admin hinzu.',
        step2: 'Weisen Sie Assets zu: Ihr WhatsApp-Konto (volle Kontrolle) und Ihre Meta-App.',
        step3: 'Klicken Sie auf „Neuen Token generieren“, wählen Sie Ihre App und setzen Sie den Token-Ablauf auf „Nie“.',
        step4: 'Aktivieren Sie die Berechtigungen whatsapp_business_messaging und whatsapp_business_management.',
        step5: 'Kopieren Sie das Token und fügen Sie es hier ein. Messora prüft es vor dem Speichern bei Meta.',
        open: 'Systemnutzer in den Unternehmenseinstellungen öffnen',
    },
    disconnect: {
        open: 'Trennen',
        title: '{name} trennen?',
        blockedTitle: 'Dieses Konto kann nicht entfernt werden',
        description:
            'Seine Telefonnummern und Vorlagen werden aus Messora entfernt. Konten mit Nachrichtenverlauf können nicht entfernt werden; deaktivieren Sie sie stattdessen.',
        blockedDescription:
            '{reason} Unterhaltungen und Zustellverlauf verweisen auf seine Nummern, daher bleibt es bestehen; ein deaktiviertes Konto sendet nichts und kann später wieder aktiviert werden.',
        disableInstead: 'Stattdessen deaktivieren',
        confirm: 'Trennen',
        done: 'Konto getrennt.',
    },
    phoneApp: {
        title: 'Nummern, die auch auf dem Telefon genutzt werden',
        description:
            'Diese Nummern sind auch in der WhatsApp-Business-App auf dem Telefon aktiv. Nachrichten von beiden Seiten erscheinen auf dem Telefon und im Posteingang.',
        limit: 'Es werden höchstens {mps} Nachrichten pro Sekunde gesendet. Dieses Limit legt Meta fest.',
        contacts: 'Adressbuch des Telefons',
        history: 'Chatverlauf',
        counts: '{messages} Nachrichten und {contacts} neue Kontakte übertragen.',
        contactStates: {
            pending:
                'von Meta noch nicht angenommen, wird automatisch erneut versucht',
            requested:
                'angefordert; eingehende Kontakte erscheinen unter Kontakte',
            transferred_earlier:
                'früher angefordert, wird nicht erneut angefordert',
            requested_elsewhere:
                'über eine andere Verbindung angefordert, kommt nicht in Messora an',
            failed: 'nicht übertragen, die Frist ist abgelaufen',
        },
        historyStates: {
            pending:
                'von Meta noch nicht angenommen, wird automatisch erneut versucht',
            waiting: 'warten, bis Meta ihn vom Telefon sendet',
            nothing: 'vom Telefon ist nichts angekommen',
            running: 'wird übertragen, {progress} %',
            done: 'übertragen',
            declined: 'auf dem Telefon nicht freigegeben',
            transferred_earlier:
                'früher angefordert, wird nicht erneut angefordert',
            requested_elsewhere:
                'über eine andere Verbindung angefordert, kommt nicht in Messora an',
            failed: 'nicht übertragen, die Frist ist abgelaufen',
        },
        historyHints: {
            running:
                'Meta empfiehlt, die App auf dem Telefon während der Übertragung geöffnet zu lassen.',
            nothing:
                'Bisher sind keine früheren Chats angekommen. Gibt es auf dem Telefon keine, sendet Meta nichts. Kommen sie später an, erscheinen sie hier.',
            declined:
                'Wenn Sie ihn doch freigeben möchten, trennen Sie die Verbindung in der App auf dem Telefon und verbinden Sie die Nummer erneut; der Verlauf wird dann noch einmal angefordert.',
            failed: 'Frühere Chats sind nicht angekommen. Neue Nachrichten und alles, was Sie auf dem Telefon schreiben, kommen weiterhin an.',
        },
        help: {
            title: 'Gut zu wissen, wenn Sie auch das Telefon nutzen',
            devices:
                'Beim Verbinden trennt Meta die mit dem Telefon verknüpften Computer und Tablets; verknüpfen Sie sie danach erneut über das Telefon. WhatsApp für Windows und Wear OS werden nicht unterstützt.',
            open: 'Wird die App auf dem Telefon etwa 14 Tage nicht genutzt, kann Meta die Verbindung beenden.',
            notSynced:
                'Gruppenchats sowie Sprach- und Videoanrufe bleiben nur auf dem Telefon.',
            turnedOff:
                'In Einzelchats werden selbstlöschende Nachrichten, Einmalansicht und Live-Standort ausgeschaltet. Broadcast-Listen können nicht mehr genutzt, bestehende nur noch gelesen werden.',
            media: 'Fotos und Dateien kommen nur für die letzten 14 Tage vor dem Verbinden an. Ältere öffnen Sie in WhatsApp auf dem Telefon.',
            disconnect:
                'Um die Verbindung zu entfernen, öffnen Sie in der App auf dem Telefon Einstellungen → Konto → Business Platform und trennen Sie sie dort.',
            gap: 'Der Chatverlauf wird einmal übertragen. Wenn Sie die Verbindung trennen und die Nummer erneut verbinden, werden die in der Zwischenzeit auf dem Telefon gesendeten und empfangenen Nachrichten nicht in Messora importiert. Sie finden sie in WhatsApp auf dem Telefon.',
        },
    },
    capacity: {
        title: 'Sendekapazität pro Nummer',
        description:
            'Nummern mit sendenden oder wartenden Kampagnen: die aktuelle Rate gegenüber der Obergrenze von Meta, der Anteil für Kampagnen und das Nachrichtenlimit.',
        line: '{rate} von {ceiling} Nachr./s · Kampagnen erhalten {capacity}',
        limit: 'Nachrichtenlimit {used}/{limit} in 24 Std.',
        noLimit: 'Kein Nachrichtenlimit',
    },
    numbers: {
        title: 'Telefonnummern',
        description:
            'Die Standardnummer sendet immer dann, wenn eine Anfrage oder Kampagne keinen Absender angibt.',
        empty: 'Noch keine Telefonnummern. Sie werden importiert, wenn ein Konto verbunden oder synchronisiert wird.',
        number: 'Nummer',
        verifiedName: 'Verifizierter Name',
        account: 'Konto',
        quality: 'Qualität',
        messagingLimit: 'Nachrichtenlimit',
        throughput: 'Durchsatz: {level}',
        throughputs: { STANDARD: 'Standard', HIGH: 'hoch' },
        perDay: '{count} Person in 24 Stunden|{count} Personen in 24 Stunden',
        unlimited: 'Unbegrenzt',
        limitAssumed:
            'Meta hat das Nachrichtenlimit noch nicht gemeldet. Bis dahin gehen Kampagnen an höchstens {count} Personen pro Tag.',
        throughputMps: 'Durchsatz',
        coexistence: 'Auch auf dem Telefon',
        capWarning:
            'Diese Nummer wird auch in der WhatsApp-Business-App genutzt, daher erlaubt Meta höchstens {mps} Nachrichten pro Sekunde. Große Kampagnen dauern länger.',
        perSecond: '{mps} Nachr./s',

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
        signalsChecked: 'Bei Meta geprüft {when}',
        default: 'Standard',
        setDefault: 'Als Standard festlegen',
        defaultChanged: 'Standardnummer geändert.',
        notificationMode: 'Benachrichtigungsmodus',
        notificationOnly: 'Nur Benachrichtigungen',
        notificationOffLabel: 'Posteingang',
        notificationOn: 'Der Benachrichtigungsmodus ist aktiviert.',
        notificationOff:
            'Der Benachrichtigungsmodus ist deaktiviert; der Posteingang zeigt diese Nummer wieder an.',
        notificationConfirmTitle:
            '{number} nur für Benachrichtigungen verwenden?',
        notificationConfirmBody:
            'Ihre Unterhaltungen verlassen den Posteingang, und Ora, Automatisierungen und automatische Antworten reagieren darauf nicht mehr. Antworten werden weiterhin gespeichert und erreichen Ihre Webhooks (reply.received); ein Stoppwort wie STOP oder İPTAL meldet den Empfänger ab.',
        notificationConfirm: 'Einschalten',
        qualities: {
            unknown: 'Unbekannt',
            high: 'Hoch',
            medium: 'Mittel',
            low: 'Niedrig',
        },
    },
    webhook: {
        title: 'Webhook-Einrichtung',
        description:
            'Tragen Sie diese Werte im Dashboard der Meta-App unter WhatsApp → Konfiguration ein. Die Callback-URL muss über öffentliches HTTPS erreichbar sein.',
        signatureOff: 'Signaturprüfung ist ausgeschaltet',
        signatureOffHint:
            'Kein Konto hat einen App-Geheimcode, daher wird jeder Webhook von Meta abgelehnt: keine eingehenden Nachrichten und keine Zustellungsupdates. Fügen Sie einem Konto den App-Geheimcode hinzu (Bearbeiten / Token ersetzen).',
        callbackUrl: 'Callback-URL',
        verifyToken: 'Verifizierungstoken',
        copyCallbackUrl: 'Callback-URL kopieren',
        copyVerifyToken: 'Verifizierungstoken kopieren',
        copied: '{label} kopiert',
        copyFailed:
            'Kopieren ist hier nicht erlaubt; markieren Sie den Text stattdessen.',
        fields: 'Diese Felder abonnieren',
    },
    meta: {
        tab: 'WhatsApp / Meta',
        title: 'WhatsApp-/Meta-Verbindung',
        unavailable: {
            title: 'Neue Verbindungen sind derzeit nicht möglich',
            body: 'Ihre verbundenen Nummern funktionieren weiter. Für eine neue Nummer schreiben Sie unserem Support.',
            support: 'Support kontaktieren',
        },
        description:
            'Verbinden Sie die eigene Meta-App Ihres Unternehmens. Messora verwendet nur Ihre Zugangsdaten: Die Webhooks von Meta erreichen Ihre eigene Adresse und werden mit Ihrem App-Geheimcode verifiziert.',
        method: {
            title: 'Verbindungsmethode',
            ownApp: 'Ihre eigene Meta-App',
            ownAppHint:
                'Erstellen Sie eine Meta-App, fügen Sie WhatsApp hinzu und tragen Sie hier App-ID, App-Geheimcode und ein System-User-Token ein. Volle Kontrolle; jetzt verfügbar.',
            techProvider: 'Messora Tech Provider',
            soon: 'Demnächst',
            techProviderHint:
                'Mit wenigen Klicks mit Meta verbinden, ohne eine App zu erstellen. Verfügbar, sobald Meta Messora als Tech Provider genehmigt hat.',
            techProviderHintOn:
                'Mit wenigen Klicks über die Meta-App von Messora mit Meta verbinden, ohne eine App zu erstellen.',
        },
        steps: {
            title: 'Ihre eigene Meta-App verbinden',
            description: 'Befolgen Sie die Schritte der Reihe nach.',
            app: {
                title: 'Meta-App erstellen',
                body: 'Wählen Sie unter Meta for Developers → Meine Apps → App erstellen den Typ „Business“ und fügen Sie das Produkt WhatsApp hinzu. Unter App-Einstellungen → Allgemeines finden Sie App-ID und App-Geheimcode.',
                link: 'Meta for Developers öffnen',
            },
            token: {
                title: 'System-User-Token erstellen',
                body: 'Fügen Sie unter Unternehmenseinstellungen → Systemnutzer einen Admin-Systemnutzer hinzu, weisen Sie ihm Ihre App und Ihr WhatsApp-Konto zu und generieren Sie ein Token, das nie abläuft, mit whatsapp_business_messaging und whatsapp_business_management.',
            },
            account: {
                title: 'Zugangsdaten eingeben',
                body: 'App-ID, App-Geheimcode, das System-User-Token und Ihre WhatsApp-Business-Konto-ID. Messora prüft sie vor dem Speichern bei Meta; Geheimnisse werden verschlüsselt gespeichert und nie wieder angezeigt.',
                connect: 'Konto verbinden',
                another: 'Weiteres Konto verbinden',
                manage: 'Zugangsdaten ersetzen und Nummern verwalten Sie unter Kanäle.',
            },
            webhook: {
                title: 'Webhook in Ihrer App einrichten',
                body: 'Öffnen Sie in Ihrer App WhatsApp → Konfiguration → Webhook → Bearbeiten, fügen Sie die Callback-URL und das Verifizierungstoken von unten ein und klicken Sie auf „Verifizieren und speichern“. Abonnieren Sie dann diese Felder:',
            },
            test: {
                title: 'Verbindung testen',
                body: 'Messora prüft das Token, die Telefonnummern und das Webhook-Abonnement Ihrer App für das WhatsApp-Konto (und legt es an, falls es fehlt) und zeigt dann, ob Webhooks ankommen.',
            },
        },
        hostUrl: 'Alternative Adresse',
        hostUrlHint:
            'Die eigene Adresse Ihres Workspace nimmt dieselben Webhooks an, für bestehende Einrichtungen. Bevorzugen Sie die Callback-URL oben: Sie ändert sich nicht mit Ihrer Domain.',
        rotate: {
            open: 'Neue Adresse',
            title: 'Neue Webhook-Adresse erstellen?',
            description:
                'Verwenden Sie dies, wenn die Adresse bekannt geworden ist. Tragen Sie die neue Callback-URL in Ihrer Meta-App ein; die alte funktioniert noch für den gewählten Zeitraum.',
            grace: 'Die alte Adresse funktioniert weiter',
            graceNone: 'Stoppt sofort',
            graceDay: 'für 24 Stunden',
            grace3: 'für 3 Tage',
            graceWeek: 'für 7 Tage',
            confirm: 'Neue Adresse erstellen',
            done: 'Neue Webhook-Adresse erstellt. Tragen Sie sie in Ihrer Meta-App ein.',
            previousUntil:
                'Die vorherige Adresse funktioniert noch bis {date}.',
        },
        verify: {
            open: 'Neues Verifizierungstoken',
            title: 'Verifizierungstoken ersetzen?',
            description:
                'Meta fragt es nur ab, wenn die Callback-URL verifiziert wird. Das alte Token funktioniert sofort nicht mehr; geben Sie das neue ein, wenn Sie erneut verifizieren.',
            confirm: 'Ersetzen',
            done: 'Verifizierungstoken ersetzt.',
        },
        health: {
            title: 'Verbindungszustand',
            description: 'Was Messora von den Webhooks Ihrer App sieht.',
            lastWebhook: 'Letzter Webhook',
            never: 'Noch keiner',
            signatureFailures: 'Abgelehnte Signaturen',
            lastAt: 'zuletzt {date}',
            mismatches: 'Ereignisse für nicht verbundene Konten',
            noSecret:
                'Noch kein Konto hat einen App-Geheimcode, daher wird jeder Webhook von Meta abgelehnt.',
            signatureHint:
                'Letzte Webhooks hatten eine falsche Signatur. Prüfen Sie, ob der App-Geheimcode zu der App gehört, deren Webhook hierher zeigt.',
            mismatchHint:
                'Ihre App hat Ereignisse für das WhatsApp-Konto {waba} gesendet, das hier nicht verbunden ist; sie wurden verworfen. Verbinden Sie dieses Konto oder kündigen Sie sein Abonnement in Ihrer App.',
            tokens: 'Zugriffstokens',
        },
        test: {
            button: 'Verbindung testen',
            ok: 'Die Verbindung funktioniert.',
            failed: 'Der Test hat ein Problem gefunden.',
            none: 'Verbinden Sie zuerst ein Konto; der Test läuft pro Konto.',
            keys: {
                app_secret: 'App-Zugangsdaten',
                token: 'Zugriffstoken',
                phone_numbers: 'Telefonnummern',
                subscription: 'Webhook-Abonnement',
                webhook_target: 'Webhook-Adresse',
                webhook: 'Empfangene Webhooks',
                inbound: 'Kundennachrichten',
            },
            codes: {
                app_secret_missing:
                    'Es ist kein App-Geheimcode gespeichert, daher werden die Webhooks dieses Kontos abgelehnt. Fügen Sie ihn über Bearbeiten / Token ersetzen hinzu.',
                app_id_missing:
                    'Es ist keine App-ID gespeichert; das Token kann nicht mit Ihrer App geprüft werden, und Medienvorlagen können nicht erstellt werden.',
                app_ok: 'App-ID und App-Geheimcode sind gespeichert.',
                token_invalid: 'Meta hat das Token abgelehnt: {detail}',
                token_unchecked:
                    'Meta hat den Ablauf des Tokens nicht gemeldet. Prüfen Sie, ob App-ID und App-Geheimcode zur selben App gehören, oder verwenden Sie ein System-User-Token.',
                token_other_app:
                    'Das Token gehört zur App {token_app}, nicht zur App-ID {app_id}. Verwenden Sie ein System-User-Token derselben App.',
                token_expires:
                    'Das Token läuft am {expires_at} ab. Ersetzen Sie es durch ein System-User-Token, das nie abläuft.',
                token_ok: 'Gültig und läuft nie ab.',
                numbers_error:
                    'Meta hat das Auflisten der Telefonnummern abgelehnt: {detail}',
                numbers_none:
                    'Das WhatsApp-Konto hat noch keine Telefonnummer; fügen Sie im WhatsApp Manager eine hinzu.',
                numbers_ok: '{count} Telefonnummer(n) gefunden.',
                subscription_error:
                    'Das Webhook-Abonnement konnte nicht gelesen oder erstellt werden: {detail}',
                subscribed_now:
                    'Ihre App hatte die Webhooks des Kontos nicht abonniert; Messora hat das jetzt nachgeholt.',
                subscribed: 'Ihre App hat die Webhooks des Kontos abonniert.',
                not_subscribed:
                    'Ihre App hat die Webhooks des Kontos immer noch nicht abonniert.',
                webhook_none:
                    'Es ist noch kein Webhook angekommen. Prüfen Sie Callback-URL, Verifizierungstoken und die abonnierten Felder in Ihrer App; das erste Ereignis kommt mit der nächsten Nachricht oder dem nächsten Status.',
                webhook_unknown:
                    'Der Webhook-Zustand konnte nicht gelesen werden.',
                webhook_signature:
                    'Webhooks kommen an, aber der letzte ({at}) hatte eine falsche Signatur. Prüfen Sie den App-Geheimcode.',
                webhook_ok: 'Der letzte Webhook kam {at} an.',
                target_ok:
                    'Meta sendet die Nachrichten-Webhooks der Nummern an Messora.',
                target_waba_elsewhere:
                    'Das WhatsApp-Konto sendet die Nachrichten-Webhooks Ihrer App an {url} (eine alternative Callback-URL), nicht an Messora. Entfernen Sie die Umleitung oder setzen Sie sie auf die Callback-URL von Messora.',
                target_number_elsewhere:
                    'Meta sendet die Nachrichten-Webhooks von {number} an {url} (die alternative Callback-URL der Nummer), nicht an Messora. Entfernen Sie die Umleitung oder setzen Sie sie auf die Callback-URL von Messora.',
                target_app_elsewhere:
                    'Die Callback-URL Ihrer App ist {url}, nicht die von Messora. Tragen Sie in der App (WhatsApp → Konfiguration) die Callback-URL von Messora ein.',
                target_unchecked:
                    'Meta hat nicht angegeben, wohin es die Webhooks der Nummern sendet ({detail}); übersprungen.',
                target_unreported:
                    'Meta hat nicht angegeben, wohin es die Webhooks der Nummern sendet; übersprungen.',
                inbound_none:
                    'Meta meldet Ihre Nachrichten von {number} als zugestellt, aber es ist nie eine Kundennachricht angekommen (geprüft über {days} Tage). Schreiben Kunden an diese Nummer, leitet Meta ihre Nachrichten womöglich an ein anderes Unternehmen oder eine andere App: Öffnen Sie in den Meta-Unternehmenseinstellungen Konten → WhatsApp-Konten → das Konto → die Nummer → „Conversation routing“ und wählen Sie Ihre Messora-App.',
                inbound_silent:
                    'Meta meldet Ihre Nachrichten von {number} als zugestellt, aber seit {days} Tagen ist keine Kundennachricht angekommen (die letzte {at}). Schreiben Kunden an diese Nummer, leitet Meta ihre Nachrichten womöglich an ein anderes Unternehmen oder eine andere App: Öffnen Sie in den Meta-Unternehmenseinstellungen Konten → WhatsApp-Konten → das Konto → die Nummer → „Conversation routing“ und wählen Sie Ihre Messora-App.',
                inbound_ok: 'Kundennachrichten kommen an; die letzte {at}.',
                inbound_quiet:
                    'Zu wenige Nachrichten in den letzten {days} Tagen, um zu sagen, ob Kundennachrichten ankommen.',
                inbound_unknown:
                    'Die letzten Nachrichten der Nummern konnten nicht gelesen werden; übersprungen.',
            },
        },
        explain: {
            where: 'Wo es zu beheben ist',
            details: 'Details',
            code: 'Meta-Code',
            raw: 'Originaltext von Meta',
            trace: 'Trace-ID (für den Support)',
        },
        tp: {
            numberTitle:
                'Wird diese Nummer gerade auf einem Telefon in WhatsApp genutzt?',
            numberBody:
                'Vor dem Verbinden müssen Sie das Konto in der App löschen. Danach funktioniert die Nummer dort nicht mehr, und WhatsApp löscht die Chats samt Sicherung. Exportieren Sie wichtige Chats vorher oder nehmen Sie eine zweite Nummer: Jeder Anschluss, der SMS oder Anrufe empfängt, genügt, auch das Festnetz.',
            more: 'Gebühren, Berechtigungen und PIN',
            connectAnother: 'Weitere Nummer verbinden',
            askSupport: 'Schreiben Sie unserem Support',
            successNumber:
                'Nachrichten an {phone} kommen ab jetzt in Ihrem Posteingang an.',
            paymentMethodLink: 'WhatsApp Manager öffnen',
            title: 'Mit Meta verbinden',
            description:
                'Verbinden Sie Ihre WhatsApp-Nummer im Fenster von Meta: Melden Sie sich mit Facebook an, wählen Sie Unternehmen und Nummer und geben Sie den erhaltenen Code ein.',
            permissionsTitle: 'Was Sie Messora gewähren',
            scopes: {
                whatsapp_business_management:
                    'das gewählte WhatsApp-Business-Konto verwalten: Nummern, Vorlagen, Einstellungen und Webhooks',
                whatsapp_business_messaging:
                    'Nachrichten über seine Nummern senden und empfangen',
                business_management:
                    'das im Fenster gewählte Business-Portfolio lesen, beschränkt auf die von Ihnen geteilten Assets',
            },
            revoke: 'Sie können den Zugriff von Messora jederzeit entfernen: hier über Trennen oder in den Meta-Unternehmenseinstellungen → Integrationen.',
            billingTitle: 'Meta rechnet die Nachrichten mit Ihnen ab',
            billingHint:
                'WhatsApp-Gesprächs- und Nachrichtengebühren stellt Meta Ihrem eigenen WhatsApp Business-Konto in Rechnung, nicht Messora, auch wenn Sie sich über Messora verbinden. Fügen Sie im Meta-Fenster oder direkt danach im WhatsApp Manager Ihre eigene Zahlungsmethode hinzu (Zahlungsmethode hinzufügen): Ohne sie stellt Meta kostenpflichtige Nachrichten wie Marketing- und Service-Vorlagen nicht zu.',
            pinTitle: 'PIN für die zweistufige Verifizierung',
            pinHint:
                'Meta registriert die Nummer mit einer 6-stelligen PIN. Falls die Nummer bereits eine hat, geben Sie sie ein.',
            pinAuto: 'Messora eine wählen lassen (danach einmal angezeigt)',
            pinOwn: 'Meine eigene PIN verwenden',
            pinLabel: '6-stellige PIN',
            pinInvalid: 'Die PIN hat 6 Ziffern.',
            pinShown:
                'Die PIN Ihrer Nummer. Sie brauchen sie, wenn Sie die Nummer später umziehen, und sie wird nur jetzt angezeigt: Bitte notieren Sie sie.',
            pinCopy: 'PIN kopieren',
            pinCopied: 'PIN kopiert',
            connect: 'Mit Meta verbinden',
            sdkLoading: 'Fenster von Meta wird geladen…',
            sdkFailed:
                'Das Fenster von Meta konnte nicht geladen werden. Stellen Sie sicher, dass der Browser facebook.com nicht blockiert, und versuchen Sie es erneut.',
            popupOpen: 'Schließen Sie die Schritte im Fenster von Meta ab…',
            cancelledByUser:
                'Das Fenster von Meta wurde geschlossen, es wurde nichts verbunden. Sie können es jederzeit erneut versuchen. Kommen Sie nicht weiter?',
            noNumber: 'Im Fenster von Meta wurde keine Telefonnummer gewählt.',
            metaError: 'Meta hat einen Fehler gemeldet: {message}',
            coexistence:
                'Nummern, die in der WhatsApp-Business-App bleiben (Koexistenz), werden noch nicht unterstützt; wählen Sie eine Nummer für die Cloud API.',
            kindTitle: 'Wie wird die Nummer genutzt?',
            kindCloud: 'Nur in Messora',
            kindCloudHint:
                'Eine neue Nummer oder eine, die Sie aus WhatsApp auf dem Telefon herausnehmen.',
            kindApp: 'Auf dem Telefon und in Messora',
            kindAppHint:
                'Die Nummer bleibt in der WhatsApp-Business-App auf Ihrem Telefon.',
            app: {
                once: 'Ihre Kontakte und die Chats der letzten 6 Monate werden einmalig an Messora übertragen. Lassen Sie die WhatsApp-Business-App auf dem Telefon geöffnet, bis die Übertragung abgeschlossen ist.',
                speed: 'Über diese Nummer werden höchstens 20 Nachrichten pro Sekunde gesendet. Diese Grenze setzt Meta.',
                devices:
                    'Verknüpfte Computer und Tablets werden von WhatsApp abgemeldet; Sie können sie danach vom Telefon aus wieder verknüpfen.',
                controller:
                    'Für Ihre Kontakte und Chats ist Ihr Unternehmen der Verantwortliche. Messora verarbeitet sie in Ihrem Auftrag als Auftragsverarbeiter.',
                dpa: 'Vertrag zur Auftragsverarbeitung',
                confirm:
                    'Ich habe meine Kunden informiert und habe eine Rechtsgrundlage für die Übertragung meiner Kontakte und des Chatverlaufs der letzten 6 Monate',
                confirmFirst:
                    'Die Nummer dieses Kontos wird auch auf dem Telefon genutzt. Wählen Sie zum erneuten Verbinden zuerst oben „Auf dem Telefon und in Messora“ und setzen Sie das Häkchen zur Bestätigung.',
                chooseFirst:
                    'Im Fenster von Meta wurde eine Nummer aus der WhatsApp-Business-App gewählt. Es wurde nichts verbunden. Wählen Sie dafür oben „Auf dem Telefon und in Messora“ und versuchen Sie es erneut.',
                region: 'Meta erlaubt es für Nummern aus diesem Land noch nicht, sie zu verbinden und in der WhatsApp-Business-App zu behalten. Sie können die Nummer nur in Messora nutzen.',
                update: 'Die WhatsApp-Business-App auf Ihrem Telefon ist veraltet. Aktualisieren Sie sie und versuchen Sie es erneut.',
                disconnect:
                    'Diese Nummer bleibt in der WhatsApp-Business-App auf Ihrem Telefon. Die Verbindung bei Meta entfernen Sie dort: Öffnen Sie in der App Einstellungen → Konto → Business Platform und trennen Sie sie.',
                elsewhereHint:
                    'Trennen Sie dafür in der App auf dem Telefon die alte Verbindung (Einstellungen → Konto → Business Platform) und verbinden Sie die Nummer hier erneut.',
                reconnectOnly:
                    'Eine neue Nummer, die auf dem Telefon bleibt, kann derzeit nicht verbunden werden. Mit dieser Auswahl können Sie nur eine bereits so verbundene Nummer über ihr Konto unten erneut verbinden.',
                leftConfirm:
                    'Diese Nummer wird nicht mehr in der WhatsApp-Business-App genutzt',
                cancelTitle: 'Verbindung abbrechen?',
                cancelBody:
                    'Die Daten auf dem Telefon wurden bereits für Messora angefordert, und Meta nimmt diese Anforderung nur einmal an. Wenn Sie jetzt abbrechen, können unterwegs befindliche Daten verloren gehen und für diese Nummer nicht erneut angefordert werden. Um die Verbindung abzuschließen, brechen Sie nicht ab: Versuchen Sie es erneut oder verbinden Sie die Nummer noch einmal.',
                syncTitle: 'Übertragung vom Telefon',
                contacts: 'Kontakte',
                history: 'Chatverlauf',
                states: {
                    pending:
                        'von Meta noch nicht angenommen, wird automatisch erneut versucht',
                    requested: 'angefordert, kommt vom Telefon',
                    transferred_earlier:
                        'bereits angefordert, wird nicht erneut angefordert; kommt eventuell noch an',
                    requested_elsewhere:
                        'laut Meta bereits über eine andere Verbindung angefordert; kommt nicht in Messora an',
                    failed: 'nicht übertragen, die Frist ist abgelaufen',
                },
            },
            running: 'Wird verbunden…',
            steps: {
                exchange: 'Von Meta gewährte Rechte prüfen',
                claim: 'Konto für diesen Workspace reservieren',
                subscribe: 'Webhooks des Kontos empfangen',
                register: 'Nummer registrieren',
                sync_contacts: 'Kontakte vom Telefon anfordern',
                sync_history: 'Chatverlauf vom Telefon anfordern',
                finish: 'Konto aktivieren',
            },
            success: '{name} ist verbunden.',
            paymentMethod:
                'Um Nachrichtenvorlagen zu senden, hinterlegen Sie im WhatsApp Manager Ihre Zahlungsmethode; diese Gebühren berechnet Meta, nicht Messora.',
            failed: 'Die Verbindung wurde bei „{step}“ abgebrochen.',
            retry: 'Erneut versuchen',
            retryWithMeta: 'Erneut mit Meta verbinden',
            cancel: 'Verwerfen',
            cancelled: 'Die unvollständige Verbindung wurde verworfen.',
            unfinished: 'Unvollständige Verbindungen',
            accountsTitle: 'Über die Meta-App von Messora verbundene Konten',
            disconnect: 'Trennen',
            disconnectTitle: '{name} von Messora trennen?',
            disconnectBody:
                'Die App von Messora empfängt keine Ereignisse dieses Kontos mehr, und es wird nichts mehr darüber gesendet. Unterhaltungen und Verlauf bleiben erhalten. Sie können es erneut mit Meta verbinden.',
            disconnected: 'Von der Meta-App von Messora getrennt.',
            errors: {
                code_required:
                    'Der Code aus dem Fenster von Meta wurde bereits verwendet oder ist abgelaufen (er gilt fünf Minuten). Verbinden Sie sich erneut mit Meta.',
                code_invalid:
                    'Meta hat den Code aus seinem Fenster nicht akzeptiert. Verbinden Sie sich erneut mit Meta.',
                token_check_failed:
                    'Meta konnte die gewährten Rechte nicht bestätigen. Versuchen Sie es gleich erneut.',
                token_invalid:
                    'Laut Meta ist der gewährte Zugriff nicht mehr gültig. Verbinden Sie sich erneut mit Meta.',
                token_other_app:
                    'Der Zugriff gehört zu einer anderen Meta-App.',
                waba_not_granted:
                    'Das Fenster von Meta hat dieses WhatsApp-Business-Konto nicht mit Messora geteilt. Verbinden Sie sich erneut und wählen Sie es aus.',
                phone_not_in_waba:
                    'Die Nummer gehört nicht zum gewählten WhatsApp-Business-Konto.',
                phone_ambiguous:
                    'Das gewählte WhatsApp-Business-Konto hat mehrere Nummern, und Meta teilt nicht mit, welche gewählt wurde. Verbinden Sie sich erneut mit Meta und erstellen Sie ein neues Konto für diese Nummer oder wählen Sie eines mit nur einer Nummer.',
                reconnect_other_number:
                    'Im Fenster von Meta wurde eine Nummer gewählt, die nicht zu diesem Konto gehört. Es wurde nichts geändert. Verbinden Sie sich erneut und wählen Sie die getrennte Nummer.',
                coexistence_required:
                    'Diese Nummer wird in der WhatsApp-Business-App auf einem Telefon genutzt. Es wurde nichts geändert. Verbinden Sie sie oben mit „Auf dem Telefon und in Messora“.',
                coexistence_disabled:
                    'Neue Nummern, die auf dem Telefon bleiben, können in diesem Arbeitsbereich noch nicht verbunden werden. Wählen Sie im Fenster von Meta die zuvor verbundene Nummer.',
                system_token_invalid:
                    'Der Zugriff von Messora auf Meta funktioniert derzeit nicht. Schreiben Sie unserem Support.',
                system_token_no_access:
                    'Messora hat keinen Zugriff auf dieses WhatsApp-Business-Konto. Schreiben Sie unserem Support.',
                takeover_unconfirmed:
                    'Die Nummer ist in der WhatsApp Business App auf einem Telefon und wurde nicht angetastet. Soll sie die App verlassen, schreiben Sie unserem Support.',
                left_app_unconfirmed:
                    'Diese Nummer war zusammen mit der App auf dem Telefon verbunden, und Meta teilt nicht mit, ob sie dort noch genutzt wird. Falls nicht, bestätigen Sie das und versuchen Sie es erneut.',
                number_check_failed:
                    'Meta hat nicht mitgeteilt, ob die Nummer in der App auf einem Telefon genutzt wird; sie wurde nicht angetastet. Versuchen Sie es in einigen Minuten erneut.',
                number_limit:
                    'Ihr Tarif erlaubt keine weiteren Nummern. Wechseln Sie in einen höheren Tarif oder trennen Sie eine nicht mehr genutzte Nummer.',
                waba_in_use:
                    'Dieses WhatsApp-Business-Konto ist mit einem anderen Messora-Workspace verbunden.',
                waba_connected_own_app:
                    'Dieses WhatsApp-Business-Konto ist mit Ihrer eigenen Meta-App verbunden. Deaktivieren Sie dieses Konto unter Kanäle (sein Verlauf bleibt erhalten) und versuchen Sie es dann erneut.',
                subscribe_failed:
                    'Die App von Messora konnte die Webhooks des Kontos nicht abonnieren. Versuchen Sie es erneut.',
                register_failed:
                    'Meta hat die Nummer nicht registriert. Falls sie bereits eine PIN für die zweistufige Verifizierung hat, geben Sie diese PIN ein und versuchen Sie es erneut.',
                finish_failed:
                    'Das Konto konnte nicht von Meta gelesen werden. Versuchen Sie es erneut.',
                number_in_use:
                    'Diese Nummer gehört zu einem anderen verbundenen Konto.',
                internal:
                    'Messora konnte diesen Schritt nicht abschließen. Versuchen Sie es erneut.',
            },
        },
    },
};
export default channels;

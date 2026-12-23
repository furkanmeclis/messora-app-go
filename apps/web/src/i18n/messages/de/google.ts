import type { Messages } from '../en';

const google: Messages['google'] = {
    nav: {
        analytics: 'Analytics',
        conversions: 'Konversionen',
        search: 'Search Console',
        tags: 'Tag Manager',
        settings: 'Google',
    },
    common: {
        breakdown: 'Aufgeschlüsselt nach',
        refresh: 'Neu abrufen',
        updated: 'Von Google um {time}',
        settings: 'Verbindungseinstellungen',
        all: 'Alle {count} anzeigen',
        less: 'Weniger anzeigen',
        filter: 'Filtern',
        noMatch: 'Keine Treffer.',
        none: 'Nichts in diesem Zeitraum.',
        asTable: 'Als Tabelle anzeigen',
        day: 'Tag',
        presets: 'Zeitraum',
        lastDays: '{count} Tage',
        before: '{value} in den {count} Tagen davor',
        noBefore: 'Nichts in den {count} Tagen davor',
        synced: 'Gespeicherte Zahlen, abgeglichen {time}',
        notSynced: 'Gespeicherte Zahlen, noch nicht abgeglichen',
        syncNow: 'Jetzt mit Google abgleichen',
        syncRequested: 'Der Abgleich beginnt innerhalb einer Minute.',
        allTime: 'Alle',
    },
    notConnected: {
        title: 'Noch nicht mit Google verbunden',
        analytics:
            'Fügen Sie das Dienstkonto und die GA4-Property-ID hinzu, um zu sehen, wer die Website besucht.',
        search_console:
            'Fügen Sie das Dienstkonto und die Search-Console-Property hinzu, um zu sehen, wie die Website in der Google-Suche abschneidet.',
        tag_manager:
            'Fügen Sie das Dienstkonto und den Tag-Manager-Container hinzu, um die Tags der Website zu sehen und zu ändern.',
        action: 'Google verbinden',
    },
    failed: {
        title: 'Google hat die Daten nicht geliefert',
    },
    analytics: {
        title: 'Analytics',
        description:
            'Besucher der öffentlichen Website, aus Google Analytics. Die Panels selbst werden nicht erfasst.',
        visitors: 'Besucher',
        newVisitors: 'davon {value} neu',
        sessions: 'Sitzungen',
        pageViews: 'Seitenaufrufe',
        keyEvents: 'Schlüsselereignisse',
        engagement: 'Sitzungen mit Interaktionen',
        engagementInfo:
            'Sitzungen, die länger als 10 Sekunden dauern, ein Schlüsselereignis enthalten oder mindestens zwei Seiten umfassen.',
        duration: 'Durchschnittliche Sitzung',
        perDay: '{metric} pro Tag',
        zone: 'Tage in der Zeitzone {zone}.',
        today: 'Die heutigen Zahlen sind unvollständig; Google ergänzt sie im Laufe des Tages.',
        thresholded:
            'Google blendet Zeilen über sehr wenige Personen aus; die Listen können daher kürzer sein als die Summen.',
        since: {
            title: 'Analytics zählt seit dem {date}',
            description:
                'Die Verbindung funktioniert. Bisherige Tage mit Daten: {count}. Der Vergleich mit dem vorigen Zeitraum erscheint, sobald genügend Tage vergangen sind.',
        },
        sources: 'Quellen',
        source: 'Quelle / Medium',
        campaigns: 'Kampagnen',
        campaign: 'Kampagne',
        noCampaigns:
            'Keine Besuche mit Kampagne. Fügen Sie utm_campaign zu den Links Ihrer Anzeigen und Beiträge hinzu.',
        pages: 'Seiten',
        page: 'Seite',
        events: 'Ereignisse',
        event: 'Ereignis',
        count: 'Anzahl',
        keyEvent: 'Schlüsselereignis',
        channels: 'Kanäle',
        channel: 'Kanal',
        landingPages: 'Einstiegsseiten',
        landingPage: 'Einstiegsseite',
        countries: 'Länder',
        country: 'Land',
        devices: 'Geräte',
        device: 'Gerät',
        visitorsSummed:
            'Die Besucher jedes Tages zusammengezählt: Wer an zwei Tagen kam, zählt doppelt.',
        empty: {
            title: 'Die Verbindung funktioniert, aber für diesen Zeitraum gibt es keine Daten',
            description:
                'Besuche werden gezählt, sobald die Website das Tag lädt und der Besucher Analyse-Cookies akzeptiert. Google übernimmt sie nach einigen Stunden in die Berichte, bei einer neuen Property nach ein bis zwei Tagen; die letzten 30 Minuten erscheinen oben sofort.',
            live: 'Gerade sind Besucher auf der Website. Google übernimmt sie nach einigen Stunden in die Berichte, bei einer neuen Property nach ein bis zwei Tagen.',
        },
        live: {
            title: 'Gerade jetzt',
            visitors: 'Besucher in den letzten 30 Minuten',
            minutes: 'Besucher pro Minute, letzte 30 Minuten',
            ago: 'vor {count} Min.',
            now: 'jetzt',
            pages: 'Aktuell besuchte Seiten',
            countries: 'Länder',
            events: 'Ereignisse',
            nobody: 'Gerade ist niemand auf der Website.',
            failed: 'Die Live-Zahlen konnten nicht gelesen werden.',
        },
    },
    conversions: {
        title: 'Konversionen',
        description:
            'Welche Kampagnen Registrierungen und erste Zahlungen bringen. Aus Messoras eigenen Daten, nicht von Google.',
        signups: 'Registrierungen',
        payments: 'Erste Zahlungen',
        value: 'Betrag der ersten Zahlungen',
        touch: {
            label: 'Welcher Besuch zählt',
            last: 'Letzter Besuch',
            first: 'Erster Besuch',
        },
        campaigns: 'Kampagnen',
        campaign: 'Kampagne und Quelle',
        noCampaign: 'Keine Kampagne',
        empty: 'Keine Registrierung und keine erste Zahlung in diesem Zeitraum.',
        note: 'Eine Registrierung zählt, sobald ihre E-Mail-Adresse bestätigt ist, am Tag der Registrierung; eine erste Zahlung am Tag, an dem sie bezahlt wurde. Beträge ohne Mehrwertsteuer. Testzahlungen, vollständig erstattete Kartenzahlungen und von einem Admin eröffnete Unternehmen zählen nicht. Tage in Istanbuler Zeit.',
        switches: {
            title: 'Schalter',
            description:
                'Schalten Sie einen Teil der Conversion-Messung sofort ab, ohne neues Deployment. Jede Änderung steht im Audit-Log.',
            ads: 'Google-Ads-Conversions',
            adsText:
                'Registrierungen speichern die Klick-ID der Anzeige (gclid, gbraid, wbraid, fbclid) von Besuchern, die Marketing-Cookies erlaubt haben, und die Dateien unten können heruntergeladen werden. Aus: Es wird keine neue Klick-ID gespeichert und die Dateien werden verweigert; Kampagne und Quelle werden weiter erfasst.',
            events: 'Registrierungsereignis in Google Analytics',
            eventsText:
                'Registrierungen speichern die Analytics-IDs von Besuchern, die Analyse-Cookies erlaubt haben, und der Server sendet ein sign_up-Ereignis. Aus: Es wird keine neue ID gespeichert und nichts gesendet; gespeicherte IDs werden weiterhin nach 48 Stunden gelöscht.',
        },
        ads: {
            title: 'Import in Google Ads',
            description:
                'Nur Konversionen von Personen, die auf der Website Marketing-Cookies erlaubt und in den letzten 90 Tagen auf eine Google-Anzeige geklickt haben. Die Datei nennt keine Person und kein Unternehmen.',
            signups: 'Registrierungen in der Datei: {count}',
            first_payments: 'Erste Zahlungen in der Datei: {count}',
            name: 'Conversion-Aktion in Google Ads: {name}',
            download: 'CSV herunterladen',
            hint: 'Legen Sie in Google Ads zwei Conversion-Aktionen mit diesen Namen an und laden Sie die Datei im Data Manager hoch. Google zählt eine Konversion nicht erneut, wenn sie zweimal hochgeladen wird. Jeder Download steht im Audit-Log.',
            switchedOff:
                'Abgeschaltet: Keine Datei kann heruntergeladen werden und keine neue Klick-ID wird gespeichert.',
        },
        analytics: {
            title: 'Registrierungsereignis in Google Analytics',
            sent: '{count} der {total} Registrierungen dieses Zeitraums wurden an Analytics gesendet.',
            off: 'Nicht gesendet: Die Mess-ID oder das API-Secret fehlt.',
            hint: 'Der Server sendet für jede abgeschlossene Registrierung ein sign_up-Ereignis, nur für Personen, die auf der Website Analyse-Cookies erlaubt haben. Analytics zeigt daher weniger als diese Seite.',
            switchedOff: 'Abgeschaltet: Nichts wird an Analytics gesendet.',
        },
    },
    search: {
        title: 'Search Console',
        description:
            'Wie {site} in der Google-Suche abschneidet und welche Seiten indexiert sind.',
        descriptionShort:
            'Wie die Website in der Google-Suche abschneidet und welche Seiten indexiert sind.',
        tabs: {
            results: 'Suchergebnisse',
            index: 'Indexierungsstatus',
        },
        clicks: 'Klicks',
        impressions: 'Impressionen',
        ctr: 'Klickrate',
        position: 'Durchschnittliche Position',
        positionInfo:
            'Der Platz in den Ergebnissen, wobei 1 der erste ist; niedriger ist besser.',
        perDay: '{metric} pro Tag',
        positionPerDay: 'Durchschnittliche Position pro Tag (1 ganz oben)',
        incomplete: 'Zahlen ab dem {date} sind noch nicht endgültig.',
        queries: 'Suchanfragen',
        query: 'Suchanfrage',
        pages: 'Seiten',
        page: 'Seite',
        hidden: 'Google lässt seltene Suchanfragen weg, daher ergibt die Liste weniger als die Gesamtsumme.',
        empty: {
            title: 'In diesem Zeitraum nicht in der Google-Suche gesehen',
            description:
                'Google meldet nach ein bis zwei Tagen. Wählen Sie einen längeren Zeitraum oder prüfen Sie unter Indexierungsstatus, ob die Seiten indexiert sind.',
        },
        countries: 'Länder',
        country: 'Land',
        devices: 'Geräte',
        device: 'Gerät',
        deviceNames: {
            desktop: 'Desktop',
            mobile: 'Mobil',
            tablet: 'Tablet',
        },
        openDetail: 'Verlauf anzeigen',
        openPage: 'Seite öffnen',
        detail: {
            query: 'Suchanfrage',
            page: 'Seite in der Suche',
            back: 'Suchergebnisse',
            queryDescription:
                'Wie „{query}“ in der Google-Suche abschnitt, aus den gespeicherten Tagen.',
            pageDescription:
                'Wie {page} in der Google-Suche abschnitt, aus den gespeicherten Tagen.',
            rankingPages: 'Seiten, die dafür erscheinen',
            queries: 'Anfragen, für die sie erscheint',
            notStored: {
                title: 'Noch nichts gespeichert',
                description:
                    'Die Suchzahlen werden jede Nacht um 00:00 UTC gespeichert; der erste Abgleich beginnt innerhalb einer Minute nach dem Verbinden. Schauen Sie in ein paar Minuten wieder vorbei.',
            },
            empty: {
                title: 'Keine Impressionen in diesem Zeitraum',
                description:
                    'Wählen Sie einen längeren Zeitraum oder „Alle“ für alle gespeicherten Tage.',
            },
        },
        sitemaps: {
            title: 'Sitemaps',
            none: 'Keine Sitemap eingereicht. Eine Sitemap hilft Google, die Seiten zu finden.',
            address: 'Sitemap-Adresse',
            submit: 'Einreichen',
            again: 'Erneut einreichen',
            submitted:
                'Die Sitemap ist eingereicht. Google liest sie in Kürze.',
            confirm: 'Sitemap bei Google einreichen?',
            confirmText:
                'Google Search Console erhält {url} für die Property {site}.',
            pending: 'Wartet auf Google',
            read: 'Gelesen',
            errors: '{count} Fehler',
            warnings: '{count} Warnungen',
            urls: '{count} Seiten',
            submittedAt: 'Eingereicht {date}',
            readAt: 'Von Google gelesen {date}',
            notRead: 'Noch nicht von Google gelesen',
        },
        index: {
            title: 'Indexierungsstatus der Seiten',
            description:
                'Die Seiten der Sitemap und was Google zu jeder sagt. Google erlaubt {limit} Prüfungen pro Tag; jede Seite wird einmal täglich geprüft.',
            refresh: 'Jetzt prüfen',
            requested:
                'Die Prüfung startet innerhalb einer Minute. In der letzten Stunde geprüfte Seiten werden übersprungen.',
            queued: 'Die Prüfung startet innerhalb einer Minute.',
            running: 'Seiten werden geprüft.',
            finished: 'Letzte Prüfung {date}',
            quota: '{used} von {limit} Prüfungen heute verwendet',
            failed: 'Die letzte Prüfung wurde abgebrochen',
            indexed: 'Indexiert',
            not_indexed: 'Nicht indexiert',
            problem: 'Fehler',
            waiting: 'Nicht geprüft',
            page: 'Seite',
            status: 'Status',
            reason: 'Laut Google',
            crawled: 'Zuletzt gecrawlt',
            checked: 'Geprüft',
            never: 'Nie',
            inspect: 'Diese Seite prüfen',
            inspected: 'Die Seite ist geprüft.',
            open: 'In der Search Console öffnen',
            canonical: 'Google zeigt stattdessen {url}',
            none: 'Noch keine Seiten. Sie erscheinen, nachdem die erste Prüfung die Sitemap gelesen hat.',
        },
        reasons: {
            indexed: 'Eingereicht und indexiert',
            indexedUnsubmitted: 'Indexiert, nicht in der Sitemap',
            indexedBlocked: 'Indexiert, obwohl durch robots.txt blockiert',
            unknown: 'Google kennt die Seite noch nicht',
            discovered: 'Gefunden, noch nicht gecrawlt',
            crawled: 'Gecrawlt, zurzeit nicht indexiert',
            redirect: 'Leitet auf eine andere Seite weiter',
            notFound: 'Nicht gefunden (404)',
            soft404: 'Sieht aus wie eine leere Seite (Soft 404)',
            serverError: 'Serverfehler (5xx)',
            redirectError: 'Weiterleitungsfehler',
            noindex: 'Absichtlich ausgeschlossen (noindex)',
            robots: 'Durch robots.txt blockiert',
            alternate: 'Andere Version einer indexierten Seite',
            duplicate: 'Duplikat ohne ausgewählte Hauptseite',
            otherCanonical:
                'Duplikat; Google hat eine andere Hauptseite gewählt',
        },
    },
    tags: {
        title: 'Tag Manager',
        description:
            'Der Container der öffentlichen Website für Pixel. Änderungen landen in einem Entwurf und werden live, wenn Sie sie veröffentlichen.',
        container: 'Container',
        live: 'Live-Version',
        version: 'Version {id}',
        nothingLive: 'Noch nichts veröffentlicht',
        workspace: 'Arbeitsbereich',
        open: 'Im Tag Manager öffnen',
        pending: 'Wartet auf Veröffentlichung',
        pendingNone:
            'Keine Änderungen. Was Sie unten sehen, ist veröffentlicht.',
        pendingSome:
            'Diese Änderungen sind nur im Entwurf; die Website lädt sie noch nicht.',
        guide: {
            title: 'So funktioniert es',
            intro: 'Tag Manager lädt die kleinen Codes der Werbenetzwerke (Pixel) auf der öffentlichen Website. Besuche zählt Analytics, nicht diese Seite.',
            done: 'Erledigt',
            todo: 'Offen',
            check: 'Selbst prüfen',
            steps: {
                connected: {
                    title: 'Container verbinden',
                    text: 'Dieses Panel liest und ändert {name} ({id}).',
                },
                website: {
                    title: 'Auf der Website laden',
                    text: 'Auf dem Server der Website muss GTM_ID auf {id} stehen. Das Panel sieht das nicht. Der Container lädt nur bei Besuchern, die Marketing-Cookies akzeptieren.',
                },
                tag: {
                    title: 'Ein Pixel hinzufügen',
                    text: 'Fügen Sie das Pixel des Netzwerks hinzu, in dem Sie werben. Die Kennung steht in dessen Werbekonto.',
                },
                published: {
                    title: 'Veröffentlichen',
                    text: 'Ein neues Tag bleibt ein Entwurf, bis Sie auf Veröffentlichen klicken. Bei anderen Netzwerken als Google muss der Entwickler der Website das Netzwerk zuerst zulassen und in die Cookie-Richtlinie aufnehmen.',
                },
            },
            blocked:
                'Diese Tags bewirken auf der Website nichts, denn sie zählt Besuche mit ihrem eigenen Google-Tag: {names}. Sie können sie im Tag Manager entfernen.',
            tags: 'Ein Code, der auf der Website läuft.',
            triggers:
                'Wann ein Tag läuft, zum Beispiel nach dem Absenden des Kontaktformulars.',
            variables:
                'Werte, die Tags und Trigger verwenden, etwa die Seitenadresse.',
            connect: {
                title: 'In Google zu erledigen',
                account:
                    'Aktivieren Sie in Google Cloud die Tag Manager API, erstellen Sie ein Dienstkonto und laden Sie dessen JSON-Schlüssel herunter.',
                container:
                    'Erstellen Sie im Tag Manager einen Container vom Typ „Web“ für die öffentliche Website.',
                access: 'Fügen Sie unter Tag Manager → Verwaltung → Nutzerverwaltung die Adresse des Dienstkontos mit der Container-Berechtigung „Veröffentlichen“ hinzu.',
                ids: 'Tragen Sie den Schlüssel sowie die Konto- und Containernummer unter Plattformeinstellungen → Google ein. Es sind die beiden Zahlen in der Adresse des Tag Managers, nicht GTM-….',
            },
        },
        conflicts:
            'Der Arbeitsbereich steht im Konflikt mit einer neueren Version. Lösen Sie die Konflikte im Tag Manager und veröffentlichen Sie dann.',
        list: 'Tags',
        triggers: 'Trigger',
        variables: 'Variablen',
        name: 'Name',
        type: 'Typ',
        firesOn: 'Wird ausgelöst bei',
        paused: 'Pausiert',
        noTags: 'Noch keine Tags. Fügen Sie ein Pixel hinzu, um zu beginnen.',
        noTriggers:
            'Keine eigenen Trigger. „All Pages“ und die Einwilligungs-Trigger sind integriert.',
        noVariables: 'Keine Variablen.',
        change: {
            added: 'Neu',
            updated: 'Geändert',
            deleted: 'Entfernt',
        },
        kind: {
            tag: 'Tag',
            trigger: 'Trigger',
            variable: 'Variable',
            folder: 'Ordner',
            misc: 'Sonstiges',
        },
        types: {
            googtag: 'Google-Tag',
            gaawe: 'GA4-Ereignis',
            awct: 'Google Ads-Conversion',
            sp: 'Google Ads-Remarketing',
            gclidw: 'Conversion-Verknüpfung',
            html: 'Benutzerdefiniertes HTML',
            img: 'Benutzerdefiniertes Bild',
            built_in: 'Integriert',
            v: 'Wert von der Website',
            customEvent: 'Website-Ereignis',
        },
        add: {
            button: 'Pixel hinzufügen',
            title: 'Pixel hinzufügen',
            description:
                'Das Tag kommt in den Entwurf von {container}. Die Website lädt es nach der Veröffentlichung.',
            added: 'Das Tag ist im Entwurf. Veröffentlichen Sie es, um es live zu schalten.',
            template: 'Vorlage',
            templates: {
                ga4: 'Google Analytics 4',
                google_ads: 'Google Ads-Conversion',
                meta_pixel: 'Meta Pixel',
                linkedin: 'LinkedIn Insight',
                tiktok: 'TikTok Pixel',
            },
            hints: {
                ga4: 'Zählt Besuche auf jeder Seite.',
                google_ads: 'Meldet eine Conversion an Ihre Anzeigen.',
                meta_pixel: 'Facebook- und Instagram-Anzeigen.',
                linkedin: 'LinkedIn-Anzeigen.',
                tiktok: 'TikTok-Anzeigen.',
            },
            ids: {
                ga4: 'Mess-ID',
                google_ads: 'Conversion-ID',
                meta_pixel: 'Pixel-ID',
                linkedin: 'Partner-ID',
                tiktok: 'Pixel-ID',
            },
            ga4Warning:
                'Die Messora-Website zählt Besuche mit ihrem eigenen Tag und blockiert GA4-Tags des Containers, daher bewirkt dieses Tag dort nichts.',
            label: 'Conversion-Label',
            value: 'Wert (optional)',
            currency: 'Währung',
            event: 'Website-Ereignis',
            eventOptional: 'Website-Ereignis (optional)',
            eventHint:
                'Der Name des Ereignisses im dataLayer. Die Website sendet generate_lead (Kontaktformular) und sign_up_click.',
            eventHintOptional:
                'Leer lassen, um auf jeder Seite auszulösen. Die Website sendet generate_lead (Kontaktformular) und sign_up_click.',
            pixelEvent: {
                meta_pixel: 'Meta-Ereignis',
                tiktok: 'TikTok-Ereignis',
                linkedin: 'LinkedIn-Conversion-ID',
            },
            name: 'Tag-Name (optional)',
            consent:
                'Das Pixel wartet auf die Einwilligung des Besuchers zu Marketing-Cookies. Vor dem Veröffentlichen muss die Website die Adressen des Netzwerks erlauben (server/tags.mjs) und es in der Cookie-Richtlinie nennen.',
            consentGoogle:
                'Das Tag folgt der Cookie-Auswahl des Besuchers (Consent Mode). Die Website kann Google Ads-Conversions auch selbst melden; nutzen Sie nur eine der beiden Varianten, sonst wird doppelt gezählt.',
            submit: 'Zum Entwurf hinzufügen',
            errors: {
                required: 'Dies ist erforderlich.',
                format: 'Das sieht nicht richtig aus. Beispiel: {example}',
                formatPlain: 'Das sieht nicht richtig aus.',
            },
        },
        publish: {
            button: 'Veröffentlichen',
            title: 'Auf der Website veröffentlichen?',
            description:
                'Alle Besucher der Website erhalten diese Änderungen sofort. Eine frühere Version kann im Tag Manager erneut veröffentlicht werden.',
            name: 'Versionsname (optional)',
            notes: 'Notizen (optional)',
            confirm: 'Geben Sie {id} zur Bestätigung ein',
            submit: 'Jetzt veröffentlichen',
            published: 'Version {version} ist live.',
        },
    },
    settings: {
        title: 'Google',
        description:
            'Die Google-Konten der öffentlichen Website: Analytics, Search Console und Tag Manager. Ein Dienstkonto liest alle drei.',
        saved: 'Die Google-Einstellungen sind gespeichert.',
        save: 'Speichern',
        account: 'Dienstkonto',
        accountNone:
            'Noch kein Dienstkonto. Erstellen Sie eines in Google Cloud, laden Sie seinen JSON-Schlüssel herunter und geben Sie seiner Adresse in jedem der folgenden Produkte Zugriff.',
        accountPanel: 'Hier verschlüsselt gespeichert.',
        accountEnvironment: 'Aus der Serverumgebung.',
        accountBroken: 'Der Schlüssel kann nicht verwendet werden: {detail}',
        project: 'Projekt {id}',
        key: 'JSON-Schlüssel',
        keyReplace: 'JSON-Schlüssel ersetzen',
        keyHint:
            'Fügen Sie die ganze Datei ein oder wählen Sie sie aus. Sie wird verschlüsselt gespeichert und nie wieder angezeigt.',
        keyPlaceholder: 'Inhalt der Schlüsseldatei einfügen',
        keyInvalid: 'Dies ist kein JSON-Schlüssel eines Dienstkontos.',
        remove: 'Schlüssel entfernen',
        removeText:
            'Die Seiten funktionieren dann nicht mehr, es sei denn, die Serverumgebung enthält einen Schlüssel.',
        source: {
            panel: 'Hier gespeichert',
            environment: 'Aus der Umgebung',
            none: 'Nicht festgelegt',
        },
        environmentHint:
            'Die Serverumgebung legt dies fest; ein Wert hier hat Vorrang. Leeren Sie das Feld, um zurückzuwechseln.',
        property: 'GA4-Property-ID',
        propertyHint:
            'Die Nummer unter Verwaltung → Property-Details. Das Dienstkonto benötigt die Rolle Betrachter.',
        measurement: 'Mess-ID',
        measurementHint:
            'G-…, aus dem Datenstream. Das Registrierungsereignis benötigt sie, und sie wird beim Hinzufügen eines Tags angeboten; die Berichte benötigen sie nicht.',
        signups: 'Registrierungsereignis für Analytics',
        signupsText:
            'Sendet abgeschlossene Registrierungen als sign_up-Ereignis an Analytics, nur für Personen, die auf der Website Analyse-Cookies erlaubt haben, und ohne eine Person oder ein Unternehmen zu nennen. Dafür ist auch die Mess-ID oben nötig.',
        secret: 'API-Secret',
        secretReplace: 'API-Secret ersetzen',
        secretHint:
            'Analytics → Verwaltung → Datenstreams → der Stream der Website → Measurement Protocol API-Secrets. Verschlüsselt gespeichert und nie wieder angezeigt. Google scheint auch ein falsches Secret anzunehmen: Prüfen Sie in Analytics, ob das Ereignis ankommt.',
        secretRemove: 'Secret entfernen',
        secretRemoveText:
            'Registrierungen werden nicht mehr an Analytics gesendet, es sei denn, die Umgebung des Servers hat ein Secret.',
        site: 'Property',
        siteHint:
            'sc-domain:example.com für eine Domain oder https://example.com/ für eine Adresse. Das Dienstkonto benötigt vollen Zugriff, um Sitemaps einzureichen.',
        gtmAccount: 'Konto-ID',
        gtmContainer: 'Container-ID',
        gtmHint:
            'Die zwei Nummern in der Adresse des Tag Managers: accounts/…/containers/… (nicht GTM-…). Das Dienstkonto benötigt die Berechtigung Veröffentlichen.',
        test: 'Verbindung testen',
        testOk: 'Verbunden: {detail}',
        testFailed: 'Nicht verbunden',
        unsaved:
            'Speichern Sie zuerst; der Test verwendet die gespeicherten Werte.',
        ready: 'Eingerichtet, nicht getestet',
        verified: 'Verbindung funktioniert',
        broken: 'Verbindungsfehler',
        checkedAt: 'Letzte Antwort: {time}',
        answered: 'Google hat geantwortet.',
        notReady: 'Unvollständig',
    },
};
export default google;

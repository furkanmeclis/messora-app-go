import type { SectorTexts } from '../sector-content.ts';

const texts: SectorTexts = {
    ecommerce: {
        summary:
            'Bestell- und Versandmeldungen, KI-Antworten auf häufige Fragen und Kampagnen an Kunden, die zugestimmt haben.',
        templates: {
            shipping_update: {
                name: 'versandbestaetigung',
                title: 'Versandbestätigung',
                body: 'Guten Tag {{1}}, Ihre Bestellung {{2}} wurde versandt. Ihre Sendungsnummer lautet {{3}}. Fragen zur Lieferung können Sie uns gern hier im Chat stellen.',
                buttons: ['Sendung verfolgen'],
                samples: ['Frau Becker', '10482', 'DE123456789'],
            },
            order_confirmation: {
                name: 'bestellbestaetigung',
                title: 'Bestellbestätigung',
                body: 'Vielen Dank {{1}}, wir haben Ihre Bestellung {{2}} erhalten. Gesamtbetrag: {{3}}. Sobald sie versandt wird, informieren wir Sie hier.',
                buttons: [],
                samples: ['Frau Becker', '10482', '74,90 €'],
            },
            cart_reminder: {
                name: 'warenkorb_erinnerung',
                title: 'Warenkorb-Erinnerung',
                body: 'Guten Tag {{1}}, die Artikel in Ihrem Warenkorb warten noch auf Sie. Über die Schaltfläche unten können Sie Ihre Bestellung abschließen. Wenn Sie keine solchen Nachrichten mehr erhalten möchten, antworten Sie einfach mit STOP.',
                buttons: ['Zum Warenkorb', 'Keine Nachrichten mehr'],
                samples: ['Frau Becker'],
            },
        },
        tips: [
            {
                title: 'Versandmeldung und Fragen zur Lieferung',
                body: 'Routinefragen zum Versand sind beantwortet, bevor sie Ihr Team erreichen. Es kümmert sich um die Gespräche, die einen Menschen brauchen.',
            },
            {
                title: 'Warenkorb-Erinnerung nur mit Einwilligung',
                body: 'Erinnerungen gehen nur an Kunden, die sie möchten. So bleibt die Qualität Ihrer Nummer geschützt.',
            },
            {
                title: 'Kampagne zur neuen Kollektion',
                body: 'Sie kennen die Kosten der Kampagne vorab und verbinden interessierte Kunden sofort mit einem Mitarbeiter.',
            },
        ],
    },
    retail: {
        summary:
            'Abholbenachrichtigungen, sofortige Antworten auf Fragen zur Filiale und Gutscheinaktionen für Kunden, die zugestimmt haben.',
        templates: {
            item_ready: {
                name: 'artikel_abholbereit',
                title: 'Artikel abholbereit',
                body: 'Guten Tag {{1}}, Ihr reservierter Artikel ({{2}}) liegt in unserer Filiale {{3}} für Sie bereit. Wir heben ihn bis zum {{4}} für Sie auf.',
                buttons: ['Wegbeschreibung'],
                samples: [
                    'Frau Becker',
                    'schwarze Ledertasche',
                    'Hamburg-Altona',
                    '28. März',
                ],
            },
            seasonal_sale: {
                name: 'saisonrabatt',
                title: 'Saisonrabatt',
                body: 'Guten Tag {{1}}, in unserer Filiale {{2}} hat der Saisonschlussverkauf begonnen. Tippen Sie unten, um Ihren Gutscheincode für einen zusätzlichen Rabatt an der Kasse zu erhalten. Wenn Sie keine Nachrichten mehr erhalten möchten, antworten Sie mit STOP.',
                buttons: ['Code erhalten', 'Angebot ansehen'],
                samples: ['Frau Becker', 'Hamburg-Altona'],
            },
        },
        tips: [
            {
                title: 'Reservierter Artikel ist da',
                body: 'Kunden erfahren rechtzeitig, dass ihr Artikel da ist, und nichts bleibt vergessen im Regal liegen.',
            },
            {
                title: 'Fragen zur Filiale',
                body: 'Häufige Fragen werden ohne Wartezeit beantwortet. Ihr Team übernimmt nur die Gespräche, die es wirklich brauchen.',
            },
            {
                title: 'Rabattaktion nach Stadt',
                body: 'Die Ankündigung erreicht nur Kunden, die zugestimmt haben, und Sie sehen in Zahlen, welche Stadt reagiert hat.',
            },
        ],
    },
    health: {
        summary:
            'Terminerinnerungen und -bestätigungen, eine erste Antwort außerhalb der Sprechzeiten und Regeln, die Gesundheitsdaten schützen.',
        templates: {
            appointment_reminder: {
                name: 'terminerinnerung',
                title: 'Terminerinnerung',
                body: 'Guten Tag {{1}}, Sie haben am {{2}} um {{3}} Uhr einen Termin an unserem Standort {{4}}. Bitte teilen Sie uns unten mit, ob Sie kommen können.',
                buttons: ['Ich komme', 'Termin verschieben'],
                samples: ['Frau Becker', '25. März', '14:30', 'Hamburg-Altona'],
            },
            appointment_booked: {
                name: 'terminbestaetigung',
                title: 'Termin gebucht',
                body: 'Guten Tag {{1}}, Ihr Termin ist gebucht: {{2}} um {{3}} Uhr. Adresse: {{4}}. Wenn Sie den Termin ändern möchten, antworten Sie einfach auf diese Nachricht.',
                buttons: [],
                samples: [
                    'Frau Becker',
                    '25. März',
                    '14:30',
                    'Bahnhofstraße 12, Hamburg',
                ],
            },
        },
        tips: [
            {
                title: 'Terminerinnerung und Bestätigung',
                body: 'Der Empfang kümmert sich nur um Patienten, die etwas ändern möchten. Es sind weniger Bestätigungsanrufe nötig.',
            },
            {
                title: 'Erste Antwort außerhalb der Sprechzeiten',
                body: 'Patienten wissen, dass ihre Nachricht angekommen ist. Ihr Team startet mit Zusammenfassungen und klaren Prioritäten in den Tag.',
            },
            {
                title: 'Neue Patienten',
                body: 'Die wichtigsten Kontaktdaten neuer Patienten werden erfasst, ohne Gesundheitsdaten zu berühren.',
            },
        ],
    },
    education: {
        summary:
            'Erste Antworten in der Anmeldephase, Betreuung von Interessenten, Unterrichtserinnerungen und Nachrichten an Eltern mit deren Einwilligung.',
        templates: {
            class_reminder: {
                name: 'unterrichtserinnerung',
                title: 'Unterrichtserinnerung',
                body: 'Guten Tag {{1}}, wir erinnern Sie an den Unterricht im Fach {{2}} am {{3}}. Uhrzeit: {{4}}. Falls sich etwas ändert, informieren wir Sie hier.',
                buttons: [],
                samples: ['Frau Becker', 'Mathematik', '25. März', '14:30'],
            },
            enrolment_open: {
                name: 'anmeldung_offen',
                title: 'Anmeldung geöffnet',
                body: 'Guten Tag {{1}}, die Anmeldung für {{2}} ist ab sofort möglich. Über die Schaltflächen unten können Sie unsere Programme ansehen oder mit uns sprechen. Wenn Sie keine Nachrichten mehr erhalten möchten, antworten Sie mit STOP.',
                buttons: ['Programme ansehen', 'Beratung anfragen'],
                samples: ['Frau Becker', 'das Schuljahr 2027/28'],
            },
        },
        tips: [
            {
                title: 'Fragen zur Anmeldung',
                body: 'Ihr Anmeldeteam weiß bei jedem Interessenten schon, was er sucht, und hat seine Angaben bereit.',
            },
            {
                title: 'Erinnerung an Unterricht und Prüfungen',
                body: 'Sie sehen, welche Eltern die Erinnerung erhalten und gelesen haben.',
            },
            {
                title: 'Nachfassen bei stillen Interessenten',
                body: 'Kein Interessent wird vergessen, und nachgefasst wird nur bei denen, die Nachrichten zugestimmt haben.',
            },
        ],
    },
    travel: {
        summary:
            'Buchungsbestätigungen, Informationen vor der Anreise, erste Antworten in der Nacht und Feedback nach dem Aufenthalt.',
        templates: {
            booking_confirmation: {
                name: 'buchungsbestaetigung',
                title: 'Buchungsbestätigung',
                body: 'Guten Tag {{1}}, Ihre Buchung vom {{2}} bis zum {{3}} ist bestätigt. Ihre Buchungsnummer lautet {{4}}. Check-in ab {{5}} Uhr. Wir freuen uns auf Ihren Besuch.',
                buttons: [],
                samples: [
                    'Frau Becker',
                    '25. März',
                    '28. März',
                    'BU-4821',
                    '14:00',
                ],
            },
            arrival_details: {
                name: 'anreiseinformationen',
                title: 'Anreiseinformationen',
                body: 'Guten Tag {{1}}, hier sind die Informationen zu Ihrer Anreise am {{2}}: {{3}}. Bei Fragen schreiben Sie uns gern hier im Chat.',
                buttons: ['Transfer anfragen', 'Ich habe eine Frage'],
                samples: [
                    'Frau Becker',
                    '25. März',
                    'Check-in ab 14:00 Uhr, Parken kostenlos',
                ],
            },
            stay_feedback: {
                name: 'aufenthalt_feedback',
                title: 'Feedback zum Aufenthalt',
                body: 'Guten Tag {{1}}, vielen Dank für Ihren Aufenthalt im {{2}}. Wie hat es Ihnen bei uns gefallen? Wenn Sie keine Nachrichten mehr erhalten möchten, antworten Sie mit STOP.',
                buttons: ['Ich war zufrieden', 'Es gab ein Problem'],
                samples: ['Frau Becker', 'Hotel Seeblick'],
            },
        },
        tips: [
            {
                title: 'Buchungsbestätigung und Anreiseinformationen',
                body: 'Gäste erhalten alles Nötige vor der Anreise, und die Rezeption bearbeitet nur noch die Wünsche.',
            },
            {
                title: 'Nächtliche Fragen zu Preis und Verfügbarkeit',
                body: 'Wer nachts schreibt, bleibt nicht ohne Antwort. Der Verkauf hat morgens alles, was er für ein Angebot braucht.',
            },
            {
                title: 'Feedback nach dem Aufenthalt',
                body: 'Sie reagieren schnell, wenn ein Gast ein Problem hatte, und führen zufriedene Gäste in einer eigenen Liste.',
            },
        ],
    },
    realestate: {
        summary:
            'Erste Antworten auf Anfragen zu Inseraten, Qualifizierung von Interessenten, Besichtigungstermine und neue Angebote für Interessenten, die zugestimmt haben.',
        templates: {
            viewing_appointment: {
                name: 'besichtigungstermin',
                title: 'Besichtigungstermin',
                body: 'Guten Tag {{1}}, Ihr Besichtigungstermin am {{2}} um {{3}} Uhr ist gebucht. Adresse: {{4}}. Es betreut Sie: {{5}}. Bei Fragen schreiben Sie uns gern hier im Chat.',
                buttons: ['Uhrzeit ändern'],
                samples: [
                    'Frau Becker',
                    '25. März',
                    '14:30',
                    'Parkstraße 8, Hamburg',
                    'Thomas Krüger',
                ],
            },
            new_listings: {
                name: 'neue_immobilien',
                title: 'Neue Immobilienangebote',
                body: 'Guten Tag {{1}}, wir haben neue Angebote in {{2}}, die zu Ihrer Suche passen. Mehr dazu erfahren Sie über die Schaltflächen unten. Wenn Sie keine Nachrichten mehr erhalten möchten, antworten Sie mit STOP.',
                buttons: ['Angebote ansehen', 'Beratung anfragen'],
                samples: ['Frau Becker', 'Hamburg-Altona'],
            },
        },
        tips: [
            {
                title: 'Von der Anfrage zum qualifizierten Interessenten',
                body: 'Ihr Makler weiß zu Beginn jedes Gesprächs, was der Interessent sucht.',
            },
            {
                title: 'Besichtigungstermin',
                body: 'Alle Termindaten stehen in einer Nachricht, und Änderungswünsche erreichen den richtigen Makler.',
            },
            {
                title: 'Ankündigung neuer Angebote',
                body: 'Die Ankündigung erreicht nur Interessenten, die zugestimmt haben und zu deren Kriterien sie passt.',
            },
        ],
    },
    services: {
        summary:
            'Terminerinnerungen, Fertigmeldungen, Hinweise auf unbeantwortete Nachrichten und eine erste Antwort auf Preisfragen.',
        templates: {
            appointment_reminder: {
                name: 'terminerinnerung',
                title: 'Terminerinnerung',
                body: 'Guten Tag {{1}}, wir erinnern Sie an Ihren Termin morgen um {{2}} Uhr: {{3}}. Falls Sie nicht kommen können, geben Sie uns bitte unten Bescheid.',
                buttons: ['Ich komme', 'Termin verschieben'],
                samples: ['Frau Becker', '14:30', 'Haarschnitt'],
            },
            job_done: {
                name: 'auftrag_fertig',
                title: 'Auftrag fertig',
                body: 'Guten Tag {{1}}, Ihr Auftrag ({{2}}) ist fertig. Gesamtbetrag: {{3}}. Die Abholung ist heute bis {{4}} Uhr möglich.',
                buttons: [],
                samples: [
                    'Frau Becker',
                    'Fahrradreparatur',
                    '45,00 €',
                    '18:00',
                ],
            },
        },
        tips: [
            {
                title: 'Terminerinnerung',
                body: 'Kunden denken an ihren Termin, und wer etwas ändern möchte, erreicht direkt Ihr Team.',
            },
            {
                title: 'Fertigmeldung',
                body: 'Kunden müssen nicht nachfragen, und Ihr Team arbeitet ohne Unterbrechungen.',
            },
            {
                title: 'Hinweis auf unbeantwortete Nachrichten',
                body: 'Für jede Kundennachricht ist jemand zuständig.',
            },
            {
                title: 'Erste Antwort auf Preisfragen',
                body: 'Kunden erhalten sofort eine erste Antwort, und Ihr Team meldet sich mit allem, was es für ein Angebot braucht.',
            },
        ],
    },
};
export default texts;

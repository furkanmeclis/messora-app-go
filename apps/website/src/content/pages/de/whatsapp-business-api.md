---
title: "Was ist die WhatsApp Business API?"
seoTitle: "Was ist die WhatsApp Business API? Der Leitfaden"
description: "Was die WhatsApp Business API ist, für wen sie sich eignet, was sie kann und was sie kostet: Cloud API, Voraussetzungen, Messaging-Regeln und häufige Fragen."
updated: 2026-12-24
faq:
  - q: "Ist die WhatsApp Business API kostenlos?"
    a: "Nein. Meta berechnet zugestellte Nachrichten nach Kategorie und Land des Empfängers. Jede Nummer erhält 1.000 kostenlose Servicenachrichten pro Monat. Hinzu kommt das Abonnement der Plattform, die Sie nutzen."
  - q: "Brauche ich einen Entwickler, um die WhatsApp Business API zu nutzen?"
    a: "Nicht, wenn Sie eine Plattform nutzen: Inbox, Kampagnen und Automatisierungen laufen im Browser. Eine individuelle Integration mit Ihren eigenen Systemen kann technische Unterstützung erfordern."
  - q: "Wie viele Personen kann ich anschreiben?"
    a: "Ein neues Business-Portfolio kann innerhalb eines gleitenden 24-Stunden-Zeitraums Unterhaltungen mit 250 verschiedenen Personen beginnen. Unternehmensverifizierung und Versand in hoher Qualität erhöhen das schrittweise auf 2.000, 10.000, 100.000 und unbegrenzt. Antworten an Kunden, die Ihnen geschrieben haben, zählen nicht."
  - q: "Kann ich meine aktuelle WhatsApp-Nummer behalten?"
    a: "Ja, aber eine Nummer funktioniert immer nur an einem Ort. Um sie mit Messora zu verbinden, löschen Sie zuerst das Konto dieser Nummer in der WhatsApp-App auf Ihrem Telefon. Danach funktioniert die Nummer in der App nicht mehr, und WhatsApp löscht die Chats samt Sicherung; exportieren Sie wichtige Chats vorher. Möchten Sie die App weiter nutzen, nehmen Sie eine zweite Nummer: Ein Festnetzanschluss oder eine neue SIM-Karte genügt, sie muss nur eine SMS oder einen Anruf empfangen können. Dieselbe Nummer gleichzeitig in der App und in Messora zu nutzen, bieten wir noch nicht an."
  - q: "Ist Massenversand über die WhatsApp Business API legal?"
    a: "Sie dürfen Personen anschreiben, die eingewilligt haben – mit genehmigten Templates und einer einfachen Möglichkeit zur Abmeldung. Zusätzlich gelten die Datenschutz- und Werberegeln im Land des Empfängers, in der EU also die DSGVO und die nationalen Vorschriften. Lassen Sie Ihre Prozesse rechtlich prüfen."
---

Die WhatsApp Business API ist die offizielle Schnittstelle von Meta, um WhatsApp über Software statt über eine Smartphone-App zu nutzen. Mit ihr sprechen mehrere Mitarbeitende über eine Nummer mit Kunden, Sie senden Kampagnen und Benachrichtigungen mit genehmigten Templates, verbinden WhatsApp mit CRM- und E-Commerce-Systemen und betreiben Chatbots und KI-Agenten.

Diese Seite fasst zusammen, was sie ist, für wen sie sich eignet, wie sie funktioniert, was sie kostet und was Sie für den Start brauchen.

## Eine kurze Definition

WhatsApp hat für Unternehmen drei Gesichter:

- **WhatsApp**: die App für Privatnutzer.
- **WhatsApp Business App**: eine kostenlose Smartphone-App für kleine Unternehmen, mit Unternehmensprofil, Katalog, Schnellantworten und Labels.
- **WhatsApp Business Platform (API)**: eine Software-Schnittstelle für den Einsatz in größerem Umfang. Sie hat keine eigene Oberfläche; Sie nutzen sie über eine Plattform oder Ihre eigene Software.

„Offizielle WhatsApp API“ meint die dritte Variante. Tools, die als „WhatsApp API“ verkauft werden, tatsächlich aber WhatsApp Web automatisieren, sind nicht offiziell und können zur Sperrung Ihrer Nummer führen.

## Cloud API, On-Premises API und die App

| | Cloud API | On-Premises API | WhatsApp Business App |
|---|---|---|---|
| Läuft auf | Servern von Meta | Eigenen Servern des Unternehmens | Einem Smartphone |
| Status | Aktuell und empfohlen | Von Meta eingestellt | Aktuell |
| Einrichtung | Keine Server nötig | Hosting und Wartung erforderlich | App installieren |
| Ideal für | Teams, Kampagnen, Integrationen | Für neue Setups keine Option mehr | Kleine Unternehmen, von einer Person betreut |

Für ein Unternehmen, das heute startet, bedeutet die WhatsApp Business API in der Praxis die **Cloud API**. Einen ausführlichen Vergleich mit der App finden Sie unter [WhatsApp Business App vs. API](/en/blog/whatsapp-business-app-vs-api).

## Für wen eignet sie sich?

Entscheidend ist eher, wie Sie WhatsApp nutzen, als die Unternehmensgröße. Die API lohnt sich, wenn:

- mehrere Personen über dieselbe Nummer antworten
- täglich Dutzende oder Hunderte Nachrichten eingehen und manche unbeantwortet bleiben
- Sie regelmäßig Kampagnen an Kunden mit Einwilligung senden und Ergebnisse messen möchten
- Bestell-, Versand-, Termin- oder Zahlungsupdates automatisch verschickt werden sollen
- Sie WhatsApp mit einem CRM, einer E-Commerce-Plattform oder eigener Software verbinden möchten
- Sie nach Feierabend automatische Antworten oder eine erste Antwort per KI möchten

| Branche | Typischer Einsatz |
|---|---|
| [E-Commerce](/de/solutions/ecommerce) | Bestell- und Versandupdates, Warenkorb-Erinnerungen, Retouren |
| [Einzelhandel](/de/solutions/retail) | Kampagnen, Fragen zum Bestand, Kundenbindung |
| [Gesundheitswesen und Praxen](/de/solutions/healthcare-and-clinics) | Terminbuchung und -erinnerungen, Fragen vor dem Erstbesuch |
| [Bildung](/de/solutions/education) | Anmeldung, Elterninformationen, Kurserinnerungen |
| [Reisen und Hotels](/de/solutions/travel-and-hotels) | Buchungsbestätigungen, Check-in-Details, Gästeanfragen |
| [Immobilien](/de/solutions/real-estate) | Fragen zu Objekten, Lead-Erfassung, Besichtigungen |
| [Dienstleister](/de/solutions/service-businesses) | Angebote, Termine, Nachbetreuung |

## Was Sie damit tun können

- **Team-Inbox**: Alle Mitarbeitenden arbeiten im Browser mit derselben Nummer – mit Zuweisung, Verantwortung und internen Notizen. Der Verlauf übersteht Telefonwechsel und Personalwechsel.
- **Kampagnen**: Genehmigte Templates an Kunden mit Einwilligung senden, zielgerichtet nach Segment, Tag oder hochgeladener Liste, und Zustellung, Lesebestätigungen, Antworten und Abmeldungen messen.
- **Benachrichtigungen**: Bestellbestätigungen, Versandupdates, Erinnerungen, Rechnungen und Einmal-Passcodes direkt aus Ihren Systemen.
- **Automatisierungen und Chatbots**: Begrüßungsflows, Umgang mit Abmeldungen, Follow-ups bei unbeantworteten Kunden – gebaut mit Triggern und Bedingungen.
- **KI-Agenten**: Häufige Fragen beantworten, Angaben erfassen und an eine Person übergeben, wenn sie unsicher sind oder darum gebeten werden.
- **Integrationen**: CRM, E-Commerce und andere Systeme über APIs und Webhooks anbinden.

## Die wichtigsten Regeln

**Das 24-Stunden-Kundenservicefenster.** Schreibt ein Kunde, öffnet sich ein 24-Stunden-Fenster, in dem Sie Freitextnachrichten senden können. Außerhalb davon – oder wenn er nie geschrieben hat – können Sie eine Unterhaltung nur mit einem **genehmigten Template** beginnen.

**Templates.** Vorab genehmigte Nachrichtenformate in drei Kategorien: Marketing, Utility und Authentifizierung. Laut Meta kann die Prüfung bis zu 24 Stunden dauern.

**Einwilligung (Opt-in).** Meta verlangt, dass Personen Ihnen ihre Nummer gegeben und dem Empfang von Nachrichten Ihres Unternehmens zugestimmt haben. Zusätzlich gelten die Werbe- und Datenschutzregeln im Land des Empfängers – in der EU etwa die DSGVO und die nationalen Werbevorschriften.

**Messaging-Limits.** Ein neues Portfolio kann außerhalb des Fensters innerhalb eines gleitenden 24-Stunden-Zeitraums 250 verschiedene Personen anschreiben. Verifizierung oder Versand in hoher Qualität erhöht das auf 2.000; danach steigen Nutzung und Qualität das Limit auf 10.000, 100.000 und unbegrenzt. Das Limit gilt pro Business-Portfolio, nicht pro Nummer.

**Qualitätsbewertung.** Meta bewertet Nummern und Templates anhand von Kundenfeedback. Niedrige Qualität stoppt Limiterhöhungen, kann Templates pausieren und in schweren Fällen das Konto einschränken.

## Kosten auf einen Blick

**1. Nachrichtengebühren von Meta.** Seit dem 1. Juli 2025 berechnet Meta jede zugestellte Nachricht nach Kategorie und Land des Empfängers. Das bedeutet je Kategorie:

| Kategorie | Was Meta berechnet |
|---|---|
| Marketing | Jede zugestellte Nachricht; meist der höchste Preis |
| Utility | Jede zugestellte Nachricht, seit dem 1. Oktober 2026 auch innerhalb des offenen 24-Stunden-Fensters; meist deutlich günstiger als Marketing |
| Authentifizierung | Jede zugestellte Nachricht; meist deutlich günstiger als Marketing |
| Service (Antworten) | 1.000 pro Nummer und Monat kostenlos; darüber seit dem 1. Oktober 2026 kostenpflichtig |

Meta ändert die Preise nur zum 1. Januar, 1. April, 1. Juli und 1. Oktober. Die Preise für Ihr Land finden Sie auf der [Preisseite von Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), Rechenbeispiele in unserem [Leitfaden zu WhatsApp-Preisen](/en/blog/whatsapp-pricing-2026-guide).

**2. Plattformgebühren.** Das Abonnement für die Software, über die Sie die API nutzen: Inbox, Kampagnen, Automatisierungen und KI.

## Was Sie für den Start brauchen

- **Ein Meta-Business-Portfolio** in der Meta Business Suite
- **Unternehmensverifizierung**: für den Start nicht nötig, aber für höhere Limits, mehr Nummern und mehr Templates erforderlich
- **Eine eigene Telefonnummer**, die eine SMS oder einen Sprachanruf empfangen kann; ist sie in der WhatsApp-App registriert, muss dieses Konto gelöscht werden
- **Ein Anzeigename**, der erkennbar zu Ihrem Unternehmen gehört
- **Eine Zahlungsmethode** im WhatsApp-Konto für die Gebühren von Meta
- **Genehmigte Templates**, um Unterhaltungen zu beginnen

Schritt-für-Schritt-Anleitung: [So beantragen Sie die WhatsApp Business API](/en/blog/what-is-whatsapp-business-api-how-to-apply).

## Verbindungswege

| Weg | Wie | Für wen |
|---|---|---|
| Eigene Meta-App | App, Systemnutzer und nicht ablaufendes Token im Entwickler-Dashboard von Meta | Teams, die volle Kontrolle wollen |
| Embedded Signup | Einrichtung in einem Fenster auf der Website eines Anbieters mit Ihrem Facebook-Login | Unternehmen, die schnell starten möchten |
| Direkte Integration | Ihre Software spricht direkt mit der API von Meta | Softwareteams, die WhatsApp in ihr eigenes Produkt einbauen |

## Wo Messora ins Spiel kommt

Messora ist eine Plattform auf der WhatsApp Business Cloud API für kleine und mittlere Unternehmen. Auf der Infrastruktur von Meta ergänzt sie:

- [Team-Inbox](/de/features/team-inbox): Zuweisung, Verantwortung, interne Notizen, Überwachung des 24-Stunden-Fensters
- [Kampagnen](/de/features/campaigns): Segmente und Listen, Einwilligungs- und Abmeldeverwaltung, Meta-Kosten und Prognose vor dem Versand
- [Template-Builder](/de/features/template-builder): Medien-Header, Buttons, zeitlich begrenzte Angebote, Karussells, OTP und Flows
- [Automatisierungen](/de/features/automations): ein visueller Flow-Editor mit fertigen Vorlagen
- [KI-Agenten](/de/features/ai-agents): ein KI-Profil pro Nummer, Übergabe an Menschen, Lead-Erfassung
- [Analysen und Berichte](/de/features/analytics-and-reports): Kampagnenergebnisse, Prognose vs. Ist, Exporte
- [API und Webhooks](/de/features/api-and-webhooks): API-Schlüssel mit Berechtigungen und signierte Webhooks

Heute verbinden Sie Ihre eigene Meta-App (App-ID und System-User-Token) mit geführten Schritten; die Ein-Klick-Verbindung per Embedded Signup folgt in Kürze. Die Gebühren von Meta sind nicht im Tarifpreis enthalten und werden vor dem Versand angezeigt. Die Daten werden bei AWS in Europa, innerhalb der EU, gehostet; Details finden Sie unter [Sicherheit](/de/security).

Vergleichen Sie die Tarife auf der [Preisseite](/de/pricing), starten Sie eine 14-tägige Testphase ohne Karte oder [buchen Sie eine Demo](/de/demo).

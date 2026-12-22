# İYS

## Was es tut

İYS (İleti Yönetim Sistemi) ist das türkische Register für Einwilligungen in kommerzielle elektronische Nachrichten. Diese Erweiterung prüft Ihre Marketingnachrichten an türkische Nummern über den İYS-Integrator, mit dem Sie bereits arbeiten, meldet WhatsApp-Abmeldungen an İYS, prüft Ihre Marketing-Vorlagen und exportiert Ihre Einwilligungsnachweise.

## Was wann geprüft wird

- Nur **Marketing-Vorlagen** an **türkische (+90) Telefonnummern**. Service- und Authentifizierungsvorlagen, Antworten im Kundenservice-Fenster, Nummern anderer Länder und Kontakte ohne Telefonnummer werden nicht geprüft.
- Bevor eine Kampagne gesendet und bevor eine einzelne Marketing-Vorlage eingereiht wird, fragt Messora Ihren Integrator nach dem İYS-Status jeder Nummer (höchstens einmal täglich pro Nummer):
  - **RET** (in İYS abgelehnt): die Nachricht wird nicht gesendet.
  - **Kein Eintrag**: die Nachricht wird gesendet und als Warnung gezählt.
  - **ONAY**: die Nachricht wird gesendet. Eine İYS-Zustimmung ist nur ein Hinweis, keine WhatsApp-Einwilligung.
  - **İYS nicht erreichbar**: an diese Nummer wird nichts gesendet; eine Kampagne pausiert und kann fortgesetzt werden.

## Ihren Integrator wählen

Öffnen Sie nach der Installation **Einstellungen › İYS** und wählen Sie Ihren Integrator:

- **İleti Merkezi**: Aktivieren Sie im İleti-Merkezi-Panel *Einstellungen › Sicherheit › Zugriffsrechte › API-Zugriff erlauben* und kopieren Sie API-Schlüssel und Hash aus *Einstellungen › Sicherheit › API-Zugriff*. Geben Sie sie mit Ihrem İYS-Markencode ein. Wenn Sie den API-Zugriff dort auf feste IP-Adressen beschränken, erlauben Sie auch die Adressen von Messora.
- **NetGSM**: Geben Sie Ihren NetGSM-Benutzercode, Ihr Passwort und Ihren İYS-Markencode ein. Um İYS-Änderungen von NetGSM zu erhalten, geben Sie NetGSM die auf der Einstellungsseite angezeigte Webhook-Adresse.
- **Direkter İYS-Zugang** (fortgeschritten): für Marken mit eigenem İYS-API-Vertrag. Geben Sie İYS-API-Benutzer, Passwort, İYS-Code und Markencode ein.

Drücken Sie dann **Verbindung testen**. Die Prüfungen beginnen erst nach einem erfolgreichen Test.

## Absenderangaben und Vorlagen

Geben Sie Ihren Firmennamen und Ihre MERSİS-Nummer ein (als Einzelunternehmer Ihren Namen und Ihre Identifikationsnummer). Messora sucht in Ihren Marketing-Vorlagen nach Firmenname, MERSİS-Nummer, Kontaktangaben und Abmeldezeile und listet auf, was fehlt. Das sind Warnungen; nichts wird blockiert.

## Abmeldungen an İYS melden

Wenn sich ein türkischer Kontakt über WhatsApp abmeldet, kann Messora die Nummer innerhalb von drei Werktagen als Ablehnung (MESAJ RET) an İYS melden:

- **Automatisch**: sofort gemeldet.
- **Nach Freigabe**: ein Mitglied gibt jede Meldung frei; Messora erinnert einen Werktag vor Fristende.
- **Aus**: nichts wird gemeldet; Sie werden trotzdem über jede Abmeldung benachrichtigt.

Die Abmeldewörter sind Ihre Einwilligungs-Schlüsselwortlisten (Einstellungen › Einwilligung). Die Einstellungsseite fügt die vorgeschlagenen türkischen Ausdrücke (z. B. „istemiyorum“, „beni silin“, „RET“) mit einem Klick hinzu.

## Die Plattformpflicht

Messora kann die İYS-Erweiterung für Marketing-Vorlagen an türkische Nummern verlangen. Dann gehen Marketing-Vorlagen ohne die Erweiterung nur an Kontakte, deren Marketing-Einwilligung in Messora erfasst ist. Ausnahmen kann nur das Messora-Team machen.

## Was Messora nicht tut

Messora holt keine Einwilligung für Sie ein, trägt keine WhatsApp-Einwilligung in İYS ein (İYS hat keinen WhatsApp-Kanal) und macht Ihren Versand nicht von allein rechtmäßig. Für die Einwilligung und den Inhalt der Nachrichten bleibt Ihr Unternehmen verantwortlich.

## Entfernen

Das Entfernen löscht keine Daten: Einstellungen, verschlüsselte Zugangsdaten, İYS-Status und Meldungen bleiben, und eine erneute Installation stellt alles wieder her. Löschen Sie die Zugangsdaten auf der Einstellungsseite, wenn sie entfernt werden sollen.

## Ihre Daten

Der Market zeigt die Datenschutzerklärung vollständig: was Messora verlässt, wohin es geht, was Messora wie lange speichert und was es nie tut.

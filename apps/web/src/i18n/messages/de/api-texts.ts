import type { ApiTexts } from '../../api-texts.ts';

/** The API's English texts in German (see ../../api-texts.ts). */
const apiTexts: ApiTexts = {
    validation: {
        'The file is protected by a password':
            'Die Datei ist passwortgeschützt.',
        'The file is damaged': 'Die Datei ist beschädigt.',
        'The file is empty': 'Die Datei ist leer.',
        'The file is larger than %d MB': 'Die Datei ist größer als {1} MB.',
        'Ora reads JPEG, PNG and WebP pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files':
            'Ora liest JPEG-, PNG- und WebP-Bilder sowie PDF-, Word- (.docx), Excel- (.xlsx), CSV- und Textdateien.',
        'A message carries at most %d files':
            'Eine Nachricht enthält höchstens {1} Dateien.',
        'This file is not there any more: add it again':
            'Diese Datei ist nicht mehr da. Fügen Sie sie erneut hinzu.',
        'Trying again is automatic (auto), at a chosen time (at) or off.':
            'Der neue Versuch erfolgt automatisch (auto), zu einer gewählten Zeit (at) oder gar nicht (off).',
        'Choose one or two more tries.':
            'Wählen Sie einen oder zwei weitere Versuche.',
        'Choose the date and time of the next try; only a chosen time (at) has one.':
            'Wählen Sie Datum und Uhrzeit des nächsten Versuchs; nur eine gewählte Zeit (at) hat eines.',
        'There is no last date when nobody is tried again.':
            'Ohne neuen Versuch gibt es kein letztes Datum.',
        'The next try is at least 24 hours after Meta put the message off; choose a later time.':
            'Der nächste Versuch ist frühestens 24 Stunden nach der Zurückstellung durch Meta möglich; wählen Sie eine spätere Zeit.',
        'The next try is at most 30 days away.':
            'Der nächste Versuch darf höchstens 30 Tage entfernt sein.',
        'The last date is after the next try.':
            'Das letzte Datum muss nach dem nächsten Versuch liegen.',
        'The last date is at most 31 days away.':
            'Das letzte Datum darf höchstens 31 Tage entfernt sein.',
        'A phrase needs at least 3 letters or digits.':
            'Eine Formulierung braucht mindestens 3 Buchstaben oder Ziffern.',
        'Use off, label or apply.': 'Verwenden Sie off, label oder apply.',
        'Use 0 to %d seconds.': 'Geben Sie 0 bis {1} Sekunden ein.',
        'Use at least the minimum and at most %d seconds.':
            'Mindestens so viel wie der untere Wert, höchstens {1} Sekunden.',
        'At most %d phrases of your own.':
            'Höchstens {1} eigene Formulierungen.',
        'Turn on at least one signal, or turn the recognition off.':
            'Schalten Sie mindestens ein Anzeichen ein oder die Erkennung aus.',
        'Use at least 1 and at most the number of signals that are on.':
            'Mindestens 1 und höchstens so viele, wie Anzeichen eingeschaltet sind.',
        'Choose at least one effect, or only label the messages.':
            'Wählen Sie mindestens eine Wirkung oder markieren Sie nur.',
        'Use 1 to %d messages a month.':
            'Geben Sie 1 bis {1} Nachrichten im Monat ein.',
        'This step cannot be carried out here: the flow does not reach it, or it cannot run with this contact and data.':
            'Dieser Schritt kann hier nicht ausgeführt werden: Der Ablauf erreicht ihn nicht, oder er kann mit diesem Kontakt und diesen Daten nicht laufen.',
        'This number belongs to one of your contacts: choose the contact instead.':
            'Diese Nummer gehört zu einem Ihrer Kontakte: Wählen Sie stattdessen den Kontakt.',
        'Enter a phone number for the sample contact.':
            'Geben Sie eine Telefonnummer für den Beispielkontakt ein.',
        'A campaign has at most 20 labels.':
            'Eine Kampagne hat höchstens 20 Labels.',
        'Unknown label.': 'Dieses Label gibt es nicht mehr.',
        'Choose 1 to 500 campaigns.': 'Wählen Sie 1 bis 500 Kampagnen.',
        'Choose a contact or sample data, not both.':
            'Wählen Sie einen Kontakt oder Beispieldaten, nicht beides.',
        'Name a campaign, or a template and its language.':
            'Geben Sie eine Kampagne oder eine Vorlage mit ihrer Sprache an.',
        'Nobody to take the sample from has a value for {{%s}}: choose another sample or add a fallback.':
            'Niemand, von dem das Beispiel stammen könnte, hat einen Wert für {{{1}}}: Wählen Sie ein anderes Beispiel oder legen Sie einen Ersatzwert fest.',
        'The text has an unknown placeholder. Choose one from the Insert menu, such as {{first_name}}.':
            'Der Text enthält einen unbekannten Platzhalter. Wählen Sie einen aus dem Menü „Einfügen“, z. B. {{first_name}}.',
        'Only {{contact.name}} and {{agent.name}} can be used as placeholders.':
            'Als Platzhalter sind nur {{contact.name}} und {{agent.name}} möglich.',
        'Set the working hours: at least one day, each opening ending after it starts.':
            'Legen Sie die Arbeitszeiten fest: mindestens ein Tag, jedes Ende nach seinem Beginn.',
        'Choose İleti Merkezi, NetGSM or direct İYS access':
            'Wählen Sie İleti Merkezi, NetGSM oder den direkten İYS-Zugang',
        "Use the İYS code's digits": 'Geben Sie die Ziffern des İYS-Codes ein',
        "Use the brand code's digits":
            'Geben Sie die Ziffern des Markencodes ein',
        'A MERSİS number has 16 digits': 'Eine MERSİS-Nummer hat 16 Ziffern',
        "Enter the company's trade name":
            'Geben Sie die Firma des Unternehmens ein',
        'Use at most 200 characters': 'Verwenden Sie höchstens 200 Zeichen',
        'Use at most 120 characters': 'Verwenden Sie höchstens 120 Zeichen',
        "Enter the sole trader's name":
            'Geben Sie den Namen des Einzelunternehmers ein',
        "Enter the sole trader's identity number":
            'Geben Sie die Identitätsnummer des Einzelunternehmers ein',
        'Enter a valid 11-digit identity number':
            'Geben Sie eine gültige 11-stellige Identitätsnummer ein',
        'Choose at most 20 people': 'Wählen Sie höchstens 20 Personen',
        'Choose active members of the workspace':
            'Wählen Sie aktive Mitglieder des Arbeitsbereichs',
        'Not a field of this provider': 'Kein Feld dieses Anbieters',
        'Choose install, consented_only or dismissed':
            'Wählen Sie install, consented_only oder dismissed',
        'Say why the report is not sent':
            'Geben Sie an, warum die Meldung nicht gesendet wird',
        'Say why (1–500 characters)': 'Geben Sie den Grund an (1–500 Zeichen)',
        'Use a date (YYYY-MM-DD)': 'Geben Sie ein Datum ein (JJJJ-MM-TT)',
        'The end is before the start': 'Das Ende liegt vor dem Beginn',
        'Export at most 366 days at a time':
            'Exportieren Sie höchstens 366 Tage auf einmal',
        'Confirm that your customers were informed and that you have a legal basis for handing over your contacts and chats.':
            'Bestätigen Sie, dass Ihre Kunden informiert wurden und Sie eine Rechtsgrundlage für die Übertragung Ihrer Kontakte und Chats haben.',
        'Rollout is all or workspaces.':
            'Die Freigabe ist all oder workspaces.',
        'At most 1000 workspaces.': 'Höchstens 1000 Arbeitsbereiche.',
        'A workspace does not exist.': 'Ein Arbeitsbereich existiert nicht.',
        'Name is required.': 'Der Name ist erforderlich.',
        'Name is limited to 200 characters.':
            'Der Name darf höchstens 200 Zeichen lang sein.',
        'Name is at most 120 characters.':
            'Der Name darf höchstens 120 Zeichen lang sein.',
        'Name is 1–120 characters.': 'Der Name muss 1–120 Zeichen lang sein.',
        'Too long.': 'Zu lang.',
        'Nothing to change': 'Keine Änderungen',
        'Text is required.': 'Der Text ist erforderlich.',
        'A title and a text are required': 'Titel und Text sind erforderlich',
        'A title is required': 'Ein Titel ist erforderlich',
        'A text is required': 'Ein Text ist erforderlich',
        'At most 1024 characters.': 'Höchstens 1024 Zeichen.',
        'At most 500 characters': 'Höchstens 500 Zeichen',
        'At most 200 characters': 'Höchstens 200 Zeichen',
        'At most 2000 characters': 'Höchstens 2000 Zeichen',
        'At most 4000 characters': 'Höchstens 4000 Zeichen',
        'Use HH:MM': 'Verwenden Sie HH:MM',
        'Use HH:MM.': 'Verwenden Sie HH:MM.',
        'Use HH:MM (00:00–23:59).': 'Verwenden Sie HH:MM (00:00–23:59).',
        'Unknown time zone': 'Unbekannte Zeitzone',
        'Unknown time zone.': 'Unbekannte Zeitzone.',
        'Invalid cursor': 'Ungültiger Cursor',
        'Invalid cursor.': 'Ungültiger Cursor.',
        'Invalid filter.': 'Ungültiger Filter.',
        'Search is limited to 100 characters.':
            'Die Suche ist auf 100 Zeichen begrenzt.',
        'Enter your name': 'Geben Sie Ihren Namen ein',
        'Enter a name.': 'Geben Sie einen Namen ein.',
        'Enter a valid phone number.':
            'Geben Sie eine gültige Telefonnummer ein.',
        'Enter a valid e-mail address':
            'Geben Sie eine gültige E-Mail-Adresse ein',
        'This is already your e-mail address':
            'Das ist bereits Ihre E-Mail-Adresse',
        'Enter your password': 'Geben Sie Ihr Passwort ein',
        'Current password is incorrect': 'Das aktuelle Passwort ist falsch',
        'Use at least 12 characters': 'Verwenden Sie mindestens 12 Zeichen',
        'Use at most 256 characters': 'Verwenden Sie höchstens 256 Zeichen',
        'This password is too common': 'Dieses Passwort ist zu verbreitet',
        'Do not use your e-mail address in your password':
            'Verwenden Sie Ihre E-Mail-Adresse nicht im Passwort',
        'Use more varied characters':
            'Verwenden Sie abwechslungsreichere Zeichen',
        'Enter the code from your authenticator app':
            'Geben Sie den Code aus Ihrer Authenticator-App ein',
        'Enter either an authenticator code or a recovery code':
            'Geben Sie entweder einen Authenticator-Code oder einen Wiederherstellungscode ein',
        'The code is incorrect. Check the time on your phone and try again.':
            'Der Code ist falsch. Prüfen Sie die Uhrzeit auf Ihrem Telefon und versuchen Sie es erneut.',
        'Name the passkey (at most 64 characters)':
            'Benennen Sie den Passkey (höchstens 64 Zeichen)',
        'The passkey request expired. Try again.':
            'Die Passkey-Anfrage ist abgelaufen. Versuchen Sie es erneut.',
        'The passkey could not be verified. Try again.':
            'Der Passkey konnte nicht überprüft werden. Versuchen Sie es erneut.',
        'The passkey must verify you (PIN, fingerprint or face).':
            'Der Passkey muss Sie verifizieren (PIN, Fingerabdruck oder Gesicht).',
        'This sign-up link expired. Start again with GitHub, Google or Apple.':
            'Dieser Registrierungslink ist abgelaufen. Beginnen Sie erneut mit GitHub, Google oder Apple.',
        'Use 3–30 lowercase letters, digits or single hyphens inside':
            'Verwenden Sie 3–30 Kleinbuchstaben, Ziffern oder einzelne Bindestriche im Inneren',
        'The file is empty.': 'Die Datei ist leer.',
        'The file is larger than %d MB.': 'Die Datei ist größer als {1} MB.',
        'This file type is limited to %d MB.':
            'Dieser Dateityp darf höchstens {1} MB groß sein.',
        'WhatsApp does not accept this file type.':
            'WhatsApp akzeptiert diesen Dateityp nicht.',
        'The upload could not be read.':
            'Der Upload konnte nicht gelesen werden.',
        'The media library is not available.':
            'Die Bibliothek ist nicht verfügbar.',
        'A file name is required.': 'Ein Dateiname ist erforderlich.',
        'The logo must be a PNG, JPEG, WebP or SVG image.':
            'Das Logo muss ein PNG-, JPEG-, WebP- oder SVG-Bild sein.',
        'Web pages and SVG files cannot be stored in the library.':
            'Webseiten und SVG-Dateien können nicht in der Bibliothek gespeichert werden.',
        'This file is not a JPEG, PNG, WebP or GIF image.':
            'Diese Datei ist kein JPEG-, PNG-, WebP- oder GIF-Bild.',
        'The library keeps images, videos, audio and documents (PDF, Office, text).':
            'Die Bibliothek speichert Bilder, Videos, Audio und Dokumente (PDF, Office, Text).',
        'Library files are limited to 100 MB.':
            'Dateien in der Bibliothek dürfen höchstens 100 MB groß sein.',
        'This kind of media cannot come from the library.':
            'Diese Art von Medien kann nicht aus der Bibliothek stammen.',
        '%q is %.1f MB; WhatsApp accepts %s.':
            '„{1}“ ist {2} MB groß; WhatsApp akzeptiert {3}.',
        '%q is larger than %d pixels on an edge, which WhatsApp refuses.':
            '„{1}“ ist an einer Kante größer als {2} Pixel, was WhatsApp ablehnt.',
        '%q is a GIF: WhatsApp does not take GIF images (an animated one would show a single still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            '„{1}“ ist ein GIF: WhatsApp nimmt keine GIF-Bilder an (ein animiertes zeigte nur ein Standbild). Senden Sie es als MP4-Video oder speichern Sie es als JPEG oder PNG.',
        '%q could not be read as an image when it was uploaded, so it cannot be prepared for WhatsApp.':
            '„{1}“ konnte beim Hochladen nicht als Bild gelesen werden und kann daher nicht für WhatsApp vorbereitet werden.',
        '%q is %d×%d pixels; images of up to %d megapixels are prepared for WhatsApp.':
            '„{1}“ hat {2}×{3} Pixel; für WhatsApp werden Bilder bis {4} Megapixel vorbereitet.',
        'Animated GIFs cannot be sent as WhatsApp images (WhatsApp would show one still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Animierte GIFs können nicht als WhatsApp-Bilder gesendet werden (WhatsApp zeigte nur ein Standbild). Senden Sie es als MP4-Video oder speichern Sie es als JPEG oder PNG.',
        'GIF images cannot be sent as WhatsApp images. Save it as a JPEG or PNG.':
            'GIF-Bilder können nicht als WhatsApp-Bilder gesendet werden. Speichern Sie es als JPEG oder PNG.',
        'Animated WebP images cannot be sent as WhatsApp images. Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Animierte WebP-Bilder können nicht als WhatsApp-Bilder gesendet werden. Senden Sie es als MP4-Video oder speichern Sie es als JPEG oder PNG.',
        'This file is not a JPEG, PNG or WebP image.':
            'Diese Datei ist kein JPEG-, PNG- oder WebP-Bild.',
        'The image could not be read.': 'Das Bild konnte nicht gelesen werden.',
        'The image is %d×%d pixels; images of up to %d megapixels are converted for WhatsApp.':
            'Das Bild hat {1}×{2} Pixel; für WhatsApp werden Bilder bis {3} Megapixel umgewandelt.',
        'The image is larger than 100 MB.': 'Das Bild ist größer als 100 MB.',
        'The image could not be made small enough for WhatsApp.':
            'Das Bild konnte nicht klein genug für WhatsApp gemacht werden.',
        'Template examples are images, videos or documents.':
            'Vorlagenbeispiele sind Bilder, Videos oder Dokumente.',
        'A name of 1 to 240 characters is required.':
            'Ein Name mit 1 bis 240 Zeichen ist erforderlich.',
        'A folder name is at most 120 characters.':
            'Ein Ordnername darf höchstens 120 Zeichen lang sein.',
        'A tag is at most 40 characters.':
            'Ein Tag darf höchstens 40 Zeichen lang sein.',
        'At most 20 tags.': 'Höchstens 20 Tags.',
        'This library file does not exist or is not shared with you.':
            'Diese Bibliotheksdatei existiert nicht oder ist nicht für Sie freigegeben.',
        'Unknown segment.': 'Unbekanntes Segment.',
        'Unknown group.': 'Unbekannte Gruppe.',
        'Unknown tag.': 'Unbekannter Tag.',
        'Choose a tag.': 'Wählen Sie einen Tag.',
        'Choose a group.': 'Wählen Sie eine Gruppe.',
        'Note is empty.': 'Die Notiz ist leer.',
        'Note is limited to 500 characters.':
            'Die Notiz darf höchstens 500 Zeichen lang sein.',
        'E-mail address is not valid.': 'Die E-Mail-Adresse ist ungültig.',
        'Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.':
            'Geben Sie eine gültige Telefonnummer ein: wie im Inland gewählt oder mit Ländervorwahl, z. B. +905551112233.',
        'A tag cannot be merged with itself.':
            'Ein Tag kann nicht mit sich selbst zusammengeführt werden.',
        'A contact cannot be merged with itself.':
            'Ein Kontakt kann nicht mit sich selbst zusammengeführt werden.',
        'At most 50 extra attributes.': 'Höchstens 50 zusätzliche Attribute.',
        'Attribute names are 1–60 characters, values up to 1000.':
            'Attributnamen haben 1–60 Zeichen, Werte bis zu 1000.',
        'At most 50 tags per contact.': 'Höchstens 50 Tags pro Kontakt.',
        'Tags are 1–60 characters.': 'Tags haben 1–60 Zeichen.',
        'The contact type is at most 60 characters.':
            'Der Kontakttyp darf höchstens 60 Zeichen lang sein.',
        'Upload a CSV (.csv) or Excel (.xlsx) file.':
            'Laden Sie eine CSV-Datei (.csv) oder Excel-Datei (.xlsx) hoch.',
        'Could not read a header row from the file.':
            'Aus der Datei konnte keine Kopfzeile gelesen werden.',
        'The file has more than %d columns.':
            'Die Datei hat mehr als {1} Spalten.',
        'The file is not UTF-8 encoded; save it as "CSV UTF-8".':
            'Die Datei ist nicht UTF-8-kodiert; speichern Sie sie als „CSV UTF-8“.',
        'Every column needs a unique, non-empty header.':
            'Jede Spalte braucht eine eindeutige, nicht leere Überschrift.',
        'The file is not valid CSV near row %d.':
            'Die Datei ist in der Nähe von Zeile {1} kein gültiges CSV.',
        'The file has a header but no rows.':
            'Die Datei hat eine Kopfzeile, aber keine Zeilen.',
        'Choose the column that holds phone numbers.':
            'Wählen Sie die Spalte mit den Telefonnummern.',
        'Column %q is not in the file.':
            'Die Spalte „{1}“ ist nicht in der Datei.',
        'A bulk action is limited to %d contacts. Narrow the selection.':
            'Eine Sammelaktion ist auf {1} Kontakte begrenzt. Grenzen Sie die Auswahl ein.',
        'The file is not a readable Excel workbook (.xlsx).':
            'Die Datei ist keine lesbare Excel-Arbeitsmappe (.xlsx).',
        'The workbook has no worksheets.':
            'Die Arbeitsmappe hat keine Arbeitsblätter.',
        'The first worksheet could not be read.':
            'Das erste Arbeitsblatt konnte nicht gelesen werden.',
        'Reason is limited to 500 characters.':
            'Der Grund darf höchstens 500 Zeichen lang sein.',
        '%q is also a stop word.': '„{1}“ ist auch ein Stoppwort.',
        'At most %d entries.': 'Höchstens {1} Einträge.',
        'Entries are 1–%d characters and contain a letter or digit.':
            'Einträge haben 1–{1} Zeichen und enthalten einen Buchstaben oder eine Ziffer.',
        'Messages are limited to %d characters.':
            'Nachrichten dürfen höchstens {1} Zeichen lang sein.',
        'Write the confirmation message or turn confirmations off.':
            'Schreiben Sie die Bestätigungsnachricht oder schalten Sie Bestätigungen aus.',
        'Text is limited to 4096 characters.':
            'Der Text darf höchstens 4096 Zeichen lang sein.',
        'Captions are limited to 1024 characters.':
            'Bildunterschriften dürfen höchstens 1024 Zeichen lang sein.',
        'Audio and stickers cannot have a caption.':
            'Audio und Sticker können keine Bildunterschrift haben.',
        'Choose an active user who can read conversations.':
            'Wählen Sie einen aktiven Benutzer, der Konversationen lesen kann.',
        'A note has 1 to 4000 characters.':
            'Eine Notiz hat 1 bis 4000 Zeichen.',
        "This template is not available on the conversation's WhatsApp account.":
            'Diese Vorlage ist im WhatsApp-Konto der Konversation nicht verfügbar.',
        '{{%s}} is empty for this contact; type a value or add a fallback.':
            '{{{1}}} ist für diesen Kontakt leer; geben Sie einen Wert ein oder fügen Sie einen Ersatzwert hinzu.',
        'This message is not in the conversation.':
            'Diese Nachricht ist nicht in der Konversation.',
        'This message has not reached WhatsApp yet; react once it is sent.':
            'Diese Nachricht hat WhatsApp noch nicht erreicht; reagieren Sie, sobald sie gesendet ist.',
        "No template with this name and language on the sender's account; sync templates first.":
            'Im Konto des Absenders gibt es keine Vorlage mit diesem Namen und dieser Sprache; synchronisieren Sie zuerst die Vorlagen.',
        'The template parameters are malformed.':
            'Die Vorlagenparameter sind fehlerhaft.',
        'Template name and language are required.':
            'Vorlagenname und Sprache sind erforderlich.',
        'Audience is required.': 'Die Zielgruppe ist erforderlich.',
        'Invalid audience.': 'Ungültige Zielgruppe.',
        'Choose at least one contact.': 'Wählen Sie mindestens einen Kontakt.',
        'A contact list audience has at most %d contacts.':
            'Eine Kontaktliste als Zielgruppe hat höchstens {1} Kontakte.',
        'A follow-up campaign takes at most %d contacts; narrow the selection.':
            'Eine Folgekampagne umfasst höchstens {1} Kontakte; grenzen Sie die Auswahl ein.',
        'The selection has no contacts.': 'Die Auswahl enthält keine Kontakte.',
        'Choose the tag or group.': 'Wählen Sie den Tag oder die Gruppe.',
        'Choose the earlier campaign.': 'Wählen Sie die frühere Kampagne.',
        'Choose at least one reason the customers were not reached.':
            'Wählen Sie mindestens einen Grund, warum die Kunden nicht erreicht wurden.',
        'Unknown campaign.': 'Unbekannte Kampagne.',
        'Unknown phone number.': 'Unbekannte Telefonnummer.',
        "The campaign's phone number no longer exists.":
            'Die Telefonnummer der Kampagne existiert nicht mehr.',
        "The template does not exist on the sender's account; sync templates first.":
            'Die Vorlage existiert im Konto des Absenders nicht; synchronisieren Sie zuerst die Vorlagen.',
        'The template is %s; only approved templates can be sent.':
            'Die Vorlage hat den Status {1}; nur genehmigte Vorlagen können gesendet werden.',
        'The template needs a value for {{%s}}.':
            'Die Vorlage braucht einen Wert für {{{1}}}.',
        'This template has no media header; remove the header media.':
            'Diese Vorlage hat keinen Medien-Header; entfernen Sie das Header-Medium.',
        'This template has a location header: give the latitude and longitude.':
            'Diese Vorlage hat einen Standort-Header: Geben Sie Breiten- und Längengrad an.',
        'Latitude is a number between -90 and 90.':
            'Der Breitengrad ist eine Zahl zwischen -90 und 90.',
        'Longitude is a number between -180 and 180.':
            'Der Längengrad ist eine Zahl zwischen -180 und 180.',
        'This authentication template needs the one-time code.':
            'Diese Authentifizierungsvorlage braucht den Einmalcode.',
        'The code is at most %d characters.':
            'Der Code darf höchstens {1} Zeichen lang sein.',
        'This template has a copy code button: give the code.':
            'Diese Vorlage hat eine Schaltfläche „Code kopieren“: Geben Sie den Code an.',
        'A limited-time offer needs the time the offer ends.':
            'Ein zeitlich begrenztes Angebot braucht den Zeitpunkt, an dem das Angebot endet.',
        'This carousel has %d cards: fill each of them.':
            'Dieses Karussell hat {1} Karten: Füllen Sie jede davon aus.',
        'Media links must use https.': 'Medienlinks müssen https verwenden.',
        'Unknown offer.': 'Unbekanntes Angebot.',
        'The offer %q has ended; choose a running or upcoming offer.':
            'Das Angebot „{1}“ ist beendet; wählen Sie ein laufendes oder bevorstehendes Angebot.',
        'The campaign is %s; only finished campaigns (completed, cancelled or failed) can be targeted again.':
            'Nur beendete Kampagnen (abgeschlossen, abgebrochen oder fehlgeschlagen) können erneut als Ziel gewählt werden.',
        'The window is 20–10000 sends.':
            'Das Fenster umfasst 20–10000 Sendungen.',
        'The minimum is between 1 and the window.':
            'Das Minimum liegt zwischen 1 und dem Fenster.',
        'The rate is a percentage above 0.':
            'Die Rate ist ein Prozentsatz über 0.',
        'The attribution window is 1–30 days.':
            'Das Attributionsfenster beträgt 1–30 Tage.',
        'The rate cap is between 0 and 1000 messages per second.':
            'Die Ratenbegrenzung liegt zwischen 0 und 1000 Nachrichten pro Sekunde.',
        'Use a public https:// address.':
            'Verwenden Sie eine öffentliche https://-Adresse.',
        'Use a full web address (https://…).':
            'Verwenden Sie eine vollständige Webadresse (https://…).',
        'The title is required (at most 120 characters).':
            'Der Titel ist erforderlich (höchstens 120 Zeichen).',
        'The description is at most 2000 characters.':
            'Die Beschreibung darf höchstens 2000 Zeichen lang sein.',
        'The discount is at most 60 characters.':
            'Der Rabatt darf höchstens 60 Zeichen lang sein.',
        'The product is at most 200 characters.':
            'Das Produkt darf höchstens 200 Zeichen lang sein.',
        'Give the start and the end of the offer.':
            'Geben Sie Beginn und Ende des Angebots an.',
        'The offer must end after it starts.':
            'Das Angebot muss nach seinem Beginn enden.',
        'The offer must end in the future.':
            'Das Angebot muss in der Zukunft enden.',
        'The coupon code is at most 20 characters.':
            'Der Gutscheincode darf höchstens 20 Zeichen lang sein.',
        'Unknown template.': 'Unbekannte Vorlage.',
        'Limited-time offer templates take coupon codes of at most 15 characters.':
            'Vorlagen für zeitlich begrenzte Angebote akzeptieren Gutscheincodes mit höchstens 15 Zeichen.',
        'A template with this name and language exists already. Choose another name.':
            'Eine Vorlage mit diesem Namen und dieser Sprache gibt es bereits. Wählen Sie einen anderen Namen.',
        'Use lowercase letters, digits and underscores.':
            'Verwenden Sie Kleinbuchstaben, Ziffern und Unterstriche.',
        'A BODY component is required.':
            'Eine BODY-Komponente ist erforderlich.',
        'The body text is required.': 'Der Haupttext ist erforderlich.',
        'The body is at most %d characters here.':
            'Der Haupttext darf hier höchstens {1} Zeichen lang sein.',
        'Meta needs a sample value for every variable.':
            'Meta braucht für jede Variable einen Beispielwert.',
        'Meta needs a sample value for {{%s}}.':
            'Meta braucht einen Beispielwert für {{{1}}}.',
        "Meta needs a sample value for the URL's variable.":
            'Meta braucht einen Beispielwert für die Variable der URL.',
        'Numbered variables must run {{1}}, {{2}}, {{3}} … without gaps.':
            'Nummerierte Variablen müssen lückenlos {{1}}, {{2}}, {{3}} … lauten.',
        'A text header needs its text.': 'Ein Text-Header braucht seinen Text.',
        'A text header is at most %d characters.':
            'Ein Text-Header darf höchstens {1} Zeichen lang sein.',
        'A text header has at most one variable.':
            'Ein Text-Header hat höchstens eine Variable.',
        'Meta reviews media headers with a sample file: upload one.':
            'Meta prüft Medien-Header anhand einer Beispieldatei: Laden Sie eine hoch.',
        'A footer needs its text (or remove the footer).':
            'Eine Fußzeile braucht ihren Text (oder entfernen Sie die Fußzeile).',
        'The footer is at most %d characters.':
            'Die Fußzeile darf höchstens {1} Zeichen lang sein.',
        'The body cannot start or end with a variable: write some text before and after it.':
            'Der Text darf nicht mit einer Variablen beginnen oder enden: Schreiben Sie davor und danach etwas.',
        'The footer cannot contain variables.':
            'Die Fußzeile darf keine Variablen enthalten.',
        'Add at least one button (or remove the buttons).':
            'Fügen Sie mindestens eine Schaltfläche hinzu (oder entfernen Sie die Schaltflächen).',
        'A template has at most %d buttons.':
            'Eine Vorlage hat höchstens {1} Schaltflächen.',
        'Keep quick reply buttons together: all of them before or after the other buttons.':
            'Halten Sie Schnellantwort-Schaltflächen zusammen: alle vor oder nach den anderen Schaltflächen.',
        'The button needs a label.':
            'Die Schaltfläche braucht eine Beschriftung.',
        'A button label is at most %d characters.':
            'Eine Schaltflächenbeschriftung darf höchstens {1} Zeichen lang sein.',
        'Enter the phone number to call (at most %d characters).':
            'Geben Sie die anzurufende Telefonnummer ein (höchstens {1} Zeichen).',
        'A copy code button needs a sample code.':
            'Eine Schaltfläche „Code kopieren“ braucht einen Beispielcode.',
        'Enter the web address (at most %d characters).':
            'Geben Sie die Webadresse ein (höchstens {1} Zeichen).',
        'Enter a full web address starting with https://.':
            'Geben Sie eine vollständige Webadresse ein, die mit https:// beginnt.',
        'A URL has at most one variable, at its very end (e.g. https://shop.example/{{1}}).':
            'Eine URL hat höchstens eine Variable, ganz am Ende (z. B. https://shop.example/{{1}}).',
        'Every card needs an image or video header.':
            'Jede Karte braucht einen Bild- oder Video-Header.',
        'Upload a sample image or video for the card.':
            'Laden Sie ein Beispielbild oder -video für die Karte hoch.',
        'All cards use the same header type (all images or all videos).':
            'Alle Karten verwenden denselben Header-Typ (alle Bilder oder alle Videos).',
        'Card body text goes on every card or on none.':
            'Haupttext auf Karten gibt es auf jeder Karte oder auf keiner.',
        'All cards have the same buttons, in the same order.':
            'Alle Karten haben dieselben Schaltflächen in derselben Reihenfolge.',
        'Use the Android package name, e.g. com.example.app.':
            'Verwenden Sie den Android-Paketnamen, z. B. com.example.app.',
        'The app signature hash is 11 characters (letters, digits, + / =).':
            'Der App-Signatur-Hash hat 11 Zeichen (Buchstaben, Ziffern, + / =).',
        'App ID must be numeric.': 'Die App ID muss numerisch sein.',
        'WhatsApp Business Account ID must be numeric.':
            'Die WhatsApp Business Account ID muss numerisch sein.',
        'The App secret is required (Meta app → App settings → Basic).':
            'Das App secret ist erforderlich (Meta-App → App settings → Basic).',
        'Access token looks too short.':
            'Das Zugriffstoken scheint zu kurz zu sein.',
        'The PIN is 6 digits.': 'Die PIN hat 6 Ziffern.',
        'The rate card was not imported: ':
            'Die Preisliste wurde nicht importiert: ',
        'Finish the setup before enabling: ':
            'Schließen Sie die Einrichtung vor dem Aktivieren ab: ',
        'A step refers to a group that does not exist.':
            'Ein Schritt verweist auf eine Gruppe, die nicht existiert.',
        'The window must end at another time than it starts.':
            'Das Zeitfenster muss zu einer anderen Zeit enden, als es beginnt.',
        'Quiet hours must end at another time than they start.':
            'Die Ruhezeiten müssen zu einer anderen Zeit enden, als sie beginnen.',
        'Choose at least one day.': 'Wählen Sie mindestens einen Tag.',
        'Choose at least one event.': 'Wählen Sie mindestens ein Ereignis.',
        'Enter a valid URL.': 'Geben Sie eine gültige URL ein.',
        'This destination is not allowed: ': 'Dieses Ziel ist nicht erlaubt: ',
        'The host name could not be resolved.':
            'Der Hostname konnte nicht aufgelöst werden.',
        'This plan cannot be requested':
            'Dieser Tarif kann nicht angefragt werden',
        'The workspace is on this plan already':
            'Der Workspace hat diesen Tarif bereits',
        'This plan cannot be chosen.':
            'Dieser Tarif kann nicht gewählt werden.',
        'The workspace is on this plan, contact tier and cycle already.':
            'Der Workspace hat diesen Tarif, diese Kontaktstufe und diesen Abrechnungszeitraum bereits.',
        'The message balance is retired: every company pays Meta for its messages itself.':
            'Das Nachrichtenguthaben wurde eingestellt: Jedes Unternehmen bezahlt seine Nachrichten selbst bei Meta.',
        "A company's tax number (VKN) has 10 digits.":
            'Die Steuernummer (VKN) eines Unternehmens hat 10 Ziffern.',
        'Enter the tax office.': 'Geben Sie das Finanzamt ein.',
        'Enter a valid 11-digit Turkish identity number (TCKN).':
            'Geben Sie eine gültige 11-stellige türkische Identitätsnummer (TCKN) ein.',
        'Enter the company title or the full name.':
            'Geben Sie die Firmenbezeichnung oder den vollständigen Namen ein.',
        'Enter the invoice address.': 'Geben Sie die Rechnungsadresse ein.',
        'Enter the e-mail address invoices go to.':
            'Geben Sie die E-Mail-Adresse für Rechnungen ein.',
        'There is no such code.': 'Diesen Code gibt es nicht.',
        'Write a short subject': 'Schreiben Sie einen kurzen Betreff',
        'Describe the problem or the question':
            'Beschreiben Sie das Problem oder die Frage',
        'Write a reply': 'Schreiben Sie eine Antwort',
        'Choose one of the categories': 'Wählen Sie eine der Kategorien',
        'Unknown category': 'Unbekannte Kategorie',
        'At most %d files per message': 'Höchstens {1} Dateien pro Nachricht',
        'An attachment was not found or was sent already; upload it again':
            'Ein Anhang wurde nicht gefunden oder wurde bereits gesendet; laden Sie ihn erneut hoch',
        'Accept every declaration: ': 'Akzeptieren Sie jede Erklärung: ',
        'Give a reason (at most 500 characters)':
            'Geben Sie einen Grund an (höchstens 500 Zeichen)',
        'Grant between 1 and 1,000,000,000 credits':
            'Vergeben Sie zwischen 1 und 1.000.000.000 Credits',
        'Adjust by a whole number of credits other than 0':
            'Passen Sie um eine ganze Zahl an Credits ungleich 0 an',
        'Between 1 and 1,000,000,000 credits, or null':
            'Zwischen 1 und 1.000.000.000 Credits oder null',
        'Between 1 and 10,000,000 messages a day, or null':
            'Zwischen 1 und 10.000.000 Nachrichten pro Tag oder null',
        'A whole number of credits from 0 to 1,000,000':
            'Eine ganze Zahl an Credits von 0 bis 1.000.000',
        'The range is at most %d days':
            'Der Zeitraum umfasst höchstens {1} Tage',
        'from is after to': 'from liegt nach to',
        'Unknown phone number': 'Unbekannte Telefonnummer',
        'The plan does not include the partner feature':
            'Der Tarif enthält die Partner-Funktion nicht',
        'The plan does not include the public API':
            'Der Tarif enthält die öffentliche API nicht',
        'The applicant does not own this workspace':
            'Der Antragsteller ist nicht Eigentümer dieses Workspace',
        "Choose one of the applicant's workspaces":
            'Wählen Sie einen der Workspaces des Antragstellers',
        'Give the applicant a reason':
            'Nennen Sie dem Antragsteller einen Grund',
        'Give the company a reason': 'Nennen Sie dem Unternehmen einen Grund',
        'An account with this e-mail address already exists. Sign in, or reset your password.':
            'Ein Konto mit dieser E-Mail-Adresse existiert bereits. Melden Sie sich an oder setzen Sie Ihr Passwort zurück.',
        'This verification link is invalid or was already used.':
            'Dieser Bestätigungslink ist ungültig oder wurde bereits verwendet.',
        'This verification link has expired. Request a new one.':
            'Dieser Bestätigungslink ist abgelaufen. Fordern Sie einen neuen an.',
        "Enter your company's name":
            'Geben Sie den Namen Ihres Unternehmens ein',
        'This address is already taken': 'Diese Adresse ist bereits vergeben',
        'This address is reserved': 'Diese Adresse ist reserviert',
        'Passkeys are not available at this address. Sign in with your password.':
            'Passkeys sind unter dieser Adresse nicht verfügbar. Melden Sie sich mit Ihrem Passwort an.',
        "The authenticator's answer could not be read. Try again.":
            'Die Antwort des Authenticators konnte nicht gelesen werden. Versuchen Sie es erneut.',
        'This sign-in method is not available.':
            'Diese Anmeldemethode ist nicht verfügbar.',
        'This sign-in attempt expired or was already used. Start again.':
            'Dieser Anmeldeversuch ist abgelaufen oder wurde bereits verwendet. Beginnen Sie erneut.',
        'The provider did not confirm the sign-in. Try again.':
            'Der Anbieter hat die Anmeldung nicht bestätigt. Versuchen Sie es erneut.',
        'Unknown sector.': 'Unbekannte Branche.',
        'Choose immediate, hourly or daily.':
            'Wählen Sie sofort, stündlich oder täglich.',
        'Write a message of at most %d characters':
            'Schreiben Sie eine Nachricht mit höchstens {1} Zeichen',
        'The title is at most 200 characters':
            'Der Titel darf höchstens 200 Zeichen lang sein',
        'The saved segment is no longer valid: ':
            'Das gespeicherte Segment ist nicht mehr gültig: ',
        'Unknown contact field %q.': 'Unbekanntes Kontaktfeld „{1}“.',
        'definition is empty': 'Die Definition ist leer',
        'a group needs at least one rule':
            'Eine Gruppe braucht mindestens eine Regel',
        'must be a string': 'Muss eine Zeichenkette sein',
        'must be a whole number of days between 1 and 3650':
            'Muss eine ganze Zahl von Tagen zwischen 1 und 3650 sein',
        'must be a date (2026-01-31) or RFC 3339 time':
            'Muss ein Datum (2026-01-31) oder eine RFC-3339-Zeit sein',
        'Choose contacts either by ids or by filter.':
            'Wählen Sie Kontakte entweder über IDs oder über einen Filter.',
        "Choose exactly one audience: a segment, a group, a tag, all contacts, a previous campaign's unreached customers or a list of contacts.":
            'Wählen Sie genau eine Zielgruppe: ein Segment, eine Gruppe, einen Tag, alle Kontakte, die nicht erreichten Kunden einer früheren Kampagne oder eine Kontaktliste.',
        'Window must be between 1 and 10000 (0 = automatic).':
            'Das Fenster muss zwischen 1 und 10000 liegen (0 = automatisch).',
        'This template has a %s header: add the %s (upload or https link).':
            'Diese Vorlage hat einen {1}-Header: Fügen Sie die Datei hinzu (Upload oder https-Link).',
        "This template's header is a %s, not a %s.":
            'Der Header dieser Vorlage ist vom Typ {1}, nicht {2}.',
        'Templates with a %s header are not supported.':
            'Vorlagen mit einem {1}-Header werden nicht unterstützt.',
        'Button %d needs the end of its web address.':
            'Schaltfläche {1} braucht das Ende ihrer Webadresse.',
        'At most 50 buttons can be mapped.':
            'Höchstens 50 Schaltflächen können zugeordnet werden.',
        'Button payloads are 1–256 characters.':
            'Schaltflächen-Payloads haben 1–256 Zeichen.',
        'Each button is positive, negative or neutral.':
            'Jede Schaltfläche ist positiv, negativ oder neutral.',
        'Each quick reply maps to positive, negative or neutral.':
            'Jede Schnellantwort wird positiv, negativ oder neutral zugeordnet.',
        'Choose the attribute.': 'Wählen Sie das Attribut.',
        'Choose red, yellow or off.': 'Wählen Sie Rot, Gelb oder Aus.',
        'Category must be MARKETING, UTILITY or AUTHENTICATION.':
            'Die Kategorie muss MARKETING, UTILITY oder AUTHENTICATION sein.',
        'Language code is required, e.g. en_US.':
            'Der Sprachcode ist erforderlich, z. B. en_US.',
        'Connect a WhatsApp account first.':
            'Verbinden Sie zuerst ein WhatsApp-Konto.',
        'This workspace has several WhatsApp accounts: choose one.':
            'Dieser Workspace hat mehrere WhatsApp-Konten: Wählen Sie eines.',
        'A template has at most one %s component.':
            'Eine Vorlage hat höchstens eine {1}-Komponente.',
        'A template is either a carousel or a limited-time offer, not both.':
            'Eine Vorlage ist entweder ein Karussell oder ein zeitlich begrenztes Angebot, nicht beides.',
        'A limited-time offer needs a URL button (and optionally a copy code button).':
            'Ein zeitlich begrenztes Angebot braucht eine URL-Schaltfläche (und optional eine Schaltfläche „Code kopieren“).',
        '{{%s}}: named variables use lowercase letters, digits and underscores, e.g. {{first_name}}.':
            '{{{1}}}: Benannte Variablen verwenden Kleinbuchstaben, Ziffern und Unterstriche, z. B. {{first_name}}.',
        '{{%s}}: numbered templates use {{1}}, {{2}} …; switch the variable format to named for {{%s}}.':
            '{{{1}}}: In nummerierten Vorlagen sind Variablen fortlaufend nummeriert; stellen Sie das Variablenformat auf „benannt“ um, um Namen zu verwenden.',
        'Give %d sample value(s), one per variable (got %d).':
            'Geben Sie einen Beispielwert pro Variable an: {1} erforderlich, {2} erhalten.',
        "A limited-time offer's header is an image or a video.":
            'Der Header eines zeitlich begrenzten Angebots ist ein Bild oder ein Video.',
        'Location headers are for utility and marketing templates only.':
            'Standort-Header gibt es nur für Utility- und Marketing-Vorlagen.',
        'Limited-time offer templates cannot have a footer.':
            'Vorlagen für zeitlich begrenzte Angebote können keine Fußzeile haben.',
        'Carousel templates have a message body and cards only, no footer.':
            'Karussell-Vorlagen haben nur einen Nachrichtentext und Karten, keine Fußzeile.',
        'In a carousel, buttons belong to the cards.':
            'In einem Karussell gehören Schaltflächen zu den Karten.',
        'A limited-time offer has a copy code button and a URL button only.':
            'Ein zeitlich begrenztes Angebot hat nur eine Schaltfläche „Code kopieren“ und eine URL-Schaltfläche.',
        'A template has at most %d %s button(s).':
            'Eine Vorlage hat höchstens {1} {2}-Schaltfläche(n).',
        'A limited-time offer needs exactly one URL button.':
            'Ein zeitlich begrenztes Angebot braucht genau eine URL-Schaltfläche.',
        'The call button stays active between 1440 minutes (1 day) and 43200 (30 days).':
            'Die Anruf-Schaltfläche bleibt zwischen 1440 Minuten (1 Tag) und 43200 (30 Tage) aktiv.',
        'One-time password buttons are for AUTHENTICATION templates only.':
            'Einmalpasswort-Schaltflächen gibt es nur für AUTHENTICATION-Vorlagen.',
        'The offer needs its short text (e.g. "Expiring offer!").':
            'Das Angebot braucht seinen Kurztext (z. B. „Angebot läuft bald ab!“).',
        'The offer text is at most %d characters.':
            'Der Angebotstext darf höchstens {1} Zeichen lang sein.',
        'A carousel has %d to %d cards.':
            'Ein Karussell hat {1} bis {2} Karten.',
        "A card's header is an image or a video.":
            'Der Header einer Karte ist ein Bild oder ein Video.',
        'A card has 1 to %d buttons (or none).':
            'Eine Karte hat 1 bis {1} Schaltflächen (oder keine).',
        'Card buttons are quick reply, URL or phone number buttons.':
            'Karten-Schaltflächen sind Schnellantwort-, URL- oder Telefonnummer-Schaltflächen.',
        'An authentication template needs its one-time password button.':
            'Eine Authentifizierungsvorlage braucht ihre Einmalpasswort-Schaltfläche.',
        'The code expires after 1 to 90 minutes.':
            'Der Code läuft nach 1 bis 90 Minuten ab.',
        'The autofill label is at most %d characters.':
            'Die Beschriftung für das automatische Ausfüllen darf höchstens {1} Zeichen lang sein.',
        'Name 1 to %d Android apps (package name and signature hash).':
            'Nennen Sie 1 bis {1} Android-Apps (Paketname und Signatur-Hash).',
        "Zero-tap needs Meta's zero-tap terms to be accepted.":
            'Zero-Tap erfordert, dass die Zero-Tap-Bedingungen von Meta akzeptiert werden.',
        'Template examples are JPEG, PNG or WebP images, MP4 videos or PDF documents.':
            'Vorlagenbeispiele sind JPEG-, PNG- oder WebP-Bilder, MP4-Videos oder PDF-Dokumente.',
        'Add the App ID to this WhatsApp account (Channels → Edit) to create media templates.':
            'Fügen Sie diesem WhatsApp-Konto die App ID hinzu (Kanäle → Bearbeiten), um Medienvorlagen zu erstellen.',
        'Meta rejected the file: ': 'Meta hat die Datei abgelehnt: ',
        'The offer must end in the future (or end it now with status expired).':
            'Das Angebot muss in der Zukunft enden (oder beenden Sie es jetzt mit dem Status „expired“).',
        'Template is %s; only approved templates can be sent.':
            'Die Vorlage hat den Status {1}; nur genehmigte Vorlagen können gesendet werden.',
        'The customer has not written to this number in the last 24 hours; only approved templates can be sent.':
            'Der Kunde hat in den letzten 24 Stunden nicht an diese Nummer geschrieben; nur genehmigte Vorlagen können gesendet werden.',
        'Recipient must be a phone number in international format, e.g. +905551112233.':
            'Der Empfänger muss eine Telefonnummer im internationalen Format sein, z. B. +905551112233.',
        'Stickers cannot come from the library.':
            'Sticker können nicht aus der Bibliothek stammen.',
        'The library file of this message was deleted.':
            'Die Bibliotheksdatei dieser Nachricht wurde gelöscht.',
        '%q cannot be sent as WhatsApp %s: WhatsApp accepts %s.':
            '„{1}“ kann nicht als WhatsApp-{2} gesendet werden: WhatsApp akzeptiert {3}.',
        "Connecting through Messora's Meta app is not available.":
            'Die Verbindung über die Meta-App von Messora ist nicht verfügbar.',
        "The code from Meta's popup is missing.":
            'Der Code aus dem Meta-Pop-up fehlt.',
        'Phone number ID must be numeric.':
            'Die Phone number ID muss numerisch sein.',
        'Business ID must be numeric.': 'Die Business ID muss numerisch sein.',
        'Turning the Tech Provider on needs the App ID, the App secret and the Embedded Signup configuration ID.':
            'Zum Aktivieren des Tech Providers sind die App ID, das App secret und die Embedded-Signup-Konfigurations-ID erforderlich.',
        'This value looks too short (at least %d characters, no spaces).':
            'Dieser Wert scheint zu kurz zu sein (mindestens {1} Zeichen, keine Leerzeichen).',
        'This value looks too short (at least 8 characters, no spaces).':
            'Dieser Wert scheint zu kurz zu sein (mindestens 8 Zeichen, keine Leerzeichen).',
        'Credentials in the URL are not supported; verify requests with the signature instead.':
            'Zugangsdaten in der URL werden nicht unterstützt; prüfen Sie Anfragen stattdessen anhand der Signatur.',
        'The URL must not contain a fragment (#…).':
            'Die URL darf kein Fragment (#…) enthalten.',
        'The overlap must be between 0 and %d hours.':
            'Die Überlappung muss zwischen 0 und {1} Stunden liegen.',
        'Unknown event type %q.': 'Unbekannter Ereignistyp „{1}“.',
        'The API key looks wrong (8–500 characters, no spaces).':
            'Der API-Schlüssel scheint falsch zu sein (8–500 Zeichen, keine Leerzeichen).',
        'Name is required (at most 120 characters).':
            'Der Name ist erforderlich (höchstens 120 Zeichen).',
        'A price for this model pattern and date already exists; edit it instead.':
            'Für dieses Modellmuster und Datum existiert bereits ein Preis; bearbeiten Sie stattdessen diesen.',
        'A price for this model pattern and date already exists.':
            'Für dieses Modellmuster und Datum existiert bereits ein Preis.',
        'The system prompt is limited to %d characters.':
            'Der System-Prompt darf höchstens {1} Zeichen lang sein.',
        'Model id is too long.': 'Die Modell-ID ist zu lang.',
        'The confidence threshold is between 0 and 1.':
            'Der Konfidenzschwellenwert liegt zwischen 0 und 1.',
        'Intents use lowercase letters, digits and underscores (at most 40).':
            'Intents verwenden Kleinbuchstaben, Ziffern und Unterstriche (höchstens 40).',
        'At most 50 critical intents.': 'Höchstens 50 kritische Intents.',
        '%q has an unknown type %q.': '„{1}“ hat einen unbekannten Typ „{2}“.',
        'The name field is text.': 'Das Namensfeld ist Text.',
        'Options are limited to 100 characters.':
            'Optionen dürfen höchstens 100 Zeichen lang sein.',
        '%q needs 1–50 options.': '„{1}“ braucht 1–50 Optionen.',
        '%q is not a contact field or a custom attribute (attr:<key>).':
            '„{1}“ ist kein Kontaktfeld und kein benutzerdefiniertes Attribut (attr:<key>).',
        '%q is listed twice.': '„{1}“ ist doppelt aufgeführt.',
        'Labels are limited to 120 characters.':
            'Beschriftungen dürfen höchstens 120 Zeichen lang sein.',
        '%q looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); the AI may not ask for it.':
            '„{1}“ sieht nach einer besonderen Kategorie personenbezogener Daten oder einem Geheimnis aus (Gesundheit, Überzeugungen, Ausweisnummern, Kartennummern, Passwörter …); Ora darf nicht danach fragen.',
        'At most 50 fields.': 'Höchstens 50 Felder.',
        'Texts are limited to 1000 characters.':
            'Texte dürfen höchstens 1000 Zeichen lang sein.',
        'Write the AI disclosure in at least one language.':
            'Schreiben Sie den KI-Hinweis in mindestens einer Sprache.',
        'Between 1 and 1000 AI replies per conversation and hour.':
            'Zwischen 1 und 1000 Ora-Antworten pro Konversation und Stunde.',
        'Between 2 and %d messages.': 'Zwischen 2 und {1} Nachrichten.',
        "Messora's own keys cannot be DeepSeek keys.":
            'Messoras eigene Schlüssel dürfen keine DeepSeek-Schlüssel sein.',
        'Choose active members who can open the AI settings.':
            'Wählen Sie aktive Mitglieder, die die Ora-Einstellungen öffnen können.',
        'Messora AI answers; a provider cannot be chosen.':
            'Ora antwortet; ein Anbieter kann nicht gewählt werden.',
        'Messora AI answers; a model cannot be chosen.':
            'Ora antwortet; ein Modell kann nicht gewählt werden.',
        'A DeepSeek key cannot serve Messora AI; choose another key.':
            'Ein DeepSeek-Schlüssel kann nicht für Ora verwendet werden; wählen Sie einen anderen Schlüssel.',
        'Choose the default model of the provider.':
            'Wählen Sie das Standardmodell des Anbieters.',
        'Choose the provider of the default model.':
            'Wählen Sie den Anbieter des Standardmodells.',
        "Choose the assistant's model.": 'Wählen Sie das Modell von Ora.',
        "Choose the provider of the assistant's model.":
            'Wählen Sie den Anbieter des Modells von Ora.',
        'This number already has an AI profile.':
            'Diese Nummer hat bereits ein Ora-Profil.',
        'Use a model id, or a prefix ending in * (letters, digits and . _ : / @ -).':
            'Verwenden Sie eine Modell-ID oder ein Präfix, das auf * endet (Buchstaben, Ziffern und . _ : / @ -).',
        'Currency must be a three-letter ISO code.':
            'Die Währung muss ein dreistelliger ISO-Code sein.',
        'Effective date is required.': 'Das Gültigkeitsdatum ist erforderlich.',
        'End date must be after the start date.':
            'Das Enddatum muss nach dem Startdatum liegen.',
        'AI is turned off for the company: turn it on in Settings → AI, or remove the AI steps.':
            'Ora ist für das Unternehmen ausgeschaltet: Schalten Sie sie unter Einstellungen → Ora ein oder entfernen Sie die Ora-Schritte.',
        'AI is not available on this server.':
            'Ora ist auf diesem Server nicht verfügbar.',
        'Enter a decimal number above 0, e.g. 0.001.':
            'Geben Sie eine Dezimalzahl über 0 ein, z. B. 0.001.',
        'Use 0 or more': 'Verwenden Sie 0 oder mehr',
        'Use a share above 0 and at most 1':
            'Verwenden Sie einen Anteil über 0 und höchstens 1',
        'Choose one of the AI credit packs.':
            'Wählen Sie eines der Ora-Credit-Pakete.',
        'The account credit cannot go below zero.':
            'Das Kontoguthaben kann nicht unter null fallen.',
        'Choose monthly or yearly.': 'Wählen Sie monatlich oder jährlich.',
        'Choose company or individual.':
            'Wählen Sie Unternehmen oder Privatperson.',
        'This plan has no contact tiers.':
            'Dieser Tarif hat keine Kontaktstufen.',
        "Choose one of the plan's contact tiers.":
            'Wählen Sie eine der Kontaktstufen des Tarifs.',
        'Only incoming transfers (an amount above 0) are recorded.':
            'Nur eingehende Überweisungen (ein Betrag über 0) werden erfasst.',
        'This is not a valid payment reference (check the characters).':
            'Das ist keine gültige Zahlungsreferenz (prüfen Sie die Zeichen).',
        'This is not an IBAN.': 'Das ist keine IBAN.',
        'Unknown proforma.': 'Unbekannte Proforma-Rechnung.',
        'Unknown company.': 'Unbekanntes Unternehmen.',
        'Choose the proforma (or the company) the transfer belongs to.':
            'Wählen Sie die Proforma-Rechnung (oder das Unternehmen), zu der die Überweisung gehört.',
        'The file must be UTF-8 encoded.': 'Die Datei muss UTF-8-kodiert sein.',
        'The file has no header row.': 'Die Datei hat keine Kopfzeile.',
        'The header needs the columns date, amount and description (and optionally sender, sender_iban).':
            'Die Kopfzeile braucht die Spalten date, amount und description (und optional sender, sender_iban).',
        'Enter an IP address or a CIDR range, e.g. 193.192.0.0/24.':
            'Geben Sie eine IP-Adresse oder einen CIDR-Bereich ein, z. B. 193.192.0.0/24.',
        'Turning card payments on needs the merchant id, key and salt.':
            'Zum Aktivieren von Kartenzahlungen sind Merchant-ID, Key und Salt erforderlich.',
        'The end must be after the start.':
            'Das Ende muss nach dem Beginn liegen.',
        'Enter the amount (negative to take away).':
            'Geben Sie den Betrag ein (negativ zum Abziehen).',
        'Enter the percentage.': 'Geben Sie den Prozentsatz ein.',
        'A percentage between 0.01 and 100.':
            'Ein Prozentsatz zwischen 0,01 und 100.',
        'How many billing periods (1–120)?':
            'Wie viele Abrechnungszeiträume (1–120)?',
        'How many AI credits?': 'Wie viele Ora-Credits?',
        'How many days?': 'Wie viele Tage?',
        'How many months?': 'Wie viele Monate?',
        'Between 1 and %d days.': 'Zwischen 1 und {1} Tagen.',
        'Choose a plan feature.': 'Wählen Sie eine Tariffunktion.',
        'Choose the kind of code.': 'Wählen Sie die Art des Codes.',
        '3–40 letters, digits, - or _, starting with a letter or digit.':
            '3–40 Buchstaben, Ziffern, - oder _, beginnend mit einem Buchstaben oder einer Ziffer.',
        'The code has %d redemptions already.':
            'Der Code wurde bereits {1}-mal eingelöst.',
        '2–12 letters or digits.': '2–12 Buchstaben oder Ziffern.',
        'Name the batch (2–120 characters).':
            'Benennen Sie den Stapel (2–120 Zeichen).',
        'Between 1 and 10,000 codes.': 'Zwischen 1 und 10.000 Codes.',
        'Say why (3–500 characters).':
            'Geben Sie den Grund an (3–500 Zeichen).',
        'Say why the credits are granted (3–500 characters).':
            'Geben Sie an, warum die Credits vergeben werden (3–500 Zeichen).',
        'The expiry must be in the future.':
            'Das Ablaufdatum muss in der Zukunft liegen.',
        'Enter the official invoice number.':
            'Geben Sie die offizielle Rechnungsnummer ein.',
        'The PDF is larger than 5 MB.': 'Das PDF ist größer als 5 MB.',
        'This is not a PDF file.': 'Das ist keine PDF-Datei.',
        'Enter the USD → TL rate, e.g. 42.18.':
            'Geben Sie den Kurs USD → TL ein, z. B. 42.18.',
        'Choose a discount code (percent or fixed), not a bonus code.':
            'Wählen Sie einen Rabattcode (Prozent oder Festbetrag), keinen Bonuscode.',
        'A tier needs 1 to 1000 paying referrals':
            'Eine Stufe braucht 1 bis 1000 zahlende Empfehlungen',
        'Two tiers for %d referrals': 'Zwei Stufen für {1} Empfehlungen',
        'Tier %d: %s': 'Stufe {1}: {2}',
        'At most 20 tiers': 'Höchstens 20 Stufen',
        'Between 0 and 90 days': 'Zwischen 0 und 90 Tagen',
        'Between 1 and 90 days': 'Zwischen 1 und 90 Tagen',
        'Between 1 and 30 days': 'Zwischen 1 und 30 Tagen',
        'Between 1 and 365 days': 'Zwischen 1 und 365 Tagen',
        'Between 1 and 1000': 'Zwischen 1 und 1000',
        'Name the plan in Turkish and English':
            'Benennen Sie den Tarif auf Türkisch und Englisch',
        'Unknown feature: ': 'Unbekannte Funktion: ',
        'Unknown feature or value: ':
            'Unbekannte Funktion oder unbekannter Wert: ',
        'Unknown limit: ': 'Unbekanntes Limit: ',
        'A limit is a whole number ≥ 0 (0 = no limit): ':
            'Ein Limit ist eine ganze Zahl ≥ 0 (0 = kein Limit): ',
        'Unknown plan': 'Unbekannter Tarif',
        'This plan is switched off; switch it on first':
            'Dieser Tarif ist ausgeschaltet; schalten Sie ihn zuerst ein',
        "Enter the company's name": 'Geben Sie den Namen des Unternehmens ein',
        'Say why the company is suspended':
            'Geben Sie an, warum das Unternehmen gesperrt wird',
        'Enter a domain name such as panel.example.com':
            'Geben Sie einen Domainnamen wie panel.example.com ein',
        "Addresses under the platform domain are the companies' own sub-domains":
            'Adressen unter der Plattform-Domain sind die eigenen Subdomains der Unternehmen',
        "Say why you open the company's panel":
            'Geben Sie an, warum Sie das Panel des Unternehmens öffnen',
        'The start date is after the end date':
            'Das Startdatum liegt nach dem Enddatum',
        'Choose a range of at most two years':
            'Wählen Sie einen Zeitraum von höchstens zwei Jahren',
        'This access token looks wrong (at least 20 characters, no spaces).':
            'Dieses Zugriffstoken scheint falsch zu sein (mindestens 20 Zeichen, keine Leerzeichen).',
        'Use a mailto: address or an https:// URL.':
            'Verwenden Sie eine mailto:-Adresse oder eine https://-URL.',
        'The client ID has no spaces.':
            'Die Client-ID enthält keine Leerzeichen.',
        'A client ID has no spaces.':
            'Eine Client-ID enthält keine Leerzeichen.',
        'This secret looks too short (at least 8 characters, no spaces).':
            'Dieses Secret scheint zu kurz zu sein (mindestens 8 Zeichen, keine Leerzeichen).',
        'This is not an Apple private key. Paste the whole content of the .p8 file.':
            'Das ist kein privater Apple-Schlüssel. Fügen Sie den gesamten Inhalt der .p8-Datei ein.',
        'The team ID has 10 letters and digits.':
            'Die Team-ID besteht aus 10 Buchstaben und Ziffern.',
        'The key ID has 10 letters and digits.':
            'Die Schlüssel-ID besteht aus 10 Buchstaben und Ziffern.',
        'The bundle ID looks like com.example.app.':
            'Eine Bundle-ID sieht aus wie com.example.app.',
        'Turning Apple on needs the Services ID, team ID, key ID and private key.':
            'Zum Aktivieren von Apple sind Services-ID, Team-ID, Schlüssel-ID und privater Schlüssel erforderlich.',
        'Save the Services ID, team ID, key ID and private key first.':
            'Speichern Sie zuerst Services-ID, Team-ID, Schlüssel-ID und privaten Schlüssel.',
        'Turning a provider on needs its client ID and client secret.':
            'Zum Aktivieren eines Anbieters sind Client-ID und Client-Secret erforderlich.',
        'Not a valid e-mail address': 'Keine gültige E-Mail-Adresse',
        'Not an e-mail address: ': 'Keine E-Mail-Adresse: ',
        'Listed twice': 'Doppelt aufgeführt',
        'Between 1 and 1440 minutes': 'Zwischen 1 und 1440 Minuten',
        'Use an http(s) address': 'Verwenden Sie eine http(s)-Adresse',
        'Use a host name such as app.example.com':
            'Verwenden Sie einen Hostnamen wie app.example.com',
        'Must be after starts_at': 'Muss nach starts_at liegen',
        'Use a–z, 0–9 and _ (starting with a letter)':
            'Verwenden Sie a–z, 0–9 und _ (beginnend mit einem Buchstaben)',
        'Category keys must be unique':
            'Kategorieschlüssel müssen eindeutig sein',
        'The Turkish and the English label are required':
            'Der türkische und der englische Name sind erforderlich',
        'Between 1 and 8760 hours': 'Zwischen 1 und 8760 Stunden',
        'The resolution target cannot be shorter than the first response target':
            'Das Lösungsziel darf nicht kürzer als das Ziel für die erste Antwort sein',
        'The alert must come before the resolution target':
            'Die Warnung muss vor dem Lösungsziel kommen',
        'At least one category must be active':
            'Mindestens eine Kategorie muss aktiv sein',
        'Files of 100 KB to 25 MB, 1 to 10 per message':
            'Dateien von 100 KB bis 25 MB, 1 bis 10 pro Nachricht',
        'Not an allowed media type: ': 'Kein erlaubter Medientyp: ',
        'Allow at least one type': 'Erlauben Sie mindestens einen Typ',
        'Between 1 MB and 40 MB': 'Zwischen 1 MB und 40 MB',
        'Letters, digits and . _ + - before the @':
            'Buchstaben, Ziffern und . _ + - vor dem @',
        'Each address once': 'Jede Adresse nur einmal',
        'Not an active platform admin': 'Kein aktiver Plattform-Admin',
        'A ticket cannot be merged into itself':
            'Eine Anfrage kann nicht mit sich selbst zusammengeführt werden',
        'Ticket not found': 'Anfrage nicht gefunden',
        'Only tickets of the same company can be merged':
            'Nur Anfragen desselben Unternehmens können zusammengeführt werden',
        'This ticket has no company': 'Diese Anfrage hat kein Unternehmen',
        'The test e-mail could not be sent: ':
            'Die Test-E-Mail konnte nicht gesendet werden: ',
        'Choose USD or TRY.': 'Wählen Sie USD oder TRY.',
        'Say why the region changes.':
            'Nennen Sie den Grund für die Änderung der Region.',
        'Choose a country.': 'Wählen Sie ein Land.',
        'A tax number has 4 to 20 letters and digits; leave it empty when you have none.':
            'Eine Steuernummer hat 4 bis 20 Buchstaben und Ziffern; lassen Sie das Feld leer, wenn Sie keine haben.',
        'This is not a VAT number of the chosen country; leave it empty when you have none.':
            'Das ist keine USt-IdNr. des gewählten Landes; lassen Sie das Feld leer, wenn Sie keine haben.',
        'At most %s can be refunded.': 'Höchstens {1} können erstattet werden.',
        'Enter an amount.': 'Geben Sie einen Betrag ein.',
        'Enter a dollar amount above zero.':
            'Geben Sie einen Dollarbetrag über null ein.',
        'Enter a dollar amount above zero, or leave it empty.':
            'Geben Sie einen Dollarbetrag über null ein oder lassen Sie das Feld leer.',
        'Enter an amount other than zero.':
            'Geben Sie einen Betrag ungleich null ein.',
        'Enter the amount in dollars.': 'Geben Sie den Betrag in Dollar ein.',
        'Enter a price in dollars, e.g. 29 or 29.50':
            'Geben Sie einen Preis in Dollar ein, z. B. 29 oder 29.50',
        'Enter a percentage between 0 and 100, e.g. 20.':
            'Geben Sie einen Prozentsatz zwischen 0 und 100 ein, z. B. 20.',
        'Name the tax as it is printed on documents, e.g. KDV or VAT.':
            'Geben Sie den Namen der Steuer ein, wie er auf Dokumenten steht, z. B. MwSt.',
        'The last day is before the first one.':
            'Der letzte Tag liegt vor dem ersten.',
        'Enter the lira per dollar, e.g. 42.38.':
            'Geben Sie den Kurs in Lira pro Dollar ein, z. B. 42.38.',
        'Enter the lira per dollar of a dollar invoice, e.g. 42.38.':
            'Geben Sie für eine Dollarrechnung den Kurs in Lira pro Dollar ein, z. B. 42.38.',
        'The credit is less than a cent at this rate.':
            'Das Guthaben beträgt zu diesem Kurs weniger als einen Cent.',
        "A member's role is lead or member.":
            'Die Rolle eines Mitglieds ist lead oder member.',
        'Choose the manager or agent role (owners and admins never need approval).':
            'Wählen Sie die Rolle Manager oder Agent (Inhaber und Admins brauchen nie eine Freigabe).',
        'Each member is listed once.': 'Jedes Mitglied wird einmal aufgeführt.',
        'Every member must be an active member of the workspace.':
            'Jedes Mitglied muss ein aktives Mitglied des Workspace sein.',
        'Name either a member or a role.':
            'Nennen Sie entweder ein Mitglied oder eine Rolle.',
        'No such member in this workspace.':
            'Dieses Mitglied gibt es in diesem Workspace nicht.',
        'The AI reply choice is on or off.':
            'Die Ora-Antwort-Wahl ist on oder off.',
        'The AI threshold is between 0 and 1.':
            'Der Ora-Schwellenwert liegt zwischen 0 und 1.',
        'The assignment mode is pool, round_robin or least_busy.':
            'Die Zuweisungsart ist pool, round_robin oder least_busy.',
        'The business hours are a JSON object of at most 8 KB.':
            'Die Geschäftszeiten sind ein JSON-Objekt von höchstens 8 KB.',
        'The code is 2 to 32 lowercase letters, digits, _ or -, starting with a letter or digit.':
            'Der Code besteht aus 2 bis 32 Kleinbuchstaben, Ziffern, _ oder - und beginnt mit einem Buchstaben oder einer Ziffer.',
        'The description is at most 500 characters.':
            'Die Beschreibung hat höchstens 500 Zeichen.',
        'The member cap is at least 1.':
            'Die Obergrenze pro Mitglied ist mindestens 1.',
        'The name is 1 to 80 characters.': 'Der Name hat 1 bis 80 Zeichen.',
        'The reason is at most 1000 characters.':
            'Die Begründung hat höchstens 1000 Zeichen.',
        'The reopen rule is window, same or reroute.':
            'Die Wiedereröffnungsregel ist window, same oder reroute.',
        'The reopen window is 1 to 365 days.':
            'Das Wiedereröffnungsfenster beträgt 1 bis 365 Tage.',
        'The status is active or archived.':
            'Der Status ist active oder archived.',
        'Transfer visibility is nobody, transferrer or old_department.':
            'Die Sichtbarkeit nach Übergabe ist nobody, transferrer oder old_department.',
        'Unknown AI profile.': 'Unbekanntes Ora-Profil.',
        'Unknown action type.': 'Unbekannte Aktionsart.',
        'The routing methods are number, tag, ai and external.':
            'Die Routing-Methoden sind number, tag, ai und external.',
        'Each routing method is listed once.':
            'Jede Routing-Methode wird einmal aufgeführt.',
        'Each number is listed once.': 'Jede Nummer wird einmal aufgeführt.',
        'Each tag is listed once.': 'Jedes Tag wird einmal aufgeführt.',
        'Rules can name active departments only.':
            'Regeln können nur aktive Abteilungen nennen.',
        'A rule names an unknown number or tag.':
            'Eine Regel nennt eine unbekannte Nummer oder ein unbekanntes Tag.',
        'Replies go to a department only while Departments mode runs.':
            'Antworten gehen nur im Abteilungsmodus an eine Abteilung.',
        'The reply window is 1 to 720 hours.':
            'Das Antwortfenster beträgt 1 bis 720 Stunden.',
        'The default department must be an active department.':
            'Die Standardabteilung muss eine aktive Abteilung sein.',
        'Group by purpose, campaign, department or day.':
            'Gruppieren Sie nach Zweck, Kampagne, Abteilung oder Tag.',
        'Unknown purpose.': 'Unbekannter Zweck.',
        'A department AI profile needs AI access.':
            'Ein Ora-Profil der Abteilung braucht Ora-Zugang.',
        'Your system needs a public HTTPS address.':
            'Ihr System braucht eine öffentliche HTTPS-Adresse.',
        'The mode is direct or webhook.':
            'Die Variante ist direct oder webhook.',
        'The timeout is 500 to 5000 ms.':
            'Das Zeitlimit beträgt 500 bis 5000 ms.',
        'The waiting time is 10 to 300 seconds.':
            'Die Wartezeit beträgt 10 bis 300 Sekunden.',
        'The limit is 1 to 100.': 'Das Limit beträgt 1 bis 100.',
        'The answer names no active department.':
            'Die Antwort nennt keine aktive Abteilung.',
        'The sample message is 1 to 1000 characters.':
            'Die Beispielnachricht hat 1 bis 1000 Zeichen.',
        'Enter the address and create the secret first.':
            'Tragen Sie zuerst die Adresse ein und erstellen Sie den Schlüssel.',
        'A transfer note has at most 2000 characters.':
            'Eine Übergabenotiz hat höchstens 2000 Zeichen.',
        'Choose an active department.': 'Wählen Sie eine aktive Abteilung.',
        'The department is archived.': 'Die Abteilung ist archiviert.',
        'The conversation is already in this department.':
            'Das Gespräch ist bereits in dieser Abteilung.',
        'The assignee is not a member of the department.':
            'Die zugewiesene Person ist kein Mitglied der Abteilung.',
        'The status is available, busy, break or offline.':
            'Der Status ist available, busy, break oder offline.',
        'The return time is in the future.':
            'Die Rückkehrzeit liegt in der Zukunft.',
        'The range is up to 93 days and ends after it starts.':
            'Der Zeitraum umfasst höchstens 93 Tage und endet nach seinem Beginn.',
        "This template is not opened to the conversation's department.":
            'Diese Vorlage ist für die Abteilung des Gesprächs nicht freigegeben.',
        'At most 100 departments.': 'Höchstens 100 Abteilungen.',
        'Choose active departments.': 'Wählen Sie aktive Abteilungen.',
        'A department note needs a conversation in a department.':
            'Eine Abteilungsnotiz braucht ein Gespräch in einer Abteilung.',
        'Choose an active member of the workspace.':
            'Wählen Sie ein aktives Mitglied des Arbeitsbereichs.',
        'A subject has 1 to 200 characters.':
            'Ein Betreff hat 1 bis 200 Zeichen.',
        'Choose low, normal, high or urgent.':
            'Wählen Sie niedrig, normal, hoch oder dringend.',
        'Choose a contact of the workspace.':
            'Wählen Sie einen Kontakt des Arbeitsbereichs.',
        "Choose a conversation of the ticket's contact.":
            'Wählen Sie ein Gespräch des Kontakts des Tickets.',
        'Choose open, waiting_customer, waiting_internal, resolved or closed.':
            'Wählen Sie offen, wartet auf Kunden, wartet intern, gelöst oder geschlossen.',
        'A closed ticket can only be opened again.':
            'Ein geschlossenes Ticket kann nur wieder geöffnet werden.',
        'Link 1 to 100 messages.': 'Verknüpfen Sie 1 bis 100 Nachrichten.',
        "Only messages of the ticket's contact can be linked.":
            'Nur Nachrichten des Kontakts des Tickets können verknüpft werden.',
        'Use me, unassigned or a user ID.':
            'Verwenden Sie me, unassigned oder eine Benutzer-ID.',
        'Choose a phone number of the workspace.':
            'Wählen Sie eine Telefonnummer des Arbeitsbereichs.',
        'A ticket without a conversation needs the number to write from.':
            'Ein Ticket ohne Gespräch braucht die Nummer, von der geschrieben wird.',
        'A department note needs a ticket in a department.':
            'Eine Abteilungsnotiz braucht ein Ticket in einer Abteilung.',
        'At most 5 targets: one per ticket priority and one without.':
            'Höchstens 5 Ziele: eines je Ticketpriorität und eines ohne.',
        'The priority is low, normal, high or urgent.':
            'Die Priorität ist low, normal, high oder urgent.',
        'Each ticket priority has at most one target row.':
            'Jede Ticketpriorität hat höchstens eine Zielzeile.',
        'A target is 1 to 525600 minutes.':
            'Ein Ziel liegt zwischen 1 und 525600 Minuten.',
        'The warning comes 0 to 10080 minutes before the target.':
            'Die Warnung kommt 0 bis 10080 Minuten vor dem Ziel.',
        'The range ends after it starts and spans at most 93 days.':
            'Der Zeitraum endet nach seinem Beginn und umfasst höchstens 93 Tage.',
        'Choose another, active department.':
            'Wählen Sie eine andere, aktive Abteilung.',
        'Business hours name days mon to sun, each with at most 3 HH:MM spans that end after they start and do not overlap.':
            'Geschäftszeiten nennen die Tage mon bis sun, jeder mit höchstens 3 Zeiträumen im Format HH:MM, die nach ihrem Beginn enden und sich nicht überschneiden.',
    },
    stored: {
        'The uploaded file is missing.': 'Die hochgeladene Datei fehlt.',
        'Could not read the file header.':
            'Die Kopfzeile der Datei konnte nicht gelesen werden.',
        'The file is not valid CSV near line %d.':
            'Die Datei ist in der Nähe von Zeile {1} kein gültiges CSV.',
        "The plan's contact limit is reached: %d rows that would add new contacts were not imported (see the error report). Deleted contacts still count until the billing period ends; choose a larger contact tier to import more.":
            'Das Kontaktlimit des Tarifs ist erreicht: {1} Zeilen, die neue Kontakte hinzugefügt hätten, wurden nicht importiert (siehe Fehlerbericht). Gelöschte Kontakte zählen bis zum Ende des Abrechnungszeitraums mit; wählen Sie eine größere Kontaktstufe, um mehr zu importieren.',
        '%d delivery attempts in a row failed since %s.':
            '{1} Zustellversuche in Folge sind seit {2} fehlgeschlagen.',
        'The receiver answered 410 Gone.':
            'Der Empfänger hat mit 410 Gone geantwortet.',
        'The audience could not be resolved: ':
            'Die Zielgruppe konnte nicht ermittelt werden: ',
    },
    audit: {
        'iys.connection_test': 'İYS-Verbindung getestet',
        'iys.evidence_export': 'İYS-Einwilligungsnachweise exportiert',
        'iys.exemption_add': 'İYS-Ausnahme erteilt',
        'iys.exemption_remove': 'İYS-Ausnahme entfernt',
        'iys.gate_choice': 'Auswahl im İYS-Dialog erfasst',
        'iys.report_approve': 'İYS-Meldung freigegeben',
        'iys.report_cancel': 'İYS-Meldung storniert',
        'iys.requirement_update': 'İYS-Pflicht geändert',
        'iys.settings_update': 'İYS-Einstellungen geändert',
        'acquisition.export': 'Registrierungsquellen exportiert',
        'ai.budget_exceeded': 'Ora-Budget aufgebraucht',
        'ai.credits_exhausted': 'Ora-Credits aufgebraucht',
        'ai.credits_grant': 'Ora-Credits hinzugefügt',
        'ai.price.apply': 'Geprüfter Ora-Preis übernommen',
        'ai.price.create': 'Ora-Preis hinzugefügt',
        'ai.price.delete': 'Ora-Preis gelöscht',
        'ai.price.import': 'Ora-Preise importiert',
        'ai.price.update': 'Ora-Preis geändert',
        'ai.profile.create': 'Ora-Profil erstellt',
        'ai.profile.delete': 'Ora-Profil gelöscht',
        'ai.profile.update': 'Ora-Profil geändert',
        'ai.provider.create': 'KI-Anbieter hinzugefügt',
        'ai.provider.delete': 'KI-Anbieter gelöscht',
        'ai.provider.update': 'KI-Anbieter geändert',
        'ai.settings.editors': 'Personen für Ora-Einstellungen geändert',
        'ai.settings.update': 'Ora-Einstellungen geändert',
        'api_key.create': 'API-Schlüssel erstellt',
        'api_key.revoke': 'API-Schlüssel widerrufen',
        'assistant.file_download': 'Datei von Ora heruntergeladen',
        'assistant.file_export': 'Datei mit Ora erstellt',
        'assistant.tool_call': 'Ora hat ein Tool verwendet',
        'assistant.tool_denied': 'Aktion von Ora abgelehnt',
        'automation.create': 'Automatisierung erstellt',
        'automation.delete': 'Automatisierung gelöscht',
        'automation.try_step':
            'Automatisierungsschritt im Test wirklich ausgeführt',
        'automation.update': 'Automatisierung geändert',
        'billing.admin_adjust_account_credit':
            'Messora hat das Kontoguthaben geändert',
        'billing.admin_adjust_message_balance':
            'Messora hat das Nachrichtenguthaben geändert',
        'billing.admin_comp_months': 'Messora hat Gratismonate gewährt',
        'billing.admin_extend_days': 'Messora hat den Zeitraum verlängert',
        'billing.admin_set_custom_price':
            'Messora hat einen individuellen Preis festgelegt',
        'billing.admin_set_cycle':
            'Messora hat den Abrechnungszeitraum geändert',
        'billing.admin_set_status': 'Messora hat den Abonnementstatus geändert',
        'billing.auto_renew': 'Automatische Verlängerung geändert',
        'billing.card_checkout': 'Kartenzahlung gestartet',
        'billing.card_default': 'Standardkarte geändert',
        'billing.card_delete': 'Karte gelöscht',
        'billing.card_payment': 'Per Karte bezahlt',
        'billing.card_payment_failed': 'Kartenzahlung fehlgeschlagen',
        'billing.card_refund': 'Kartenzahlung erstattet',
        'billing.card_renewal': 'Per Karte verlängert',
        'billing.change_cancel': 'Tarifwechsel abgebrochen',
        'billing.change_scheduled': 'Tarifwechsel geplant',
        'billing.code_period': 'Code für einen Zeitraum verwendet',
        'billing.code_redeem': 'Code eingelöst',
        'billing.code_release': 'Code freigegeben',
        'billing.code_reserve': 'Code reserviert',
        'billing.invoice_issued': 'Rechnung ausgestellt',
        'billing.invoice_pdf': 'Rechnungs-PDF hinzugefügt',
        'billing.payment_received': 'Zahlung erhalten',
        'billing.period_extend': 'Zeitraum verlängert',
        'billing.plan_choice': 'Tarif gewählt',
        'billing.profile_update': 'Rechnungsdaten geändert',
        'billing.proforma_cancel': 'Proforma-Rechnung storniert',
        'billing.proforma_issue': 'Proforma-Rechnung ausgestellt',
        'billing.proforma_paid': 'Proforma-Rechnung bezahlt',
        'billing.proforma_void': 'Proforma-Rechnung ungültig gemacht',
        'billing.reward': 'Prämie erhalten',
        'billing.status_change': 'Abonnementstatus geändert',
        'billing.upgrade': 'Tarif hochgestuft',
        'campaign.cancelled': 'Kampagne abgebrochen',
        'campaign.create': 'Kampagne erstellt',
        'campaign.export_download': 'Kampagnenbericht heruntergeladen',
        'campaign.comparison_export': 'Vergleichsdatei angefordert',
        'campaign.labels_assign': 'Labels mehrerer Kampagnen geändert',
        'campaign.labels_set': 'Labels der Kampagne geändert',
        'campaign_label.create': 'Kampagnenlabel erstellt',
        'campaign_label.delete': 'Kampagnenlabel gelöscht',
        'campaign_label.merge': 'Kampagnenlabels zusammengeführt',
        'campaign_label.update': 'Kampagnenlabel geändert',
        'campaign.export_requested': 'Kampagnenbericht angefordert',
        'campaign.paused': 'Kampagne pausiert',
        'campaign.paused_limit': 'Kampagne bei einem Limit pausiert',
        'campaign.priority_change': 'Kampagnenpriorität geändert',
        'campaign.reaction_set': 'Reaktionsaktion der Kampagne geändert',
        'campaign.recipients_bulk': 'Sammelaktion für Kampagnenempfänger',
        'campaign.resume_scheduled': 'Fortsetzung der Kampagne geplant',
        'campaign.resend_plan':
            'Plan für spätere Versuche der Kampagne geändert',
        'campaign.resumed': 'Kampagne fortgesetzt',
        'campaign.scheduled': 'Kampagne geplant',
        'campaign.settings_update': 'Kampagneneinstellungen geändert',
        'campaign.started': 'Kampagne gestartet',
        'campaign.test': 'Kampagnen-Testnachricht gesendet',
        'channel.attention': 'Kanal erfordert Aufmerksamkeit',
        'channel.connect': 'Kanal verbunden',
        'channel.default_number': 'Standardnummer geändert',
        'channel.disconnect': 'Kanal getrennt',
        'channel.disconnected': 'WhatsApp-Verbindung verloren',
        'channel.reconnected': 'WhatsApp wieder verbunden',
        'channel.retired':
            'Früheres WhatsApp-Konto stillgelegt (Nummer umgezogen)',
        'channel.number_move': 'Nummer in ein anderes Konto verschoben',
        'channel.tech_provider.cancel': 'WhatsApp-Verbindung abgebrochen',
        'channel.tech_provider.disconnect': 'WhatsApp-Konto getrennt',
        'channel.tech_provider.fail': 'WhatsApp-Verbindung fehlgeschlagen',
        'channel.coexistence_end':
            'Nummer als nicht mehr auf dem Telefon genutzt markiert',
        'channel.coexistence_sync': 'WhatsApp-Daten vom Telefon angefordert',
        'channel.coexistence_sync_failed':
            'WhatsApp-Daten vom Telefon nicht übertragen',
        'channel.tech_provider.start': 'WhatsApp-Verbindung gestartet',
        'channel.update': 'Kanal geändert',
        'channel.verify_token_rotate': 'Webhook-Verifizierungstoken erneuert',
        'channel.webhook_key_rotate': 'Webhook-Adresse erneuert',
        'contact.ai': 'Ora-Einstellung eines Kontakts geändert',
        'contact.bulk_add_tag': 'Tag zu mehreren Kontakten hinzugefügt',
        'contact.bulk_add_to_group':
            'Mehrere Kontakte zu einer Gruppe hinzugefügt',
        'contact.bulk_delete': 'Mehrere Kontakte gelöscht',
        'contact.bulk_opt_in': 'Einwilligung für mehrere Kontakte erfasst',
        'contact.bulk_opt_out': 'Mehrere Kontakte abgemeldet',
        'contact.bulk_remove_from_group':
            'Mehrere Kontakte aus einer Gruppe entfernt',
        'contact.bulk_remove_tag': 'Tag von mehreren Kontakten entfernt',
        'contact.consent': 'Einwilligung eines Kontakts geändert',
        'campaign.update': 'Kampagne geändert',
        'contact_group.create': 'Kontaktgruppe erstellt',
        'contact.create': 'Kontakt erstellt',
        'contact.delete': 'Kontakt gelöscht',
        'contact.restore': 'Kontakt wiederhergestellt',
        'contact.erase': 'Kontakt endgültig gelöscht',
        'contact.trash_purge': 'Abgelaufene gelöschte Kontakte entfernt',
        'conversation.bulk_handover': 'Unterhaltungen gesammelt übergeben',
        'conversation.bulk_read':
            'Unterhaltungen gesammelt als gelesen markiert',
        'conversation.bulk_no_reply':
            'Unterhaltungen gesammelt als „Keine Antwort nötig“ markiert',
        'conversation.bulk_no_reply_undo':
            '„Keine Antwort nötig“ gesammelt zurückgenommen',
        'conversation.no_reply_cleanup':
            'Ältere automatische Antworten von der Warteliste genommen',
        'contact.export': 'Kontakte exportiert',
        'contact.import_upload': 'Kontaktdatei hochgeladen',
        'contact.opt_in': 'Einwilligung eines Kontakts erfasst',
        'contact.opt_out': 'Kontakt abgemeldet',
        'contact.update': 'Kontakt geändert',
        'contact.verify_fields': 'Angaben eines Kontakts bestätigt',
        'conversation.ai_mode': 'Ora-Modus einer Konversation geändert',
        'conversation.automatic_replies':
            'Automatische Antworten einer Unterhaltung angehalten oder fortgesetzt',
        'conversation.assigned': 'Konversation zugewiesen',
        'conversation.close': 'Konversation geschlossen',
        'conversation.escalate': 'Konversation an eine Person eskaliert',
        'conversation.handoff': 'Konversation übergeben',
        'conversation.reopen': 'Konversation wieder geöffnet',
        'answer_review.settings_update':
            'Bewertung von Antworten ein- oder ausgeschaltet',
        'answer_review.object': 'Einwand gegen eine Bewertung',
        'answer_review.decide':
            'Über den Einwand gegen eine Bewertung entschieden',
        'answer_review.platform_update':
            'Bewertung von Antworten für die Plattform geschaltet',
        'answer_review.permit_update':
            'Erlaubnis für die Bewertung von Antworten geändert',
        'assistant_routine.create': 'Regelmäßige Aufgabe von Ora hinzugefügt',
        'assistant_routine.update': 'Regelmäßige Aufgabe von Ora geändert',
        'assistant_routine.delete': 'Regelmäßige Aufgabe von Ora gelöscht',
        'assistant_routine.stop': 'Regelmäßige Aufgabe von Ora gestoppt',
        'ai.profile.suggestion':
            'Über Vorschlag für ein Ora-Profil entschieden',
        'colleague_question.ask': 'Frage an ein Teammitglied gesendet',
        'team_question.answer': 'Frage von Ora an das Team beantwortet',
        'conversation.takeover': 'Konversation übernommen',
        'conversation.unassigned': 'Zuweisung der Konversation aufgehoben',
        'data_request.approved': 'Datenanfrage genehmigt',
        'data_request.auto_approved': 'Datenanfrage automatisch genehmigt',
        'data_request.cancelled': 'Datenanfrage abgebrochen',
        'data_request.completed': 'Datenanfrage abgeschlossen',
        'data_request.cooling_off_started': 'Wartezeit einer Löschung begonnen',
        'data_request.downloaded': 'Datenexport heruntergeladen',
        'data_request.expired': 'Datenexport abgelaufen',
        'data_request.export_ready': 'Datenexport bereit',
        'data_request.failed': 'Datenanfrage fehlgeschlagen',
        'data_request.password_viewed': 'Passwort eines Datenexports angezeigt',
        'data_request.rejected': 'Datenanfrage abgelehnt',
        'data_request.requested': 'Datenanfrage gestellt',
        'data_request.started': 'Datenanfrage gestartet',
        'domain.add': 'Domain hinzugefügt',
        'domain.primary': 'Primäre Domain geändert',
        'domain.remove': 'Domain entfernt',
        'domain.verify': 'Domain verifiziert',
        'domain.unverify': 'Domain nicht mehr verifiziert',
        'error_group.update': 'Fehlergruppe geändert',
        'failed_job.delete': 'Fehlgeschlagener Job gelöscht',
        'failed_job.retry': 'Fehlgeschlagener Job erneut versucht',
        'invitation.accept': 'Einladung angenommen',
        'invitation.create': 'Einladung gesendet',
        'invitation.revoke': 'Einladung zurückgezogen',
        'knowledge.answer_approve':
            'Antwort auf eine unbeantwortete Frage freigegeben',
        'knowledge.answer_reject':
            'Antwort auf eine unbeantwortete Frage abgelehnt',
        'knowledge.answer_request':
            'Antwort auf eine unbeantwortete Frage geschrieben, wartet auf Freigabe',
        'knowledge.answer_withdraw':
            'Antwort, die auf Freigabe wartete, zurückgezogen',
        'knowledge.entry_create': 'Frage zur Wissensdatenbank hinzugefügt',
        'knowledge.entry_delete': 'Frage der Wissensdatenbank gelöscht',
        'knowledge.entry_update': 'Frage der Wissensdatenbank geändert',
        'knowledge.import': 'Fragen in die Wissensdatenbank importiert',
        'knowledge.profile_update':
            'Quellen eines Ora-Profils aus der Wissensdatenbank geändert',
        'knowledge.question_dismiss':
            'Unbeantwortete Frage von der Liste entfernt',
        'knowledge.question_close':
            'Unbeantwortete Frage als nicht nötig geschlossen',
        'knowledge.question_merge': 'Unbeantwortete Fragen zusammengefasst',
        'knowledge.question_reopen': 'Geschlossene Frage wieder geöffnet',
        'knowledge.question_split': 'Zusammengefasste Fragen getrennt',
        'knowledge.source_create': 'Quelle zur Wissensdatenbank hinzugefügt',
        'knowledge.source_delete': 'Quelle der Wissensdatenbank gelöscht',
        'knowledge.source_refresh': 'Quelle der Wissensdatenbank aktualisiert',
        'knowledge.source_update': 'Quelle der Wissensdatenbank geändert',
        'library.delete': 'Bibliotheksdatei gelöscht',
        'library.folder_create': 'Bibliotheksordner erstellt',
        'library.folder_delete': 'Bibliotheksordner entfernt',
        'library.folder_rename': 'Bibliotheksordner umbenannt',
        'library.settings_update': 'Bibliothekseinstellungen geändert',
        'library.update': 'Bibliotheksdatei geändert',
        'library.upload': 'Datei in die Bibliothek hochgeladen',
        'mcp.connection_create': 'MCP-Verbindung erstellt',
        'mcp.connection_revoke': 'MCP-Verbindung widerrufen',
        'mcp.refresh_reuse':
            'MCP-Verbindung geschlossen: Ein alter Schlüssel wurde erneut verwendet',
        'mcp.tool_call': 'Tool über MCP verwendet',
        'meta_rates.import': 'Preise von Meta importiert',
        'offer.create': 'Angebot erstellt',
        'offer.delete': 'Angebot gelöscht',
        'offer.update': 'Angebot geändert',
        'quick_reply.create': 'Schnellantwort erstellt',
        'quick_reply.delete': 'Schnellantwort gelöscht',
        'quick_reply.update': 'Schnellantwort geändert',
        'partner_application.approve': 'Anbieterantrag genehmigt',
        'partner_application.reject': 'Anbieterantrag abgelehnt',
        'partner_customer.create': 'Kunde erstellt',
        'partner_customer.update': 'Kunde geändert',
        'partner_opt_out.create': 'Abmeldung hinzugefügt',
        'partner_opt_out.delete': 'Abmeldung entfernt',
        'partner_settings.update': 'Anbietereinstellungen geändert',
        'partner_template_cost.set': 'Credit-Kosten einer Vorlage geändert',
        'partner_template.company_name':
            'Firmennamen-Variable einer Vorlage geändert',
        'phone_number.notification_mode':
            'Benachrichtigungsmodus einer Nummer geändert',
        'plan.change': 'Tarif geändert',
        'plan.change_request': 'Tarifwechsel angefragt',
        'plan.create': 'Tarif erstellt',
        'limit_template.create': 'Limitvorlage erstellt',
        'limit_template.update': 'Limitvorlage geändert',
        'limit_template.delete': 'Limitvorlage gelöscht',
        'plan.update': 'Tarifdetails geändert',
        'platform.admin_grant': 'Plattform-Admin hinzugefügt',
        'platform.admin_revoke': 'Plattform-Admin entfernt',
        'platform.admin_create': 'Plattform-Admin erstellt',
        'platform.ai_provider_create': 'Plattform-KI-Anbieter hinzugefügt',
        'platform.ai_provider_delete': 'Plattform-KI-Anbieter gelöscht',
        'platform.ai_provider_update': 'Plattform-KI-Anbieter geändert',
        'platform.ai_settings_update': 'Plattform-Ora-Einstellungen geändert',
        'platform.alerts.update': 'Warnungseinstellungen geändert',
        'platform.billing_settings_update': 'Abrechnungseinstellungen geändert',
        'platform.billing_transfer_ignore': 'Banküberweisung ignoriert',
        'platform.billing_transfer_match': 'Banküberweisung zugeordnet',
        'platform.billing_transfer_record': 'Banküberweisung erfasst',
        'platform.bootstrap': 'Erster Plattform-Admin erstellt',
        'platform.canned_response_create': 'Textbaustein erstellt',
        'platform.canned_response_delete': 'Textbaustein gelöscht',
        'platform.canned_response_update': 'Textbaustein geändert',
        'platform.code_batch_create': 'Code-Stapel erstellt',
        'platform.code_batch_update': 'Code-Stapel geändert',
        'platform.code_create': 'Code erstellt',
        'platform.code_export': 'Codes exportiert',
        'platform.code_update': 'Code geändert',
        'platform.data_request_settings_update':
            'Einstellungen für Datenanfragen geändert',
        'platform.email_update': 'E-Mail-Einstellungen geändert',
        'platform.fx_rate': 'Wechselkurs geändert',
        'platform.fx_settings': 'Wechselkurseinstellungen geändert',
        'platform.google_settings_update': 'Google-Einstellungen geändert',
        'platform.google_sitemap_submit': 'Sitemap an Google gesendet',
        'platform.google_tag_create': 'Tag im Tag Manager hinzugefügt',
        'platform.google_tags_publish': 'Tag-Manager-Version veröffentlicht',
        'platform.login': 'Plattform-Admin angemeldet',
        'platform.logout': 'Plattform-Admin abgemeldet',
        'platform.mcp_connection_revoke':
            'MCP-Verbindung von Messora widerrufen',
        'platform.mobile_push_update':
            'Einstellungen für mobile Benachrichtigungen geändert',
        'platform.passkey_login':
            'Plattform-Admin mit einem Passkey angemeldet',
        'platform.paytr_reprocess': 'PayTR-Benachrichtigung erneut verarbeitet',
        'platform.paytr_update': 'PayTR-Einstellungen geändert',
        'platform.plan_request_resolve': 'Tarifanfrage beantwortet',
        'platform.referral_settings_update':
            'Empfehlungseinstellungen geändert',
        'platform.settings_update': 'Plattformeinstellungen geändert',
        'platform.sign_in_settings_update': 'Anmeldeeinstellungen geändert',
        'platform.support_email_ticket': 'Anfrage aus einer E-Mail eröffnet',
        'platform.support_inbound_update':
            'Einstellungen für eingehende Support-E-Mails geändert',
        'platform.support_settings_update': 'Support-Einstellungen geändert',
        'platform.tech_provider_update': 'Tech-Provider-Einstellungen geändert',
        'platform.web_push_update':
            'Einstellungen für Web-Benachrichtigungen geändert',
        'message.auto_reply_correct':
            'Markierung „Automatische Antwort“ korrigiert',
        'settings.auto_replies_update':
            'Einstellungen für automatische Antworten geändert',
        'settings.auto_replies_recount':
            'Automatische Antworten in früheren Kampagnen neu gezählt',
        'settings.campaign_protection_update': 'Kampagnenschutz geändert',
        'settings.consent_update': 'Einwilligungseinstellungen geändert',
        'settings.email_update': 'E-Mail-Einstellungen geändert',
        'settings.logo_delete': 'Logo gelöscht',
        'settings.logo_upload': 'Logo hochgeladen',
        'settings.notifications_update':
            'Benachrichtigungseinstellungen geändert',
        'settings.quiet_hours_update': 'Ruhezeiten geändert',
        'settings.smtp_update': 'SMTP-Einstellungen geändert',
        'settings.update': 'Einstellungen geändert',
        'status.incident.create': 'Störung veröffentlicht',
        'status.incident.delete': 'Störung gelöscht',
        'status.incident.post_update': 'Update zu einer Störung veröffentlicht',
        'status.incident.update': 'Störung geändert',
        'support.end': 'Support-Zugriff beendet',
        'platform.feedback_questions_update': 'Feedback-Fragen geändert',
        'platform.feedback_settings_update':
            'Einstellungen der Feedback-Formulare geändert',
        'platform.feedback_takedown':
            'Text einer gelöschten Person oder Firma von der Website entfernt',
        'tenant.feedback_publish': 'Feedback-Text als veröffentlicht markiert',
        'tenant.feedback_response_update':
            'Antwort eines Feedback-Formulars geändert',
        'tenant.feedback_unpublish': 'Feedback-Text als entfernt markiert',
        'support.feedback': 'Feedback gesendet',
        'support.grant': 'Support-Zugriff geöffnet',
        'support.session_open': 'Workspace vom Support geöffnet',
        'support.ticket_answer': 'Support-Anfrage beantwortet',
        'support.ticket_assign': 'Support-Anfrage zugewiesen',
        'support.ticket_close': 'Support-Anfrage geschlossen',
        'support.ticket_create': 'Support-Anfrage eröffnet',
        'support.ticket_email_reply': 'Support-Anfrage per E-Mail beantwortet',
        'support.ticket_from_feedback': 'Support-Anfrage aus Feedback eröffnet',
        'support.ticket_merge': 'Support-Anfragen zusammengeführt',
        'support.ticket_note': 'Notiz zu einer Support-Anfrage hinzugefügt',
        'support.ticket_rate': 'Support bewertet',
        'support.ticket_reopen': 'Support-Anfrage wieder geöffnet',
        'support.ticket_reply': 'Antwort an den Support gesendet',
        'support.ticket_update': 'Support-Anfrage geändert',
        'tech_provider.onboarding_abandon': 'WhatsApp-Verbindung aufgegeben',
        'tech_provider.number_connect': 'Nummer unseres Unternehmens verbunden',
        'tech_provider.onboarding_retry': 'WhatsApp-Verbindung erneut versucht',
        'template_draft.create': 'Vorlagenentwurf erstellt',
        'template_draft.update': 'Vorlagenentwurf geändert',
        'template.create': 'Vorlage erstellt',
        'template.delete': 'Vorlage gelöscht',
        'template.update': 'Vorlage bearbeitet',
        'template.tags': 'Tags einer Vorlage geändert',
        'template_tag.create': 'Vorlagen-Tag erstellt',
        'template_tag.update': 'Vorlagen-Tag geändert',
        'template_tag.delete': 'Vorlagen-Tag gelöscht',
        'tenant.ai_credits_grant': 'Ora-Credits an ein Unternehmen vergeben',
        'tenant.billing_adjust_account_credit':
            'Kontoguthaben eines Unternehmens geändert',
        'tenant.billing_adjust_message_balance':
            'Nachrichtenguthaben eines Unternehmens geändert',
        'tenant.billing_comp_months':
            'Gratismonate an ein Unternehmen vergeben',
        'tenant.billing_extend_days': 'Zeitraum eines Unternehmens verlängert',
        'tenant.billing_paid': 'Zahlung eines Unternehmens erfasst',
        'tenant.billing_set_custom_price':
            'Individueller Preis für ein Unternehmen festgelegt',
        'tenant.billing_set_cycle':
            'Abrechnungszeitraum eines Unternehmens geändert',
        'tenant.billing_set_status':
            'Abonnementstatus eines Unternehmens geändert',
        'tenant.deletion_warned': 'Löschung der Daten angekündigt',
        'tenant.deletion_cancelled': 'Löschung der Daten aufgehoben',
        'tenant.card_payment': 'Unternehmen hat per Karte bezahlt',
        'tenant.card_refund': 'Kartenzahlung eines Unternehmens erstattet',
        'tenant.code_period':
            'Unternehmen hat einen Code für einen Zeitraum verwendet',
        'tenant.code_redeem': 'Unternehmen hat einen Code eingelöst',
        'tenant.code_release': 'Code eines Unternehmens freigegeben',
        'tenant.code_reserve': 'Code für ein Unternehmen reserviert',
        'tenant.create': 'Unternehmen erstellt',
        'tenant.feedback_update': 'Feedback eines Unternehmens geändert',
        'tenant.invoice_pdf':
            'PDF einer Rechnung eines Unternehmens hinzugefügt',
        'tenant.invoice_record': 'Rechnung eines Unternehmens erfasst',
        'tenant.owner_invite': 'Inhaber eines Unternehmens eingeladen',
        'tenant.plan_change': 'Tarif eines Unternehmens geändert',
        'tenant.proforma_void':
            'Proforma-Rechnung eines Unternehmens ungültig gemacht',
        'tenant.referral_cancel': 'Empfehlung abgebrochen',
        'tenant.referral_code_update': 'Empfehlungscode geändert',
        'tenant.referral_paid': 'Eingeladenes Unternehmen hat bezahlt',
        'tenant.referral_qualify': 'Empfehlung akzeptiert',
        'tenant.referral_reject': 'Empfehlung abgelehnt',
        'tenant.referral_review': 'Empfehlung zur Prüfung vorgelegt',
        'tenant.referral_revoke': 'Empfehlung widerrufen',
        'tenant.referral_reward': 'Empfehlungsprämie vergeben',
        'tenant.referral_reward_revoke': 'Empfehlungsprämie widerrufen',
        'tenant.referral_signup': 'Unternehmen über Empfehlung registriert',
        'tenant.reward': 'Prämie an ein Unternehmen vergeben',
        'tenant.signup': 'Unternehmen registriert',
        'tenant.subdomain': 'Subdomain eines Unternehmens geändert',
        'tenant.subscription_status':
            'Abonnementstatus eines Unternehmens geändert',
        'tenant.suspend': 'Unternehmen gesperrt',
        'tenant.ticket_answer': 'Anfrage eines Unternehmens beantwortet',
        'tenant.ticket_assign': 'Anfrage eines Unternehmens zugewiesen',
        'tenant.ticket_email_reply':
            'Anfrage eines Unternehmens per E-Mail beantwortet',
        'tenant.ticket_from_feedback':
            'Anfrage aus dem Feedback eines Unternehmens eröffnet',
        'tenant.ticket_merge': 'Anfragen eines Unternehmens zusammengeführt',
        'tenant.ticket_note':
            'Notiz zur Anfrage eines Unternehmens hinzugefügt',
        'tenant.ticket_update': 'Anfrage eines Unternehmens geändert',
        'tenant.unsuspend': 'Unternehmen wiederhergestellt',
        'tenant.region_update': 'Region des Unternehmens geändert',
        'tenant.update': 'Unternehmen geändert',
        'user.device_revoke': 'Gerät abgemeldet',
        'user.disable': 'Benutzer deaktiviert',
        'user.email_change': 'E-Mail-Adresse geändert',
        'user.email_verify': 'E-Mail-Adresse bestätigt',
        'user.enable': 'Benutzer aktiviert',
        'user.force_password_reset':
            'Neues Passwort von einem Benutzer verlangt',
        'user.identity_link': 'Anmeldekonto verknüpft',
        'user.identity_revoked':
            'Verknüpfung des Anmeldekontos beim Anbieter beendet',
        'user.identity_unlink': 'Verknüpfung des Anmeldekontos aufgehoben',
        'user.login': 'Angemeldet',
        'user.login_failed': 'Anmeldung fehlgeschlagen',
        'user.logout': 'Abgemeldet',
        'billing.subscription_cancel': 'Abonnement gekündigt',
        'billing.subscription_cancel_undo': 'Kündigung zurückgenommen',
        'contact.data_export': 'Daten einer Person exportiert',
        'contact.data_export_download': 'Daten einer Person heruntergeladen',
        'platform.admin_permission':
            'Berechtigung eines Plattform-Admins geändert',
        'tenant.subscription_cancel':
            'Unternehmen hat sein Abonnement gekündigt',
        'tenant.subscription_cancel_undo':
            'Unternehmen hat seine Kündigung zurückgenommen',
        'user.mfa_reset':
            'Zwei-Faktor-Anmeldung durch den Support zurückgesetzt',
        'user.mfa_disable': 'Zwei-Faktor-Anmeldung ausgeschaltet',
        'user.mfa_enable': 'Zwei-Faktor-Anmeldung eingeschaltet',
        'user.mobile_refresh_reuse':
            'Mobile Sitzung geschlossen: Ein alter Schlüssel wurde erneut verwendet',
        'user.oauth_login': 'Mit Google, GitHub oder Apple angemeldet',
        'user.passkey_add': 'Passkey hinzugefügt',
        'user.passkey_delete': 'Passkey gelöscht',
        'user.passkey_login': 'Mit einem Passkey angemeldet',
        'user.passkey_rename': 'Passkey umbenannt',
        'user.password_change': 'Passwort geändert',
        'user.password_reset': 'Passwort zurückgesetzt',
        'user.password_reset_request': 'Zurücksetzen des Passworts angefordert',
        'user.profile_update': 'Profil geändert',
        'user.reauth': 'Identität erneut bestätigt',
        'user.recovery_code_used': 'Wiederherstellungscode verwendet',
        'user.recovery_codes_regenerate': 'Wiederherstellungscodes erneuert',
        'user.recognized_device_forget': 'Bekanntes Gerät vergessen',
        'user.session_revoke': 'Sitzung beendet',
        'user.session_revoke_others': 'Andere Sitzungen beendet',
        'user.update': 'Benutzer geändert',
        'user.workspace_switch': 'Workspace gewechselt',
        'webhook.create': 'Webhook erstellt',
        'webhook.delete': 'Webhook gelöscht',
        'webhook.disable': 'Webhook deaktiviert',
        'webhook.redeliver': 'Webhook-Zustellung erneut gesendet',
        'webhook.rotate_secret': 'Webhook-Secret erneuert',
        'webhook.update': 'Webhook geändert',
        'billing.admin_convert_account_credit':
            'Messora hat das Lira-Guthaben in Dollar umgerechnet',
        'platform.tax_rate_create': 'Steuersatz hinzugefügt',
        'platform.tax_rate_delete': 'Steuersatz gelöscht',
        'platform.tax_rate_update': 'Steuersatz geändert',
        'platform.try_price_rate': 'TL-Preiskurs festgelegt',
        'platform.try_price_rate_delete': 'Geplanter TL-Preiskurs gelöscht',
        'tenant.billing_convert_account_credit':
            'Lira-Guthaben eines Unternehmens umgerechnet',
        'approval.request': 'Freigabe angefragt',
        'approval.decide': 'Über Freigabeanfrage entschieden',
        'approval.cancel': 'Freigabeanfrage zurückgezogen',
        'approval_policy.create': 'Immer-erlauben-Regel hinzugefügt',
        'approval_policy.delete': 'Immer-erlauben-Regel entfernt',
        'department.create': 'Abteilung erstellt',
        'department.update': 'Abteilung geändert',
        'department.archive': 'Abteilung archiviert',
        'department.default': 'Standardabteilung geändert',
        'department.members': 'Abteilungsmitglieder geändert',
        'department.settings': 'Abteilungseinstellungen geändert',
        'department.routing': 'Routing geändert',
        'department.setup_complete': 'Abteilungseinrichtung abgeschlossen',
        'ai.access_lost': 'Ora-Zugang verloren',
        'department.classifier':
            'Eigenes System für die Weiterleitung geändert',
        'department.classifier_secret':
            'Schlüssel des eigenen Systems erneuert',
        'account_deletion.cancelled': 'Kontolöschung abgebrochen',
        'account_deletion.completed': 'Konto gelöscht',
        'account_deletion.requested': 'Kontolöschung beantragt',
        'billing.contract_accept': 'Verträge angenommen',
        'billing.extension_cancel': 'Erweiterung gekündigt',
        'billing.extension_pending_dropped': 'Gekaufte Erweiterung verworfen',
        'billing.extension_pause_notice':
            'Pausierung der Erweiterung angekündigt',
        'billing.extension_purchase': 'Erweiterung gekauft',
        'billing.extension_resume': 'Verlängerung der Erweiterung fortgesetzt',
        'billing.extension_trial': 'Testphase der Erweiterung gestartet',
        'contact.conflict_dismissed': 'Mögliches Duplikat verworfen',
        'contact.merged': 'Kontakte zusammengeführt',
        'tag.merged': 'Tags zusammengeführt',
        'contact.phone_changed': 'Telefonnummer des Kontakts geändert',
        'extension.admin_grant': 'Erweiterung von Messora vergeben',
        'extension.admin_revoke': 'Von Messora vergebene Erweiterung beendet',
        'extension.card_action': 'Aktion aus einer Kundenkarte ausgeführt',
        'extension.person_matched':
            'Person der Erweiterung einem Mitglied zugeordnet',
        'extension.work_retried': 'Erweiterungsvorgang erneut versucht',
        'extension.connect': 'Erweiterung verbunden',
        'extension.connection_rename': 'Verbindung der Erweiterung umbenannt',
        'extension.disconnect': 'Erweiterung getrennt',
        'extension.grace': 'Erweiterung bis zum Ende des Zeitraums behalten',
        'extension.included_credit':
            'Erweiterung im Tarif enthalten, ungenutzte Tage gutgeschrieben',
        'clickfix.approve': 'ClickFix-Verbindung genehmigt',
        'clickfix.connect': 'ClickFix verbunden',
        'clickfix.disconnect': 'ClickFix getrennt',
        'clickfix.update': 'ClickFix-Verbindung geändert',
        'extension.install': 'Erweiterung installiert',
        'extension.late_payment_credit':
            'Verspätete Zahlung einer Erweiterung in Guthaben umgewandelt',
        'extension.restore': 'Elemente der Erweiterung wiederhergestellt',
        'extension.purchase': 'Erweiterung bezahlt',
        'extension.settings_updated': 'Erweiterungseinstellungen geändert',
        'extension.uninstall': 'Erweiterung entfernt',
        'mobile_error.update': 'Fehler der mobilen App geändert',
        'platform.admin_mcp_connection_create':
            'KI-App mit dem Admin-Panel verbunden (MCP)',
        'platform.admin_mcp_connection_revoke':
            'KI-App vom Admin-Panel getrennt (MCP)',
        'platform.admin_mcp_refresh_reuse':
            'Admin-MCP-Verbindung geschlossen: ein alter Schlüssel wurde erneut verwendet',
        'platform.admin_mcp_tool_call': 'Werkzeug über das Admin-MCP verwendet',
        'platform.extension_settings':
            'Bereitstellung der Erweiterung geändert',
        'platform.extension_state': 'Status einer Erweiterungsversion geändert',
        'platform.google_conversions_export':
            'Conversions für Google Ads heruntergeladen',
        'platform.google_sync_request':
            'Synchronisierung der Google-Zahlen angefordert',
        'platform.mobile_sourcemap_token_rotate':
            'Upload-Token für Source Maps der mobilen App ersetzt',
        'platform.mobile_versions_update': 'Versionen der mobilen App geändert',
        'platform.plan_extensions': 'Erweiterungen des Tarifs geändert',
        'tenant.extension_grant': 'Erweiterung an ein Unternehmen vergeben',
        'tenant.extension_revoke':
            'Vergebene Erweiterung eines Unternehmens beendet',
        'user.owner_transferred':
            'Inhaberschaft des Arbeitsbereichs übertragen',
        'conversation.transfer': 'Gespräch übergeben',
        'template.button_automations':
            'Automatisierungen der Vorlagen-Schaltflächen geändert',
        'template.departments': 'Vorlage für Abteilungen freigegeben',
        'department.restore': 'Abteilung wiederhergestellt',
        'department.delete': 'Abteilung gelöscht',
    },
    schema: {
        'minimum string length is 1': 'Dieses Feld ist erforderlich.',
        'minimum string length is %d': 'Geben Sie mindestens {1} Zeichen ein.',
        'maximum string length is %d': 'Geben Sie höchstens {1} Zeichen ein.',
        'number must be at least %s': 'Geben Sie {1} oder mehr ein.',
        'number must be at most %s': 'Geben Sie {1} oder weniger ein.',
        'number must be more than %s': 'Geben Sie mehr als {1} ein.',
        'number must be less than %s': 'Geben Sie weniger als {1} ein.',
        'minimum number of items is 1': 'Wählen Sie mindestens eine Option.',
        'minimum number of items is %d': 'Wählen Sie mindestens {1}.',
        'maximum number of items is %d': 'Wählen Sie höchstens {1}.',
        'duplicate items found': 'Derselbe Wert wurde doppelt eingegeben.',
        'string doesn\'t match the format "email"%s':
            'Geben Sie eine gültige E-Mail-Adresse ein.',
        'string doesn\'t match the format "uri"%s':
            'Geben Sie eine gültige Adresse ein (https://…).',
        'string doesn\'t match the format "date"%s':
            'Geben Sie ein gültiges Datum ein.',
        'string doesn\'t match the format "date-time"%s':
            'Geben Sie ein gültiges Datum mit Uhrzeit ein.',
        'value doesn\'t match any schema from "%s"':
            'Dieser Wert ist nicht gültig.',
        "string doesn't match the %s": 'Das Format ist ungültig.',
        'value must be an integer': 'Geben Sie eine ganze Zahl ein.',
        'value must be a number': 'Geben Sie eine Zahl ein.',
        'value is not one of the allowed values %s':
            'Wählen Sie eine der Optionen.',
        'Value is not nullable': 'Dieses Feld ist erforderlich.',
        'property "%s" is missing': 'Dieses Feld ist erforderlich.',
    },
};

export default apiTexts;

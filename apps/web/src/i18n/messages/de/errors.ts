import type { Messages } from '../en';

/** Messages for API error codes. */
const errors: Messages['errors'] = {
    ENTRY_NOT_RETRYABLE: 'Dieser Eintrag kann nicht erneut versucht werden.',
    WORKSPACE_ADDRESS_MISSING:
        'Der Arbeitsbereich hat keine Adresse; die Verbindung ist nicht möglich.',
    ACCOUNT_DELETION_OPEN: 'Ihr Konto ist bereits zur Löschung vorgemerkt.',
    LAST_PLATFORM_ADMIN:
        'Die Plattform braucht mindestens einen aktiven Admin.',
    PLATFORM_ADMIN:
        'Plattform-Administratoren können ihr eigenes Konto nicht löschen. Entfernen Sie zuerst den Administratorzugang.',
    MEMBER_UNAVAILABLE:
        'Das gewählte Mitglied kann nicht mehr Inhaber werden. Laden Sie die Seite neu und wählen Sie erneut.',
    ACCOUNT_DISABLED: 'Dieses Konto ist deaktiviert.',
    ACCOUNT_EXISTS: 'Dieses WhatsApp-Konto ist bereits verbunden.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Dieses Konto hat noch Kampagnen. Löschen oder verschieben Sie diese zuerst.',
    ACCOUNT_HAS_MESSAGES:
        'Dieses Konto hat einen Nachrichtenverlauf und kann nicht entfernt werden.',
    ACCOUNT_LOCKED:
        'Zu viele fehlgeschlagene Versuche. Versuchen Sie es später erneut.',
    API_KEY_INVALID: 'Der API-Schlüssel ist ungültig.',
    CAMPAIGN_ACTIVE: 'Die Kampagne läuft. Pausieren Sie sie zuerst.',
    CAMPAIGN_APPROVED:
        'Die Kampagne wurde bereits geplant oder gestartet. Zum Ändern ist das Recht nötig, Kampagnen zu starten.',
    CAMPAIGN_CHANGED:
        'Jemand anderes hat diese Kampagne geändert, während Sie sie ansahen. Laden Sie die Seite neu und prüfen Sie sie noch einmal; es wurde nichts gesendet.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta hat die Kategorie der Vorlage geändert. Prüfen Sie die neue Kategorie und die geschätzten Kosten und bestätigen Sie erneut; es wurde nichts gesendet.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Die Kategorie der Vorlage kann gerade nicht bei Meta abgefragt werden, daher wurde der Versand nicht gestartet. Versuchen Sie es gleich noch einmal.',
    CAMPAIGN_STARTED: 'Die Kampagne hat bereits begonnen.',
    CAPTCHA_FAILED:
        'Wir konnten nicht bestätigen, dass Sie ein Mensch sind. Bitte versuchen Sie es erneut.',
    CHANNEL_FORBIDDEN: 'Sie können diesen Kanal nicht verwenden.',
    CONFLICT:
        'Dies steht im Konflikt mit dem aktuellen Stand. Laden Sie neu und versuchen Sie es erneut.',
    CONTACT_EXISTS: 'Ein Kontakt mit dieser Telefonnummer existiert bereits.',
    CONTACT_IN_TRASH:
        'Diese Telefonnummer gehört einem gelöschten Kontakt. Stellen Sie ihn zuerst aus dem Papierkorb wieder her oder löschen Sie ihn endgültig.',
    AUTO_REPLIES_OFF:
        'Die Erkennung automatischer Antworten ist für diese Nummer aus.',
    NOT_AN_AUTO_REPLY:
        'Diese Nachricht kann keine automatische Antwort sein: Antworten auf Schaltflächen und Listen, Reaktionen, Medien, Zitate und Abmeldungen sind es nie.',
    AUTO_REPLIES_NOT_APPLIED:
        'Automatische Antworten zählen derzeit als Kampagnenantworten. Schalten Sie zuerst die Wirkung ein.',
    NOT_WAITING: 'In dieser Unterhaltung wartet niemand auf eine Antwort.',
    CONTACT_NOT_REACHABLE:
        'Diese Person verbirgt ihre Telefonnummer und ist von dieser WhatsApp-Nummer aus noch nicht erreichbar. Warten Sie, bis sie an diese Nummer schreibt, oder senden Sie von der Nummer, an die sie geschrieben hat.',
    CREDIT_EXPIRY_REQUIRED: 'Credits benötigen ein Ablaufdatum in der Zukunft.',
    DATA_REQUEST_OPEN:
        'Sie haben bereits einen offenen Datenantrag dieser Art.',
    DELIVERY_IN_PROGRESS:
        'Eine Zustellung läuft. Versuchen Sie es gleich erneut.',
    EMAIL_NOT_CONFIGURED: 'E-Mail ist nicht konfiguriert.',
    FORBIDDEN: 'Sie sind dazu nicht berechtigt.',
    GROUP_EXISTS: 'Eine Gruppe mit diesem Namen existiert bereits.',
    IDEMPOTENCY_IN_PROGRESS: 'Dieselbe Anfrage wird noch verarbeitet.',
    IDEMPOTENCY_KEY_REUSED:
        'Diese Anfrage wurde bereits mit anderem Inhalt gesendet.',
    IMPORT_FINISHED: 'Dieser Import ist bereits abgeschlossen.',
    IMPORT_STARTED: 'Dieser Import hat bereits begonnen.',
    INSUFFICIENT_CREDITS: 'Der Kunde hat nicht genügend Credits.',
    INSUFFICIENT_ROLE: 'Ihre Rolle erlaubt dies nicht.',
    INTERNAL_ERROR:
        'Auf dem Server ist ein Fehler aufgetreten. Versuchen Sie es erneut.',
    INVALID_CREDENTIALS: 'E-Mail-Adresse oder Passwort ist falsch.',
    INVALID_TRANSITION: 'Diese Aktion ist im aktuellen Zustand nicht möglich.',
    INVITATION_EXISTS: 'Diese Person hat bereits eine ausstehende Einladung.',
    INVITATION_INVALID: 'Diese Einladung ist ungültig oder abgelaufen.',
    LAST_OWNER: 'Der Workspace benötigt mindestens einen Inhaber.',
    MAIL_UNAVAILABLE: 'E-Mail-Einstellungen sind nicht verfügbar.',
    MEDIA_NOT_STORED: 'Diese Datei ist nicht mehr gespeichert.',
    META_DRY_RUN:
        'Anfragen an Meta sind auf diesem Server deaktiviert (Probelauf).',
    META_UNREACHABLE: 'Meta war nicht erreichbar. Versuchen Sie es erneut.',
    METHOD_NOT_ALLOWED: 'Diese Aktion wird nicht unterstützt.',
    MFA_ALREADY_ENABLED:
        'Die Zwei-Faktor-Authentifizierung ist bereits aktiviert.',
    EMAIL_CODE_INVALID:
        'Der Code ist falsch. Geben Sie den neuesten Code aus der E-Mail ein.',
    EMAIL_CODE_EXPIRED: 'Der Code ist abgelaufen. Fordern Sie einen neuen an.',
    EMAIL_SIGN_IN_EXPIRED:
        'Der Anmeldeversuch ist beendet. Melden Sie sich erneut an.',
    EMAIL_CODE_COOLDOWN:
        'Wir haben gerade einen Code gesendet. Warten Sie kurz, bevor Sie einen neuen anfordern.',
    EMAIL_CODE_LIMIT:
        'Es wurden zu viele Codes angefordert. Versuchen Sie es später erneut oder melden Sie sich anders an.',
    SIGN_IN_TO_CONTINUE:
        'Sie sind dem Arbeitsbereich beigetreten. Melden Sie sich an, um fortzufahren.',
    UPDATE_REQUIRED:
        'Aktualisieren Sie die App, um sich auf diesem Gerät anzumelden.',
    MFA_EXPIRED:
        'Der Anmeldeschritt ist abgelaufen. Melden Sie sich erneut an.',
    MFA_INVALID: 'Der Code ist falsch oder abgelaufen.',
    MFA_NOT_ENABLED: 'Die Zwei-Faktor-Authentifizierung ist nicht aktiviert.',
    MFA_NOT_STARTED:
        'Starten Sie zuerst die Einrichtung der Zwei-Faktor-Authentifizierung.',
    MFA_REQUIRED_BY_POLICY:
        'Ihre Rolle erfordert die Zwei-Faktor-Authentifizierung.',
    MFA_SETUP_REQUIRED:
        'Richten Sie die Zwei-Faktor-Authentifizierung ein, um fortzufahren.',
    ASSET_IN_USE:
        'Diese Datei wird noch von Kampagnen, Automatisierungen oder Angeboten verwendet.',
    LIBRARY_ASSET_DELETED:
        'Die Bibliotheksdatei dieser Nachricht wurde gelöscht.',
    NOT_FOUND: 'Nicht gefunden. Möglicherweise wurde es gelöscht.',
    NO_PHONE_NUMBER: 'Verbinden Sie zuerst eine WhatsApp-Nummer.',
    NUMBER_OWNED_ELSEWHERE: 'Diese Nummer gehört zu einem anderen Konto.',
    OWNER_ONLY: 'Nur der Inhaber kann dies tun.',
    PAYLOAD_TOO_LARGE: 'Die Datei oder Anfrage ist zu groß.',
    SOURCE_MAP_TOO_LARGE: 'Die Source Map ist zu groß (höchstens 64 MB).',
    PARTNER_APPLICATION_DECIDED:
        'Über diese Bewerbung wurde bereits entschieden. Laden Sie die Seite neu.',
    PARTNER_CUSTOMER_SUSPENDED:
        'Dieser Kunde ist gesperrt und kann keine Nachrichten senden.',
    PARTNER_DAILY_LIMIT:
        'Dieser Kunde hat sein tägliches Nachrichtenlimit erreicht. Versuchen Sie es morgen erneut.',
    PARTNER_NOT_ENABLED:
        'Das Anbieterprogramm ist für diesen Workspace nicht aktiviert.',
    PARTNER_RESERVATION_SETTLED:
        'Diese Credits wurden bereits belastet oder erstattet.',
    PLATFORM_ADMIN_ACCOUNT_DISABLED:
        'Dieses Konto ist deaktiviert. Aktivieren Sie es zuerst.',
    PLATFORM_ADMIN_EXISTS: 'Dieses Konto ist bereits Plattform-Admin.',
    PLATFORM_ADMIN_NO_ACCOUNT:
        'Kein Konto nutzt diese Adresse. Die Person registriert sich zuerst, dann fügen Sie sie hier hinzu.',
    CONTACT_OPTED_OUT:
        'Diese Person möchte solche Nachrichten nicht erhalten; sie können nicht gesendet werden.',
    MARKETING_STOPPED:
        'Der Kunde hat Ihre Marketingnachrichten in WhatsApp gestoppt.',
    CONTACT_UNDELIVERABLE:
        'Meta konnte an diese Nummer nicht zustellen. Es wird nichts gesendet, bis der Kunde wieder schreibt.',
    OPT_OUT_REQUESTED:
        'Der Kunde möchte keine Nachrichten mehr erhalten. Bestätigen oder verwerfen Sie die Anfrage zuerst.',
    CONSENT_UNKNOWN:
        'Die Marketing-Einwilligung dieses Kontakts ist unbekannt. Marketing geht nur an Personen mit erfasster Einwilligung, es sei denn, unbekannte Einwilligungen werden bewusst eingeschlossen und die Einstellungen erlauben es.',
    CAMPAIGN_TEST_LIMIT:
        'Sie können höchstens 20 Testnachrichten pro Stunde senden. Versuchen Sie es später erneut.',
    BLOCKED_BY_CONSENT:
        'Die Einwilligung der Person lässt diese Nachricht nicht zu.',
    RATE_LIMITED:
        'Zu viele Anfragen. Warten Sie einen Moment und versuchen Sie es erneut.',
    RECIPIENT_OPTED_OUT:
        'Der Empfänger hat sich von den Nachrichten dieses Kunden abgemeldet.',
    REAUTH_REQUIRED: 'Bestätigen Sie Ihr Passwort, um fortzufahren.',
    RESET_TOKEN_INVALID:
        'Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen.',
    SCOPE_NOT_ALLOWED:
        'Diese Berechtigung für API-Schlüssel ist nicht erlaubt.',
    SEGMENT_EXISTS: 'Ein Segment mit diesem Namen existiert bereits.',
    SELF_MODIFICATION:
        'Sie können Ihre eigene Rolle oder Ihren eigenen Status nicht ändern.',
    SERVICE_UNAVAILABLE: 'Der Dienst ist vorübergehend nicht verfügbar.',
    SESSION_INVALID: 'Ihre Sitzung ist beendet. Melden Sie sich erneut an.',
    SETTING_MANAGED_BY_ENV:
        'Diese Einstellung wird über eine Umgebungsvariable verwaltet.',
    SETUP_COMPLETE: 'Die Einrichtung ist bereits abgeschlossen.',
    SETUP_TOKEN_INVALID: 'Das Einrichtungstoken ist ungültig oder abgelaufen.',
    SMTP_MANAGED_BY_ENV: 'E-Mail wird über Umgebungsvariablen konfiguriert.',
    LABEL_LIMIT: 'Ein Arbeitsbereich hat höchstens 500 Kampagnenlabels.',
    LABEL_EXISTS: 'Ein anderes Label trägt bereits diesen Namen.',
    COMPARE_TOO_SLOW:
        'Dieser Vergleich dauert zu lange. Versuchen Sie es gleich noch einmal oder wählen Sie weniger Kampagnen oder einen kürzeren Zeitraum.',
    COMPARE_TOO_LARGE:
        'Mehr als 500 Kampagnen tragen diese Labels. Wählen Sie einen kürzeren Zeitraum.',
    COMPARE_EMPTY: 'Keine der gewählten Kampagnen hat begonnen.',
    TAG_EXISTS: 'Ein Tag mit diesem Namen existiert bereits.',
    UNAUTHORIZED: 'Melden Sie sich an, um fortzufahren.',
    USER_EXISTS: 'Ein Benutzer mit dieser E-Mail-Adresse existiert bereits.',
    EMAIL_TAKEN:
        'Ein Konto mit dieser E-Mail existiert bereits. Melden Sie sich stattdessen an.',
    SLUG_TAKEN: 'Diese Panel-Adresse wird bereits verwendet.',
    SLUG_RESERVED:
        'Diese Panel-Adresse ist reserviert. Versuchen Sie eine andere.',
    SIGNUP_DISABLED: 'Registrierungen sind derzeit geschlossen.',
    VERIFICATION_TOKEN_EXPIRED: 'Dieser Bestätigungslink ist abgelaufen.',
    VERIFICATION_TOKEN_INVALID:
        'Dieser Bestätigungslink ist ungültig oder wurde bereits verwendet.',
    EMAIL_ALREADY_VERIFIED: 'Diese E-Mail-Adresse ist bereits bestätigt.',
    VALIDATION_ERROR: 'Prüfen Sie die markierten Felder: {detail}',
    WEBHOOK_LIMIT: 'Das Webhook-Limit ist erreicht.',
    PLAN_LIMIT_REACHED: 'Sie haben das Limit Ihres Tarifs erreicht.',
    FEATURE_NOT_IN_PLAN: 'Ihr Tarif enthält diese Funktion nicht.',
    PLAN_UNAVAILABLE:
        'Der Tarif des Arbeitsbereichs kann gerade nicht gelesen werden. Versuchen Sie es gleich noch einmal.',
    TEMPLATE_NEEDS_PHONE:
        'Vorlagen mit Einmalcodes können nur an eine Telefonnummer gesendet werden, und diese Person verbirgt ihre. Verwenden Sie eine andere Art von Vorlage.',
    TENANT_HOST_NOT_IN_PLAN:
        'Diese Adresse ist für Workspaces im Enterprise-Tarif. Verwenden Sie stattdessen die gemeinsame Adresse.',
    PLAN_REQUEST_OPEN: 'Es ist bereits eine Anfrage zum Tarifwechsel offen.',
    AI_CREDITS_EXHAUSTED: 'Die Ora-Credits dieses Monats sind aufgebraucht.',
    SUBSCRIPTION_ENDING:
        'Das Abonnement ist gekündigt. Nehmen Sie die Kündigung zurück, bevor Sie den Tarif wechseln.',
    CONTRACT_CONSENT_REQUIRED:
        'Lesen Sie zuerst das vorvertragliche Informationsformular und den Fernabsatzvertrag und stimmen Sie zu.',
    CONTRACT_TEXT_CHANGED:
        'Die Verträge wurden geändert, seit sie angezeigt wurden. Bitte lesen Sie sie erneut und stimmen Sie zu.',
    CONTRACT_CONSENT_PERSON_ONLY:
        'Nur ein im Panel angemeldetes Mitglied des Unternehmens kann den Verträgen zustimmen und bestellen.',
    SUBSCRIPTION_OWNER_ONLY:
        'Nur ein Inhaber des Workspace kann das Abonnement kündigen oder die Kündigung zurücknehmen.',
    SUBSCRIPTION_NOT_RUNNING:
        'Es gibt kein laufendes Abonnement, das gekündigt werden kann.',
    SUBSCRIPTION_NOT_ENDING:
        'Es gibt keine Kündigung, die zurückgenommen werden kann.',
    CARD_CHARGE_RUNNING:
        'Eine Kartenzahlung wird gerade verarbeitet. Versuchen Sie es in einigen Minuten erneut.',
    CONTACT_EXPORT_OPEN: 'Der Export dieser Person wird bereits erstellt.',
    TWO_FACTOR_RESET_NOT_ALLOWED:
        'Sie dürfen die Zwei-Faktor-Anmeldung nicht zurücksetzen.',
    MFA_CODE_REQUIRED:
        'Geben Sie den Code aus Ihrer Authenticator-App oder einen Wiederherstellungscode ein.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Melden Sie sich zuerst mit Ihrem Passwort an, um die Zwei-Faktor-Anmeldung neu einzurichten.',
    TWO_FACTOR_RESET_NEW_ADDRESS:
        'Die E-Mail-Adresse des Kontos wurde in den letzten 14 Tagen geändert; die Zwei-Faktor-Anmeldung kann jetzt nicht zurückgesetzt werden.',
    TWO_FACTOR_RESET_MAIL_FAILED:
        'Die Zwei-Faktor-Anmeldung wurde zurückgesetzt, aber die E-Mail konnte nicht gesendet werden. Verlangen Sie ein neues Passwort, um den Link erneut zu senden.',
    TWO_FACTOR_RESET_ADMIN:
        'Die Zwei-Faktor-Anmeldung eines Plattform-Admins kann hier nicht zurückgesetzt werden.',
    NO_ACTIVE_WORKSPACE:
        'Die Person hat keinen aktiven Workspace, bei dem sie sich anmelden kann.',
    SUBSCRIPTION_READ_ONLY:
        'Der Workspace ist schreibgeschützt, bis das Abonnement bezahlt ist: Lesen und Exporte funktionieren, Senden und Erstellen nicht.',
    TRY_RATE_REQUIRED:
        'TL-Preise können derzeit nicht berechnet werden. Bitte versuchen Sie es in Kürze erneut.',
    TRY_RATE_IN_EFFECT:
        'Dieser Kurs ist bereits in Kraft und bleibt im Verlauf. Legen Sie stattdessen einen neuen Kurs fest.',
    TCMB_RATE_MISSING:
        'Noch kein TCMB-Bulletin gespeichert. Geben Sie den Kurs ein oder rufen Sie zuerst die TCMB-Kurse ab.',
    REGION_LOCKED:
        'Die Region bestimmt die Abrechnung, und dieses Unternehmen hat bereits Abrechnungsbelege; bitten Sie den Messora-Support, sie zu ändern.',
    BILLING_COUNTRY_MISMATCH:
        'Das Rechnungsland muss die Region des Unternehmens sein. Ändern Sie zuerst die Region unter Einstellungen › Sprache und Zeit.',
    BILLING_PROFILE_REQUIRED: 'Geben Sie zuerst die Rechnungsdaten ein.',
    CURRENCY_MISMATCH:
        'Überweisung und Proforma-Rechnung haben verschiedene Währungen. Ordnen Sie die Überweisung dem Unternehmen zu: Sie bleibt als Guthaben in ihrer Währung erhalten.',
    NO_TRY_CREDIT: 'Dieses Unternehmen hat kein Lira-Guthaben.',
    TAX_RATE_OVERLAP:
        'An einigen dieser Tage gilt bereits ein anderer Satz für dieses Land oder ein anderer Standardsatz. Beenden Sie diesen zuerst.',
    TAX_RATE_REQUIRED:
        'Es ist kein Steuersatz gültig. Ohne Standardsatz kann nichts verkauft werden.',
    BILLING_NOT_CONFIGURED: 'Zahlungen sind noch nicht eingerichtet.',
    PLAN_NOT_SELF_SERVE:
        'Dieser Tarif wird auf Angebot berechnet; fordern Sie bei Messora ein Angebot an.',
    RENEWAL_DUE:
        'Bezahlen Sie zuerst die offene Verlängerung; ändern Sie dann den Tarif.',
    CODE_NOT_FOUND: 'Diesen Code gibt es nicht. Prüfen Sie die Schreibweise.',
    CODE_INACTIVE: 'Dieser Code ist nicht mehr gültig.',
    CODE_NOT_STARTED: 'Dieser Code ist noch nicht gültig.',
    CODE_EXPIRED: 'Dieser Code ist abgelaufen.',
    CODE_LIMIT_REACHED: 'Dieser Code ist aufgebraucht.',
    CODE_ALREADY_USED: 'Dieser Workspace hat diesen Code bereits verwendet.',
    CODE_NOT_APPLICABLE:
        'Dieser Code gilt hier nicht (Regeln zu Tarif, Abrechnungszyklus, Erstkauf oder Testphase).',
    CODE_NOT_STACKABLE:
        'Für diesen Workspace gilt bereits ein Rabatt; Rabatte lassen sich nicht kombinieren.',
    CODE_EXISTS: 'Dieser Code existiert bereits.',
    REDEMPTION_RELEASED: 'Diese Einlösung ist bereits freigegeben.',
    PROFORMA_OPEN:
        'Eine Proforma-Rechnung mit einer Teilzahlung ist offen; bezahlen Sie sie zuerst vollständig.',
    PROFORMA_NOT_OPEN:
        'Nur eine offene Proforma-Rechnung ohne Zahlung kann storniert werden.',
    INVOICE_PDF_PENDING:
        'Das PDF der offiziellen Rechnung ist noch nicht angehängt.',
    TRANSFER_NOT_UNMATCHED:
        'Diese Überweisung ist bereits zugeordnet oder ignoriert.',
    PERIOD_ENDING:
        'Der Zeitraum endet heute; wählen Sie den Tarif für den nächsten Zeitraum.',
    QUOTA_EXCEEDED:
        'Das monatliche API-Kontingent dieses Workspace ist aufgebraucht.',
    AI_UNAVAILABLE: 'Ora ist hier nicht verfügbar: {detail}',
    DRAFT_DECIDED: 'Über diesen Entwurf wurde bereits entschieden.',
    AI_DISABLED:
        'Ora ist für das Unternehmen ausgeschaltet. Schalten Sie sie unter Einstellungen → Ora ein.',
    AI_NOT_CONFIGURED:
        'Ora kann gerade nicht antworten. Versuchen Sie es später erneut; hält es an, schreiben Sie dem Support.',
    AI_RATE_LIMITED:
        'Der KI-Anbieter drosselt Anfragen. Versuchen Sie es gleich erneut.',
    AI_QUOTA_EXCEEDED:
        'Das Konto beim KI-Anbieter hat kein Guthaben oder hat sein Ausgabenlimit erreicht.',
    AI_AUTH_FAILED: 'Der KI-Anbieter hat den API-Schlüssel abgelehnt.',
    AI_PROVIDER_UNAVAILABLE:
        'Der KI-Anbieter ist nicht verfügbar oder überlastet. Versuchen Sie es gleich erneut.',
    AI_BAD_REQUEST: 'Der KI-Anbieter hat die Anfrage abgelehnt: {detail}',
    AI_REFUSED: 'Das Modell hat die Antwort verweigert.',
    AI_INVALID_OUTPUT:
        'Die Antwort des Modells entsprach nicht dem erwarteten Format.',
    AI_PROVIDER_ERROR:
        'Die Anfrage an den KI-Anbieter ist fehlgeschlagen: {detail}',
    NETWORK: 'Der Server war nicht erreichbar. Prüfen Sie Ihre Verbindung.',
    TECH_PROVIDER_DISABLED:
        'Die Verbindung über die Meta-App von Messora ist nicht verfügbar.',
    OWN_META_APP_DISABLED:
        'WhatsApp-Konten werden über Messora verbunden; nutzen Sie „Mit Meta verbinden“.',
    AI_SETTINGS_NOT_EDITOR:
        'Nur der Inhaber und die von ihm gewählten Personen können die Ora-Einstellungen ändern.',
    AI_SETTINGS_OWNER_ONLY:
        'Nur der Inhaber wählt aus, wer diese Einstellungen ändern darf.',
    ONBOARDING_RUNNING:
        'Dieses Konto wird bereits verbunden; warten Sie einen Moment.',
    ONBOARDING_FINISHED:
        'Diese Verbindung ist abgeschlossen; starten Sie eine neue.',
    TECH_PROVIDER_OFF:
        'Schließen Sie zuerst die Tech-Provider-Einstellungen ab und schalten Sie sie ein.',
    SYSTEM_TOKEN_MISSING:
        'In den Tech-Provider-Einstellungen ist kein Systemnutzer-Token gespeichert.',
    SYSTEM_TOKEN_INVALID:
        'Meta akzeptiert das Systemnutzer-Token nicht: Es ist ungültig, gehört zu einer anderen App oder ihm fehlt whatsapp_business_management oder whatsapp_business_messaging.',
    SYSTEM_TOKEN_IN_USE:
        'Verbundene WhatsApp-Konten nutzen dieses Token. Ersetzen Sie es durch ein neues oder trennen Sie zuerst diese Konten.',
    WABA_NOT_REACHABLE:
        'Der Systemnutzer hat keinen Zugriff auf dieses WhatsApp-Konto. Weisen Sie es ihm in den Meta-Unternehmenseinstellungen zu.',
    PHONE_NOT_IN_WABA:
        'Diese Nummer gehört nicht zum gewählten WhatsApp-Konto.',
    WABA_IN_USE:
        'Dieses WhatsApp-Konto ist mit einem anderen Arbeitsbereich verbunden.',
    NUMBER_IN_USE:
        'Eine Nummer dieses Kontos ist mit einem anderen Arbeitsbereich verbunden.',
    WABA_CONNECTED_OWN_APP:
        'Dieses WhatsApp-Konto ist mit der eigenen Meta-App des Unternehmens verbunden; deaktivieren Sie zuerst dieses Konto.',
    NUMBER_ALREADY_CONNECTED:
        'Diese Nummer ist bereits mit diesem Unternehmen verbunden.',
    TAKEOVER_CONFIRMATION_REQUIRED:
        'Die Nummer wird anderswo genutzt. Bestätigen Sie, dass sie zu Messora wechselt.',
    NUMBER_MANAGED_BY_MESSORA:
        'Messora hat diese Nummer für Sie verbunden; das Fenster von Meta ist nicht nötig.',
    NOT_MANAGED_BY_MESSORA: 'Verbinden Sie dieses Konto erneut mit Meta.',
    MANAGED_BY_MESSORA:
        'Dieses Konto ist über die Meta-App von Messora verbunden; Messora verwaltet seine Zugangsdaten.',
    TECH_PROVIDER_DISCONNECTED:
        'Dieses Konto wurde von Messora getrennt; verbinden Sie es erneut mit Meta.',
    WABA_CONNECTED_TECH_PROVIDER:
        'Dieses WhatsApp-Business-Konto ist über die Meta-App von Messora verbunden; trennen Sie es zuerst dort.',
    NOT_TECH_PROVIDER: 'Dieses Konto ist mit Ihrer eigenen Meta-App verbunden.',
    PLATFORM_WRITE_DENIED:
        'Nur der Plattform-Admin kann die Tech-Provider-Einstellungen von Messora ändern.',
    GOOGLE_ADS_CONVERSIONS_OFF:
        'Google-Ads-Conversions sind ausgeschaltet. Schalten Sie sie unter Plattformeinstellungen → Google ein, um die Dateien herunterzuladen.',
    GOOGLE_NOT_CONFIGURED:
        'Dieser Google-Dienst ist nicht verbunden; fügen Sie ihn unter Plattformeinstellungen → Google hinzu.',
    GOOGLE_KEY_INVALID:
        'Der Schlüssel des Dienstkontos kann nicht verwendet werden: {detail}',
    GOOGLE_AUTH_FAILED:
        'Google hat den Schlüssel des Dienstkontos abgelehnt. Möglicherweise wurde er gelöscht oder deaktiviert; fügen Sie einen neuen Schlüssel hinzu.',
    GOOGLE_ACCESS_DENIED:
        'Das Dienstkonto hat dort keinen Zugriff. Gewähren Sie seiner Adresse im Google-Produkt Zugriff.',
    GOOGLE_API_DISABLED:
        'Die API ist im Google-Cloud-Projekt des Dienstkontos ausgeschaltet: {detail}',
    GOOGLE_NOT_FOUND:
        'Google kennt diese ID nicht, oder das Dienstkonto kann sie nicht sehen. Prüfen Sie die Verbindungseinstellungen.',
    GOOGLE_QUOTA:
        'Das Anfragelimit von Google ist erreicht. Versuchen Sie es später erneut.',
    GOOGLE_REJECTED: 'Google hat die Anfrage abgelehnt: {detail}',
    GOOGLE_UNAVAILABLE:
        'Google hat nicht geantwortet. Versuchen Sie es gleich erneut.',
    GOOGLE_WORKSPACE_GONE:
        'Dieser Arbeitsbereich existiert nicht mehr. Lesen Sie den Container erneut ein.',
    GOOGLE_TAG_EXISTS: 'Der Arbeitsbereich hat dieses Tag bereits: {detail}',
    GOOGLE_CHANGES_OUTDATED:
        'Der Arbeitsbereich hat sich geändert, seit Sie die Seite geöffnet haben. Prüfen Sie die Änderungen vor dem Veröffentlichen erneut.',
    GOOGLE_NOTHING_TO_PUBLISH:
        'Der Arbeitsbereich hat keine Änderungen zum Veröffentlichen.',
    GOOGLE_TAG_CONFLICTS:
        'Der Arbeitsbereich steht im Konflikt mit einer neueren Version. Lösen Sie die Konflikte zuerst in Tag Manager.',
    GOOGLE_COMPILER_ERROR:
        'Tag Manager konnte den Container nicht erstellen. Öffnen Sie ihn dort, um zu sehen, welches Tag fehlerhaft ist.',
    GOOGLE_VERSION_NOT_PUBLISHED:
        'Die Version wurde erstellt, aber nicht veröffentlicht. Veröffentlichen Sie sie in Tag Manager unter Versionen. {detail}',
    ACCESS_TOKEN_EXPIRED:
        'Ihre Sitzung ist beendet. Melden Sie sich erneut an.',
    API_UNREACHABLE:
        'Die Messora-API ist nicht erreichbar. Versuchen Sie es gleich erneut.',
    AI_BUDGET_EXCEEDED:
        'Das monatliche Ora-Budget des Workspace ist aufgebraucht.',
    ASSISTANT_TOO_MANY_FILES:
        'Zu viele Dateien warten auf den Versand. Senden oder entfernen Sie zuerst einige.',
    ASSISTANT_FILE_READING:
        'Eine Datei wird noch gelesen. Warten Sie einen Moment.',
    ASSISTANT_FILE_NOT_READY:
        'Die Datei ist nicht bereit oder der Download ist abgelaufen.',
    ASSISTANT_BUSY: 'Ora antwortet in diesem Chat noch.',
    ASSISTANT_NOT_CONFIGURED: 'Ora hat noch kein KI-Modell.',
    ASSISTANT_QUESTION_CLOSED:
        'Diese Frage kann nicht mehr beantwortet werden.',
    ASSISTANT_NOT_PENDING: 'Über diese Aktion wurde bereits entschieden.',
    ASSISTANT_RATE_LIMITED:
        'Zu viele Fragen in einer Minute. Bitte warten Sie einen Moment.',
    ASSISTANT_SUPPORT_SESSION: 'Ora ist in Support-Sitzungen nicht verfügbar.',
    BATCH_FAILED:
        'Eindeutige Codes konnten nicht erzeugt werden. Versuchen Sie ein anderes Präfix.',
    BOOTSTRAP_COMPLETE: 'Die Plattform hat bereits einen Admin.',
    BOOTSTRAP_TOKEN_INVALID:
        'Dieser Link ist ungültig oder abgelaufen. Erstellen Sie mit `messora admin create` einen neuen.',
    CALLBACK_NOT_VERIFIED:
        'Der Hash dieses Callbacks stimmte nicht überein; er kann nicht verarbeitet werden.',
    CAMPAIGN_FINISHED: 'Eine beendete Kampagne kann nicht geändert werden.',
    CARD_CHECKOUT_FAILED:
        'PayTR hat die Zahlungsseite nicht geöffnet. Versuchen Sie es erneut oder zahlen Sie per Banküberweisung.',
    CARD_DELETE_FAILED:
        'PayTR hat die Karte nicht gelöscht. Versuchen Sie es später erneut.',
    CARD_PAYMENTS_DISABLED: 'Kartenzahlungen sind nicht verfügbar.',
    CARD_PAYMENT_NOT_PAID:
        'Nur eine bezahlte Kartenzahlung kann erstattet werden.',
    CARD_REFUND_FAILED: 'PayTR hat die Erstattung abgelehnt: {detail}',
    CREDITS_UNAVAILABLE: 'Ora-Credits sind nicht verfügbar.',
    DATA_REQUEST_DECIDED: 'Der Antrag wartet nicht mehr auf eine Entscheidung.',
    DATA_REQUEST_NOT_CANCELLABLE:
        'Der Antrag kann nicht mehr zurückgezogen werden.',
    DECLARATIONS_CHANGED:
        'Die Erklärungen haben sich geändert. Lesen Sie sie erneut.',
    DOMAIN_NOT_VERIFIED: 'Verifizieren Sie zuerst die Domain.',
    DOMAIN_REQUIRED:
        'Die Hauptadresse der ersten Firma kann nicht entfernt werden.',
    COMPANY_ACTIVE: 'Die Firma ist aktiv. Sperren Sie sie zuerst.',
    PURGE_REFUSED: 'Dies kann nicht endgültig gelöscht werden.',
    DELETION_NOT_DUE:
        'Der Workspace läuft wieder oder sein Löschdatum ist noch nicht erreicht.',
    PURGE_RUNNING: 'Eine endgültige Löschung läuft bereits.',
    DOMAIN_TAKEN: 'Diese Domain wird bereits verwendet.',
    EMAIL_CHANGE_INVALID:
        'Dieser Bestätigungslink ist ungültig oder abgelaufen.',
    EMAIL_NOT_VERIFIED:
        'Bestätigen Sie zuerst Ihre E-Mail-Adresse: Öffnen Sie den Link, den wir Ihnen gesendet haben, oder fordern Sie einen neuen an.',
    EXPORTS_UNAVAILABLE: 'Exporte sind nicht verfügbar.',
    EXPORT_NOT_READY:
        'Der Export ist nicht bereit oder sein Link ist abgelaufen.',
    EXPORT_TOO_LARGE:
        'Der Export ist für einen direkten Download zu groß; erstellen Sie ihn als Bericht.',
    FEEDBACK_LISTING_EXISTS: 'Ihre Firma steht bereits auf der Kundenliste.',
    FEEDBACK_NOT_PUBLISHED: 'Dieser Text wurde nie veröffentlicht.',
    FEEDBACK_OFF: 'Dieses Formular wird derzeit nicht angeboten.',
    FEEDBACK_PERMISSION_ENDED:
        'Die Erlaubnis wurde zurückgenommen; dieser Text darf nicht veröffentlicht werden.',
    FEEDBACK_SET_CHANGED:
        'Jemand anderes hat diese Texte inzwischen geändert. Laden Sie die Seite neu.',
    FEEDBACK_CONVERTED: 'Dieses Feedback ist bereits eine Support-Anfrage.',
    HANDOFF_INVALID:
        'Dieser Anmeldelink ist ungültig oder abgelaufen. Melden Sie sich erneut an.',
    META_API_ERROR: 'Meta hat die Anfrage abgelehnt: {detail}',
    MOBILE_PUSH_UNAVAILABLE:
        'Mobile Push-Benachrichtigungen können hier nicht konfiguriert werden.',
    NO_BASE_DOMAIN:
        'Workspace-Adressen sind nicht eingerichtet (TENANT_BASE_DOMAIN).',
    NO_SAVED_CARD: 'Es gibt keine gespeicherte Karte.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Bestätigen Sie zuerst Ihre Messora-E-Mail-Adresse (melden Sie sich mit Ihrem Passwort an) und verknüpfen Sie dann dieses Konto.',
    OAUTH_ALREADY_LINKED:
        'Ein Konto dieses Anbieters ist bereits verknüpft. Heben Sie die Verknüpfung zuerst auf.',
    OAUTH_EMAIL_UNVERIFIED:
        'Der Anbieter hat für dieses Konto keine bestätigte E-Mail-Adresse. Bestätigen Sie sie zuerst dort.',
    OAUTH_FAILED:
        'Der Anbieter hat die Anmeldung nicht bestätigt. Versuchen Sie es erneut.',
    OAUTH_IDENTITY_TAKEN:
        'Dieses Konto ist bereits mit einem anderen Messora-Konto verknüpft.',
    OAUTH_NONCE_INVALID:
        'Dieser Anmeldeversuch ist abgelaufen. Beginnen Sie erneut.',
    OAUTH_NO_ACCOUNT:
        'Für diese Adresse gibt es kein Messora-Konto. Melden Sie sich mit Ihrem Passwort an oder bitten Sie um eine Einladung.',
    APPLE_NOTIFICATION_INVALID:
        'Die Mitteilung von Apple konnte nicht überprüft werden.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple verbirgt Ihre E-Mail-Adresse. Messora kann daher das zugehörige Konto oder die Einladung nicht finden. Melden Sie sich mit der Adresse an, an die Ihre Einladung ging, und verknüpfen Sie Apple dann unter Konto → Sicherheit.',
    OAUTH_PROVIDER_DISABLED: 'Diese Anmeldemethode ist nicht verfügbar.',
    OAUTH_STATE_INVALID:
        'Dieser Anmeldeversuch ist abgelaufen oder wurde bereits verwendet. Beginnen Sie erneut.',
    LAST_DATE_PASSED:
        'Das letzte Datum der Kampagne liegt vor dem Zeitpunkt, an dem sie weiterginge. Ändern Sie zuerst den Plan für spätere Versuche.',
    OFFER_EXPIRED:
        'Das Angebot ist beendet. Wählen Sie ein laufendes Angebot oder erstellen Sie ein neues.',
    QUICK_REPLY_SHORTCUT_TAKEN:
        'Eine andere Schnellantwort nutzt dieses Kürzel bereits.',
    ONBOARDING_CODE_REQUIRED:
        'Der Code-Austausch ist fehlgeschlagen: Das Unternehmen muss sich in seinem Panel erneut mit Meta verbinden.',
    channel_disconnected:
        'Das WhatsApp-Konto ist getrennt. Verbinden Sie es zuerst wieder.',
    COEXISTENCE_DISABLED:
        'Das Verbinden einer Nummer, die in der WhatsApp-Business-App bleibt, ist in diesem Arbeitsbereich noch nicht verfügbar.',
    RECONNECT_OTHER_NUMBER:
        'Im Fenster von Meta wurde eine Nummer gewählt, die nicht zu diesem Konto gehört. Es wurde nichts geändert; versuchen Sie es erneut und wählen Sie die getrennte Nummer.',
    RECONNECT_OTHER_WABA:
        'Im Fenster von Meta wurde ein anderes WhatsApp-Business-Konto gewählt. Es wurde nichts geändert; versuchen Sie es erneut und wählen Sie dasselbe Konto. Das andere Konto fügen Sie mit „Mit Meta verbinden“ hinzu.',
    OUTSIDE_SERVICE_WINDOW:
        'Der Kunde hat dieser Nummer in den letzten 24 Stunden nicht geschrieben; nur genehmigte Vorlagen können gesendet werden.',
    PARTNERS_UNAVAILABLE: 'Genehmigungen sind nicht verfügbar.',
    PASSKEYS_UNAVAILABLE:
        'Passkeys sind unter dieser Adresse nicht verfügbar. Melden Sie sich mit Ihrem Passwort an.',
    PASSKEY_EXISTS: 'Dieser Passkey ist bereits registriert.',
    PASSKEY_INVALID:
        'Dieser Passkey konnte nicht verifiziert werden. Versuchen Sie es erneut oder melden Sie sich mit Ihrem Passwort an.',
    PASSKEY_LIMIT:
        'Sie haben das Passkey-Limit erreicht. Entfernen Sie zuerst einen.',
    PASSWORD_RESET_REQUIRED:
        'Wählen Sie über „Passwort vergessen“ ein neues Passwort, um fortzufahren.',
    PAYTR_UNAVAILABLE:
        'PayTR hat nicht geantwortet. Versuchen Sie es später erneut.',
    PLAN_EXISTS: 'Ein Tarif mit diesem Schlüssel existiert bereits.',
    TEMPLATE_EXISTS: 'Eine Vorlage mit diesem Namen existiert bereits.',
    TEMPLATE_NOT_EDITABLE:
        'Nur genehmigte, abgelehnte und pausierte Vorlagen können bearbeitet werden.',
    TEMPLATE_IN_CAMPAIGN:
        'Eine geplante, laufende oder pausierte Kampagne verwendet diese Vorlage.',
    TEMPLATE_EDIT_LIMIT:
        'Meta erlaubt bei einer genehmigten Vorlage eine Bearbeitung in 24 Stunden und 10 in 30 Tagen.',
    TEMPLATE_TAG_EXISTS: 'Ein anderer Vorlagen-Tag hat diesen Namen.',
    TOO_MANY_TAGS: 'Löschen Sie zuerst einige Vorlagen-Tags (höchstens 200).',
    PRICE_CHECK_CHANGED:
        'Dieser Preis hat sich geändert, seit Sie die Seite geöffnet haben. Sehen Sie ihn erneut an.',
    PRICE_HELD:
        'Dieser Preis ist ungewöhnlich und braucht eine eigene Bestätigung.',
    PLAN_REQUEST_CLOSED: 'Die Anfrage ist bereits geschlossen.',
    PROVIDER_EXISTS:
        'Messora hat bereits einen Schlüssel für diesen Anbieter; bearbeiten Sie stattdessen diesen.',
    REFERRAL_DECIDED:
        'Über diese Empfehlung wurde bereits entschieden; widerrufen Sie stattdessen eine zählende.',
    REFERRAL_NOT_IN_REVIEW:
        'Nur eine Empfehlung, die auf Prüfung wartet, kann genehmigt werden.',
    REFERRAL_NOT_QUALIFIED:
        'Nur eine zählende Empfehlung kann widerrufen werden.',
    REWARD_REVOKED: 'Diese Prämie wurde bereits widerrufen.',
    SEALER_UNAVAILABLE: 'Geheimnisse können nicht gespeichert werden.',
    STORAGE_UNAVAILABLE: 'Der Dateispeicher ist nicht verfügbar.',
    SUPPORT_ACCESS_UNAVAILABLE: 'Support-Zugriff ist nicht verfügbar.',
    SUPPORT_READ_ONLY: 'Diese Support-Sitzung ist schreibgeschützt.',
    SUPPORT_SESSION: 'Dies ist in einer Support-Sitzung nicht möglich.',
    SUPPORT_SESSION_NOT_ALLOWED:
        'Dies ist in einer Support-Sitzung nicht möglich.',
    SUPPORT_TICKET_MERGED:
        'Diese Support-Anfrage wurde mit einer anderen zusammengeführt; fahren Sie dort fort.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Eine Support-Anfrage kann bewertet werden, sobald sie gelöst oder geschlossen ist.',
    TENANT_NOT_ACTIVE: 'Das Unternehmen ist nicht aktiv.',
    TENANT_NOT_FOUND: 'Unter dieser Adresse gibt es keinen Messora-Workspace.',
    TENANT_NOT_SUSPENDED: 'Das Unternehmen ist nicht gesperrt.',
    TENANT_SUSPENDED: 'Dieser Workspace ist gesperrt.',
    PRIVACY_DECLARATION_CHANGED:
        'Die Datenschutzerklärung hat sich geändert; lesen Sie sie vor der Installation erneut.',
    ALREADY_INSTALLING:
        'Die Erweiterung wird gerade installiert; versuchen Sie es gleich noch einmal.',
    NOT_INSTALLED: 'Installieren Sie zuerst die Erweiterung.',
    CONNECTIONS_UNAVAILABLE:
        'Verbindungen sind in dieser Installation nicht verfügbar.',
    CONNECTION_EXISTS: 'Diese Adresse ist bereits verbunden.',
    SINGLE_CONNECTION:
        'Diese Erweiterung verbindet ein Konto; entfernen Sie zuerst die bestehende Verbindung.',
    STORE_NOT_CONNECTED:
        'Die Verbindung des Shops ist nicht aktiv. Prüfen Sie zuerst die Verbindung.',
    CONNECTION_PENDING:
        'Die Verbindung wartet auf die Freigabe beim anderen Dienst.',
    TOO_MANY_DRAFTS:
        'Löschen Sie zuerst einige Vorlagenentwürfe (höchstens 200).',
    UNEXPECTED_RESPONSE:
        'Der Server hat eine unerwartete Antwort gesendet. Versuchen Sie es erneut.',
    WEB_PUSH_DISABLED: 'Web-Push ist nicht verfügbar.',
    WEB_PUSH_UNAVAILABLE: 'Web-Push kann hier nicht konfiguriert werden.',
    EXTENSION_NOT_ACTIVE:
        'Diese Erweiterung ist in Ihrem Workspace nicht aktiv.',
    EXTENSION_NOT_OFFERED: 'Ihr Tarif bietet diese Erweiterung nicht an.',
    EXTENSION_REQUIRES:
        'Installieren Sie zuerst die Erweiterungen, die diese benötigt.',
    EXTENSION_NEEDS_PERIOD:
        'Bezahlen Sie zuerst den Tarif; Erweiterungen werden für einen bezahlten Zeitraum gekauft.',
    EXTENSION_NOT_PURCHASABLE:
        'Ihr Tarif verkauft diese Erweiterung nicht: Er enthält sie, bietet sie nicht an, oder sie ist kostenlos.',
    EXTENSION_TRIAL_USED:
        'Dieser Arbeitsbereich hat diese Erweiterung bereits getestet.',
    EXTENSION_NO_TRIAL: 'Diese Erweiterung hat keinen kostenlosen Test.',
    EXTENSION_NOT_PRICED:
        'Diese Erweiterung hat noch keinen Preis; fragen Sie Messora.',
    EXTENSION_OWNED:
        'Der Arbeitsbereich hat diese Erweiterung bereits, oder sie wartet auf die erste Tarif-Proforma.',
    EXTENSION_NOT_SUBSCRIBED:
        'Der Arbeitsbereich hat kein gekauftes Abonnement dieser Erweiterung.',
    EXTENSION_PURCHASE_REQUIRED:
        'Diese Erweiterung ist in Ihrem Tarif kostenpflichtig; kaufen Sie sie zuerst im Market.',
    EXTENSION_HAS_DEPENDENTS:
        'Andere installierte Erweiterungen benötigen diese; entfernen Sie sie zuerst.',
    REQUESTER_GONE:
        'Das anfragende Mitglied kann im Workspace nicht mehr handeln.',
    DEPARTMENT_LEAD_NOT_ALLOWED:
        'Abteilungsleitungen können das nicht ändern; Inhaber oder Admins schon.',
    DEPARTMENT_LAST_LEAD: 'Eine Abteilung behält mindestens eine Leitung.',
    DEPARTMENT_CODE_TAKEN:
        'Eine andere Abteilung verwendet diesen Code bereits.',
    DEPARTMENT_IS_DEFAULT:
        'Die Standardabteilung kann nicht archiviert werden; machen Sie zuerst eine andere zum Standard.',
    DEPARTMENT_HAS_OPEN_CONVERSATIONS:
        'Die Abteilung hat noch offene Gespräche; übergeben oder schließen Sie sie zuerst.',
    DEPARTMENT_ARCHIVED:
        'Diese Abteilung ist archiviert; stellen Sie sie zuerst wieder her.',
    DEPARTMENT_DEFAULT_REQUIRED:
        'Wählen Sie eine Standardabteilung, bevor Sie die Einrichtung abschließen.',
    CONVERSATION_READ_ONLY:
        'Sie können dieses Gespräch lesen, aber nicht bearbeiten: Es wurde an eine andere Abteilung übergeben.',
    ROUTING_NOT_PENDING: 'Das Gespräch wartet nicht mehr auf das Routing.',
    DEPARTMENTS_MODE_OFF:
        'Schließen Sie zuerst die Einrichtung der Abteilungen ab.',
    CONVERSATION_TAKEN: 'Jemand hat dieses Gespräch bereits übernommen.',
    DEPARTMENT_IN_USE:
        'Die Abteilung hatte bereits Gespräche oder Tickets; archivieren Sie sie stattdessen.',
    IYS_EXTENSION_REQUIRED:
        'Marketingvorlagen an türkische (+90) Nummern erfordern die İYS-Erweiterung oder eine erfasste Marketingeinwilligung. Installieren Sie İYS (kostenlos) oder senden Sie nur an Personen mit Einwilligung.',
    KNOWLEDGE_READING: 'Diese Quelle wird bereits gelesen.',
    IYS_REFUSED:
        'Laut İYS hat diese Nummer Marketingnachrichten abgelehnt (RET).',
    IYS_UNAVAILABLE:
        'İYS war nicht erreichbar, daher wurde die Marketingnachricht nicht gesendet. Versuchen Sie es gleich noch einmal.',
    IYS_NOT_CONFIGURED:
        'Wählen Sie zuerst Ihren İYS-Integrator und geben Sie dessen Zugangsdaten ein.',
    IYS_NOT_EXEMPT:
        'Dieses Unternehmen ist von der İYS-Pflicht nicht ausgenommen.',
    IYS_REPORT_STATE: 'Diese İYS-Meldung kann nicht mehr geändert werden.',
    AUTOMATION_CHANGED:
        'Diese Automatisierung wurde während Ihrer Bearbeitung von jemand anderem oder in einem anderen Tab geändert. Ihre Änderungen wurden nicht gespeichert; laden Sie die Seite neu und nehmen Sie sie erneut vor.',
    number_in_use:
        'Diese Nummer ist für eine andere ClickFix-Verbindung freigegeben.',
    CONNECT_REQUEST_EXPIRED:
        'Diese Verbindungsanfrage ist abgelaufen. Beginnen Sie in ClickFix erneut.',
    CONNECT_INVALID_CLIENT: 'Diese App ist bei Messora nicht registriert.',
    CONNECT_INVALID_REDIRECT_URI:
        'Die Rücksprungadresse ist nicht die registrierte. Es wurde nichts verbunden.',
    CONNECT_INVALID_REQUEST:
        'Die Verbindungsanfrage ist unvollständig. Beginnen Sie in ClickFix erneut.',
    CONNECT_CLIENT_NOT_ALLOWED:
        'Diese Test-App funktioniert nur in Messoras Test-Arbeitsbereichen.',
    CONNECTION_ENDPOINT_EXISTS:
        'Diese Verbindung hat bereits ihre Webhook-Endpunkte.',
    CONNECTION_NOT_ACTIVE: 'Die Verbindung ist noch nicht aktiv.',
    CONNECTION_NOT_ALLOWED: 'Das steht einer Verbindung nicht zur Verfügung.',
    NOT_A_CONNECTION: 'Dieser API-Schlüssel gehört zu keiner Verbindung.',
    AUTOMATIC_REPLIES_NOT_OWNED:
        'Messora sendet die automatischen Antworten dieser Nummer nicht. Das können Sie in den Einstellungen der ClickFix-Verbindung ändern.',
    AUTOMATIC_REPLIES_PAUSED:
        'Die automatischen Antworten dieser Unterhaltung sind angehalten.',
    NUMBER_NOT_CONNECTED:
        'Die Nummer der Unterhaltung ist nicht für ClickFix freigegeben.',
    SENDER_REQUIRED: 'Es fehlt die Angabe, wer die Nachricht geschrieben hat.',
    CONVERSATION_ADVANCED:
        'Inzwischen hat jemand anderes dem Kunden geschrieben. Ihre Nachricht wurde nicht gesendet.',
    ANSWER_WARNINGS:
        'Die Antwort enthält offenbar einen Preis, ein Datum oder persönliche Daten. Bitte prüfen und bestätigen.',
    ANSWER_WAITING:
        'Eine Antwort auf diese Frage wartet auf Freigabe. Darüber muss zuerst entschieden werden.',
    ANSWER_DECIDED: 'Über diese Antwort wurde bereits entschieden.',
    QUESTION_CLOSED:
        'Diese Frage ist geschlossen. Öffnen Sie sie zuerst wieder.',
    TEAM_QUESTION_CLOSED: 'Diese Frage ist bereits erledigt.',
    TEAM_QUESTION_CLAIMED: 'Jemand aus dem Team kümmert sich um diese Frage.',
    TEAM_QUESTION_NOT_CLAIMED: 'Übernehmen Sie zuerst die Frage.',
    TEAM_QUESTION_EXTENDED: 'Die Zeit wurde bereits einmal verlängert.',
    TEAM_QUESTION_NOT_ANSWERED: 'Beantworten Sie zuerst die Frage.',
    CUSTOMER_WROTE_AGAIN:
        'Der Kunde hat inzwischen noch einmal geschrieben. Es wurde nichts gesendet.',
    CONVERSATION_CLOSED: 'Die Unterhaltung ist geschlossen.',
    ANSWER_REVIEWS_UNAVAILABLE:
        'Die Bewertung von Antworten ist noch nicht verfügbar.',
    ANSWER_REVIEWS_REGION: 'In Ihrer Region muss Messora dies zuerst erlauben.',
    ANSWER_REVIEW_OBJECTED: 'Sie haben dieser Bewertung bereits widersprochen.',
    ANSWER_REVIEW_DECIDED: 'Über diesen Einwand wurde bereits entschieden.',
    ANSWER_REVIEW_OWN: 'Über Ihre eigene Bewertung entscheidet jemand anderes.',
    ROUTINE_NOT_ALLOWED: 'Ihre Rolle erlaubt das nicht.',
    ROUTINE_EXISTS:
        'Das gibt es bereits. Ändern Sie es, statt noch eines hinzuzufügen.',
    ROUTINES_FULL: 'Sie haben zehn Aufgaben. Löschen Sie zuerst eine.',
    ROUTINE_RUNNING: 'Das läuft bereits.',
    MEMORY_OFF:
        'Das Gedächtnis ist aus. Sie können es in den Ora-Einstellungen einschalten.',
    MEMORY_FULL: 'Fünfzig Dinge sind gemerkt. Löschen Sie zuerst eines.',
    MEMORY_SENSITIVE:
        'Das wird nicht gemerkt: Kundendaten, Passwörter, Nummern und Adressen einer Person, Gesundheits- und andere sensible Daten werden nicht gespeichert.',
    SUGGESTION_DECIDED: 'Über diesen Vorschlag wurde bereits entschieden.',
    AI_PROFILE_CHANGED:
        'Die Anweisungen des Ora-Profils wurden inzwischen geändert. Sehen Sie sich den Vorschlag noch einmal an.',
    COLLEAGUE_TAKES_NO_QUESTIONS:
        'Diese Person nimmt keine Fragen über Ora an.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'Diese Person darf den Kunden nicht sehen. Nur Ihre Frage kann an sie gehen.',
    COLLEAGUE_QUESTIONS_FULL:
        'Es warten zu viele Ihrer Fragen. Nehmen Sie zuerst eine zurück.',
    COLLEAGUE_QUESTION_CLOSED:
        'Diese Frage wartet nicht mehr auf eine Antwort.',
    COLLEAGUE_NOBODY_NAMED: 'Es wurde niemand anderes genannt.',
    NOT_THE_MEMBERS_WORDS:
        'Eine Frage an das Team geht nur in Ihren eigenen Worten raus.',
};
export default errors;

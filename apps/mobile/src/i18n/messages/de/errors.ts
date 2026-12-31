import type { Messages } from '../en';

const errors: Messages['errors'] = {
    IYS_EXTENSION_REQUIRED:
        'Marketingvorlagen an türkische (+90) Nummern erfordern die İYS-Erweiterung oder eine erfasste Einwilligung.',
    IYS_REFUSED: 'Laut İYS hat diese Nummer Marketingnachrichten abgelehnt.',
    IYS_UNAVAILABLE:
        'İYS war nicht erreichbar. Versuchen Sie es gleich noch einmal.',
    generic: 'Etwas ist schiefgelaufen. Versuchen Sie es erneut.',
    secureStorage:
        'Messora konnte Ihre Anmeldung auf diesem Gerät nicht speichern. Entsperren Sie es und versuchen Sie es erneut.',
    network:
        'Keine Verbindung. Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.',
    INVALID_CREDENTIALS: 'E-Mail-Adresse oder Passwort ist nicht korrekt.',
    ACCOUNT_LOCKED:
        'Zu viele Versuche. Ihr Konto ist vorübergehend gesperrt; versuchen Sie es später erneut.',
    RATE_LIMITED:
        'Zu viele Anfragen. Warten Sie kurz und versuchen Sie es erneut.',
    ACCOUNT_DELETION_OPEN: 'Ihr Konto ist bereits zur Löschung vorgemerkt.',
    PLATFORM_ADMIN:
        'Plattform-Administratoren können ihr eigenes Konto nicht löschen. Entfernen Sie zuerst den Administratorzugang.',
    MEMBER_UNAVAILABLE:
        'Das gewählte Mitglied kann nicht mehr Inhaber werden. Laden Sie die Seite neu und wählen Sie erneut.',
    ACCOUNT_DISABLED: 'Ihr Zugang zu diesem Workspace wurde deaktiviert.',
    TENANT_SUSPENDED: 'Dieser Workspace ist gesperrt.',
    MFA_INVALID:
        'Dieser Code hat nicht funktioniert. Prüfen Sie ihn und versuchen Sie es erneut.',
    MFA_EXPIRED: 'Die Anmeldung hat zu lange gedauert. Beginnen Sie neu.',
    MFA_SETUP_REQUIRED:
        'Ihre Rolle erfordert Zwei-Faktor-Authentifizierung. Richten Sie sie zuerst im Web-Panel ein und melden Sie sich dann hier an.',
    EMAIL_NOT_VERIFIED:
        'Bestätigen Sie zuerst Ihre E-Mail-Adresse (siehe die Nachricht, die wir Ihnen gesendet haben).',
    PASSWORD_RESET_REQUIRED:
        'Ihr Passwort muss geändert werden. Setzen Sie es im Web-Panel zurück und melden Sie sich dann an.',
    OAUTH_NO_ACCOUNT:
        'Kein Messora-Konto verwendet diese Adresse. Bitten Sie Ihren Workspace um eine Einladung.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple verbirgt Ihre E-Mail-Adresse. Messora kann Ihr Konto daher nicht finden. Melden Sie sich mit der Adresse an, an die Ihre Einladung ging, und verknüpfen Sie Apple dann im Web-Panel unter Konto → Sicherheit.',
    OAUTH_EMAIL_UNVERIFIED:
        'Diese E-Mail-Adresse ist beim Anbieter nicht bestätigt.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Bestätigen Sie zuerst Ihre Messora-E-Mail-Adresse.',
    OAUTH_NONCE_INVALID:
        'Dieser Anmeldeversuch ist abgelaufen. Beginnen Sie neu.',
    REFRESH_INVALID: 'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.',
    SESSION_INVALID: 'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.',
    FORBIDDEN: 'Ihre Rolle erlaubt das nicht.',
    INSUFFICIENT_ROLE: 'Ihre Rolle erlaubt das nicht.',
    MOBILE_NOT_AVAILABLE: 'Das ist in der App noch nicht verfügbar.',
    NOT_FOUND: 'Das existiert nicht mehr.',
    CONTACT_EXISTS: 'Ein Kontakt mit dieser Telefonnummer existiert bereits.',
    CONTACT_IN_TRASH:
        'Diese Telefonnummer gehört einem gelöschten Kontakt. Stellen Sie ihn zuerst aus dem Papierkorb wieder her oder löschen Sie ihn endgültig.',
    AUTO_REPLIES_OFF:
        'Die Erkennung automatischer Antworten ist für diese Nummer aus.',
    NOT_AN_AUTO_REPLY:
        'Diese Nachricht kann keine automatische Antwort sein: Antworten auf Schaltflächen und Listen, Reaktionen, Medien, Zitate und Abmeldungen sind es nie.',
    NOT_WAITING: 'In dieser Unterhaltung wartet niemand auf eine Antwort.',
    channel_disconnected:
        'Das WhatsApp-Konto ist getrennt. Verbinden Sie es zuerst wieder.',
    CONTACT_OPTED_OUT:
        'Dieser Kontakt hat sich von Nachrichten abgemeldet. Er muss Ihnen zuerst schreiben.',
    CONTACT_NOT_REACHABLE:
        'Diese Person verbirgt ihre Telefonnummer und ist von dieser WhatsApp-Nummer aus noch nicht erreichbar. Warten Sie, bis sie an diese Nummer schreibt, oder senden Sie von der Nummer, an die sie geschrieben hat.',
    TEMPLATE_NOT_EDITABLE:
        'Nur genehmigte, abgelehnte und pausierte Vorlagen können bearbeitet werden.',
    TEMPLATE_IN_CAMPAIGN:
        'Eine geplante, laufende oder pausierte Kampagne verwendet diese Vorlage.',
    TEMPLATE_EDIT_LIMIT:
        'Meta erlaubt bei einer genehmigten Vorlage eine Bearbeitung in 24 Stunden und 10 in 30 Tagen. Versuchen Sie es später erneut.',
    TEMPLATE_TAG_EXISTS: 'Es gibt bereits einen Tag mit diesem Namen.',
    TOO_MANY_TAGS:
        'Es gibt zu viele Tags. Löschen Sie einen, den Sie nicht mehr brauchen.',
    TEMPLATE_NEEDS_PHONE:
        'Vorlagen mit Einmalcodes können nur an eine Telefonnummer gesendet werden, und diese Person verbirgt ihre. Verwenden Sie eine andere Art von Vorlage.',
    INVALID_TRANSITION:
        'Das hat sich inzwischen geändert. Aktualisieren Sie und versuchen Sie es erneut.',
    NO_PHONE_NUMBER: 'Verbinden Sie zuerst im Web-Panel eine WhatsApp-Nummer.',
    META_UNREACHABLE:
        'WhatsApp antwortet gerade nicht. Versuchen Sie es gleich erneut.',
    AI_CREDITS_EXHAUSTED: 'Die KI-Credits für diesen Monat sind aufgebraucht.',
    AI_DISABLED:
        'Die KI ist für das Unternehmen deaktiviert. Aktivieren Sie sie unter Einstellungen → KI.',
    AI_RATE_LIMITED:
        'Der KI-Anbieter begrenzt gerade die Anfragen. Versuchen Sie es gleich erneut.',
    ASSISTANT_NOT_PENDING: 'Über diese Aktion wurde bereits entschieden.',
    CAMPAIGN_ACTIVE: 'Die Kampagne läuft. Pausieren Sie sie zuerst.',
    CAMPAIGN_FINISHED:
        'Eine abgeschlossene Kampagne kann nicht geändert werden.',
    CAMPAIGN_APPROVED:
        'Die Kampagne wurde bereits geplant oder gestartet. Zum Ändern ist das Recht nötig, Kampagnen zu starten.',
    CAMPAIGN_CHANGED:
        'Jemand anderes hat diese Kampagne geändert, während Sie sie ansahen. Laden Sie die Seite neu und prüfen Sie sie noch einmal; es wurde nichts gesendet.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta hat die Kategorie der Vorlage geändert. Prüfen Sie die neue Kategorie und die geschätzten Kosten und bestätigen Sie erneut; es wurde nichts gesendet.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Die Kategorie der Vorlage kann gerade nicht bei Meta abgefragt werden, daher wurde der Versand nicht gestartet. Versuchen Sie es gleich noch einmal.',
    CAMPAIGN_STARTED: 'Die Kampagne hat bereits begonnen.',
    EXPORTS_UNAVAILABLE: 'Exporte sind nicht verfügbar.',
    EXPORT_NOT_READY:
        'Der Export ist nicht bereit oder sein Link ist abgelaufen.',
    EXPORT_TOO_LARGE:
        'Der Export ist zu groß für einen direkten Download; erstellen Sie ihn als Bericht.',
    LAST_DATE_PASSED:
        'Das letzte Datum der Kampagne liegt vor dem Zeitpunkt, an dem sie weiterginge. Ändern Sie zuerst den Plan für spätere Versuche.',
    OFFER_EXPIRED:
        'Das Angebot ist beendet. Wählen Sie ein laufendes Angebot oder erstellen Sie ein neues.',
    ACCOUNT_EXISTS: 'Dieses WhatsApp-Konto ist bereits verbunden.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Dieses Konto hat noch Kampagnen. Löschen oder verschieben Sie diese zuerst.',
    ACCOUNT_HAS_MESSAGES:
        'Dieses Konto hat einen Nachrichtenverlauf und kann nicht entfernt werden.',
    NUMBER_OWNED_ELSEWHERE: 'Diese Nummer gehört zu einem anderen Konto.',
    PLATFORM_WRITE_DENIED:
        'Nur der Plattform-Admin kann die Tech-Provider-Einstellungen von Messora ändern.',
    TOO_MANY_DRAFTS:
        'Löschen Sie zuerst einige Vorlagenentwürfe (höchstens 200).',
    GROUP_EXISTS: 'Eine Gruppe mit diesem Namen existiert bereits.',
    IMPORT_FINISHED: 'Dieser Import ist bereits abgeschlossen.',
    IMPORT_STARTED: 'Dieser Import hat bereits begonnen.',
    SEGMENT_EXISTS: 'Ein Segment mit diesem Namen existiert bereits.',
    TAG_EXISTS: 'Ein Tag mit diesem Namen existiert bereits.',
    DRAFT_DECIDED: 'Über diesen Entwurf wurde bereits entschieden.',
    MEDIA_NOT_STORED: 'Diese Datei ist nicht mehr gespeichert.',
    EMAIL_TAKEN:
        'Ein Konto mit dieser E-Mail existiert bereits. Melden Sie sich stattdessen an.',
    EMAIL_ALREADY_VERIFIED: 'Diese E-Mail-Adresse ist bereits bestätigt.',
    EMAIL_NOT_CONFIGURED: 'E-Mail ist nicht eingerichtet.',
    INVITATION_EXISTS: 'Diese Person hat bereits eine offene Einladung.',
    LAST_OWNER: 'Der Workspace braucht mindestens einen Inhaber.',
    MFA_ALREADY_ENABLED: 'Die Zwei-Faktor-Authentifizierung ist bereits aktiv.',
    MFA_NOT_ENABLED: 'Die Zwei-Faktor-Authentifizierung ist nicht aktiv.',
    MFA_NOT_STARTED:
        'Starten Sie zuerst die Einrichtung der Zwei-Faktor-Authentifizierung.',
    MFA_REQUIRED_BY_POLICY:
        'Ihre Rolle erfordert Zwei-Faktor-Authentifizierung.',
    OAUTH_ALREADY_LINKED:
        'Ein Konto dieses Anbieters ist bereits verknüpft. Trennen Sie es zuerst.',
    OAUTH_IDENTITY_TAKEN:
        'Dieses Konto ist bereits mit einem anderen Messora-Konto verknüpft.',
    PASSKEY_EXISTS: 'Dieser Passkey ist bereits registriert.',
    PASSKEY_LIMIT:
        'Sie haben die maximale Anzahl an Passkeys erreicht. Entfernen Sie zuerst einen.',
    SCOPE_NOT_ALLOWED: 'Dieser API-Schlüssel-Bereich ist nicht erlaubt.',
    SELF_MODIFICATION:
        'Sie können Ihre eigene Rolle oder Ihren Status nicht ändern.',
    USER_EXISTS: 'Ein Benutzer mit dieser E-Mail-Adresse existiert bereits.',
    MAIL_UNAVAILABLE: 'E-Mail-Einstellungen sind nicht verfügbar.',
    STORAGE_UNAVAILABLE: 'Der Dateispeicher ist nicht verfügbar.',
    SUPPORT_TICKET_MERGED:
        'Diese Anfrage wurde mit einer anderen zusammengeführt; machen Sie dort weiter.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Eine Anfrage kann bewertet werden, sobald sie gelöst oder geschlossen ist.',
    DELIVERY_IN_PROGRESS:
        'Eine Zustellung läuft. Versuchen Sie es gleich erneut.',
    ASSET_IN_USE:
        'Diese Datei wird noch von Kampagnen, Automatisierungen oder Angeboten verwendet.',
    VALIDATION_FAILED: 'Prüfen Sie die markierten Felder.',
    /** Other validation errors and conflicts: the API's own English text. */
    rejected: '{message}',
    conflict: '{message}',
    contactLimit:
        'Ihr Workspace hat sein Kontaktlimit erreicht ({used} von {limit}). Bitten Sie einen Workspace-Inhaber, Platz zu schaffen, bevor Sie neue Personen hinzufügen.',
    contactLimitShort: 'Der Workspace hat sein Kontaktlimit erreicht.',
    planLimit: 'Ihr Workspace hat ein Limit seines Tarifs erreicht.',
    featureLocked: 'Das ist nicht im Tarif Ihres Workspace enthalten.',
    EXTENSION_NOT_ACTIVE:
        'Diese Erweiterung ist in Ihrem Workspace nicht aktiv.',
    EXTENSION_NOT_OFFERED:
        'Diese Erweiterung ist nicht im Tarif Ihres Workspace enthalten.',
    EXTENSION_REQUIRES:
        'Installieren Sie zuerst die Erweiterungen, die diese benötigt.',
    EXTENSION_PURCHASE_REQUIRED:
        'Diese Erweiterung ist nicht im Tarif Ihres Workspace enthalten.',
    EXTENSION_HAS_DEPENDENTS:
        'Andere installierte Erweiterungen benötigen diese; entfernen Sie sie zuerst.',
    extensionNotInstalled:
        'Diese Erweiterung ist nicht installiert. Ein Admin kann sie im Market des Webpanels installieren.',
    extensionNotEntitled:
        'Diese Erweiterung ist nicht im Tarif Ihres Workspace enthalten.',
    extensionPaused:
        'Diese Erweiterung ist pausiert. Ein Admin kann sie im Webpanel fortsetzen.',
    extensionRequiresInactive:
        'Diese Erweiterung benötigt eine andere Erweiterung, die nicht aktiv ist.',
    ANSWER_WARNINGS:
        'Die Antwort enthält offenbar einen Preis, ein Datum oder persönliche Daten. Bitte prüfen und bestätigen.',
    ANSWER_WAITING:
        'Eine Antwort auf diese Frage wartet auf Freigabe. Darüber muss zuerst entschieden werden.',
    ANSWER_DECIDED: 'Über diese Antwort wurde bereits entschieden.',
    QUESTION_CLOSED:
        'Diese Frage ist geschlossen. Öffnen Sie sie zuerst wieder.',
    CONVERSATION_READ_ONLY:
        'Sie können dieses Gespräch lesen, aber nicht bearbeiten: Es wurde an eine andere Abteilung übergeben.',
    DEPARTMENTS_MODE_OFF:
        'Schließen Sie zuerst die Einrichtung der Abteilungen ab.',
    CONVERSATION_TAKEN: 'Jemand hat dieses Gespräch bereits übernommen.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Melden Sie sich zuerst mit Ihrem Passwort an, um die Zwei-Faktor-Anmeldung neu einzurichten.',
    EMAIL_CODE_INVALID:
        'Der Code ist falsch. Geben Sie den neuesten Code aus der E-Mail ein.',
    EMAIL_CODE_EXPIRED: 'Der Code ist abgelaufen. Fordern Sie einen neuen an.',
    EMAIL_SIGN_IN_EXPIRED:
        'Der Anmeldeversuch ist beendet. Melden Sie sich erneut an.',
    EMAIL_CODE_COOLDOWN:
        'Wir haben gerade einen Code gesendet. Warten Sie kurz, bevor Sie einen neuen anfordern.',
    EMAIL_CODE_LIMIT:
        'Es wurden zu viele Codes angefordert. Versuchen Sie es später erneut oder melden Sie sich anders an.',
    PASSKEYS_UNAVAILABLE:
        'Passkeys sind unter dieser Adresse nicht verfügbar. Melden Sie sich mit Ihrem Passwort an.',
    PASSKEY_INVALID:
        'Dieser Passkey konnte nicht verifiziert werden. Versuchen Sie es erneut oder melden Sie sich mit Ihrem Passwort an.',
    REAUTH_REQUIRED: 'Bestätigen Sie Ihr Passwort, um fortzufahren.',
    passkey: {
        none: 'Auf diesem Telefon gibt es keinen Passkey für Messora. Melden Sie sich mit Ihrem Passwort an und fügen Sie unter Einstellungen › Sicherheit einen hinzu.',
        exists: 'Dieser Passkey ist bereits registriert.',
        unsupported:
            'Dieses Telefon kann derzeit keine Passkeys speichern. Aktivieren Sie die Bildschirmsperre und einen Passwortmanager und versuchen Sie es erneut.',
        failed: 'Der Passkey konnte nicht verwendet werden. Versuchen Sie es erneut oder melden Sie sich mit Ihrem Passwort an.',
    },
    LABEL_LIMIT: 'Ein Arbeitsbereich hat höchstens 500 Kampagnenlabels.',
    LABEL_EXISTS: 'Ein anderes Label trägt bereits diesen Namen.',
    COMPARE_TOO_SLOW:
        'Dieser Vergleich dauert zu lange. Versuchen Sie es gleich noch einmal oder wählen Sie weniger Kampagnen oder einen kürzeren Zeitraum.',
    COMPARE_TOO_LARGE:
        'Mehr als 500 Kampagnen tragen diese Labels. Wählen Sie einen kürzeren Zeitraum.',
    COMPARE_EMPTY: 'Keine der gewählten Kampagnen hat begonnen.',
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
    ANSWER_REVIEWS_REGION:
        'In Ihrer Region muss Messora dies zuerst für Ihr Unternehmen erlauben.',
    ANSWER_REVIEW_OBJECTED: 'Sie haben dieser Bewertung bereits widersprochen.',
    ANSWER_REVIEW_DECIDED: 'Über diesen Einwand wurde bereits entschieden.',
    ANSWER_REVIEW_OWN: 'Über Ihre eigene Bewertung entscheidet jemand anderes.',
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
    ROUTINE_NOT_ALLOWED: 'Ihre Rolle erlaubt das nicht.',
    ROUTINE_EXISTS:
        'Das gibt es schon. Ändern Sie es, statt ein weiteres hinzuzufügen.',
    ROUTINES_FULL:
        'Es sind höchstens zehn Aufgaben möglich. Löschen Sie zuerst eine.',
    ROUTINE_RUNNING: 'Das läuft bereits.',
    MEMORY_OFF:
        'Das Gedächtnis ist aus. Sie können es in den Einstellungen von Ora einschalten.',
    MEMORY_FULL:
        'Höchstens fünfzig Vorlieben werden gemerkt. Löschen Sie zuerst eine.',
    MEMORY_SENSITIVE:
        'Das wird nicht gemerkt: Kundendaten, Passwörter, persönliche Nummern und sensible Daten wie Gesundheit gehören nicht ins Gedächtnis.',
    SUGGESTION_DECIDED: 'Über diesen Vorschlag wurde bereits entschieden.',
    AI_PROFILE_CHANGED:
        'Der Text des KI-Profils wurde inzwischen geändert. Sehen Sie sich den Vorschlag noch einmal an.',
};
export default errors;

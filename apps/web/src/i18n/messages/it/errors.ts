import type { Messages } from '../en';

/** Messages for API error codes. */
const errors: Messages['errors'] = {
    ENTRY_NOT_RETRYABLE: 'Questa voce non può essere ritentata.',
    WORKSPACE_ADDRESS_MISSING:
        'Lo spazio di lavoro non ha un indirizzo; impossibile collegare.',
    ACCOUNT_DELETION_OPEN: 'L’eliminazione del Suo account è già programmata.',
    LAST_PLATFORM_ADMIN:
        'La piattaforma deve avere almeno un amministratore attivo.',
    PLATFORM_ADMIN:
        'Gli amministratori della piattaforma non possono eliminare il proprio account. Rimuova prima l’accesso da amministratore.',
    MEMBER_UNAVAILABLE:
        'Il membro scelto non può più diventare proprietario. Ricarichi la pagina e scelga di nuovo.',
    ACCOUNT_DISABLED: 'Questo account è disattivato.',
    ACCOUNT_EXISTS: 'Questo account WhatsApp è già collegato.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Questo account ha ancora delle campagne. Le elimini o le sposti prima.',
    ACCOUNT_HAS_MESSAGES:
        'Questo account ha una cronologia dei messaggi e non può essere rimosso.',
    ACCOUNT_LOCKED: 'Troppi tentativi non riusciti. Riprovi più tardi.',
    API_KEY_INVALID: 'La chiave API non è valida.',
    CAMPAIGN_ACTIVE: 'La campagna è in corso. La metta prima in pausa.',
    CAMPAIGN_APPROVED:
        'La campagna è già programmata o avviata. Per modificarla serve il permesso di avviare campagne.',
    CAMPAIGN_CHANGED:
        'Qualcun altro ha modificato questa campagna mentre la stava guardando. Ricarichi la pagina e la controlli di nuovo; non è stato inviato nulla.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta ha cambiato la categoria del modello. Controlla la nuova categoria e il costo stimato e conferma di nuovo; non è stato inviato nulla.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Al momento non è possibile chiedere a Meta la categoria del modello, quindi l’invio non è partito. Riprova tra poco.',
    CAMPAIGN_STARTED: 'La campagna è già iniziata.',
    CAPTCHA_FAILED: 'Impossibile verificare che Lei sia una persona. Riprovi.',
    CHANNEL_FORBIDDEN: 'Non può usare questo canale.',
    CONFLICT:
        'Questa operazione è in conflitto con lo stato attuale. Ricarichi e riprovi.',
    CONTACT_EXISTS: 'Esiste già un contatto con questo numero di telefono.',
    CONTACT_IN_TRASH:
        'Questo numero appartiene a un contatto eliminato. Prima lo ripristini dal cestino o lo elimini definitivamente.',
    AUTO_REPLIES_OFF:
        'Il riconoscimento delle risposte automatiche è disattivato per questo numero.',
    NOT_AN_AUTO_REPLY:
        'Questo messaggio non può essere una risposta automatica: risposte a pulsanti ed elenchi, reazioni, media, citazioni e disiscrizioni non lo sono mai.',
    AUTO_REPLIES_NOT_APPLIED:
        'Le risposte automatiche contano come risposte alle campagne. Attiva prima l’effetto.',
    NOT_WAITING: 'In questa conversazione nessuno attende una risposta.',
    CONTACT_NOT_REACHABLE:
        'Questa persona nasconde il numero di telefono e non è ancora raggiungibile da questo numero WhatsApp. Attenda che scriva a questo numero, oppure invii dal numero a cui ha scritto.',
    CREDIT_EXPIRY_REQUIRED: 'I crediti richiedono una data di scadenza futura.',
    DATA_REQUEST_OPEN: 'Ha già una richiesta di dati aperta di questo tipo.',
    DELIVERY_IN_PROGRESS: 'È in corso una consegna. Riprovi tra poco.',
    EMAIL_NOT_CONFIGURED: 'L’e-mail non è configurata.',
    FORBIDDEN: 'Non ha l’autorizzazione per eseguire questa operazione.',
    GROUP_EXISTS: 'Esiste già un gruppo con questo nome.',
    IDEMPOTENCY_IN_PROGRESS: 'La stessa richiesta è ancora in elaborazione.',
    IDEMPOTENCY_KEY_REUSED:
        'Questa richiesta è già stata inviata con un contenuto diverso.',
    IMPORT_FINISHED: 'Questa importazione è già terminata.',
    IMPORT_STARTED: 'Questa importazione è già iniziata.',
    INSUFFICIENT_CREDITS: 'Il cliente non ha crediti sufficienti.',
    INSUFFICIENT_ROLE: 'Il Suo ruolo non lo consente.',
    INTERNAL_ERROR: 'Si è verificato un errore sul server. Riprovi.',
    INVALID_CREDENTIALS: 'L’indirizzo e-mail o la password non sono corretti.',
    INVALID_TRANSITION: 'Questa azione non è possibile nello stato attuale.',
    INVITATION_EXISTS: 'Questa persona ha già un invito in sospeso.',
    INVITATION_INVALID: 'Questo invito non è valido o è scaduto.',
    LAST_OWNER: 'Lo spazio di lavoro deve avere almeno un proprietario.',
    MAIL_UNAVAILABLE: 'Le impostazioni e-mail non sono disponibili.',
    MEDIA_NOT_STORED: 'Questo file non è più archiviato.',
    META_DRY_RUN:
        'Le richieste a Meta sono disattivate su questo server (dry run).',
    META_UNREACHABLE: 'Impossibile raggiungere Meta. Riprovi.',
    METHOD_NOT_ALLOWED: 'Questa azione non è supportata.',
    MFA_ALREADY_ENABLED: 'L’autenticazione a due fattori è già attiva.',
    EMAIL_CODE_INVALID:
        'Il codice non è corretto. Inserisca l’ultimo codice ricevuto per e-mail.',
    EMAIL_CODE_EXPIRED: 'Il codice è scaduto. Ne richieda uno nuovo.',
    EMAIL_SIGN_IN_EXPIRED:
        'Il tentativo di accesso è terminato. Acceda di nuovo.',
    EMAIL_CODE_COOLDOWN:
        'Abbiamo appena inviato un codice. Attenda un momento prima di richiederne un altro.',
    EMAIL_CODE_LIMIT:
        'Sono stati richiesti troppi codici. Riprovi più tardi o acceda in un altro modo.',
    SIGN_IN_TO_CONTINUE:
        'È entrato nello spazio di lavoro. Acceda per continuare.',
    UPDATE_REQUIRED: 'Aggiorni l’app per accedere su questo dispositivo.',
    MFA_EXPIRED: 'Il passaggio di accesso è scaduto. Acceda di nuovo.',
    MFA_INVALID: 'Il codice è errato o è scaduto.',
    MFA_NOT_ENABLED: 'L’autenticazione a due fattori non è attiva.',
    MFA_NOT_STARTED: 'Avvii prima la configurazione a due fattori.',
    MFA_REQUIRED_BY_POLICY:
        'Il Suo ruolo richiede l’autenticazione a due fattori.',
    MFA_SETUP_REQUIRED:
        'Configuri l’autenticazione a due fattori per continuare.',
    ASSET_IN_USE:
        'Questo file è ancora usato da campagne, automazioni o offerte.',
    LIBRARY_ASSET_DELETED:
        'Il file della libreria di questo messaggio è stato eliminato.',
    NOT_FOUND: 'Non trovato. Potrebbe essere stato eliminato.',
    NO_PHONE_NUMBER: 'Colleghi prima un numero WhatsApp.',
    NUMBER_OWNED_ELSEWHERE: 'Questo numero appartiene a un altro account.',
    OWNER_ONLY: 'Solo il proprietario può eseguire questa operazione.',
    PAYLOAD_TOO_LARGE: 'Il file o la richiesta è troppo grande.',
    SOURCE_MAP_TOO_LARGE: 'La source map è troppo grande (al massimo 64 MB).',
    PARTNER_APPLICATION_DECIDED:
        'Questa candidatura è già stata valutata. Ricarichi la pagina.',
    PARTNER_CUSTOMER_SUSPENDED:
        'Questo cliente è sospeso e non può inviare messaggi.',
    PARTNER_DAILY_LIMIT:
        'Questo cliente ha raggiunto il limite giornaliero di messaggi. Riprovi domani.',
    PARTNER_NOT_ENABLED:
        'Il programma fornitori non è attivo per questo spazio di lavoro.',
    PARTNER_RESERVATION_SETTLED:
        'Questi crediti sono già stati addebitati o rimborsati.',
    PLATFORM_ADMIN_ACCOUNT_DISABLED:
        'Questo account è disattivato. Lo riattivi prima.',
    PLATFORM_ADMIN_EXISTS:
        'Questo account è già amministratore della piattaforma.',
    PLATFORM_ADMIN_NO_ACCOUNT:
        'Nessun account usa questo indirizzo. La persona si registra prima, poi la aggiunge qui.',
    CONTACT_OPTED_OUT:
        'Questa persona non vuole più ricevere questo tipo di messaggi; l’invio non è possibile.',
    MARKETING_STOPPED:
        'Il cliente ha interrotto i Suoi messaggi di marketing su WhatsApp.',
    CONTACT_UNDELIVERABLE:
        'Meta non è riuscita a consegnare a questo numero. Non viene inviato nulla finché il cliente non scrive di nuovo.',
    OPT_OUT_REQUESTED:
        'Il cliente ha chiesto di non ricevere più messaggi. Confermi o annulli prima la richiesta.',
    CONSENT_UNKNOWN:
        'Il consenso al marketing di questo contatto è sconosciuto. Il marketing va solo a chi ha un consenso registrato, a meno che il consenso sconosciuto non sia incluso di proposito e le impostazioni lo consentano.',
    CAMPAIGN_TEST_LIMIT:
        'Può inviare al massimo 20 messaggi di prova all’ora. Riprovi più tardi.',
    BLOCKED_BY_CONSENT: 'Il consenso del contatto non permette questo invio.',
    RATE_LIMITED: 'Troppe richieste. Attenda un momento e riprovi.',
    RECIPIENT_OPTED_OUT:
        'Il destinatario si è disiscritto dai messaggi di questo cliente.',
    REAUTH_REQUIRED: 'Confermi la password per continuare.',
    RESET_TOKEN_INVALID:
        'Questo link di reimpostazione non è valido o è scaduto.',
    SCOPE_NOT_ALLOWED: 'Questo ambito della chiave API non è consentito.',
    SEGMENT_EXISTS: 'Esiste già un segmento con questo nome.',
    SELF_MODIFICATION: 'Non può modificare il proprio ruolo o stato.',
    SERVICE_UNAVAILABLE: 'Il servizio è temporaneamente non disponibile.',
    SESSION_INVALID: 'La sessione è terminata. Acceda di nuovo.',
    SETTING_MANAGED_BY_ENV:
        'Questa impostazione è gestita da una variabile d’ambiente.',
    SETUP_COMPLETE: 'La configurazione è già completata.',
    SETUP_TOKEN_INVALID: 'Il token di configurazione non è valido o è scaduto.',
    SMTP_MANAGED_BY_ENV: 'L’e-mail è configurata tramite variabili d’ambiente.',
    LABEL_LIMIT:
        'Uno spazio di lavoro ha al massimo 500 etichette per le campagne.',
    LABEL_EXISTS: 'Un’altra etichetta ha già questo nome.',
    COMPARE_TOO_SLOW:
        'Questo confronto richiede troppo tempo. Riprova tra un momento oppure scegli meno campagne o un periodo più breve.',
    COMPARE_TOO_LARGE:
        'Più di 500 campagne hanno queste etichette. Scelga un periodo più breve.',
    COMPARE_EMPTY: 'Nessuna delle campagne scelte è ancora iniziata.',
    TAG_EXISTS: 'Esiste già un tag con questo nome.',
    UNAUTHORIZED: 'Acceda per continuare.',
    USER_EXISTS: 'Esiste già un utente con questo indirizzo e-mail.',
    EMAIL_TAKEN: 'Esiste già un account con questa e-mail. Acceda invece.',
    SLUG_TAKEN: 'Questo indirizzo del pannello è già in uso.',
    SLUG_RESERVED:
        'Questo indirizzo del pannello è riservato. Ne provi un altro.',
    SIGNUP_DISABLED: 'Le registrazioni sono chiuse al momento.',
    VERIFICATION_TOKEN_EXPIRED: 'Questo link di verifica è scaduto.',
    VERIFICATION_TOKEN_INVALID:
        'Questo link di verifica non è valido o è già stato usato.',
    EMAIL_ALREADY_VERIFIED: 'Questo indirizzo e-mail è già verificato.',
    VALIDATION_ERROR: 'Controlli i campi evidenziati: {detail}',
    WEBHOOK_LIMIT: 'È stato raggiunto il limite di webhook.',
    PLAN_LIMIT_REACHED: 'Ha raggiunto il limite del Suo piano.',
    FEATURE_NOT_IN_PLAN: 'Il Suo piano non include questa funzionalità.',
    PLAN_UNAVAILABLE:
        'Al momento non è possibile leggere il piano dell’area di lavoro. Riprovi tra poco.',
    TEMPLATE_NEEDS_PHONE:
        'I modelli con codici monouso si possono inviare solo a un numero di telefono, e questa persona nasconde il proprio. Usi un altro tipo di modello.',
    TENANT_HOST_NOT_IN_PLAN:
        'Questo indirizzo è riservato agli spazi di lavoro con piano Enterprise. Usi invece l’indirizzo condiviso.',
    PLAN_REQUEST_OPEN: 'È già aperta una richiesta di cambio piano.',
    AI_CREDITS_EXHAUSTED: 'I crediti Ora di questo mese sono esauriti.',
    SUBSCRIPTION_ENDING:
        'L’abbonamento è stato disdetto. Annulli la disdetta prima di cambiare piano.',
    CONTRACT_CONSENT_REQUIRED:
        'Legga e accetti prima il modulo informativo precontrattuale e il contratto di vendita a distanza.',
    CONTRACT_TEXT_CHANGED:
        'I contratti sono cambiati da quando sono stati mostrati. Li rilegga e li accetti di nuovo.',
    CONTRACT_CONSENT_PERSON_ONLY:
        'Solo un membro dell’azienda che ha effettuato l’accesso al pannello può accettare i contratti e ordinare.',
    SUBSCRIPTION_OWNER_ONLY:
        'Solo un proprietario dello spazio di lavoro può disdire l’abbonamento o annullare la disdetta.',
    SUBSCRIPTION_NOT_RUNNING: 'Non c’è alcun abbonamento attivo da disdire.',
    SUBSCRIPTION_NOT_ENDING: 'Non c’è alcuna disdetta da annullare.',
    CARD_CHARGE_RUNNING:
        'È in corso un pagamento con carta. Riprovi tra qualche minuto.',
    CONTACT_EXPORT_OPEN:
        'L’esportazione di questa persona è già in preparazione.',
    TWO_FACTOR_RESET_NOT_ALLOWED:
        'Non ha il permesso di reimpostare l’autenticazione a due fattori.',
    MFA_CODE_REQUIRED:
        'Inserisca il codice della Sua app di autenticazione o un codice di recupero.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Acceda prima con la password per configurare di nuovo l’accesso a due fattori.',
    TWO_FACTOR_RESET_NEW_ADDRESS:
        'L’indirizzo e-mail dell’account è stato modificato negli ultimi 14 giorni; al momento l’accesso a due fattori non può essere reimpostato.',
    TWO_FACTOR_RESET_MAIL_FAILED:
        'L’accesso a due fattori è stato reimpostato, ma non è stato possibile inviare l’e-mail. Richieda una nuova password per inviare di nuovo il link.',
    TWO_FACTOR_RESET_ADMIN:
        'L’autenticazione a due fattori di un amministratore della piattaforma non si può reimpostare qui.',
    NO_ACTIVE_WORKSPACE:
        'La persona non ha uno spazio di lavoro attivo a cui accedere.',
    SUBSCRIPTION_READ_ONLY:
        'Lo spazio di lavoro è in sola lettura finché l’abbonamento non viene pagato: lettura ed esportazioni funzionano, invii e creazione no.',
    TRY_RATE_REQUIRED:
        'Non è ancora possibile calcolare i prezzi in TL. Riprovi tra poco.',
    TRY_RATE_IN_EFFECT:
        'Questo cambio è già in vigore e resta nello storico. Imposti invece un nuovo cambio.',
    TCMB_RATE_MISSING:
        'Nessun bollettino TCMB salvato. Inserisca il cambio o scarichi prima i cambi TCMB.',
    REGION_LOCKED:
        'La regione determina la fatturazione e questa azienda ha già documenti di fatturazione; chieda al supporto Messora di modificarla.',
    BILLING_COUNTRY_MISMATCH:
        'Il Paese di fatturazione deve essere la regione dell’azienda. Modifichi prima la regione in Impostazioni › Lingua e ora.',
    BILLING_PROFILE_REQUIRED: 'Inserisca prima i dati di fatturazione.',
    CURRENCY_MISMATCH:
        'Bonifico e proforma sono in valute diverse. Lo abbini all’azienda: resta come credito nella propria valuta.',
    NO_TRY_CREDIT: 'Questa azienda non ha credito in lire turche.',
    TAX_RATE_OVERLAP:
        'In alcuni di questi giorni è già in vigore un’altra aliquota per questo Paese o un’altra aliquota predefinita. La chiuda prima.',
    TAX_RATE_REQUIRED:
        'Nessuna aliquota è in vigore. Senza un’aliquota predefinita non si può vendere nulla.',
    BILLING_NOT_CONFIGURED: 'I pagamenti non sono ancora configurati.',
    PLAN_NOT_SELF_SERVE:
        'Il prezzo di questo piano è su offerta; richieda un’offerta a Messora.',
    RENEWAL_DUE: 'Paghi prima il rinnovo aperto, poi cambi piano.',
    CODE_NOT_FOUND: 'Questo codice non esiste. Controlli come è scritto.',
    CODE_INACTIVE: 'Questo codice non è più valido.',
    CODE_NOT_STARTED: 'Questo codice non è ancora valido.',
    CODE_EXPIRED: 'Questo codice è scaduto.',
    CODE_LIMIT_REACHED: 'Questo codice è esaurito.',
    CODE_ALREADY_USED: 'Questo spazio di lavoro ha già usato questo codice.',
    CODE_NOT_APPLICABLE:
        'Questo codice non si applica qui (regole su piano, ciclo di fatturazione, primo acquisto o prova).',
    CODE_NOT_STACKABLE:
        'Per questo spazio di lavoro è già attivo uno sconto; gli sconti non sono cumulabili.',
    CODE_EXISTS: 'Questo codice esiste già.',
    REDEMPTION_RELEASED: 'Questo utilizzo è già stato annullato.',
    PROFORMA_OPEN:
        'È aperta una proforma con un pagamento parziale; la paghi prima per intero.',
    PROFORMA_NOT_OPEN:
        'Si può annullare solo una proforma aperta senza pagamenti.',
    INVOICE_PDF_PENDING:
        'Il PDF della fattura ufficiale non è ancora allegato.',
    TRANSFER_NOT_UNMATCHED: 'Questo bonifico è già abbinato o ignorato.',
    PERIOD_ENDING:
        'Il periodo termina oggi; scelga il piano per il periodo successivo.',
    QUOTA_EXCEEDED:
        'La quota API mensile di questo spazio di lavoro è esaurita.',
    AI_UNAVAILABLE: 'L’assistente Ora non è disponibile qui: {detail}',
    DRAFT_DECIDED: 'Qualcuno ha già deciso su questa bozza.',
    AI_DISABLED:
        'L’assistente Ora è disattivato per l’azienda. Lo attivi in Impostazioni → Ora.',
    AI_NOT_CONFIGURED:
        'L’assistente Ora al momento non può rispondere. Riprovi più tardi; se continua, scriva all’assistenza.',
    AI_RATE_LIMITED:
        'Il fornitore IA sta limitando le richieste. Riprovi tra poco.',
    AI_QUOTA_EXCEEDED:
        'L’account del fornitore IA non ha credito o ha raggiunto il limite di spesa.',
    AI_AUTH_FAILED: 'Il fornitore IA ha rifiutato la chiave API.',
    AI_PROVIDER_UNAVAILABLE:
        'Il fornitore IA non è disponibile o è sovraccarico. Riprovi tra poco.',
    AI_BAD_REQUEST: 'Il fornitore IA ha rifiutato la richiesta: {detail}',
    AI_REFUSED: 'Il modello si è rifiutato di rispondere.',
    AI_INVALID_OUTPUT:
        'La risposta del modello non corrisponde al formato previsto.',
    AI_PROVIDER_ERROR: 'La richiesta al fornitore IA non è riuscita: {detail}',
    NETWORK: 'Impossibile raggiungere il server. Controlli la connessione.',
    TECH_PROVIDER_DISABLED:
        'Il collegamento tramite l’app Meta di Messora non è disponibile.',
    OWN_META_APP_DISABLED:
        'Gli account WhatsApp si collegano tramite Messora; usa «Collega con Meta».',
    AI_SETTINGS_NOT_EDITOR:
        'Solo il proprietario e le persone che ha scelto possono modificare le impostazioni Ora.',
    AI_SETTINGS_OWNER_ONLY:
        'Solo il proprietario sceglie chi può modificare queste impostazioni.',
    ONBOARDING_RUNNING:
        'Questo account è già in fase di collegamento; attenda un momento.',
    ONBOARDING_FINISHED: 'Questo collegamento è terminato; ne avvii uno nuovo.',
    TECH_PROVIDER_OFF:
        'Completi prima le impostazioni Tech Provider e le attivi.',
    SYSTEM_TOKEN_MISSING:
        'Nelle impostazioni Tech Provider non è salvato alcun token dell’utente di sistema.',
    SYSTEM_TOKEN_INVALID:
        'Meta non accetta il token dell’utente di sistema: non è valido, appartiene a un’altra app o gli manca whatsapp_business_management o whatsapp_business_messaging.',
    SYSTEM_TOKEN_IN_USE:
        'Alcuni account WhatsApp collegati usano questo token. Lo sostituisca con uno nuovo o scolleghi prima quegli account.',
    WABA_NOT_REACHABLE:
        'L’utente di sistema non ha accesso a questo account WhatsApp. Glielo assegni nelle Impostazioni business di Meta.',
    PHONE_NOT_IN_WABA:
        'Questo numero non appartiene all’account WhatsApp scelto.',
    WABA_IN_USE:
        'Questo account WhatsApp è collegato a un altro spazio di lavoro.',
    NUMBER_IN_USE:
        'Un numero di questo account è collegato a un altro spazio di lavoro.',
    WABA_CONNECTED_OWN_APP:
        'Questo account WhatsApp è collegato con l’app Meta dell’azienda; disattivi prima quell’account.',
    NUMBER_ALREADY_CONNECTED: 'Questo numero è già collegato a questa azienda.',
    TAKEOVER_CONFIRMATION_REQUIRED:
        'Il numero è in uso altrove. Confermi che passa a Messora.',
    NUMBER_MANAGED_BY_MESSORA:
        'Messora ha collegato questo numero per Lei; la finestra di Meta non serve.',
    NOT_MANAGED_BY_MESSORA: 'Ricolleghi questo account con Meta.',
    MANAGED_BY_MESSORA:
        'Questo account è collegato tramite l’app Meta di Messora; Messora ne gestisce le credenziali.',
    TECH_PROVIDER_DISCONNECTED:
        'Questo account è stato scollegato da Messora; lo ricolleghi con Meta.',
    WABA_CONNECTED_TECH_PROVIDER:
        'Questo account WhatsApp Business è collegato tramite l’app Meta di Messora; lo scolleghi prima da lì.',
    NOT_TECH_PROVIDER: 'Questo account è collegato con la Sua app Meta.',
    PLATFORM_WRITE_DENIED:
        'Solo l’amministratore della piattaforma può modificare le impostazioni Tech Provider di Messora.',
    GOOGLE_ADS_CONVERSIONS_OFF:
        'Le conversioni di Google Ads sono disattivate. Attivale in Impostazioni piattaforma → Google per scaricare i file.',
    GOOGLE_NOT_CONFIGURED:
        'Questo servizio Google non è collegato; lo aggiunga in Impostazioni della piattaforma → Google.',
    GOOGLE_KEY_INVALID:
        'La chiave dell’account di servizio non può essere usata: {detail}',
    GOOGLE_AUTH_FAILED:
        'Google ha rifiutato la chiave dell’account di servizio. Potrebbe essere stata eliminata o disattivata; aggiunga una nuova chiave.',
    GOOGLE_ACCESS_DENIED:
        'L’account di servizio non ha accesso. Conceda l’accesso al suo indirizzo nel prodotto Google.',
    GOOGLE_API_DISABLED:
        'L’API è disattivata nel progetto Google Cloud dell’account di servizio: {detail}',
    GOOGLE_NOT_FOUND:
        'Google non riconosce questo ID, oppure l’account di servizio non può vederlo. Controlli le impostazioni di collegamento.',
    GOOGLE_QUOTA:
        'È stato raggiunto il limite di richieste di Google. Riprovi più tardi.',
    GOOGLE_REJECTED: 'Google ha rifiutato la richiesta: {detail}',
    GOOGLE_UNAVAILABLE: 'Google non ha risposto. Riprovi tra un momento.',
    GOOGLE_WORKSPACE_GONE:
        'Questo workspace non esiste più. Rilegga il contenitore.',
    GOOGLE_TAG_EXISTS: 'Il workspace ha già questo tag: {detail}',
    GOOGLE_CHANGES_OUTDATED:
        'Il workspace è cambiato da quando ha aperto la pagina. Ricontrolli le modifiche prima di pubblicare.',
    GOOGLE_NOTHING_TO_PUBLISH: 'Il workspace non ha modifiche da pubblicare.',
    GOOGLE_TAG_CONFLICTS:
        'Il workspace è in conflitto con una versione più recente. Risolva prima i conflitti in Tag Manager.',
    GOOGLE_COMPILER_ERROR:
        'Tag Manager non è riuscito a compilare il contenitore. Lo apra lì per vedere quale tag è errato.',
    GOOGLE_VERSION_NOT_PUBLISHED:
        'La versione è stata creata ma non pubblicata. La pubblichi in Tag Manager in Versioni. {detail}',
    ACCESS_TOKEN_EXPIRED: 'La sessione è terminata. Acceda di nuovo.',
    API_UNREACHABLE:
        'L’API di Messora non è raggiungibile. Riprovi tra un momento.',
    AI_BUDGET_EXCEEDED:
        'Il budget Ora mensile dello spazio di lavoro è esaurito.',
    ASSISTANT_TOO_MANY_FILES:
        'Troppi file attendono l’invio. Ne invii o ne rimuova prima alcuni.',
    ASSISTANT_FILE_READING: 'Un file è ancora in lettura. Attenda un momento.',
    ASSISTANT_FILE_NOT_READY: 'Il file non è pronto o il download è scaduto.',
    ASSISTANT_BUSY: 'L’assistente Ora sta ancora rispondendo in questa chat.',
    ASSISTANT_NOT_CONFIGURED: 'L’assistente Ora non ha ancora un modello IA.',
    ASSISTANT_QUESTION_CLOSED: 'Questa domanda non accetta più risposte.',
    ASSISTANT_NOT_PENDING: 'Questa azione è già stata decisa.',
    ASSISTANT_RATE_LIMITED: 'Troppe domande in un minuto. Attenda un momento.',
    ASSISTANT_SUPPORT_SESSION:
        'L’assistente Ora non è disponibile nelle sessioni di assistenza.',
    BATCH_FAILED:
        'Impossibile generare codici univoci. Provi un altro prefisso.',
    BOOTSTRAP_COMPLETE: 'La piattaforma ha già un amministratore.',
    BOOTSTRAP_TOKEN_INVALID:
        'Questo link non è valido o è scaduto. Ne crei uno nuovo con `messora admin create`.',
    CALLBACK_NOT_VERIFIED:
        'L’hash di questo callback non corrisponde; non può essere elaborato.',
    CAMPAIGN_FINISHED: 'Una campagna terminata non può essere modificata.',
    CARD_CHECKOUT_FAILED:
        'PayTR non ha aperto la pagina di pagamento. Riprovi o paghi con bonifico bancario.',
    CARD_DELETE_FAILED: 'PayTR non ha eliminato la carta. Riprovi più tardi.',
    CARD_PAYMENTS_DISABLED: 'I pagamenti con carta non sono disponibili.',
    CARD_PAYMENT_NOT_PAID:
        'Si può rimborsare solo un pagamento con carta andato a buon fine.',
    CARD_REFUND_FAILED: 'PayTR ha rifiutato il rimborso: {detail}',
    CREDITS_UNAVAILABLE: 'I crediti Ora non sono disponibili.',
    DATA_REQUEST_DECIDED: 'La richiesta non è più in attesa di una decisione.',
    DATA_REQUEST_NOT_CANCELLABLE: 'La richiesta non può più essere annullata.',
    DECLARATIONS_CHANGED: 'Le dichiarazioni sono cambiate. Le rilegga.',
    DOMAIN_NOT_VERIFIED: 'Verifichi prima il dominio.',
    DOMAIN_REQUIRED:
        'L’indirizzo principale della prima azienda non può essere rimosso.',
    COMPANY_ACTIVE: 'L’azienda è attiva. La sospenda prima.',
    PURGE_REFUSED: 'Questo non può essere eliminato definitivamente.',
    DELETION_NOT_DUE:
        'Lo spazio di lavoro è di nuovo attivo o la data di eliminazione non è arrivata.',
    PURGE_RUNNING: 'Un’eliminazione definitiva è già in corso.',
    DOMAIN_TAKEN: 'Questo dominio è già in uso.',
    EMAIL_CHANGE_INVALID: 'Questo link di conferma non è valido o è scaduto.',
    EMAIL_NOT_VERIFIED:
        'Confermi prima il Suo indirizzo e-mail: apra il link che Le abbiamo inviato o ne richieda uno nuovo.',
    EXPORTS_UNAVAILABLE: 'Le esportazioni non sono disponibili.',
    EXPORT_NOT_READY: 'L’esportazione non è pronta o il suo link è scaduto.',
    EXPORT_TOO_LARGE:
        'L’esportazione è troppo grande per il download diretto; la crei come report.',
    FEEDBACK_LISTING_EXISTS: "La tua azienda è già nell'elenco dei clienti.",
    FEEDBACK_NOT_PUBLISHED: 'Questo testo non è mai stato pubblicato.',
    FEEDBACK_OFF: 'Questo modulo al momento non è disponibile.',
    FEEDBACK_PERMISSION_ENDED:
        'Il consenso è stato revocato; questo testo non può essere pubblicato.',
    FEEDBACK_SET_CHANGED:
        'Nel frattempo qualcun altro ha modificato questi testi. Ricarica la pagina.',
    FEEDBACK_CONVERTED: 'Questo feedback è già una richiesta di assistenza.',
    HANDOFF_INVALID:
        'Questo link di accesso non è valido o è scaduto. Acceda di nuovo.',
    META_API_ERROR: 'Meta ha rifiutato la richiesta: {detail}',
    MOBILE_PUSH_UNAVAILABLE:
        'Le notifiche push mobili non possono essere configurate qui.',
    NO_BASE_DOMAIN:
        'Gli indirizzi degli spazi di lavoro non sono configurati (TENANT_BASE_DOMAIN).',
    NO_SAVED_CARD: 'Non c’è nessuna carta salvata.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Confermi prima il Suo indirizzo e-mail Messora (acceda con la password), poi colleghi questo account.',
    OAUTH_ALREADY_LINKED:
        'È già collegato un account di questo fornitore. Lo scolleghi prima.',
    OAUTH_EMAIL_UNVERIFIED:
        'Il fornitore non ha un indirizzo e-mail verificato per questo account. Lo verifichi prima lì.',
    OAUTH_FAILED: 'Il fornitore non ha confermato l’accesso. Riprovi.',
    OAUTH_IDENTITY_TAKEN:
        'Questo account è già collegato a un altro account Messora.',
    OAUTH_NONCE_INVALID: 'Questo tentativo di accesso è scaduto. Ricominci.',
    OAUTH_NO_ACCOUNT:
        'Non esiste un account Messora per questo indirizzo. Acceda con la password o richieda un invito.',
    APPLE_NOTIFICATION_INVALID:
        'Non è stato possibile verificare la notifica di Apple.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple nasconde il Suo indirizzo e-mail, quindi Messora non può trovare l’account o l’invito a cui appartiene. Acceda con l’indirizzo a cui è stato inviato l’invito, poi colleghi Apple in Account → Sicurezza.',
    OAUTH_PROVIDER_DISABLED: 'Questo metodo di accesso non è disponibile.',
    OAUTH_STATE_INVALID:
        'Questo tentativo di accesso è scaduto o è già stato usato. Ricominci.',
    LAST_DATE_PASSED:
        'La data limite della campagna precede il momento della ripresa. Modifichi prima il piano dei tentativi successivi.',
    OFFER_EXPIRED:
        'L’offerta è terminata. Scelga un’offerta in corso o ne crei una nuova.',
    QUICK_REPLY_SHORTCUT_TAKEN:
        'Un’altra risposta rapida usa già questa scorciatoia.',
    ONBOARDING_CODE_REQUIRED:
        'Lo scambio del codice non è riuscito: l’azienda deve ricollegarsi a Meta dal proprio pannello.',
    channel_disconnected:
        'L’account WhatsApp è scollegato. Prima ricollegatelo.',
    COEXISTENCE_DISABLED:
        'Il collegamento di un numero che resta nell’app WhatsApp Business non è ancora disponibile in questo spazio di lavoro.',
    RECONNECT_OTHER_NUMBER:
        'Nella finestra di Meta è stato scelto un numero che non appartiene a questo account. Non è stato modificato nulla; riprovi e scelga il numero scollegato.',
    RECONNECT_OTHER_WABA:
        'Nella finestra di Meta è stato scelto un altro account WhatsApp Business. Non è stato modificato nulla; riprovi e scelga lo stesso account. Per aggiungere l’altro, usi Collega con Meta.',
    OUTSIDE_SERVICE_WINDOW:
        'Il cliente non ha scritto a questo numero nelle ultime 24 ore; si possono inviare solo modelli approvati.',
    PARTNERS_UNAVAILABLE: 'Le approvazioni non sono disponibili.',
    PASSKEYS_UNAVAILABLE:
        'Le passkey non sono disponibili a questo indirizzo. Acceda con la password.',
    PASSKEY_EXISTS: 'Questa passkey è già registrata.',
    PASSKEY_INVALID:
        'Impossibile verificare questa passkey. Riprovi o acceda con la password.',
    PASSKEY_LIMIT: 'Ha raggiunto il limite di passkey. Ne rimuova prima una.',
    PASSWORD_RESET_REQUIRED:
        'Scelga una nuova password con “Password dimenticata” per continuare.',
    PAYTR_UNAVAILABLE: 'PayTR non ha risposto. Riprovi più tardi.',
    PLAN_EXISTS: 'Esiste già un piano con questa chiave.',
    TEMPLATE_EXISTS: 'Esiste già un modello con questo nome.',
    TEMPLATE_NOT_EDITABLE:
        'Si possono modificare solo i modelli approvati, rifiutati e in pausa.',
    TEMPLATE_IN_CAMPAIGN:
        'Una campagna programmata, in corso o in pausa usa questo modello.',
    TEMPLATE_EDIT_LIMIT:
        'Meta permette di modificare un modello approvato una volta in 24 ore e 10 volte in 30 giorni.',
    TEMPLATE_TAG_EXISTS: 'Un’altra etichetta di modello ha questo nome.',
    TOO_MANY_TAGS:
        'Elimini prima alcune etichette dei modelli (al massimo 200).',
    PRICE_CHECK_CHANGED:
        'Questo prezzo è cambiato da quando ha aperto la pagina. Lo controlli di nuovo.',
    PRICE_HELD: 'Questo prezzo è insolito e richiede una conferma separata.',
    PLAN_REQUEST_CLOSED: 'La richiesta è già chiusa.',
    PROVIDER_EXISTS:
        'Messora ha già una chiave per questo fornitore; la modifichi invece.',
    REFERRAL_DECIDED:
        'Questo referral è già stato valutato; revochi invece uno valido.',
    REFERRAL_NOT_IN_REVIEW:
        'Si può approvare solo un referral in attesa di revisione.',
    REFERRAL_NOT_QUALIFIED: 'Si può revocare solo un referral valido.',
    REWARD_REVOKED: 'Questa ricompensa è già stata revocata.',
    SEALER_UNAVAILABLE: 'Impossibile archiviare i segreti.',
    STORAGE_UNAVAILABLE: 'L’archiviazione dei file non è disponibile.',
    SUPPORT_ACCESS_UNAVAILABLE: 'L’accesso di assistenza non è disponibile.',
    SUPPORT_READ_ONLY: 'Questa sessione di assistenza è in sola lettura.',
    SUPPORT_SESSION: 'Non è possibile in una sessione di assistenza.',
    SUPPORT_SESSION_NOT_ALLOWED:
        'Non è possibile in una sessione di assistenza.',
    SUPPORT_TICKET_MERGED:
        'Questa richiesta di assistenza è stata unita a un’altra; prosegua lì.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Una richiesta di assistenza può essere valutata solo dopo essere stata risolta o chiusa.',
    TENANT_NOT_ACTIVE: 'L’azienda non è attiva.',
    TENANT_NOT_FOUND:
        'Non esiste uno spazio di lavoro Messora a questo indirizzo.',
    TENANT_NOT_SUSPENDED: 'L’azienda non è sospesa.',
    TENANT_SUSPENDED: 'Questo spazio di lavoro è sospeso.',
    PRIVACY_DECLARATION_CHANGED:
        'La dichiarazione sulla privacy è cambiata; rileggila prima di installare.',
    ALREADY_INSTALLING:
        'L’estensione è in fase di installazione; riprova tra un momento.',
    NOT_INSTALLED: "Installa prima l'estensione.",
    CONNECTIONS_UNAVAILABLE:
        'Le connessioni non sono disponibili in questa installazione.',
    CONNECTION_EXISTS: 'Questo indirizzo è già collegato.',
    SINGLE_CONNECTION:
        'Questa estensione collega un solo account; rimuovi prima la connessione attuale.',
    STORE_NOT_CONNECTED:
        'La connessione del negozio non è attiva. Controllate prima la connessione.',
    CONNECTION_PENDING:
        "La connessione attende l'approvazione sull'altro servizio.",
    TOO_MANY_DRAFTS: 'Elimini prima alcune bozze di modelli (massimo 200).',
    UNEXPECTED_RESPONSE: 'Il server ha inviato una risposta inattesa. Riprovi.',
    WEB_PUSH_DISABLED: 'Le notifiche push web non sono disponibili.',
    WEB_PUSH_UNAVAILABLE:
        'Le notifiche push web non possono essere configurate qui.',
    EXTENSION_NOT_ACTIVE:
        'Questa estensione non è attiva nel Suo spazio di lavoro.',
    EXTENSION_NOT_OFFERED: 'Il Suo piano non offre questa estensione.',
    EXTENSION_REQUIRES:
        'Installi prima le estensioni di cui questa ha bisogno.',
    EXTENSION_NEEDS_PERIOD:
        'Paghi prima il piano; le estensioni si acquistano per un periodo pagato.',
    EXTENSION_NOT_PURCHASABLE:
        'Il Suo piano non vende questa estensione: la include, non la offre oppure è gratuita.',
    EXTENSION_TRIAL_USED:
        'Questo spazio di lavoro ha già provato questa estensione.',
    EXTENSION_NO_TRIAL: 'Questa estensione non ha una prova gratuita.',
    EXTENSION_NOT_PRICED:
        'Questa estensione non ha ancora un prezzo; chieda a Messora.',
    EXTENSION_OWNED:
        'L’area di lavoro ha già questa estensione, oppure attende la prima proforma del piano.',
    EXTENSION_NOT_SUBSCRIBED:
        'L’area di lavoro non ha un abbonamento acquistato a questa estensione.',
    EXTENSION_PURCHASE_REQUIRED:
        'Questa estensione è a pagamento nel Suo piano; la acquisti prima nel Market.',
    EXTENSION_HAS_DEPENDENTS:
        'Altre estensioni installate hanno bisogno di questa; le rimuova prima.',
    REQUESTER_GONE:
        'Il membro che ha fatto la richiesta non può più agire nello spazio di lavoro.',
    DEPARTMENT_LEAD_NOT_ALLOWED:
        'I responsabili di reparto non possono modificarlo; un proprietario o un amministratore sì.',
    DEPARTMENT_LAST_LEAD: 'Un reparto mantiene almeno un responsabile.',
    DEPARTMENT_CODE_TAKEN: 'Un altro reparto usa già questo codice.',
    DEPARTMENT_IS_DEFAULT:
        'Il reparto predefinito non può essere archiviato; renda prima predefinito un altro reparto.',
    DEPARTMENT_HAS_OPEN_CONVERSATIONS:
        'Il reparto ha ancora conversazioni aperte; le trasferisca o le chiuda prima.',
    DEPARTMENT_ARCHIVED: 'Questo reparto è archiviato; lo ripristini prima.',
    DEPARTMENT_DEFAULT_REQUIRED:
        'Scelga un reparto predefinito prima di completare la configurazione.',
    CONVERSATION_READ_ONLY:
        'Può leggere questa conversazione ma non agire su di essa: è stata trasferita a un altro reparto.',
    ROUTING_NOT_PENDING:
        'La conversazione non è più in attesa di instradamento.',
    DEPARTMENTS_MODE_OFF: 'Completa prima la configurazione dei reparti.',
    CONVERSATION_TAKEN: 'Qualcun altro ha già preso questa conversazione.',
    DEPARTMENT_IN_USE:
        'Il reparto ha già avuto conversazioni o ticket; archivialo invece.',
    IYS_EXTENSION_REQUIRED:
        'I modelli di marketing verso numeri turchi (+90) richiedono l’estensione İYS o un consenso marketing registrato. Installa İYS (gratis) o invia solo a chi ha dato il consenso.',
    KNOWLEDGE_READING: 'Questa fonte è già in lettura.',
    IYS_REFUSED:
        'Secondo İYS questo numero ha rifiutato i messaggi di marketing (RET).',
    IYS_UNAVAILABLE:
        'İYS non era raggiungibile, quindi il messaggio di marketing non è stato inviato. Riprova tra poco.',
    IYS_NOT_CONFIGURED:
        'Scegli prima il tuo integratore İYS e inserisci le sue credenziali.',
    IYS_NOT_EXEMPT: 'Questa azienda non è esentata dall’obbligo İYS.',
    IYS_REPORT_STATE: 'Questa comunicazione İYS non può più essere modificata.',
    AUTOMATION_CHANGED:
        'Questa automazione è stata modificata da qualcun altro o in un’altra scheda mentre la modificava. Le sue modifiche non sono state salvate; ricarichi la pagina e le ripeta.',
    number_in_use: 'Questo numero è aperto a un altro collegamento ClickFix.',
    CONNECT_REQUEST_EXPIRED:
        'Questa richiesta di collegamento è scaduta. Ricomincia in ClickFix.',
    CONNECT_INVALID_CLIENT: 'Questa app non è registrata su Messora.',
    CONNECT_INVALID_REDIRECT_URI:
        'L’indirizzo di ritorno non è quello registrato. Non è stato collegato nulla.',
    CONNECT_INVALID_REQUEST:
        'La richiesta di collegamento è incompleta. Ricomincia in ClickFix.',
    CONNECT_CLIENT_NOT_ALLOWED:
        'Questa app di prova funziona solo negli spazi di prova di Messora.',
    CONNECTION_ENDPOINT_EXISTS:
        'Questo collegamento ha già i suoi endpoint webhook.',
    CONNECTION_NOT_ACTIVE: 'Il collegamento non è ancora attivo.',
    CONNECTION_NOT_ALLOWED: 'Non è disponibile per un collegamento.',
    NOT_A_CONNECTION: 'Questa chiave API non appartiene a un collegamento.',
    AUTOMATIC_REPLIES_NOT_OWNED:
        'Messora non invia le risposte automatiche di questo numero. Puoi cambiarlo nelle impostazioni della connessione ClickFix.',
    AUTOMATIC_REPLIES_PAUSED:
        'Le risposte automatiche di questa conversazione sono sospese.',
    NUMBER_NOT_CONNECTED:
        'Il numero della conversazione non è aperto a ClickFix.',
    SENDER_REQUIRED: 'Non è indicato chi ha scritto il messaggio.',
    CONVERSATION_ADVANCED:
        'Nel frattempo qualcun altro ha scritto al cliente. Il tuo messaggio non è stato inviato.',
    ANSWER_WARNINGS:
        'La risposta sembra contenere un prezzo, una data o dati personali. Controlla e conferma.',
    ANSWER_WAITING:
        'Una risposta a questa domanda è in attesa di approvazione. Prima va decisa quella.',
    ANSWER_DECIDED: 'Su questa risposta è già stato deciso.',
    QUESTION_CLOSED: 'Questa domanda è chiusa. Prima riaprila.',
    TEAM_QUESTION_CLOSED: 'Questa domanda è già risolta.',
    TEAM_QUESTION_CLAIMED: 'Un collega si occupa di questa domanda.',
    TEAM_QUESTION_NOT_CLAIMED: 'Prendi prima la domanda.',
    TEAM_QUESTION_EXTENDED: 'Il tempo è già stato prolungato una volta.',
    TEAM_QUESTION_NOT_ANSWERED: 'Rispondi prima alla domanda.',
    CUSTOMER_WROTE_AGAIN:
        'Il cliente ha scritto di nuovo nel frattempo. Non è stato inviato nulla.',
    CONVERSATION_CLOSED: 'La conversazione è chiusa.',
    ANSWER_REVIEWS_UNAVAILABLE:
        'La valutazione delle risposte non è ancora disponibile.',
    ANSWER_REVIEWS_REGION: 'Nella Sua regione Messora deve prima autorizzarla.',
    ANSWER_REVIEW_OBJECTED: 'Ha già contestato questa valutazione.',
    ANSWER_REVIEW_DECIDED: 'Qualcuno ha già deciso su questa obiezione.',
    ANSWER_REVIEW_OWN: 'Sulla Sua valutazione decide un’altra persona.',
    ROUTINE_NOT_ALLOWED: 'Il suo ruolo non lo consente.',
    ROUTINE_EXISTS: 'Lo ha già. Lo modifichi invece di aggiungerne un altro.',
    ROUTINES_FULL: 'Ha dieci attività. Ne elimini prima una.',
    ROUTINE_RUNNING: 'È già in corso.',
    MEMORY_OFF:
        'La memoria è disattivata. Può attivarla nelle impostazioni di Ora.',
    MEMORY_FULL: 'Vengono ricordate cinquanta cose. Ne elimini prima una.',
    MEMORY_SENSITIVE:
        'Questo non viene ricordato: dati dei clienti, password, numeri e indirizzi di una persona, salute e altri dati sensibili non vengono conservati.',
    SUGGESTION_DECIDED: 'Su questo suggerimento è già stato deciso.',
    AI_PROFILE_CHANGED:
        'Le istruzioni del profilo Ora sono cambiate nel frattempo. Guardi di nuovo il suggerimento.',
    COLLEAGUE_TAKES_NO_QUESTIONS:
        'Questo collega non accetta domande tramite Ora.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'Questo collega non può vedere il cliente. Può ricevere solo la Sua domanda.',
    COLLEAGUE_QUESTIONS_FULL:
        'Troppe Sue domande sono in attesa. Ne ritiri prima una.',
    COLLEAGUE_QUESTION_CLOSED: 'Questa domanda non attende più risposta.',
    COLLEAGUE_NOBODY_NAMED: 'Il collega non ha proposto nessun altro.',
    NOT_THE_MEMBERS_WORDS:
        'Una domanda a un collega parte solo con le Sue parole.',
};
export default errors;

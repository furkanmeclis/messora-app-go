import type { Messages } from '../en';

const errors: Messages['errors'] = {
    IYS_EXTENSION_REQUIRED:
        'I modelli di marketing verso numeri turchi (+90) richiedono l’estensione İYS o un consenso registrato.',
    IYS_REFUSED:
        'Secondo İYS questo numero ha rifiutato i messaggi di marketing.',
    IYS_UNAVAILABLE: 'İYS non era raggiungibile. Riprova tra poco.',
    generic: 'Si è verificato un errore. Riprovi.',
    secureStorage:
        "Messora non è riuscita a salvare l'accesso su questo dispositivo. Lo sblocchi e riprovi.",
    network: 'Nessuna connessione. Verifichi Internet e riprovi.',
    INVALID_CREDENTIALS: 'Indirizzo e-mail o password non corretti.',
    ACCOUNT_LOCKED:
        'Troppi tentativi. Il Suo account è bloccato per un po’; riprovi più tardi.',
    RATE_LIMITED: 'Troppe richieste. Attenda un momento e riprovi.',
    ACCOUNT_DELETION_OPEN: 'L’eliminazione del Suo account è già programmata.',
    PLATFORM_ADMIN:
        'Gli amministratori della piattaforma non possono eliminare il proprio account. Rimuova prima l’accesso da amministratore.',
    MEMBER_UNAVAILABLE:
        'Il membro scelto non può più diventare proprietario. Ricarichi la pagina e scelga di nuovo.',
    ACCOUNT_DISABLED:
        'Il Suo accesso a questo spazio di lavoro è stato disattivato.',
    TENANT_SUSPENDED: 'Questo spazio di lavoro è sospeso.',
    MFA_INVALID: 'Il codice non è valido. Lo controlli e riprovi.',
    MFA_EXPIRED: 'L’accesso ha richiesto troppo tempo. Ricominci.',
    MFA_SETUP_REQUIRED:
        'Il Suo ruolo richiede l’autenticazione a due fattori. La configuri prima nel pannello web, poi acceda qui.',
    EMAIL_NOT_VERIFIED:
        'Verifichi prima il Suo indirizzo e-mail (veda il messaggio che Le abbiamo inviato).',
    PASSWORD_RESET_REQUIRED:
        'La password deve essere cambiata. La reimposti dal pannello web, poi acceda.',
    OAUTH_NO_ACCOUNT:
        'Nessun account Messora usa questo indirizzo. Chieda un invito al Suo spazio di lavoro.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple nasconde il Suo indirizzo e-mail, quindi Messora non può trovare il Suo account. Acceda con l’indirizzo a cui è stato inviato l’invito, poi colleghi Apple nel pannello web in Account → Sicurezza.',
    OAUTH_EMAIL_UNVERIFIED:
        'Questo indirizzo e-mail non è verificato presso il provider.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Verifichi prima il Suo indirizzo e-mail Messora.',
    OAUTH_NONCE_INVALID: 'Questo tentativo di accesso è scaduto. Ricominci.',
    REFRESH_INVALID: 'La sessione è terminata. Acceda di nuovo.',
    SESSION_INVALID: 'La sessione è terminata. Acceda di nuovo.',
    FORBIDDEN: 'Il Suo ruolo non lo consente.',
    INSUFFICIENT_ROLE: 'Il Suo ruolo non lo consente.',
    MOBILE_NOT_AVAILABLE: 'Non ancora disponibile nell’app.',
    NOT_FOUND: 'Non esiste più.',
    CONTACT_EXISTS: 'Esiste già un contatto con questo numero di telefono.',
    CONTACT_IN_TRASH:
        'Questo numero appartiene a un contatto eliminato. Prima lo ripristini dal cestino o lo elimini definitivamente.',
    AUTO_REPLIES_OFF:
        'Il riconoscimento delle risposte automatiche è disattivato per questo numero.',
    NOT_AN_AUTO_REPLY:
        'Questo messaggio non può essere una risposta automatica: risposte a pulsanti ed elenchi, reazioni, media, citazioni e disiscrizioni non lo sono mai.',
    NOT_WAITING: 'In questa conversazione nessuno attende una risposta.',
    channel_disconnected:
        'L’account WhatsApp è scollegato. Prima ricollegatelo.',
    CONTACT_OPTED_OUT:
        'Questo contatto si è disiscritto dai messaggi. Deve scriverLe per primo.',
    CONTACT_NOT_REACHABLE:
        'Questa persona nasconde il numero di telefono e non è ancora raggiungibile da questo numero WhatsApp. Attenda che scriva a questo numero, oppure invii dal numero a cui ha scritto.',
    TEMPLATE_NOT_EDITABLE:
        'Si possono modificare solo i modelli approvati, rifiutati o in pausa.',
    TEMPLATE_IN_CAMPAIGN:
        'Una campagna programmata, in corso o in pausa usa questo modello.',
    TEMPLATE_EDIT_LIMIT:
        'Meta consente una modifica di un modello approvato in 24 ore e 10 in 30 giorni. Riprovi più tardi.',
    TEMPLATE_TAG_EXISTS: 'Esiste già un tag con questo nome.',
    TOO_MANY_TAGS: 'Ci sono troppi tag. Ne elimini uno che non serve più.',
    TEMPLATE_NEEDS_PHONE:
        'I modelli con codici monouso si possono inviare solo a un numero di telefono, e questa persona nasconde il proprio. Usi un altro tipo di modello.',
    INVALID_TRANSITION:
        'Nel frattempo qualcosa è cambiato. Aggiorni e riprovi.',
    NO_PHONE_NUMBER: 'Colleghi prima un numero WhatsApp nel pannello web.',
    META_UNREACHABLE: 'WhatsApp non risponde al momento. Riprovi a breve.',
    AI_CREDITS_EXHAUSTED: 'I crediti Ora di questo mese sono esauriti.',
    AI_DISABLED:
        'L’assistente Ora è disattivato per l’azienda. Lo attivi in Impostazioni → Ora.',
    AI_RATE_LIMITED:
        'Il fornitore IA sta limitando le richieste. Riprovi a breve.',
    ASSISTANT_NOT_PENDING: 'Su questa azione è già stata presa una decisione.',
    CAMPAIGN_ACTIVE: 'La campagna è in corso. La metta prima in pausa.',
    CAMPAIGN_FINISHED: 'Una campagna terminata non può essere modificata.',
    CAMPAIGN_APPROVED:
        'La campagna è già programmata o avviata. Per modificarla serve il permesso di avviare campagne.',
    CAMPAIGN_CHANGED:
        'Qualcun altro ha modificato questa campagna mentre la stava guardando. Ricarichi la pagina e la controlli di nuovo; non è stato inviato nulla.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta ha cambiato la categoria del modello. Controlla la nuova categoria e il costo stimato e conferma di nuovo; non è stato inviato nulla.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'Al momento non è possibile chiedere a Meta la categoria del modello, quindi l’invio non è partito. Riprova tra poco.',
    CAMPAIGN_STARTED: 'La campagna è già iniziata.',
    EXPORTS_UNAVAILABLE: 'Le esportazioni non sono disponibili.',
    EXPORT_NOT_READY: 'L’esportazione non è pronta o il link è scaduto.',
    EXPORT_TOO_LARGE:
        'L’esportazione è troppo grande per il download diretto; la crei come report.',
    LAST_DATE_PASSED:
        'La data limite della campagna precede il momento della ripresa. Modifichi prima il piano dei tentativi successivi.',
    OFFER_EXPIRED:
        'L’offerta è terminata. Scelga un’offerta attiva o ne crei una nuova.',
    ACCOUNT_EXISTS: 'Questo account WhatsApp è già collegato.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Questo account ha ancora campagne. Le elimini o le sposti prima.',
    ACCOUNT_HAS_MESSAGES:
        'Questo account ha una cronologia messaggi e non può essere rimosso.',
    NUMBER_OWNED_ELSEWHERE: 'Questo numero appartiene a un altro account.',
    PLATFORM_WRITE_DENIED:
        'Solo l’amministratore della piattaforma può modificare le impostazioni Tech Provider di Messora.',
    TOO_MANY_DRAFTS: 'Elimini prima alcune bozze di modelli (al massimo 200).',
    GROUP_EXISTS: 'Esiste già un gruppo con questo nome.',
    IMPORT_FINISHED: 'Questa importazione è già terminata.',
    IMPORT_STARTED: 'Questa importazione è già iniziata.',
    SEGMENT_EXISTS: 'Esiste già un segmento con questo nome.',
    TAG_EXISTS: 'Esiste già un tag con questo nome.',
    DRAFT_DECIDED: 'Qualcuno ha già deciso su questa bozza.',
    MEDIA_NOT_STORED: 'Questo file non è più archiviato.',
    EMAIL_TAKEN: 'Esiste già un account con questa e-mail. Acceda invece.',
    EMAIL_ALREADY_VERIFIED: 'Questo indirizzo e-mail è già verificato.',
    EMAIL_NOT_CONFIGURED: 'L’e-mail non è configurata.',
    INVITATION_EXISTS: 'Questa persona ha già un invito in sospeso.',
    LAST_OWNER: 'Lo spazio di lavoro deve avere almeno un proprietario.',
    MFA_ALREADY_ENABLED: 'L’autenticazione a due fattori è già attiva.',
    MFA_NOT_ENABLED: 'L’autenticazione a due fattori non è attiva.',
    MFA_NOT_STARTED: 'Avvii prima la configurazione dei due fattori.',
    MFA_REQUIRED_BY_POLICY:
        'Il Suo ruolo richiede l’autenticazione a due fattori.',
    OAUTH_ALREADY_LINKED:
        'Un account di questo fornitore è già collegato. Lo scolleghi prima.',
    OAUTH_IDENTITY_TAKEN:
        'Questo account è già collegato a un altro account Messora.',
    PASSKEY_EXISTS: 'Questa passkey è già registrata.',
    PASSKEY_LIMIT: 'Ha raggiunto il limite di passkey. Ne rimuova una prima.',
    SCOPE_NOT_ALLOWED: 'Questo ambito della chiave API non è consentito.',
    SELF_MODIFICATION: 'Non può modificare il proprio ruolo o stato.',
    USER_EXISTS: 'Esiste già un utente con questo indirizzo e-mail.',
    MAIL_UNAVAILABLE: 'Le impostazioni e-mail non sono disponibili.',
    STORAGE_UNAVAILABLE: 'L’archiviazione dei file non è disponibile.',
    SUPPORT_TICKET_MERGED:
        'Questa richiesta è stata unita a un’altra; prosegua lì.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Una richiesta può essere valutata solo quando è risolta o chiusa.',
    DELIVERY_IN_PROGRESS: 'Una consegna è in corso. Riprovi a breve.',
    ASSET_IN_USE:
        'Questo file è ancora usato da campagne, automazioni o offerte.',
    VALIDATION_FAILED: 'Controlli i campi evidenziati.',
    /** Other validation errors and conflicts: the API's own English text. */
    rejected: '{message}',
    conflict: '{message}',
    contactLimit:
        'Lo spazio di lavoro ha raggiunto il limite di contatti ({used} di {limit}). Chieda a un proprietario dello spazio di lavoro di liberare spazio prima di aggiungere nuove persone.',
    contactLimitShort:
        'Lo spazio di lavoro ha raggiunto il limite di contatti.',
    planLimit: 'Lo spazio di lavoro ha raggiunto un limite del suo piano.',
    featureLocked: 'Non incluso nel piano dello spazio di lavoro.',
    EXTENSION_NOT_ACTIVE:
        'Questa estensione non è attiva nel Suo spazio di lavoro.',
    EXTENSION_NOT_OFFERED:
        'Questa estensione non è inclusa nel piano del Suo spazio di lavoro.',
    EXTENSION_REQUIRES:
        'Installi prima le estensioni di cui questa ha bisogno.',
    EXTENSION_PURCHASE_REQUIRED:
        'Questa estensione non è inclusa nel piano del Suo spazio di lavoro.',
    EXTENSION_HAS_DEPENDENTS:
        'Altre estensioni installate hanno bisogno di questa; le rimuova prima.',
    extensionNotInstalled:
        'Questa estensione non è installata. Un amministratore può installarla nel Market del pannello web.',
    extensionNotEntitled:
        'Questa estensione non è inclusa nel piano del Suo spazio di lavoro.',
    extensionPaused:
        'Questa estensione è in pausa. Un amministratore può riprenderla nel pannello web.',
    extensionRequiresInactive:
        'Questa estensione ha bisogno di un’altra estensione che non è attiva.',
    ANSWER_WARNINGS:
        'La risposta sembra contenere un prezzo, una data o dati personali. Controlla e conferma.',
    ANSWER_WAITING:
        'Una risposta a questa domanda è in attesa di approvazione. Prima va decisa quella.',
    ANSWER_DECIDED: 'Su questa risposta è già stato deciso.',
    QUESTION_CLOSED: 'Questa domanda è chiusa. Prima riaprila.',
    CONVERSATION_READ_ONLY:
        'Può leggere questa conversazione ma non agire su di essa: è stata trasferita a un altro reparto.',
    DEPARTMENTS_MODE_OFF: 'Completa prima la configurazione dei reparti.',
    CONVERSATION_TAKEN: 'Qualcun altro ha già preso questa conversazione.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Acceda prima con la password per configurare di nuovo l’accesso a due fattori.',
    EMAIL_CODE_INVALID:
        'Il codice non è corretto. Inserisca l’ultimo codice ricevuto per e-mail.',
    EMAIL_CODE_EXPIRED: 'Il codice è scaduto. Ne richieda uno nuovo.',
    EMAIL_SIGN_IN_EXPIRED:
        'Il tentativo di accesso è terminato. Acceda di nuovo.',
    EMAIL_CODE_COOLDOWN:
        'Abbiamo appena inviato un codice. Attenda un momento prima di richiederne un altro.',
    EMAIL_CODE_LIMIT:
        'Sono stati richiesti troppi codici. Riprovi più tardi o acceda in un altro modo.',
    PASSKEYS_UNAVAILABLE:
        'Le passkey non sono disponibili a questo indirizzo. Acceda con la password.',
    PASSKEY_INVALID:
        'Impossibile verificare questa passkey. Riprovi o acceda con la password.',
    REAUTH_REQUIRED: 'Confermi la password per continuare.',
    passkey: {
        none: 'Su questo telefono non c’è una passkey per Messora. Acceda con la password, poi ne aggiunga una in Impostazioni › Sicurezza.',
        exists: 'Questa passkey è già registrata.',
        unsupported:
            'Al momento questo telefono non può salvare passkey. Attivi il blocco schermo e un gestore di password, poi riprovi.',
        failed: 'Non è stato possibile usare la passkey. Riprovi o acceda con la password.',
    },
    LABEL_LIMIT:
        'Uno spazio di lavoro ha al massimo 500 etichette per le campagne.',
    LABEL_EXISTS: 'Un’altra etichetta ha già questo nome.',
    COMPARE_TOO_SLOW:
        'Questo confronto richiede troppo tempo. Riprova tra un momento oppure scegli meno campagne o un periodo più breve.',
    COMPARE_TOO_LARGE:
        'Più di 500 campagne hanno queste etichette. Scelga un periodo più breve.',
    COMPARE_EMPTY: 'Nessuna delle campagne scelte è ancora iniziata.',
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
    ANSWER_REVIEWS_REGION:
        'Nella Sua regione Messora deve prima autorizzarla per la Sua azienda.',
    ANSWER_REVIEW_OBJECTED: 'Ha già contestato questa valutazione.',
    ANSWER_REVIEW_DECIDED: 'Su questa obiezione è già stato deciso.',
    ANSWER_REVIEW_OWN: 'Sulla Sua valutazione decide un’altra persona.',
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
    ROUTINE_NOT_ALLOWED: 'Il Suo ruolo non lo consente.',
    ROUTINE_EXISTS: 'Esiste già. La modifichi invece di aggiungerne un’altra.',
    ROUTINES_FULL: 'Può avere al massimo dieci attività. Ne elimini prima una.',
    ROUTINE_RUNNING: 'È già in esecuzione.',
    MEMORY_OFF:
        'La memoria è disattivata. Può attivarla nelle impostazioni dell’assistente Ora.',
    MEMORY_FULL:
        'Si conservano al massimo cinquanta preferenze. Ne elimini prima una.',
    MEMORY_SENSITIVE:
        'Questo non viene conservato: dati dei clienti, password, numeri personali e dati sensibili come la salute non entrano in memoria.',
    SUGGESTION_DECIDED: 'Su questo suggerimento si è già deciso.',
    AI_PROFILE_CHANGED:
        'Nel frattempo il testo del profilo Ora è cambiato. Riguardi il suggerimento.',
};
export default errors;

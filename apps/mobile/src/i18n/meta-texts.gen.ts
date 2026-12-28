/**
 * What Meta reports about a connected WhatsApp account, in the reader's
 * language: problems with the access or the account (the API's last_error
 * and token warning, English texts) and account events (the overview's
 * alerts, by kind).
 *
 * The source is packages/meta-texts/meta-texts.ts; the web panel and the
 * mobile app use copies of it (make meta-texts). Change the source, never a
 * copy. Something unknown gets an honest general text with its code.
 */
export type MetaTone = 'danger' | 'warning' | 'info' | 'success';

export type MetaText = {
    /** Which entry this is ("token_expired", "unknown" …). */
    kind: string;
    tone: MetaTone;
    title: string;
    body: string;
    /** Meta's error code or event name, shown for what is unknown. */
    code?: string;
    /** Meta's own words (English), where they say more than the text. */
    detail?: string;
};

const LANGUAGES = ['en', 'tr', 'de', 'fr', 'it', 'es'] as const;

/** One text in the order of LANGUAGES. */
type Row = readonly [string, string, string, string, string, string];
type Entry = { tone: MetaTone; title: Row; body: Row };

const REPLACE_TOKEN: Row = [
    'Nothing can be sent until the access token is replaced in the account’s settings. A System User token from Meta’s Business Settings does not expire.',
    'Hesabın ayarlarından erişim anahtarı değiştirilene kadar hiçbir şey gönderilemez. Meta’nın Business Settings sayfasında oluşturulan System User anahtarının süresi dolmaz.',
    'Bis das Zugriffstoken in den Einstellungen des Kontos ersetzt ist, kann nichts gesendet werden. Ein System-User-Token aus den Business Settings von Meta läuft nicht ab.',
    'Aucun envoi n’est possible tant que le jeton d’accès n’a pas été remplacé dans les réglages du compte. Un jeton System User créé dans les Business Settings de Meta n’expire pas.',
    'Non è possibile inviare nulla finché il token di accesso non viene sostituito nelle impostazioni dell’account. Un token System User creato nelle Business Settings di Meta non scade.',
    'No se puede enviar nada hasta que se sustituya el token de acceso en los ajustes de la cuenta. Un token de System User creado en Business Settings de Meta no caduca.',
];

const problems = {
    access_unreadable: {
        tone: 'danger',
        title: [
            'Messora can no longer read the stored access',
            'Messora, kayıtlı erişim iznini artık okuyamıyor',
            'Messora kann den gespeicherten Zugriff nicht mehr lesen',
            'Messora ne peut plus lire l’accès enregistré',
            'Messora non riesce più a leggere l’accesso salvato',
            'Messora ya no puede leer el acceso guardado',
        ],
        body: [
            'Nothing can be sent until the account is connected again. Your conversations, templates and settings stay.',
            'Hesap yeniden bağlanana kadar hiçbir şey gönderilemez. Konuşmalarınız, şablonlarınız ve ayarlarınız kalır.',
            'Bis das Konto erneut verbunden ist, kann nichts gesendet werden. Ihre Unterhaltungen, Vorlagen und Einstellungen bleiben erhalten.',
            'Aucun envoi n’est possible tant que le compte n’est pas reconnecté. Vos conversations, modèles et réglages sont conservés.',
            'Non è possibile inviare nulla finché l’account non viene ricollegato. Conversazioni, modelli e impostazioni restano.',
            'No se puede enviar nada hasta que se vuelva a conectar la cuenta. Sus conversaciones, plantillas y ajustes se conservan.',
        ],
    },
    token_expired: {
        tone: 'danger',
        title: [
            'The access token has expired',
            'Erişim anahtarının süresi doldu',
            'Das Zugriffstoken ist abgelaufen',
            'Le jeton d’accès a expiré',
            'Il token di accesso è scaduto',
            'El token de acceso ha caducado',
        ],
        body: REPLACE_TOKEN,
    },
    token_invalidated: {
        tone: 'danger',
        title: [
            'Meta has withdrawn the access token',
            'Meta erişim anahtarını geçersiz kıldı',
            'Meta hat das Zugriffstoken entzogen',
            'Meta a révoqué le jeton d’accès',
            'Meta ha revocato il token di accesso',
            'Meta ha revocado el token de acceso',
        ],
        body: [
            'This happens after a password change, a sign-out or when the app’s access is removed. Nothing can be sent until the token is replaced in the account’s settings.',
            'Bu, şifre değiştirildiğinde, oturum kapatıldığında ya da uygulamanın erişimi kaldırıldığında olur. Hesabın ayarlarından anahtar değiştirilene kadar hiçbir şey gönderilemez.',
            'Das geschieht nach einer Passwortänderung, einer Abmeldung oder wenn der Zugriff der App entfernt wurde. Bis das Token in den Einstellungen des Kontos ersetzt ist, kann nichts gesendet werden.',
            'Cela arrive après un changement de mot de passe, une déconnexion ou le retrait de l’accès de l’application. Aucun envoi n’est possible tant que le jeton n’a pas été remplacé dans les réglages du compte.',
            'Succede dopo un cambio di password, una disconnessione o la rimozione dell’accesso dell’app. Non è possibile inviare nulla finché il token non viene sostituito nelle impostazioni dell’account.',
            'Ocurre tras cambiar la contraseña, cerrar sesión o retirar el acceso de la aplicación. No se puede enviar nada hasta que se sustituya el token en los ajustes de la cuenta.',
        ],
    },
    token_rejected: {
        tone: 'danger',
        title: [
            'Meta does not accept the access token',
            'Meta erişim anahtarını kabul etmiyor',
            'Meta akzeptiert das Zugriffstoken nicht',
            'Meta refuse le jeton d’accès',
            'Meta non accetta il token di accesso',
            'Meta no acepta el token de acceso',
        ],
        body: REPLACE_TOKEN,
    },
    permission: {
        tone: 'danger',
        title: [
            'The access token lacks a permission',
            'Erişim anahtarının bir izni eksik',
            'Dem Zugriffstoken fehlt eine Berechtigung',
            'Il manque une autorisation au jeton d’accès',
            'Al token di accesso manca un’autorizzazione',
            'Al token de acceso le falta un permiso',
        ],
        body: [
            'It needs whatsapp_business_messaging and whatsapp_business_management, with access to this WhatsApp Business account. Create a new token with both in Meta’s Business Settings.',
            'Bu WhatsApp Business hesabına erişimle birlikte whatsapp_business_messaging ve whatsapp_business_management izinleri gerekir. Meta’nın Business Settings sayfasında iki izni de içeren yeni bir anahtar oluşturun.',
            'Erforderlich sind whatsapp_business_messaging und whatsapp_business_management mit Zugriff auf dieses WhatsApp-Business-Konto. Erstellen Sie in den Business Settings von Meta ein neues Token mit beiden.',
            'Il faut whatsapp_business_messaging et whatsapp_business_management, avec l’accès à ce compte WhatsApp Business. Créez un nouveau jeton avec les deux dans les Business Settings de Meta.',
            'Servono whatsapp_business_messaging e whatsapp_business_management, con accesso a questo account WhatsApp Business. Crei un nuovo token con entrambe nelle Business Settings di Meta.',
            'Necesita whatsapp_business_messaging y whatsapp_business_management, con acceso a esta cuenta de WhatsApp Business. Cree un token nuevo con ambos en Business Settings de Meta.',
        ],
    },
    permission_named: {
        tone: 'danger',
        title: [
            'The access token lacks a permission',
            'Erişim anahtarının bir izni eksik',
            'Dem Zugriffstoken fehlt eine Berechtigung',
            'Il manque une autorisation au jeton d’accès',
            'Al token di accesso manca un’autorizzazione',
            'Al token de acceso le falta un permiso',
        ],
        body: [
            'Missing: {1}. Create a new token with this permission in Meta’s Business Settings.',
            'Eksik olan: {1}. Meta’nın Business Settings sayfasında bu izni içeren yeni bir anahtar oluşturun.',
            'Es fehlt: {1}. Erstellen Sie in den Business Settings von Meta ein neues Token mit dieser Berechtigung.',
            'Autorisation manquante : {1}. Créez un nouveau jeton qui la contient dans les Business Settings de Meta.',
            'Manca: {1}. Crei un nuovo token con questa autorizzazione nelle Business Settings di Meta.',
            'Falta: {1}. Cree un token nuevo con este permiso en Business Settings de Meta.',
        ],
    },
    no_account_access: {
        tone: 'danger',
        title: [
            'The access token does not reach this account',
            'Erişim anahtarı bu hesaba ulaşamıyor',
            'Das Zugriffstoken erreicht dieses Konto nicht',
            'Le jeton d’accès ne donne pas accès à ce compte',
            'Il token di accesso non raggiunge questo account',
            'El token de acceso no llega a esta cuenta',
        ],
        body: [
            'Assign the WhatsApp Business account {1} to the System User in Meta’s Business Settings.',
            'Meta’nın Business Settings sayfasında {1} numaralı WhatsApp Business hesabını System User’a atayın.',
            'Weisen Sie das WhatsApp-Business-Konto {1} in den Business Settings von Meta dem System User zu.',
            'Attribuez le compte WhatsApp Business {1} au System User dans les Business Settings de Meta.',
            'Assegni l’account WhatsApp Business {1} al System User nelle Business Settings di Meta.',
            'Asigne la cuenta de WhatsApp Business {1} al System User en Business Settings de Meta.',
        ],
    },
    restricted: {
        tone: 'danger',
        title: [
            'Meta has restricted this account',
            'Meta bu hesabı kısıtladı',
            'Meta hat dieses Konto eingeschränkt',
            'Meta a restreint ce compte',
            'Meta ha limitato questo account',
            'Meta ha restringido esta cuenta',
        ],
        body: [
            'Open the account in Meta Business Manager: it shows the reason and how to request a review.',
            'Hesabı Meta Business Manager’da açın: nedeni ve incelemenin nasıl isteneceği orada yazar.',
            'Öffnen Sie das Konto im Meta Business Manager: Dort stehen der Grund und der Weg zu einer Überprüfung.',
            'Ouvrez le compte dans Meta Business Manager : la raison et la procédure pour demander un examen y sont indiquées.',
            'Apra l’account in Meta Business Manager: lì trova il motivo e come chiedere una verifica.',
            'Abra la cuenta en Meta Business Manager: allí figuran el motivo y cómo solicitar una revisión.',
        ],
    },
    not_registered: {
        tone: 'danger',
        title: [
            'The number is not registered with WhatsApp yet',
            'Numara henüz WhatsApp’a kayıtlı değil',
            'Die Nummer ist noch nicht bei WhatsApp registriert',
            'Le numéro n’est pas encore enregistré auprès de WhatsApp',
            'Il numero non è ancora registrato su WhatsApp',
            'El número todavía no está registrado en WhatsApp',
        ],
        body: [
            'Register it under Phone numbers in the web panel; then it can send and receive.',
            'Web panelindeki Telefon numaraları sayfasından kaydedin; ardından mesaj gönderip alabilir.',
            'Registrieren Sie sie im Web-Panel unter Telefonnummern; danach kann sie senden und empfangen.',
            'Enregistrez-le dans le panneau web, sous Numéros de téléphone ; il pourra ensuite envoyer et recevoir.',
            'Lo registri nel pannello web, in Numeri di telefono; poi potrà inviare e ricevere.',
            'Regístrelo en el panel web, en Números de teléfono; después podrá enviar y recibir.',
        ],
    },
    disconnected: {
        tone: 'warning',
        title: [
            'This account is disconnected from Meta',
            'Bu hesabın Meta bağlantısı kesildi',
            'Dieses Konto ist von Meta getrennt',
            'Ce compte est déconnecté de Meta',
            'Questo account è scollegato da Meta',
            'Esta cuenta está desconectada de Meta',
        ],
        body: [
            'Connect it again with Meta.',
            'Meta ile yeniden bağlayın.',
            'Verbinden Sie es erneut mit Meta.',
            'Reconnectez-le avec Meta.',
            'Lo colleghi di nuovo con Meta.',
            'Vuelva a conectarla con Meta.',
        ],
    },
    connecting: {
        tone: 'info',
        title: [
            'Connecting is not finished',
            'Bağlantı henüz tamamlanmadı',
            'Die Verbindung ist noch nicht abgeschlossen',
            'La connexion n’est pas terminée',
            'Il collegamento non è completato',
            'La conexión no ha terminado',
        ],
        body: [
            'Finish the steps with Meta in the web panel, or start again there.',
            'Meta ile olan adımları web panelinde tamamlayın ya da oradan yeniden başlayın.',
            'Schließen Sie die Schritte mit Meta im Web-Panel ab oder beginnen Sie dort neu.',
            'Terminez les étapes avec Meta dans le panneau web, ou recommencez-les.',
            'Completi i passaggi con Meta nel pannello web, oppure ricominci da lì.',
            'Termine los pasos con Meta en el panel web o empiece de nuevo allí.',
        ],
    },
    token_expires: {
        tone: 'warning',
        title: [
            'The access token expires on {1}',
            'Erişim anahtarının süresi {1} tarihinde doluyor',
            'Das Zugriffstoken läuft am {1} ab',
            'Le jeton d’accès expire le {1}',
            'Il token di accesso scade il {1}',
            'El token de acceso caduca el {1}',
        ],
        body: [
            'After that nothing can be sent. Replace it before then with a System User token (Meta Business Settings, System users, Generate token), which does not expire.',
            'Bu tarihten sonra hiçbir şey gönderilemez. Öncesinde yerine süresi dolmayan bir System User anahtarı koyun (Meta Business Settings, System users, Generate token).',
            'Danach kann nichts mehr gesendet werden. Ersetzen Sie es vorher durch ein System-User-Token (Meta Business Settings, System users, Generate token), das nicht abläuft.',
            'Après cette date, plus aucun envoi n’est possible. Remplacez-le avant par un jeton System User (Meta Business Settings, System users, Generate token), qui n’expire pas.',
            'Dopo quella data non è possibile inviare nulla. Lo sostituisca prima con un token System User (Meta Business Settings, System users, Generate token), che non scade.',
            'Después no se podrá enviar nada. Sustitúyalo antes por un token de System User (Meta Business Settings, System users, Generate token), que no caduca.',
        ],
    },
    expiry_unknown: {
        tone: 'warning',
        title: [
            'It is not known when the access token expires',
            'Erişim anahtarının ne zaman dolacağı bilinmiyor',
            'Es ist nicht bekannt, wann das Zugriffstoken abläuft',
            'La date d’expiration du jeton d’accès est inconnue',
            'Non si sa quando scade il token di accesso',
            'No se sabe cuándo caduca el token de acceso',
        ],
        body: [
            'Meta did not report it, so there can be no warning beforehand. Use a System User token, or add the App ID and App secret to the account.',
            'Meta bunu bildirmediği için önceden uyarı verilemez. System User anahtarı kullanın ya da hesaba App ID ile App secret ekleyin.',
            'Meta hat es nicht mitgeteilt, daher ist keine Warnung im Voraus möglich. Verwenden Sie ein System-User-Token oder fügen Sie dem Konto App ID und App secret hinzu.',
            'Meta ne l’a pas indiquée : aucun avertissement préalable n’est donc possible. Utilisez un jeton System User, ou ajoutez l’App ID et l’App secret au compte.',
            'Meta non l’ha comunicato, quindi non è possibile avvisare prima. Usi un token System User, oppure aggiunga App ID e App secret all’account.',
            'Meta no lo ha comunicado, así que no es posible avisar antes. Utilice un token de System User o añada el App ID y el App secret a la cuenta.',
        ],
    },
    busy: {
        tone: 'warning',
        title: [
            'Meta is slowing requests down',
            'Meta istekleri yavaşlatıyor',
            'Meta bremst die Anfragen',
            'Meta ralentit les requêtes',
            'Meta sta rallentando le richieste',
            'Meta está ralentizando las solicitudes',
        ],
        body: [
            'Too much was asked of Meta in a short time. It is tried again by itself; there is nothing to do.',
            'Kısa sürede Meta’ya çok fazla istek gitti. Kendiliğinden yeniden denenir; bir şey yapmanız gerekmez.',
            'In kurzer Zeit gingen zu viele Anfragen an Meta. Der Vorgang wird von selbst wiederholt; Sie müssen nichts tun.',
            'Trop de requêtes ont été envoyées à Meta en peu de temps. Une nouvelle tentative a lieu d’elle-même ; vous n’avez rien à faire.',
            'Sono state inviate troppe richieste a Meta in poco tempo. Il tentativo viene ripetuto da solo; non deve fare nulla.',
            'Se han enviado demasiadas solicitudes a Meta en poco tiempo. Se vuelve a intentar solo; no tiene que hacer nada.',
        ],
    },
    meta_down: {
        tone: 'warning',
        title: [
            'Meta had a temporary fault',
            'Meta’da geçici bir arıza oldu',
            'Bei Meta gab es eine vorübergehende Störung',
            'Meta a rencontré une panne temporaire',
            'Meta ha avuto un guasto temporaneo',
            'Meta tuvo un fallo temporal',
        ],
        body: [
            'It usually passes within minutes. Check again later if it stays.',
            'Genellikle birkaç dakikada geçer. Sürerse daha sonra yeniden kontrol edin.',
            'Das geht meist nach wenigen Minuten vorbei. Prüfen Sie später erneut, falls es bleibt.',
            'Cela passe en général en quelques minutes. Vérifiez de nouveau plus tard si cela persiste.',
            'Di solito passa in pochi minuti. Se persiste, controlli di nuovo più tardi.',
            'Suele pasar en unos minutos. Si persiste, compruébelo de nuevo más tarde.',
        ],
    },
    unknown: {
        tone: 'danger',
        title: [
            'Meta reported a problem',
            'Meta bir sorun bildirdi',
            'Meta hat ein Problem gemeldet',
            'Meta a signalé un problème',
            'Meta ha segnalato un problema',
            'Meta ha comunicado un problema',
        ],
        body: [
            'We have no explanation for this one yet. Open the account in Meta Business Manager, or write to support and include the code.',
            'Bunun için henüz bir açıklamamız yok. Hesabı Meta Business Manager’da açın ya da kodu ekleyerek desteğe yazın.',
            'Dafür haben wir noch keine Erklärung. Öffnen Sie das Konto im Meta Business Manager oder schreiben Sie dem Support und geben Sie den Code an.',
            'Nous n’avons pas encore d’explication pour celui-ci. Ouvrez le compte dans Meta Business Manager, ou écrivez à l’assistance en indiquant le code.',
            'Per questo non abbiamo ancora una spiegazione. Apra l’account in Meta Business Manager, oppure scriva all’assistenza indicando il codice.',
            'Todavía no tenemos una explicación para este. Abra la cuenta en Meta Business Manager o escriba a soporte e incluya el código.',
        ],
    },
} satisfies Record<string, Entry>;

type Problem = keyof typeof problems;

/**
 * The API's texts (modules/whatsapp/errors.go AccountProblemReason,
 * modules/channels token.go and onboarding.go). Groups fill {1}.
 */
const PROBLEM_TEXTS: readonly (readonly [RegExp, Problem])[] = [
    [
        /^The stored access of this account can no longer be read/,
        'access_unreadable',
    ],
    [/^The access token has expired\b/, 'token_expired'],
    [/^The access token was invalidated\b/, 'token_invalidated'],
    [/^Meta rejected the access token\b/, 'token_rejected'],
    [
        /^Meta says this access token is not valid(?:: (.+?))?\. Create/s,
        'token_rejected',
    ],
    [/^The access token lacks a permission\b/, 'permission'],
    [/^The access token lacks the permission (.+)\.$/, 'permission_named'],
    [
        /^The access token has no access to WhatsApp Business Account (\S+);/,
        'no_account_access',
    ],
    [/^Meta has restricted this WhatsApp Business Account\b/, 'restricted'],
    [
        /^The phone number is not registered for the Cloud API\b/,
        'not_registered',
    ],
    [/^Disconnected from Messora's Meta app\b/, 'disconnected'],
    [/^Connecting through Messora's Meta app\b/, 'connecting'],
    [/^This token expires on (\d{4}-\d{2}-\d{2})\b/, 'token_expires'],
    [
        /^The access token of ".*" expires on (\d{4}-\d{2}-\d{2})\b/s,
        'token_expires',
    ],
    [/^Meta did not report this token's expiry\b/, 'expiry_unknown'],
];

/** Meta's error codes (a stored "meta api error 131056 (http 400): …"). */
const PROBLEM_CODES: Record<string, Problem> = {
    '2': 'meta_down',
    '4': 'busy',
    '10': 'permission',
    '190': 'token_rejected',
    '368': 'restricted',
    '80007': 'busy',
    '130429': 'busy',
    '131000': 'meta_down',
    '131016': 'meta_down',
    '131031': 'restricted',
    '131045': 'not_registered',
    '131056': 'busy',
    '133004': 'meta_down',
};

const events = {
    template_change: {
        tone: 'info',
        title: [
            'A message template changed',
            'Bir mesaj şablonu değişti',
            'Eine Nachrichtenvorlage hat sich geändert',
            'Un modèle de message a changé',
            'Un modello di messaggio è cambiato',
            'Una plantilla de mensaje ha cambiado',
        ],
        body: [
            'Meta updated its review status or quality. Open Templates to see it.',
            'Meta, inceleme durumunu ya da kalitesini güncelledi. Görmek için Şablonlar’ı açın.',
            'Meta hat den Prüfstatus oder die Qualität aktualisiert. Sie sehen es unter Vorlagen.',
            'Meta a mis à jour son statut d’examen ou sa qualité. Ouvrez Modèles pour le voir.',
            'Meta ha aggiornato lo stato della verifica o la qualità. Lo trova in Modelli.',
            'Meta ha actualizado su estado de revisión o su calidad. Lo verá en Plantillas.',
        ],
    },
    template_approved: {
        tone: 'success',
        title: [
            'Template approved: {1}',
            'Şablon onaylandı: {1}',
            'Vorlage genehmigt: {1}',
            'Modèle approuvé : {1}',
            'Modello approvato: {1}',
            'Plantilla aprobada: {1}',
        ],
        body: [
            'It can be sent now.',
            'Artık gönderilebilir.',
            'Sie kann jetzt gesendet werden.',
            'Il peut désormais être envoyé.',
            'Ora può essere inviato.',
            'Ya se puede enviar.',
        ],
    },
    template_rejected: {
        tone: 'danger',
        title: [
            'Template rejected: {1}',
            'Şablon reddedildi: {1}',
            'Vorlage abgelehnt: {1}',
            'Modèle refusé : {1}',
            'Modello rifiutato: {1}',
            'Plantilla rechazada: {1}',
        ],
        body: [
            'Open it to see Meta’s reason, change it and submit it again.',
            'Meta’nın nedenini görmek için açın, düzeltip yeniden gönderin.',
            'Öffnen Sie sie, um Metas Begründung zu sehen, ändern Sie sie und reichen Sie sie erneut ein.',
            'Ouvrez-le pour voir la raison de Meta, modifiez-le et soumettez-le de nouveau.',
            'Lo apra per vedere il motivo di Meta, lo modifichi e lo invii di nuovo.',
            'Ábrala para ver el motivo de Meta, cámbiela y envíela de nuevo.',
        ],
    },
    template_paused: {
        tone: 'warning',
        title: [
            'Meta paused a template: {1}',
            'Meta bir şablonu duraklattı: {1}',
            'Meta hat eine Vorlage pausiert: {1}',
            'Meta a mis un modèle en pause : {1}',
            'Meta ha messo in pausa un modello: {1}',
            'Meta ha pausado una plantilla: {1}',
        ],
        body: [
            'Recipients reacted badly to it. Until Meta lifts the pause it cannot be sent.',
            'Alıcılardan olumsuz tepki geldi. Meta duraklatmayı kaldırana kadar gönderilemez.',
            'Empfänger haben negativ darauf reagiert. Bis Meta die Pause aufhebt, kann sie nicht gesendet werden.',
            'Les destinataires y ont mal réagi. Il ne peut pas être envoyé tant que Meta n’a pas levé la pause.',
            'I destinatari hanno reagito male. Finché Meta non toglie la pausa non può essere inviato.',
            'Los destinatarios reaccionaron mal. Hasta que Meta levante la pausa no se puede enviar.',
        ],
    },
    template_disabled: {
        tone: 'danger',
        title: [
            'Meta disabled a template: {1}',
            'Meta bir şablonu devre dışı bıraktı: {1}',
            'Meta hat eine Vorlage deaktiviert: {1}',
            'Meta a désactivé un modèle : {1}',
            'Meta ha disattivato un modello: {1}',
            'Meta ha desactivado una plantilla: {1}',
        ],
        body: [
            'It can no longer be sent. Use another template.',
            'Artık gönderilemez. Başka bir şablon kullanın.',
            'Sie kann nicht mehr gesendet werden. Verwenden Sie eine andere Vorlage.',
            'Il ne peut plus être envoyé. Utilisez un autre modèle.',
            'Non può più essere inviato. Usi un altro modello.',
            'Ya no se puede enviar. Utilice otra plantilla.',
        ],
    },
    template_pending: {
        tone: 'info',
        title: [
            'Meta is reviewing a template: {1}',
            'Meta bir şablonu inceliyor: {1}',
            'Meta prüft eine Vorlage: {1}',
            'Meta examine un modèle : {1}',
            'Meta sta verificando un modello: {1}',
            'Meta está revisando una plantilla: {1}',
        ],
        body: [
            'The result arrives by itself, usually within a day.',
            'Sonuç, genellikle bir gün içinde, kendiliğinden gelir.',
            'Das Ergebnis kommt von selbst, meist innerhalb eines Tages.',
            'Le résultat arrive de lui-même, en général en une journée.',
            'Il risultato arriva da solo, di solito entro un giorno.',
            'El resultado llega solo, normalmente en un día.',
        ],
    },
    template_quality_low: {
        tone: 'warning',
        title: [
            'A template’s quality dropped: {1}',
            'Bir şablonun kalitesi düştü: {1}',
            'Die Qualität einer Vorlage ist gesunken: {1}',
            'La qualité d’un modèle a baissé : {1}',
            'La qualità di un modello è scesa: {1}',
            'La calidad de una plantilla ha bajado: {1}',
        ],
        body: [
            'Recipients block or report it. Send it only to people who expect it, or Meta may pause it.',
            'Alıcılar engelliyor ya da şikâyet ediyor. Yalnızca bekleyen kişilere gönderin; aksi hâlde Meta duraklatabilir.',
            'Empfänger blockieren oder melden sie. Senden Sie sie nur an Personen, die sie erwarten, sonst pausiert Meta sie möglicherweise.',
            'Des destinataires le bloquent ou le signalent. Ne l’envoyez qu’aux personnes qui l’attendent, sinon Meta peut le mettre en pause.',
            'I destinatari lo bloccano o lo segnalano. Lo invii solo a chi se lo aspetta, altrimenti Meta può metterlo in pausa.',
            'Los destinatarios la bloquean o la denuncian. Envíela solo a quien la espera; si no, Meta puede pausarla.',
        ],
    },
    template_quality_good: {
        tone: 'success',
        title: [
            'A template’s quality improved: {1}',
            'Bir şablonun kalitesi yükseldi: {1}',
            'Die Qualität einer Vorlage ist gestiegen: {1}',
            'La qualité d’un modèle s’est améliorée : {1}',
            'La qualità di un modello è migliorata: {1}',
            'La calidad de una plantilla ha mejorado: {1}',
        ],
        body: [
            'Recipients react well to it.',
            'Alıcılardan iyi tepki geliyor.',
            'Empfänger reagieren gut darauf.',
            'Les destinataires y réagissent bien.',
            'I destinatari reagiscono bene.',
            'Los destinatarios reaccionan bien.',
        ],
    },
    quality_low: {
        tone: 'danger',
        title: [
            'The number’s quality is low',
            'Numaranın kalitesi düşük',
            'Die Qualität der Nummer ist niedrig',
            'La qualité du numéro est basse',
            'La qualità del numero è bassa',
            'La calidad del número es baja',
        ],
        body: [
            'Many recipients block or report its messages. Send less and only to people who agreed to hear from you; otherwise Meta may lower the limit.',
            'Birçok alıcı mesajları engelliyor ya da şikâyet ediyor. Daha az ve yalnızca izin verenlere gönderin; aksi hâlde Meta limiti düşürebilir.',
            'Viele Empfänger blockieren oder melden die Nachrichten. Senden Sie weniger und nur an Personen, die zugestimmt haben; sonst senkt Meta möglicherweise das Limit.',
            'De nombreux destinataires bloquent ou signalent ses messages. Envoyez moins, et seulement aux personnes qui ont donné leur accord ; sinon Meta peut abaisser la limite.',
            'Molti destinatari bloccano o segnalano i messaggi. Invii di meno e solo a chi ha dato il consenso; altrimenti Meta può abbassare il limite.',
            'Muchos destinatarios bloquean o denuncian sus mensajes. Envíe menos y solo a quien haya aceptado; si no, Meta puede bajar el límite.',
        ],
    },
    quality_medium: {
        tone: 'warning',
        title: [
            'The number’s quality is medium',
            'Numaranın kalitesi orta',
            'Die Qualität der Nummer ist mittel',
            'La qualité du numéro est moyenne',
            'La qualità del numero è media',
            'La calidad del número es media',
        ],
        body: [
            'Some recipients block or report its messages. Check who receives your campaigns before it drops further.',
            'Bazı alıcılar mesajları engelliyor ya da şikâyet ediyor. Daha da düşmeden kampanyaların kimlere gittiğini gözden geçirin.',
            'Einige Empfänger blockieren oder melden die Nachrichten. Prüfen Sie, wer Ihre Kampagnen erhält, bevor sie weiter sinkt.',
            'Certains destinataires bloquent ou signalent ses messages. Vérifiez qui reçoit vos campagnes avant qu’elle ne baisse encore.',
            'Alcuni destinatari bloccano o segnalano i messaggi. Controlli chi riceve le Sue campagne prima che scenda ancora.',
            'Algunos destinatarios bloquean o denuncian sus mensajes. Revise quién recibe sus campañas antes de que baje más.',
        ],
    },
    quality_good: {
        tone: 'success',
        title: [
            'The number’s quality is high again',
            'Numaranın kalitesi yeniden yüksek',
            'Die Qualität der Nummer ist wieder hoch',
            'La qualité du numéro est de nouveau élevée',
            'La qualità del numero è di nuovo alta',
            'La calidad del número vuelve a ser alta',
        ],
        body: [
            'Recipients react well to its messages.',
            'Alıcılar mesajlara iyi tepki veriyor.',
            'Empfänger reagieren gut auf die Nachrichten.',
            'Les destinataires réagissent bien à ses messages.',
            'I destinatari reagiscono bene ai messaggi.',
            'Los destinatarios reaccionan bien a sus mensajes.',
        ],
    },
    name_approved: {
        tone: 'success',
        title: [
            'Meta approved the number’s display name',
            'Meta numaranın görünen adını onayladı',
            'Meta hat den Anzeigenamen der Nummer genehmigt',
            'Meta a approuvé le nom affiché du numéro',
            'Meta ha approvato il nome visualizzato del numero',
            'Meta ha aprobado el nombre visible del número',
        ],
        body: [
            'Messora registers the number again so that the name takes effect. A number connected with your own Meta app must be registered again there within 14 days.',
            'Adın geçerli olması için Messora numarayı yeniden kaydeder. Kendi Meta uygulamanızla bağlanan numarayı 14 gün içinde orada yeniden kaydedin.',
            'Messora registriert die Nummer erneut, damit der Name gilt. Eine mit Ihrer eigenen Meta-App verbundene Nummer müssen Sie dort innerhalb von 14 Tagen erneut registrieren.',
            'Messora enregistre de nouveau le numéro pour que le nom prenne effet. Un numéro connecté avec votre propre application Meta doit y être réenregistré sous 14 jours.',
            'Messora registra di nuovo il numero perché il nome abbia effetto. Un numero collegato con la Sua app Meta va registrato di nuovo lì entro 14 giorni.',
            'Messora vuelve a registrar el número para que el nombre surta efecto. Un número conectado con su propia aplicación de Meta debe volver a registrarse allí en un plazo de 14 días.',
        ],
    },
    name_rejected: {
        tone: 'danger',
        title: [
            'Meta rejected the number’s display name',
            'Meta numaranın görünen adını reddetti',
            'Meta hat den Anzeigenamen der Nummer abgelehnt',
            'Meta a refusé le nom affiché du numéro',
            'Meta ha rifiutato il nome visualizzato del numero',
            'Meta ha rechazado el nombre visible del número',
        ],
        body: [
            'Change it in WhatsApp Manager under Account tools, Phone numbers.',
            'WhatsApp Manager’da Hesap araçları, Telefon numaraları altında değiştirin.',
            'Ändern Sie ihn im WhatsApp Manager unter Konto-Tools, Telefonnummern.',
            'Modifiez-le dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
            'Lo modifichi in WhatsApp Manager, in Strumenti dell’account, Numeri di telefono.',
            'Cámbielo en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
        ],
    },
    quality_change: {
        tone: 'info',
        title: [
            'The number’s quality changed',
            'Numaranın kalitesi değişti',
            'Die Qualität der Nummer hat sich geändert',
            'La qualité du numéro a changé',
            'La qualità del numero è cambiata',
            'La calidad del número ha cambiado',
        ],
        body: [
            'The current rating is under Phone numbers.',
            'Güncel değer Telefon numaraları sayfasında.',
            'Die aktuelle Bewertung steht unter Telefonnummern.',
            'La note actuelle figure sous Numéros de téléphone.',
            'La valutazione attuale è in Numeri di telefono.',
            'La valoración actual está en Números de teléfono.',
        ],
    },
    limit_raised: {
        tone: 'success',
        title: [
            'Meta raised the messaging limit',
            'Meta mesaj limitini yükseltti',
            'Meta hat das Nachrichtenlimit erhöht',
            'Meta a relevé la limite d’envoi',
            'Meta ha alzato il limite di messaggi',
            'Meta ha subido el límite de mensajes',
        ],
        body: [
            'You can now write to more people within 24 hours.',
            'Artık 24 saat içinde daha fazla kişiye yazabilirsiniz.',
            'Sie können jetzt innerhalb von 24 Stunden mehr Personen anschreiben.',
            'Vous pouvez désormais écrire à plus de personnes en 24 heures.',
            'Ora può scrivere a più persone in 24 ore.',
            'Ahora puede escribir a más personas en 24 horas.',
        ],
    },
    limit_lowered: {
        tone: 'warning',
        title: [
            'Meta lowered the messaging limit',
            'Meta mesaj limitini düşürdü',
            'Meta hat das Nachrichtenlimit gesenkt',
            'Meta a abaissé la limite d’envoi',
            'Meta ha abbassato il limite di messaggi',
            'Meta ha bajado el límite de mensajes',
        ],
        body: [
            'You can write to fewer people within 24 hours. Better quality raises it again.',
            '24 saat içinde daha az kişiye yazabilirsiniz. Kalite yükseldikçe limit yeniden artar.',
            'Sie können innerhalb von 24 Stunden weniger Personen anschreiben. Bessere Qualität hebt es wieder an.',
            'Vous pouvez écrire à moins de personnes en 24 heures. Une meilleure qualité la relève.',
            'Può scrivere a meno persone in 24 ore. Una qualità migliore lo rialza.',
            'Puede escribir a menos personas en 24 horas. Una mejor calidad lo vuelve a subir.',
        ],
    },
    limit_changed: {
        tone: 'info',
        title: [
            'Meta updated the messaging limit',
            'Meta mesaj limitini güncelledi',
            'Meta hat das Nachrichtenlimit aktualisiert',
            'Meta a mis à jour la limite d’envoi',
            'Meta ha aggiornato il limite di messaggi',
            'Meta ha actualizado el límite de mensajes',
        ],
        body: [
            'The current limit is under Phone numbers.',
            'Güncel limit Telefon numaraları sayfasında.',
            'Das aktuelle Limit steht unter Telefonnummern.',
            'La limite actuelle figure sous Numéros de téléphone.',
            'Il limite attuale è in Numeri di telefono.',
            'El límite actual está en Números de teléfono.',
        ],
    },
    throughput_raised: {
        tone: 'success',
        title: [
            'The number can send faster now',
            'Numara artık daha hızlı gönderebilir',
            'Die Nummer kann jetzt schneller senden',
            'Le numéro peut désormais envoyer plus vite',
            'Il numero ora può inviare più velocemente',
            'El número ya puede enviar más rápido',
        ],
        body: [
            'Meta raised its messages per second.',
            'Meta saniye başına mesaj sayısını artırdı.',
            'Meta hat die Nachrichten pro Sekunde erhöht.',
            'Meta a augmenté son nombre de messages par seconde.',
            'Meta ha aumentato i messaggi al secondo.',
            'Meta ha aumentado sus mensajes por segundo.',
        ],
    },
    account_restricted: {
        tone: 'danger',
        title: [
            'Meta restricted the account',
            'Meta hesabı kısıtladı',
            'Meta hat das Konto eingeschränkt',
            'Meta a restreint le compte',
            'Meta ha limitato l’account',
            'Meta ha restringido la cuenta',
        ],
        body: [
            'Sending may be limited. Meta Business Manager shows the reason and how to request a review.',
            'Gönderim kısıtlanmış olabilir. Neden ve inceleme isteği Meta Business Manager’da.',
            'Das Senden ist möglicherweise eingeschränkt. Grund und Überprüfung finden Sie im Meta Business Manager.',
            'L’envoi peut être limité. Meta Business Manager indique la raison et comment demander un examen.',
            'L’invio può essere limitato. Meta Business Manager mostra il motivo e come chiedere una verifica.',
            'El envío puede estar limitado. Meta Business Manager muestra el motivo y cómo pedir una revisión.',
        ],
    },
    account_violation: {
        tone: 'danger',
        title: [
            'Meta reported a policy violation',
            'Meta bir politika ihlali bildirdi',
            'Meta hat einen Richtlinienverstoß gemeldet',
            'Meta a signalé une infraction à ses règles',
            'Meta ha segnalato una violazione delle norme',
            'Meta ha comunicado una infracción de sus políticas',
        ],
        body: [
            'Read it in Meta Business Manager and act on it: repeated violations lead to restrictions.',
            'Meta Business Manager’da okuyup gereğini yapın: tekrarlanan ihlaller kısıtlamaya yol açar.',
            'Lesen Sie die Meldung im Meta Business Manager und handeln Sie: Wiederholte Verstöße führen zu Einschränkungen.',
            'Consultez-la dans Meta Business Manager et agissez : des infractions répétées entraînent des restrictions.',
            'La legga in Meta Business Manager e intervenga: violazioni ripetute portano a limitazioni.',
            'Léala en Meta Business Manager y actúe: las infracciones repetidas llevan a restricciones.',
        ],
    },
    account_disabled: {
        tone: 'danger',
        title: [
            'Meta changed whether the account is disabled',
            'Meta hesabın devre dışı durumunu değiştirdi',
            'Meta hat die Sperrung des Kontos geändert',
            'Meta a modifié la désactivation du compte',
            'Meta ha modificato la disattivazione dell’account',
            'Meta ha cambiado la desactivación de la cuenta',
        ],
        body: [
            'Check the account in Meta Business Manager: while it is disabled nothing can be sent.',
            'Hesabı Meta Business Manager’da kontrol edin: devre dışıyken hiçbir şey gönderilemez.',
            'Prüfen Sie das Konto im Meta Business Manager: Solange es gesperrt ist, kann nichts gesendet werden.',
            'Vérifiez le compte dans Meta Business Manager : tant qu’il est désactivé, aucun envoi n’est possible.',
            'Controlli l’account in Meta Business Manager: finché è disattivato non è possibile inviare nulla.',
            'Compruebe la cuenta en Meta Business Manager: mientras esté desactivada no se puede enviar nada.',
        ],
    },
    account_removed: {
        tone: 'danger',
        title: [
            'The account is no longer connected at Meta',
            'Hesabın Meta tarafındaki bağlantısı kalktı',
            'Das Konto ist bei Meta nicht mehr verbunden',
            'Le compte n’est plus connecté chez Meta',
            'L’account non è più collegato presso Meta',
            'La cuenta ya no está conectada en Meta',
        ],
        body: [
            'It was deleted there, or access to it was removed. Connect it again to go on sending.',
            'Orada silindi ya da erişimi kaldırıldı. Göndermeye devam etmek için yeniden bağlayın.',
            'Es wurde dort gelöscht oder der Zugriff wurde entfernt. Verbinden Sie es erneut, um weiter zu senden.',
            'Il y a été supprimé, ou son accès a été retiré. Reconnectez-le pour continuer à envoyer.',
            'È stato eliminato lì, oppure è stato rimosso l’accesso. Lo colleghi di nuovo per continuare a inviare.',
            'Se eliminó allí o se retiró el acceso. Vuelva a conectarla para seguir enviando.',
        ],
    },
    account_connected: {
        tone: 'success',
        title: [
            'The account is connected at Meta',
            'Hesap Meta tarafında bağlandı',
            'Das Konto ist bei Meta verbunden',
            'Le compte est connecté chez Meta',
            'L’account è collegato presso Meta',
            'La cuenta está conectada en Meta',
        ],
        body: [
            'Meta confirmed the connection.',
            'Meta bağlantıyı onayladı.',
            'Meta hat die Verbindung bestätigt.',
            'Meta a confirmé la connexion.',
            'Meta ha confermato il collegamento.',
            'Meta ha confirmado la conexión.',
        ],
    },
    account_verified: {
        tone: 'success',
        title: [
            'Meta verified the account',
            'Meta hesabı doğruladı',
            'Meta hat das Konto verifiziert',
            'Meta a vérifié le compte',
            'Meta ha verificato l’account',
            'Meta ha verificado la cuenta',
        ],
        body: [
            'Nothing to do.',
            'Yapmanız gereken bir şey yok.',
            'Sie müssen nichts tun.',
            'Vous n’avez rien à faire.',
            'Non deve fare nulla.',
            'No tiene que hacer nada.',
        ],
    },
    account_updated: {
        tone: 'info',
        title: [
            'Meta updated the account',
            'Meta hesabı güncelledi',
            'Meta hat das Konto aktualisiert',
            'Meta a mis à jour le compte',
            'Meta ha aggiornato l’account',
            'Meta ha actualizado la cuenta',
        ],
        body: [
            'The details are in Meta Business Manager.',
            'Ayrıntılar Meta Business Manager’da.',
            'Die Einzelheiten stehen im Meta Business Manager.',
            'Les détails sont dans Meta Business Manager.',
            'I dettagli sono in Meta Business Manager.',
            'Los detalles están en Meta Business Manager.',
        ],
    },
    unknown: {
        tone: 'info',
        title: [
            'Meta sent a notice about the account',
            'Meta hesapla ilgili bir bildirim gönderdi',
            'Meta hat einen Hinweis zum Konto gesendet',
            'Meta a envoyé un avis concernant le compte',
            'Meta ha inviato un avviso sull’account',
            'Meta ha enviado un aviso sobre la cuenta',
        ],
        body: [
            'We have no explanation for this kind yet. Meta Business Manager shows more.',
            'Bu tür için henüz bir açıklamamız yok. Ayrıntılar Meta Business Manager’da.',
            'Für diese Art haben wir noch keine Erklärung. Mehr steht im Meta Business Manager.',
            'Nous n’avons pas encore d’explication pour ce type d’avis. Meta Business Manager en dit plus.',
            'Per questo tipo non abbiamo ancora una spiegazione. Meta Business Manager mostra di più.',
            'Todavía no tenemos una explicación para este tipo. Meta Business Manager muestra más.',
        ],
    },
} satisfies Record<string, Entry>;

type AccountEvent = keyof typeof events;

const EVENT_KINDS: Record<string, AccountEvent> = {
    'phone_number_quality_update.flagged': 'quality_low',
    'phone_number_quality_update.unflagged': 'quality_good',
    'phone_number_quality_update.upgrade': 'limit_raised',
    'phone_number_quality_update.downgrade': 'limit_lowered',
    'phone_number_quality_update.throughput_upgrade': 'throughput_raised',
    'phone_number_quality_update.onboarding': 'limit_changed',
    'phone_number_name_update.approved': 'name_approved',
    'phone_number_name_update.rejected': 'name_rejected',
    'phone_number_name_update.declined': 'name_rejected',
    business_capability_update: 'limit_changed',
    'account_update.account_restriction': 'account_restricted',
    'account_update.account_violation': 'account_violation',
    'account_update.disabled_update': 'account_disabled',
    'account_update.account_deleted': 'account_removed',
    'account_update.account_offboarded': 'account_removed',
    'account_update.partner_removed': 'account_removed',
    'account_update.partner_app_uninstalled': 'account_removed',
    'account_update.account_reconnected': 'account_connected',
    'account_update.partner_added': 'account_connected',
    'account_update.partner_app_installed': 'account_connected',
    'account_update.verified_account': 'account_verified',
};

const TEMPLATE_STATUS: Record<string, AccountEvent> = {
    APPROVED: 'template_approved',
    REINSTATED: 'template_approved',
    REJECTED: 'template_rejected',
    PAUSED: 'template_paused',
    DISABLED: 'template_disabled',
    PENDING: 'template_pending',
    IN_APPEAL: 'template_pending',
};

const TEMPLATE_QUALITY: Record<string, AccountEvent> = {
    GREEN: 'template_quality_good',
    YELLOW: 'template_quality_low',
    RED: 'template_quality_low',
};

const NUMBER_QUALITY: Record<string, AccountEvent> = {
    GREEN: 'quality_good',
    YELLOW: 'quality_medium',
    RED: 'quality_low',
};

function pick(row: Row, locale: string, fill = ''): string {
    const i = (LANGUAGES as readonly string[]).indexOf(locale.slice(0, 2));
    return row[i < 0 ? 0 : i]!.replace('{1}', () => fill);
}

function longDate(iso: string, locale: string): string {
    return new Intl.DateTimeFormat(locale.startsWith('en') ? 'en-GB' : locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${iso}T00:00:00Z`));
}

/** A problem or warning the API stored with a WhatsApp account. */
export function metaProblem(locale: string, raw: string): MetaText {
    const text = raw.trim();
    const build = (
        kind: Problem,
        fill = '',
        extra?: { code?: string; detail?: string },
    ): MetaText => ({
        kind,
        tone: problems[kind].tone,
        title: pick(problems[kind].title as unknown as Row, locale, fill),
        body: pick(problems[kind].body as unknown as Row, locale, fill),
        ...extra,
    });
    for (const [re, kind] of PROBLEM_TEXTS) {
        const m = re.exec(text);
        if (!m) continue;
        const value = m[1] ?? '';
        if (kind === 'token_expires')
            return build(kind, longDate(value, locale));
        if (kind === 'token_rejected')
            return build(kind, '', value ? { detail: value } : undefined);
        return build(
            kind,
            kind === 'permission_named'
                ? value.replaceAll(' and ', ', ')
                : value,
        );
    }
    const api = /^meta api error (\d+) \(http \d+\): ?(.*)$/s.exec(text);
    if (api) {
        const code = api[1]!;
        const n = Number(code);
        const known =
            PROBLEM_CODES[code] ??
            (n >= 200 && n <= 299 ? 'permission' : undefined);
        return build(known ?? 'unknown', '', {
            code,
            ...(known ? {} : api[2] ? { detail: api[2] } : {}),
        });
    }
    return build('unknown', '', text ? { detail: text } : undefined);
}

/** Whether a stored text is one of Meta's problems this file explains. */
export function isMetaProblem(raw: string): boolean {
    return (
        /^meta api error \d+ /.test(raw.trim()) ||
        metaProblem('en', raw).kind !== 'unknown'
    );
}

/** An account event of the overview (OpsAccountEvent). */
export function metaEvent(
    locale: string,
    event: {
        kind: string;
        template?: string;
        status?: string;
        quality?: string;
    },
): MetaText {
    const template = event.template ?? '';
    const status = (event.status ?? '').toUpperCase();
    const quality = (event.quality ?? '').toUpperCase();
    let kind: AccountEvent;
    if (
        event.kind === 'template_change' ||
        event.kind === 'message_template_quality_update'
    )
        kind =
            (template &&
                (TEMPLATE_STATUS[status] ??
                    (status ? undefined : TEMPLATE_QUALITY[quality]))) ||
            'template_change';
    else if (event.kind === 'quality_rating_change')
        kind = NUMBER_QUALITY[quality] ?? 'quality_change';
    else
        kind =
            EVENT_KINDS[event.kind] ??
            (event.kind.startsWith('account_update.')
                ? 'account_updated'
                : event.kind.startsWith('phone_number_quality_update')
                  ? 'quality_change'
                  : 'unknown');
    const general = kind === 'unknown' || kind === 'account_updated';
    return {
        kind,
        tone: events[kind].tone,
        title: pick(events[kind].title as unknown as Row, locale, template),
        body: pick(events[kind].body as unknown as Row, locale, template),
        ...(general ? { code: event.kind } : {}),
    };
}

export type MetaEventGroup = {
    key: string;
    text: MetaText;
    /** The number or account the events are about. */
    source: string;
    count: number;
    /** When the newest of them happened. */
    at: string;
};

/**
 * Events that say the same about the same number or account as one entry,
 * the most serious first, then the newest.
 */
export function groupMetaEvents(
    locale: string,
    list: readonly {
        kind: string;
        template?: string;
        status?: string;
        quality?: string;
        display_phone_number?: string | null;
        account_name: string;
        occurred_at: string;
    }[],
): MetaEventGroup[] {
    const groups = new Map<string, MetaEventGroup>();
    for (const e of list) {
        const text = metaEvent(locale, e);
        const source = e.display_phone_number || e.account_name;
        const key = [text.title, text.code ?? '', source].join('|');
        const g = groups.get(key);
        if (!g)
            groups.set(key, { key, text, source, count: 1, at: e.occurred_at });
        else {
            g.count++;
            if (Date.parse(e.occurred_at) > Date.parse(g.at))
                g.at = e.occurred_at;
        }
    }
    const rank = { danger: 0, warning: 1, info: 2, success: 2 };
    return [...groups.values()].sort(
        (a, b) =>
            rank[a.text.tone] - rank[b.text.tone] ||
            Date.parse(b.at) - Date.parse(a.at),
    );
}

/** Title and body as one text, for a place with a single line. */
export function metaLine(x: MetaText): string {
    return `${x.title}. ${x.body}${x.code ? ` (${x.code})` : ''}`;
}

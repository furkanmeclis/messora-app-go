import type { Messages } from '../en';

/** Messages for API error codes. */
const errors: Messages['errors'] = {
    ENTRY_NOT_RETRYABLE: 'Cette entrée ne peut pas être relancée.',
    WORKSPACE_ADDRESS_MISSING:
        'L’espace de travail n’a pas d’adresse ; la connexion est impossible.',
    ACCOUNT_DELETION_OPEN:
        'La suppression de votre compte est déjà programmée.',
    LAST_PLATFORM_ADMIN:
        'La plateforme doit garder au moins un administrateur actif.',
    PLATFORM_ADMIN:
        'Les administrateurs de la plateforme ne peuvent pas supprimer leur propre compte. Retirez d’abord l’accès administrateur.',
    MEMBER_UNAVAILABLE:
        'Le membre choisi ne peut plus devenir propriétaire. Rechargez la page et choisissez à nouveau.',
    ACCOUNT_DISABLED: 'Ce compte est désactivé.',
    ACCOUNT_EXISTS: 'Ce compte WhatsApp est déjà connecté.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Ce compte a encore des campagnes. Supprimez-les ou déplacez-les d’abord.',
    ACCOUNT_HAS_MESSAGES:
        'Ce compte a un historique de messages et ne peut pas être supprimé.',
    ACCOUNT_LOCKED: 'Trop de tentatives échouées. Réessayez plus tard.',
    API_KEY_INVALID: 'La clé API n’est pas valide.',
    CAMPAIGN_ACTIVE: 'La campagne est en cours. Mettez-la d’abord en pause.',
    CAMPAIGN_APPROVED:
        'La campagne est déjà programmée ou démarrée. Pour la modifier, il faut le droit de démarrer des campagnes.',
    CAMPAIGN_CHANGED:
        'Quelqu’un d’autre a modifié cette campagne pendant que vous la consultiez. Rechargez la page et vérifiez-la ; rien n’a été envoyé.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta a changé la catégorie du modèle. Vérifiez la nouvelle catégorie et le coût estimé, puis confirmez à nouveau ; rien n’a été envoyé.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'La catégorie du modèle ne peut pas être demandée à Meta pour le moment, l’envoi n’a donc pas commencé. Réessayez dans un instant.',
    CAMPAIGN_STARTED: 'La campagne a déjà démarré.',
    CAPTCHA_FAILED:
        'Impossible de vérifier que vous êtes un humain. Veuillez réessayer.',
    CHANNEL_FORBIDDEN: 'Vous ne pouvez pas utiliser ce canal.',
    CONFLICT:
        'Cela entre en conflit avec l’état actuel. Rechargez la page et réessayez.',
    CONTACT_EXISTS: 'Un contact avec ce numéro existe déjà.',
    CONTACT_IN_TRASH:
        'Ce numéro appartient à un contact supprimé. Restaurez-le d’abord depuis la corbeille ou effacez-le définitivement.',
    AUTO_REPLIES_OFF:
        'La détection des réponses automatiques est désactivée pour ce numéro.',
    NOT_AN_AUTO_REPLY:
        'Ce message ne peut pas être une réponse automatique : les réponses aux boutons et aux listes, les réactions, les médias, les citations et les désinscriptions ne le sont jamais.',
    AUTO_REPLIES_NOT_APPLIED:
        'Les réponses automatiques comptent comme réponses aux campagnes. Activez d’abord l’effet.',
    NOT_WAITING: 'Personne n’attend de réponse dans cette conversation.',
    CONTACT_NOT_REACHABLE:
        'Cette personne masque son numéro de téléphone et n’est pas encore joignable depuis ce numéro WhatsApp. Attendez qu’elle écrive à ce numéro, ou envoyez depuis le numéro auquel elle a écrit.',
    CREDIT_EXPIRY_REQUIRED:
        'Les crédits nécessitent une date d’expiration future.',
    DATA_REQUEST_OPEN:
        'Vous avez déjà une demande de données de ce type en cours.',
    DELIVERY_IN_PROGRESS:
        'Une livraison est en cours. Réessayez dans un instant.',
    EMAIL_NOT_CONFIGURED: 'L’e-mail n’est pas configuré.',
    FORBIDDEN: 'Vous n’avez pas l’autorisation de faire cela.',
    GROUP_EXISTS: 'Un groupe portant ce nom existe déjà.',
    IDEMPOTENCY_IN_PROGRESS:
        'La même requête est encore en cours de traitement.',
    IDEMPOTENCY_KEY_REUSED:
        'Cette requête a déjà été envoyée avec un contenu différent.',
    IMPORT_FINISHED: 'Cette importation est déjà terminée.',
    IMPORT_STARTED: 'Cette importation a déjà démarré.',
    INSUFFICIENT_CREDITS: 'Le client n’a pas assez de crédits.',
    INSUFFICIENT_ROLE: 'Votre rôle ne le permet pas.',
    INTERNAL_ERROR: 'Une erreur s’est produite sur le serveur. Réessayez.',
    INVALID_CREDENTIALS: 'L’adresse e-mail ou le mot de passe est incorrect.',
    INVALID_TRANSITION: 'Cette action n’est pas possible dans l’état actuel.',
    INVITATION_EXISTS: 'Cette personne a déjà une invitation en attente.',
    INVITATION_INVALID: 'Cette invitation n’est pas valide ou a expiré.',
    LAST_OWNER: 'L’espace de travail doit avoir au moins un propriétaire.',
    MAIL_UNAVAILABLE: 'Les paramètres e-mail ne sont pas disponibles.',
    MEDIA_NOT_STORED: 'Ce fichier n’est plus stocké.',
    META_DRY_RUN:
        'Les requêtes vers Meta sont désactivées sur ce serveur (mode simulation).',
    META_UNREACHABLE: 'Meta est injoignable. Réessayez.',
    METHOD_NOT_ALLOWED: 'Cette action n’est pas prise en charge.',
    MFA_ALREADY_ENABLED: 'La double authentification est déjà activée.',
    EMAIL_CODE_INVALID:
        'Le code est incorrect. Saisissez le dernier code reçu par e-mail.',
    EMAIL_CODE_EXPIRED: 'Le code a expiré. Demandez-en un nouveau.',
    EMAIL_SIGN_IN_EXPIRED:
        'La tentative de connexion est terminée. Reconnectez-vous.',
    EMAIL_CODE_COOLDOWN:
        'Nous venons d’envoyer un code. Patientez un instant avant d’en demander un autre.',
    EMAIL_CODE_LIMIT:
        'Trop de codes ont été demandés. Réessayez plus tard ou connectez-vous autrement.',
    SIGN_IN_TO_CONTINUE:
        'Vous avez rejoint l’espace de travail. Connectez-vous pour continuer.',
    UPDATE_REQUIRED:
        'Mettez l’application à jour pour vous connecter sur cet appareil.',
    MFA_EXPIRED: 'L’étape de connexion a expiré. Reconnectez-vous.',
    MFA_INVALID: 'Le code est incorrect ou a expiré.',
    MFA_NOT_ENABLED: 'La double authentification n’est pas activée.',
    MFA_NOT_STARTED:
        'Commencez d’abord la configuration de la double authentification.',
    MFA_REQUIRED_BY_POLICY: 'Votre rôle exige la double authentification.',
    MFA_SETUP_REQUIRED: 'Configurez la double authentification pour continuer.',
    ASSET_IN_USE:
        'Ce fichier est encore utilisé par des campagnes, des automatisations ou des offres.',
    LIBRARY_ASSET_DELETED:
        'Le fichier de la médiathèque lié à ce message a été supprimé.',
    NOT_FOUND: 'Introuvable. Il a peut-être été supprimé.',
    NO_PHONE_NUMBER: 'Connectez d’abord un numéro WhatsApp.',
    NUMBER_OWNED_ELSEWHERE: 'Ce numéro appartient à un autre compte.',
    OWNER_ONLY: 'Seul le propriétaire peut faire cela.',
    PAYLOAD_TOO_LARGE: 'Le fichier ou la requête est trop volumineux.',
    SOURCE_MAP_TOO_LARGE:
        'La source map est trop volumineuse (64 Mo au maximum).',
    PARTNER_APPLICATION_DECIDED:
        'Une décision a déjà été prise pour cette candidature. Rechargez la page.',
    PARTNER_CUSTOMER_SUSPENDED:
        'Ce client est suspendu et ne peut pas envoyer de messages.',
    PARTNER_DAILY_LIMIT:
        'Ce client a atteint sa limite quotidienne de messages. Réessayez demain.',
    PARTNER_NOT_ENABLED:
        'Le programme fournisseurs n’est pas activé pour cet espace de travail.',
    PARTNER_RESERVATION_SETTLED:
        'Ces crédits ont déjà été débités ou remboursés.',
    PLATFORM_ADMIN_ACCOUNT_DISABLED:
        'Ce compte est désactivé. Réactivez-le d’abord.',
    PLATFORM_ADMIN_EXISTS:
        'Ce compte est déjà administrateur de la plateforme.',
    PLATFORM_ADMIN_NO_ACCOUNT:
        'Aucun compte n’utilise cette adresse. La personne s’inscrit d’abord, puis vous l’ajoutez ici.',
    CONTACT_OPTED_OUT:
        'Cette personne ne souhaite plus recevoir ce type de message ; l’envoi est impossible.',
    MARKETING_STOPPED:
        'Le client a arrêté vos messages marketing dans WhatsApp.',
    CONTACT_UNDELIVERABLE:
        'Meta n’a pas pu remettre de message à ce numéro. Rien n’est envoyé tant que le client n’a pas réécrit.',
    OPT_OUT_REQUESTED:
        'Le client a demandé à ne plus recevoir de messages. Confirmez ou annulez d’abord cette demande.',
    CONSENT_UNKNOWN:
        'Le consentement marketing de ce contact est inconnu. Le marketing n’est envoyé qu’aux personnes au consentement enregistré, sauf si le consentement inconnu est volontairement inclus et que les paramètres l’autorisent.',
    CAMPAIGN_TEST_LIMIT:
        'Vous pouvez envoyer au plus 20 messages de test par heure. Réessayez plus tard.',
    BLOCKED_BY_CONSENT: 'Le consentement du contact ne permet pas cet envoi.',
    RATE_LIMITED: 'Trop de requêtes. Patientez un instant et réessayez.',
    RECIPIENT_OPTED_OUT:
        'Le destinataire s’est désinscrit des messages de ce client.',
    REAUTH_REQUIRED: 'Confirmez votre mot de passe pour continuer.',
    RESET_TOKEN_INVALID:
        'Ce lien de réinitialisation n’est pas valide ou a expiré.',
    SCOPE_NOT_ALLOWED: 'Ce scope de clé API n’est pas autorisé.',
    SEGMENT_EXISTS: 'Un segment portant ce nom existe déjà.',
    SELF_MODIFICATION:
        'Vous ne pouvez pas modifier votre propre rôle ni votre statut.',
    SERVICE_UNAVAILABLE: 'Le service est temporairement indisponible.',
    SESSION_INVALID: 'Votre session a expiré. Reconnectez-vous.',
    SETTING_MANAGED_BY_ENV:
        'Ce paramètre est géré par une variable d’environnement.',
    SETUP_COMPLETE: 'La configuration est déjà terminée.',
    SETUP_TOKEN_INVALID:
        'Le jeton de configuration n’est pas valide ou a expiré.',
    SMTP_MANAGED_BY_ENV:
        'L’e-mail est configuré par des variables d’environnement.',
    LABEL_LIMIT: 'Un espace de travail a au plus 500 libellés de campagne.',
    LABEL_EXISTS: 'Un autre libellé porte déjà ce nom.',
    COMPARE_TOO_SLOW:
        'Cette comparaison prend trop de temps. Réessayez dans un instant, ou choisissez moins de campagnes ou une période plus courte.',
    COMPARE_TOO_LARGE:
        'Plus de 500 campagnes portent ces libellés. Choisissez une période plus courte.',
    COMPARE_EMPTY: 'Aucune des campagnes choisies n’a encore commencé.',
    TAG_EXISTS: 'Une étiquette portant ce nom existe déjà.',
    UNAUTHORIZED: 'Connectez-vous pour continuer.',
    USER_EXISTS: 'Un utilisateur avec cette adresse e-mail existe déjà.',
    EMAIL_TAKEN:
        'Un compte avec cet e-mail existe déjà. Connectez-vous plutôt.',
    SLUG_TAKEN: 'Cette adresse de panneau est déjà utilisée.',
    SLUG_RESERVED:
        'Cette adresse de panneau est réservée. Essayez-en une autre.',
    SIGNUP_DISABLED: 'Les inscriptions sont fermées pour le moment.',
    VERIFICATION_TOKEN_EXPIRED: 'Ce lien de vérification a expiré.',
    VERIFICATION_TOKEN_INVALID:
        'Ce lien de vérification n’est pas valide ou a déjà été utilisé.',
    EMAIL_ALREADY_VERIFIED: 'Cette adresse e-mail est déjà vérifiée.',
    VALIDATION_ERROR: 'Vérifiez les champs signalés : {detail}',
    WEBHOOK_LIMIT: 'La limite de webhooks est atteinte.',
    PLAN_LIMIT_REACHED: 'Vous avez atteint la limite de votre forfait.',
    FEATURE_NOT_IN_PLAN: 'Votre forfait n’inclut pas cette fonctionnalité.',
    PLAN_UNAVAILABLE:
        'Le forfait de l’espace de travail ne peut pas être lu pour le moment. Réessayez dans un instant.',
    TEMPLATE_NEEDS_PHONE:
        'Les modèles de code à usage unique ne peuvent être envoyés qu’à un numéro de téléphone, et cette personne masque le sien. Utilisez un autre type de modèle.',
    TENANT_HOST_NOT_IN_PLAN:
        'Cette adresse est réservée aux espaces de travail du forfait Enterprise. Utilisez plutôt l’adresse partagée.',
    PLAN_REQUEST_OPEN: 'Une demande de changement de forfait est déjà ouverte.',
    AI_CREDITS_EXHAUSTED: 'Les crédits IA de ce mois sont épuisés.',
    SUBSCRIPTION_ENDING:
        'L’abonnement est résilié. Annulez la résiliation avant de changer de forfait.',
    CONTRACT_CONSENT_REQUIRED:
        'Lisez et acceptez d’abord le formulaire d’information précontractuelle et le contrat de vente à distance.',
    CONTRACT_TEXT_CHANGED:
        'Les contrats ont changé depuis leur affichage. Veuillez les relire et les accepter à nouveau.',
    CONTRACT_CONSENT_PERSON_ONLY:
        'Seul un membre de l’entreprise connecté au panneau peut accepter les contrats et commander.',
    SUBSCRIPTION_OWNER_ONLY:
        'Seul un propriétaire de l’espace de travail peut résilier l’abonnement ou annuler la résiliation.',
    SUBSCRIPTION_NOT_RUNNING: 'Aucun abonnement en cours à résilier.',
    SUBSCRIPTION_NOT_ENDING: 'Aucune résiliation à annuler.',
    CARD_CHARGE_RUNNING:
        'Un paiement par carte est en cours. Réessayez dans quelques minutes.',
    CONTACT_EXPORT_OPEN: 'L’export de cette personne est déjà en préparation.',
    TWO_FACTOR_RESET_NOT_ALLOWED:
        'Vous n’êtes pas autorisé à réinitialiser la double authentification.',
    MFA_CODE_REQUIRED:
        'Saisissez le code de votre application d’authentification ou un code de récupération.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Connectez-vous d’abord avec votre mot de passe pour configurer à nouveau la connexion à deux facteurs.',
    TWO_FACTOR_RESET_NEW_ADDRESS:
        'L’adresse e-mail du compte a été modifiée au cours des 14 derniers jours ; la connexion à deux facteurs ne peut pas être réinitialisée pour le moment.',
    TWO_FACTOR_RESET_MAIL_FAILED:
        'La connexion à deux facteurs a été réinitialisée, mais l’e-mail n’a pas pu être envoyé. Exigez un nouveau mot de passe pour renvoyer le lien.',
    TWO_FACTOR_RESET_ADMIN:
        'La double authentification d’un administrateur de la plateforme ne peut pas être réinitialisée ici.',
    NO_ACTIVE_WORKSPACE:
        'La personne n’a aucun espace de travail actif auquel se connecter.',
    SUBSCRIPTION_READ_ONLY:
        'L’espace de travail est en lecture seule jusqu’au paiement de son abonnement : la consultation et les exports fonctionnent, l’envoi et la création non.',
    TRY_RATE_REQUIRED:
        'Les prix en TL ne peuvent pas encore être calculés. Réessayez sous peu.',
    TRY_RATE_IN_EFFECT:
        'Ce taux est entré en vigueur et reste dans l’historique. Fixez plutôt un nouveau taux.',
    TCMB_RATE_MISSING:
        'Aucun bulletin de la TCMB n’est encore enregistré. Saisissez le taux ou récupérez d’abord les taux de la TCMB.',
    REGION_LOCKED:
        'La région détermine la facturation et cette entreprise a déjà des documents de facturation ; demandez au support Messora de la modifier.',
    BILLING_COUNTRY_MISMATCH:
        'Le pays de facturation doit être la région de l’entreprise. Modifiez d’abord la région dans Paramètres › Langue et heure.',
    BILLING_PROFILE_REQUIRED:
        'Saisissez d’abord les informations de facturation.',
    CURRENCY_MISMATCH:
        'Le virement et la facture proforma sont dans des devises différentes. Rapprochez-le de l’entreprise : il est conservé comme avoir dans sa devise.',
    NO_TRY_CREDIT: 'Cette entreprise n’a pas d’avoir en livres turques.',
    TAX_RATE_OVERLAP:
        'Un autre taux pour ce pays, ou un autre taux par défaut, est en vigueur certains de ces jours. Mettez-y d’abord fin.',
    TAX_RATE_REQUIRED:
        'Aucun taux de taxe n’est en vigueur. Rien ne peut être vendu sans taux par défaut.',
    BILLING_NOT_CONFIGURED: 'Les paiements ne sont pas encore configurés.',
    PLAN_NOT_SELF_SERVE:
        'Ce forfait est proposé sur devis ; demandez un devis à Messora.',
    RENEWAL_DUE:
        'Payez d’abord le renouvellement en attente, puis changez de forfait.',
    CODE_NOT_FOUND: 'Ce code n’existe pas. Vérifiez l’orthographe.',
    CODE_INACTIVE: 'Ce code n’est plus valide.',
    CODE_NOT_STARTED: 'Ce code n’est pas encore valide.',
    CODE_EXPIRED: 'Ce code a expiré.',
    CODE_LIMIT_REACHED: 'Ce code a été entièrement utilisé.',
    CODE_ALREADY_USED: 'Cet espace de travail a déjà utilisé ce code.',
    CODE_NOT_APPLICABLE:
        'Ce code ne s’applique pas ici (règles de forfait, de cycle de facturation, de premier achat ou d’essai).',
    CODE_NOT_STACKABLE:
        'Une remise est déjà appliquée à cet espace de travail ; les remises ne se cumulent pas.',
    CODE_EXISTS: 'Ce code existe déjà.',
    REDEMPTION_RELEASED: 'Cette utilisation est déjà libérée.',
    PROFORMA_OPEN:
        'Une facture proforma partiellement payée est en attente ; réglez-la d’abord en totalité.',
    PROFORMA_NOT_OPEN:
        'Seule une facture proforma en attente sans aucun paiement peut être annulée.',
    INVOICE_PDF_PENDING:
        'Le PDF de la facture officielle n’est pas encore joint.',
    TRANSFER_NOT_UNMATCHED: 'Ce virement est déjà rapproché ou ignoré.',
    PERIOD_ENDING:
        'La période se termine aujourd’hui ; choisissez le forfait de la période suivante.',
    QUOTA_EXCEEDED: 'Le quota API mensuel de cet espace de travail est épuisé.',
    AI_UNAVAILABLE: 'L’IA n’est pas disponible ici : {detail}',
    DRAFT_DECIDED: 'Quelqu’un a déjà pris une décision sur ce brouillon.',
    AI_DISABLED:
        'L’IA est désactivée pour l’entreprise. Activez-la dans Paramètres → IA.',
    AI_NOT_CONFIGURED:
        'Messora AI ne peut pas répondre pour le moment. Réessayez plus tard ; si cela persiste, écrivez au support.',
    AI_RATE_LIMITED:
        'Le fournisseur d’IA limite le nombre de requêtes. Réessayez dans un instant.',
    AI_QUOTA_EXCEEDED:
        'Le compte du fournisseur d’IA n’a plus de crédit ou a atteint sa limite de dépenses.',
    AI_AUTH_FAILED: 'Le fournisseur d’IA a refusé la clé API.',
    AI_PROVIDER_UNAVAILABLE:
        'Le fournisseur d’IA est indisponible ou surchargé. Réessayez dans un instant.',
    AI_BAD_REQUEST: 'Le fournisseur d’IA a refusé la requête : {detail}',
    AI_REFUSED: 'Le modèle a refusé de répondre.',
    AI_INVALID_OUTPUT:
        'La réponse du modèle ne correspond pas au format attendu.',
    AI_PROVIDER_ERROR: 'La requête au fournisseur d’IA a échoué : {detail}',
    NETWORK: 'Le serveur est injoignable. Vérifiez votre connexion.',
    TECH_PROVIDER_DISABLED:
        'La connexion via l’application Meta de Messora n’est pas disponible.',
    OWN_META_APP_DISABLED:
        'Les comptes WhatsApp se connectent via Messora ; utilisez « Connecter avec Meta ».',
    AI_SETTINGS_NOT_EDITOR:
        'Seuls le propriétaire et les personnes qu’il a choisies peuvent modifier les paramètres IA.',
    AI_SETTINGS_OWNER_ONLY:
        'Seul le propriétaire choisit qui peut modifier ces paramètres.',
    ONBOARDING_RUNNING:
        'Ce compte est déjà en cours de connexion ; patientez un instant.',
    ONBOARDING_FINISHED:
        'Cette connexion est terminée ; démarrez-en une nouvelle.',
    TECH_PROVIDER_OFF:
        'Terminez d’abord les paramètres Tech Provider et activez-les.',
    SYSTEM_TOKEN_MISSING:
        'Aucun jeton d’utilisateur système n’est enregistré dans les paramètres Tech Provider.',
    SYSTEM_TOKEN_INVALID:
        'Meta n’accepte pas le jeton de l’utilisateur système : il est invalide, appartient à une autre application ou il lui manque whatsapp_business_management ou whatsapp_business_messaging.',
    SYSTEM_TOKEN_IN_USE:
        'Des comptes WhatsApp connectés utilisent ce jeton. Remplacez-le par un autre ou déconnectez d’abord ces comptes.',
    WABA_NOT_REACHABLE:
        'L’utilisateur système n’a pas accès à ce compte WhatsApp. Attribuez-le-lui dans les paramètres Meta Business.',
    PHONE_NOT_IN_WABA: 'Ce numéro n’appartient pas au compte WhatsApp choisi.',
    WABA_IN_USE:
        'Ce compte WhatsApp est connecté à un autre espace de travail.',
    NUMBER_IN_USE:
        'Un numéro de ce compte est connecté à un autre espace de travail.',
    WABA_CONNECTED_OWN_APP:
        'Ce compte WhatsApp est connecté avec l’application Meta de l’entreprise ; désactivez d’abord ce compte.',
    NUMBER_ALREADY_CONNECTED: 'Ce numéro est déjà connecté à cette entreprise.',
    TAKEOVER_CONFIRMATION_REQUIRED:
        'Le numéro est utilisé ailleurs. Confirmez qu’il passe chez Messora.',
    NUMBER_MANAGED_BY_MESSORA:
        'Messora a connecté ce numéro pour vous ; la fenêtre de Meta est inutile.',
    NOT_MANAGED_BY_MESSORA: 'Reconnectez ce compte avec Meta.',
    MANAGED_BY_MESSORA:
        'Ce compte est connecté via l’application Meta de Messora ; Messora gère ses identifiants.',
    TECH_PROVIDER_DISCONNECTED:
        'Ce compte a été déconnecté de Messora ; reconnectez-le avec Meta.',
    WABA_CONNECTED_TECH_PROVIDER:
        'Ce compte WhatsApp Business est connecté via l’application Meta de Messora ; déconnectez-le d’abord à cet endroit.',
    NOT_TECH_PROVIDER:
        'Ce compte est connecté avec votre propre application Meta.',
    PLATFORM_WRITE_DENIED:
        'Seul l’administrateur de la plateforme peut modifier les paramètres Tech Provider de Messora.',
    GOOGLE_ADS_CONVERSIONS_OFF:
        'Les conversions Google Ads sont désactivées. Activez-les dans Paramètres de la plateforme → Google pour télécharger les fichiers.',
    GOOGLE_NOT_CONFIGURED:
        'Ce service Google n’est pas connecté ; ajoutez-le dans Paramètres de la plateforme → Google.',
    GOOGLE_KEY_INVALID:
        'La clé du compte de service ne peut pas être utilisée : {detail}',
    GOOGLE_AUTH_FAILED:
        'Google a refusé la clé du compte de service. Elle a peut-être été supprimée ou désactivée ; ajoutez une nouvelle clé.',
    GOOGLE_ACCESS_DENIED:
        'Le compte de service n’a pas accès à cette ressource. Donnez accès à son adresse dans le produit Google.',
    GOOGLE_API_DISABLED:
        'L’API est désactivée dans le projet Google Cloud du compte de service : {detail}',
    GOOGLE_NOT_FOUND:
        'Google ne connaît pas cet identifiant, ou le compte de service ne peut pas le voir. Vérifiez les paramètres de connexion.',
    GOOGLE_QUOTA:
        'La limite de requêtes de Google est atteinte. Réessayez plus tard.',
    GOOGLE_REJECTED: 'Google a refusé la requête : {detail}',
    GOOGLE_UNAVAILABLE: 'Google n’a pas répondu. Réessayez dans un instant.',
    GOOGLE_WORKSPACE_GONE:
        'Cet espace de travail n’existe plus. Relisez le conteneur.',
    GOOGLE_TAG_EXISTS:
        'L’espace de travail contient déjà cette balise : {detail}',
    GOOGLE_CHANGES_OUTDATED:
        'L’espace de travail a changé depuis l’ouverture de la page. Vérifiez à nouveau les modifications avant de publier.',
    GOOGLE_NOTHING_TO_PUBLISH:
        'L’espace de travail n’a aucune modification à publier.',
    GOOGLE_TAG_CONFLICTS:
        'L’espace de travail est en conflit avec une version plus récente. Résolvez d’abord les conflits dans Tag Manager.',
    GOOGLE_COMPILER_ERROR:
        'Tag Manager n’a pas pu générer le conteneur. Ouvrez-le dans Tag Manager pour voir quelle balise pose problème.',
    GOOGLE_VERSION_NOT_PUBLISHED:
        'La version a été créée mais pas publiée. Publiez-la dans Tag Manager, sous Versions. {detail}',
    ACCESS_TOKEN_EXPIRED: 'Votre session a expiré. Reconnectez-vous.',
    API_UNREACHABLE:
        'L’API Messora est injoignable. Réessayez dans un instant.',
    AI_BUDGET_EXCEEDED:
        'Le budget IA mensuel de l’espace de travail est épuisé.',
    ASSISTANT_TOO_MANY_FILES:
        'Trop de fichiers attendent d’être envoyés. Envoyez-en ou retirez-en d’abord.',
    ASSISTANT_FILE_READING:
        'Un fichier est encore en cours de lecture. Patientez un instant.',
    ASSISTANT_FILE_NOT_READY:
        'Le fichier n’est pas prêt ou son téléchargement a expiré.',
    ASSISTANT_BUSY:
        'Ora est encore en train de répondre dans cette discussion.',
    ASSISTANT_NOT_CONFIGURED: 'Ora n’a pas encore de modèle d’IA.',
    ASSISTANT_QUESTION_CLOSED: 'Cette question n’accepte plus de réponse.',
    ASSISTANT_NOT_PENDING: 'Une décision a déjà été prise pour cette action.',
    ASSISTANT_RATE_LIMITED:
        'Trop de questions en une minute. Patientez un instant.',
    ASSISTANT_SUPPORT_SESSION:
        'Ora n’est pas disponible en session d’assistance.',
    BATCH_FAILED:
        'Impossible de générer des codes uniques. Essayez un autre préfixe.',
    BOOTSTRAP_COMPLETE: 'La plateforme a déjà un administrateur.',
    BOOTSTRAP_TOKEN_INVALID:
        'Ce lien n’est pas valide ou a expiré. Créez-en un nouveau avec `messora admin create`.',
    CALLBACK_NOT_VERIFIED:
        'Le hash de ce callback ne correspond pas ; il ne peut pas être traité.',
    CAMPAIGN_FINISHED: 'Une campagne terminée ne peut pas être modifiée.',
    CARD_CHECKOUT_FAILED:
        'PayTR n’a pas ouvert la page de paiement. Réessayez ou payez par virement bancaire.',
    CARD_DELETE_FAILED: 'PayTR n’a pas supprimé la carte. Réessayez plus tard.',
    CARD_PAYMENTS_DISABLED: 'Les paiements par carte ne sont pas disponibles.',
    CARD_PAYMENT_NOT_PAID:
        'Seul un paiement par carte effectué peut être remboursé.',
    CARD_REFUND_FAILED: 'PayTR a refusé le remboursement : {detail}',
    CREDITS_UNAVAILABLE: 'Les crédits IA ne sont pas disponibles.',
    DATA_REQUEST_DECIDED: 'La demande n’attend plus de décision.',
    DATA_REQUEST_NOT_CANCELLABLE: 'La demande ne peut plus être annulée.',
    DECLARATIONS_CHANGED: 'Les déclarations ont changé. Relisez-les.',
    DOMAIN_NOT_VERIFIED: 'Vérifiez d’abord le domaine.',
    DOMAIN_REQUIRED:
        'L’adresse principale de la première entreprise ne peut pas être supprimée.',
    COMPANY_ACTIVE: 'L’entreprise est active. Suspendez-la d’abord.',
    PURGE_REFUSED: 'Ceci ne peut pas être supprimé définitivement.',
    DELETION_NOT_DUE:
        'L’espace de travail est de nouveau actif ou sa date de suppression n’est pas arrivée.',
    PURGE_RUNNING: 'Une suppression définitive est déjà en cours.',
    DOMAIN_TAKEN: 'Ce domaine est déjà utilisé.',
    EMAIL_CHANGE_INVALID:
        'Ce lien de confirmation n’est pas valide ou a expiré.',
    EMAIL_NOT_VERIFIED:
        'Confirmez d’abord votre adresse e-mail : ouvrez le lien que nous vous avons envoyé ou demandez-en un nouveau.',
    EXPORTS_UNAVAILABLE: 'Les exports ne sont pas disponibles.',
    EXPORT_NOT_READY: 'L’export n’est pas prêt ou son lien a expiré.',
    EXPORT_TOO_LARGE:
        'L’export est trop volumineux pour un téléchargement direct ; créez-le sous forme de rapport.',
    FEEDBACK_LISTING_EXISTS:
        'Votre entreprise figure déjà dans la liste des clients.',
    FEEDBACK_NOT_PUBLISHED: "Ce texte n'a jamais été publié.",
    FEEDBACK_OFF: "Ce formulaire n'est pas proposé pour le moment.",
    FEEDBACK_PERMISSION_ENDED:
        "L'autorisation a été retirée ; ce texte ne peut pas être publié.",
    FEEDBACK_SET_CHANGED:
        "Quelqu'un d'autre a modifié ces textes entre-temps. Rechargez la page.",
    FEEDBACK_CONVERTED: 'Ce retour est déjà une demande d’assistance.',
    HANDOFF_INVALID:
        'Ce lien de connexion n’est pas valide ou a expiré. Reconnectez-vous.',
    META_API_ERROR: 'Meta a refusé la requête : {detail}',
    MOBILE_PUSH_UNAVAILABLE:
        'Les notifications push mobiles ne peuvent pas être configurées ici.',
    NO_BASE_DOMAIN:
        'Les adresses des espaces de travail ne sont pas configurées (TENANT_BASE_DOMAIN).',
    NO_SAVED_CARD: 'Aucune carte enregistrée.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Confirmez d’abord votre adresse e-mail Messora (connectez-vous avec votre mot de passe), puis liez ce compte.',
    OAUTH_ALREADY_LINKED:
        'Un compte de ce fournisseur est déjà lié. Dissociez-le d’abord.',
    OAUTH_EMAIL_UNVERIFIED:
        'Le fournisseur n’a pas d’adresse e-mail vérifiée pour ce compte. Vérifiez-la d’abord chez lui.',
    OAUTH_FAILED: 'Le fournisseur n’a pas confirmé la connexion. Réessayez.',
    OAUTH_IDENTITY_TAKEN: 'Ce compte est déjà lié à un autre compte Messora.',
    OAUTH_NONCE_INVALID: 'Cette tentative de connexion a expiré. Recommencez.',
    OAUTH_NO_ACCOUNT:
        'Aucun compte Messora n’existe pour cette adresse. Connectez-vous avec votre mot de passe ou demandez une invitation.',
    APPLE_NOTIFICATION_INVALID:
        'La notification d’Apple n’a pas pu être vérifiée.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple masque votre adresse e-mail : Messora ne peut donc pas retrouver le compte ou l’invitation correspondants. Connectez-vous avec l’adresse à laquelle vous avez été invité, puis associez Apple sous Compte → Sécurité.',
    OAUTH_PROVIDER_DISABLED: 'Cette méthode de connexion n’est pas disponible.',
    OAUTH_STATE_INVALID:
        'Cette tentative de connexion a expiré ou a déjà été utilisée. Recommencez.',
    LAST_DATE_PASSED:
        'La date limite de la campagne est antérieure à sa reprise. Modifiez d’abord le plan des essais suivants.',
    OFFER_EXPIRED:
        'L’offre est terminée. Choisissez une offre en cours ou créez-en une nouvelle.',
    QUICK_REPLY_SHORTCUT_TAKEN:
        'Une autre réponse rapide utilise déjà ce raccourci.',
    ONBOARDING_CODE_REQUIRED:
        'L’échange de code a échoué : l’entreprise doit se reconnecter avec Meta depuis son panneau.',
    channel_disconnected:
        'Le compte WhatsApp est déconnecté. Reconnectez-le d’abord.',
    COEXISTENCE_DISABLED:
        'La connexion d’un numéro qui reste dans l’application WhatsApp Business n’est pas encore disponible dans cet espace de travail.',
    RECONNECT_OTHER_NUMBER:
        'Un numéro qui n’appartient pas à ce compte a été choisi dans la fenêtre de Meta. Rien n’a été modifié ; réessayez et choisissez le numéro déconnecté.',
    RECONNECT_OTHER_WABA:
        'Un autre compte WhatsApp Business a été choisi dans la fenêtre de Meta. Rien n’a été modifié ; réessayez et choisissez le même compte. Pour ajouter l’autre, utilisez Se connecter avec Meta.',
    OUTSIDE_SERVICE_WINDOW:
        'Le client n’a pas écrit à ce numéro au cours des dernières 24 heures ; seuls des modèles approuvés peuvent être envoyés.',
    PARTNERS_UNAVAILABLE: 'Les approbations ne sont pas disponibles.',
    PASSKEYS_UNAVAILABLE:
        'Les clés d’accès ne sont pas disponibles à cette adresse. Connectez-vous avec votre mot de passe.',
    PASSKEY_EXISTS: 'Cette clé d’accès est déjà enregistrée.',
    PASSKEY_INVALID:
        'Cette clé d’accès n’a pas pu être vérifiée. Réessayez ou connectez-vous avec votre mot de passe.',
    PASSKEY_LIMIT:
        'Vous avez atteint la limite de clés d’accès. Supprimez-en une d’abord.',
    PASSWORD_RESET_REQUIRED:
        'Choisissez un nouveau mot de passe via « Mot de passe oublié » pour continuer.',
    PAYTR_UNAVAILABLE: 'PayTR n’a pas répondu. Réessayez plus tard.',
    PLAN_EXISTS: 'Un forfait avec cette clé existe déjà.',
    TEMPLATE_EXISTS: 'Un modèle avec ce nom existe déjà.',
    TEMPLATE_NOT_EDITABLE:
        'Seuls les modèles approuvés, refusés ou en pause peuvent être modifiés.',
    TEMPLATE_IN_CAMPAIGN:
        'Une campagne planifiée, en cours ou en pause utilise ce modèle.',
    TEMPLATE_EDIT_LIMIT:
        'Meta permet de modifier un modèle approuvé une fois en 24 heures et 10 fois en 30 jours.',
    TEMPLATE_TAG_EXISTS: 'Une autre étiquette de modèle porte ce nom.',
    TOO_MANY_TAGS:
        'Supprimez d’abord quelques étiquettes de modèles (200 au maximum).',
    PRICE_CHECK_CHANGED:
        'Ce prix a changé depuis l’ouverture de la page. Vérifiez-le à nouveau.',
    PRICE_HELD: 'Ce prix est inhabituel et demande sa propre confirmation.',
    PLAN_REQUEST_CLOSED: 'La demande est déjà clôturée.',
    PROVIDER_EXISTS:
        'Messora a déjà une clé pour ce fournisseur ; modifiez-la plutôt.',
    REFERRAL_DECIDED:
        'Une décision a déjà été prise pour ce parrainage ; révoquez plutôt un parrainage comptabilisé.',
    REFERRAL_NOT_IN_REVIEW:
        'Seul un parrainage en attente d’examen peut être approuvé.',
    REFERRAL_NOT_QUALIFIED:
        'Seul un parrainage comptabilisé peut être révoqué.',
    REWARD_REVOKED: 'Cette récompense a déjà été révoquée.',
    SEALER_UNAVAILABLE: 'Les secrets ne peuvent pas être stockés.',
    STORAGE_UNAVAILABLE: 'Le stockage de fichiers n’est pas disponible.',
    SUPPORT_ACCESS_UNAVAILABLE: 'L’accès d’assistance n’est pas disponible.',
    SUPPORT_READ_ONLY: 'Cette session d’assistance est en lecture seule.',
    SUPPORT_SESSION: 'Ce n’est pas possible pendant une session d’assistance.',
    SUPPORT_SESSION_NOT_ALLOWED:
        'Ce n’est pas possible pendant une session d’assistance.',
    SUPPORT_TICKET_MERGED:
        'Cette demande d’assistance a été fusionnée avec une autre ; poursuivez dans celle-ci.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Une demande d’assistance ne peut être évaluée qu’une fois résolue ou clôturée.',
    TENANT_NOT_ACTIVE: 'L’entreprise n’est pas active.',
    TENANT_NOT_FOUND:
        'Aucun espace de travail Messora n’existe à cette adresse.',
    TENANT_NOT_SUSPENDED: 'L’entreprise n’est pas suspendue.',
    TENANT_SUSPENDED: 'Cet espace de travail est suspendu.',
    PRIVACY_DECLARATION_CHANGED:
        'La déclaration de confidentialité a changé ; relisez-la avant d’installer.',
    ALREADY_INSTALLING:
        'L’extension est en cours d’installation ; réessayez dans un instant.',
    NOT_INSTALLED: "Installez d'abord l'extension.",
    CONNECTIONS_UNAVAILABLE:
        'Les connexions ne sont pas disponibles sur cette installation.',
    CONNECTION_EXISTS: 'Cette adresse est déjà connectée.',
    SINGLE_CONNECTION:
        "Cette extension connecte un seul compte ; supprimez d'abord la connexion actuelle.",
    STORE_NOT_CONNECTED:
        'La connexion de la boutique n’est pas active. Vérifiez d’abord la connexion.',
    CONNECTION_PENDING:
        "La connexion attend l'approbation sur l'autre service.",
    TOO_MANY_DRAFTS:
        'Supprimez d’abord quelques brouillons de modèles (200 au maximum).',
    UNEXPECTED_RESPONSE:
        'Le serveur a envoyé une réponse inattendue. Réessayez.',
    WEB_PUSH_DISABLED: 'Les notifications push web ne sont pas disponibles.',
    WEB_PUSH_UNAVAILABLE:
        'Les notifications push web ne peuvent pas être configurées ici.',
    EXTENSION_NOT_ACTIVE:
        'Cette extension n’est pas active dans votre espace de travail.',
    EXTENSION_NOT_OFFERED: 'Votre forfait ne propose pas cette extension.',
    EXTENSION_REQUIRES:
        'Installez d’abord les extensions dont celle-ci a besoin.',
    EXTENSION_NEEDS_PERIOD:
        'Payez d’abord le forfait ; les extensions s’achètent pour une période payée.',
    EXTENSION_NOT_PURCHASABLE:
        'Votre forfait ne vend pas cette extension : il l’inclut, ne la propose pas, ou elle est gratuite.',
    EXTENSION_TRIAL_USED:
        'Cet espace de travail a déjà essayé cette extension.',
    EXTENSION_NO_TRIAL: 'Cette extension n’a pas d’essai gratuit.',
    EXTENSION_NOT_PRICED:
        'Cette extension n’a pas encore de prix ; demandez à Messora.',
    EXTENSION_OWNED:
        'L’espace de travail a déjà cette extension, ou elle attend la première proforma du forfait.',
    EXTENSION_NOT_SUBSCRIBED:
        'L’espace de travail n’a pas d’abonnement acheté à cette extension.',
    EXTENSION_PURCHASE_REQUIRED:
        'Cette extension est payante avec votre forfait ; achetez-la d’abord dans le Market.',
    EXTENSION_HAS_DEPENDENTS:
        'D’autres extensions installées ont besoin de celle-ci ; retirez-les d’abord.',
    REQUESTER_GONE:
        'Le membre qui a fait la demande ne peut plus agir dans l’espace de travail.',
    DEPARTMENT_LEAD_NOT_ALLOWED:
        'Les responsables de département ne peuvent pas modifier cela ; un propriétaire ou un administrateur le peut.',
    DEPARTMENT_LAST_LEAD: 'Un département garde au moins un responsable.',
    DEPARTMENT_CODE_TAKEN: 'Un autre département utilise déjà ce code.',
    DEPARTMENT_IS_DEFAULT:
        'Le département par défaut ne peut pas être archivé ; définissez d’abord un autre département par défaut.',
    DEPARTMENT_HAS_OPEN_CONVERSATIONS:
        'Le département a encore des conversations ouvertes ; transférez-les ou fermez-les d’abord.',
    DEPARTMENT_ARCHIVED: 'Ce département est archivé ; restaurez-le d’abord.',
    DEPARTMENT_DEFAULT_REQUIRED:
        'Choisissez un département par défaut avant de terminer la configuration.',
    CONVERSATION_READ_ONLY:
        'Vous pouvez lire cette conversation mais pas agir dessus : elle a été transférée à un autre département.',
    ROUTING_NOT_PENDING: 'La conversation n’attend plus le routage.',
    DEPARTMENTS_MODE_OFF: 'Terminez d’abord la configuration des départements.',
    CONVERSATION_TAKEN: 'Quelqu’un a déjà pris cette conversation.',
    DEPARTMENT_IN_USE:
        'Le département a déjà eu des conversations ou des tickets ; archivez-le plutôt.',
    IYS_EXTENSION_REQUIRED:
        'Les modèles marketing vers des numéros turcs (+90) nécessitent l’extension İYS ou un consentement marketing enregistré. Installez İYS (gratuit) ou envoyez uniquement aux personnes ayant consenti.',
    KNOWLEDGE_READING: 'Cette source est déjà en cours de lecture.',
    IYS_REFUSED:
        'Selon l’İYS, ce numéro a refusé les messages marketing (RET).',
    IYS_UNAVAILABLE:
        'L’İYS était injoignable, le message marketing n’a donc pas été envoyé. Réessayez dans un instant.',
    IYS_NOT_CONFIGURED:
        'Choisissez d’abord votre intégrateur İYS et saisissez ses identifiants.',
    IYS_NOT_EXEMPT: 'Cette entreprise n’est pas exemptée de l’obligation İYS.',
    IYS_REPORT_STATE: 'Cette déclaration İYS ne peut plus être modifiée.',
    AUTOMATION_CHANGED:
        'Cette automatisation a été modifiée par quelqu’un d’autre ou dans un autre onglet pendant votre travail. Vos modifications n’ont pas été enregistrées ; rechargez la page et refaites-les.',
    number_in_use: 'Ce numéro est ouvert à une autre connexion ClickFix.',
    CONNECT_REQUEST_EXPIRED:
        'Cette demande de connexion a expiré. Recommencez dans ClickFix.',
    CONNECT_INVALID_CLIENT:
        'Cette application n’est pas enregistrée auprès de Messora.',
    CONNECT_INVALID_REDIRECT_URI:
        'L’adresse de retour n’est pas celle enregistrée. Rien n’a été connecté.',
    CONNECT_INVALID_REQUEST:
        'La demande de connexion est incomplète. Recommencez dans ClickFix.',
    CONNECT_CLIENT_NOT_ALLOWED:
        'Cette application de test ne fonctionne que dans les espaces de test de Messora.',
    CONNECTION_ENDPOINT_EXISTS:
        'Cette connexion a déjà ses points de terminaison webhook.',
    CONNECTION_NOT_ACTIVE: 'La connexion n’est pas encore active.',
    CONNECTION_NOT_ALLOWED: 'Ceci n’est pas disponible pour une connexion.',
    NOT_A_CONNECTION: 'Cette clé API n’appartient pas à une connexion.',
    AUTOMATIC_REPLIES_NOT_OWNED:
        'Messora n’envoie pas les réponses automatiques de ce numéro. Vous pouvez le modifier dans les paramètres de la connexion ClickFix.',
    AUTOMATIC_REPLIES_PAUSED:
        'Les réponses automatiques de cette conversation sont suspendues.',
    NUMBER_NOT_CONNECTED:
        'Le numéro de la conversation n’est pas ouvert à ClickFix.',
    SENDER_REQUIRED: 'L’auteur du message n’est pas indiqué.',
    CONVERSATION_ADVANCED:
        'Quelqu’un d’autre a écrit au client entre-temps. Votre message n’a pas été envoyé.',
    ANSWER_WARNINGS:
        'La réponse semble contenir un prix, une date ou des données personnelles. Vérifiez et confirmez.',
    ANSWER_WAITING:
        'Une réponse à cette question attend une approbation. Il faut d’abord en décider.',
    ANSWER_DECIDED: 'Cette réponse a déjà été traitée.',
    QUESTION_CLOSED: 'Cette question est fermée. Rouvrez-la d’abord.',
    TEAM_QUESTION_CLOSED: 'Cette question est déjà réglée.',
    TEAM_QUESTION_CLAIMED: 'Un collègue s’occupe de cette question.',
    TEAM_QUESTION_NOT_CLAIMED: 'Prenez d’abord la question.',
    TEAM_QUESTION_EXTENDED: 'Le délai a déjà été prolongé une fois.',
    TEAM_QUESTION_NOT_ANSWERED: 'Répondez d’abord à la question.',
    CUSTOMER_WROTE_AGAIN:
        'Le client a réécrit entre-temps. Rien n’a été envoyé.',
    CONVERSATION_CLOSED: 'La conversation est fermée.',
    ANSWER_REVIEWS_UNAVAILABLE:
        'L’évaluation des réponses n’est pas encore disponible.',
    ANSWER_REVIEWS_REGION:
        'Dans votre région, Messora doit d’abord l’autoriser.',
    ANSWER_REVIEW_OBJECTED: 'Vous avez déjà contesté cette évaluation.',
    ANSWER_REVIEW_DECIDED: 'Quelqu’un a déjà tranché cette objection.',
    ANSWER_REVIEW_OWN: 'Quelqu’un d’autre décide pour votre propre évaluation.',
    ROUTINE_NOT_ALLOWED: 'Votre rôle ne le permet pas.',
    ROUTINE_EXISTS:
        'Vous l’avez déjà. Modifiez-le au lieu d’en ajouter un autre.',
    ROUTINES_FULL: 'Vous avez dix tâches. Supprimez-en d’abord une.',
    ROUTINE_RUNNING: 'C’est déjà en cours.',
    MEMORY_OFF:
        'La mémoire est désactivée. Vous pouvez l’activer dans les réglages d’Ora.',
    MEMORY_FULL: 'Cinquante choses sont retenues. Supprimez-en d’abord une.',
    MEMORY_SENSITIVE:
        'Ceci n’est pas retenu : les données des clients, mots de passe, numéros et adresses d’une personne, la santé et autres données sensibles ne sont pas conservés.',
    SUGGESTION_DECIDED: 'Cette suggestion a déjà été traitée.',
    AI_PROFILE_CHANGED:
        'Les instructions du profil IA ont changé entre-temps. Regardez de nouveau la suggestion.',
    COLLEAGUE_TAKES_NO_QUESTIONS:
        'Ce collègue n’accepte pas de questions via Ora.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'Ce collègue ne peut pas voir le client. Seule votre question peut lui être envoyée.',
    COLLEAGUE_QUESTIONS_FULL:
        'Trop de vos questions sont en attente. Retirez-en une d’abord.',
    COLLEAGUE_QUESTION_CLOSED: 'Cette question n’attend plus de réponse.',
    COLLEAGUE_NOBODY_NAMED: 'Votre collègue n’a proposé personne d’autre.',
    NOT_THE_MEMBERS_WORDS:
        'Une question à un collègue part uniquement avec vos propres mots.',
};
export default errors;

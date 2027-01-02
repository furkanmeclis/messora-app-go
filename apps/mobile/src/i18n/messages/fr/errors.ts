import type { Messages } from '../en';
const errors: Messages['errors'] = {
    IYS_EXTENSION_REQUIRED:
        'Les modèles marketing vers des numéros turcs (+90) nécessitent l’extension İYS ou un consentement enregistré.',
    IYS_REFUSED: 'Selon l’İYS, ce numéro a refusé les messages marketing.',
    IYS_UNAVAILABLE: 'L’İYS était injoignable. Réessayez dans un instant.',
    generic: 'Une erreur s’est produite. Réessayez.',
    secureStorage:
        "Messora n'a pas pu enregistrer votre connexion sur cet appareil. Déverrouillez-le et réessayez.",
    network: 'Pas de connexion. Vérifiez votre accès à Internet et réessayez.',
    INVALID_CREDENTIALS: 'L’adresse e-mail ou le mot de passe est incorrect.',
    ACCOUNT_LOCKED:
        'Trop de tentatives. Votre compte est verrouillé temporairement ; réessayez plus tard.',
    RATE_LIMITED: 'Trop de requêtes. Patientez un instant et réessayez.',
    ACCOUNT_DELETION_OPEN:
        'La suppression de votre compte est déjà programmée.',
    PLATFORM_ADMIN:
        'Les administrateurs de la plateforme ne peuvent pas supprimer leur propre compte. Retirez d’abord l’accès administrateur.',
    MEMBER_UNAVAILABLE:
        'Le membre choisi ne peut plus devenir propriétaire. Rechargez la page et choisissez à nouveau.',
    ACCOUNT_DISABLED: 'Votre accès à cet espace de travail a été désactivé.',
    TENANT_SUSPENDED: 'Cet espace de travail est suspendu.',
    MFA_INVALID: 'Ce code n’a pas fonctionné. Vérifiez-le et réessayez.',
    MFA_EXPIRED: 'Cette connexion a pris trop de temps. Recommencez.',
    MFA_SETUP_REQUIRED:
        'Votre rôle exige l’authentification à deux facteurs. Configurez-la d’abord dans le panneau web, puis connectez-vous ici.',
    EMAIL_NOT_VERIFIED:
        'Vérifiez d’abord votre adresse e-mail (voir le message que nous vous avons envoyé).',
    PASSWORD_RESET_REQUIRED:
        'Votre mot de passe doit être changé. Réinitialisez-le depuis le panneau web, puis connectez-vous.',
    OAUTH_NO_ACCOUNT:
        'Aucun compte Messora n’utilise cette adresse. Demandez une invitation à votre espace de travail.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple masque votre adresse e-mail : Messora ne peut donc pas retrouver votre compte. Connectez-vous avec l’adresse à laquelle vous avez été invité, puis associez Apple dans le panneau web sous Compte → Sécurité.',
    OAUTH_EMAIL_UNVERIFIED:
        'Cette adresse e-mail n’est pas vérifiée chez le fournisseur.',
    OAUTH_ACCOUNT_UNVERIFIED: 'Vérifiez d’abord votre adresse e-mail Messora.',
    OAUTH_NONCE_INVALID: 'Cette tentative de connexion a expiré. Recommencez.',
    REFRESH_INVALID: 'Votre session est terminée. Reconnectez-vous.',
    SESSION_INVALID: 'Votre session est terminée. Reconnectez-vous.',
    FORBIDDEN: 'Votre rôle ne le permet pas.',
    INSUFFICIENT_ROLE: 'Votre rôle ne le permet pas.',
    MOBILE_NOT_AVAILABLE: 'Ce n’est pas encore disponible dans l’app.',
    NOT_FOUND: 'Cet élément n’existe plus.',
    CONTACT_EXISTS: 'Un contact avec ce numéro de téléphone existe déjà.',
    CONTACT_IN_TRASH:
        'Ce numéro appartient à un contact supprimé. Restaurez-le d’abord depuis la corbeille ou effacez-le définitivement.',
    AUTO_REPLIES_OFF:
        'La détection des réponses automatiques est désactivée pour ce numéro.',
    NOT_AN_AUTO_REPLY:
        'Ce message ne peut pas être une réponse automatique : les réponses aux boutons et aux listes, les réactions, les médias, les citations et les désinscriptions ne le sont jamais.',
    NOT_WAITING: 'Personne n’attend de réponse dans cette conversation.',
    channel_disconnected:
        'Le compte WhatsApp est déconnecté. Reconnectez-le d’abord.',
    CONTACT_OPTED_OUT:
        'Ce contact s’est désinscrit des messages. Il doit vous écrire en premier.',
    CONTACT_NOT_REACHABLE:
        'Cette personne masque son numéro de téléphone et n’est pas encore joignable depuis ce numéro WhatsApp. Attendez qu’elle écrive à ce numéro, ou envoyez depuis le numéro auquel elle a écrit.',
    TEMPLATE_NOT_EDITABLE:
        'Seuls les modèles approuvés, refusés ou en pause peuvent être modifiés.',
    TEMPLATE_IN_CAMPAIGN:
        'Une campagne planifiée, en cours ou en pause utilise ce modèle.',
    TEMPLATE_EDIT_LIMIT:
        'Meta autorise une modification d’un modèle approuvé par 24 heures et 10 en 30 jours. Réessayez plus tard.',
    TEMPLATE_TAG_EXISTS: 'Une étiquette porte déjà ce nom.',
    TOO_MANY_TAGS:
        'Il y a trop d’étiquettes. Supprimez-en une devenue inutile.',
    TEMPLATE_NEEDS_PHONE:
        'Les modèles de code à usage unique ne peuvent être envoyés qu’à un numéro de téléphone, et cette personne masque le sien. Utilisez un autre type de modèle.',
    INVALID_TRANSITION: 'Cela a changé entre-temps. Actualisez et réessayez.',
    NO_PHONE_NUMBER:
        'Connectez d’abord un numéro WhatsApp dans le panneau web.',
    META_UNREACHABLE:
        'WhatsApp ne répond pas pour le moment. Réessayez bientôt.',
    AI_CREDITS_EXHAUSTED: 'Les crédits Ora de ce mois sont épuisés.',
    AI_DISABLED:
        'Ora est désactivée pour l’entreprise. Activez-la dans Paramètres → Ora.',
    AI_RATE_LIMITED:
        'Le fournisseur d’IA limite les requêtes. Réessayez bientôt.',
    ASSISTANT_NOT_PENDING: 'Une décision a déjà été prise pour cette action.',
    CAMPAIGN_ACTIVE: 'La campagne est en cours. Mettez-la d’abord en pause.',
    CAMPAIGN_FINISHED: 'Une campagne terminée ne peut pas être modifiée.',
    CAMPAIGN_APPROVED:
        'La campagne est déjà programmée ou démarrée. Pour la modifier, il faut le droit de démarrer des campagnes.',
    CAMPAIGN_CHANGED:
        'Quelqu’un d’autre a modifié cette campagne pendant que vous la consultiez. Rechargez la page et vérifiez-la ; rien n’a été envoyé.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta a changé la catégorie du modèle. Vérifiez la nouvelle catégorie et le coût estimé, puis confirmez à nouveau ; rien n’a été envoyé.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'La catégorie du modèle ne peut pas être demandée à Meta pour le moment, l’envoi n’a donc pas commencé. Réessayez dans un instant.',
    CAMPAIGN_STARTED: 'La campagne a déjà démarré.',
    EXPORTS_UNAVAILABLE: 'Les exports ne sont pas disponibles.',
    EXPORT_NOT_READY: 'L’export n’est pas prêt ou son lien a expiré.',
    EXPORT_TOO_LARGE:
        'L’export est trop volumineux pour un téléchargement direct ; créez-le sous forme de rapport.',
    LAST_DATE_PASSED:
        'La date limite de la campagne est antérieure à sa reprise. Modifiez d’abord le plan des essais suivants.',
    OFFER_EXPIRED:
        'L’offre est terminée. Choisissez une offre en cours ou créez-en une nouvelle.',
    ACCOUNT_EXISTS: 'Ce compte WhatsApp est déjà connecté.',
    ACCOUNT_HAS_CAMPAIGNS:
        'Ce compte a encore des campagnes. Supprimez-les ou déplacez-les d’abord.',
    ACCOUNT_HAS_MESSAGES:
        'Ce compte a un historique de messages et ne peut pas être supprimé.',
    NUMBER_OWNED_ELSEWHERE: 'Ce numéro appartient à un autre compte.',
    PLATFORM_WRITE_DENIED:
        'Seul l’administrateur de la plateforme peut modifier les paramètres Tech Provider de Messora.',
    TOO_MANY_DRAFTS:
        'Supprimez d’abord quelques brouillons de modèles (200 max.).',
    GROUP_EXISTS: 'Un groupe portant ce nom existe déjà.',
    IMPORT_FINISHED: 'Cette importation est déjà terminée.',
    IMPORT_STARTED: 'Cette importation a déjà commencé.',
    SEGMENT_EXISTS: 'Un segment portant ce nom existe déjà.',
    TAG_EXISTS: 'Une étiquette portant ce nom existe déjà.',
    DRAFT_DECIDED: 'Quelqu’un a déjà statué sur ce brouillon.',
    MEDIA_NOT_STORED: 'Ce fichier n’est plus stocké.',
    EMAIL_TAKEN:
        'Un compte avec cet e-mail existe déjà. Connectez-vous plutôt.',
    EMAIL_ALREADY_VERIFIED: 'Cette adresse e-mail est déjà vérifiée.',
    EMAIL_NOT_CONFIGURED: 'L’e-mail n’est pas configuré.',
    INVITATION_EXISTS: 'Cette personne a déjà une invitation en attente.',
    LAST_OWNER: 'L’espace de travail doit avoir au moins un propriétaire.',
    MFA_ALREADY_ENABLED: 'L’authentification à deux facteurs est déjà activée.',
    MFA_NOT_ENABLED: 'L’authentification à deux facteurs n’est pas activée.',
    MFA_NOT_STARTED: 'Commencez d’abord la configuration à deux facteurs.',
    MFA_REQUIRED_BY_POLICY:
        'Votre rôle exige l’authentification à deux facteurs.',
    OAUTH_ALREADY_LINKED:
        'Un compte de ce fournisseur est déjà associé. Dissociez-le d’abord.',
    OAUTH_IDENTITY_TAKEN:
        'Ce compte est déjà associé à un autre compte Messora.',
    PASSKEY_EXISTS: 'Cette clé d’accès est déjà enregistrée.',
    PASSKEY_LIMIT:
        'Vous avez atteint la limite de clés d’accès. Supprimez-en une d’abord.',
    SCOPE_NOT_ALLOWED: 'Ce périmètre de clé API n’est pas autorisé.',
    SELF_MODIFICATION:
        'Vous ne pouvez pas modifier votre propre rôle ou statut.',
    USER_EXISTS: 'Un utilisateur avec cette adresse e-mail existe déjà.',
    MAIL_UNAVAILABLE: 'Les paramètres e-mail ne sont pas disponibles.',
    STORAGE_UNAVAILABLE: 'Le stockage de fichiers n’est pas disponible.',
    SUPPORT_TICKET_MERGED:
        'Cette demande a été fusionnée avec une autre ; poursuivez là-bas.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'Une demande peut être évaluée une fois résolue ou fermée.',
    DELIVERY_IN_PROGRESS: 'Un envoi est en cours. Réessayez bientôt.',
    ASSET_IN_USE:
        'Ce fichier est encore utilisé par des campagnes, automatisations ou offres.',
    VALIDATION_FAILED: 'Vérifiez les champs signalés.',
    /** Other validation errors and conflicts: the API's own English text. */
    rejected: '{message}',
    conflict: '{message}',
    contactLimit:
        'Votre espace de travail a atteint sa limite de contacts ({used} sur {limit}). Demandez à un propriétaire de l’espace de travail de libérer de la place avant d’ajouter des personnes.',
    contactLimitShort: 'L’espace de travail a atteint sa limite de contacts.',
    planLimit: 'Votre espace de travail a atteint une limite de son forfait.',
    featureLocked: 'Non inclus dans le forfait de votre espace de travail.',
    EXTENSION_NOT_ACTIVE:
        'Cette extension n’est pas active dans votre espace de travail.',
    EXTENSION_NOT_OFFERED:
        'Cette extension n’est pas incluse dans le forfait de votre espace de travail.',
    EXTENSION_REQUIRES:
        'Installez d’abord les extensions dont celle-ci a besoin.',
    EXTENSION_PURCHASE_REQUIRED:
        'Cette extension n’est pas incluse dans le forfait de votre espace de travail.',
    EXTENSION_HAS_DEPENDENTS:
        'D’autres extensions installées ont besoin de celle-ci ; retirez-les d’abord.',
    extensionNotInstalled:
        'Cette extension n’est pas installée. Un administrateur peut l’installer dans le Market du panneau web.',
    extensionNotEntitled:
        'Cette extension n’est pas incluse dans le forfait de votre espace de travail.',
    extensionPaused:
        'Cette extension est en pause. Un administrateur peut la reprendre dans le panneau web.',
    extensionRequiresInactive:
        'Cette extension a besoin d’une autre extension qui n’est pas active.',
    ANSWER_WARNINGS:
        'La réponse semble contenir un prix, une date ou des données personnelles. Vérifiez et confirmez.',
    ANSWER_WAITING:
        'Une réponse à cette question attend une approbation. Il faut d’abord en décider.',
    ANSWER_DECIDED: 'Cette réponse a déjà été traitée.',
    QUESTION_CLOSED: 'Cette question est fermée. Rouvrez-la d’abord.',
    CONVERSATION_READ_ONLY:
        'Vous pouvez lire cette conversation mais pas agir dessus : elle a été transférée à un autre département.',
    DEPARTMENTS_MODE_OFF: 'Terminez d’abord la configuration des départements.',
    CONVERSATION_TAKEN: 'Quelqu’un a déjà pris cette conversation.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Connectez-vous d’abord avec votre mot de passe pour configurer à nouveau la connexion à deux facteurs.',
    EMAIL_CODE_INVALID:
        'Le code est incorrect. Saisissez le dernier code reçu par e-mail.',
    EMAIL_CODE_EXPIRED: 'Le code a expiré. Demandez-en un nouveau.',
    EMAIL_SIGN_IN_EXPIRED:
        'La tentative de connexion est terminée. Reconnectez-vous.',
    EMAIL_CODE_COOLDOWN:
        'Nous venons d’envoyer un code. Patientez un instant avant d’en demander un autre.',
    EMAIL_CODE_LIMIT:
        'Trop de codes ont été demandés. Réessayez plus tard ou connectez-vous autrement.',
    PASSKEYS_UNAVAILABLE:
        'Les clés d’accès ne sont pas disponibles à cette adresse. Connectez-vous avec votre mot de passe.',
    PASSKEY_INVALID:
        'Cette clé d’accès n’a pas pu être vérifiée. Réessayez ou connectez-vous avec votre mot de passe.',
    REAUTH_REQUIRED: 'Confirmez votre mot de passe pour continuer.',
    passkey: {
        none: 'Il n’y a pas de clé d’accès pour Messora sur ce téléphone. Connectez-vous avec votre mot de passe, puis ajoutez-en une dans Réglages › Sécurité.',
        exists: 'Cette clé d’accès est déjà enregistrée.',
        unsupported:
            'Ce téléphone ne peut pas enregistrer de clé d’accès pour le moment. Activez le verrouillage de l’écran et un gestionnaire de mots de passe, puis réessayez.',
        failed: 'La clé d’accès n’a pas pu être utilisée. Réessayez ou connectez-vous avec votre mot de passe.',
    },
    LABEL_LIMIT: 'Un espace de travail a au plus 500 libellés de campagne.',
    LABEL_EXISTS: 'Un autre libellé porte déjà ce nom.',
    COMPARE_TOO_SLOW:
        'Cette comparaison prend trop de temps. Réessayez dans un instant, ou choisissez moins de campagnes ou une période plus courte.',
    COMPARE_TOO_LARGE:
        'Plus de 500 campagnes portent ces libellés. Choisissez une période plus courte.',
    COMPARE_EMPTY: 'Aucune des campagnes choisies n’a encore commencé.',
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
        'Dans votre région, Messora doit d’abord l’autoriser pour votre entreprise.',
    ANSWER_REVIEW_OBJECTED: 'Vous avez déjà contesté cette évaluation.',
    ANSWER_REVIEW_DECIDED: 'Cette objection a déjà été tranchée.',
    ANSWER_REVIEW_OWN: 'Quelqu’un d’autre décide de votre propre évaluation.',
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
    ROUTINE_NOT_ALLOWED: 'Votre rôle ne le permet pas.',
    ROUTINE_EXISTS:
        'Vous l’avez déjà. Modifiez-la au lieu d’en ajouter une autre.',
    ROUTINES_FULL: 'Dix tâches au maximum. Supprimez-en d’abord une.',
    ROUTINE_RUNNING: 'C’est déjà en cours.',
    MEMORY_OFF:
        'La mémoire est désactivée. Vous pouvez l’activer dans les réglages d’Ora.',
    MEMORY_FULL: 'Cinquante préférences au maximum. Supprimez-en d’abord une.',
    MEMORY_SENSITIVE:
        'Ceci n’est pas retenu : données clients, mots de passe, numéros personnels et données sensibles comme la santé ne vont pas en mémoire.',
    SUGGESTION_DECIDED: 'Cette suggestion a déjà été traitée.',
    AI_PROFILE_CHANGED:
        'Le texte du profil Ora a changé entre-temps. Regardez de nouveau la suggestion.',
};
export default errors;

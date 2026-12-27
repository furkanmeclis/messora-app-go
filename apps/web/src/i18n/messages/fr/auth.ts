import type { Messages } from '../en';

const auth: Messages['auth'] = {
    brokenLink:
        'Le lien est incomplet ou endommagé. Ouvrez le lien complet depuis l’e-mail.',
    email: 'E-mail',
    password: 'Mot de passe',
    newPassword: 'Nouveau mot de passe',
    yourName: 'Votre nom',
    passwordHint:
        'Au moins 12 caractères. Évitez les mots de passe courants et votre adresse e-mail.',
    shell: {
        tagline: 'La conversation, le chemin le plus court vers la vente.',
        intro: 'Ventes, support et campagnes sur WhatsApp, dans un seul panneau. L’IA travaille aux côtés de votre équipe et passe la main en cas de doute.',
        chatCustomer: 'Bonjour, vous avez les bottes noires en 42 ?',
        chatReply:
            'Oui ! Commandez aujourd’hui, expédition demain. Je vous envoie le lien ?',
        aiChip: 'Réponse IA · 2 s',
        conversation: 'Exemple de conversation WhatsApp',
        value1: 'Toutes les discussions, campagnes et contacts au même endroit',
        value2: 'Une IA qui répond et passe la main en cas de doute',
        value3: 'Des campagnes respectueuses du consentement avec la Cloud API de WhatsApp',
        privacy: 'Confidentialité',
        terms: 'Conditions',
        language: 'Langue',
        legal: 'Mentions légales',
        home: 'Accueil Messora',
    },
    passwordField: {
        show: 'Afficher le mot de passe',
        hide: 'Masquer le mot de passe',
        capsLock: 'Le verrouillage des majuscules est activé.',
        strength: 'Robustesse : {label}',
        weak: 'faible',
        fair: 'moyenne',
        good: 'bonne',
        strong: 'excellente',
        tooShort: 'Encore {count} caractère|Encore {count} caractères',
        tipWeak:
            'Allongez-le : une courte phrase est facile à retenir et difficile à deviner.',
        tipPersonal:
            'Il contient votre nom, votre e-mail ou votre entreprise, faciles à deviner. Ajoutez d’autres mots.',
        tipCommon: 'Il contient un mot très courant. Ajoutez d’autres mots.',
        tipFair:
            'Presque : quelques mots ou symboles de plus le rendent beaucoup plus difficile à deviner.',
        tipGood: 'Bien. Plus long, c’est encore mieux.',
        tipStrong: 'Excellent mot de passe.',
    },
    offline:
        'Pas de connexion, rien n’a été envoyé. Vérifiez votre accès à internet et réessayez.',
    validation: {
        required: 'Renseignez ce champ.',
        email: 'Saisissez une adresse e-mail valide, comme nom@entreprise.com.',
        passwordMin: 'Utilisez au moins 12 caractères.',
        terms: 'Acceptez les conditions pour continuer.',
        code: 'Saisissez le code à 6 chiffres.',
        summary:
            'Vérifiez {count} champ avant de continuer :|Vérifiez {count} champs avant de continuer :',
    },
    slug: {
        required: 'Choisissez une adresse pour votre panneau.',
        too_short: 'Utilisez au moins 3 caractères.',
        too_long: 'Utilisez au maximum 30 caractères.',
        invalid_chars:
            'Utilisez uniquement des lettres minuscules, des chiffres et des tirets.',
        edge_hyphen:
            'L’adresse ne peut ni commencer ni se terminer par un tiret.',
        double_hyphen: 'Utilisez uniquement des tirets simples.',
        reserved: 'Cette adresse est réservée. Essayez-en une autre.',
        taken: 'Cette adresse est déjà utilisée.',
        available: 'Disponible.',
        checking: 'Vérification…',
    },
    login: {
        title: 'Se connecter',
        titleTenant: 'Se connecter à {name}',
        description: 'Bon retour sur Messora.',
        descriptionTenant:
            'Bon retour. Connectez-vous avec votre e-mail professionnel.',
        submit: 'Se connecter',
        forgot: 'Mot de passe oublié ?',
        remember: 'Rester connecté',
        passwordChanged:
            'Votre mot de passe a été modifié. Connectez-vous avec le nouveau.',
        accountDeleted:
            'La suppression de votre compte est programmée et vous avez été déconnecté partout. Reconnectez-vous avant la date indiquée dans l’e-mail pour l’annuler.',
        expired:
            'La tentative de connexion a expiré. Veuillez vous reconnecter.',
        joined: 'Vous avez rejoint l’espace de travail. Connectez-vous pour continuer.',
        verified:
            'Votre adresse e-mail est vérifiée. Vous pouvez maintenant vous connecter.',
        noAccount: 'Nouveau sur Messora ?',
        signup: 'Créer un compte',
        notVerifiedTitle: 'Confirmez d’abord votre adresse e-mail',
        notVerifiedBody:
            'Ouvrez le lien que nous vous avons envoyé lors de votre inscription, ou demandez-en un nouveau.',
        resetRequiredTitle: 'Choisissez un nouveau mot de passe',
        resetRequiredBody:
            'Pour votre sécurité, un nouveau mot de passe est requis. Nous vous avons envoyé un lien de réinitialisation ; vous pouvez aussi en demander un maintenant.',
        resetRequiredLink: 'Réinitialiser mon mot de passe',
    },
    verify: {
        title: 'Authentification à deux facteurs',
        description:
            'Saisissez le code à 6 chiffres de votre application d’authentification.',
        recoveryDescription:
            'Saisissez l’un des codes de récupération que vous avez enregistrés lors de l’activation de l’authentification à deux facteurs.',
        recoveryCode: 'Code de récupération',
        authenticatorCode: 'Code d’authentification',
        digit: 'Chiffre {n} sur {total}',
        submit: 'Vérifier',
        useApp: 'Utiliser plutôt l’application d’authentification',
        useRecovery: 'Utiliser plutôt un code de récupération',
        backToSignIn: 'Se connecter avec un autre compte',
    },
    emailCode: {
        title: 'Consultez vos e-mails',
        sentTo: 'Cet appareil est nouveau pour votre compte. Nous avons envoyé un code à 6 chiffres à {email} ; il est valable 10 minutes.',
        spam: 'Pas de code ? Regardez dans vos courriers indésirables.',
        notSentTitle: 'Le code n’a pas pu être envoyé',
        notSent:
            'Nous ne pouvons pas envoyer d’e-mail pour le moment. Renvoyez le code ou revenez en arrière et connectez-vous autrement.',
        label: 'Code reçu par e-mail',
        submit: 'Se connecter',
        resend: 'Renvoyer le code',
        resendIn: 'Renvoyer dans {seconds} s',
        resent: 'Nous avons envoyé un nouveau code. Le précédent ne fonctionne plus.',
        back: 'Se connecter autrement',
    },
    signup: {
        metaTitle: 'Créer un compte',
        title: 'Commencer avec Messora',
        description:
            '14 jours gratuits, sans carte bancaire. Votre panneau est prêt en une minute.',
        name: 'Nom complet',
        email: 'E-mail professionnel',
        emailHint: 'Nous y envoyons un lien de vérification.',
        password: 'Mot de passe',
        company: 'Nom de l’entreprise',
        companyPlaceholder: 'p. ex. Easy Trade',
        terms: 'J’accepte les {terms} et la {privacy}.',
        termsField: 'Conditions d’utilisation',
        termsLink: 'conditions d’utilisation',
        privacyLink: 'politique de confidentialité',
        country: 'Pays de l’entreprise',
        countryPlaceholder: 'Choisissez un pays',
        countryHint: 'Détermine la devise et la taxe de vos factures.',
        countryBillingTry: 'Facturation en livres turques, TVA en sus.',
        countryBillingUsd: 'Facturation en dollars américains.',
        kvkkLink: 'Notice KVKK (données personnelles en Turquie)',
        submit: 'Créer le compte',
        haveAccount: 'Vous avez déjà un compte ?',
        signin: 'Se connecter',
        soonTitle: 'Les inscriptions sont fermées pour le moment',
        soonBody:
            'Il n’est pas possible de créer de nouveaux espaces de travail pour le moment. Écrivez-nous et nous configurerons le vôtre pour vous.',
        soonContact: 'Nous contacter',
        soonBack: 'Retour à la connexion',
    },
    verifyEmail: {
        sentMetaTitle: 'Consultez vos e-mails',
        sentTitle: 'Consultez vos e-mails',
        sentBody:
            'Nous avons envoyé un lien de vérification à {email}. Ouvrez-le pour activer votre compte.',
        sentBodyGeneric:
            'Nous vous avons envoyé un lien de vérification. Ouvrez-le pour activer votre compte.',
        sentHint:
            'Cela peut prendre une minute. Si vous ne le voyez pas, regardez dans le dossier des spams.',
        resend: 'Renvoyer le lien',
        resendIn: 'Renvoyer dans {seconds} s',
        resent: 'Un nouveau lien est en route.',
        emailLabel: 'Adresse e-mail',
        wrongEmail: 'Mauvaise adresse ? Inscrivez-vous à nouveau',
        metaTitle: 'Vérifier l’e-mail',
        successTitle: 'Votre e-mail est vérifié',
        successBody:
            'Votre panneau {workspace} est prêt. Connectez-vous pour continuer.',
        successBodyGeneric:
            'Votre compte est prêt. Connectez-vous pour continuer.',
        continue: 'Continuer vers la connexion',
        expiredTitle: 'Ce lien a expiré',
        expiredBody:
            'Les liens de vérification sont valables 24 heures. Demandez-en un nouveau ci-dessous.',
        invalidTitle: 'Ce lien ne fonctionne pas',
        invalidBody:
            'Il a peut-être déjà été utilisé ou copié de façon incomplète. Demandez-en un nouveau ci-dessous.',
        alreadyTitle: 'Déjà vérifiée',
        alreadyBody:
            'Cette adresse est déjà vérifiée. Vous pouvez vous connecter.',
    },
    invite: {
        code: 'Code (application d’authentification ou code de récupération)',
        metaTitle: 'Accepter l’invitation',
        title: 'Rejoindre Messora',
        titleWorkspace: 'Rejoindre {workspace}',
        invitedAs: 'Vous avez été invité en tant que {role}.',
        invitedBy: '{name} vous a invité',
        workspace: 'Espace de travail',
        role: 'Rôle',
        expires: 'Expire le',
        accept: 'Acceptez votre invitation.',
        incomplete: 'Ce lien d’invitation est incomplet.',
        invalidTitle: 'Cette invitation ne fonctionne pas',
        askAdmin: 'Demandez une nouvelle invitation à un administrateur.',
        submit: 'Rejoindre',
        existingAccount:
            'Vous avez déjà un compte Messora. Saisissez son mot de passe pour rejoindre cet espace de travail.',
        submitExisting: 'Se connecter et rejoindre',
    },
    forgot: {
        metaTitle: 'Réinitialiser le mot de passe',
        title: 'Réinitialiser votre mot de passe',
        description:
            'Nous vous enverrons par e-mail un lien pour choisir un nouveau mot de passe.',
        submit: 'Envoyer le lien',
        noEmail:
            'L’e-mail n’est pas configuré sur cette installation. Demandez à un propriétaire ou à un administrateur de réinitialiser votre accès.',
        backToSignIn: 'Retour à la connexion',
        sent: 'Si un compte existe pour cette adresse, nous avons envoyé un lien pour réinitialiser le mot de passe. Consultez votre boîte de réception.',
        sentTitle: 'Consultez votre boîte de réception',
        sentBody:
            'Si un compte existe pour {email}, un lien de réinitialisation est en route. Il est valable 30 minutes.',
        tryAgain: 'Utiliser une autre adresse',
    },
    reset: {
        title: 'Choisissez un nouveau mot de passe',
        description: 'Vous serez déconnecté de tous vos appareils.',
        submit: 'Définir le nouveau mot de passe',
        expiredTitle: 'Ce lien de réinitialisation a expiré',
        expiredBody:
            'Les liens de réinitialisation sont valables une heure et une seule fois. Demandez-en un nouveau et utilisez l’e-mail le plus récent.',
        requestNew: 'Demander un nouveau lien',
    },
    workspace: {
        metaTitle: 'Choisir un espace de travail',
        title: 'Choisir un espace de travail',
        description:
            'Vous êtes membre de plusieurs espaces de travail. Où souhaitez-vous aller ?',
        current: 'Actuel',
        open: 'Ouvrir {name}',
        role: 'Rôle : {role}',
        unavailableTitle: 'Un seul espace de travail',
        unavailableBody:
            'Vous êtes membre d’un seul espace de travail. Continuez vers votre panneau.',
        continue: 'Continuer vers le panneau',
        signOut: 'Se déconnecter',
    },
    suspended: {
        title: 'Cet espace de travail est suspendu',
        body: 'La connexion n’est pas possible pour le moment. Contactez le support Messora ou le propriétaire de l’espace de travail.',
    },
    confirmEmail: {
        metaTitle: 'Confirmer votre nouvelle adresse',
        title: 'Confirmer votre nouvelle adresse e-mail',
        submit: 'Confirmer l’adresse',
        successTitle: 'Votre adresse e-mail a été modifiée',
        successBody: 'Reconnectez-vous avec la nouvelle adresse.',
        invalidTitle: 'Ce lien ne fonctionne pas',
        invalidBody:
            'Il a peut-être expiré ou déjà été utilisé. Demandez à nouveau la modification depuis votre profil.',
        continue: 'Continuer vers la connexion',
    },
};
export default auth;

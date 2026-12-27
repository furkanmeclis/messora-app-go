import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub, Google and Apple. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Utiliser une clé d’accès',
        signingIn: 'Connexion en cours…',
        or: 'ou',
        unsupported: 'Ce navigateur ne prend pas en charge les clés d’accès.',
        cancelled: 'La fenêtre de clé d’accès a été fermée. Réessayez.',
        failed: 'Cette clé d’accès n’a pas pu être vérifiée. Réessayez ou utilisez votre mot de passe.',
    },
    oauth: {
        continueWith: 'Continuer avec {provider}',
        signupWith: 'S’inscrire avec {provider}',
        appleContinue: 'Continuer avec Apple',
        appleSignup: 'S’inscrire avec Apple',
        moveOn: 'Continuer',
        errors: {
            OAUTH_PROVIDER_DISABLED:
                'Cette méthode de connexion n’est pas disponible.',
            OAUTH_STATE_INVALID:
                'La tentative de connexion a expiré ou a déjà été utilisée. Recommencez.',
            OAUTH_FAILED:
                'Le fournisseur n’a pas confirmé la connexion. Réessayez.',
            OAUTH_EMAIL_UNVERIFIED:
                'Votre compte chez ce fournisseur n’a pas d’adresse e-mail vérifiée. Vérifiez-la d’abord chez le fournisseur.',
            OAUTH_NO_ACCOUNT:
                'Aucun compte Messora n’existe pour cette adresse. Connectez-vous avec votre mot de passe ou demandez une invitation.',
            OAUTH_RELAY_NO_ACCOUNT:
                'Apple masque votre adresse e-mail : Messora ne peut donc pas retrouver le compte ou l’invitation correspondants. Connectez-vous avec l’adresse à laquelle vous avez été invité, puis associez Apple sous Compte → Sécurité.',
            OAUTH_ACCOUNT_UNVERIFIED:
                'Confirmez d’abord votre adresse e-mail Messora, puis associez ce compte.',
            OAUTH_IDENTITY_TAKEN:
                'Ce compte est déjà associé à un autre compte Messora.',
            OAUTH_ALREADY_LINKED:
                'Un compte de ce fournisseur est déjà associé. Dissociez-le d’abord.',
            INVALID_CREDENTIALS:
                'Votre compte n’a pas accès à cet espace de travail.',
            denied: 'La connexion a été annulée chez le fournisseur.',
            generic: 'La connexion n’a pas fonctionné. Réessayez.',
        },
        signupNotice:
            '{provider} a confirmé {email}. Choisissez un mot de passe et indiquez le nom de votre entreprise pour terminer.',
        relayNotice:
            'Apple masque votre propre adresse : les messages envoyés à celle-ci vous sont transférés. Si vous avez déjà un compte ou une invitation à une autre adresse, connectez-vous avec celle-ci et associez Apple sous Compte → Sécurité.',
    },
    offer: {
        title: 'La prochaine fois, sans mot de passe',
        body: 'Ajoutez une clé d’accès sur cet appareil : votre empreinte, votre visage ou le code PIN de l’appareil suffit, sans mot de passe ni code.',
        add: 'Ajouter une clé d’accès',
        later: 'Pas maintenant',
    },
    passkeys: {
        title: 'Clés d’accès',
        description:
            'Connectez-vous avec votre empreinte digitale, votre visage ou le code PIN de votre appareil — sans mot de passe ni code. Une clé d’accès vaut authentification à deux facteurs.',
        add: 'Ajouter une clé d’accès',
        name: 'Nom de l’appareil',
        namePlaceholder: 'p. ex. MacBook, iPhone',
        save: 'Enregistrer',
        none: 'Aucune clé d’accès pour le moment.',
        created: 'Ajoutée le {date}',
        lastUsed: 'Dernière utilisation : {date}',
        neverUsed: 'Pas encore utilisée',
        synced: 'Synchronisée',
        rename: 'Renommer',
        remove: 'Retirer',
        removeTitle: 'Retirer cette clé d’accès ?',
        removeBody: 'Vous ne pourrez plus vous connecter avec elle.',
        added: 'Clé d’accès ajoutée.',
        renamed: 'Clé d’accès renommée.',
        removed: 'Clé d’accès retirée.',
        unavailable:
            'Les clés d’accès fonctionnent sur les adresses Messora (app.{base} et le sous-domaine de votre entreprise), pas sur les domaines personnalisés.',
        unsupported: 'Ce navigateur ne peut pas créer de clés d’accès.',
        totpCode: 'Code d’authentification',
        totpHint:
            'Confirmez avec un code de votre application d’authentification pour ajouter ou retirer une clé d’accès.',
        addHint:
            'Après le code, le navigateur demande votre empreinte, votre visage ou votre code PIN.',
        addedBody:
            'La prochaine fois, vous pourrez vous connecter avec « {name} », sans mot de passe ni code.',
        removedBody: '« {name} » ne permet plus de se connecter.',
        cancelled: 'La fenêtre du navigateur a été fermée ou a expiré.',
    },
    linked: {
        title: 'Comptes associés',
        description:
            'Connectez-vous avec GitHub, Google ou Apple. L’association et la dissociation nécessitent une confirmation récente.',
        link: 'Associer',
        unlink: 'Dissocier',
        unlinkTitle: 'Dissocier {provider} ?',
        unlinkBody:
            'Vous ne pourrez plus vous connecter avec ce compte. Votre mot de passe continue de fonctionner.',
        linkedAs: 'Associé en tant que {email}',
        relay: 'Apple masque votre adresse et vous transfère les messages envoyés à celle-ci.',
        relayOff:
            'Vous avez désactivé chez Apple le transfert de cette adresse : les messages qui y sont envoyés ne vous parviennent pas.',
        notLinked: 'Non associé',
        linkedDone: 'Compte {provider} associé.',
        unlinked: 'Compte {provider} dissocié.',
    },
    admin: {
        nav: 'Méthodes de connexion',
        accountNav: 'Mon compte',
        title: 'Méthodes de connexion',
        description:
            'Connexion avec GitHub, Google et Apple pour les membres des entreprises. Chaque méthode reste désactivée tant que vous n’avez pas ajouté ses informations et ne l’avez pas activée.',
        allowSignup: 'Autoriser l’inscription avec GitHub, Google ou Apple',
        allowSignupHint:
            'Une personne sans compte peut s’inscrire via un fournisseur (son adresse vérifiée est utilisée).',
        emailCode: 'Code par e-mail sur les nouveaux appareils',
        emailCodeHint:
            'Sans authentification à deux facteurs, il faut saisir un code reçu par e-mail après le mot de passe sur un appareil non reconnu. Envoyez un e-mail de test depuis les paramètres de la plateforme avant d’activer cette option.',
        mailMissing:
            'L’expéditeur d’e-mails de la plateforme n’est pas configuré : cette option ne peut pas être activée.',
        olderApps: 'Autoriser les anciennes versions de l’application',
        olderAppsHint:
            'Les versions antérieures à la {version} ne connaissent pas l’étape du code et se connectent sans lui pour le moment. Désactivez cette option dès que la {version} est dans les stores, ou fixez la version minimale de l’application à {version}.',
        olderOpen:
            'Anciennes versions pouvant se connecter sans code : {platforms}',
        olderClosed: 'Aucune ancienne version ne peut se connecter sans code.',
        appPasskeys: 'Clés d’accès dans l’application mobile',
        appPasskeysHint:
            'À l’activation, le serveur vérifie les deux fichiers d’association du domaine principal.',
        appPasskeysMissing:
            'Définissez d’abord les identifiants de l’application sur le serveur. Il manque : {missing}',
        enabled: 'Activé',
        clientId: 'ID client',
        clientSecret: 'Secret client',
        secretSet: 'Enregistré — saisissez-en un nouveau pour le remplacer',
        secretUnset: 'Non défini',
        callbackUrl: 'URL de rappel',
        callbackHint:
            'Enregistrez cette URI de redirection chez le fournisseur.',
        mobileTitle: 'Application mobile',
        mobileHint:
            'Les ID client OAuth de l’application Messora (Google Cloud → Identifiants, type Android ou iOS). Séparez-en plusieurs par des virgules. Sans ID, l’application ne propose pas la connexion avec Google.',
        androidClientIds: 'ID client Android',
        iosClientIds: 'ID client iOS',
        saved: 'Paramètres de connexion enregistrés.',
        save: 'Enregistrer',
        clearSecret: 'Supprimer le secret',
        apple: {
            keySet: 'Clé privée enregistrée — collez-en une nouvelle pour la remplacer',
            keyUnset: 'Clé privée non définie',
            servicesId: 'Services ID',
            teamId: 'ID d’équipe (Team ID)',
            keyId: 'ID de clé (Key ID)',
            key: 'Clé privée (.p8)',
            keyHint:
                'Collez l’intégralité du contenu du fichier .p8. Apple ne permet de le télécharger qu’une fois ; Messora le conserve chiffré et ne l’affiche plus jamais.',
            returnUrl: 'Return URL',
            returnUrlHint:
                'Enregistrez-la dans le Services ID, avec {domain} comme domaine.',
            notificationUrl: 'Adresse de notification',
            notificationHint:
                'Enregistrez-la dans l’App ID principal (Server-to-Server Notification Endpoint). Apple y signale qu’une personne a mis fin à la connexion.',
            bundleId: 'Bundle ID iOS',
            bundleHint:
                'Sans lui, l’application iOS ne propose pas la connexion avec Apple ni, en raison des règles de l’App Store, celle avec Google.',
            test: 'Tester la clé',
            notSigned:
                'La clé enregistrée ne peut pas signer. Collez à nouveau le fichier .p8.',
            removeKey: 'Supprimer la clé',
            check: {
                accepted: 'Apple accepte la clé pour {id}.',
                refused:
                    'Apple refuse la clé pour {id}. Vérifiez les identifiants et que la clé est autorisée pour « Sign in with Apple » et cette application.',
                unknown:
                    'Apple n’a pas répondu pour {id}. Réessayez plus tard.',
            },
        },
        accountTitle: 'Mon compte',
        accountDescription:
            'Vos informations, l’apparence du panneau et votre mode de connexion ici.',
        accountProfile: 'Mes informations',
        accountName: 'Nom',
        accountEmail: 'E-mail',
        accountMfa: 'Double authentification',
        accountSessionEnds: 'Fin de cette session',
        accountAppearance: 'Langue et apparence',
        accountAppearanceHint:
            'Appliqué dès le choix, dans ce navigateur uniquement.',
    },
};
export default signin;

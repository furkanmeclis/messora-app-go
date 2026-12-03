import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub / Google. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Utiliser une clé d’accès',
        or: 'ou',
        unsupported: 'Ce navigateur ne prend pas en charge les clés d’accès.',
        cancelled: 'La fenêtre de clé d’accès a été fermée. Réessayez.',
        failed: 'Cette clé d’accès n’a pas pu être vérifiée. Réessayez ou utilisez votre mot de passe.',
    },
    oauth: {
        continueWith: 'Continuer avec {provider}',
        signupWith: 'S’inscrire avec {provider}',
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
    },
    linked: {
        title: 'Comptes associés',
        description:
            'Connectez-vous avec GitHub ou Google. L’association et la dissociation nécessitent une confirmation récente.',
        link: 'Associer',
        unlink: 'Dissocier',
        unlinkTitle: 'Dissocier {provider} ?',
        unlinkBody:
            'Vous ne pourrez plus vous connecter avec ce compte. Votre mot de passe continue de fonctionner.',
        linkedAs: 'Associé en tant que {email}',
        notLinked: 'Non associé',
        linkedDone: 'Compte {provider} associé.',
        unlinked: 'Compte {provider} dissocié.',
    },
    admin: {
        nav: 'Méthodes de connexion',
        accountNav: 'Ma sécurité',
        title: 'Méthodes de connexion',
        description:
            'Connexion avec GitHub et Google pour les membres des entreprises. Les deux sont désactivées tant que vous n’avez pas ajouté le client et ne les avez pas activées.',
        allowSignup: 'Autoriser l’inscription avec GitHub ou Google',
        allowSignupHint:
            'Une personne sans compte peut s’inscrire via un fournisseur (son adresse vérifiée est utilisée).',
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
        accountTitle: 'Ma sécurité',
        accountDescription:
            'Clés d’accès pour le panneau d’administration. L’authentification à deux facteurs reste active comme moyen de récupération.',
    },
};
export default signin;

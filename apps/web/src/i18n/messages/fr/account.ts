import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Profil',
        description: 'Comment votre équipe vous voit.',
        personalDetails: 'Informations personnelles',
        signedInAs: 'Connecté en tant que {email} ({role}).',
        name: 'Nom',
        timezone: 'Fuseau horaire',
        language: 'Langue',
        saved: 'Profil enregistré.',
        email: 'Adresse e-mail',
        emailHint:
            'Votre adresse de connexion dans tous les espaces de travail.',
        regional: 'Langue et région',
        regionalHint:
            'Les dates et heures de tout le panneau suivent ces réglages.',
        localTime: 'Votre heure locale : {time}',
        memberSince: 'Membre depuis le {date}',
        lastSignIn: 'Dernière connexion le {date}',
        twoFactorOn: 'Deux facteurs activé',
        twoFactorOff: 'Deux facteurs désactivé',
        overview: 'Votre compte',
        permissions: '{count} autorisation|{count} autorisations',
        quickLinks: 'Raccourcis',
        changePassword: 'Changer le mot de passe',
        manageTwoFactor: 'Authentification à deux facteurs',
        manageSessions: 'Appareils connectés',
        personalTheme: 'Vos couleurs',
        personalThemeHint: 'Uniquement pour vous, sur cet appareil.',
        keyboardHint:
            'Appuyez sur ? n’importe où pour voir les raccourcis clavier.',
    },
    emailChange: {
        open: 'Changer d’adresse e-mail',
        title: 'Changer votre adresse e-mail',
        description:
            'Vous vous connectez avec {current} dans tous les espaces de travail. Nous envoyons un lien de confirmation à la nouvelle adresse ; le changement prend effet dès que vous l’ouvrez.',
        newEmail: 'Nouvelle adresse e-mail',
        submit: 'Envoyer le lien de confirmation',
        sent: 'Consultez {email} : ouvrez le lien qui s’y trouve pour confirmer le changement.',
    },
    security: {
        title: 'Sécurité',
        description:
            'Mot de passe, authentification à deux facteurs et sessions actives.',
        mfaRequiredTitle: 'L’authentification à deux facteurs est obligatoire',
        mfaRequiredBody:
            'Votre rôle exige une application d’authentification. Configurez-la ci-dessous pour accéder au panneau.',
        score: 'Protection du compte',
        scoreLevels: {
            strong: 'Forte',
            fair: 'Moyenne',
            weak: 'À améliorer',
        },
        checks: {
            twoFactor: 'L’authentification à deux facteurs est activée',
            twoFactorOff: 'Activez l’authentification à deux facteurs',
            recovery: 'Des codes de récupération sont disponibles',
            sessions: 'Seul cet appareil est connecté',
            sessionsMany: '{count} appareils sont connectés',
        },
    },
    password: {
        title: 'Mot de passe',
        description: 'Le modifier vous déconnecte partout ailleurs.',
        current: 'Mot de passe actuel',
        new: 'Nouveau mot de passe',
        newHint: 'Au moins 12 caractères.',
        show: 'Afficher le mot de passe',
        hide: 'Masquer le mot de passe',
        strength: {
            weak: 'Faible',
            fair: 'Moyen',
            good: 'Bon',
            strong: 'Fort',
        },
        submit: 'Changer le mot de passe',
        changed:
            'Mot de passe modifié. Les autres sessions ont été déconnectées.',
    },
    sessions: {
        title: 'Appareils et sessions',
        description:
            'L’application mobile Messora sur vos téléphones et tablettes, et les navigateurs connectés à votre compte.',
        browsers: 'Navigateurs',
        thisDevice: 'Cet appareil',
        unknownAddress: 'Adresse inconnue',
        lastActive: '{ip} · dernière activité {time}',
        signOut: 'Se déconnecter',
        signOutOthers: 'Déconnecter toutes les autres sessions',
        unknownDevice: 'Appareil inconnu',
        browser: 'Navigateur',
        browserOn: '{browser} sur {os}',
        ended: 'Session terminée.',
        othersEnded: 'Toutes les autres sessions ont été déconnectées.',
    },
    devices: {
        title: 'Application mobile',
        app: 'Application Messora {version}',
        platform: {
            android: 'Android',
            ios: 'iOS',
        },
        unnamed: 'Téléphone ou tablette',
        push: 'Notifications activées',
        lastActive: 'Dernière activité {time}',
        signOut: 'Déconnecter',
        confirmTitle: 'Déconnecter {name} ?',
        confirmBody:
            'L’application sur cet appareil est déconnectée immédiatement et ne reçoit plus de notifications. Une nouvelle connexion nécessitera votre mot de passe.',
        ended: 'L’appareil a été déconnecté.',
    },
    twoFactor: {
        title: 'Authentification à deux facteurs',
        description:
            'La connexion demande aussi un code issu d’une application d’authentification comme 1Password, Google Authenticator ou Aegis.',
        on: 'Activée',
        off: 'Désactivée',
        qrAlt: 'Code QR pour votre application d’authentification',
        scan: 'Scannez le code QR ou saisissez cette clé manuellement :',
        code: 'Code de l’application',
        turnOn: 'Activer',
        turnOff: 'Désactiver',
        setUpNow: 'Configurer maintenant',
        newCodes: 'Nouveaux codes de récupération',
        turnedOff: 'L’authentification à deux facteurs a été désactivée.',
        recoveryIntro:
            'Conservez ces codes de récupération en lieu sûr. Chacun fonctionne une fois si vous perdez votre téléphone.',
        recoveryWarning: 'Ils ne seront plus affichés.',
        recoveryCopied: 'Codes de récupération copiés',
        savedThem: 'Je les ai enregistrés',
    },
    reauth: {
        title: 'Confirmez votre identité',
        description:
            'Cette action nécessite une nouvelle confirmation. Elle reste valable 10 minutes.',
        password: 'Mot de passe',
        code: '…ou code d’authentification',
        confirm: 'Confirmer',
    },
};
export default account;

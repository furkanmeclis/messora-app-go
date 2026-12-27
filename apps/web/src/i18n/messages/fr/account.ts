import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Profil',
        description: 'Comment votre équipe vous voit.',
        personalDetails: 'Informations personnelles',
        name: 'Nom',
        role: 'Rôle',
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
        country: 'Votre région',
        countryPlaceholder: 'Choisissez un pays',
        countryHint:
            'Propose votre langue et votre fuseau horaire et détermine les mentions légales affichées. La facturation suit la région de l’entreprise.',
        useRegionDefaults:
            'Utiliser aussi {language} et l’heure de {timezone} ?',
        useRegionDefaultsAction: 'Utiliser',
        memberSince: 'Membre depuis le {date}',
        personalTheme: 'Vos couleurs',
        personalThemeHint: 'Uniquement pour vous, sur cet appareil.',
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
        signedIn: 'Appareils connectés',
        mfaRequiredTitle: 'L’authentification à deux facteurs est obligatoire',
        mfaRequiredBody:
            'Votre rôle exige une application d’authentification. Configurez-la ci-dessous pour accéder au panneau.',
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
        signOutOthersTitle: 'Déconnecter toutes les autres sessions ?',
        signOutOthersText:
            'Vous restez connecté ici. Il faudra se reconnecter sur tous les autres appareils. Tous les appareils reconnus sont oubliés.',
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
    recognized: {
        title: 'Appareils reconnus',
        description:
            'Tant que l’authentification à deux facteurs est désactivée, votre mot de passe suffit sur ces appareils. Sur les autres, nous vous envoyons un code par e-mail.',
        thisDevice: 'Cet appareil',
        app: 'Application mobile',
        lastUsed: 'Dernière connexion {time}, reconnu jusqu’au {until}',
        forget: 'Oublier',
        forgotten: 'Appareil oublié. La prochaine connexion demandera un code.',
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
        enterCode: 'Saisissez le code affiché par l’application :',
        newCodesTitle: 'Créer de nouveaux codes de récupération ?',
        newCodesText:
            'Les codes que vous aviez enregistrés cessent aussitôt de fonctionner. Enregistrez les nouveaux tout de suite : ils ne s’affichent qu’une fois.',
        turnOffTitle: 'Désactiver l’authentification à deux facteurs ?',
        turnOffText:
            'Votre mot de passe suffira alors pour vous connecter. Si votre entreprise exige l’authentification à deux facteurs, vous devrez la configurer à nouveau aussitôt.',
        recoveryTitle:
            'La double authentification est activée. Vos codes de récupération',
    },
    reauth: {
        title: 'Confirmez votre identité',
        description:
            'Cette action nécessite une nouvelle confirmation. Elle reste valable 10 minutes.',
        password: 'Mot de passe',
        code: '…ou code d’authentification',
        confirm: 'Confirmer',
    },
    deletion: {
        title: 'Supprimer le compte',
        intro: 'Votre compte est supprimé {days} jours après votre demande. D’ici là, une nouvelle connexion annule la suppression. Ensuite, elle est irréversible.',
        cancelled:
            'Vous vous êtes reconnecté le {date} : la suppression de votre compte a donc été annulée. Votre compte reste inchangé.',
        whatSessions:
            'Vous êtes immédiatement déconnecté sur tous vos appareils.',
        whatErase:
            'Au bout de {days} jours, votre profil, vos méthodes de connexion, vos clés d’accès, vos appareils, vos paramètres de notification et les clés API que vous avez créées sont effacés.',
        whatWorkspaces:
            'Les espaces de travail que vous partagez avec un autre propriétaire continuent sans vous. Pour un espace dont vous êtes le seul propriétaire, vous choisissez : le confier à un autre membre ou le supprimer avec votre compte.',
        whatKept:
            'Les factures et autres documents de facturation exigés par la loi sont conservés sans vos coordonnées. Les journaux d’audit ne gardent qu’un identifiant anonyme. Les sauvegardes sont écrasées sous {backupDays} jours.',
        button: 'Supprimer mon compte…',
        notAllowed:
            'Les administrateurs de la plateforme ne peuvent pas supprimer leur compte ici. Demandez d’abord à un autre administrateur de retirer votre accès administrateur.',
        dialogTitle: 'Supprimer votre compte ?',
        dialogDescription:
            'Confirmez avec votre mot de passe. Vous pouvez annuler dans les {days} jours en vous reconnectant.',
        workspaces: 'Vos espaces de travail',
        workspacesHint:
            'Choisissez ce que devient chaque espace dont vous êtes le seul propriétaire.',
        actions: {
            leave: 'Quitter',
            transfer: 'Transmettre',
            delete: 'Supprimer l’espace',
        },
        actionHints: {
            leave: 'Vous quittez cet espace ; il continue avec ses autres propriétaires.',
            transfer:
                'Le membre choisi devient propriétaire dès maintenant. Ce changement reste si vous annulez la suppression.',
            delete: 'Supprimé avec votre compte : les numéros WhatsApp sont déconnectés, les campagnes et automatisations s’arrêtent, l’abonnement prend fin et les données de l’espace sont effacées.',
        },
        newOwner: 'Nouveau propriétaire',
        password: 'Mot de passe',
        code: 'Code d’authentification ou de récupération',
        codeHint:
            'L’authentification à deux facteurs est activée sur votre compte.',
        reason: 'Pourquoi partez-vous ? (facultatif)',
        confirm:
            'Je comprends que mon compte sera définitivement supprimé dans {days} jours si je ne me reconnecte pas d’ici là.',
        confirmWithWorkspaces:
            'Je comprends que mon compte et les espaces {workspaces} seront définitivement supprimés dans {days} jours si je ne me reconnecte pas d’ici là.',
        submit: 'Supprimer mon compte',
        wrongPassword: 'Le mot de passe est incorrect.',
    },
};
export default account;

import type { Messages } from '../en';

const mobileApp: Messages['mobileApp'] = {
    nav: {
        versions: 'Versions',
        sourceMaps: 'Source maps',
    },
    platform: { ios: 'iOS', android: 'Android' },
    versions: {
        title: 'Versions de l’application',
        description:
            'La version la plus récente dans les stores et la plus ancienne encore utilisable. Les applications plus anciennes affichent un écran de mise à jour.',
        latest: 'Dernière version',
        latestHint:
            'L’application propose une mise à jour si elle est plus ancienne.',
        minimum: 'Version minimale',
        minimumHint:
            'Les applications plus anciennes doivent être mises à jour avant utilisation. Vide : aucune.',
        storeUrl: 'Lien du store',
        messageTr: 'Message de mise à jour (turc)',
        messageEn: 'Message de mise à jour (anglais)',
        messageHint: 'Facultatif. Vide : le texte de l’application.',
        badVersion: 'Écrivez les versions au format 1.0.1.',
        aboveLatest:
            'La version minimale est plus récente que la dernière version. Tous les utilisateurs devraient installer une mise à jour absente du store.',
        impact: '{below} appareils actifs sur {total} sont plus anciens et devront se mettre à jour.',
        impactUnknown:
            '{count} appareils n’ont pas encore indiqué leur version.',
        impactLoading: 'Comptage des appareils qui devraient se mettre à jour…',
        noVersion: 'inconnue',
        audited: 'Chaque modification est inscrite au journal d’audit.',
        updatedAt: 'Dernière modification {time}.',
        saved: 'Versions de l’application enregistrées',
    },
    errors: {
        title: 'Erreurs de l’application',
        description:
            'Erreurs et plantages signalés par l’application mobile, regroupés. Les rapports sont conservés 90 jours et ne contiennent ni contenu de message ni donnée personnelle.',
        empty: 'Aucune erreur signalée.',
        search: 'Rechercher des erreurs',
        version: 'Version',
        allPlatforms: 'Toutes les plateformes',
        allKinds: 'Tous les types',
        back: 'Erreurs de l’application',
        saved: 'Erreur mise à jour',
        columns: {
            error: 'Erreur',
            kind: 'Type',
            platforms: 'Plateforme',
            versions: 'Versions',
            count: 'Rapports',
            installs: 'Installations',
            lastSeen: 'Vue en dernier',
            status: 'Statut',
        },
        kinds: {
            js_error: 'Erreur JavaScript',
            js_fatal: 'Erreur JavaScript fatale',
            native_crash: 'Plantage natif',
            anr: 'Ne répond pas',
        },
        reasons: {
            background_exit:
                'N’a pas pu se fermer en arrière-plan (arrêtée par iOS)',
        },
        detail: {
            firstSeen: 'Vue en premier',
            lastSeen: 'Vue en dernier',
            resolvedIn: 'Résolue dans',
            regressionHint:
                'Elle se rouvre d’elle-même si une version plus récente la signale.',
            versions: 'Versions',
            version: 'Version',
            reports: 'Derniers rapports',
            occurredAt: 'Heure',
            reportPeriodEnd: 'Fin de la période du rapport',
            reportPeriodHint:
                'iOS indique la fin de la période du rapport, pas le moment du plantage : il a eu lieu avant. La mise à jour est celle qui a envoyé le rapport.',
            update: 'Mise à jour',
            device: 'Appareil',
            locale: 'Langue',
            screen: 'Écran',
            signedIn: 'Connecté',
            stack: 'Pile',
            symbolicated: 'Symbolisée',
            notSymbolicated: 'Non symbolisée',
            showRaw: 'Afficher tel qu’envoyé',
            showSymbolicated: 'Afficher symbolisée',
            showReadable: 'Afficher lisible',
            crashedThreadEmpty:
                'iOS a envoyé sans aucune trame le thread qui a planté : ce rapport ne montre pas où en était l’application. Les autres threads étaient seulement en cours à ce moment.',
            crashedThreadMissing:
                'Le rapport a été coupé avant le thread qui a planté. Les threads ci-dessous étaient seulement en cours à ce moment.',
            breadcrumbs: 'Étapes avant l’erreur',
            noBreadcrumbs: 'Aucune étape enregistrée.',
        },
    },
    sourceMaps: {
        title: 'Source maps',
        description:
            'Les source maps JavaScript des builds. Les piles d’erreurs d’une version avec map montrent les fichiers et lignes de l’application.',
        token: 'Jeton d’envoi',
        tokenSet: 'Un jeton se terminant par {hint} existe (créé {time}).',
        tokenUnset:
            'Pas encore de jeton. Créez-en un pour la chaîne de build (EAS).',
        shownOnce:
            'Copiez le jeton maintenant : il n’est affiché qu’une fois. Enregistrez-le comme MESSORA_SOURCEMAP_TOKEN dans les secrets de build.',
        create: 'Créer un jeton',
        rotate: 'Créer un nouveau jeton',
        rotateTitle: 'Remplacer le jeton d’envoi ?',
        rotateWarning:
            'Le jeton actuel cesse aussitôt de fonctionner. Les builds qui l’utilisent doivent recevoir le nouveau.',
        rotated: 'Nouveau jeton d’envoi créé',
        howTo: 'Après chaque build ou mise à jour, envoyez sa map :',
        uploaded: 'Maps envoyées',
        empty: 'Aucune source map envoyée.',
        build: 'Build',
        size: 'Taille',
        uploadedAt: 'Envoyée',
    },
    prompt: {
        title: 'Téléchargez l’application Messora',
        body: 'Répondez à vos conversations et suivez vos campagnes sur iPhone et iPad.',
        cta: 'App Store',
        dismiss: 'Plus tard',
    },
    menu: 'Application mobile',
};

export default mobileApp;

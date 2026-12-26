import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Canaux',
    description: 'Vos comptes WhatsApp connectés et vos numéros de téléphone.',
    loading: 'Chargement',
    accounts: {
        title: 'Comptes WhatsApp',
        description:
            'Les comptes WhatsApp Business auxquels appartiennent vos numéros.',
        label: 'Comptes WhatsApp',
        empty: 'Aucun compte WhatsApp connecté',
        emptyManage:
            'Connectez un compte WhatsApp Business pour envoyer des messages, des modèles et des campagnes.',
        emptyAsk:
            'Demandez à un administrateur de connecter un compte WhatsApp Business.',
        statuses: {
            active: 'Actif',
            error: 'Erreur',
            disabled: 'Désactivé',
            disconnected: 'Déconnecté',
        },
        disconnected: {
            reconnect: 'Reconnecter',
            reconnectHint:
                'Choisissez le même compte WhatsApp Business et le même numéro dans la fenêtre de Meta. Les réponses en attente sont envoyées et les campagnes en pause reprennent là où elles se sont arrêtées.',
            reconnectManaged: 'Reconnecter',
            reconnectManagedHint:
                'Messora a connecté ce numéro pour vous ; la fenêtre de Meta ne s’ouvre pas. Les réponses en attente sont envoyées et les campagnes en pause reprennent là où elles se sont arrêtées.',
            reconnectOwnHint:
                'Saisissez un nouveau jeton d’accès. Les réponses en attente sont envoyées et les campagnes en pause reprennent là où elles se sont arrêtées.',
            since: 'Rien n’est envoyé depuis le {when}. Les réponses de la boîte de réception attendent et les campagnes sont en pause.',
            reasons: {
                partner_removed:
                    'La connexion a été supprimée dans l’application WhatsApp Business ou dans Business Manager.',
                app_uninstalled:
                    'L’application Messora a été retirée du compte WhatsApp Business.',
                offboarded:
                    'WhatsApp a mis fin à la connexion de ce numéro. Cela peut arriver si l’application WhatsApp Business n’est pas ouverte pendant longtemps ou change de téléphone.',
                token_lost: 'Meta n’accepte plus l’accès du compte.',
            },
        },
        noAppSecret: 'Pas de secret d’application',
        wabaId: 'ID WABA',
        appId: 'App ID',
        lastSynced: 'Dernière synchronisation',
        connected: 'Connecté',
        sync: 'Synchroniser',
        synced: '{numbers} numéro(s) et {templates} modèle(s) synchronisés.',
        enable: 'Activer',
        disable: 'Désactiver',
        lastErrorHint:
            'Tant que la connexion n’est pas rétablie, les envois échouent immédiatement.',
        viewTemplates: 'Voir les modèles',
    },
    connect: {
        open: 'Connecter un compte',
        title: 'Connecter un compte WhatsApp Business',
        description:
            'Utilisez un jeton permanent d’utilisateur système avec les autorisations whatsapp_business_messaging et whatsapp_business_management. Messora le vérifie auprès de Meta avant toute sauvegarde.',
        name: 'Nom',
        namePlaceholder: 'Marque principale',
        wabaId: 'ID du compte WhatsApp Business',
        digitsOnly: 'Chiffres uniquement',
        wabaIdHint:
            'Chiffres uniquement, depuis Meta Business Suite → Comptes WhatsApp.',
        accessToken: 'Jeton d’accès',
        accessTokenHint: 'Stocké chiffré ; il n’est plus jamais affiché.',
        appId: 'App ID',
        appIdHint: 'Votre application Meta : Paramètres de l’app → Général.',
        appSecret: 'Secret d’application',
        appSecretHint:
            'Même page que l’App ID. Il vérifie la signature de chaque webhook envoyé par votre application ; stocké chiffré, jamais réaffiché.',
        submit: 'Connecter',
        done: 'Compte connecté. Les numéros et les modèles ont été importés.',
    },
    edit: {
        open: 'Modifier / remplacer le jeton',
        title: 'Modifier {name}',
        description:
            'Laissez un secret vide pour conserver l’actuel. Un nouveau jeton est d’abord vérifié auprès de Meta.',
        nameHint: 'Ce nom n’apparaît que dans Messora.',
        name: 'Nom',
        accessToken: 'Nouveau jeton d’accès',
        accessTokenHint:
            'Vérifié d’abord auprès de Meta (validité, autorisations, expiration). Un jeton fonctionnel réactive immédiatement le compte.',
        appIdHint:
            'Avec l’App ID et le secret, Messora peut lire l’expiration du jeton et transformer les jetons utilisateur de courte durée en jetons de 60 jours.',
        appSecret: 'Nouveau secret d’application',
        secretConfigured: 'Un secret d’application est configuré.',
        noSecret:
            'Pas encore de secret d’application : les webhooks sont rejetés tant que vous n’en ajoutez pas un.',
        disabled: 'Compte désactivé.',
        enabled: 'Compte activé.',
        credentialsUpdated: 'Identifiants mis à jour.',
        updated: 'Compte mis à jour.',
    },
    token: {
        permanent: 'Jeton permanent',
        until: 'Valable jusqu’au {date}',
        expired: 'Jeton expiré',
        unknown: 'Jeton non vérifié',
        systemUser: 'Jeton d’utilisateur système',
        type: 'Jeton {type}',
        checkedAt: 'Vérifié {date}',
        neverChecked: 'Jamais vérifié',
        check: 'Vérifier la connexion',
        checkOk: 'La connexion fonctionne.',
        checkFailed: 'Meta a refusé le jeton ; consultez le compte.',
        replace: 'Remplacer le jeton',
        code: 'Code {code}',
        metaSays: 'Message de Meta : {text}',
        problemHint:
            'Rien ne peut être envoyé depuis ce compte tant que sa connexion n’est pas renouvelée. Les messages en attente échouent pour cette raison.',
    },
    guide: {
        title: 'Obtenir un jeton qui n’expire jamais',
        why: 'Les jetons copiés depuis le tableau de bord de l’app ou le Graph Explorer expirent en quelques heures ou jours, et le compte cesse alors d’envoyer. Un jeton d’utilisateur système n’expire pas.',
        step1: 'Ouvrez Paramètres de l’entreprise Meta → Utilisateurs → Utilisateurs système et ajoutez un utilisateur système avec le rôle Admin.',
        step2: 'Attribuez les ressources : votre compte WhatsApp (contrôle total) et votre application Meta.',
        step3: 'Cliquez sur « Générer un nouveau token », choisissez votre application et réglez l’expiration du token sur « Jamais ».',
        step4: 'Cochez les autorisations whatsapp_business_messaging et whatsapp_business_management.',
        step5: 'Copiez le jeton et collez-le ici. Messora le vérifie auprès de Meta avant de l’enregistrer.',
        open: 'Ouvrir les utilisateurs système dans les Paramètres de l’entreprise',
    },
    disconnect: {
        open: 'Déconnecter',
        title: 'Déconnecter {name} ?',
        blockedTitle: 'Ce compte ne peut pas être supprimé',
        description:
            'Ses numéros et modèles sont supprimés de Messora. Les comptes avec un historique de messages ne peuvent pas être supprimés ; désactivez-les plutôt.',
        blockedDescription:
            '{reason} Les conversations et l’historique de livraison font référence à ses numéros, il est donc conservé ; un compte désactivé n’envoie rien et peut être réactivé plus tard.',
        disableInstead: 'Désactiver plutôt',
        confirm: 'Déconnecter',
        done: 'Compte déconnecté.',
    },
    phoneApp: {
        title: 'Numéros aussi utilisés sur le téléphone',
        description:
            'Ces numéros sont aussi ouverts dans l’application WhatsApp Business du téléphone. Les messages écrits d’un côté ou de l’autre s’affichent sur le téléphone et dans la boîte de réception.',
        limit: 'Au plus {mps} messages par seconde sont envoyés. Cette limite est fixée par Meta.',
        contacts: 'Carnet d’adresses du téléphone',
        history: 'Historique des discussions',
        counts: '{messages} messages et {contacts} nouveaux contacts transférés.',
        contactStates: {
            pending:
                'pas encore accepté par Meta, nouvelle tentative automatique',
            requested:
                'demandé ; les contacts reçus apparaissent dans Contacts',
            transferred_earlier: 'déjà demandé, ne sera pas redemandé',
            requested_elsewhere:
                'demandé par une autre connexion, n’arrive pas dans Messora',
            failed: 'non transféré, le délai est dépassé',
        },
        historyStates: {
            pending:
                'pas encore accepté par Meta, nouvelle tentative automatique',
            waiting: 'en attente de l’envoi par Meta depuis le téléphone',
            nothing: 'rien n’est arrivé du téléphone',
            running: 'transfert en cours, {progress} %',
            done: 'transféré',
            declined: 'non partagé sur le téléphone',
            transferred_earlier: 'déjà demandé, ne sera pas redemandé',
            requested_elsewhere:
                'demandé par une autre connexion, n’arrive pas dans Messora',
            failed: 'non transféré, le délai est dépassé',
        },
        historyHints: {
            running:
                'Meta recommande de garder l’application ouverte sur le téléphone pendant le transfert.',
            nothing:
                'Aucune ancienne discussion n’est arrivée pour l’instant. S’il n’y en a pas sur le téléphone, Meta n’envoie rien. Si elles arrivent plus tard, elles apparaîtront ici.',
            declined:
                'Pour le partager malgré tout, déconnectez dans l’application du téléphone et reconnectez le numéro ; l’historique est alors demandé une nouvelle fois.',
            failed: 'Les anciennes discussions ne sont pas arrivées. Les nouveaux messages et ce que vous écrivez sur le téléphone continuent d’arriver.',
        },
        help: {
            title: 'Bon à savoir si vous utilisez aussi le téléphone',
            devices:
                'Lors de la connexion, Meta dissocie les ordinateurs et tablettes associés au téléphone ; associez-les ensuite de nouveau depuis le téléphone. WhatsApp pour Windows et Wear OS ne sont pas pris en charge.',
            open: 'Si l’application du téléphone n’est pas utilisée pendant environ 14 jours, Meta peut mettre fin à la connexion.',
            notSynced:
                'Les discussions de groupe et les appels vocaux et vidéo restent uniquement sur le téléphone.',
            turnedOff:
                'Dans les discussions individuelles, les messages éphémères, la vue unique et la position en direct sont désactivés. Les listes de diffusion ne sont plus utilisables ; les anciennes peuvent seulement être lues.',
            media: 'Les photos et fichiers n’arrivent que pour les 14 derniers jours avant la connexion. Ouvrez les plus anciens dans WhatsApp sur le téléphone.',
            disconnect:
                'Pour supprimer la connexion, ouvrez Paramètres → Compte → Business Platform dans l’application du téléphone et déconnectez-la.',
            gap: 'L’historique des discussions est transféré une seule fois. Si vous déconnectez le numéro puis le reconnectez, les messages envoyés et reçus sur le téléphone entre-temps ne sont pas importés dans Messora ; vous les retrouvez dans WhatsApp sur le téléphone.',
        },
    },
    capacity: {
        title: 'Capacité d’envoi par numéro',
        description:
            'Numéros dont des campagnes envoient ou attendent : le débit actuel face au plafond de Meta, la part laissée aux campagnes et la limite de messagerie.',
        line: '{rate} sur {ceiling} msg/s · les campagnes disposent de {capacity}',
        limit: 'Limite de messagerie {used}/{limit} sur 24 h',
        noLimit: 'Aucune limite de messagerie',
    },
    numbers: {
        title: 'Numéros',
        description:
            'Le numéro par défaut envoie lorsqu’une requête ou une campagne n’indique pas d’expéditeur.',
        empty: 'Aucun numéro pour le moment. Ils sont importés lorsqu’un compte est connecté ou synchronisé.',
        number: 'Numéro',
        verifiedName: 'Nom vérifié',
        account: 'Compte',
        quality: 'Qualité',
        messagingLimit: 'Limite de messagerie',
        throughput: 'Débit : {level}',
        throughputs: { STANDARD: 'standard', HIGH: 'élevé' },
        perDay: '{count} personne en 24 heures|{count} personnes en 24 heures',
        unlimited: 'Illimité',
        limitAssumed:
            'Meta n’a pas encore communiqué la limite de messagerie. D’ici là, les campagnes touchent au maximum {count} personnes par jour.',
        throughputMps: 'Débit',
        coexistence: 'Aussi sur le téléphone',
        capWarning:
            'Ce numéro est aussi utilisé dans l’application WhatsApp Business ; Meta autorise donc au plus {mps} messages par seconde. Les grandes campagnes durent plus longtemps.',
        perSecond: '{mps} msg/s',

        nameStatus: {
            PENDING_REVIEW: 'Nom affiché en cours d’examen',
            DECLINED: 'Nom affiché refusé',
            EXPIRED: 'Nom affiché expiré',
        },
        newNameStatus: {
            PENDING_REVIEW: 'Nouveau nom en cours d’examen',
            DECLINED: 'Nouveau nom refusé',
        },
        nameProblem: {
            pending_review:
                'Meta examine encore le nom affiché du numéro. Tant qu’il n’est pas approuvé, Meta refuse la plupart des messages : attendez pour cette campagne. Le statut se trouve dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
            declined:
                'Meta a refusé le nom affiché du numéro et n’accepte pas ses messages. Modifiez le nom dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
            expired:
                'L’approbation du nom affiché a expiré et Meta n’accepte pas les messages du numéro. Soumettez de nouveau le nom dans WhatsApp Manager, sous Outils du compte, Numéros de téléphone.',
        },
        signalsChecked: 'Vérifié auprès de Meta {when}',
        default: 'Par défaut',
        setDefault: 'Définir par défaut',
        defaultChanged: 'Numéro par défaut modifié.',
        notificationMode: 'Mode notification',
        notificationOnly: 'Notifications uniquement',
        notificationOffLabel: 'Boîte de réception',
        notificationOn: 'Le mode notification est activé.',
        notificationOff:
            'Le mode notification est désactivé ; la boîte de réception affiche à nouveau ce numéro.',
        notificationConfirmTitle:
            'Utiliser {number} uniquement pour les notifications ?',
        notificationConfirmBody:
            'Ses conversations quittent la boîte de réception, et l’IA, les automatisations et les réponses automatiques cessent d’y répondre. Les réponses sont toujours enregistrées et parviennent à vos webhooks (reply.received) ; un mot d’arrêt comme STOP ou İPTAL désinscrit le destinataire.',
        notificationConfirm: 'Activer',
        qualities: {
            unknown: 'Inconnue',
            high: 'Élevée',
            medium: 'Moyenne',
            low: 'Faible',
        },
    },
    webhook: {
        title: 'Configuration du webhook',
        description:
            'Saisissez ces valeurs dans le tableau de bord de l’app Meta, sous WhatsApp → Configuration. L’URL de callback doit être accessible en HTTPS public.',
        signatureOff: 'La vérification de signature est désactivée',
        signatureOffHint:
            'Aucun compte n’a de secret d’application, donc chaque webhook de Meta est rejeté : aucun message entrant ni mise à jour de livraison. Ajoutez le secret d’application à un compte (Modifier / remplacer le jeton).',
        callbackUrl: 'URL de callback',
        verifyToken: 'Jeton de vérification',
        copyCallbackUrl: 'Copier l’URL de callback',
        copyVerifyToken: 'Copier le jeton de vérification',
        copied: '{label} copié',
        copyFailed:
            'La copie n’est pas autorisée ici ; sélectionnez le texte à la place.',
        fields: 'Abonnez-vous à ces champs',
    },
    meta: {
        tab: 'WhatsApp / Meta',
        title: 'Connexion WhatsApp / Meta',
        unavailable: {
            title: 'Les nouvelles connexions sont fermées pour le moment',
            body: 'Vos numéros connectés continuent de fonctionner. Pour en connecter un nouveau, écrivez à notre support.',
            support: 'Contacter le support',
        },
        description:
            'Connectez l’application Meta propre à votre entreprise. Messora utilise uniquement vos identifiants : les webhooks de Meta arrivent à votre propre adresse et sont vérifiés avec votre secret d’application.',
        method: {
            title: 'Méthode de connexion',
            ownApp: 'Votre propre application Meta',
            ownAppHint:
                'Créez une application Meta, ajoutez WhatsApp et saisissez ici son App ID, son secret d’application et un jeton d’utilisateur système. Contrôle total ; disponible dès maintenant.',
            techProvider: 'Messora Tech Provider',
            soon: 'Bientôt disponible',
            techProviderHint:
                'Connectez-vous avec Meta en quelques clics, sans créer d’application. Disponible dès que Meta aura approuvé Messora comme Tech Provider.',
            techProviderHintOn:
                'Connectez-vous avec Meta en quelques clics via l’application Meta de Messora, sans créer d’application.',
        },
        steps: {
            title: 'Connecter votre propre application Meta',
            description: 'Suivez les étapes dans l’ordre.',
            app: {
                title: 'Créer une application Meta',
                body: 'Sur Meta for Developers → Mes apps → Créer une app, choisissez le type Entreprise et ajoutez le produit WhatsApp. Sous Paramètres de l’app → Général, vous trouverez l’App ID et le secret d’application.',
                link: 'Ouvrir Meta for Developers',
            },
            token: {
                title: 'Créer un jeton d’utilisateur système',
                body: 'Dans Paramètres de l’entreprise → Utilisateurs système, ajoutez un utilisateur système admin, attribuez-lui votre application et votre compte WhatsApp, puis générez un jeton qui n’expire jamais avec whatsapp_business_messaging et whatsapp_business_management.',
            },
            account: {
                title: 'Saisir les identifiants',
                body: 'App ID, secret d’application, jeton d’utilisateur système et ID de votre compte WhatsApp Business. Messora les vérifie auprès de Meta avant de les enregistrer ; les secrets sont stockés chiffrés et ne sont plus jamais affichés.',
                connect: 'Connecter un compte',
                another: 'Connecter un autre compte',
                manage: 'Remplacez les identifiants et gérez les numéros dans Canaux.',
            },
            webhook: {
                title: 'Configurer le webhook dans votre application',
                body: 'Dans votre application, ouvrez WhatsApp → Configuration → Webhook → Modifier, collez l’URL de callback et le jeton de vérification ci-dessous, puis cliquez sur « Vérifier et enregistrer ». Abonnez-vous ensuite à ces champs :',
            },
            test: {
                title: 'Tester la connexion',
                body: 'Messora vérifie le jeton, les numéros et l’abonnement webhook de votre application sur le compte WhatsApp (et l’abonne s’il manque), puis indique si les webhooks arrivent.',
            },
        },
        hostUrl: 'Adresse alternative',
        hostUrlHint:
            'L’adresse propre à votre espace de travail accepte les mêmes webhooks, pour les configurations existantes. Préférez l’URL de callback ci-dessus : elle ne change pas avec votre domaine.',
        rotate: {
            open: 'Nouvelle adresse',
            title: 'Créer une nouvelle adresse de webhook ?',
            description:
                'À utiliser si l’adresse a fuité. Saisissez la nouvelle URL de callback dans votre application Meta ; l’ancienne continue de fonctionner pendant la durée choisie.',
            grace: 'L’ancienne adresse continue de fonctionner',
            graceNone: 'S’arrête immédiatement',
            graceDay: 'pendant 24 heures',
            grace3: 'pendant 3 jours',
            graceWeek: 'pendant 7 jours',
            confirm: 'Créer une nouvelle adresse',
            done: 'Nouvelle adresse de webhook créée. Saisissez-la dans votre application Meta.',
            previousUntil:
                'L’adresse précédente fonctionne encore jusqu’au {date}.',
        },
        verify: {
            open: 'Nouveau jeton de vérification',
            title: 'Remplacer le jeton de vérification ?',
            description:
                'Meta ne le demande que lors de la vérification de l’URL de callback. L’ancien jeton cesse immédiatement de fonctionner ; saisissez le nouveau lors de la prochaine vérification.',
            confirm: 'Remplacer',
            done: 'Jeton de vérification remplacé.',
        },
        health: {
            title: 'État de la connexion',
            description:
                'Ce que Messora voit des webhooks envoyés par votre application.',
            lastWebhook: 'Dernier webhook',
            never: 'Aucun pour le moment',
            signatureFailures: 'Signatures rejetées',
            lastAt: 'dernier {date}',
            mismatches: 'Événements pour des comptes non connectés',
            noSecret:
                'Aucun compte n’a encore de secret d’application, donc chaque webhook de Meta est rejeté.',
            signatureHint:
                'Des webhooks récents avaient une signature incorrecte. Vérifiez que le secret d’application appartient bien à l’application dont le webhook pointe ici.',
            mismatchHint:
                'Votre application a envoyé des événements pour le compte WhatsApp {waba}, qui n’est pas connecté ici ; ils ont été ignorés. Connectez ce compte ou désabonnez-le dans votre application.',
            tokens: 'Jetons d’accès',
        },
        test: {
            button: 'Tester la connexion',
            ok: 'La connexion fonctionne.',
            failed: 'Le test a détecté un problème.',
            none: 'Connectez d’abord un compte ; le test s’exécute par compte.',
            keys: {
                app_secret: 'Identifiants de l’application',
                token: 'Jeton d’accès',
                phone_numbers: 'Numéros',
                subscription: 'Abonnement webhook',
                webhook_target: 'Adresse du webhook',
                webhook: 'Webhooks reçus',
                inbound: 'Messages des clients',
            },
            codes: {
                app_secret_missing:
                    'Aucun secret d’application n’est enregistré, donc les webhooks de ce compte sont rejetés. Ajoutez-le via Modifier / remplacer le jeton.',
                app_id_missing:
                    'Aucun App ID n’est enregistré ; le jeton ne peut pas être vérifié avec votre application et les modèles avec média ne peuvent pas être créés.',
                app_ok: 'L’App ID et le secret d’application sont enregistrés.',
                token_invalid: 'Meta a refusé le jeton : {detail}',
                token_unchecked:
                    'Meta n’a pas indiqué l’expiration du jeton. Vérifiez que l’App ID et le secret d’application appartiennent à la même application, ou utilisez un jeton d’utilisateur système.',
                token_other_app:
                    'Le jeton appartient à l’application {token_app}, et non à l’App ID {app_id}. Utilisez un jeton d’utilisateur système de la même application.',
                token_expires:
                    'Le jeton expire le {expires_at}. Remplacez-le par un jeton d’utilisateur système qui n’expire jamais.',
                token_ok: 'Valide et sans expiration.',
                numbers_error: 'Meta a refusé de lister les numéros : {detail}',
                numbers_none:
                    'Le compte WhatsApp n’a pas encore de numéro ; ajoutez-en un dans le Gestionnaire WhatsApp.',
                numbers_ok: '{count} numéro(s) trouvé(s).',
                subscription_error:
                    'L’abonnement webhook n’a pas pu être lu ni créé : {detail}',
                subscribed_now:
                    'Votre application n’était pas abonnée aux webhooks du compte ; Messora vient de l’abonner.',
                subscribed:
                    'Votre application est abonnée aux webhooks du compte.',
                not_subscribed:
                    'Votre application n’est toujours pas abonnée aux webhooks du compte.',
                webhook_none:
                    'Aucun webhook n’est encore arrivé. Vérifiez l’URL de callback, le jeton de vérification et les champs abonnés dans votre application ; le premier événement arrive avec le prochain message ou statut.',
                webhook_unknown: 'L’état des webhooks n’a pas pu être lu.',
                webhook_signature:
                    'Des webhooks arrivent, mais le dernier ({at}) avait une signature incorrecte. Vérifiez le secret d’application.',
                webhook_ok: 'Le dernier webhook est arrivé {at}.',
                target_ok:
                    'Meta envoie les webhooks de messages des numéros à Messora.',
                target_waba_elsewhere:
                    'Le compte WhatsApp envoie les webhooks de messages de votre app à {url} (une URL de rappel alternative), pas à Messora. Supprimez la redirection ou dirigez-la vers l’URL de rappel de Messora.',
                target_number_elsewhere:
                    'Meta envoie les webhooks de messages de {number} à {url} (l’URL de rappel alternative du numéro), pas à Messora. Supprimez la redirection ou dirigez-la vers l’URL de rappel de Messora.',
                target_app_elsewhere:
                    'L’URL de rappel de votre app est {url}, pas celle de Messora. Saisissez l’URL de rappel de Messora dans l’app (WhatsApp → Configuration).',
                target_unchecked:
                    'Meta n’a pas indiqué où il envoie les webhooks des numéros ({detail}) ; vérification ignorée.',
                target_unreported:
                    'Meta n’a pas indiqué où il envoie les webhooks des numéros ; vérification ignorée.',
                inbound_none:
                    'Meta indique que vos messages depuis {number} sont distribués, mais aucun message client n’est jamais arrivé (vérifié sur {days} jours). Si des clients écrivent à ce numéro, Meta transmet peut-être leurs messages à une autre entreprise ou app : ouvrez les Paramètres de l’entreprise Meta → Comptes → Comptes WhatsApp → le compte → le numéro → « Conversation routing » et choisissez votre app Messora.',
                inbound_silent:
                    'Meta indique que vos messages depuis {number} sont distribués, mais aucun message client n’est arrivé depuis {days} jours (le dernier {at}). Si des clients écrivent à ce numéro, Meta transmet peut-être leurs messages à une autre entreprise ou app : ouvrez les Paramètres de l’entreprise Meta → Comptes → Comptes WhatsApp → le compte → le numéro → « Conversation routing » et choisissez votre app Messora.',
                inbound_ok:
                    'Les messages des clients arrivent ; le dernier {at}.',
                inbound_quiet:
                    'Trop peu de messages ces {days} derniers jours pour savoir si les messages des clients arrivent.',
                inbound_unknown:
                    'Les messages récents des numéros n’ont pas pu être lus ; vérification ignorée.',
            },
        },
        explain: {
            where: 'Où le corriger',
            details: 'Détails',
            code: 'Code Meta',
            raw: 'Texte original de Meta',
            trace: 'ID de trace (pour l’assistance)',
        },
        tp: {
            numberTitle:
                'Ce numéro est-il utilisé dans WhatsApp sur un téléphone ?',
            numberBody:
                'Avant la connexion, vous devez supprimer le compte dans l’application. Le numéro n’y fonctionne alors plus et WhatsApp efface ses discussions et leur sauvegarde. Exportez d’abord celles dont vous avez besoin, ou utilisez un second numéro : toute ligne pouvant recevoir un SMS ou un appel convient, même fixe.',
            more: 'Frais, autorisations et code PIN',
            connectAnother: 'Connecter un autre numéro',
            askSupport: 'Écrivez à notre support',
            successNumber:
                'Les messages envoyés au {phone} arrivent désormais dans votre boîte de réception.',
            paymentMethodLink: 'Ouvrir WhatsApp Manager',
            title: 'Se connecter avec Meta',
            description:
                'Connectez votre numéro WhatsApp dans la fenêtre de Meta : connectez-vous avec Facebook, choisissez votre entreprise et votre numéro, puis saisissez le code reçu.',
            permissionsTitle: 'Ce que vous accordez à Messora',
            scopes: {
                whatsapp_business_management:
                    'gérer le compte WhatsApp Business que vous choisissez : numéros, modèles, paramètres et webhooks',
                whatsapp_business_messaging:
                    'envoyer et recevoir des messages sur ses numéros',
                business_management:
                    'lire le portefeuille d’entreprise que vous choisissez dans la fenêtre, limité aux ressources que vous partagez',
            },
            revoke: 'Vous pouvez retirer l’accès de Messora à tout moment : ici avec Déconnecter, ou dans Paramètres de l’entreprise Meta → Intégrations.',
            billingTitle: 'Meta vous facture les messages',
            billingHint:
                'Les frais de conversations et de messages WhatsApp sont facturés par Meta à votre propre compte WhatsApp Business, pas par Messora, même lorsque vous vous connectez via Messora. Dans la fenêtre de Meta ou juste après, ajoutez votre propre moyen de paiement dans WhatsApp Manager (Ajouter un moyen de paiement) : sans lui, Meta ne remet pas les messages payants comme les modèles marketing et utilitaires.',
            pinTitle: 'Code PIN de vérification en deux étapes',
            pinHint:
                'Meta enregistre le numéro avec un code PIN à 6 chiffres. Si le numéro en a déjà un, saisissez-le.',
            pinAuto:
                'Laisser Messora en choisir un (affiché une seule fois ensuite)',
            pinOwn: 'Utiliser mon propre code PIN',
            pinLabel: 'Code PIN à 6 chiffres',
            pinInvalid: 'Le code PIN comporte 6 chiffres.',
            pinShown:
                'Le code PIN de votre numéro. Il vous sera demandé si vous déplacez un jour le numéro, et il n’est affiché que maintenant : notez-le.',
            pinCopy: 'Copier le code PIN',
            pinCopied: 'Code PIN copié',
            connect: 'Se connecter avec Meta',
            sdkLoading: 'Chargement de la fenêtre de Meta…',
            sdkFailed:
                'La fenêtre de Meta n’a pas pu être chargée. Vérifiez que le navigateur ne bloque pas facebook.com et réessayez.',
            popupOpen: 'Terminez les étapes dans la fenêtre de Meta…',
            cancelledByUser:
                'La fenêtre de Meta a été fermée et rien n’a été connecté. Vous pouvez réessayer à tout moment. Vous êtes bloqué ?',
            noNumber: 'Aucun numéro n’a été choisi dans la fenêtre de Meta.',
            metaError: 'Meta a signalé une erreur : {message}',
            coexistence:
                'Les numéros qui restent sur l’application WhatsApp Business (coexistence) ne sont pas encore pris en charge ; choisissez un numéro pour la Cloud API.',
            kindTitle: 'Comment le numéro sera-t-il utilisé ?',
            kindCloud: 'Uniquement dans Messora',
            kindCloudHint:
                'Un nouveau numéro, ou un numéro que vous retirez de WhatsApp sur votre téléphone.',
            kindApp: 'Sur le téléphone et dans Messora',
            kindAppHint:
                'Le numéro reste dans l’application WhatsApp Business de votre téléphone.',
            app: {
                once: 'Vos contacts et vos discussions des 6 derniers mois sont transférés à Messora une seule fois. Gardez l’application WhatsApp Business ouverte sur votre téléphone jusqu’à la fin du transfert.',
                speed: 'Ce numéro envoie au plus 20 messages par seconde. Cette limite est fixée par Meta.',
                devices:
                    'Les ordinateurs et tablettes associés sont déconnectés de WhatsApp ; vous pourrez les associer à nouveau depuis le téléphone.',
                controller:
                    'Votre entreprise est responsable du traitement de vos contacts et de vos discussions. Messora les traite pour votre compte, en tant que sous-traitant.',
                dpa: 'Accord de traitement des données',
                confirm:
                    'J’ai informé mes clients et je dispose d’une base légale pour transférer mes contacts et l’historique de mes discussions des 6 derniers mois',
                confirmFirst:
                    'Le numéro de ce compte est aussi utilisé sur le téléphone. Pour le reconnecter, choisissez d’abord « Sur le téléphone et dans Messora » ci-dessus et cochez la confirmation.',
                chooseFirst:
                    'Un numéro de l’application WhatsApp Business a été choisi dans la fenêtre de Meta. Rien n’a été connecté. Pour le connecter, choisissez « Sur le téléphone et dans Messora » ci-dessus et réessayez.',
                region: 'Meta ne permet pas encore de connecter les numéros de ce pays tout en les gardant dans l’application WhatsApp Business. Vous pouvez choisir d’utiliser le numéro uniquement dans Messora.',
                update: 'L’application WhatsApp Business de votre téléphone n’est pas à jour. Mettez-la à jour et réessayez.',
                disconnect:
                    'Ce numéro reste dans l’application WhatsApp Business de votre téléphone. La connexion chez Meta se supprime depuis celle-ci : ouvrez Paramètres → Compte → Business Platform et déconnectez.',
                elsewhereHint:
                    'Pour le transférer, supprimez l’ancienne connexion dans l’application du téléphone (Paramètres → Compte → Business Platform), puis reconnectez le numéro ici.',
                reconnectOnly:
                    'Un nouveau numéro qui reste sur le téléphone ne peut pas être connecté pour le moment. Ce choix permet seulement de reconnecter un numéro déjà connecté ainsi, depuis son compte ci-dessous.',
                leftConfirm:
                    'Ce numéro n’est plus utilisé dans l’application WhatsApp Business',
                cancelTitle: 'Annuler la connexion ?',
                cancelBody:
                    'Les données du téléphone ont été demandées pour Messora, et Meta n’accepte cette demande qu’une seule fois. Si vous annulez maintenant, les données en cours d’envoi peuvent être perdues et ne pourront plus être demandées pour ce numéro. Pour terminer la connexion, n’annulez pas : réessayez ou connectez de nouveau le numéro.',
                syncTitle: 'Transfert depuis le téléphone',
                contacts: 'Contacts',
                history: 'Historique des discussions',
                states: {
                    pending:
                        'pas encore accepté par Meta, nouvel essai automatique',
                    requested: 'demandé, en provenance du téléphone',
                    transferred_earlier:
                        'déjà demandé, non redemandé ; peut encore être en cours d’arrivée',
                    requested_elsewhere:
                        'Meta indique qu’il a déjà été demandé via une autre connexion ; il n’arrivera pas dans Messora',
                    failed: 'non transféré, le délai est écoulé',
                },
            },
            running: 'Connexion…',
            steps: {
                exchange: 'Vérifier ce que Meta a accordé',
                claim: 'Réserver le compte pour cet espace de travail',
                subscribe: 'Recevoir les webhooks du compte',
                register: 'Enregistrer le numéro',
                sync_contacts: 'Demander les contacts au téléphone',
                sync_history:
                    'Demander l’historique des discussions au téléphone',
                finish: 'Activer le compte',
            },
            success: '{name} est connecté.',
            paymentMethod:
                'Pour envoyer des modèles de message, ajoutez votre moyen de paiement dans WhatsApp Manager ; ces frais sont facturés par Meta, pas par Messora.',
            failed: 'La connexion s’est arrêtée à l’étape « {step} ».',
            retry: 'Réessayer',
            retryWithMeta: 'Se reconnecter avec Meta',
            cancel: 'Abandonner',
            cancelled: 'La connexion inachevée a été abandonnée.',
            unfinished: 'Connexions inachevées',
            accountsTitle:
                'Comptes connectés via l’application Meta de Messora',
            disconnect: 'Déconnecter',
            disconnectTitle: 'Déconnecter {name} de Messora ?',
            disconnectBody:
                'L’application de Messora cesse de recevoir les événements de ce compte et plus rien n’est envoyé depuis celui-ci. Les conversations et l’historique sont conservés. Vous pouvez le reconnecter avec Meta.',
            disconnected: 'Déconnecté de l’application Meta de Messora.',
            errors: {
                code_required:
                    'Le code de la fenêtre de Meta a déjà été utilisé ou a expiré (il est valable cinq minutes). Reconnectez-vous avec Meta.',
                code_invalid:
                    'Meta n’a pas accepté le code de sa fenêtre. Reconnectez-vous avec Meta.',
                token_check_failed:
                    'Meta n’a pas pu confirmer ce qui a été accordé. Réessayez dans un instant.',
                token_invalid:
                    'Selon Meta, l’accès accordé n’est plus valide. Reconnectez-vous avec Meta.',
                token_other_app:
                    'L’accès appartient à une autre application Meta.',
                waba_not_granted:
                    'La fenêtre de Meta n’a pas partagé ce compte WhatsApp Business avec Messora. Reconnectez-vous et sélectionnez-le.',
                phone_not_in_waba:
                    'Le numéro n’appartient pas au compte WhatsApp Business choisi.',
                phone_ambiguous:
                    'Le compte WhatsApp Business choisi a plusieurs numéros et Meta n’indique pas lequel a été choisi. Reconnectez-vous avec Meta et créez un nouveau compte pour ce numéro, ou choisissez-en un qui n’a qu’un numéro.',
                reconnect_other_number:
                    'Un numéro qui n’appartient pas à ce compte a été choisi dans la fenêtre de Meta. Rien n’a été modifié. Reconnectez-vous et choisissez le numéro déconnecté.',
                coexistence_required:
                    'Ce numéro est utilisé dans l’application WhatsApp Business d’un téléphone. Rien n’a été modifié. Reconnectez-le avec « Sur le téléphone et dans Messora » ci-dessus.',
                coexistence_disabled:
                    'Les nouveaux numéros qui restent sur le téléphone ne peuvent pas encore être connectés dans cet espace de travail. Dans la fenêtre de Meta, choisissez le numéro déjà connecté auparavant.',
                system_token_invalid:
                    'L’accès de Messora à Meta ne fonctionne pas pour le moment. Écrivez à notre équipe d’assistance.',
                system_token_no_access:
                    'Messora n’a pas accès à ce compte WhatsApp Business. Écrivez à notre équipe d’assistance.',
                takeover_unconfirmed:
                    'Le numéro est dans l’application WhatsApp Business d’un téléphone et n’a pas été touché. S’il doit quitter l’application, écrivez à notre équipe d’assistance.',
                left_app_unconfirmed:
                    'Ce numéro était connecté avec l’application du téléphone et Meta n’indique pas s’il y est encore. S’il n’y est plus utilisé, confirmez-le et réessayez.',
                number_check_failed:
                    'Meta n’a pas indiqué si le numéro est utilisé dans l’application d’un téléphone ; il n’a pas été modifié. Réessayez dans quelques minutes.',
                number_limit:
                    'Votre forfait ne permet pas d’ajouter de numéro. Passez à un forfait supérieur ou déconnectez un numéro que vous n’utilisez plus.',
                waba_in_use:
                    'Ce compte WhatsApp Business est connecté à un autre espace de travail Messora.',
                waba_connected_own_app:
                    'Ce compte WhatsApp Business est connecté avec votre propre application Meta. Désactivez ce compte dans Canaux (son historique est conservé), puis réessayez.',
                subscribe_failed:
                    'L’application de Messora n’a pas pu s’abonner aux webhooks du compte. Réessayez.',
                register_failed:
                    'Meta n’a pas enregistré le numéro. S’il a déjà un code PIN de vérification en deux étapes, saisissez ce code et réessayez.',
                finish_failed:
                    'Le compte n’a pas pu être lu depuis Meta. Réessayez.',
                number_in_use:
                    'Ce numéro appartient à un autre compte connecté.',
                internal: 'Messora n’a pas pu terminer cette étape. Réessayez.',
            },
        },
    },
};
export default channels;

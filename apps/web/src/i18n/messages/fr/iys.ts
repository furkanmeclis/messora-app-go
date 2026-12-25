import type { Messages } from '../en';

const iys: Messages['iys'] = {
    notInstalled: {
        title: 'Installez d’abord l’extension İYS',
        body: 'İYS est une extension gratuite du Marché. Elle ne s’applique qu’en Turquie et uniquement aux numéros de téléphone des clients en Turquie (+90).',
        open: 'Ouvrir İYS dans le Marché',
    },
    scope: 'Les vérifications İYS ne concernent que les modèles marketing envoyés à des numéros turcs (+90). Les autres pays et les messages de service ne sont pas concernés.',
    requirement: {
        required:
            'La plateforme exige l’İYS ou un consentement enregistré pour le marketing vers les numéros +90.',
        exempt: 'Votre entreprise est exemptée de l’obligation İYS.',
    },
    settings: {
        title: 'Connexion',
        description:
            'Votre intégrateur İYS, vos codes İYS et de marque et l’expéditeur des messages.',
        provider: 'Intégrateur',
        providers: {
            iletimerkezi: 'İleti Merkezi',
            netgsm: 'NetGSM',
            direct: 'Accès direct à l’İYS',
        },
        providerHints: {
            iletimerkezi: 'Clé API et hash de votre compte İleti Merkezi.',
            netgsm: 'Votre code utilisateur et mot de passe NetGSM ; NetGSM informe aussi Messora des changements de consentement.',
            direct: 'Votre propre utilisateur API İYS (entreprises avec accès direct).',
        },
        iysCode: 'Code İYS',
        brandCode: 'Code de marque',
        credentials: 'Identifiants',
        credentialsSet:
            'Enregistrés (se terminant par {hint}). Saisissez de nouvelles valeurs pour les remplacer.',
        credentialsSetNoHint:
            'Enregistrés. Saisissez de nouvelles valeurs pour les remplacer.',
        clearCredentials: 'Supprimer les identifiants enregistrés',
        sender: 'Expéditeur',
        senderKinds: {
            company: 'Société',
            sole_trader: 'Entreprise individuelle',
        },
        tradeName: 'Raison sociale',
        mersis: 'Numéro MERSİS',
        soleTraderName: 'Nom du titulaire',
        soleTraderId: 'Numéro d’identité du titulaire (T.C.)',
        soleTraderIdSet:
            'Enregistré ; saisissez-le à nouveau uniquement pour le modifier.',
        recipientType: 'Destinataires',
        recipientTypes: {
            BIREYSEL: 'Particuliers (BİREYSEL)',
            TACIR: 'Entreprises (TACİR)',
        },
        reportMode: 'Déclarations d’opposition à l’İYS',
        reportModes: {
            approval: 'Après mon accord',
            automatic: 'Automatiquement',
            off: 'Pas par Messora',
        },
        reportModeHints: {
            approval:
                'Chaque opposition vous attend ; l’échéance est de trois jours ouvrés après l’opposition.',
            automatic:
                'Les oppositions sont envoyées à l’İYS dès leur arrivée.',
            off: 'Vous déclarez vous-même les oppositions ; Messora vous prévient quand même de chacune.',
        },
        notify: 'Qui est prévenu',
        notifyHint: 'Personne de choisi : propriétaires et administrateurs.',
        saved: 'Réglages İYS enregistrés',
        test: 'Tester la connexion',
        testOk: 'La connexion fonctionne.',
        testFailed: 'La connexion n’a pas fonctionné : {message}',
        verified: 'Vérifiée le {date}',
        notVerified: 'Pas encore testée',
        webhook: 'Adresse pour NetGSM',
        webhookHint:
            'Donnez cette adresse à NetGSM pour les changements de consentement İYS. Gardez-la privée.',
        copy: 'Copier',
        copied: 'Copié',
        keywords: 'Mots d’opposition',
        keywordsBody:
            'Les clients arrêtent le marketing avec vos mots d’arrêt (Réglages › Consentement et désinscription). Ajoutez des expressions turques comme « istemiyorum » pour que les clients turcs soient compris.',
        addPhrases: 'Ajouter les expressions turques suggérées',
        phrasesAdded: 'Expressions ajoutées à vos mots d’arrêt',
        openConsent: 'Ouvrir les réglages de consentement',
        testErrors: {
            not_configured:
                'choisissez d’abord votre intégrateur İYS, saisissez ses identifiants et enregistrez.',
            auth: 'l’intégrateur a refusé les identifiants, l’accès API est désactivé ou la marque İYS n’est pas active.',
            rate_limited:
                'l’intégrateur signale trop de demandes ; réessayez dans une minute.',
            invalid:
                'l’intégrateur a refusé la demande ; vérifiez le code İYS et le code de marque.',
            other: 'l’intégrateur est injoignable ; réessayez plus tard.',
        },
    },
    field: {
        api_key: 'Clé API',
        api_hash: 'Hash API',
        user_code: 'Code utilisateur',
        password: 'Mot de passe',
        username: 'Nom d’utilisateur',
        sandbox: 'Environnement de test (oui/non)',
    },
    reports: {
        title: 'Déclarations d’opposition',
        description:
            'Oppositions WhatsApp de numéros turcs, à déclarer à l’İYS sous trois jours ouvrés.',
        empty: 'Aucune déclaration pour l’instant.',
        all: 'Toutes',
        columns: {
            phone: 'Numéro',
            consentAt: 'Opposition',
            source: 'Source',
            due: 'Échéance',
            state: 'État',
        },
        states: {
            awaiting_approval: 'En attente d’accord',
            queued: 'En file',
            sent: 'Envoyée',
            failed: 'Échec',
            cancelled: 'Annulée',
        },
        sources: {
            keyword: 'Mot-clé',
            manual: 'Modifié par un membre',
            import: 'Import',
            api: 'API',
            automation: 'Automatisation',
            meta_user_preferences: 'Arrêté dans WhatsApp',
        },
        approve: 'Envoyer à l’İYS',
        approved: 'Mise en file pour l’İYS',
        cancel: 'Ne pas envoyer',
        cancelTitle: 'Ne pas déclarer cette opposition ?',
        cancelBody:
            'Indiquez pourquoi. La raison est conservée dans le journal d’audit.',
        cancelReason: 'Raison',
        cancelled: 'Déclaration annulée',
        overdue: 'En retard',
        attempts: '{n} tentatives ; dernière erreur : {error}',
        more: 'Afficher plus',
    },
    templates: {
        title: 'Vérification des modèles marketing',
        description:
            'Indications seulement : ce qui semble manquer à chaque modèle marketing pour l’İYS. Rien n’est bloqué.',
        empty: 'Aucun modèle marketing.',
        ok: 'Rien ne semble manquer',
        findings: {
            missing_trade_name: 'Votre raison sociale n’apparaît pas',
            missing_mersis: 'Votre numéro MERSİS n’apparaît pas',
            missing_opt_out:
                'Pas de moyen de se désinscrire (p. ex. « Répondez RET pour arrêter »)',
            missing_contact:
                'Aucun téléphone, adresse ou lien pour vous joindre',
        },
    },
    evidence: {
        title: 'Preuves de consentement',
        description:
            'Un CSV des numéros turcs dont le consentement, le statut İYS ou la déclaration a changé sur la période (366 jours au maximum). Les identifiants n’y figurent jamais.',
        from: 'Du',
        to: 'Au',
        download: 'Télécharger le CSV',
    },
    preflight: {
        title: 'İYS (numéros turcs)',
        inScope: '{n} numéros turcs (+90) reçoivent ce modèle marketing.',
        unconsented:
            '{n} d’entre eux n’ont pas de consentement marketing enregistré.',
        checked:
            'İYS : {ret} refus (ignorés), {unknown} sans enregistrement (envoyés avec un avertissement), {unavailable} vérifiés au lancement de la campagne.',
        consentedOnly: 'Envoyer uniquement aux personnes ayant consenti',
        consentedOnlyHint:
            '{n} numéros turcs sans consentement enregistré sont ignorés. Sinon, ils le reçoivent aussi.',
        gateNeeded:
            'Le lancement s’arrête ici tant que vous n’avez pas choisi : installer İYS ou envoyer uniquement aux personnes ayant consenti.',
        choose: 'Choisir',
        suggested:
            'Votre audience contient des numéros turcs. L’extension gratuite İYS les vérifie auprès de l’İYS avant l’envoi.',
        findings: 'Il semble manquer au modèle :',
    },
    gate: {
        later: 'Pas maintenant',
        consentedOnlySet:
            'Seules les personnes ayant consenti recevront cette campagne. Relancez-la.',
    },
    recommend: {
        title: 'Des clients en Turquie ? Installez İYS (gratuit)',
        body: 'Vos contacts comprennent des numéros turcs (+90). L’extension İYS vérifie le consentement marketing auprès de l’İYS et déclare les oppositions. Elle ne s’applique qu’en Turquie.',
        open: 'Ouvrir İYS dans le Marché',
    },
    openSettings: 'Ouvrir les réglages İYS',
};
export default iys;

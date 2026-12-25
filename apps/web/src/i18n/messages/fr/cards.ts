import type { Messages } from '../en';

/*
 * Card payments (PayTR), stored cards, automatic renewal, the
 * PayTR admin pages, the exchange rate page and contact tiers.
 */
const cards: Messages['cards'] = {
    pay: {
        button: 'Payer par carte',
        title: 'Payer par carte',
        description:
            'Vous payez sur la page sécurisée de PayTR ; 3-D Secure s’exécute sur cette page. Messora ne voit jamais votre numéro de carte.',
        amount: 'Montant (taxe comprise)',
        store: 'Enregistrer ma carte pour les renouvellements automatiques',
        storeHint:
            'Seul le jeton de carte de PayTR est conservé. Vous pouvez supprimer la carte à tout moment.',
        continue: 'Continuer vers le paiement',
        opening: 'Ouverture de la page de paiement…',
        test: 'Mode test : aucun montant réel n’est débité.',
        frameTitle: 'Paiement sécurisé PayTR',
        disabled:
            'Le paiement par carte n’est pas encore disponible ; payez par virement bancaire.',
    },
    result: {
        successTitle: 'Paiement reçu',
        success:
            'Merci. La facture proforma {number} est payée ; le reçu est en route vers votre e-mail.',
        pendingTitle: 'Confirmation de votre paiement…',
        pending:
            'PayTR confirme le paiement. Cela prend généralement quelques secondes.',
        failedTitle: 'Le paiement n’a pas abouti',
        failed: 'Rien n’a été débité. Vous pouvez réessayer ou payer par virement bancaire.',
        reason: 'Motif : {reason}',
        back: 'Retour à la facturation',
        notFound: 'Ce paiement est introuvable.',
        again: 'Revenir à la facturation et réessayer',
    },
    saved: {
        title: 'Cartes enregistrées',
        description:
            'Cartes enregistrées chez PayTR pour les renouvellements automatiques. Seul un jeton est conservé ; la carte par défaut paie les renouvellements.',
        none: 'Aucune carte enregistrée. Payez une facture proforma par carte et choisissez « Enregistrer ma carte ».',
        expires: 'Expire {month}/{year}',
        default: 'Par défaut',
        makeDefault: 'Définir par défaut',
        delete: 'Supprimer',
        deleteTitle: 'Supprimer cette carte ?',
        deleteBody:
            'La carte est également supprimée chez PayTR. Sans carte, le renouvellement automatique est désactivé.',
        deleted: 'Carte supprimée.',
        defaultSet: 'Carte par défaut modifiée.',
    },
    autoRenew: {
        label: 'Renouvellement automatique',
        hint: 'La carte par défaut paie le renouvellement {days} jours avant la fin de la période ; les débits échoués sont retentés. Désactivez-le à tout moment ; tant qu’il est désactivé, la carte n’est pas débitée.',
        on: 'Le renouvellement automatique est activé.',
        off: 'Le renouvellement automatique est désactivé.',
        needsCard: 'Enregistrez d’abord une carte.',
    },
    tier: {
        label: 'Contacts',
        range: '{min}–{max} contacts',
        unlimited: '{min}+ contacts',
        extra: '+{price}',
        current: 'Palier de contacts : {range}',
        pending: 'À partir du prochain renouvellement : {range}',
    },
    quota: {
        title: 'Contacts sur cette période',
        hint: 'Chaque contact créé pendant la période de facturation compte, y compris ceux supprimés ; le compteur repart à zéro à la période suivante.',
    },
    admin: {
        nav: {
            paytr: 'Paiements par carte (PayTR)',
            callbacks: 'Callbacks PayTR',
            cardPayments: 'Paiements par carte',
        },
        paytr: {
            title: 'Paiements par carte (PayTR)',
            description:
                'Paramètres marchand PayTR. La clé et le sel sont stockés chiffrés et ne sont plus jamais affichés.',
            enabled: 'Paiements par carte activés',
            merchantId: 'ID marchand',
            merchantKey: 'Clé marchand',
            merchantSalt: 'Sel marchand',
            secretSet:
                'Enregistré — saisissez une nouvelle valeur pour le remplacer',
            secretMissing: 'Non défini',
            testMode: 'Mode test',
            testModeHint:
                'Mode test de PayTR : les paiements sont simulés (désactivez-le pour les paiements réels).',
            callbackUrl:
                'URL de callback (panneau PayTR → Paramètres → Bildirim URL)',
            allowedIps: 'Adresses de callback autorisées',
            allowedIpsHint:
                'Une adresse IP ou une plage CIDR par ligne. Vide : toute adresse (le hash est toujours vérifié).',
            autoRenewDays:
                'Débiter les cartes enregistrées ce nombre de jours avant la fin de la période',
            retryDays: 'Réessayer après (jours, séparés par des virgules)',
            saved: 'Paramètres PayTR enregistrés.',
        },
        callbacks: {
            title: 'Callbacks PayTR',
            description:
                'Toutes les notifications envoyées par PayTR, avec la vérification du hash et le résultat du traitement. Une notification en échec peut être traitée à nouveau.',
            received: 'Reçu le',
            order: 'N° de commande',
            exactOrder: 'N° de commande exact (complet)',
            company: 'Entreprise',
            status: 'Statut PayTR',
            statuses: { success: 'Réussi', failed: 'Échec' },
            amount: 'Montant',
            hash: 'Hash',
            hashOk: 'valide',
            hashBad: 'invalide',
            ip: 'Expéditeur',
            outcome: 'Résultat',
            outcomes: {
                processed: 'Traité',
                duplicate: 'Déjà appliqué',
                rejected: 'Rejeté',
                failed: 'Échec',
                unknown_order: 'Commande inconnue',
            },
            payload: 'Payload',
            reprocess: 'Traiter à nouveau',
            reprocessed: 'Traité à nouveau : {outcome}.',
            all: 'Tous les résultats',
            empty: 'Aucune notification PayTR pour le moment.',
            emptyHint:
                'Le résultat que PayTR communique pour chaque paiement apparaît ici.',
        },
        payments: {
            title: 'Paiements par carte',
            description:
                'Paiements effectués sur la page de PayTR et débits de renouvellement automatique de toutes les entreprises.',
            kind: {
                checkout: 'Page de paiement',
                recurring: 'Renouvellement automatique',
            },
            status: { pending: 'En attente', paid: 'Payé', failed: 'Échec' },
            attempt: 'Tentative {n}',
            empty: 'Aucun paiement par carte pour le moment.',
            nextAttempt: 'Prochaine tentative {date}',
            refunded: 'Remboursé {amount}',
            refundedLabel: 'Remboursé',
            proforma: 'Proforma',
            refund: 'Rembourser',
            refundTitle: 'Rembourser via PayTR',
            refundBody:
                'L’argent est reversé sur la carte. Ce que le paiement a fourni (période, crédits) n’est pas annulé : ajustez-le dans la facturation de l’entreprise.',
            refundAmount: 'Montant ({currency})',
            refundReason: 'Motif',
            refunded_ok: 'Remboursement envoyé à PayTR.',
            inquiry: 'Interroger PayTR',
            inquiryResult:
                'PayTR : {state} · encaissé {collected} · remboursé {refunded}',
            paidState: 'payé',
            notPaidState: 'non payé',
            all: 'Tous les paiements',
            kindLabel: 'Type',
            failedReason: 'Motif de l’échec',
            nextAttemptLabel: 'Prochaine tentative',
        },
        fx: {
            title: 'Taux de change',
            description:
                'Le cours acheteur USD → TRY de la banque centrale. Les ventes ne l’utilisent pas directement : les prix en TL viennent du taux des prix en TL des réglages de facturation, qu’il peut pré-remplir. Avec le taux quotidien activé, le bulletin de la TCMB (today.xml) est récupéré toutes les heures.',
            current: 'Taux actuel',
            updated: 'Mis à jour {date}',
            lastBulletin: 'Dernier bulletin TCMB : {date}',
            fetchError:
                'Échec de la dernière récupération : {error} — le dernier taux reste en vigueur.',
            auto: 'Taux TCMB quotidien',
            rateType: 'Champ TCMB',
            forexSelling: 'Vente devises (döviz satış)',
            banknoteSelling: 'Vente billets (efektif satış)',
            fetch: 'Récupérer maintenant',
            fetched: 'Bulletin TCMB récupéré.',
            manual: 'Définir le taux manuellement',
            manualHint:
                'Enregistré immédiatement. Avec le taux quotidien activé, le prochain bulletin le remplace.',
            apply: 'Appliquer',
            applied: 'Taux appliqué.',
            settingsSaved: 'Paramètres du taux de change enregistrés.',
            history: 'Historique',
            historyEmpty: 'Aucun taux pour le moment.',
            day: 'Jour',
            currency: 'Devise',
            source: 'Source',
            rate: 'Taux',
            sources: { tcmb: 'TCMB', manual: 'Manuel' },
            inEffect: 'appliqué',
        },
        tiers: {
            title: 'Paliers de contacts',
            description:
                'Tranches dans lesquelles ce forfait est vendu. Le prix d’un palier s’ajoute à celui du forfait ; sa borne supérieure est la limite de contacts de l’entreprise. Laissez la liste vide pour ne pas utiliser de paliers.',
            key: 'Clé',
            max: 'Jusqu’à (contacts ; 0 = illimité)',
            monthly: 'Mensuel (USD)',
            yearly: 'Annuel (USD, vide = 10 mois)',
            add: 'Ajouter un palier',
            remove: 'Retirer',
            save: 'Enregistrer les paliers',
            saved: 'Paliers de contacts enregistrés.',
        },
    },
};

export default cards;

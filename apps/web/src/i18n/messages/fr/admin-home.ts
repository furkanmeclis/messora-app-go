import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} chose vous attend|{count} choses vous attendent',
        calm: 'Rien ne vous attend',
    },
    attention: {
        emptyHint:
            'Les paiements, tickets, erreurs et demandes s’affichent ici.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Paiements par carte refusés',
            overdue_tickets: 'Tickets hors délai',
            errors: 'Erreurs ouvertes',
            failed_data_requests: 'Demandes de données en échec',
            workspace_deletions: 'Espaces de travail à supprimer',
            read_only: 'Entreprises en lecture seule (impayé)',
            past_due: 'Entreprises en retard de paiement',
            overdue_proformas: 'Proformas échues',
            data_requests: 'Demandes de données à approuver',
            unmatched_transfers: 'Virements non rapprochés',
            failed_onboardings: 'Connexions de numéro en échec',
            open_tickets: 'Tickets d’assistance ouverts',
            plan_requests: 'Demandes de changement d’offre',
            provider_applications: 'Candidatures de fournisseurs',
            pending_invoices: 'Factures à émettre',
            trials_ending: 'Essais se terminant sous 7 jours',
            feedback: 'Retours non lus',
            feedback_answers: 'Réponses aux formulaires non lues',
            feedback_to_remove: 'Textes à retirer du site',
            my_tickets: 'Tickets ouverts qui vous sont attribués',
            mobile_errors: "Erreurs ouvertes de l'application mobile",
        },
        nextDue: 'Première échéance : {time}',
        lastSeen: 'Dernière fois : {time}',
    },
    actions: {
        tickets: 'Ouvrir les tickets',
        errors: 'Ouvrir les erreurs',
        payments: 'Ouvrir les paiements',
        subscriptions: 'Ouvrir les abonnements',
        review: 'Examiner',
    },
    figures: {
        signups: 'Nouvelles entreprises',
        messages: 'Messages',
        companies: 'Entreprises avec des messages',
    },
    daily: {
        failed: 'Non distribués',
        empty: {
            revenue: 'Aucun encaissement sur cette période',
            messages: 'Aucun message sur cette période',
            signups: 'Aucune nouvelle entreprise sur cette période',
        },
        counted: 'Les messages sont comptés toutes les 15 minutes.',
    },
    business: {
        inbound: 'Reçus',
        outbound: 'Envoyés',
        failed: 'Non distribués',
    },
    setup: {
        title: 'La configuration n’est pas terminée',
        ai_key: {
            title: 'La clé IA par défaut manque',
            hint: 'L’IA ne fonctionne pour aucune entreprise tant que la clé n’est pas renseignée.',
        },
        alert_recipients: {
            title: 'Personne ne reçoit les alertes',
            hint: 'Personne ne reçoit d’e-mail en cas de panne.',
        },
        backup_check: {
            title: 'Les sauvegardes ne sont pas vérifiées',
            hint: 'On ne sait pas quand la dernière sauvegarde a été faite.',
        },
        backup_overdue: {
            title: 'La sauvegarde est en retard',
            hint: 'La dernière sauvegarde est plus ancienne que prévu.',
        },
        company_details: {
            title: 'Les informations de l’entreprise sont incomplètes',
            hint: 'Les proformas sont émises sans les informations complètes du vendeur.',
        },
    },
    system: {
        ok: 'Tout fonctionne',
        problem: 'Problème : {names}',
        unknown: 'L’état du système n’a pas pu être lu',
        failedJobs: 'Tâches en échec : {count}',
        version: 'Version {version}',
    },
    recent: {
        title: 'Événements récents',
        empty: 'Aucun événement pour le moment',
        kind: {
            company_created: 'Nouvelle entreprise',
            payment: 'Paiement reçu',
            card_failed: 'Paiement par carte refusé',
            ticket: 'Ticket d’assistance',
            plan_request: 'Demande de changement d’offre',
            data_request: 'Demande de données',
            provider_application: 'Candidature de fournisseur',
            number_connected: 'Numéro connecté',
        },
    },
};

export default adminHome;

import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting: '{count} chose vous attend|{count} choses vous attendent',
        calm: 'Rien ne vous attend',
    },
    summary: {
        overdueTickets:
            '{count} ticket en retard attend votre réponse.|{count} tickets en retard attendent votre réponse.',
        failedCards:
            '{count} paiement par carte échoué vous attend.|{count} paiements par carte échoués vous attendent.',
        errors: '{count} erreur ouverte vous attend.|{count} erreurs ouvertes vous attendent.',
    },
    attention: {
        title: 'À traiter',
        empty: 'Rien en attente',
        emptyHint:
            'Les paiements, tickets, erreurs et demandes s’affichent ici.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Paiements par carte refusés',
            overdue_tickets: 'Tickets hors délai',
            errors: 'Erreurs ouvertes',
            failed_data_requests: 'Demandes de données en échec',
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
        title: '{count} derniers jours',
        compare: 'Par rapport aux {count} jours précédents',
        signups: 'Nouvelles entreprises',
        revenue: 'Encaissements',
        messages: 'Messages',
        companies: 'Entreprises avec des messages',
    },
    daily: {
        title: 'Activité quotidienne',
        period: '{count} derniers jours, par rapport aux {count} jours précédents',
        revenue: 'Encaissements',
        messages: 'Messages',
        signups: 'Nouvelles entreprises',
        failed: 'Non distribués',
        perDay: {
            revenue: 'Encaissements par jour',
            messages: 'Messages par jour',
            signups: 'Nouvelles entreprises par jour',
        },
        empty: {
            revenue: 'Aucun encaissement sur cette période',
            messages: 'Aucun message sur cette période',
            signups: 'Aucune nouvelle entreprise sur cette période',
        },
        emptyHint: 'Le graphique apparaît dès la première donnée.',
        counted: 'Les messages sont comptés toutes les 15 minutes.',
    },
    business: {
        inbound: 'Reçus',
        outbound: 'Envoyés',
        failed: 'Non distribués',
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

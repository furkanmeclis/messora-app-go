import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    description: 'Ce qui attend aujourd’hui et comment évolue l’activité.',
    attention: {
        title: 'À traiter',
        empty: 'Rien en attente',
        emptyHint:
            'Les paiements, tickets, erreurs et demandes s’affichent ici.',
        level: {
            critical: 'Urgent',
            warning: 'Important',
            info: 'Dans la file',
        },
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
        },
        nextDue: 'Première échéance : {time}',
        lastSeen: 'Dernière fois : {time}',
    },
    business: {
        title: '{count} derniers jours',
        revenue: 'Encaissements',
        signups: 'Nouvelles entreprises',
        messages: 'Messages',
        companies: 'Entreprises avec des messages',
        perDay: {
            revenue: 'Encaissements par jour',
            signups: 'Nouvelles entreprises par jour',
            messages: 'Messages par jour',
        },
        inbound: 'Reçus',
        outbound: 'Envoyés',
        failed: 'Non distribués',
        failedNote: 'Non distribués : {count}',
        of: 'Entreprises au total : {count}',
        empty: {
            revenue: 'Aucun encaissement sur cette période',
            signups: 'Aucune nouvelle entreprise sur cette période',
            messages: 'Aucun message sur cette période',
        },
        emptyHint: 'Le graphique apparaît dès la première donnée.',
        counted: 'Les messages sont comptés toutes les 15 minutes.',
    },
    companies: {
        title: 'Entreprises',
        total: 'Au total',
        mrr: 'Revenu mensuel récurrent',
        suspended: 'Suspendues',
        users: 'Comptes',
        sessions: 'Sessions d’assistance ouvertes',
    },
    system: {
        title: 'Système',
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

import type { Messages } from '../en';

/** Notification providers (the Partner API): the platform admin's queue. */
const partners: Messages['partners'] = {
    admin: {
        nav: 'Fournisseurs',
        title: 'Fournisseurs',
        description:
            'Candidatures au programme fournisseurs envoyées depuis le site : examinez-les, ouvrez l’espace de travail du fournisseur avec un forfait incluant la Partner API, ou refusez-les en indiquant un motif.',
        search: 'Rechercher une entreprise, un contact, un e-mail ou une référence',
        all: 'Toutes',
        empty: 'Aucune candidature.',
        emptyHint:
            'Les candidatures envoyées depuis la page du programme fournisseurs du site apparaissent ici.',
        columns: {
            company: 'Entreprise',
            contact: 'Contact',
            volume: 'Messages par mois',
            status: 'Statut',
            received: 'Reçue le',
            workspace: 'Espace de travail',
        },
        detail: {
            reference: 'Référence',
            company: 'Entreprise',
            contact: 'Contact',
            email: 'E-mail',
            phone: 'Téléphone',
            website: 'Site web',
            volume: 'Messages par mois',
            locale: 'Langue',
            received: 'Reçue le',
            sourcePage: 'Page du formulaire',
            ip: 'Adresse IP',
            useCase: 'Cas d’usage',
            consents: 'Consentements acceptés',
            attribution: 'Source',
            decision: 'Décision',
            workspace: 'Espace de travail',
            workspaceMode: 'Ouvert en tant que',
            plan: 'Forfait',
            decidedBy: 'Décidé par',
            decidedAt: 'Décidé le',
            reason: 'Motif',
            timeline: 'Historique',
            open: 'Ouvrir la candidature',
        },
        locales: { tr: 'Turc', en: 'Anglais' },
        modes: {
            new: 'Nouvel espace de travail',
            existing: 'Espace de travail existant',
        },
        approve: {
            button: 'Approuver',
            title: 'Approuver cette candidature ?',
            description:
                'Le fournisseur reçoit un espace de travail avec le forfait choisi et le candidat est informé par e-mail.',
            plan: 'Forfait',
            planHint:
                'Uniquement les forfaits actifs qui incluent le programme fournisseurs et l’API publique.',
            planPlaceholder: 'Choisir un forfait',
            noPlan: 'Aucun forfait n’inclut le programme fournisseurs',
            noPlanHint:
                'Activez d’abord les fonctionnalités « Programme fournisseurs (Partner API) » et « API publique » dans un forfait.',
            openPlans: 'Ouvrir les forfaits',
            workspace: 'Espace de travail',
            name: 'Nom de l’espace de travail',
            nameHint:
                'Laissez vide pour utiliser le nom de l’entreprise. Le candidat est invité en tant que propriétaire.',
            existing: 'Espace de travail appartenant au candidat',
            existingPlaceholder: 'Choisir un espace de travail',
            noExisting:
                'Aucun compte avec cette adresse e-mail ne possède d’espace de travail actif.',
            existingHint:
                'Son forfait est remplacé par celui choisi ; rien d’autre ne change.',
            note: 'Note interne (facultatif)',
            noteHint: 'Conservée dans l’historique ; non envoyée au candidat.',
            done: 'La candidature a été approuvée.',
            doneDescription:
                'L’espace de travail est ouvert. Son propriétaire le rejoint avec le lien d’invitation ci-dessous.',
            invitation: 'Lien d’invitation du propriétaire',
            invitationHint:
                'Affiché une seule fois. L’invitation a également été envoyée par e-mail au candidat.',
            close: 'Terminé',
        },
        reject: {
            button: 'Refuser',
            title: 'Refuser cette candidature ?',
            description:
                'Le motif est envoyé par e-mail au candidat tel que vous l’écrivez : utilisez sa langue ({language}). Il pourra postuler à nouveau plus tard.',
            reason: 'Motif',
            done: 'La candidature a été refusée.',
        },
    },
    statuses: {
        pending: 'En attente',
        approved: 'Approuvée',
        rejected: 'Refusée',
    },
    volumes: {
        lt_10k: 'Moins de 10 000',
        '10k_50k': '10 000–50 000',
        '50k_250k': '50 000–250 000',
        '250k_1m': '250 000–1 million',
        gt_1m: 'Plus d’1 million',
    },
    mailStages: {
        received: 'E-mail de réception de la candidature',
        approved: 'E-mail d’approbation',
        rejected: 'E-mail de refus',
    },
    events: {
        received: 'Candidature reçue',
        approved: 'Approuvée',
        rejected: 'Refusée',
        workspace_created: 'Espace de travail ouvert',
        owner_invited: 'Propriétaire invité',
        plan_assigned: 'Forfait attribué',
        email_sent: 'E-mail envoyé',
        email_failed: 'L’e-mail n’a pas pu être envoyé',
    },
    actors: {
        applicant: 'Candidat',
        admin: 'Administrateur de la plateforme',
        system: 'Système',
    },
};
export default partners;

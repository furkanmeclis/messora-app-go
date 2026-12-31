import type { Messages } from '../en';

const departments: Messages['departments'] = {
    picker: {
        label: 'Service',
        all: 'Tous mes services',
    },
    inbox: {
        take: 'Prendre',
        taken: 'La conversation est à vous.',
        routing: 'Routage…',
        readOnly: 'Lecture seule',
    },
    status: {
        teamHint:
            'Vos collègues le voient. À votre retour, vous êtes de nouveau disponible ; la pause ou « Occupé » que vous avez choisi reste.',
        title: 'Mon statut',
        available: 'Disponible',
        busy: 'Occupé',
        break: 'En pause',
        offline: 'Hors ligne',
        breakFor: 'En pause {minutes} min',
        backAt: 'De retour à {time}',
        saved: 'Statut mis à jour.',
    },
    transfer: {
        title: 'Transférer',
        action: 'Transférer vers un service',
        department: 'Service',
        person: 'Personne',
        anyone: 'N’importe qui du service',
        note: 'Note pour le service',
        submit: 'Transférer',
        done: 'Transférée à {name}.',
        errors: {
            sameDepartment: 'La conversation est déjà dans ce service.',
            departmentArchived: 'Le service est archivé.',
            departmentNotFound: 'Le service est introuvable.',
            assigneeNotMember: 'La personne n’est pas membre de ce service.',
            notActive: 'L’extension Services n’est pas active.',
            conflict:
                'Quelqu’un d’autre a modifié la conversation ; réessayez.',
            generic: 'Le transfert a échoué.',
        },
    },
};

export default departments;

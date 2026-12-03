import type { Messages } from '../en';

const privacy: Messages['privacy'] = {
    intro: {
        title: 'Fonctionnement des demandes de données',
        export: 'Export : tous les enregistrements de l’espace de travail en fichiers JSON et CSV, avec les médias stockés, dans un fichier ZIP chiffré en AES-256. Son mot de passe n’est affiché qu’ici, après avoir saisi à nouveau le mot de passe de votre compte. Le lien de téléchargement est valable {days} jours et chaque téléchargement est enregistré.',
        exportAuto:
            'Les exports démarrent immédiatement ; ils n’attendent pas d’approbation.',
        exportApproval: 'Les exports démarrent après l’approbation de Messora.',
        erase: 'L’anonymisation et la suppression nécessitent toujours l’approbation de Messora. Après l’approbation, un délai de rétractation de {days} jours commence ; jusqu’à son terme, vous pouvez annuler la demande. Ensuite, l’espace de travail est fermé et la modification est irréversible.',
        invoices:
            'Les factures, factures proforma et paiements ne sont jamais supprimés : ils sont conservés de manière anonymisée pendant 10 ans, comme l’exige la législation fiscale.',
        backups:
            'Les données supprimées ou anonymisées restent dans les sauvegardes chiffrées jusqu’à la fin de la rotation des sauvegardes de {days} jours.',
        deadline:
            'Les demandes reçoivent une réponse sous {days} jours au plus tard.',
    },
    kinds: {
        export: 'Exporter toutes les données',
        anonymize: 'Anonymiser',
        delete: 'Supprimer',
    },
    kindHints: {
        export: 'Un fichier ZIP chiffré contenant tous les enregistrements et fichiers de l’espace de travail.',
        anonymize:
            'Les données personnelles sont masquées définitivement ; les statistiques agrégées sont conservées. L’espace de travail est fermé.',
        delete: 'Les données de l’espace de travail sont supprimées définitivement. L’espace de travail est fermé.',
    },
    statuses: {
        pending_approval: 'En attente d’approbation',
        queued: 'En file d’attente',
        running: 'En cours',
        cooling_off: 'Délai de rétractation',
        ready: 'Prêt à télécharger',
        completed: 'Terminée',
        rejected: 'Refusée',
        cancelled: 'Annulée',
        failed: 'Échec',
        expired: 'Expirée',
    },
    events: {
        requested: 'Demandée',
        approved: 'Approuvée',
        auto_approved: 'Approuvée automatiquement',
        rejected: 'Refusée',
        started: 'Démarrée',
        export_ready: 'Export prêt',
        cooling_off_started: 'Délai de rétractation commencé',
        cancelled: 'Annulée',
        completed: 'Terminée',
        failed: 'Échec',
        expired: 'Lien de téléchargement expiré',
        downloaded: 'Téléchargé',
        password_viewed: 'Mot de passe affiché',
        retried: 'Relancée',
    },
    actors: {
        customer: 'Votre entreprise',
        admin: 'Messora',
        system: 'Système',
    },
    list: {
        title: 'Demandes',
        empty: 'Aucune demande de données pour le moment',
        emptyHint: 'Vos demandes apparaissent ici avec leur statut.',
        requested: 'Demandée le',
        due: 'Échéance',
        overdue: 'En retard',
        coolingOffEnds: 'Fin du délai de rétractation',
        expires: 'Expiration du lien',
        completed: 'Terminée le',
        downloads: 'Téléchargements',
        size: 'Taille du fichier',
        timeline: 'Historique',
        note: 'Votre note',
        reason: 'Motif',
        error: 'Erreur',
        by: 'Demandée par',
        declarations: 'Déclarations acceptées',
    },
    new: {
        button: 'Nouvelle demande',
        title: 'Nouvelle demande de données',
        description:
            'Choisissez ce que vous souhaitez, acceptez les déclarations et confirmez avec le mot de passe de votre compte.',
        kind: 'Demande',
        declarations: 'Déclarations',
        declarationsHint: 'Acceptez toutes les déclarations pour continuer.',
        password: 'Mot de passe du compte',
        code: 'Code de double authentification',
        codeHint: 'Le code de votre application d’authentification.',
        note: 'Note (facultatif)',
        submit: 'Envoyer la demande',
        sent: 'Votre demande a bien été reçue.',
        allRequired: 'Acceptez toutes les déclarations.',
        wrongPassword: 'Le mot de passe est incorrect.',
    },
    password: {
        button: 'Afficher le mot de passe',
        title: 'Mot de passe du fichier ZIP',
        description:
            'Saisissez le mot de passe de votre compte pour voir le mot de passe du fichier ZIP de l’export. Chaque consultation est enregistrée.',
        accountPassword: 'Mot de passe du compte',
        show: 'Afficher',
        value: 'Mot de passe du ZIP',
        copy: 'Copier',
        copied: 'Mot de passe copié',
        warning:
            'Conservez-le en lieu sûr. Toute personne disposant à la fois du fichier et de ce mot de passe peut lire les données de votre entreprise.',
    },
    download: 'Télécharger',
    cancel: {
        button: 'Annuler la demande',
        title: 'Annuler cette demande ?',
        description:
            'Rien n’est modifié. Vous pourrez faire une nouvelle demande plus tard.',
        done: 'La demande a été annulée.',
    },
    admin: {
        nav: 'Demandes de données',
        title: 'Demandes de données',
        description:
            'Demandes d’export, d’anonymisation et de suppression des entreprises, leurs déclarations et le délai légal.',
        all: 'Toutes',
        allKinds: 'Tous les types',
        empty: 'Aucune demande de données.',
        columns: {
            company: 'Entreprise',
            kind: 'Demande',
            status: 'Statut',
            requested: 'Demandée le',
            due: 'Échéance',
            coolingOff: 'Fin du délai de rétractation',
        },
        detail: {
            title: 'Demande de données',
            requester: 'Demandeur',
            ip: 'Adresse IP',
            declaredAt: 'Déclarée le',
            version: 'Version de la déclaration',
            autoApproved: 'Approuvée automatiquement',
        },
        approve: {
            button: 'Approuver',
            title: 'Approuver cette demande ?',
            description:
                'Un export démarre immédiatement ; l’anonymisation et la suppression entament leur délai de rétractation.',
            note: 'Note (facultatif)',
            done: 'La demande a été approuvée.',
        },
        reject: {
            button: 'Refuser',
            title: 'Refuser cette demande',
            description: 'L’entreprise voit le motif et le reçoit par e-mail.',
            reason: 'Motif',
            done: 'La demande a été refusée.',
        },
        settings: {
            title: 'Paramètres',
            description:
                'S’applique aux nouvelles demandes de toutes les entreprises.',
            autoApprove: 'Approuver automatiquement les exports',
            autoApproveHint:
                'Les exports démarrent sans approbation. L’anonymisation et la suppression nécessitent toujours une approbation.',
            coolingOff: 'Délai de rétractation (jours)',
            coolingOffHint: '1 à 90 jours',
            linkDays: 'Durée de validité du lien d’export (jours)',
            linkDaysHint: '1 à 30 jours',
            save: 'Enregistrer',
            saved: 'Paramètres enregistrés.',
        },
    },
};
export default privacy;

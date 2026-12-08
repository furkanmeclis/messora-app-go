import type { Messages } from '../en';

const market: Messages['market'] = {
    title: 'Marché',
    description:
        'Des packs et intégrations prêts à l’emploi pour votre espace de travail. Une installation n’envoie aucun message à personne.',
    empty: 'Aucune extension n’est encore disponible pour cet espace de travail.',
    installedEmpty: 'Aucune extension n’est installée.',
    installedBadge: 'Installée',
    free: 'Gratuit',
    version: 'Version {version}',
    installedOn: 'Installée le {date}',
    kinds: {
        content: 'Pack de contenu',
        integration: 'Intégration',
        addon: 'Module',
        service: 'Service',
    },
    detail: {
        guide: 'Guide',
        adds: 'Ce qu’elle ajoute',
        addsHint:
            'Créé dans la langue de l’espace de travail. Les étiquettes, groupes et segments qui existent déjà sous le même nom sont utilisés à la place.',
        privacy: 'Déclaration de confidentialité',
        privacyVersion: 'Version {version} de la déclaration',
    },
    preview: {
        title: 'Aperçu',
        hint: 'Ce que l’installation crée, tel que ce sera affiché. L’aperçu n’installe rien et n’envoie rien ; les modèles ne sont pas soumis à Meta.',
        tabs: {
            automations: 'Automatisations',
            templates: 'Modèles',
            tags: 'Étiquettes',
            segments: 'Segments',
        },
        disabled: 'Créées désactivées.',
        draft: 'Créés comme brouillons, non soumis.',
    },
    items: {
        tag: 'Étiquettes',
        group: 'Groupes de contacts',
        segment: 'Segments',
        template_draft: 'Brouillons de modèles WhatsApp',
        automation: 'Automatisations (désactivées)',
    },
    privacy: {
        role: 'Qui traite les données',
        flows: 'Données qui quittent Messora',
        noFlows: 'Aucune donnée ne quitte Messora.',
        stored: 'Ce que Messora conserve',
        notDone: 'Ce qu’elle ne fait jamais',
        responsibility: 'Votre responsabilité',
        subprocessor: 'Un tiers traite des données pour le compte de Messora.',
        noSubprocessor: 'Aucun tiers ne traite de données.',
        optional: 'facultatif',
    },
    install: {
        button: 'Installer',
        title: 'Installer {name}',
        intro: 'Les éléments ci-dessous sont ajoutés à l’espace de travail. Aucun message n’est envoyé et aucun modèle n’est soumis à Meta.',
        accept: 'J’ai lu la déclaration de confidentialité (version {version}) et je l’accepte pour cet espace de travail.',
        confirm: 'Installer',
        done: '{name} installée.',
        afterTitle: 'Installée',
        afterTemplates:
            'Les modèles WhatsApp sont des brouillons : ouvrez-les, vérifiez-les et soumettez-les vous-même à Meta. Les automatisations restent désactivées jusqu’à ce que vous les activiez.',
        openItem: 'Ouvrir',
        missing: 'Supprimé',
        reused: 'existant',
    },
    uninstall: {
        button: 'Retirer',
        title: 'Retirer {name} ?',
        description:
            'Les éléments qu’elle a créés et que personne n’a modifiés ou utilisés depuis sont supprimés. Tout le reste reste dans l’espace de travail et est listé après le retrait.',
        confirm: 'Retirer',
        done: '{name} retirée.',
        keptTitle: 'Conservés dans l’espace de travail',
        removedTitle: 'Supprimés',
        nothingRemoved: 'Rien n’a été supprimé.',
        reasons: {
            existed: 'existait avant l’installation',
            modified: 'modifié depuis l’installation',
            has_contacts: 'des contacts portent cette étiquette',
            has_members: 'le groupe a des membres',
            in_use: 'une campagne l’utilise',
            enabled: 'l’automatisation est activée',
            has_runs: 'l’automatisation s’est exécutée',
        },
    },
    tabs: {
        catalogue: 'Catalogue',
        installed: 'Installées',
    },
};
export default market;

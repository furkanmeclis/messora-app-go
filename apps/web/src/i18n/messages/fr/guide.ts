import type { Messages } from '../en';

const guide: Messages['guide'] = {
    sectors: {
        ecommerce: 'E-commerce',
        retail: 'Commerce de détail',
        health: 'Santé et cliniques',
        education: 'Éducation',
        travel: 'Voyage et hôtellerie',
        realestate: 'Immobilier',
        services: 'Entreprises de services',
        other: 'Autre',
    },
    sectorHints: {
        services: 'Coiffure, beauté, réparation…',
    },
    choose: 'Votre secteur',
    chooseHint:
        'Nous vous suggérons des modèles, des automatisations et des conseils adaptés. Vous pourrez le modifier plus tard.',
    title: 'Suggestions pour votre secteur',
    description:
        'Des points de départ prêts à l’emploi : exemples de modèles de messages, automatisations configurées pour votre secteur et conseils rapides.',
    templates: 'Exemples de modèles de messages',
    templatesHint:
        'Enregistrés comme brouillons : vérifiez-les dans l’éditeur de modèles, puis soumettez-les à Meta pour approbation.',
    automations: 'Automatisations recommandées',
    automationsHint:
        'Automatisations prêtes du Market : ouvrez-en une et installez-la là-bas en acceptant sa déclaration de confidentialité. Elles s’installent désactivées ; vérifiez-les et activez-les quand vous êtes prêt.',
    tips: 'Conseils rapides',
    selectAll: 'Tout sélectionner',
    selected: '{count} sélectionné(s)',
    categories: {
        MARKETING: 'Marketing',
        UTILITY: 'Utilitaire',
    },
    requiresAi: 'Nécessite l’IA',
    create: 'Créer la sélection',
    creating: 'Création…',
    submitted:
        '{count} modèle envoyé à Meta pour validation. Cela prend en général quelques minutes.|{count} modèles envoyés à Meta pour validation. Cela prend en général quelques minutes.',
    created: '{templates} brouillons de modèles créés.',
    partial: 'Certains éléments n’ont pas pu être créés : {errors}',
    needsWhatsApp:
        'Connectez d’abord WhatsApp : la sélection est enregistrée et pourra être créée une fois un numéro connecté.',
    queued: 'Enregistré. Vous pourrez les créer après avoir connecté WhatsApp.',
    saveSelection: 'Enregistrer la sélection',
    connectWhatsApp: 'Connecter WhatsApp',
    learnMore: 'En savoir plus sur ce secteur',
    openTemplates: 'Ouvrir les brouillons de modèles',
    noPermission: 'Votre rôle ne permet pas de créer des modèles.',
    pickSector: 'Changer de secteur',
    none: 'Aucune suggestion pour ce secteur pour le moment.',
    drafts: {
        title: 'Brouillons de modèles',
        hint: 'Pas encore envoyés à Meta. Ouvrez-en un dans l’éditeur, vérifiez-le et soumettez-le pour approbation.',
        open: 'Ouvrir dans l’éditeur',
        remove: 'Supprimer le brouillon',
        removed: 'Brouillon supprimé.',
        noAccount:
            'Connectez un compte WhatsApp pour soumettre des brouillons.',
    },
};
export default guide;

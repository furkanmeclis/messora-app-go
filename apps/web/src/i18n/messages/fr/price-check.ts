import type { Messages } from '../en';

/** The checks of the published prices (platform admin panel). */
const priceCheck: Messages['priceCheck'] = {
    title: 'Contrôle des prix',
    aiAbout:
        'Les pages de prix des fournisseurs sont lues une fois par jour. Les prix ne changent jamais seuls : vous appliquez les différences.',
    metaAbout:
        'La page de prix de Meta est lue une fois par jour pour repérer une nouvelle grille. Meta ne propose pas de prix lisibles automatiquement ; vous importez la grille en CSV.',
    check: 'Vérifier maintenant',
    checking: 'Vérification…',
    lastCheck: 'Dernier contrôle :',
    lastRead: 'Dernière lecture :',
    lastUpdate: 'Dernière mise à jour des prix :',
    notYet: 'pas encore',
    source: 'Page officielle',
    off: 'Le contrôle quotidien est désactivé sur ce serveur. Utilisez « Vérifier maintenant ».',
    failed: 'La page n’a pas pu être lue',
    failedHint:
        'Les prix restent tels quels. Consultez la page officielle ; un nouvel essai a lieu toutes les heures.',
    state: {
        never: 'Pas encore contrôlé',
        failed: 'Échec du contrôle',
        open: 'Prix différents',
        ok: 'À jour',
    },
    metaState: {
        never: 'Pas encore contrôlé',
        failed: 'Échec du contrôle',
        open: 'Une grille manque',
        ok: 'À jour',
    },
    differences: 'Différences : {count}',
    inForce: 'En vigueur depuis le',
    upcoming: 'Annoncée pour le',
    imported: 'Importée',
    missing: 'Non importée',
    metaTodo:
        'Téléchargez la grille depuis la page de Meta et importez-la ci-dessous.',
    new: 'Pas encore de prix',
    heldBadge: 'À examiner',
    held: {
        big_change: 'Un prix a plus que doublé ou a baissé de plus de moitié.',
        zero: 'Un prix est nul.',
        output_below_input: 'La sortie coûte moins que l’entrée.',
        cache_above_input: 'La lecture du cache coûte plus que l’entrée.',
        threshold_removed: 'Le prix des longues requêtes a disparu.',
        currency: 'Le prix actuel n’est pas en dollars.',
    },
    rates: {
        input: 'Entrée',
        output: 'Sortie',
        cached_input: 'Lecture du cache',
        cache_write_5m: 'Écriture du cache',
        cache_write_1h: 'Écriture du cache (1 heure)',
    },
    over: 'Requêtes de plus de {count} jetons :',
    apply: 'Appliquer',
    reviewApply: 'Examiner et appliquer',
    applyAll: 'Tout appliquer ({count})',
    applyTitle: 'Appliquer le nouveau prix ? ({count})',
    applyBody:
        'Il est valable dès aujourd’hui. Les coûts déjà enregistrés ne changent pas.',
    applyHeld:
        'Ce changement est inhabituel. Comparez-le d’abord avec la page officielle. Il est valable dès aujourd’hui.',
    applied: 'Prix appliqués : {count}',
    showAll: 'Tout afficher ({count})',
    showLess: 'Afficher moins',
    unlisted: 'Absents de la page, à vérifier à la main :',
    notChecked:
        'Dollars par million de jetons. Les prix de DeepSeek ne sont pas contrôlés.',
};

export default priceCheck;

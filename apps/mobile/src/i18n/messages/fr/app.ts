import type { Messages } from '../en';

const app: Messages['app'] = {
    updateRequiredTitle: 'Mettez Messora à jour',
    updateRequiredBody:
        "Cette version de Messora n'est plus prise en charge. Mettez l'app à jour pour continuer à l'utiliser.",
    updateAvailableTitle: 'Mise à jour disponible',
    updateAvailableBody:
        'Messora {version} est disponible dans le store, avec des corrections et des améliorations.',
    update: 'Mettre à jour',
    later: 'Plus tard',
    openStoreFailed:
        "Le store n'a pas pu s'ouvrir. Mettez Messora à jour depuis l'app du store.",
    rate: "Noter l'app",
    rateHint: 'Dites aux autres ce que vous pensez de Messora',
    continueWithApple: 'Continuer avec Apple',
};
export default app;

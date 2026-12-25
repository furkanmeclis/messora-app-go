import type { SectorTexts } from '../sector-content.ts';

const texts: SectorTexts = {
    ecommerce: {
        summary:
            'Suivi des commandes et des livraisons, réponses de l’IA aux questions fréquentes et campagnes auprès des clients qui ont donné leur accord.',
        templates: {
            shipping_update: {
                name: 'commande_expediee',
                title: 'Commande expédiée',
                body: 'Bonjour {{1}}, votre commande {{2}} a été expédiée. Votre numéro de suivi est le {{3}}. Pour toute question sur la livraison, écrivez-nous ici.',
                buttons: ['Suivre mon colis'],
                samples: ['Camille', '10482', 'FR123456789'],
            },
            order_confirmation: {
                name: 'confirmation_commande',
                title: 'Confirmation de commande',
                body: 'Merci {{1}}, nous avons bien reçu votre commande {{2}}. Montant total : {{3}}. Nous vous préviendrons ici dès son expédition.',
                buttons: [],
                samples: ['Camille', '10482', '74,90 €'],
            },
            cart_reminder: {
                name: 'rappel_panier',
                title: 'Rappel de panier',
                body: 'Bonjour {{1}}, les articles de votre panier vous attendent toujours. Utilisez le bouton ci-dessous pour finaliser votre commande. Pour ne plus recevoir ce type de message, répondez simplement STOP.',
                buttons: ['Retour au panier', 'Ne plus recevoir'],
                samples: ['Camille'],
            },
        },
        tips: [
            {
                title: 'Avis d’expédition et questions de suivi',
                body: 'Les questions courantes sur la livraison trouvent leur réponse avant d’arriver à l’équipe, qui se consacre aux conversations où une personne est nécessaire.',
            },
            {
                title: 'Rappel de panier, uniquement avec accord',
                body: 'Les rappels ne partent qu’aux clients qui les souhaitent, et la qualité de votre numéro est préservée.',
            },
            {
                title: 'Campagne nouvelle collection',
                body: 'Vous connaissez le coût de la campagne à l’avance et mettez aussitôt les clients intéressés en relation avec un conseiller.',
            },
        ],
    },
    retail: {
        summary:
            'Avis de mise à disposition, réponses immédiates aux questions sur la boutique et offres avec coupon pour les clients qui ont donné leur accord.',
        templates: {
            item_ready: {
                name: 'article_disponible',
                title: 'Article disponible en boutique',
                body: 'Bonjour {{1}}, l’article que vous avez réservé ({{2}}) vous attend dans notre boutique {{3}}. Nous vous le gardons jusqu’au {{4}} inclus.',
                buttons: ['Voir l’itinéraire'],
                samples: [
                    'Camille',
                    'sac en cuir noir',
                    'Lyon Bellecour',
                    '28 mars',
                ],
            },
            seasonal_sale: {
                name: 'soldes_saison',
                title: 'Soldes de saison',
                body: 'Bonjour {{1}}, les soldes ont commencé dans notre boutique {{2}}. Touchez le bouton ci-dessous pour recevoir votre code et profiter d’une remise supplémentaire en caisse. Pour ne plus recevoir nos messages, répondez STOP.',
                buttons: ['Recevoir le code', 'Voir l’offre'],
                samples: ['Camille', 'Lyon Bellecour'],
            },
        },
        tips: [
            {
                title: 'L’article réservé est arrivé',
                body: 'Les clients sont prévenus à temps, et les articles réservés ne restent pas oubliés en rayon.',
            },
            {
                title: 'Questions sur la boutique',
                body: 'Les questions fréquentes reçoivent une réponse sans attente, et l’équipe ne traite que les conversations qui ont besoin d’elle.',
            },
            {
                title: 'Annonce de soldes par ville',
                body: 'L’annonce ne touche que les clients qui ont donné leur accord, et vous voyez en chiffres quelle ville a réagi.',
            },
        ],
    },
    health: {
        summary:
            'Rappels et confirmations de rendez-vous, première réponse en dehors des horaires et règles respectueuses des données de santé.',
        templates: {
            appointment_reminder: {
                name: 'rappel_rendez_vous',
                title: 'Rappel de rendez-vous',
                body: 'Bonjour {{1}}, vous avez rendez-vous le {{2}} à {{3}} dans notre centre {{4}}. Merci de nous indiquer ci-dessous si vous pourrez venir.',
                buttons: ['Je serai présent(e)', 'Changer le rendez-vous'],
                samples: ['Camille', '25 mars', '14 h 30', 'Lyon Bellecour'],
            },
            appointment_booked: {
                name: 'rendez_vous_confirme',
                title: 'Rendez-vous enregistré',
                body: 'Bonjour {{1}}, votre rendez-vous est enregistré : le {{2}} à {{3}}. Adresse : {{4}}. Pour le modifier, répondez à ce message.',
                buttons: [],
                samples: [
                    'Camille Martin',
                    '25 mars',
                    '14 h 30',
                    '12 rue de la République, Lyon',
                ],
            },
        },
        tips: [
            {
                title: 'Rappel et confirmation de rendez-vous',
                body: 'L’accueil ne s’occupe que des patients qui souhaitent un changement, et il y a moins d’appels de confirmation à passer.',
            },
            {
                title: 'Première réponse en dehors des horaires',
                body: 'Les patients savent que leur message a été vu, et l’équipe commence la journée avec des résumés et des priorités claires.',
            },
            {
                title: 'Premier contact d’un patient',
                body: 'Les coordonnées de base d’un nouveau patient sont recueillies sans toucher à ses données de santé.',
            },
        ],
    },
    education: {
        summary:
            'Premières réponses pendant les inscriptions, suivi des candidats, rappels de cours et messages aux parents avec leur accord.',
        templates: {
            class_reminder: {
                name: 'rappel_cours',
                title: 'Rappel de cours',
                body: 'Bonjour {{1}}, nous vous rappelons le cours de {{2}} du {{3}}. Heure : {{4}}. Nous vous préviendrons ici en cas de changement.',
                buttons: [],
                samples: [
                    'Camille Martin',
                    'mathématiques',
                    '25 mars',
                    '14 h 30',
                ],
            },
            enrolment_open: {
                name: 'inscriptions_ouvertes',
                title: 'Inscriptions ouvertes',
                body: 'Bonjour {{1}}, les inscriptions pour {{2}} sont ouvertes. Utilisez les boutons ci-dessous pour découvrir nos programmes ou parler à un conseiller. Pour ne plus recevoir nos messages, répondez STOP.',
                buttons: ['Voir les programmes', 'Parler à un conseiller'],
                samples: ['Camille', 'la rentrée 2027'],
            },
        },
        tips: [
            {
                title: 'Questions sur les inscriptions',
                body: 'Le service des inscriptions accueille chaque candidat en sachant ce qu’il recherche, avec ses informations déjà prêtes.',
            },
            {
                title: 'Rappel de cours et d’examen',
                body: 'Vous voyez quels parents ont reçu et lu le rappel.',
            },
            {
                title: 'Relance des candidats silencieux',
                body: 'Aucun candidat n’est oublié, et seuls ceux qui ont accepté de recevoir des messages sont relancés.',
            },
        ],
    },
    travel: {
        summary:
            'Confirmations de réservation, informations avant l’arrivée, premières réponses la nuit et avis après le séjour.',
        templates: {
            booking_confirmation: {
                name: 'confirmation_reservation',
                title: 'Confirmation de réservation',
                body: 'Bonjour {{1}}, votre réservation du {{2}} au {{3}} est confirmée. Votre numéro de réservation est le {{4}}. Arrivée à partir de {{5}}. Nous avons hâte de vous accueillir.',
                buttons: [],
                samples: [
                    'Camille Martin',
                    '25 mars',
                    '28 mars',
                    'RS-4821',
                    '14 h',
                ],
            },
            arrival_details: {
                name: 'informations_arrivee',
                title: 'Informations d’arrivée',
                body: 'Bonjour {{1}}, voici les informations pour votre arrivée le {{2}} : {{3}}. Pour toute question, écrivez-nous ici.',
                buttons: ['Demander un transfert', 'J’ai une question'],
                samples: [
                    'Camille',
                    '25 mars',
                    'arrivée à partir de 14 h, parking gratuit',
                ],
            },
            stay_feedback: {
                name: 'avis_sejour',
                title: 'Avis après le séjour',
                body: 'Bonjour {{1}}, merci pour votre séjour à {{2}}. Pouvez-vous nous dire comment il s’est passé ? Pour ne plus recevoir nos messages, répondez STOP.',
                buttons: ['Tout s’est bien passé', 'J’ai eu un problème'],
                samples: ['Camille', 'l’Hôtel du Lac'],
            },
        },
        tips: [
            {
                title: 'Confirmation de réservation et arrivée',
                body: 'Les clients ont tout ce qu’il leur faut avant d’arriver, et la réception ne traite que les demandes.',
            },
            {
                title: 'Questions de prix et de disponibilité la nuit',
                body: 'Les clients qui écrivent la nuit ne restent pas sans réponse, et l’équipe commerciale commence la matinée avec les éléments nécessaires à un devis.',
            },
            {
                title: 'Avis après le séjour',
                body: 'Vous réagissez vite quand un client a eu un problème et gardez les clients satisfaits dans une liste à part.',
            },
        ],
    },
    realestate: {
        summary:
            'Premières réponses aux demandes sur vos annonces, qualification des prospects, rendez-vous de visite et nouveaux biens pour les acheteurs qui ont donné leur accord.',
        templates: {
            viewing_appointment: {
                name: 'rendez_vous_visite',
                title: 'Rendez-vous de visite',
                body: 'Bonjour {{1}}, votre visite du {{2}} à {{3}} est confirmée. Adresse : {{4}}. Votre conseiller : {{5}}. Pour toute question, écrivez-nous ici.',
                buttons: ['Changer l’heure'],
                samples: [
                    'Camille',
                    '25 mars',
                    '14 h 30',
                    '8 rue du Parc, Lyon',
                    'Thomas Bernard',
                ],
            },
            new_listings: {
                name: 'nouvelles_annonces',
                title: 'Nouvelles annonces',
                body: 'Bonjour {{1}}, nous avons de nouvelles annonces dans le secteur {{2}} qui correspondent à votre recherche. Découvrez-les avec les boutons ci-dessous. Pour ne plus recevoir nos messages, répondez STOP.',
                buttons: ['Voir les annonces', 'Parler à un conseiller'],
                samples: ['Camille', 'Croix-Rousse'],
            },
        },
        tips: [
            {
                title: 'De la demande au prospect qualifié',
                body: 'Le conseiller commence chaque échange en sachant ce que recherche le prospect.',
            },
            {
                title: 'Rendez-vous de visite',
                body: 'Toutes les informations de la visite tiennent dans un message, et les demandes de changement arrivent au bon conseiller.',
            },
            {
                title: 'Annonce de nouveaux biens',
                body: 'L’annonce ne touche que les prospects qui ont donné leur accord et dont les critères correspondent.',
            },
        ],
    },
    services: {
        summary:
            'Rappels de rendez-vous, avis de fin de prestation, alertes pour les messages sans réponse et première réponse aux questions de prix.',
        templates: {
            appointment_reminder: {
                name: 'rappel_rendez_vous',
                title: 'Rappel de rendez-vous',
                body: 'Bonjour {{1}}, nous vous rappelons votre rendez-vous de demain à {{2}} : {{3}}. En cas d’empêchement, merci de nous prévenir ci-dessous.',
                buttons: ['Je confirme', 'Changer le rendez-vous'],
                samples: ['Camille', '14 h 30', 'coupe de cheveux'],
            },
            job_done: {
                name: 'prestation_terminee',
                title: 'Prestation terminée',
                body: 'Bonjour {{1}}, votre commande est prête ({{2}}). Montant total : {{3}}. Vous pouvez venir la récupérer jusqu’à {{4}} aujourd’hui.',
                buttons: [],
                samples: ['Camille', 'réparation de vélo', '45,00 €', '18 h'],
            },
        },
        tips: [
            {
                title: 'Rappel de rendez-vous',
                body: 'Les clients n’oublient pas leur rendez-vous, et ceux qui veulent le changer joignent directement l’équipe.',
            },
            {
                title: 'Avis de fin de prestation',
                body: 'Les clients n’ont pas besoin d’appeler pour demander, et l’équipe travaille sans interruption.',
            },
            {
                title: 'Alerte pour les messages sans réponse',
                body: 'Chaque message client est pris en charge par quelqu’un.',
            },
            {
                title: 'Première réponse aux questions de prix',
                body: 'Les clients reçoivent une première réponse sans attendre, et l’équipe revient vers eux avec les éléments nécessaires au devis.',
            },
        ],
    },
};
export default texts;

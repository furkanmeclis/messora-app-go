---
title: "Qu’est-ce que la WhatsApp Business API ?"
seoTitle: "WhatsApp Business API : le guide complet"
description: "Ce qu’est la WhatsApp Business API, à qui elle s’adresse, ce qu’elle permet et ce qu’elle coûte : Cloud API, prérequis, règles d’envoi et questions fréquentes."
updated: 2026-12-24
faq:
  - q: "La WhatsApp Business API est-elle gratuite ?"
    a: "Non. Meta facture les messages délivrés selon la catégorie et le pays du destinataire. Chaque numéro dispose de 1 000 messages de service gratuits par mois. La plateforme que vous utilisez a en plus son propre abonnement."
  - q: "Faut-il un développeur pour utiliser la WhatsApp Business API ?"
    a: "Pas si vous passez par une plateforme : la boîte de réception, les campagnes et les automatisations fonctionnent dans le navigateur. Une intégration sur mesure avec vos propres systèmes peut nécessiter une aide technique."
  - q: "À combien de personnes puis-je écrire ?"
    a: "Un nouveau portefeuille d’entreprise peut ouvrir des conversations avec 250 personnes uniques par période glissante de 24 heures. La vérification d’entreprise et des envois de bonne qualité relèvent cette limite par paliers à 2 000, 10 000, 100 000 puis sans limite. Les réponses aux clients qui vous ont écrit ne comptent pas."
  - q: "Puis-je garder mon numéro WhatsApp actuel ?"
    a: "Oui, mais un numéro ne fonctionne qu’à un seul endroit. Pour le connecter à Messora, supprimez d’abord le compte de ce numéro dans l’application WhatsApp de votre téléphone. Le numéro ne fonctionne alors plus dans l’application et WhatsApp efface ses discussions et leur sauvegarde ; exportez avant celles dont vous avez besoin. Si vous voulez garder l’application, utilisez un second numéro : une ligne fixe ou une nouvelle carte SIM suffit, il doit seulement pouvoir recevoir un SMS ou un appel. Utiliser le même numéro à la fois dans l’application et dans Messora n’est pas encore proposé."
  - q: "L’envoi de messages en masse sur la WhatsApp Business API est-il légal ?"
    a: "Vous pouvez écrire aux personnes qui ont donné leur accord, avec des modèles approuvés et un moyen simple de se désinscrire. Les règles de protection des données et de prospection du pays du destinataire s’appliquent en outre : dans l’UE, le RGPD et les règles nationales. Faites vérifier vos processus par un conseiller juridique."
---

La WhatsApp Business API est l’interface officielle de Meta pour utiliser WhatsApp via un logiciel plutôt que via une application mobile. Elle permet à plusieurs agents d’échanger avec les clients depuis un même numéro, d’envoyer des campagnes et des notifications avec des modèles approuvés, de connecter WhatsApp à un CRM ou à un système e-commerce, et de faire fonctionner des chatbots et des agents IA.

Cette page réunit ce qu’elle est, à qui elle convient, comment elle fonctionne, ce qu’elle coûte et ce qu’il faut pour démarrer.

## Une définition courte

WhatsApp se présente aux entreprises sous trois formes :

- **WhatsApp** : l’application grand public.
- **Application WhatsApp Business** : une application mobile gratuite pour les petites entreprises, avec profil d’entreprise, catalogue, réponses rapides et étiquettes.
- **WhatsApp Business Platform (API)** : une interface logicielle pour un usage à plus grande échelle. Elle n’a pas d’écran propre ; vous l’utilisez via une plateforme ou votre propre logiciel.

L’« API WhatsApp officielle » désigne cette troisième forme. Les outils vendus comme « API WhatsApp » qui automatisent en réalité WhatsApp Web ne sont pas officiels et peuvent faire bannir votre numéro.

## Cloud API, On-Premises API et l’application

| | Cloud API | On-Premises API | Application WhatsApp Business |
|---|---|---|---|
| Fonctionne sur | Les serveurs de Meta | Les serveurs de l’entreprise | Un téléphone |
| Statut | Actuelle et recommandée | Retirée par Meta | Actuelle |
| Mise en place | Aucun serveur nécessaire | Hébergement et maintenance requis | Installer l’application |
| Idéale pour | Équipes, campagnes, intégrations | N’est plus une option pour les nouveaux projets | Petites entreprises gérées par une seule personne |

Pour une entreprise qui démarre aujourd’hui, la WhatsApp Business API signifie en pratique la **Cloud API**. Pour une comparaison détaillée avec l’application, voir [WhatsApp Business app vs API](/en/blog/whatsapp-business-app-vs-api) (article en anglais).

## À qui s’adresse-t-elle ?

C’est une question d’usage de WhatsApp plus que de taille d’entreprise. Envisagez l’API si :

- plusieurs personnes répondent sur le même numéro
- vous recevez des dizaines ou des centaines de messages par jour et certains restent sans réponse
- vous voulez envoyer régulièrement des campagnes aux clients qui ont donné leur accord et mesurer les résultats
- vous voulez envoyer automatiquement les mises à jour de commande, d’expédition, de rendez-vous ou de paiement
- vous voulez connecter WhatsApp à un CRM, une plateforme e-commerce ou votre propre logiciel
- vous voulez des réponses automatiques ou une première réponse par IA en dehors des horaires

| Secteur | Usage type |
|---|---|
| [E-commerce](/fr/solutions/ecommerce) | Mises à jour de commande et d’expédition, relances de panier, retours |
| [Commerce de détail](/fr/solutions/retail) | Campagnes, questions de stock, fidélité |
| [Santé et cliniques](/fr/solutions/healthcare-and-clinics) | Prise et rappels de rendez-vous, questions préalables |
| [Éducation](/fr/solutions/education) | Inscriptions, informations aux parents, rappels de cours |
| [Voyage et hôtellerie](/fr/solutions/travel-and-hotels) | Confirmations de réservation, informations d’arrivée, demandes des clients |
| [Immobilier](/fr/solutions/real-estate) | Questions sur les annonces, recueil de prospects, visites |
| [Entreprises de services](/fr/solutions/service-businesses) | Devis, rendez-vous, suivi des interventions |

## Ce que vous pouvez faire

- **Boîte de réception partagée** : chaque agent travaille sur le même numéro depuis le navigateur, avec attribution, responsabilité et notes internes. L’historique survit aux changements de téléphone et aux départs de collaborateurs.
- **Campagnes** : envoyez des modèles approuvés aux clients qui ont donné leur accord, ciblés par segment, tag ou liste importée, et mesurez livraisons, lectures, réponses et désinscriptions.
- **Notifications** : confirmations de commande, avis d’expédition, rappels, factures et codes à usage unique envoyés depuis vos systèmes.
- **Automatisations et chatbots** : parcours d’accueil, gestion des désinscriptions, relances des clients sans réponse, construits avec des déclencheurs et des conditions.
- **Agents IA** : répondent aux questions courantes, recueillent des informations et passent la main à une personne en cas de doute ou sur demande.
- **Intégrations** : connectez CRM, e-commerce et autres systèmes via des API et des webhooks.

## Les règles essentielles

**La fenêtre de service client de 24 heures.** Quand un client écrit, une fenêtre de 24 heures s’ouvre pendant laquelle vous pouvez envoyer des messages libres. En dehors de cette fenêtre, ou s’il n’a jamais écrit, vous ne pouvez ouvrir une conversation qu’avec un **modèle approuvé**.

**Modèles.** Des formats de message approuvés à l’avance, dans trois catégories : marketing, utilitaire et authentification. Selon Meta, l’examen peut prendre jusqu’à 24 heures.

**Consentement (opt-in).** Meta exige que les personnes vous aient communiqué leur numéro et aient accepté de recevoir des messages de votre entreprise. Le droit applicable à la prospection s’ajoute : dans l’UE, par exemple, le RGPD et les règles nationales.

**Limites d’envoi.** Un nouveau portefeuille peut écrire à 250 personnes uniques hors fenêtre par période glissante de 24 heures. La vérification ou des envois de bonne qualité portent cette limite à 2 000, puis l’usage et la qualité la font passer à 10 000, 100 000 et sans limite. La limite s’applique par portefeuille d’entreprise, pas par numéro.

**Note de qualité.** Meta note les numéros et les modèles à partir des retours des clients. Une qualité faible bloque les hausses de limite, peut mettre des modèles en pause et, dans les cas graves, restreindre le compte.

## Les coûts en bref

**1. Les frais de messages Meta.** Depuis le 1er juillet 2025, Meta facture chaque message délivré selon la catégorie et le pays du destinataire. Ce que cela signifie pour chaque catégorie :

| Catégorie | Ce que Meta facture |
|---|---|
| Marketing | Chaque message délivré ; en général le tarif le plus élevé |
| Utilitaire | Chaque message délivré, depuis le 1er octobre 2026 y compris dans une fenêtre de 24 heures ouverte ; en général nettement moins cher que le marketing |
| Authentification | Chaque message délivré ; en général nettement moins cher que le marketing |
| Service (réponses) | 1 000 gratuits par numéro et par mois ; facturés au-delà depuis le 1er octobre 2026 |

Meta ne modifie ses tarifs qu’au 1er janvier, 1er avril, 1er juillet et 1er octobre. Consultez la [page tarifaire de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) pour les tarifs de votre pays, et notre [guide des tarifs WhatsApp](/en/blog/whatsapp-pricing-2026-guide) (en anglais) pour des exemples chiffrés.

**2. Les frais de plateforme.** L’abonnement au logiciel par lequel vous utilisez l’API : boîte de réception, campagnes, automatisations et IA.

## Ce qu’il faut pour démarrer

- **Un portefeuille d’entreprise Meta** dans Meta Business Suite
- **La vérification d’entreprise** : non obligatoire pour démarrer, mais nécessaire pour des limites plus élevées, davantage de numéros et de modèles
- **Un numéro de téléphone** qui vous appartient et peut recevoir un SMS ou un appel vocal ; s’il est utilisé dans l’application WhatsApp, ce compte doit être supprimé
- **Un nom d’affichage** clairement lié à votre entreprise
- **Un moyen de paiement** sur le compte WhatsApp pour les frais Meta
- **Des modèles approuvés** pour ouvrir des conversations

Instructions pas à pas : [How to apply for the WhatsApp Business API](/en/blog/what-is-whatsapp-business-api-how-to-apply) (en anglais).

## Les façons de se connecter

| Voie | Comment | Pour qui |
|---|---|---|
| Votre propre application Meta | Application, utilisateur système et jeton sans expiration dans le tableau de bord développeur de Meta | Les équipes qui veulent un contrôle total |
| Embedded Signup | Configuration dans une seule fenêtre sur le site d’un fournisseur, avec votre connexion Facebook | Les entreprises qui veulent une mise en place rapide |
| Intégration directe | Votre logiciel communique directement avec l’API de Meta | Les équipes logicielles qui intègrent WhatsApp à leur propre produit |

## La place de Messora

Messora est une plateforme construite sur la WhatsApp Business Cloud API, pensée pour les petites et moyennes entreprises. Par-dessus l’infrastructure de Meta, elle ajoute :

- [Boîte de réception partagée](/fr/features/team-inbox) : attribution, responsabilité, notes internes, suivi de la fenêtre de 24 heures
- [Campagnes](/fr/features/campaigns) : segments et listes, gestion du consentement et des désinscriptions, coût Meta et prévisions avant l’envoi
- [Éditeur de modèles](/fr/features/template-builder) : en-têtes médias, boutons, offres à durée limitée, carrousels, OTP et Flows
- [Automatisations](/fr/features/automations) : un éditeur visuel de parcours avec des modèles prêts à l’emploi
- [Agents IA](/fr/features/ai-agents) : un profil IA par numéro, transfert à un humain, recueil de prospects
- [Statistiques et rapports](/fr/features/analytics-and-reports) : résultats de campagne, prévu vs réel, exports
- [API et webhooks](/fr/features/api-and-webhooks) : clés API à périmètre limité et webhooks signés

Aujourd’hui, vous connectez votre propre application Meta (App ID et jeton d’utilisateur système) en suivant des étapes guidées ; l’Embedded Signup en un clic arrive bientôt. Les frais Meta sont distincts du prix de l’offre et affichés avant l’envoi. Les données sont hébergées chez AWS en Europe, au sein de l’UE ; voir la page [sécurité](/fr/security) pour les détails.

Comparez les offres sur la [page tarifs](/fr/pricing), démarrez un essai de 14 jours sans carte bancaire, ou [demandez une démo](/fr/demo).

---
title: "Sous-traitants ultérieurs"
description: "Sous-traitants ultérieurs de Messora : hébergement, e-mail, IA et paiement, avec leur localisation et la procédure de notification des changements de la liste."
updated: 2026-12-25
version: "1.6"
---

Cette page répertorie les prestataires de services tiers qui traitent des données à caractère personnel lorsque {{unvan}} (« **{{marka}}** ») fournit le Service. La liste est publiée au titre de l’article 8 de l’[Accord de traitement des données](/fr/legal/dpa).

La présente version française est fournie pour des raisons de commodité ; en cas de divergence, la version turque prévaut.

**Dernière mise à jour :** 25 décembre 2026

## 1. Infrastructure du Service

| Sous-traitant ultérieur | Localisation | Service | Données traitées | Quand |
|---|---|---|---|---|
| Amazon Web Services EMEA SARL | Union européenne (AWS Europe) | Hébergement, stockage des données et des fichiers, sauvegardes chiffrées | Toutes les données traitées dans le Service | Toujours |
| Resend, Inc. | États-Unis d’Amérique | E-mails transactionnels : vérification de l’e-mail, réinitialisation du mot de passe, notifications, réponses aux formulaires | Nom et adresse e-mail du destinataire, contenu de l’e-mail | Toujours |

## 2. Fournisseurs d’intelligence artificielle

Les fournisseurs suivants n’interviennent **que lorsque le Client active les fonctionnalités d’intelligence artificielle**, et uniquement lorsque cette fonctionnalité est utilisée. Avec {{marka}} AI, {{marka}} détermine le fournisseur parmi ceux de cette liste ; DeepSeek n’est pas utilisé pour {{marka}} AI. Le contenu de la conversation nécessaire pour générer une réponse, les instructions de l’agent IA du Client et, si le Client utilise la base de connaissances IA, les passages de son contenu en rapport avec la question sont envoyés au fournisseur. Les conversations ne sont pas utilisées pour l’entraînement de modèles.

| Sous-traitant ultérieur | Localisation | Service | Remarque |
|---|---|---|---|
| OpenAI, L.L.C. | États-Unis d’Amérique | Réponses IA et extraction d’informations | Les requêtes sont envoyées avec `store: false` |
| Anthropic, PBC | États-Unis d’Amérique | Réponses IA et extraction d’informations | Selon les conditions commerciales, les données de l’API ne sont pas utilisées pour l’entraînement |
| Google LLC — Gemini API | États-Unis d’Amérique | Réponses IA et extraction d’informations | Une clé d’un projet dont la facturation est activée (projet payant) doit être utilisée |
| DeepSeek | Éventuellement la République populaire de Chine | Réponses IA et extraction d’informations | Uniquement si le Client connecte sa propre clé DeepSeek. Ses serveurs peuvent se trouver en Chine ; avant de l’utiliser pour des réponses contenant des données à caractère personnel, évaluez les conditions du fournisseur et les conditions applicables aux transferts internationaux. |

Dans l’Offre Enterprise, si le Client utilise sa propre clé de fournisseur, il choisit le fournisseur ; la relation contractuelle avec le fournisseur s’établit entre le Client et le fournisseur, et celui-ci n’est pas considéré comme un sous-traitant ultérieur de {{marka}}.

## 3. Paiement

| Sous-traitant ultérieur | Localisation | Service | Quand |
|---|---|---|---|
| PayTR Ödeme ve Elektronik Para Kuruluşu A.Ş. | Turquie | Opérations de paiement par carte et de remboursement | Une fois le paiement par carte mis en place |

PayTR peut également agir en tant que responsable du traitement pour ses propres obligations au titre de la législation sur les services de paiement.

## 4. Parties intervenant sur la base du propre contrat du Client

| Partie | Localisation | Service | Remarque |
|---|---|---|---|
| Meta Platforms Ireland Ltd. / WhatsApp | Irlande, États-Unis d’Amérique et autres pays où se trouvent les centres de données de Meta | Acheminement des messages par l’API WhatsApp Business Cloud | Dans le cadre du propre compte WhatsApp Business connecté par le Client et de son contrat avec Meta. Meta n’est pas un sous-traitant ultérieur auquel {{marka}} fait appel ; elle est mentionnée par souci de transparence. |

## 5. Uniquement pour les visiteurs du site web

| Prestataire | Localisation | Service | Quand |
|---|---|---|---|
| Amazon Web Services EMEA SARL (Amazon CloudFront) | Europe et Amérique du Nord ; les fichiers sont transmis depuis des serveurs proches du visiteur | Diffusion du film de présentation et de son image sur la page d’accueil de {{web}} | À l’ouverture de la page d’accueil. N’utilise pas de cookies. N’est pas utilisé dans le panneau ni pour les Données Client. |
| Google LLC — Google Analytics, Google Ads, Google Tag Manager | États-Unis d’Amérique | Mesure de l’utilisation et des conversions publicitaires sur le site web {{web}} (formulaire, inscription, premier paiement) | Uniquement pour les visiteurs qui consentent aux cookies. N’est pas utilisé dans le panneau ni pour les Données Client. Détails : [Politique relative aux cookies](/fr/legal/cookie-policy) |

## 6. Transferts internationaux

Les transferts vers des sous-traitants ultérieurs situés à l’étranger sont effectués, au titre de l’article 9 de la loi n° 6698 relative à la protection des données à caractère personnel (KVKK), au moyen des contrats types annoncés par le Conseil de protection des données à caractère personnel (Kurul) et, lorsque le RGPD s’applique, au moyen des clauses contractuelles types de la Commission européenne. Les détails figurent à l’article 10 de l’[Accord de traitement des données](/fr/legal/dpa).

## 7. Notification des changements

- Au moins **30 jours** avant d’ajouter un nouveau sous-traitant ultérieur ou de remplacer un sous-traitant ultérieur existant, nous informons nos Clients à l’adresse e-mail du Propriétaire (Owner) ou par notification dans le panneau et nous mettons cette page à jour.
- Le Client peut s’y opposer par écrit à {{kvkkEposta}} dans les 30 jours suivant la notification pour des motifs raisonnables liés à la protection des données. Les conséquences d’une opposition sont prévues au point 8.3 de l’[Accord de traitement des données](/fr/legal/dpa).
- Aucune notification préalable n’est faite pour le retrait d’un sous-traitant ultérieur ou la réduction de l’étendue des données traitées par un sous-traitant ultérieur existant ; cette page est mise à jour.

Pour toute question : {{kvkkEposta}}

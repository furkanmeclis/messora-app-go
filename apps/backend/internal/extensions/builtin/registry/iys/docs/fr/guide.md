# İYS

## Ce que fait l'extension

İYS (İleti Yönetim Sistemi) est le registre turc des consentements aux messages électroniques commerciaux. Cette extension vérifie vos messages marketing vers des numéros turcs auprès d'İYS via l'intégrateur İYS avec lequel vous travaillez déjà, déclare les désinscriptions WhatsApp à İYS, vérifie vos modèles marketing et exporte vos preuves de consentement.

## Ce qui est vérifié et quand

- Uniquement les **modèles marketing** envoyés à des **numéros turcs (+90)**. Les modèles utilitaires et d'authentification, les réponses dans la fenêtre de service client, les numéros d'autres pays et les contacts sans numéro ne sont pas vérifiés.
- Avant l'envoi d'une campagne et avant la mise en file d'un modèle marketing, Messora demande à votre intégrateur le statut İYS de chaque numéro (au plus une fois par jour et par numéro) :
  - **RET** (refusé dans İYS) : le message n'est pas envoyé.
  - **Aucun enregistrement** : le message est envoyé et compté comme avertissement.
  - **ONAY** : le message est envoyé. Un accord İYS n'est qu'une indication ; ce n'est pas un consentement WhatsApp.
  - **İYS injoignable** : rien n'est envoyé à ce numéro ; une campagne se met en pause et peut reprendre.

## Choisir votre intégrateur

Après l'installation, ouvrez **Paramètres › İYS** et choisissez votre intégrateur :

- **İleti Merkezi** : dans le panneau İleti Merkezi, activez *Paramètres › Sécurité › Autorisations d'accès › Autoriser l'accès API*, puis copiez la clé API et le hash depuis *Paramètres › Sécurité › Accès API*. Saisissez-les avec votre code de marque İYS. Si vous limitez l'accès API à des adresses IP fixes, autorisez aussi celles de Messora.
- **NetGSM** : saisissez votre code utilisateur NetGSM, votre mot de passe et votre code de marque İYS. Pour recevoir les changements İYS de NetGSM, donnez à NetGSM l'adresse de webhook affichée sur la page des paramètres.
- **Accès direct à İYS** (avancé) : pour les marques ayant leur propre contrat d'API İYS. Saisissez l'utilisateur API İYS, le mot de passe, le code İYS et le code de marque.

Appuyez ensuite sur **Tester la connexion**. Les vérifications commencent seulement après un test réussi.

## Identité de l'expéditeur et modèles

Saisissez votre raison sociale et votre numéro MERSİS (ou, pour un entrepreneur individuel, votre nom et votre numéro d'identité). Messora cherche dans vos modèles marketing la raison sociale, le numéro MERSİS, des coordonnées et une ligne de désinscription, et liste ce qui manque. Ce sont des avertissements ; rien n'est bloqué.

## Déclarer les désinscriptions à İYS

Quand un contact turc se désinscrit sur WhatsApp, Messora peut déclarer le numéro à İYS comme refus (MESAJ RET) sous trois jours ouvrés :

- **Automatique** : déclaré immédiatement.
- **Après validation** : un membre valide chaque déclaration ; Messora vous le rappelle un jour ouvré avant l'échéance.
- **Désactivé** : rien n'est déclaré ; vous êtes quand même averti de chaque désinscription.

Les expressions de désinscription sont vos listes de mots-clés de consentement (Paramètres › Consentement). La page des paramètres ajoute les expressions turques suggérées (par exemple « istemiyorum », « beni silin », « RET ») en un clic.

## L'exigence de la plateforme

Messora peut exiger l'extension İYS pour les modèles marketing vers des numéros turcs. Sans l'extension, les modèles marketing ne partent alors qu'aux contacts dont le consentement marketing est enregistré dans Messora. Seule l'équipe Messora peut accorder des exceptions.

## Ce que Messora ne fait pas

Messora n'obtient pas le consentement à votre place, n'enregistre pas de consentement WhatsApp dans İYS (İYS n'a pas de canal WhatsApp) et ne rend pas vos envois licites à lui seul. Votre entreprise reste responsable du consentement et du contenu de ses messages.

## Retirer l'extension

La retirer ne supprime aucune donnée : vos paramètres, identifiants chiffrés, statuts İYS et déclarations restent, et une réinstallation rétablit tout. Supprimez les identifiants dans la page des paramètres si vous voulez qu'ils disparaissent.

## Vos données

Le Market affiche sa déclaration de confidentialité en entier : ce qui quitte Messora, où cela va, ce que Messora conserve et combien de temps, et ce qu'il ne fait jamais.

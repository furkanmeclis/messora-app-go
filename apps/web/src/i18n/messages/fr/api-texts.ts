import type { ApiTexts } from '../../api-texts.ts';

/** The API's English texts in French (see ../../api-texts.ts). */
const apiTexts: ApiTexts = {
    validation: {
        'The file is protected by a password':
            'Le fichier est protégé par un mot de passe.',
        'The file is damaged': 'Le fichier est endommagé.',
        'The file is empty': 'Le fichier est vide.',
        'The file is larger than %d MB': 'Le fichier dépasse {1} Mo.',
        'Ora reads JPEG, PNG and WebP pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files':
            'Ora lit les images JPEG, PNG et WebP, ainsi que les fichiers PDF, Word (.docx), Excel (.xlsx), CSV et texte.',
        'A message carries at most %d files':
            'Un message contient au maximum {1} fichiers.',
        'This file is not there any more: add it again':
            'Ce fichier n’est plus là. Ajoutez-le à nouveau.',
        'Trying again is automatic (auto), at a chosen time (at) or off.':
            'Le nouvel essai est automatique (auto), à une heure choisie (at) ou désactivé (off).',
        'Choose one or two more tries.':
            'Choisissez un ou deux essais de plus.',
        'Choose the date and time of the next try; only a chosen time (at) has one.':
            'Choisissez la date et l’heure du prochain essai ; seule une heure choisie (at) en a une.',
        'There is no last date when nobody is tried again.':
            'Il n’y a pas de date limite quand personne n’est réessayé.',
        'The next try is at least 24 hours after Meta put the message off; choose a later time.':
            'Le prochain essai a lieu au plus tôt 24 heures après le report par Meta ; choisissez une heure plus tardive.',
        'The next try is at most 30 days away.':
            'Le prochain essai a lieu dans 30 jours au plus tard.',
        'The last date is after the next try.':
            'La date limite doit être postérieure au prochain essai.',
        'The last date is at most 31 days away.':
            'La date limite est dans 31 jours au plus tard.',
        'A phrase needs at least 3 letters or digits.':
            'Une formule doit contenir au moins 3 lettres ou chiffres.',
        'Use off, label or apply.': 'Utilisez off, label ou apply.',
        'Use 0 to %d seconds.': 'Indiquez de 0 à {1} secondes.',
        'Use at least the minimum and at most %d seconds.':
            'Au moins la valeur minimale et au plus {1} secondes.',
        'At most %d phrases of your own.': 'Au plus {1} formules personnelles.',
        'Turn on at least one signal, or turn the recognition off.':
            'Activez au moins un indice ou désactivez la détection.',
        'Use at least 1 and at most the number of signals that are on.':
            'Au moins 1 et au plus le nombre d’indices activés.',
        'Choose at least one effect, or only label the messages.':
            'Choisissez au moins un effet ou marquez seulement les messages.',
        'Use 1 to %d messages a month.':
            'Indiquez de 1 à {1} messages par mois.',
        'This step cannot be carried out here: the flow does not reach it, or it cannot run with this contact and data.':
            'Cette étape ne peut pas être exécutée ici : le flux ne l’atteint pas, ou elle ne peut pas fonctionner avec ce contact et ces données.',
        'This number belongs to one of your contacts: choose the contact instead.':
            'Ce numéro appartient à l’un de vos contacts : choisissez plutôt ce contact.',
        'Enter a phone number for the sample contact.':
            'Saisissez un numéro de téléphone pour le contact d’exemple.',
        'A campaign has at most 20 labels.':
            'Une campagne a au plus 20 libellés.',
        'Unknown label.': 'Ce libellé n’existe plus.',
        'Choose 1 to 500 campaigns.': 'Choisissez de 1 à 500 campagnes.',
        'Choose a contact or sample data, not both.':
            'Choisissez un contact ou des données d’exemple, pas les deux.',
        'Name a campaign, or a template and its language.':
            'Indiquez une campagne, ou un modèle et sa langue.',
        'Nobody to take the sample from has a value for {{%s}}: choose another sample or add a fallback.':
            'Aucune personne pouvant servir d’exemple n’a de valeur pour {{{1}}} : choisissez un autre exemple ou ajoutez une valeur de remplacement.',
        'The text has an unknown placeholder. Choose one from the Insert menu, such as {{first_name}}.':
            'Le texte contient un champ inconnu. Choisissez-en un dans le menu « Insérer », par exemple {{first_name}}.',
        'Only {{contact.name}} and {{agent.name}} can be used as placeholders.':
            'Seuls {{contact.name}} et {{agent.name}} peuvent servir de champs à remplir.',
        'Set the working hours: at least one day, each opening ending after it starts.':
            'Définissez les heures d’ouverture : au moins un jour, chaque fin après son début.',
        'Choose İleti Merkezi, NetGSM or direct İYS access':
            'Choisissez İleti Merkezi, NetGSM ou l’accès direct à l’İYS',
        "Use the İYS code's digits": 'Saisissez les chiffres du code İYS',
        "Use the brand code's digits":
            'Saisissez les chiffres du code de marque',
        'A MERSİS number has 16 digits':
            'Un numéro MERSİS comporte 16 chiffres',
        "Enter the company's trade name":
            'Saisissez la raison sociale de l’entreprise',
        'Use at most 200 characters': 'Utilisez 200 caractères au maximum',
        'Use at most 120 characters': 'Utilisez 120 caractères au maximum',
        "Enter the sole trader's name":
            'Saisissez le nom de l’entrepreneur individuel',
        "Enter the sole trader's identity number":
            'Saisissez le numéro d’identité de l’entrepreneur individuel',
        'Enter a valid 11-digit identity number':
            'Saisissez un numéro d’identité valide à 11 chiffres',
        'Choose at most 20 people': 'Choisissez 20 personnes au maximum',
        'Choose active members of the workspace':
            'Choisissez des membres actifs de l’espace de travail',
        'Not a field of this provider':
            'Ce n’est pas un champ de ce fournisseur',
        'Choose install, consented_only or dismissed':
            'Choisissez install, consented_only ou dismissed',
        'Say why the report is not sent':
            'Indiquez pourquoi la déclaration n’est pas envoyée',
        'Say why (1–500 characters)': 'Indiquez la raison (1 à 500 caractères)',
        'Use a date (YYYY-MM-DD)': 'Saisissez une date (AAAA-MM-JJ)',
        'The end is before the start': 'La fin est antérieure au début',
        'Export at most 366 days at a time':
            'Exportez 366 jours au maximum à la fois',
        'Confirm that your customers were informed and that you have a legal basis for handing over your contacts and chats.':
            'Confirmez que vos clients ont été informés et que vous disposez d’une base légale pour transférer vos contacts et vos discussions.',
        'Rollout is all or workspaces.': 'La portée est all ou workspaces.',
        'At most 1000 workspaces.': 'Au plus 1000 espaces de travail.',
        'A workspace does not exist.': 'Un espace de travail n’existe pas.',
        'Name is required.': 'Le nom est obligatoire.',
        'Name is limited to 200 characters.':
            'Le nom ne peut pas dépasser 200 caractères.',
        'Name is at most 120 characters.':
            'Le nom ne peut pas dépasser 120 caractères.',
        'Name is 1–120 characters.':
            'Le nom doit comporter entre 1 et 120 caractères.',
        'Too long.': 'Trop long.',
        'Nothing to change': 'Aucune modification.',
        'Text is required.': 'Le texte est obligatoire.',
        'A title and a text are required':
            'Un titre et un texte sont obligatoires.',
        'A title is required': 'Un titre est obligatoire.',
        'A text is required': 'Un texte est obligatoire.',
        'At most 1024 characters.': '1024 caractères maximum.',
        'At most 500 characters': '500 caractères maximum.',
        'At most 200 characters': '200 caractères maximum.',
        'At most 2000 characters': '2000 caractères maximum.',
        'At most 4000 characters': '4000 caractères maximum.',
        'Use HH:MM': 'Utilisez le format HH:MM.',
        'Use HH:MM.': 'Utilisez le format HH:MM.',
        'Use HH:MM (00:00–23:59).': 'Utilisez le format HH:MM (00:00–23:59).',
        'Unknown time zone': 'Fuseau horaire inconnu.',
        'Unknown time zone.': 'Fuseau horaire inconnu.',
        'Invalid cursor': 'La liste a changé. Actualisez la page.',
        'Invalid cursor.': 'La liste a changé. Actualisez la page.',
        'Invalid filter.': 'Filtre non valide.',
        'Search is limited to 100 characters.':
            'La recherche ne peut pas dépasser 100 caractères.',
        'Enter your name': 'Saisissez votre nom.',
        'Enter a name.': 'Saisissez un nom.',
        'Enter a valid phone number.':
            'Saisissez un numéro de téléphone valide.',
        'Enter a valid e-mail address': 'Saisissez une adresse e-mail valide.',
        'This is already your e-mail address':
            'C’est déjà votre adresse e-mail.',
        'Enter your password': 'Saisissez votre mot de passe.',
        'Current password is incorrect':
            'Le mot de passe actuel est incorrect.',
        'Use at least 12 characters': 'Utilisez au moins 12 caractères.',
        'Use at most 256 characters': 'Utilisez 256 caractères maximum.',
        'This password is too common': 'Ce mot de passe est trop courant.',
        'Do not use your e-mail address in your password':
            'N’utilisez pas votre adresse e-mail dans votre mot de passe.',
        'Use more varied characters': 'Utilisez des caractères plus variés.',
        'Enter the code from your authenticator app':
            'Saisissez le code de votre application d’authentification.',
        'Enter either an authenticator code or a recovery code':
            'Saisissez un code d’authentification ou un code de récupération.',
        'The code is incorrect. Check the time on your phone and try again.':
            'Le code est incorrect. Vérifiez l’heure de votre téléphone et réessayez.',
        'Name the passkey (at most 64 characters)':
            'Nommez la clé d’accès (64 caractères maximum).',
        'The passkey request expired. Try again.':
            'La demande de clé d’accès a expiré. Réessayez.',
        'The passkey could not be verified. Try again.':
            'La clé d’accès n’a pas pu être vérifiée. Réessayez.',
        'The passkey must verify you (PIN, fingerprint or face).':
            'La clé d’accès doit vous identifier (code PIN, empreinte digitale ou visage).',
        'This sign-up link expired. Start again with GitHub, Google or Apple.':
            'Ce lien d’inscription a expiré. Recommencez avec GitHub, Google ou Apple.',
        'Use 3–30 lowercase letters, digits or single hyphens inside':
            'Utilisez 3 à 30 lettres minuscules, chiffres ou tirets simples à l’intérieur.',
        'The file is empty.': 'Le fichier est vide.',
        'The file is larger than %d MB.': 'Le fichier dépasse {1} Mo.',
        'This file type is limited to %d MB.':
            'Ce type de fichier est limité à {1} Mo.',
        'WhatsApp does not accept this file type.':
            'WhatsApp n’accepte pas ce type de fichier.',
        'The upload could not be read.':
            'Le fichier envoyé n’a pas pu être lu.',
        'The media library is not available.':
            'La médiathèque n’est pas disponible.',
        'A file name is required.': 'Un nom de fichier est obligatoire.',
        'The logo must be a PNG, JPEG, WebP or SVG image.':
            'Le logo doit être une image PNG, JPEG, WebP ou SVG.',
        'Web pages and SVG files cannot be stored in the library.':
            'Les pages web et les fichiers SVG ne peuvent pas être stockés dans la médiathèque.',
        'This file is not a JPEG, PNG, WebP or GIF image.':
            'Ce fichier n’est pas une image JPEG, PNG, WebP ou GIF.',
        'The library keeps images, videos, audio and documents (PDF, Office, text).':
            'La médiathèque accepte les images, vidéos, fichiers audio et documents (PDF, Office, texte).',
        'Library files are limited to 100 MB.':
            'Les fichiers de la médiathèque sont limités à 100 Mo.',
        'This kind of media cannot come from the library.':
            'Ce type de média ne peut pas provenir de la médiathèque.',
        '%q is %.1f MB; WhatsApp accepts %s.':
            '« {1} » fait {2} Mo ; WhatsApp accepte {3}.',
        '%q is larger than %d pixels on an edge, which WhatsApp refuses.':
            '« {1} » dépasse {2} pixels sur un côté, ce que WhatsApp refuse.',
        '%q is a GIF: WhatsApp does not take GIF images (an animated one would show a single still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            '« {1} » est un GIF : WhatsApp n’accepte pas les images GIF (un GIF animé n’afficherait qu’une image fixe). Envoyez-le en vidéo MP4 ou enregistrez-le en JPEG ou PNG.',
        '%q could not be read as an image when it was uploaded, so it cannot be prepared for WhatsApp.':
            '« {1} » n’a pas pu être lu comme image lors de l’envoi ; il ne peut donc pas être préparé pour WhatsApp.',
        '%q is %d×%d pixels; images of up to %d megapixels are prepared for WhatsApp.':
            '« {1} » fait {2}×{3} pixels ; les images jusqu’à {4} mégapixels sont préparées pour WhatsApp.',
        'Animated GIFs cannot be sent as WhatsApp images (WhatsApp would show one still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Les GIF animés ne peuvent pas être envoyés comme images WhatsApp (WhatsApp n’afficherait qu’une image fixe). Envoyez-le en vidéo MP4 ou enregistrez-le en JPEG ou PNG.',
        'GIF images cannot be sent as WhatsApp images. Save it as a JPEG or PNG.':
            'Les images GIF ne peuvent pas être envoyées comme images WhatsApp. Enregistrez-la en JPEG ou PNG.',
        'Animated WebP images cannot be sent as WhatsApp images. Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Les images WebP animées ne peuvent pas être envoyées comme images WhatsApp. Envoyez-la en vidéo MP4 ou enregistrez-la en JPEG ou PNG.',
        'This file is not a JPEG, PNG or WebP image.':
            'Ce fichier n’est pas une image JPEG, PNG ou WebP.',
        'The image could not be read.': 'L’image n’a pas pu être lue.',
        'The image is %d×%d pixels; images of up to %d megapixels are converted for WhatsApp.':
            'L’image fait {1}×{2} pixels ; les images jusqu’à {3} mégapixels sont converties pour WhatsApp.',
        'The image is larger than 100 MB.': 'L’image dépasse 100 Mo.',
        'The image could not be made small enough for WhatsApp.':
            'L’image n’a pas pu être assez réduite pour WhatsApp.',
        'Template examples are images, videos or documents.':
            'Les exemples de modèle sont des images, des vidéos ou des documents.',
        'A name of 1 to 240 characters is required.':
            'Un nom de 1 à 240 caractères est obligatoire.',
        'A folder name is at most 120 characters.':
            'Un nom de dossier ne peut pas dépasser 120 caractères.',
        'A tag is at most 40 characters.':
            'Un tag ne peut pas dépasser 40 caractères.',
        'At most 20 tags.': '20 tags maximum.',
        'This library file does not exist or is not shared with you.':
            'Ce fichier de la médiathèque n’existe pas ou n’est pas partagé avec vous.',
        'Unknown segment.': 'Segment introuvable.',
        'Unknown group.': 'Groupe introuvable.',
        'Unknown tag.': 'Tag introuvable.',
        'Choose a tag.': 'Choisissez un tag.',
        'Choose a group.': 'Choisissez un groupe.',
        'Note is empty.': 'La note est vide.',
        'Note is limited to 500 characters.':
            'La note ne peut pas dépasser 500 caractères.',
        'E-mail address is not valid.': 'L’adresse e-mail n’est pas valide.',
        'Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.':
            'Saisissez un numéro de téléphone valide : comme vous le composez dans votre pays, ou avec l’indicatif, p. ex. +905551112233.',
        'A tag cannot be merged with itself.':
            'Une étiquette ne peut pas être fusionnée avec elle-même.',
        'A contact cannot be merged with itself.':
            'Un contact ne peut pas être fusionné avec lui-même.',
        'At most 50 extra attributes.': '50 attributs supplémentaires maximum.',
        'Attribute names are 1–60 characters, values up to 1000.':
            'Les noms d’attribut comportent 1 à 60 caractères, les valeurs 1000 au maximum.',
        'At most 50 tags per contact.': '50 tags maximum par contact.',
        'Tags are 1–60 characters.': 'Les tags comportent 1 à 60 caractères.',
        'The contact type is at most 60 characters.':
            'Le type de contact ne peut pas dépasser 60 caractères.',
        'Upload a CSV (.csv) or Excel (.xlsx) file.':
            'Importez un fichier CSV (.csv) ou Excel (.xlsx).',
        'Could not read a header row from the file.':
            'Impossible de lire la ligne d’en-tête du fichier.',
        'The file has more than %d columns.':
            'Le fichier contient plus de {1} colonnes.',
        'The file is not UTF-8 encoded; save it as "CSV UTF-8".':
            'Le fichier n’est pas encodé en UTF-8 ; enregistrez-le au format « CSV UTF-8 ».',
        'Every column needs a unique, non-empty header.':
            'Chaque colonne doit avoir un en-tête unique et non vide.',
        'The file is not valid CSV near row %d.':
            'Le fichier n’est pas un CSV valide vers la ligne {1}.',
        'The file has a header but no rows.':
            'Le fichier contient un en-tête mais aucune ligne.',
        'Choose the column that holds phone numbers.':
            'Choisissez la colonne qui contient les numéros de téléphone.',
        'Column %q is not in the file.':
            'La colonne « {1} » ne figure pas dans le fichier.',
        'A bulk action is limited to %d contacts. Narrow the selection.':
            'Une action groupée est limitée à {1} contacts. Réduisez la sélection.',
        'The file is not a readable Excel workbook (.xlsx).':
            'Le fichier n’est pas un classeur Excel lisible (.xlsx).',
        'The workbook has no worksheets.':
            'Le classeur ne contient aucune feuille.',
        'The first worksheet could not be read.':
            'La première feuille n’a pas pu être lue.',
        'Reason is limited to 500 characters.':
            'Le motif ne peut pas dépasser 500 caractères.',
        '%q is also a stop word.': '« {1} » est aussi un mot d’arrêt.',
        'At most %d entries.': '{1} entrées maximum.',
        'Entries are 1–%d characters and contain a letter or digit.':
            'Les entrées comportent 1 à {1} caractères et contiennent une lettre ou un chiffre.',
        'Messages are limited to %d characters.':
            'Les messages sont limités à {1} caractères.',
        'Write the confirmation message or turn confirmations off.':
            'Rédigez le message de confirmation ou désactivez les confirmations.',
        'Text is limited to 4096 characters.':
            'Le texte est limité à 4096 caractères.',
        'Captions are limited to 1024 characters.':
            'Les légendes sont limitées à 1024 caractères.',
        'Audio and stickers cannot have a caption.':
            'Les fichiers audio et les stickers ne peuvent pas avoir de légende.',
        'Choose an active user who can read conversations.':
            'Choisissez un utilisateur actif qui peut lire les conversations.',
        'A note has 1 to 4000 characters.':
            'Une note comporte 1 à 4000 caractères.',
        "This template is not available on the conversation's WhatsApp account.":
            'Ce modèle n’est pas disponible sur le compte WhatsApp de la conversation.',
        '{{%s}} is empty for this contact; type a value or add a fallback.':
            '{{{1}}} est vide pour ce contact ; saisissez une valeur ou ajoutez une valeur de repli.',
        'This message is not in the conversation.':
            'Ce message ne fait pas partie de la conversation.',
        'This message has not reached WhatsApp yet; react once it is sent.':
            'Ce message n’a pas encore atteint WhatsApp ; réagissez une fois qu’il est envoyé.',
        "No template with this name and language on the sender's account; sync templates first.":
            'Aucun modèle avec ce nom et cette langue sur le compte de l’expéditeur ; synchronisez d’abord les modèles.',
        'The template parameters are malformed.':
            'Les paramètres du modèle sont mal formés.',
        'Template name and language are required.':
            'Le nom et la langue du modèle sont obligatoires.',
        'Audience is required.': 'L’audience est obligatoire.',
        'Invalid audience.': 'Audience non valide.',
        'Choose at least one contact.': 'Choisissez au moins un contact.',
        'A contact list audience has at most %d contacts.':
            'Une audience de type liste de contacts comporte {1} contacts maximum.',
        'A follow-up campaign takes at most %d contacts; narrow the selection.':
            'Une campagne de relance accepte {1} contacts maximum ; réduisez la sélection.',
        'The selection has no contacts.':
            'La sélection ne contient aucun contact.',
        'Choose the tag or group.': 'Choisissez le tag ou le groupe.',
        'Choose the earlier campaign.': 'Choisissez la campagne précédente.',
        'Choose at least one reason the customers were not reached.':
            'Choisissez au moins une raison pour laquelle les clients n’ont pas été joints.',
        'Unknown campaign.': 'Campagne introuvable.',
        'Unknown phone number.': 'Numéro de téléphone introuvable.',
        "The campaign's phone number no longer exists.":
            'Le numéro de téléphone de la campagne n’existe plus.',
        "The template does not exist on the sender's account; sync templates first.":
            'Le modèle n’existe pas sur le compte de l’expéditeur ; synchronisez d’abord les modèles.',
        'The template is %s; only approved templates can be sent.':
            'Le modèle est {1} ; seuls les modèles approuvés peuvent être envoyés.',
        'The template needs a value for {{%s}}.':
            'Le modèle nécessite une valeur pour {{{1}}}.',
        'This template has no media header; remove the header media.':
            'Ce modèle n’a pas d’en-tête média ; retirez le média d’en-tête.',
        'This template has a location header: give the latitude and longitude.':
            'Ce modèle a un en-tête de localisation : indiquez la latitude et la longitude.',
        'Latitude is a number between -90 and 90.':
            'La latitude est un nombre compris entre -90 et 90.',
        'Longitude is a number between -180 and 180.':
            'La longitude est un nombre compris entre -180 et 180.',
        'This authentication template needs the one-time code.':
            'Ce modèle d’authentification nécessite le code à usage unique.',
        'The code is at most %d characters.':
            'Le code comporte {1} caractères maximum.',
        'This template has a copy code button: give the code.':
            'Ce modèle a un bouton de copie de code : indiquez le code.',
        'A limited-time offer needs the time the offer ends.':
            'Une offre à durée limitée nécessite l’heure de fin de l’offre.',
        'This carousel has %d cards: fill each of them.':
            'Ce carrousel comporte {1} cartes : remplissez-les toutes.',
        'Media links must use https.':
            'Les liens vers les médias doivent utiliser https.',
        'Unknown offer.': 'Offre introuvable.',
        'The offer %q has ended; choose a running or upcoming offer.':
            'L’offre « {1} » est terminée ; choisissez une offre en cours ou à venir.',
        'The campaign is %s; only finished campaigns (completed, cancelled or failed) can be targeted again.':
            'Seules les campagnes terminées (achevées, annulées ou en échec) peuvent être reciblées.',
        'The window is 20–10000 sends.':
            'La fenêtre est de 20 à 10 000 envois.',
        'The minimum is between 1 and the window.':
            'Le minimum est compris entre 1 et la fenêtre.',
        'The rate is a percentage above 0.':
            'Le taux est un pourcentage supérieur à 0.',
        'The attribution window is 1–30 days.':
            'La fenêtre d’attribution est de 1 à 30 jours.',
        'The rate cap is between 0 and 1000 messages per second.':
            'La limite de débit est comprise entre 0 et 1000 messages par seconde.',
        'Use a public https:// address.':
            'Utilisez une adresse https:// publique.',
        'Use a full web address (https://…).':
            'Utilisez une adresse web complète (https://…).',
        'The title is required (at most 120 characters).':
            'Le titre est obligatoire (120 caractères maximum).',
        'The description is at most 2000 characters.':
            'La description ne peut pas dépasser 2000 caractères.',
        'The discount is at most 60 characters.':
            'La remise ne peut pas dépasser 60 caractères.',
        'The product is at most 200 characters.':
            'Le produit ne peut pas dépasser 200 caractères.',
        'Give the start and the end of the offer.':
            'Indiquez le début et la fin de l’offre.',
        'The offer must end after it starts.':
            'L’offre doit se terminer après son début.',
        'The offer must end in the future.':
            'L’offre doit se terminer dans le futur.',
        'The coupon code is at most 20 characters.':
            'Le code promo ne peut pas dépasser 20 caractères.',
        'Unknown template.': 'Modèle introuvable.',
        'Limited-time offer templates take coupon codes of at most 15 characters.':
            'Les modèles d’offre à durée limitée acceptent des codes promo de 15 caractères maximum.',
        'A template with this name and language exists already. Choose another name.':
            'Un modèle avec ce nom et cette langue existe déjà. Choisissez un autre nom.',
        'Use lowercase letters, digits and underscores.':
            'Utilisez des lettres minuscules, des chiffres et des tirets bas.',
        'A BODY component is required.': 'Un composant BODY est obligatoire.',
        'The body text is required.': 'Le corps du message est obligatoire.',
        'The body is at most %d characters here.':
            'Le corps du message est limité ici à {1} caractères.',
        'Meta needs a sample value for every variable.':
            'Meta exige un exemple de valeur pour chaque variable.',
        'Meta needs a sample value for {{%s}}.':
            'Meta exige un exemple de valeur pour {{{1}}}.',
        "Meta needs a sample value for the URL's variable.":
            'Meta exige un exemple de valeur pour la variable de l’URL.',
        'Numbered variables must run {{1}}, {{2}}, {{3}} … without gaps.':
            'Les variables numérotées doivent se suivre {{1}}, {{2}}, {{3}} … sans interruption.',
        'A text header needs its text.':
            'Un en-tête texte nécessite son texte.',
        'A text header is at most %d characters.':
            'Un en-tête texte ne peut pas dépasser {1} caractères.',
        'A text header has at most one variable.':
            'Un en-tête texte comporte une variable au maximum.',
        'Meta reviews media headers with a sample file: upload one.':
            'Meta examine les en-têtes média avec un fichier d’exemple : importez-en un.',
        'A footer needs its text (or remove the footer).':
            'Un pied de page nécessite son texte (ou supprimez le pied de page).',
        'The footer is at most %d characters.':
            'Le pied de page ne peut pas dépasser {1} caractères.',
        'The body cannot start or end with a variable: write some text before and after it.':
            'Le texte ne peut ni commencer ni se terminer par une variable : écrivez quelque chose avant et après.',
        'The footer cannot contain variables.':
            'Le pied de page ne peut pas contenir de variables.',
        'Add at least one button (or remove the buttons).':
            'Ajoutez au moins un bouton (ou supprimez les boutons).',
        'A template has at most %d buttons.':
            'Un modèle comporte {1} boutons maximum.',
        'Keep quick reply buttons together: all of them before or after the other buttons.':
            'Regroupez les boutons de réponse rapide : tous avant ou tous après les autres boutons.',
        'The button needs a label.': 'Le bouton nécessite un libellé.',
        'A button label is at most %d characters.':
            'Un libellé de bouton ne peut pas dépasser {1} caractères.',
        'Enter the phone number to call (at most %d characters).':
            'Saisissez le numéro de téléphone à appeler ({1} caractères maximum).',
        'A copy code button needs a sample code.':
            'Un bouton de copie de code nécessite un exemple de code.',
        'Enter the web address (at most %d characters).':
            'Saisissez l’adresse web ({1} caractères maximum).',
        'Enter a full web address starting with https://.':
            'Saisissez une adresse web complète commençant par https://.',
        'A URL has at most one variable, at its very end (e.g. https://shop.example/{{1}}).':
            'Une URL comporte une variable au maximum, tout à la fin (par ex. https://shop.example/{{1}}).',
        'Every card needs an image or video header.':
            'Chaque carte nécessite un en-tête image ou vidéo.',
        'Upload a sample image or video for the card.':
            'Importez un exemple d’image ou de vidéo pour la carte.',
        'All cards use the same header type (all images or all videos).':
            'Toutes les cartes utilisent le même type d’en-tête (toutes des images ou toutes des vidéos).',
        'Card body text goes on every card or on none.':
            'Le texte de carte figure sur toutes les cartes ou sur aucune.',
        'All cards have the same buttons, in the same order.':
            'Toutes les cartes ont les mêmes boutons, dans le même ordre.',
        'Use the Android package name, e.g. com.example.app.':
            'Utilisez le nom de package Android, par ex. com.example.app.',
        'The app signature hash is 11 characters (letters, digits, + / =).':
            'Le hash de signature de l’application comporte 11 caractères (lettres, chiffres, + / =).',
        'App ID must be numeric.': 'L’App ID doit être numérique.',
        'WhatsApp Business Account ID must be numeric.':
            'L’ID du compte WhatsApp Business doit être numérique.',
        'The App secret is required (Meta app → App settings → Basic).':
            'L’App secret est obligatoire (application Meta → App settings → Basic).',
        'Access token looks too short.': 'Le jeton d’accès semble trop court.',
        'The PIN is 6 digits.': 'Le code PIN comporte 6 chiffres.',
        'The rate card was not imported: ':
            'La grille tarifaire n’a pas été importée : ',
        'Finish the setup before enabling: ':
            'Terminez la configuration avant l’activation : ',
        'A step refers to a group that does not exist.':
            'Une étape fait référence à un groupe qui n’existe pas.',
        'The window must end at another time than it starts.':
            'La plage doit se terminer à une autre heure que celle de début.',
        'Quiet hours must end at another time than they start.':
            'Les heures calmes doivent se terminer à une autre heure que celle de début.',
        'Choose at least one day.': 'Choisissez au moins un jour.',
        'Choose at least one event.': 'Choisissez au moins un événement.',
        'Enter a valid URL.': 'Saisissez une URL valide.',
        'This destination is not allowed: ':
            'Cette destination n’est pas autorisée : ',
        'The host name could not be resolved.':
            'Le nom d’hôte n’a pas pu être résolu.',
        'This plan cannot be requested': 'Ce forfait ne peut pas être demandé.',
        'The workspace is on this plan already':
            'L’espace de travail utilise déjà ce forfait.',
        'This plan cannot be chosen.': 'Ce forfait ne peut pas être choisi.',
        'The workspace is on this plan, contact tier and cycle already.':
            'L’espace de travail utilise déjà ce forfait, ce palier de contacts et cette périodicité.',
        'The message balance is retired: every company pays Meta for its messages itself.':
            'Le solde de messages a été supprimé : chaque entreprise paie elle-même ses messages à Meta.',
        "A company's tax number (VKN) has 10 digits.":
            'Le numéro fiscal d’une entreprise (VKN) comporte 10 chiffres.',
        'Enter the tax office.': 'Saisissez le centre des impôts.',
        'Enter a valid 11-digit Turkish identity number (TCKN).':
            'Saisissez un numéro d’identité turc valide à 11 chiffres (TCKN).',
        'Enter the company title or the full name.':
            'Saisissez la raison sociale ou le nom complet.',
        'Enter the invoice address.': 'Saisissez l’adresse de facturation.',
        'Enter the e-mail address invoices go to.':
            'Saisissez l’adresse e-mail à laquelle envoyer les factures.',
        'There is no such code.': 'Ce code n’existe pas.',
        'Write a short subject': 'Rédigez un objet court.',
        'Describe the problem or the question':
            'Décrivez le problème ou la question.',
        'Write a reply': 'Rédigez une réponse.',
        'Choose one of the categories': 'Choisissez l’une des catégories.',
        'Unknown category': 'Catégorie inconnue.',
        'At most %d files per message': '{1} fichiers maximum par message.',
        'An attachment was not found or was sent already; upload it again':
            'Une pièce jointe est introuvable ou a déjà été envoyée ; importez-la à nouveau.',
        'Accept every declaration: ': 'Acceptez chaque déclaration : ',
        'Give a reason (at most 500 characters)':
            'Indiquez un motif (500 caractères maximum).',
        'Grant between 1 and 1,000,000,000 credits':
            'Accordez entre 1 et 1 000 000 000 crédits.',
        'Adjust by a whole number of credits other than 0':
            'Ajustez d’un nombre entier de crédits différent de 0.',
        'Between 1 and 1,000,000,000 credits, or null':
            'Entre 1 et 1 000 000 000 crédits, ou null.',
        'Between 1 and 10,000,000 messages a day, or null':
            'Entre 1 et 10 000 000 messages par jour, ou null.',
        'A whole number of credits from 0 to 1,000,000':
            'Un nombre entier de crédits entre 0 et 1 000 000.',
        'The range is at most %d days':
            'La plage ne peut pas dépasser {1} jours.',
        'from is after to':
            'La date de début est postérieure à la date de fin.',
        'Unknown phone number': 'Numéro de téléphone introuvable.',
        'The plan does not include the partner feature':
            'Le forfait n’inclut pas la fonctionnalité partenaire.',
        'The plan does not include the public API':
            'Le forfait n’inclut pas l’API publique.',
        'The applicant does not own this workspace':
            'Le demandeur n’est pas propriétaire de cet espace de travail.',
        "Choose one of the applicant's workspaces":
            'Choisissez l’un des espaces de travail du demandeur.',
        'Give the applicant a reason': 'Indiquez un motif au demandeur.',
        'Give the company a reason': 'Indiquez un motif à l’entreprise.',
        'An account with this e-mail address already exists. Sign in, or reset your password.':
            'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou réinitialisez votre mot de passe.',
        'This verification link is invalid or was already used.':
            'Ce lien de vérification n’est pas valide ou a déjà été utilisé.',
        'This verification link has expired. Request a new one.':
            'Ce lien de vérification a expiré. Demandez-en un nouveau.',
        "Enter your company's name": 'Saisissez le nom de votre entreprise.',
        'This address is already taken': 'Cette adresse est déjà prise.',
        'This address is reserved':
            'Cette adresse est réservée ; choisissez-en une autre.',
        'Passkeys are not available at this address. Sign in with your password.':
            'Les clés d’accès ne sont pas disponibles à cette adresse. Connectez-vous avec votre mot de passe.',
        "The authenticator's answer could not be read. Try again.":
            'La réponse de l’authentificateur n’a pas pu être lue. Réessayez.',
        'This sign-in method is not available.':
            'Cette méthode de connexion n’est pas disponible.',
        'This sign-in attempt expired or was already used. Start again.':
            'Cette tentative de connexion a expiré ou a déjà été utilisée. Recommencez.',
        'The provider did not confirm the sign-in. Try again.':
            'Le fournisseur n’a pas confirmé la connexion. Réessayez.',
        'Unknown sector.': 'Secteur inconnu.',
        'Choose immediate, hourly or daily.':
            'Choisissez immédiat, toutes les heures ou quotidien.',
        'Write a message of at most %d characters':
            'Rédigez un message de {1} caractères maximum.',
        'The title is at most 200 characters':
            'Le titre ne peut pas dépasser 200 caractères.',
        'The saved segment is no longer valid: ':
            'Le segment enregistré n’est plus valide : ',
        'Unknown contact field %q.': 'Champ de contact inconnu : « {1} ».',
        'definition is empty': 'Aucune règle ; ajoutez au moins une règle.',
        'a group needs at least one rule':
            'Un groupe doit contenir au moins une règle.',
        'must be a string': 'Saisissez une valeur.',
        'must be a whole number of days between 1 and 3650':
            'Saisissez un nombre entier de jours entre 1 et 3650.',
        'must be a date (2026-01-31) or RFC 3339 time': 'Choisissez une date.',
        'Choose contacts either by ids or by filter.':
            'Choisissez les contacts soit un par un, soit par filtre.',
        "Choose exactly one audience: a segment, a group, a tag, all contacts, a previous campaign's unreached customers or a list of contacts.":
            'Choisissez une seule audience : un segment, un groupe, un tag, tous les contacts, les clients non joints d’une campagne précédente ou une liste de contacts.',
        'Window must be between 1 and 10000 (0 = automatic).':
            'La fenêtre doit être comprise entre 1 et 10000 (0 = automatique).',
        'This template has a %s header: add the %s (upload or https link).':
            'L’en-tête de ce modèle contient un {1} : importez le fichier ou saisissez un lien https.',
        "This template's header is a %s, not a %s.":
            'L’en-tête de ce modèle est de type {1}, pas {2}.',
        'Templates with a %s header are not supported.':
            'Les modèles avec un en-tête {1} ne sont pas pris en charge.',
        'Button %d needs the end of its web address.':
            'Le bouton {1} nécessite la fin de son adresse web.',
        'At most 50 buttons can be mapped.':
            '50 boutons maximum peuvent être associés.',
        'Button payloads are 1–256 characters.':
            'Les valeurs de bouton comportent 1 à 256 caractères.',
        'Each button is positive, negative or neutral.':
            'Chaque bouton est positif, négatif ou neutre.',
        'Each quick reply maps to positive, negative or neutral.':
            'Chaque réponse rapide correspond à positif, négatif ou neutre.',
        'Choose the attribute.': 'Choisissez l’attribut.',
        'Choose red, yellow or off.': 'Choisissez rouge, jaune ou désactivé.',
        'Category must be MARKETING, UTILITY or AUTHENTICATION.':
            'La catégorie doit être MARKETING, UTILITY ou AUTHENTICATION.',
        'Language code is required, e.g. en_US.':
            'Le code de langue est obligatoire, par ex. fr ou en_US.',
        'Connect a WhatsApp account first.':
            'Connectez d’abord un compte WhatsApp.',
        'This workspace has several WhatsApp accounts: choose one.':
            'Cet espace de travail possède plusieurs comptes WhatsApp : choisissez-en un.',
        'A template has at most one %s component.':
            'Un modèle comporte un seul composant {1} au maximum.',
        'A template is either a carousel or a limited-time offer, not both.':
            'Un modèle est soit un carrousel, soit une offre à durée limitée, pas les deux.',
        'A limited-time offer needs a URL button (and optionally a copy code button).':
            'Une offre à durée limitée nécessite un bouton URL (et éventuellement un bouton de copie de code).',
        '{{%s}}: named variables use lowercase letters, digits and underscores, e.g. {{first_name}}.':
            '{{{1}}} : les variables nommées utilisent des lettres minuscules, des chiffres et des tirets bas, par ex. {{first_name}}.',
        '{{%s}}: numbered templates use {{1}}, {{2}} …; switch the variable format to named for {{%s}}.':
            '{{{1}}} : dans les modèles numérotés, les variables sont numérotées dans l’ordre ; pour nommer les variables, passez le format des variables à « nommé ».',
        'Give %d sample value(s), one per variable (got %d).':
            'Indiquez un exemple de valeur par variable : {1} requis, {2} saisis.',
        "A limited-time offer's header is an image or a video.":
            'L’en-tête d’une offre à durée limitée est une image ou une vidéo.',
        'Location headers are for utility and marketing templates only.':
            'Les en-têtes de localisation sont réservés aux modèles utilitaires et marketing.',
        'Limited-time offer templates cannot have a footer.':
            'Les modèles d’offre à durée limitée ne peuvent pas avoir de pied de page.',
        'Carousel templates have a message body and cards only, no footer.':
            'Les modèles carrousel comportent uniquement un corps de message et des cartes, sans pied de page.',
        'In a carousel, buttons belong to the cards.':
            'Dans un carrousel, les boutons appartiennent aux cartes.',
        'A limited-time offer has a copy code button and a URL button only.':
            'Une offre à durée limitée comporte uniquement un bouton de copie de code et un bouton URL.',
        'A template has at most %d %s button(s).':
            'Un modèle comporte {1} bouton(s) {2} maximum.',
        'A limited-time offer needs exactly one URL button.':
            'Une offre à durée limitée nécessite exactement un bouton URL.',
        'The call button stays active between 1440 minutes (1 day) and 43200 (30 days).':
            'Le bouton d’appel reste actif entre 1440 minutes (1 jour) et 43200 minutes (30 jours).',
        'One-time password buttons are for AUTHENTICATION templates only.':
            'Les boutons de mot de passe à usage unique sont réservés aux modèles AUTHENTICATION.',
        'The offer needs its short text (e.g. "Expiring offer!").':
            'L’offre nécessite son texte court (par ex. « Offre bientôt terminée ! »).',
        'The offer text is at most %d characters.':
            'Le texte de l’offre ne peut pas dépasser {1} caractères.',
        'A carousel has %d to %d cards.':
            'Un carrousel comporte {1} à {2} cartes.',
        "A card's header is an image or a video.":
            'L’en-tête d’une carte est une image ou une vidéo.',
        'A card has 1 to %d buttons (or none).':
            'Une carte comporte 1 à {1} boutons (ou aucun).',
        'Card buttons are quick reply, URL or phone number buttons.':
            'Les boutons de carte sont des boutons de réponse rapide, URL ou numéro de téléphone.',
        'An authentication template needs its one-time password button.':
            'Un modèle d’authentification nécessite son bouton de mot de passe à usage unique.',
        'The code expires after 1 to 90 minutes.':
            'Le code expire après 1 à 90 minutes.',
        'The autofill label is at most %d characters.':
            'Le libellé de saisie automatique ne peut pas dépasser {1} caractères.',
        'Name 1 to %d Android apps (package name and signature hash).':
            'Indiquez 1 à {1} applications Android (nom de package et hash de signature).',
        "Zero-tap needs Meta's zero-tap terms to be accepted.":
            'Le zero-tap nécessite d’accepter les conditions zero-tap de Meta.',
        'Template examples are JPEG, PNG or WebP images, MP4 videos or PDF documents.':
            'Les exemples de modèle sont des images JPEG, PNG ou WebP, des vidéos MP4 ou des documents PDF.',
        'Add the App ID to this WhatsApp account (Channels → Edit) to create media templates.':
            'Ajoutez l’App ID à ce compte WhatsApp (Canaux → Modifier) pour créer des modèles avec média.',
        'Meta rejected the file: ': 'Meta a refusé le fichier : ',
        'The offer must end in the future (or end it now with status expired).':
            'L’offre doit se terminer dans le futur (ou terminez-la maintenant avec le statut expiré).',
        'Template is %s; only approved templates can be sent.':
            'Le modèle est {1} ; seuls les modèles approuvés peuvent être envoyés.',
        'The customer has not written to this number in the last 24 hours; only approved templates can be sent.':
            'Le client n’a pas écrit à ce numéro au cours des dernières 24 heures ; seuls les modèles approuvés peuvent être envoyés.',
        'Recipient must be a phone number in international format, e.g. +905551112233.':
            'Le destinataire doit être un numéro de téléphone au format international, par ex. +905551112233.',
        'Stickers cannot come from the library.':
            'Les stickers ne peuvent pas provenir de la médiathèque.',
        'The library file of this message was deleted.':
            'Le fichier de la médiathèque de ce message a été supprimé.',
        '%q cannot be sent as WhatsApp %s: WhatsApp accepts %s.':
            '« {1} » ne peut pas être envoyé en tant que {2} WhatsApp : WhatsApp accepte {3}.',
        "Connecting through Messora's Meta app is not available.":
            'La connexion via l’application Meta de Messora n’est pas disponible.',
        "The code from Meta's popup is missing.":
            'Le code de la fenêtre Meta est manquant. Recommencez la connexion.',
        'Phone number ID must be numeric.':
            'L’ID du numéro de téléphone doit être numérique.',
        'Business ID must be numeric.': 'L’ID Business doit être numérique.',
        'Turning the Tech Provider on needs the App ID, the App secret and the Embedded Signup configuration ID.':
            'L’activation du Tech Provider nécessite l’App ID, l’App secret et l’ID de configuration Embedded Signup.',
        'This value looks too short (at least %d characters, no spaces).':
            'Cette valeur semble trop courte (au moins {1} caractères, sans espaces).',
        'This value looks too short (at least 8 characters, no spaces).':
            'Cette valeur semble trop courte (au moins 8 caractères, sans espaces).',
        'Credentials in the URL are not supported; verify requests with the signature instead.':
            'Les identifiants dans l’URL ne sont pas pris en charge ; vérifiez plutôt les requêtes avec la signature.',
        'The URL must not contain a fragment (#…).':
            'L’URL ne doit pas contenir de fragment (#…).',
        'The overlap must be between 0 and %d hours.':
            'Le chevauchement doit être compris entre 0 et {1} heures.',
        'Unknown event type %q.': 'Type d’événement inconnu : « {1} ».',
        'The API key looks wrong (8–500 characters, no spaces).':
            'La clé API semble incorrecte (8 à 500 caractères, sans espaces).',
        'Name is required (at most 120 characters).':
            'Le nom est obligatoire (120 caractères maximum).',
        'A price for this model pattern and date already exists; edit it instead.':
            'Un prix existe déjà pour ce modèle et cette date ; modifiez-le plutôt.',
        'A price for this model pattern and date already exists.':
            'Un prix existe déjà pour ce modèle et cette date.',
        'The system prompt is limited to %d characters.':
            'Le prompt système est limité à {1} caractères.',
        'Model id is too long.': 'L’ID du modèle est trop long.',
        'The confidence threshold is between 0 and 1.':
            'Le seuil de confiance est compris entre 0 et 1.',
        'Intents use lowercase letters, digits and underscores (at most 40).':
            'Les intentions utilisent des lettres minuscules, des chiffres et des tirets bas (40 caractères maximum).',
        'At most 50 critical intents.': '50 intentions critiques maximum.',
        '%q has an unknown type %q.': '« {1} » a un type inconnu : « {2} ».',
        'The name field is text.': 'Le champ nom est de type texte.',
        'Options are limited to 100 characters.':
            'Les options sont limitées à 100 caractères.',
        '%q needs 1–50 options.': '« {1} » nécessite 1 à 50 options.',
        '%q is not a contact field or a custom attribute (attr:<key>).':
            '« {1} » n’est ni un champ de contact ni un attribut personnalisé.',
        '%q is listed twice.': '« {1} » figure deux fois.',
        'Labels are limited to 120 characters.':
            'Les libellés sont limités à 120 caractères.',
        '%q looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); the AI may not ask for it.':
            '« {1} » ressemble à une catégorie particulière de données personnelles ou à un secret (santé, convictions, numéros d’identité, numéros de carte, mots de passe …) ; Ora ne peut pas le demander.',
        'At most 50 fields.': '50 champs maximum.',
        'Texts are limited to 1000 characters.':
            'Les textes sont limités à 1000 caractères.',
        'Write the AI disclosure in at least one language.':
            'Rédigez la mention d’information sur l’IA dans au moins une langue.',
        'Between 1 and 1000 AI replies per conversation and hour.':
            'Entre 1 et 1000 réponses d’Ora par conversation et par heure.',
        'Between 2 and %d messages.': 'Entre 2 et {1} messages.',
        "Messora's own keys cannot be DeepSeek keys.":
            'Les clés de Messora ne peuvent pas être des clés DeepSeek.',
        'Choose active members who can open the AI settings.':
            'Choisissez des membres actifs qui peuvent ouvrir les paramètres Ora.',
        'Messora AI answers; a provider cannot be chosen.':
            'Ora répond ; un fournisseur ne peut pas être choisi.',
        'Messora AI answers; a model cannot be chosen.':
            'Ora répond ; un modèle ne peut pas être choisi.',
        'A DeepSeek key cannot serve Messora AI; choose another key.':
            'Une clé DeepSeek ne peut pas servir Ora ; choisissez une autre clé.',
        'Choose the default model of the provider.':
            'Choisissez le modèle par défaut du fournisseur.',
        'Choose the provider of the default model.':
            'Choisissez le fournisseur du modèle par défaut.',
        "Choose the assistant's model.": 'Choisissez le modèle d’Ora.',
        "Choose the provider of the assistant's model.":
            'Choisissez le fournisseur du modèle d’Ora.',
        'This number already has an AI profile.':
            'Ce numéro a déjà un profil Ora.',
        'Use a model id, or a prefix ending in * (letters, digits and . _ : / @ -).':
            'Utilisez un ID de modèle ou un préfixe se terminant par * (lettres, chiffres et . _ : / @ -).',
        'Currency must be a three-letter ISO code.':
            'La devise doit être un code ISO à trois lettres, par ex. EUR.',
        'Effective date is required.':
            'La date d’entrée en vigueur est obligatoire.',
        'End date must be after the start date.':
            'La date de fin doit être postérieure à la date de début.',
        'AI is turned off for the company: turn it on in Settings → AI, or remove the AI steps.':
            'Ora est désactivée pour l’entreprise : activez-la dans Paramètres → Ora ou supprimez les étapes Ora.',
        'AI is not available on this server.':
            'Ora n’est pas disponible sur ce serveur.',
        'Enter a decimal number above 0, e.g. 0.001.':
            'Saisissez un nombre décimal supérieur à 0, par ex. 0.001.',
        'Use 0 or more': 'Saisissez 0 ou plus.',
        'Use a share above 0 and at most 1':
            'Saisissez une part supérieure à 0 et au plus égale à 1.',
        'Choose one of the AI credit packs.':
            'Choisissez l’un des packs de crédits Ora.',
        'The account credit cannot go below zero.':
            'Le solde créditeur du compte ne peut pas devenir négatif.',
        'Choose monthly or yearly.': 'Choisissez mensuel ou annuel.',
        'Choose company or individual.':
            'Choisissez entreprise ou particulier.',
        'This plan has no contact tiers.':
            'Ce forfait n’a pas de paliers de contacts.',
        "Choose one of the plan's contact tiers.":
            'Choisissez l’un des paliers de contacts du forfait.',
        'Only incoming transfers (an amount above 0) are recorded.':
            'Seuls les virements entrants (montant supérieur à 0) sont enregistrés.',
        'This is not a valid payment reference (check the characters).':
            'Cette référence de paiement n’est pas valide (vérifiez les caractères).',
        'This is not an IBAN.': 'Ce n’est pas un IBAN.',
        'Unknown proforma.': 'Proforma introuvable.',
        'Unknown company.': 'Entreprise introuvable.',
        'Choose the proforma (or the company) the transfer belongs to.':
            'Choisissez la proforma (ou l’entreprise) à laquelle appartient le virement.',
        'The file must be UTF-8 encoded.':
            'Le fichier doit être encodé en UTF-8.',
        'The file has no header row.': 'Le fichier n’a pas de ligne d’en-tête.',
        'The header needs the columns date, amount and description (and optionally sender, sender_iban).':
            'L’en-tête doit contenir les colonnes date, amount et description (et éventuellement sender, sender_iban).',
        'Enter an IP address or a CIDR range, e.g. 193.192.0.0/24.':
            'Saisissez une adresse IP ou une plage CIDR, par ex. 193.192.0.0/24.',
        'Turning card payments on needs the merchant id, key and salt.':
            'L’activation des paiements par carte nécessite l’ID marchand, la clé et le sel.',
        'The end must be after the start.':
            'La fin doit être postérieure au début.',
        'Enter the amount (negative to take away).':
            'Saisissez le montant (négatif pour retirer).',
        'Enter the percentage.': 'Saisissez le pourcentage.',
        'A percentage between 0.01 and 100.':
            'Un pourcentage entre 0,01 et 100.',
        'How many billing periods (1–120)?':
            'Combien de périodes de facturation (1 à 120) ?',
        'How many AI credits?': 'Combien de crédits Ora ?',
        'How many days?': 'Combien de jours ?',
        'How many months?': 'Combien de mois ?',
        'Between 1 and %d days.': 'Entre 1 et {1} jours.',
        'Choose a plan feature.': 'Choisissez une fonctionnalité du forfait.',
        'Choose the kind of code.': 'Choisissez le type de code.',
        '3–40 letters, digits, - or _, starting with a letter or digit.':
            '3 à 40 lettres, chiffres, - ou _, commençant par une lettre ou un chiffre.',
        'The code has %d redemptions already.':
            'Le code a déjà été utilisé {1} fois.',
        '2–12 letters or digits.': '2 à 12 lettres ou chiffres.',
        'Name the batch (2–120 characters).':
            'Nommez le lot (2 à 120 caractères).',
        'Between 1 and 10,000 codes.': 'Entre 1 et 10 000 codes.',
        'Say why (3–500 characters).':
            'Indiquez le motif (3 à 500 caractères).',
        'Say why the credits are granted (3–500 characters).':
            'Indiquez pourquoi les crédits sont accordés (3 à 500 caractères).',
        'The expiry must be in the future.':
            'L’expiration doit être dans le futur.',
        'Enter the official invoice number.':
            'Saisissez le numéro de facture officiel.',
        'The PDF is larger than 5 MB.': 'Le PDF dépasse 5 Mo.',
        'This is not a PDF file.': 'Ce n’est pas un fichier PDF.',
        'Enter the USD → TL rate, e.g. 42.18.':
            'Saisissez le taux USD → TL, par ex. 42.18.',
        'Choose a discount code (percent or fixed), not a bonus code.':
            'Choisissez un code de réduction (pourcentage ou montant fixe), pas un code bonus.',
        'A tier needs 1 to 1000 paying referrals':
            'Un palier nécessite entre 1 et 1000 parrainages payants.',
        'Two tiers for %d referrals': 'Deux paliers pour {1} parrainages.',
        'Tier %d: %s': 'Palier {1} : {2}',
        'At most 20 tiers': '20 paliers maximum.',
        'Between 0 and 90 days': 'Entre 0 et 90 jours.',
        'Between 1 and 90 days': 'Entre 1 et 90 jours.',
        'Between 1 and 30 days': 'Entre 1 et 30 jours.',
        'Between 1 and 365 days': 'Entre 1 et 365 jours.',
        'Between 1 and 1000': 'Entre 1 et 1000.',
        'Name the plan in Turkish and English':
            'Nommez le forfait en turc et en anglais.',
        'Unknown feature: ': 'Fonctionnalité inconnue : ',
        'Unknown feature or value: ': 'Fonctionnalité ou valeur inconnue : ',
        'Unknown limit: ': 'Limite inconnue : ',
        'A limit is a whole number ≥ 0 (0 = no limit): ':
            'Une limite est un nombre entier ≥ 0 (0 = illimité) : ',
        'Unknown plan': 'Forfait introuvable.',
        'This plan is switched off; switch it on first':
            'Ce forfait est désactivé ; activez-le d’abord.',
        "Enter the company's name": 'Saisissez le nom de l’entreprise.',
        'Say why the company is suspended':
            'Indiquez pourquoi l’entreprise est suspendue.',
        'Enter a domain name such as panel.example.com':
            'Saisissez un nom de domaine, par ex. panel.example.com.',
        "Addresses under the platform domain are the companies' own sub-domains":
            'Les adresses sous le domaine de la plateforme sont les sous-domaines propres aux entreprises.',
        "Say why you open the company's panel":
            'Indiquez pourquoi vous ouvrez le panneau de l’entreprise.',
        'The start date is after the end date':
            'La date de début est postérieure à la date de fin.',
        'Choose a range of at most two years':
            'Choisissez une plage de deux ans maximum.',
        'This access token looks wrong (at least 20 characters, no spaces).':
            'Ce jeton d’accès semble incorrect (au moins 20 caractères, sans espaces).',
        'Use a mailto: address or an https:// URL.':
            'Utilisez une adresse mailto: ou une URL https://.',
        'The client ID has no spaces.':
            'Le client ID ne contient pas d’espaces.',
        'A client ID has no spaces.': 'Un ID client ne contient pas d’espaces.',
        'This secret looks too short (at least 8 characters, no spaces).':
            'Ce secret semble trop court (au moins 8 caractères, sans espaces).',
        'This is not an Apple private key. Paste the whole content of the .p8 file.':
            'Ce n’est pas une clé privée Apple. Collez l’intégralité du contenu du fichier .p8.',
        'The team ID has 10 letters and digits.':
            'L’ID d’équipe comporte 10 lettres et chiffres.',
        'The key ID has 10 letters and digits.':
            'L’ID de clé comporte 10 lettres et chiffres.',
        'The bundle ID looks like com.example.app.':
            'Un Bundle ID ressemble à com.example.app.',
        'Turning Apple on needs the Services ID, team ID, key ID and private key.':
            'L’activation d’Apple nécessite le Services ID, l’ID d’équipe, l’ID de clé et la clé privée.',
        'Save the Services ID, team ID, key ID and private key first.':
            'Enregistrez d’abord le Services ID, l’ID d’équipe, l’ID de clé et la clé privée.',
        'Turning a provider on needs its client ID and client secret.':
            'L’activation d’un fournisseur nécessite son client ID et son client secret.',
        'Not a valid e-mail address': 'Adresse e-mail non valide.',
        'Not an e-mail address: ': 'Ce n’est pas une adresse e-mail : ',
        'Listed twice': 'Indiqué deux fois.',
        'Between 1 and 1440 minutes': 'Entre 1 et 1440 minutes.',
        'Use an http(s) address': 'Utilisez une adresse http(s).',
        'Use a host name such as app.example.com':
            'Utilisez un nom d’hôte comme app.example.com.',
        'Must be after starts_at': 'Doit être postérieur à starts_at.',
        'Use a–z, 0–9 and _ (starting with a letter)':
            'Utilisez a–z, 0–9 et _ (en commençant par une lettre).',
        'Category keys must be unique':
            'Les clés de catégorie doivent être uniques.',
        'The Turkish and the English label are required':
            'Les noms turc et anglais sont obligatoires',
        'Between 1 and 8760 hours': 'Entre 1 et 8760 heures.',
        'The resolution target cannot be shorter than the first response target':
            'L’objectif de résolution ne peut pas être plus court que l’objectif de première réponse.',
        'The alert must come before the resolution target':
            'L’alerte doit intervenir avant l’objectif de résolution.',
        'At least one category must be active':
            'Au moins une catégorie doit être active.',
        'Files of 100 KB to 25 MB, 1 to 10 per message':
            'Fichiers de 100 Ko à 25 Mo, 1 à 10 par message.',
        'Not an allowed media type: ': 'Type de média non autorisé : ',
        'Allow at least one type': 'Autorisez au moins un type.',
        'Between 1 MB and 40 MB': 'Entre 1 Mo et 40 Mo.',
        'Letters, digits and . _ + - before the @':
            'Lettres, chiffres et . _ + - avant le @.',
        'Each address once': 'Chaque adresse une seule fois.',
        'Not an active platform admin':
            'Pas un administrateur de plateforme actif.',
        'A ticket cannot be merged into itself':
            'Une demande ne peut pas être fusionnée avec elle-même.',
        'Ticket not found': 'Demande introuvable.',
        'Only tickets of the same company can be merged':
            'Seules les demandes d’une même entreprise peuvent être fusionnées.',
        'This ticket has no company': 'Cette demande n’a pas d’entreprise.',
        'The test e-mail could not be sent: ':
            'L’e-mail de test n’a pas pu être envoyé : ',
        'Choose USD or TRY.': 'Choisissez USD ou TRY.',
        'Say why the region changes.': 'Indiquez pourquoi la région change.',
        'Choose a country.': 'Choisissez un pays.',
        'A tax number has 4 to 20 letters and digits; leave it empty when you have none.':
            'Un numéro fiscal comporte de 4 à 20 lettres et chiffres ; laissez le champ vide si vous n’en avez pas.',
        'This is not a VAT number of the chosen country; leave it empty when you have none.':
            'Ce n’est pas un numéro de TVA du pays choisi ; laissez le champ vide si vous n’en avez pas.',
        'At most %s can be refunded.':
            '{1} au maximum peuvent être remboursés.',
        'Enter an amount.': 'Saisissez un montant.',
        'Enter a dollar amount above zero.':
            'Saisissez un montant en dollars supérieur à zéro.',
        'Enter a dollar amount above zero, or leave it empty.':
            'Saisissez un montant en dollars supérieur à zéro ou laissez le champ vide.',
        'Enter an amount other than zero.':
            'Saisissez un montant différent de zéro.',
        'Enter the amount in dollars.': 'Saisissez le montant en dollars.',
        'Enter a price in dollars, e.g. 29 or 29.50':
            'Saisissez un prix en dollars, p. ex. 29 ou 29.50',
        'Enter a percentage between 0 and 100, e.g. 20.':
            'Saisissez un pourcentage entre 0 et 100, p. ex. 20.',
        'Name the tax as it is printed on documents, e.g. KDV or VAT.':
            'Indiquez le nom de la taxe tel qu’il figure sur les documents, p. ex. TVA.',
        'The last day is before the first one.':
            'Le dernier jour précède le premier.',
        'Enter the lira per dollar, e.g. 42.38.':
            'Saisissez le taux en livres turques par dollar, p. ex. 42.38.',
        'Enter the lira per dollar of a dollar invoice, e.g. 42.38.':
            'Pour une facture en dollars, saisissez le taux en livres turques par dollar, p. ex. 42.38.',
        'The credit is less than a cent at this rate.':
            'À ce taux, l’avoir représente moins d’un centime.',
        "A member's role is lead or member.":
            'Le rôle d’un membre est lead ou member.',
        'Choose the manager or agent role (owners and admins never need approval).':
            'Choisissez le rôle manager ou agent (les propriétaires et administrateurs n’ont jamais besoin d’approbation).',
        'Each member is listed once.': 'Chaque membre n’apparaît qu’une fois.',
        'Every member must be an active member of the workspace.':
            'Chaque membre doit être un membre actif de l’espace de travail.',
        'Name either a member or a role.':
            'Indiquez soit un membre, soit un rôle.',
        'No such member in this workspace.':
            'Ce membre n’existe pas dans cet espace de travail.',
        'The AI reply choice is on or off.':
            'Le choix de réponse Ora est on ou off.',
        'The AI threshold is between 0 and 1.':
            'Le seuil Ora est compris entre 0 et 1.',
        'The assignment mode is pool, round_robin or least_busy.':
            'Le mode d’attribution est pool, round_robin ou least_busy.',
        'The business hours are a JSON object of at most 8 KB.':
            'Les horaires sont un objet JSON de 8 Ko au plus.',
        'The code is 2 to 32 lowercase letters, digits, _ or -, starting with a letter or digit.':
            'Le code compte 2 à 32 lettres minuscules, chiffres, _ ou -, et commence par une lettre ou un chiffre.',
        'The description is at most 500 characters.':
            'La description compte au plus 500 caractères.',
        'The member cap is at least 1.':
            'Le plafond par membre est d’au moins 1.',
        'The name is 1 to 80 characters.': 'Le nom compte 1 à 80 caractères.',
        'The reason is at most 1000 characters.':
            'Le motif compte au plus 1000 caractères.',
        'The reopen rule is window, same or reroute.':
            'La règle de réouverture est window, same ou reroute.',
        'The reopen window is 1 to 365 days.':
            'La fenêtre de réouverture est de 1 à 365 jours.',
        'The status is active or archived.':
            'Le statut est active ou archived.',
        'Transfer visibility is nobody, transferrer or old_department.':
            'La visibilité après transfert est nobody, transferrer ou old_department.',
        'Unknown AI profile.': 'Profil Ora inconnu.',
        'Unknown action type.': 'Type d’action inconnu.',
        'The routing methods are number, tag, ai and external.':
            'Les méthodes de routage sont number, tag, ai et external.',
        'Each routing method is listed once.':
            'Chaque méthode de routage n’apparaît qu’une fois.',
        'Each number is listed once.': 'Chaque numéro n’apparaît qu’une fois.',
        'Each tag is listed once.': 'Chaque étiquette n’apparaît qu’une fois.',
        'Rules can name active departments only.':
            'Les règles ne peuvent désigner que des départements actifs.',
        'A rule names an unknown number or tag.':
            'Une règle désigne un numéro ou une étiquette inconnus.',
        'Replies go to a department only while Departments mode runs.':
            'Les réponses ne vont à un département que pendant le mode Départements.',
        'The reply window is 1 to 720 hours.':
            'La fenêtre de réponse est de 1 à 720 heures.',
        'The default department must be an active department.':
            'Le département par défaut doit être un département actif.',
        'Group by purpose, campaign, department or day.':
            'Regroupez par usage, campagne, service ou jour.',
        'Unknown purpose.': 'Objectif inconnu.',
        'A department AI profile needs AI access.':
            'Un profil Ora de département nécessite un accès à Ora.',
        'Your system needs a public HTTPS address.':
            'Votre système nécessite une adresse HTTPS publique.',
        'The mode is direct or webhook.': 'Le mode est direct ou webhook.',
        'The timeout is 500 to 5000 ms.': 'Le délai est de 500 à 5000 ms.',
        'The waiting time is 10 to 300 seconds.':
            'Le temps d’attente est de 10 à 300 secondes.',
        'The limit is 1 to 100.': 'La limite est de 1 à 100.',
        'The answer names no active department.':
            'La réponse ne désigne aucun département actif.',
        'The sample message is 1 to 1000 characters.':
            'Le message d’exemple fait de 1 à 1000 caractères.',
        'Enter the address and create the secret first.':
            'Saisissez d’abord l’adresse et créez la clé.',
        'A transfer note has at most 2000 characters.':
            'Une note de transfert fait au plus 2000 caractères.',
        'Choose an active department.': 'Choisissez un département actif.',
        'The department is archived.': 'Le département est archivé.',
        'The conversation is already in this department.':
            'La conversation est déjà dans ce département.',
        'The assignee is not a member of the department.':
            'La personne assignée n’est pas membre du département.',
        'The status is available, busy, break or offline.':
            'Le statut est available, busy, break ou offline.',
        'The return time is in the future.':
            'L’heure de retour doit être dans le futur.',
        'The range is up to 93 days and ends after it starts.':
            'La période fait au plus 93 jours et se termine après son début.',
        "This template is not opened to the conversation's department.":
            'Ce modèle n’est pas ouvert au département de la conversation.',
        'At most 100 departments.': '100 départements au maximum.',
        'Choose active departments.': 'Choisissez des départements actifs.',
        'A department note needs a conversation in a department.':
            'Une note de département nécessite une conversation dans un département.',
        'Choose an active member of the workspace.':
            'Choisissez un membre actif de l’espace de travail.',
        'A subject has 1 to 200 characters.':
            'Un objet compte de 1 à 200 caractères.',
        'Choose low, normal, high or urgent.':
            'Choisissez basse, normale, haute ou urgente.',
        'Choose a contact of the workspace.':
            'Choisissez un contact de l’espace de travail.',
        "Choose a conversation of the ticket's contact.":
            'Choisissez une conversation du contact du ticket.',
        'Choose open, waiting_customer, waiting_internal, resolved or closed.':
            'Choisissez ouvert, en attente du client, en attente interne, résolu ou fermé.',
        'A closed ticket can only be opened again.':
            'Un ticket fermé ne peut qu’être rouvert.',
        'Link 1 to 100 messages.': 'Liez de 1 à 100 messages.',
        "Only messages of the ticket's contact can be linked.":
            'Seuls les messages du contact du ticket peuvent être liés.',
        'Use me, unassigned or a user ID.':
            'Utilisez me, unassigned ou un identifiant d’utilisateur.',
        'Choose a phone number of the workspace.':
            'Choisissez un numéro de téléphone de l’espace de travail.',
        'A ticket without a conversation needs the number to write from.':
            'Un ticket sans conversation a besoin du numéro depuis lequel écrire.',
        'A department note needs a ticket in a department.':
            'Une note de département nécessite un ticket dans un département.',
        'At most 5 targets: one per ticket priority and one without.':
            'Au plus 5 objectifs : un par priorité de ticket et un sans.',
        'The priority is low, normal, high or urgent.':
            'La priorité est low, normal, high ou urgent.',
        'Each ticket priority has at most one target row.':
            'Chaque priorité de ticket a au plus une ligne d’objectifs.',
        'A target is 1 to 525600 minutes.':
            'Un objectif va de 1 à 525600 minutes.',
        'The warning comes 0 to 10080 minutes before the target.':
            'L’avertissement arrive 0 à 10080 minutes avant l’objectif.',
        'The range ends after it starts and spans at most 93 days.':
            'La période se termine après son début et couvre au plus 93 jours.',
        'Choose another, active department.':
            'Choisissez un autre département actif.',
        'Business hours name days mon to sun, each with at most 3 HH:MM spans that end after they start and do not overlap.':
            'Les heures d’ouverture nomment les jours mon à sun, chacun avec au plus 3 plages HH:MM qui se terminent après leur début et ne se chevauchent pas.',
    },
    stored: {
        'The uploaded file is missing.': 'Le fichier importé est introuvable.',
        'Could not read the file header.':
            'Impossible de lire l’en-tête du fichier.',
        'The file is not valid CSV near line %d.':
            'Le fichier n’est pas un CSV valide vers la ligne {1}.',
        "The plan's contact limit is reached: %d rows that would add new contacts were not imported (see the error report). Deleted contacts still count until the billing period ends; choose a larger contact tier to import more.":
            'La limite de contacts du forfait est atteinte : {1} lignes qui auraient ajouté de nouveaux contacts n’ont pas été importées (voir le rapport d’erreurs). Les contacts supprimés sont comptés jusqu’à la fin de la période de facturation ; choisissez un palier de contacts supérieur pour en importer davantage.',
        '%d delivery attempts in a row failed since %s.':
            '{1} tentatives de livraison consécutives ont échoué depuis le {2}.',
        'The receiver answered 410 Gone.':
            'Le destinataire a répondu 410 Gone.',
        'The audience could not be resolved: ':
            'L’audience n’a pas pu être déterminée : ',
    },
    audit: {
        'iys.connection_test': 'Connexion İYS testée',
        'iys.evidence_export': 'Preuves de consentement İYS exportées',
        'iys.exemption_add': 'Exemption İYS accordée',
        'iys.exemption_remove': 'Exemption İYS retirée',
        'iys.gate_choice': 'Choix de la fenêtre İYS enregistré',
        'iys.report_approve': 'Déclaration İYS approuvée',
        'iys.report_cancel': 'Déclaration İYS annulée',
        'iys.requirement_update': 'Obligation İYS modifiée',
        'iys.settings_update': 'Réglages İYS modifiés',
        'acquisition.export': 'Sources d’inscription exportées',
        'ai.budget_exceeded': 'Budget Ora épuisé',
        'ai.credits_exhausted': 'Crédits Ora épuisés',
        'ai.credits_grant': 'Crédits Ora ajoutés',
        'ai.price.apply': 'Prix Ora contrôlé appliqué',
        'ai.price.create': 'Prix Ora ajouté',
        'ai.price.delete': 'Prix Ora supprimé',
        'ai.price.import': 'Prix Ora importés',
        'ai.price.update': 'Prix Ora modifié',
        'ai.profile.create': 'Profil Ora créé',
        'ai.profile.delete': 'Profil Ora supprimé',
        'ai.profile.update': 'Profil Ora modifié',
        'ai.provider.create': 'Fournisseur d’IA ajouté',
        'ai.provider.delete': 'Fournisseur d’IA supprimé',
        'ai.provider.update': 'Fournisseur d’IA modifié',
        'ai.settings.editors':
            'Personnes autorisées aux paramètres Ora modifiées',
        'ai.settings.update': 'Paramètres Ora modifiés',
        'api_key.create': 'Clé API créée',
        'api_key.revoke': 'Clé API révoquée',
        'assistant.file_download': 'Fichier d’Ora téléchargé',
        'assistant.file_export': 'Fichier préparé avec Ora',
        'assistant.tool_call': 'Ora a utilisé un outil',
        'assistant.tool_denied': 'Action d’Ora refusée',
        'automation.create': 'Automatisation créée',
        'automation.delete': 'Automatisation supprimée',
        'automation.try_step':
            'Étape d’automatisation réellement exécutée lors d’un essai',
        'automation.update': 'Automatisation modifiée',
        'billing.admin_adjust_account_credit':
            'Messora a modifié le solde créditeur du compte',
        'billing.admin_adjust_message_balance':
            'Messora a modifié le solde de messages',
        'billing.admin_comp_months': 'Messora a offert des mois gratuits',
        'billing.admin_extend_days': 'Messora a prolongé la période',
        'billing.admin_set_custom_price':
            'Messora a défini un prix personnalisé',
        'billing.admin_set_cycle':
            'Messora a modifié la périodicité de facturation',
        'billing.admin_set_status':
            'Messora a modifié le statut de l’abonnement',
        'billing.auto_renew': 'Renouvellement automatique modifié',
        'billing.card_checkout': 'Paiement par carte lancé',
        'billing.card_default': 'Carte par défaut modifiée',
        'billing.card_delete': 'Carte supprimée',
        'billing.card_payment': 'Payé par carte',
        'billing.card_payment_failed': 'Échec du paiement par carte',
        'billing.card_refund': 'Paiement par carte remboursé',
        'billing.card_renewal': 'Renouvelé par carte',
        'billing.change_cancel': 'Changement de forfait annulé',
        'billing.change_scheduled': 'Changement de forfait planifié',
        'billing.code_period': 'Code utilisé pour une période',
        'billing.code_redeem': 'Code utilisé',
        'billing.code_release': 'Code libéré',
        'billing.code_reserve': 'Code réservé',
        'billing.invoice_issued': 'Facture émise',
        'billing.invoice_pdf': 'PDF de facture ajouté',
        'billing.payment_received': 'Paiement reçu',
        'billing.period_extend': 'Période prolongée',
        'billing.plan_choice': 'Forfait choisi',
        'billing.profile_update': 'Informations de facturation modifiées',
        'billing.proforma_cancel': 'Proforma annulée',
        'billing.proforma_issue': 'Proforma émise',
        'billing.proforma_paid': 'Proforma payée',
        'billing.proforma_void': 'Proforma invalidée',
        'billing.reward': 'Récompense reçue',
        'billing.status_change': 'Statut de l’abonnement modifié',
        'billing.upgrade': 'Forfait mis à niveau',
        'campaign.cancelled': 'Campagne annulée',
        'campaign.create': 'Campagne créée',
        'campaign.export_download': 'Rapport de campagne téléchargé',
        'campaign.comparison_export': 'Fichier de comparaison demandé',
        'campaign.labels_assign': 'Libellés de campagnes modifiés',
        'campaign.labels_set': 'Libellés de la campagne modifiés',
        'campaign_label.create': 'Libellé de campagne créé',
        'campaign_label.delete': 'Libellé de campagne supprimé',
        'campaign_label.merge': 'Libellés de campagne fusionnés',
        'campaign_label.update': 'Libellé de campagne modifié',
        'campaign.export_requested': 'Rapport de campagne demandé',
        'campaign.paused': 'Campagne mise en pause',
        'campaign.paused_limit': 'Campagne mise en pause à une limite',
        'campaign.priority_change': 'Priorité de la campagne modifiée',
        'campaign.reaction_set': 'Action de réaction de la campagne modifiée',
        'campaign.recipients_bulk':
            'Action groupée sur les destinataires de la campagne',
        'campaign.resume_scheduled': 'Reprise de la campagne planifiée',
        'campaign.resend_plan':
            'Plan des essais suivants de la campagne modifié',
        'campaign.resumed': 'Campagne reprise',
        'campaign.scheduled': 'Campagne planifiée',
        'campaign.settings_update': 'Paramètres de la campagne modifiés',
        'campaign.started': 'Campagne démarrée',
        'campaign.test': 'Message de test de campagne envoyé',
        'channel.attention': 'Le canal nécessite votre attention',
        'channel.connect': 'Canal connecté',
        'channel.default_number': 'Numéro par défaut modifié',
        'channel.disconnect': 'Canal déconnecté',
        'channel.disconnected': 'Connexion WhatsApp perdue',
        'channel.reconnected': 'WhatsApp reconnecté',
        'channel.retired': 'Ancien compte WhatsApp retiré (numéro déplacé)',
        'channel.number_move': 'Numéro déplacé vers un autre compte',
        'channel.tech_provider.cancel': 'Connexion WhatsApp annulée',
        'channel.tech_provider.disconnect': 'Compte WhatsApp déconnecté',
        'channel.tech_provider.fail': 'Échec de la connexion WhatsApp',
        'channel.coexistence_end':
            'Numéro marqué comme n’étant plus utilisé sur le téléphone',
        'channel.coexistence_sync': 'Données WhatsApp demandées au téléphone',
        'channel.coexistence_sync_failed':
            'Données WhatsApp du téléphone non transférées',
        'channel.tech_provider.start': 'Connexion WhatsApp lancée',
        'channel.update': 'Canal modifié',
        'channel.verify_token_rotate':
            'Jeton de vérification du webhook renouvelé',
        'channel.webhook_key_rotate': 'Adresse du webhook renouvelée',
        'contact.ai': 'Paramètre Ora d’un contact modifié',
        'contact.bulk_add_tag': 'Tag ajouté à plusieurs contacts',
        'contact.bulk_add_to_group': 'Plusieurs contacts ajoutés à un groupe',
        'contact.bulk_delete': 'Plusieurs contacts supprimés',
        'contact.bulk_opt_in':
            'Consentement enregistré pour plusieurs contacts',
        'contact.bulk_opt_out': 'Désinscription de plusieurs contacts',
        'contact.bulk_remove_from_group':
            'Plusieurs contacts retirés d’un groupe',
        'contact.bulk_remove_tag': 'Tag retiré de plusieurs contacts',
        'contact.consent': 'Consentement d’un contact modifié',
        'campaign.update': 'Campagne modifiée',
        'contact_group.create': 'Groupe de contacts créé',
        'contact.create': 'Contact créé',
        'contact.delete': 'Contact supprimé',
        'contact.restore': 'Contact restauré',
        'contact.erase': 'Contact effacé définitivement',
        'contact.trash_purge': 'Contacts supprimés expirés effacés',
        'conversation.bulk_handover': 'Conversations transférées en lot',
        'conversation.bulk_read': 'Conversations marquées comme lues en lot',
        'conversation.bulk_no_reply':
            'Conversations marquées en lot « Pas de réponse nécessaire »',
        'conversation.bulk_no_reply_undo':
            '« Pas de réponse nécessaire » annulé en lot',
        'conversation.no_reply_cleanup':
            'Anciennes réponses automatiques retirées de la liste d’attente',
        'contact.export': 'Contacts exportés',
        'contact.import_upload': 'Fichier de contacts importé',
        'contact.opt_in': 'Consentement d’un contact enregistré',
        'contact.opt_out': 'Désinscription d’un contact',
        'contact.update': 'Contact modifié',
        'contact.verify_fields': 'Informations d’un contact confirmées',
        'conversation.ai_mode': 'Mode Ora d’une conversation modifié',
        'conversation.automatic_replies':
            'Réponses automatiques d’une conversation suspendues ou reprises',
        'conversation.assigned': 'Conversation attribuée',
        'conversation.close': 'Conversation fermée',
        'conversation.escalate': 'Conversation transmise à une personne',
        'conversation.handoff': 'Conversation transférée',
        'conversation.reopen': 'Conversation rouverte',
        'answer_review.settings_update':
            'Évaluation des réponses activée ou désactivée',
        'answer_review.object': 'Objection à une évaluation',
        'answer_review.decide': 'Objection à une évaluation tranchée',
        'answer_review.platform_update':
            'Évaluation des réponses modifiée pour la plateforme',
        'answer_review.permit_update':
            'Autorisation d’évaluer les réponses modifiée',
        'assistant_routine.create': 'Tâche régulière d’Ora ajoutée',
        'assistant_routine.update': 'Tâche régulière d’Ora modifiée',
        'assistant_routine.delete': 'Tâche régulière d’Ora supprimée',
        'assistant_routine.stop': 'Tâche régulière d’Ora arrêtée',
        'ai.profile.suggestion':
            'Décision sur une suggestion pour un profil Ora',
        'colleague_question.ask': 'Question à un collègue envoyée',
        'team_question.answer': 'Question d’Ora à l’équipe : réponse donnée',
        'conversation.takeover': 'Conversation reprise en main',
        'conversation.unassigned': 'Attribution de la conversation retirée',
        'data_request.approved': 'Demande de données approuvée',
        'data_request.auto_approved':
            'Demande de données approuvée automatiquement',
        'data_request.cancelled': 'Demande de données annulée',
        'data_request.completed': 'Demande de données terminée',
        'data_request.cooling_off_started':
            'Délai d’attente d’une suppression lancé',
        'data_request.downloaded': 'Export de données téléchargé',
        'data_request.expired': 'Export de données expiré',
        'data_request.export_ready': 'Export de données prêt',
        'data_request.failed': 'Échec de la demande de données',
        'data_request.password_viewed':
            'Mot de passe d’un export de données consulté',
        'data_request.rejected': 'Demande de données refusée',
        'data_request.requested': 'Demande de données effectuée',
        'data_request.started': 'Demande de données lancée',
        'domain.add': 'Domaine ajouté',
        'domain.primary': 'Domaine principal modifié',
        'domain.remove': 'Domaine supprimé',
        'domain.verify': 'Domaine vérifié',
        'domain.unverify': 'Domaine plus vérifié',
        'error_group.update': 'Groupe d’erreurs modifié',
        'failed_job.delete': 'Tâche en échec supprimée',
        'failed_job.retry': 'Tâche en échec relancée',
        'invitation.accept': 'Invitation acceptée',
        'invitation.create': 'Invitation envoyée',
        'invitation.revoke': 'Invitation retirée',
        'knowledge.answer_approve':
            'Réponse à une question sans réponse approuvée',
        'knowledge.answer_reject':
            'Réponse à une question sans réponse refusée',
        'knowledge.answer_request':
            'Réponse à une question sans réponse écrite, en attente d’approbation',
        'knowledge.answer_withdraw': 'Réponse en attente d’approbation retirée',
        'knowledge.entry_create': 'Question ajoutée à la base de connaissances',
        'knowledge.entry_delete':
            'Question de la base de connaissances supprimée',
        'knowledge.entry_update':
            'Question de la base de connaissances modifiée',
        'knowledge.import': 'Questions importées dans la base de connaissances',
        'knowledge.profile_update':
            'Sources de la base de connaissances d’un profil Ora modifiées',
        'knowledge.question_dismiss':
            'Question sans réponse retirée de la liste',
        'knowledge.question_close': 'Question sans réponse fermée car inutile',
        'knowledge.question_merge': 'Questions sans réponse réunies',
        'knowledge.question_reopen': 'Question fermée rouverte',
        'knowledge.question_split': 'Questions réunies séparées',
        'knowledge.source_create': 'Source ajoutée à la base de connaissances',
        'knowledge.source_delete':
            'Source de la base de connaissances supprimée',
        'knowledge.source_refresh':
            'Source de la base de connaissances actualisée',
        'knowledge.source_update':
            'Source de la base de connaissances modifiée',
        'library.delete': 'Fichier de la médiathèque supprimé',
        'library.folder_create': 'Dossier de la médiathèque créé',
        'library.folder_delete': 'Dossier de la médiathèque retiré',
        'library.folder_rename': 'Dossier de la médiathèque renommé',
        'library.settings_update': 'Paramètres de la médiathèque modifiés',
        'library.update': 'Fichier de la médiathèque modifié',
        'library.upload': 'Fichier importé dans la médiathèque',
        'mcp.connection_create': 'Connexion MCP créée',
        'mcp.connection_revoke': 'Connexion MCP révoquée',
        'mcp.refresh_reuse':
            'Connexion MCP fermée : une ancienne clé a été réutilisée',
        'mcp.tool_call': 'Outil utilisé via MCP',
        'meta_rates.import': 'Prix de Meta importés',
        'offer.create': 'Offre créée',
        'offer.delete': 'Offre supprimée',
        'offer.update': 'Offre modifiée',
        'quick_reply.create': 'Réponse rapide créée',
        'quick_reply.delete': 'Réponse rapide supprimée',
        'quick_reply.update': 'Réponse rapide modifiée',
        'partner_application.approve': 'Candidature de fournisseur approuvée',
        'partner_application.reject': 'Candidature de fournisseur refusée',
        'partner_customer.create': 'Client créé',
        'partner_customer.update': 'Client modifié',
        'partner_opt_out.create': 'Désinscription ajoutée',
        'partner_opt_out.delete': 'Désinscription supprimée',
        'partner_settings.update': 'Paramètres du fournisseur modifiés',
        'partner_template_cost.set': 'Coût en crédits d’un modèle modifié',
        'partner_template.company_name':
            'Variable de nom d’entreprise d’un modèle modifiée',
        'phone_number.notification_mode':
            'Mode de notification d’un numéro modifié',
        'plan.change': 'Forfait modifié',
        'plan.change_request': 'Changement de forfait demandé',
        'plan.create': 'Forfait créé',
        'limit_template.create': 'Modèle de limites créé',
        'limit_template.update': 'Modèle de limites modifié',
        'limit_template.delete': 'Modèle de limites supprimé',
        'plan.update': 'Détails du forfait modifiés',
        'platform.admin_grant': 'Administrateur de la plateforme ajouté',
        'platform.admin_revoke': 'Administrateur de la plateforme retiré',
        'platform.admin_create': 'Administrateur de plateforme créé',
        'platform.ai_provider_create':
            'Fournisseur d’IA de la plateforme ajouté',
        'platform.ai_provider_delete':
            'Fournisseur d’IA de la plateforme supprimé',
        'platform.ai_provider_update':
            'Fournisseur d’IA de la plateforme modifié',
        'platform.ai_settings_update':
            'Paramètres Ora de la plateforme modifiés',
        'platform.alerts.update': 'Paramètres d’alerte modifiés',
        'platform.billing_settings_update':
            'Paramètres de facturation modifiés',
        'platform.billing_transfer_ignore': 'Virement bancaire ignoré',
        'platform.billing_transfer_match': 'Virement bancaire rapproché',
        'platform.billing_transfer_record': 'Virement bancaire enregistré',
        'platform.bootstrap': 'Premier administrateur de plateforme créé',
        'platform.canned_response_create': 'Réponse type créée',
        'platform.canned_response_delete': 'Réponse type supprimée',
        'platform.canned_response_update': 'Réponse type modifiée',
        'platform.code_batch_create': 'Lot de codes créé',
        'platform.code_batch_update': 'Lot de codes modifié',
        'platform.code_create': 'Code créé',
        'platform.code_export': 'Codes exportés',
        'platform.code_update': 'Code modifié',
        'platform.data_request_settings_update':
            'Paramètres des demandes de données modifiés',
        'platform.email_update': 'Paramètres e-mail modifiés',
        'platform.fx_rate': 'Taux de change modifié',
        'platform.fx_settings': 'Paramètres du taux de change modifiés',
        'platform.google_settings_update': 'Paramètres Google modifiés',
        'platform.google_sitemap_submit': 'Sitemap envoyé à Google',
        'platform.google_tag_create': 'Balise ajoutée dans Tag Manager',
        'platform.google_tags_publish': 'Version de Tag Manager publiée',
        'platform.login': 'Connexion d’un administrateur de plateforme',
        'platform.logout': 'Déconnexion d’un administrateur de plateforme',
        'platform.mcp_connection_revoke': 'Connexion MCP révoquée par Messora',
        'platform.mobile_push_update':
            'Paramètres des notifications mobiles modifiés',
        'platform.passkey_login':
            'Connexion d’un administrateur de plateforme avec une clé d’accès',
        'platform.paytr_reprocess': 'Notification PayTR retraitée',
        'platform.paytr_update': 'Paramètres PayTR modifiés',
        'platform.plan_request_resolve': 'Demande de forfait traitée',
        'platform.referral_settings_update':
            'Paramètres de parrainage modifiés',
        'platform.settings_update': 'Paramètres de la plateforme modifiés',
        'platform.sign_in_settings_update': 'Paramètres de connexion modifiés',
        'platform.support_email_ticket': 'Demande ouverte à partir d’un e-mail',
        'platform.support_inbound_update':
            'Paramètres des e-mails d’assistance entrants modifiés',
        'platform.support_settings_update': 'Paramètres d’assistance modifiés',
        'platform.tech_provider_update': 'Paramètres Tech Provider modifiés',
        'platform.web_push_update': 'Paramètres des notifications web modifiés',
        'message.auto_reply_correct':
            'Marquage « Réponse automatique » corrigé',
        'settings.auto_replies_update':
            'Réglages des réponses automatiques modifiés',
        'settings.auto_replies_recount':
            'Réponses automatiques des campagnes passées recomptées',
        'settings.campaign_protection_update':
            'Protection des campagnes modifiée',
        'settings.consent_update': 'Paramètres de consentement modifiés',
        'settings.email_update': 'Paramètres e-mail modifiés',
        'settings.logo_delete': 'Logo supprimé',
        'settings.logo_upload': 'Logo importé',
        'settings.notifications_update': 'Paramètres de notification modifiés',
        'settings.quiet_hours_update': 'Heures calmes modifiées',
        'settings.smtp_update': 'Paramètres SMTP modifiés',
        'settings.update': 'Paramètres modifiés',
        'status.incident.create': 'Incident publié',
        'status.incident.delete': 'Incident supprimé',
        'status.incident.post_update': 'Mise à jour d’un incident publiée',
        'status.incident.update': 'Incident modifié',
        'support.end': 'Accès de l’assistance terminé',
        'platform.feedback_questions_update':
            "Questions des formulaires d'avis modifiées",
        'platform.feedback_settings_update':
            "Réglages des formulaires d'avis modifiés",
        'platform.feedback_takedown':
            "Texte d'une personne ou entreprise supprimée retiré du site",
        'tenant.feedback_publish': "Texte d'avis marqué comme publié",
        'tenant.feedback_response_update':
            "Réponse à un formulaire d'avis modifiée",
        'tenant.feedback_unpublish': "Texte d'avis marqué comme retiré",
        'support.feedback': 'Avis envoyé',
        'support.grant': 'Accès de l’assistance ouvert',
        'support.session_open': 'Espace de travail ouvert par l’assistance',
        'support.ticket_answer': 'Réponse apportée à une demande d’assistance',
        'support.ticket_assign': 'Demande d’assistance attribuée',
        'support.ticket_close': 'Demande d’assistance fermée',
        'support.ticket_create': 'Demande d’assistance ouverte',
        'support.ticket_email_reply':
            'Réponse apportée par e-mail à une demande d’assistance',
        'support.ticket_from_feedback':
            'Demande d’assistance ouverte à partir d’un avis',
        'support.ticket_merge': 'Demandes d’assistance fusionnées',
        'support.ticket_note': 'Note ajoutée à une demande d’assistance',
        'support.ticket_rate': 'Assistance évaluée',
        'support.ticket_reopen': 'Demande d’assistance rouverte',
        'support.ticket_reply': 'Réponse envoyée à l’assistance',
        'support.ticket_update': 'Demande d’assistance modifiée',
        'tech_provider.onboarding_abandon': 'Connexion WhatsApp abandonnée',
        'tech_provider.number_connect': 'Numéro de notre entreprise connecté',
        'tech_provider.onboarding_retry': 'Connexion WhatsApp relancée',
        'template_draft.create': 'Brouillon de modèle créé',
        'template_draft.update': 'Brouillon de modèle modifié',
        'template.create': 'Modèle créé',
        'template.delete': 'Modèle supprimé',
        'template.update': 'Modèle modifié',
        'template.tags': 'Étiquettes d’un modèle changées',
        'template_tag.create': 'Étiquette de modèle créée',
        'template_tag.update': 'Étiquette de modèle modifiée',
        'template_tag.delete': 'Étiquette de modèle supprimée',
        'tenant.ai_credits_grant': 'Crédits Ora accordés à une entreprise',
        'tenant.billing_adjust_account_credit':
            'Solde créditeur d’une entreprise modifié',
        'tenant.billing_adjust_message_balance':
            'Solde de messages d’une entreprise modifié',
        'tenant.billing_comp_months': 'Mois gratuits accordés à une entreprise',
        'tenant.billing_extend_days': 'Période d’une entreprise prolongée',
        'tenant.billing_paid': 'Paiement d’une entreprise enregistré',
        'tenant.billing_set_custom_price':
            'Prix personnalisé défini pour une entreprise',
        'tenant.billing_set_cycle':
            'Périodicité de facturation d’une entreprise modifiée',
        'tenant.billing_set_status':
            'Statut d’abonnement d’une entreprise modifié',
        'tenant.deletion_warned': 'Suppression des données annoncée',
        'tenant.deletion_cancelled': 'Suppression des données annulée',
        'tenant.card_payment': 'Une entreprise a payé par carte',
        'tenant.card_refund': 'Paiement par carte d’une entreprise remboursé',
        'tenant.code_period':
            'Une entreprise a utilisé un code pour une période',
        'tenant.code_redeem': 'Une entreprise a utilisé un code',
        'tenant.code_release': 'Code d’une entreprise libéré',
        'tenant.code_reserve': 'Code réservé pour une entreprise',
        'tenant.create': 'Entreprise créée',
        'tenant.feedback_update': 'Avis d’une entreprise modifié',
        'tenant.invoice_pdf': 'PDF de la facture d’une entreprise ajouté',
        'tenant.invoice_record': 'Facture d’une entreprise enregistrée',
        'tenant.owner_invite': 'Propriétaire d’une entreprise invité',
        'tenant.plan_change': 'Forfait d’une entreprise modifié',
        'tenant.proforma_void': 'Proforma d’une entreprise invalidée',
        'tenant.referral_cancel': 'Parrainage annulé',
        'tenant.referral_code_update': 'Code de parrainage modifié',
        'tenant.referral_paid': 'L’entreprise invitée a payé',
        'tenant.referral_qualify': 'Parrainage accepté',
        'tenant.referral_reject': 'Parrainage refusé',
        'tenant.referral_review': 'Parrainage soumis à vérification',
        'tenant.referral_revoke': 'Parrainage révoqué',
        'tenant.referral_reward': 'Récompense de parrainage accordée',
        'tenant.referral_reward_revoke': 'Récompense de parrainage révoquée',
        'tenant.referral_signup': 'Entreprise inscrite par parrainage',
        'tenant.reward': 'Récompense accordée à une entreprise',
        'tenant.signup': 'Entreprise inscrite',
        'tenant.subdomain': 'Sous-domaine d’une entreprise modifié',
        'tenant.subscription_status':
            'Statut d’abonnement d’une entreprise modifié',
        'tenant.suspend': 'Entreprise suspendue',
        'tenant.ticket_answer':
            'Réponse apportée à la demande d’une entreprise',
        'tenant.ticket_assign': 'Demande d’une entreprise attribuée',
        'tenant.ticket_email_reply':
            'Réponse apportée par e-mail à la demande d’une entreprise',
        'tenant.ticket_from_feedback':
            'Demande ouverte à partir de l’avis d’une entreprise',
        'tenant.ticket_merge': 'Demandes d’une entreprise fusionnées',
        'tenant.ticket_note': 'Note ajoutée à la demande d’une entreprise',
        'tenant.ticket_update': 'Demande d’une entreprise modifiée',
        'tenant.unsuspend': 'Entreprise rétablie',
        'tenant.region_update': 'Région de l’entreprise modifiée',
        'tenant.update': 'Entreprise modifiée',
        'user.device_revoke': 'Appareil déconnecté',
        'user.disable': 'Utilisateur désactivé',
        'user.email_change': 'Adresse e-mail modifiée',
        'user.email_verify': 'Adresse e-mail confirmée',
        'user.enable': 'Utilisateur activé',
        'user.force_password_reset':
            'Nouveau mot de passe exigé d’un utilisateur',
        'user.identity_link': 'Compte de connexion associé',
        'user.identity_revoked':
            'Compte de connexion résilié chez le fournisseur',
        'user.identity_unlink': 'Compte de connexion dissocié',
        'user.login': 'Connexion',
        'user.login_failed': 'Échec de connexion',
        'user.logout': 'Déconnexion',
        'billing.subscription_cancel': 'Abonnement résilié',
        'billing.subscription_cancel_undo': 'Résiliation annulée',
        'contact.data_export': 'Données d’une personne exportées',
        'contact.data_export_download': 'Données d’une personne téléchargées',
        'platform.admin_permission':
            'Autorisation d’un administrateur de la plateforme modifiée',
        'tenant.subscription_cancel': 'L’entreprise a résilié son abonnement',
        'tenant.subscription_cancel_undo':
            'L’entreprise a annulé sa résiliation',
        'user.mfa_reset':
            'Connexion à deux facteurs réinitialisée par le support',
        'user.mfa_disable': 'Connexion à deux facteurs désactivée',
        'user.mfa_enable': 'Connexion à deux facteurs activée',
        'user.mobile_refresh_reuse':
            'Session mobile fermée : une ancienne clé a été réutilisée',
        'user.oauth_login': 'Connexion avec Google, GitHub ou Apple',
        'user.passkey_add': 'Clé d’accès ajoutée',
        'user.passkey_delete': 'Clé d’accès supprimée',
        'user.passkey_login': 'Connexion avec une clé d’accès',
        'user.passkey_rename': 'Clé d’accès renommée',
        'user.password_change': 'Mot de passe modifié',
        'user.password_reset': 'Mot de passe réinitialisé',
        'user.password_reset_request':
            'Réinitialisation du mot de passe demandée',
        'user.profile_update': 'Profil modifié',
        'user.reauth': 'Identité confirmée à nouveau',
        'user.recovery_code_used': 'Code de récupération utilisé',
        'user.recovery_codes_regenerate': 'Codes de récupération renouvelés',
        'user.recognized_device_forget': 'Appareil reconnu oublié',
        'user.session_revoke': 'Session fermée',
        'user.session_revoke_others': 'Autres sessions fermées',
        'user.update': 'Utilisateur modifié',
        'user.workspace_switch': 'Espace de travail changé',
        'webhook.create': 'Webhook créé',
        'webhook.delete': 'Webhook supprimé',
        'webhook.disable': 'Webhook désactivé',
        'webhook.redeliver': 'Livraison du webhook renvoyée',
        'webhook.rotate_secret': 'Secret du webhook renouvelé',
        'webhook.update': 'Webhook modifié',
        'billing.admin_convert_account_credit':
            'Messora a converti l’avoir en livres turques en dollars',
        'platform.tax_rate_create': 'Taux de taxe ajouté',
        'platform.tax_rate_delete': 'Taux de taxe supprimé',
        'platform.tax_rate_update': 'Taux de taxe modifié',
        'platform.try_price_rate': 'Taux des prix en TL fixé',
        'platform.try_price_rate_delete':
            'Taux des prix en TL programmé supprimé',
        'tenant.billing_convert_account_credit':
            'Avoir en livres turques d’une entreprise converti',
        'approval.request': 'Approbation demandée',
        'approval.decide': 'Demande d’approbation tranchée',
        'approval.cancel': 'Demande d’approbation annulée',
        'approval_policy.create': 'Règle « toujours autoriser » ajoutée',
        'approval_policy.delete': 'Règle « toujours autoriser » supprimée',
        'department.create': 'Département créé',
        'department.update': 'Département modifié',
        'department.archive': 'Département archivé',
        'department.default': 'Département par défaut modifié',
        'department.members': 'Membres du département modifiés',
        'department.settings': 'Réglages des départements modifiés',
        'department.routing': 'Routage modifié',
        'department.setup_complete': 'Configuration des départements terminée',
        'ai.access_lost': 'Accès à Ora perdu',
        'department.classifier': 'Système de routage de l’entreprise modifié',
        'department.classifier_secret':
            'Clé du système de l’entreprise renouvelée',
        'account_deletion.cancelled': 'Suppression du compte annulée',
        'account_deletion.completed': 'Compte supprimé',
        'account_deletion.requested': 'Suppression du compte demandée',
        'billing.contract_accept': 'Contrats acceptés',
        'billing.extension_cancel': 'Extension résiliée',
        'billing.extension_pending_dropped': 'Extension achetée abandonnée',
        'billing.extension_pause_notice':
            'Mise en pause de l’extension annoncée',
        'billing.extension_purchase': 'Extension achetée',
        'billing.extension_resume': 'Renouvellement de l’extension repris',
        'billing.extension_trial': 'Essai de l’extension commencé',
        'contact.conflict_dismissed': 'Doublon possible ignoré',
        'contact.merged': 'Contacts fusionnés',
        'tag.merged': 'Étiquettes fusionnées',
        'contact.phone_changed': 'Numéro de téléphone du contact modifié',
        'extension.admin_grant': 'Extension accordée par Messora',
        'extension.admin_revoke': 'Extension accordée par Messora terminée',
        'extension.card_action': 'Action lancée depuis une fiche client',
        'extension.person_matched':
            'Personne de l’extension associée à un membre',
        'extension.work_retried': 'Opération de l’extension relancée',
        'extension.connect': 'Extension connectée',
        'extension.connection_rename': 'Connexion de l’extension renommée',
        'extension.disconnect': 'Extension déconnectée',
        'extension.grace': 'Extension conservée jusqu’à la fin de la période',
        'extension.included_credit':
            'Extension incluse dans le forfait, jours non utilisés crédités',
        'clickfix.approve': 'Connexion ClickFix approuvée',
        'clickfix.connect': 'ClickFix connecté',
        'clickfix.disconnect': 'ClickFix déconnecté',
        'clickfix.update': 'Connexion ClickFix modifiée',
        'extension.install': 'Extension installée',
        'extension.late_payment_credit':
            'Paiement tardif d’une extension converti en crédit',
        'extension.restore': 'Éléments de l’extension restaurés',
        'extension.purchase': 'Extension payée',
        'extension.settings_updated': "Paramètres de l'extension modifiés",
        'extension.uninstall': 'Extension supprimée',
        'mobile_error.update': 'Erreur de l’application mobile modifiée',
        'platform.admin_mcp_connection_create':
            'Application d’IA connectée au panneau d’administration (MCP)',
        'platform.admin_mcp_connection_revoke':
            'Application d’IA déconnectée du panneau d’administration (MCP)',
        'platform.admin_mcp_refresh_reuse':
            'Connexion MCP d’administration fermée : une ancienne clé a été réutilisée',
        'platform.admin_mcp_tool_call':
            'Outil utilisé via le MCP d’administration',
        'platform.extension_settings': 'Déploiement de l’extension modifié',
        'platform.extension_state': 'État d’une version de l’extension modifié',
        'platform.google_conversions_export':
            'Conversions téléchargées pour Google Ads',
        'platform.google_sync_request':
            'Synchronisation des chiffres Google demandée',
        'platform.mobile_sourcemap_token_rotate':
            'Jeton d’envoi des source maps de l’application mobile remplacé',
        'platform.mobile_versions_update':
            'Versions de l’application mobile modifiées',
        'platform.plan_extensions': 'Extensions du forfait modifiées',
        'tenant.extension_grant': 'Extension accordée à une entreprise',
        'tenant.extension_revoke':
            'Extension accordée à une entreprise terminée',
        'user.owner_transferred': 'Propriété de l’espace de travail transférée',
        'conversation.transfer': 'Conversation transférée',
        'template.button_automations':
            'Automatisations des boutons du modèle modifiées',
        'template.departments': 'Modèle ouvert à des départements',
        'department.restore': 'Département restauré',
        'department.delete': 'Département supprimé',
    },
    schema: {
        'minimum string length is 1': 'Ce champ est obligatoire.',
        'minimum string length is %d': 'Saisissez au moins {1} caractères.',
        'maximum string length is %d': 'Saisissez {1} caractères maximum.',
        'number must be at least %s': 'Saisissez {1} ou plus.',
        'number must be at most %s': 'Saisissez {1} ou moins.',
        'number must be more than %s': 'Saisissez plus de {1}.',
        'number must be less than %s': 'Saisissez moins de {1}.',
        'minimum number of items is 1': 'Choisissez au moins un élément.',
        'minimum number of items is %d': 'Choisissez au moins {1} éléments.',
        'maximum number of items is %d': 'Choisissez {1} éléments maximum.',
        'duplicate items found': 'La même valeur est saisie deux fois.',
        'string doesn\'t match the format "email"%s':
            'Saisissez une adresse e-mail valide.',
        'string doesn\'t match the format "uri"%s':
            'Saisissez une adresse valide (https://…).',
        'string doesn\'t match the format "date"%s':
            'Saisissez une date valide.',
        'string doesn\'t match the format "date-time"%s':
            'Saisissez une date et une heure valides.',
        'value doesn\'t match any schema from "%s"':
            'Cette valeur n’est pas valide.',
        "string doesn't match the %s": 'Le format n’est pas valide.',
        'value must be an integer': 'Saisissez un nombre entier.',
        'value must be a number': 'Saisissez un nombre.',
        'value is not one of the allowed values %s':
            'Choisissez l’une des options.',
        'Value is not nullable': 'Ce champ est obligatoire.',
        'property "%s" is missing': 'Ce champ est obligatoire.',
    },
};

export default apiTexts;

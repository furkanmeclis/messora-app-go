import type { ApiTexts } from '../../api-texts.ts';

/** The API's English texts in Italian (see ../../api-texts.ts). */
const apiTexts: ApiTexts = {
    validation: {
        'The file is protected by a password':
            'Il file è protetto da password.',
        'The file is damaged': 'Il file è danneggiato.',
        'The file is empty': 'Il file è vuoto.',
        'The file is larger than %d MB': 'Il file supera i {1} MB.',
        'Ora reads JPEG, PNG and WebP pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files':
            'L’assistente Ora legge immagini JPEG, PNG e WebP e file PDF, Word (.docx), Excel (.xlsx), CSV e di testo.',
        'A message carries at most %d files':
            'Un messaggio contiene al massimo {1} file.',
        'This file is not there any more: add it again':
            'Questo file non c’è più. Lo aggiunga di nuovo.',
        'Trying again is automatic (auto), at a chosen time (at) or off.':
            'Il nuovo tentativo è automatico (auto), a un orario scelto (at) o disattivato (off).',
        'Choose one or two more tries.': 'Scelga uno o due altri tentativi.',
        'Choose the date and time of the next try; only a chosen time (at) has one.':
            'Scelga data e ora del prossimo tentativo; solo un orario scelto (at) ne ha una.',
        'There is no last date when nobody is tried again.':
            'Senza nuovi tentativi non c’è una data limite.',
        'The next try is at least 24 hours after Meta put the message off; choose a later time.':
            'Il prossimo tentativo è possibile non prima di 24 ore dal rinvio di Meta; scelga un orario successivo.',
        'The next try is at most 30 days away.':
            'Il prossimo tentativo può essere al massimo tra 30 giorni.',
        'The last date is after the next try.':
            'La data limite deve essere successiva al prossimo tentativo.',
        'The last date is at most 31 days away.':
            'La data limite può essere al massimo tra 31 giorni.',
        'A phrase needs at least 3 letters or digits.':
            'Una frase deve avere almeno 3 lettere o cifre.',
        'Use off, label or apply.': 'Usa off, label o apply.',
        'Use 0 to %d seconds.': 'Indica da 0 a {1} secondi.',
        'Use at least the minimum and at most %d seconds.':
            'Almeno il valore minimo e al massimo {1} secondi.',
        'At most %d phrases of your own.': 'Al massimo {1} frasi tue.',
        'Turn on at least one signal, or turn the recognition off.':
            'Attiva almeno un segnale o disattiva il riconoscimento.',
        'Use at least 1 and at most the number of signals that are on.':
            'Almeno 1 e al massimo il numero di segnali attivi.',
        'Choose at least one effect, or only label the messages.':
            'Scegli almeno un effetto o etichetta soltanto i messaggi.',
        'Use 1 to %d messages a month.': 'Indica da 1 a {1} messaggi al mese.',
        'This step cannot be carried out here: the flow does not reach it, or it cannot run with this contact and data.':
            'Questo passaggio non può essere eseguito qui: il flusso non lo raggiunge oppure non può funzionare con questo contatto e questi dati.',
        'This number belongs to one of your contacts: choose the contact instead.':
            'Questo numero appartiene a uno dei Suoi contatti: scelga invece il contatto.',
        'Enter a phone number for the sample contact.':
            'Inserisca un numero di telefono per il contatto di esempio.',
        'A campaign has at most 20 labels.':
            'Una campagna ha al massimo 20 etichette.',
        'Unknown label.': 'Questa etichetta non esiste più.',
        'Choose 1 to 500 campaigns.': 'Scelga da 1 a 500 campagne.',
        'Choose a contact or sample data, not both.':
            'Scelga un contatto o dati di esempio, non entrambi.',
        'Name a campaign, or a template and its language.':
            'Indichi una campagna oppure un modello e la sua lingua.',
        'Nobody to take the sample from has a value for {{%s}}: choose another sample or add a fallback.':
            'Nessuna delle persone da cui prendere l’esempio ha un valore per {{{1}}}: scelga un altro esempio o aggiunga un valore di riserva.',
        'The text has an unknown placeholder. Choose one from the Insert menu, such as {{first_name}}.':
            'Il testo contiene un segnaposto sconosciuto. Ne scelga uno dal menu “Inserisci”, ad esempio {{first_name}}.',
        'Only {{contact.name}} and {{agent.name}} can be used as placeholders.':
            'Come segnaposto si possono usare solo {{contact.name}} e {{agent.name}}.',
        'Set the working hours: at least one day, each opening ending after it starts.':
            'Imposti l’orario di lavoro: almeno un giorno, ogni fine dopo il suo inizio.',
        'Choose İleti Merkezi, NetGSM or direct İYS access':
            'Scegli İleti Merkezi, NetGSM o l’accesso diretto a İYS',
        "Use the İYS code's digits": 'Inserisci le cifre del codice İYS',
        "Use the brand code's digits":
            'Inserisci le cifre del codice del marchio',
        'A MERSİS number has 16 digits': 'Un numero MERSİS ha 16 cifre',
        "Enter the company's trade name":
            'Inserisci la ragione sociale dell’azienda',
        'Use at most 200 characters': 'Usa al massimo 200 caratteri',
        'Use at most 120 characters': 'Usa al massimo 120 caratteri',
        "Enter the sole trader's name":
            'Inserisci il nome del titolare della ditta individuale',
        "Enter the sole trader's identity number":
            'Inserisci il numero di identità del titolare',
        'Enter a valid 11-digit identity number':
            'Inserisci un numero di identità valido di 11 cifre',
        'Choose at most 20 people': 'Scegli al massimo 20 persone',
        'Choose active members of the workspace':
            'Scegli membri attivi dell’area di lavoro',
        'Not a field of this provider': 'Non è un campo di questo fornitore',
        'Choose install, consented_only or dismissed':
            'Scegli install, consented_only o dismissed',
        'Say why the report is not sent':
            'Indica perché la comunicazione non viene inviata',
        'Say why (1–500 characters)': 'Indica il motivo (1–500 caratteri)',
        'Use a date (YYYY-MM-DD)': 'Inserisci una data (AAAA-MM-GG)',
        'The end is before the start': 'La fine è prima dell’inizio',
        'Export at most 366 days at a time':
            'Esporta al massimo 366 giorni alla volta',
        'Confirm that your customers were informed and that you have a legal basis for handing over your contacts and chats.':
            'Confermi che i Suoi clienti sono stati informati e che ha una base giuridica per trasferire contatti e chat.',
        'Rollout is all or workspaces.': 'L’ambito è all o workspaces.',
        'At most 1000 workspaces.': 'Al massimo 1000 spazi di lavoro.',
        'A workspace does not exist.': 'Uno spazio di lavoro non esiste.',
        'Name is required.': 'Il nome è obbligatorio.',
        'Name is limited to 200 characters.':
            'Il nome può avere al massimo 200 caratteri.',
        'Name is at most 120 characters.':
            'Il nome può avere al massimo 120 caratteri.',
        'Name is 1–120 characters.': 'Il nome deve avere da 1 a 120 caratteri.',
        'Too long.': 'Troppo lungo.',
        'Nothing to change': 'Nessuna modifica da applicare',
        'Text is required.': 'Il testo è obbligatorio.',
        'A title and a text are required':
            'Sono obbligatori un titolo e un testo',
        'A title is required': 'Il titolo è obbligatorio',
        'A text is required': 'Il testo è obbligatorio',
        'At most 1024 characters.': 'Al massimo 1024 caratteri.',
        'At most 500 characters': 'Al massimo 500 caratteri',
        'At most 200 characters': 'Al massimo 200 caratteri',
        'At most 2000 characters': 'Al massimo 2000 caratteri',
        'At most 4000 characters': 'Al massimo 4000 caratteri',
        'Use HH:MM': 'Usi il formato HH:MM',
        'Use HH:MM.': 'Usi il formato HH:MM.',
        'Use HH:MM (00:00–23:59).': 'Usi il formato HH:MM (00:00–23:59).',
        'Unknown time zone': 'Fuso orario sconosciuto',
        'Unknown time zone.': 'Fuso orario sconosciuto.',
        'Invalid cursor': 'Cursore non valido',
        'Invalid cursor.': 'Cursore non valido.',
        'Invalid filter.': 'Filtro non valido.',
        'Search is limited to 100 characters.':
            'La ricerca può avere al massimo 100 caratteri.',
        'Enter your name': 'Inserisca il Suo nome',
        'Enter a name.': 'Inserisca un nome.',
        'Enter a valid phone number.':
            'Inserisca un numero di telefono valido.',
        'Enter a valid e-mail address': 'Inserisca un indirizzo e-mail valido',
        'This is already your e-mail address':
            'Questo è già il Suo indirizzo e-mail',
        'Enter your password': 'Inserisca la password',
        'Current password is incorrect': 'La password attuale non è corretta',
        'Use at least 12 characters': 'Usi almeno 12 caratteri',
        'Use at most 256 characters': 'Usi al massimo 256 caratteri',
        'This password is too common': 'Questa password è troppo comune',
        'Do not use your e-mail address in your password':
            'Non usi il Suo indirizzo e-mail nella password',
        'Use more varied characters': 'Usi caratteri più vari',
        'Enter the code from your authenticator app':
            'Inserisca il codice dell’app di autenticazione',
        'Enter either an authenticator code or a recovery code':
            'Inserisca un codice di autenticazione o un codice di recupero',
        'The code is incorrect. Check the time on your phone and try again.':
            'Il codice non è corretto. Controlli l’ora sul telefono e riprovi.',
        'Name the passkey (at most 64 characters)':
            'Dia un nome alla passkey (al massimo 64 caratteri)',
        'The passkey request expired. Try again.':
            'La richiesta della passkey è scaduta. Riprovi.',
        'The passkey could not be verified. Try again.':
            'Non è stato possibile verificare la passkey. Riprovi.',
        'The passkey must verify you (PIN, fingerprint or face).':
            'La passkey deve verificare la Sua identità (PIN, impronta digitale o volto).',
        'This sign-up link expired. Start again with GitHub, Google or Apple.':
            'Questo link di registrazione è scaduto. Ricominci con GitHub, Google o Apple.',
        'Use 3–30 lowercase letters, digits or single hyphens inside':
            'Usi da 3 a 30 lettere minuscole, cifre o singoli trattini interni',
        'The file is empty.': 'Il file è vuoto.',
        'The file is larger than %d MB.': 'Il file supera {1} MB.',
        'This file type is limited to %d MB.':
            'Questo tipo di file può avere al massimo {1} MB.',
        'WhatsApp does not accept this file type.':
            'WhatsApp non accetta questo tipo di file.',
        'The upload could not be read.':
            'Non è stato possibile leggere il caricamento.',
        'The media library is not available.':
            'La libreria multimediale non è disponibile.',
        'A file name is required.': 'Il nome del file è obbligatorio.',
        'The logo must be a PNG, JPEG, WebP or SVG image.':
            'Il logo deve essere un’immagine PNG, JPEG, WebP o SVG.',
        'Web pages and SVG files cannot be stored in the library.':
            'Le pagine web e i file SVG non possono essere salvati nella libreria.',
        'This file is not a JPEG, PNG, WebP or GIF image.':
            'Questo file non è un’immagine JPEG, PNG, WebP o GIF.',
        'The library keeps images, videos, audio and documents (PDF, Office, text).':
            'La libreria conserva immagini, video, audio e documenti (PDF, Office, testo).',
        'Library files are limited to 100 MB.':
            'I file della libreria possono avere al massimo 100 MB.',
        'This kind of media cannot come from the library.':
            'Questo tipo di media non può provenire dalla libreria.',
        '%q is %.1f MB; WhatsApp accepts %s.':
            '“{1}” è di {2} MB; WhatsApp accetta al massimo {3}.',
        '%q is larger than %d pixels on an edge, which WhatsApp refuses.':
            '“{1}” supera {2} pixel su un lato, e WhatsApp lo rifiuta.',
        '%q is a GIF: WhatsApp does not take GIF images (an animated one would show a single still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            '“{1}” è una GIF: WhatsApp non accetta immagini GIF (una animata mostrerebbe un solo fotogramma fisso). Inviala come video MP4 o salvala come JPEG o PNG.',
        '%q could not be read as an image when it was uploaded, so it cannot be prepared for WhatsApp.':
            '“{1}” non è stato letto come immagine al caricamento, quindi non può essere preparato per WhatsApp.',
        '%q is %d×%d pixels; images of up to %d megapixels are prepared for WhatsApp.':
            '“{1}” è di {2}×{3} pixel; per WhatsApp si preparano immagini fino a {4} megapixel.',
        'Animated GIFs cannot be sent as WhatsApp images (WhatsApp would show one still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Le GIF animate non possono essere inviate come immagini WhatsApp (WhatsApp mostrerebbe un solo fotogramma fisso). Inviala come video MP4 o salvala come JPEG o PNG.',
        'GIF images cannot be sent as WhatsApp images. Save it as a JPEG or PNG.':
            'Le immagini GIF non possono essere inviate come immagini WhatsApp. Salvala come JPEG o PNG.',
        'Animated WebP images cannot be sent as WhatsApp images. Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Le immagini WebP animate non possono essere inviate come immagini WhatsApp. Inviala come video MP4 o salvala come JPEG o PNG.',
        'This file is not a JPEG, PNG or WebP image.':
            'Questo file non è un’immagine JPEG, PNG o WebP.',
        'The image could not be read.': 'Impossibile leggere l’immagine.',
        'The image is %d×%d pixels; images of up to %d megapixels are converted for WhatsApp.':
            'L’immagine è di {1}×{2} pixel; per WhatsApp si convertono immagini fino a {3} megapixel.',
        'The image is larger than 100 MB.': 'L’immagine supera i 100 MB.',
        'The image could not be made small enough for WhatsApp.':
            'Impossibile ridurre l’immagine abbastanza per WhatsApp.',
        'Template examples are images, videos or documents.':
            'Gli esempi dei modelli sono immagini, video o documenti.',
        'A name of 1 to 240 characters is required.':
            'È obbligatorio un nome da 1 a 240 caratteri.',
        'A folder name is at most 120 characters.':
            'Il nome della cartella può avere al massimo 120 caratteri.',
        'A tag is at most 40 characters.':
            'Un tag può avere al massimo 40 caratteri.',
        'At most 20 tags.': 'Al massimo 20 tag.',
        'This library file does not exist or is not shared with you.':
            'Questo file della libreria non esiste o non è condiviso con Lei.',
        'Unknown segment.': 'Segmento sconosciuto.',
        'Unknown group.': 'Gruppo sconosciuto.',
        'Unknown tag.': 'Tag sconosciuto.',
        'Choose a tag.': 'Scelga un tag.',
        'Choose a group.': 'Scelga un gruppo.',
        'Note is empty.': 'La nota è vuota.',
        'Note is limited to 500 characters.':
            'La nota può avere al massimo 500 caratteri.',
        'E-mail address is not valid.': 'L’indirizzo e-mail non è valido.',
        'Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.':
            'Inserisca un numero di telefono valido: come si compone nel suo paese o con il prefisso internazionale, ad es. +905551112233.',
        'A tag cannot be merged with itself.':
            'Un tag non può essere unito a se stesso.',
        'A contact cannot be merged with itself.':
            'Un contatto non può essere unito a se stesso.',
        'At most 50 extra attributes.': 'Al massimo 50 attributi aggiuntivi.',
        'Attribute names are 1–60 characters, values up to 1000.':
            'I nomi degli attributi hanno da 1 a 60 caratteri, i valori fino a 1000.',
        'At most 50 tags per contact.': 'Al massimo 50 tag per contatto.',
        'Tags are 1–60 characters.': 'I tag hanno da 1 a 60 caratteri.',
        'The contact type is at most 60 characters.':
            'Il tipo di contatto può avere al massimo 60 caratteri.',
        'Upload a CSV (.csv) or Excel (.xlsx) file.':
            'Carichi un file CSV (.csv) o Excel (.xlsx).',
        'Could not read a header row from the file.':
            'Non è stato possibile leggere una riga di intestazione dal file.',
        'The file has more than %d columns.': 'Il file ha più di {1} colonne.',
        'The file is not UTF-8 encoded; save it as "CSV UTF-8".':
            'Il file non è codificato in UTF-8; lo salvi come "CSV UTF-8".',
        'Every column needs a unique, non-empty header.':
            'Ogni colonna richiede un’intestazione univoca e non vuota.',
        'The file is not valid CSV near row %d.':
            'Il file non è un CSV valido vicino alla riga {1}.',
        'The file has a header but no rows.':
            'Il file ha un’intestazione ma nessuna riga.',
        'Choose the column that holds phone numbers.':
            'Scelga la colonna che contiene i numeri di telefono.',
        'Column %q is not in the file.':
            'La colonna “{1}” non è presente nel file.',
        'A bulk action is limited to %d contacts. Narrow the selection.':
            'Un’azione di massa è limitata a {1} contatti. Restringa la selezione.',
        'The file is not a readable Excel workbook (.xlsx).':
            'Il file non è una cartella di lavoro Excel (.xlsx) leggibile.',
        'The workbook has no worksheets.':
            'La cartella di lavoro non contiene fogli.',
        'The first worksheet could not be read.':
            'Non è stato possibile leggere il primo foglio.',
        'Reason is limited to 500 characters.':
            'Il motivo può avere al massimo 500 caratteri.',
        '%q is also a stop word.': 'Anche “{1}” è una parola di arresto.',
        'At most %d entries.': 'Al massimo {1} voci.',
        'Entries are 1–%d characters and contain a letter or digit.':
            'Le voci hanno da 1 a {1} caratteri e contengono una lettera o una cifra.',
        'Messages are limited to %d characters.':
            'I messaggi possono avere al massimo {1} caratteri.',
        'Write the confirmation message or turn confirmations off.':
            'Scriva il messaggio di conferma o disattivi le conferme.',
        'Text is limited to 4096 characters.':
            'Il testo può avere al massimo 4096 caratteri.',
        'Captions are limited to 1024 characters.':
            'Le didascalie possono avere al massimo 1024 caratteri.',
        'Audio and stickers cannot have a caption.':
            'Audio e sticker non possono avere una didascalia.',
        'Choose an active user who can read conversations.':
            'Scelga un utente attivo che possa leggere le conversazioni.',
        'A note has 1 to 4000 characters.':
            'Una nota ha da 1 a 4000 caratteri.',
        "This template is not available on the conversation's WhatsApp account.":
            'Questo modello non è disponibile sull’account WhatsApp della conversazione.',
        '{{%s}} is empty for this contact; type a value or add a fallback.':
            '{{{1}}} è vuoto per questo contatto; inserisca un valore o aggiunga un valore di riserva.',
        'This message is not in the conversation.':
            'Questo messaggio non fa parte della conversazione.',
        'This message has not reached WhatsApp yet; react once it is sent.':
            'Questo messaggio non è ancora arrivato a WhatsApp; reagisca dopo l’invio.',
        "No template with this name and language on the sender's account; sync templates first.":
            'Nessun modello con questo nome e questa lingua sull’account del mittente; sincronizzi prima i modelli.',
        'The template parameters are malformed.':
            'I parametri del modello non sono validi.',
        'Template name and language are required.':
            'Nome e lingua del modello sono obbligatori.',
        'Audience is required.': 'Il pubblico è obbligatorio.',
        'Invalid audience.': 'Pubblico non valido.',
        'Choose at least one contact.': 'Scelga almeno un contatto.',
        'A contact list audience has at most %d contacts.':
            'Un pubblico basato su un elenco di contatti ha al massimo {1} contatti.',
        'A follow-up campaign takes at most %d contacts; narrow the selection.':
            'Una campagna di follow-up accetta al massimo {1} contatti; restringa la selezione.',
        'The selection has no contacts.': 'La selezione non contiene contatti.',
        'Choose the tag or group.': 'Scelga il tag o il gruppo.',
        'Choose the earlier campaign.': 'Scelga la campagna precedente.',
        'Choose at least one reason the customers were not reached.':
            'Scelga almeno un motivo per cui i clienti non sono stati raggiunti.',
        'Unknown campaign.': 'Campagna sconosciuta.',
        'Unknown phone number.': 'Numero di telefono sconosciuto.',
        "The campaign's phone number no longer exists.":
            'Il numero di telefono della campagna non esiste più.',
        "The template does not exist on the sender's account; sync templates first.":
            'Il modello non esiste sull’account del mittente; sincronizzi prima i modelli.',
        'The template is %s; only approved templates can be sent.':
            'Lo stato del modello è {1}; si possono inviare solo modelli approvati.',
        'The template needs a value for {{%s}}.':
            'Il modello richiede un valore per {{{1}}}.',
        'This template has no media header; remove the header media.':
            'Questo modello non ha un’intestazione multimediale; rimuova il media dell’intestazione.',
        'This template has a location header: give the latitude and longitude.':
            'Questo modello ha un’intestazione con posizione: indichi latitudine e longitudine.',
        'Latitude is a number between -90 and 90.':
            'La latitudine è un numero tra -90 e 90.',
        'Longitude is a number between -180 and 180.':
            'La longitudine è un numero tra -180 e 180.',
        'This authentication template needs the one-time code.':
            'Questo modello di autenticazione richiede il codice monouso.',
        'The code is at most %d characters.':
            'Il codice può avere al massimo {1} caratteri.',
        'This template has a copy code button: give the code.':
            'Questo modello ha un pulsante per copiare il codice: indichi il codice.',
        'A limited-time offer needs the time the offer ends.':
            'Un’offerta a tempo limitato richiede l’ora di fine dell’offerta.',
        'This carousel has %d cards: fill each of them.':
            'Questo carosello ha {1} schede: le compili tutte.',
        'Media links must use https.': 'I link ai media devono usare https.',
        'Unknown offer.': 'Offerta sconosciuta.',
        'The offer %q has ended; choose a running or upcoming offer.':
            'L’offerta “{1}” è terminata; scelga un’offerta in corso o futura.',
        'The campaign is %s; only finished campaigns (completed, cancelled or failed) can be targeted again.':
            'Solo le campagne concluse (completate, annullate o non riuscite) possono essere usate di nuovo come destinatari.',
        'The window is 20–10000 sends.': 'La finestra è di 20–10000 invii.',
        'The minimum is between 1 and the window.':
            'Il minimo è compreso tra 1 e la finestra.',
        'The rate is a percentage above 0.':
            'Il tasso è una percentuale maggiore di 0.',
        'The attribution window is 1–30 days.':
            'La finestra di attribuzione è di 1–30 giorni.',
        'The rate cap is between 0 and 1000 messages per second.':
            'Il limite di velocità è compreso tra 0 e 1000 messaggi al secondo.',
        'Use a public https:// address.': 'Usi un indirizzo https:// pubblico.',
        'Use a full web address (https://…).':
            'Usi un indirizzo web completo (https://…).',
        'The title is required (at most 120 characters).':
            'Il titolo è obbligatorio (al massimo 120 caratteri).',
        'The description is at most 2000 characters.':
            'La descrizione può avere al massimo 2000 caratteri.',
        'The discount is at most 60 characters.':
            'Lo sconto può avere al massimo 60 caratteri.',
        'The product is at most 200 characters.':
            'Il prodotto può avere al massimo 200 caratteri.',
        'Give the start and the end of the offer.':
            'Indichi l’inizio e la fine dell’offerta.',
        'The offer must end after it starts.':
            'L’offerta deve terminare dopo l’inizio.',
        'The offer must end in the future.':
            'L’offerta deve terminare in futuro.',
        'The coupon code is at most 20 characters.':
            'Il codice coupon può avere al massimo 20 caratteri.',
        'Unknown template.': 'Modello sconosciuto.',
        'Limited-time offer templates take coupon codes of at most 15 characters.':
            'I modelli di offerta a tempo limitato accettano codici coupon di al massimo 15 caratteri.',
        'A template with this name and language exists already. Choose another name.':
            'Esiste già un modello con questo nome e questa lingua. Scelga un altro nome.',
        'Use lowercase letters, digits and underscores.':
            'Usi lettere minuscole, cifre e trattini bassi.',
        'A BODY component is required.': 'È obbligatorio un componente BODY.',
        'The body text is required.': 'Il testo del corpo è obbligatorio.',
        'The body is at most %d characters here.':
            'Qui il corpo può avere al massimo {1} caratteri.',
        'Meta needs a sample value for every variable.':
            'Meta richiede un valore di esempio per ogni variabile.',
        'Meta needs a sample value for {{%s}}.':
            'Meta richiede un valore di esempio per {{{1}}}.',
        "Meta needs a sample value for the URL's variable.":
            'Meta richiede un valore di esempio per la variabile dell’URL.',
        'Numbered variables must run {{1}}, {{2}}, {{3}} … without gaps.':
            'Le variabili numerate devono seguire {{1}}, {{2}}, {{3}} … senza interruzioni.',
        'A text header needs its text.':
            'Un’intestazione di testo richiede il suo testo.',
        'A text header is at most %d characters.':
            'Un’intestazione di testo può avere al massimo {1} caratteri.',
        'A text header has at most one variable.':
            'Un’intestazione di testo ha al massimo una variabile.',
        'Meta reviews media headers with a sample file: upload one.':
            'Meta verifica le intestazioni multimediali con un file di esempio: ne carichi uno.',
        'A footer needs its text (or remove the footer).':
            'Un piè di pagina richiede il suo testo (oppure rimuova il piè di pagina).',
        'The footer is at most %d characters.':
            'Il piè di pagina può avere al massimo {1} caratteri.',
        'The body cannot start or end with a variable: write some text before and after it.':
            'Il testo non può iniziare o finire con una variabile: scriva qualcosa prima e dopo.',
        'The footer cannot contain variables.':
            'Il piè di pagina non può contenere variabili.',
        'Add at least one button (or remove the buttons).':
            'Aggiunga almeno un pulsante (oppure rimuova i pulsanti).',
        'A template has at most %d buttons.':
            'Un modello ha al massimo {1} pulsanti.',
        'Keep quick reply buttons together: all of them before or after the other buttons.':
            'Tenga insieme i pulsanti di risposta rapida: tutti prima o tutti dopo gli altri pulsanti.',
        'The button needs a label.': 'Il pulsante richiede un’etichetta.',
        'A button label is at most %d characters.':
            'L’etichetta di un pulsante può avere al massimo {1} caratteri.',
        'Enter the phone number to call (at most %d characters).':
            'Inserisca il numero di telefono da chiamare (al massimo {1} caratteri).',
        'A copy code button needs a sample code.':
            'Un pulsante per copiare il codice richiede un codice di esempio.',
        'Enter the web address (at most %d characters).':
            'Inserisca l’indirizzo web (al massimo {1} caratteri).',
        'Enter a full web address starting with https://.':
            'Inserisca un indirizzo web completo che inizi con https://.',
        'A URL has at most one variable, at its very end (e.g. https://shop.example/{{1}}).':
            'Un URL ha al massimo una variabile, alla fine (ad es. https://shop.example/{{1}}).',
        'Every card needs an image or video header.':
            'Ogni scheda richiede un’intestazione con immagine o video.',
        'Upload a sample image or video for the card.':
            'Carichi un’immagine o un video di esempio per la scheda.',
        'All cards use the same header type (all images or all videos).':
            'Tutte le schede usano lo stesso tipo di intestazione (tutte immagini o tutti video).',
        'Card body text goes on every card or on none.':
            'Il testo del corpo va su tutte le schede o su nessuna.',
        'All cards have the same buttons, in the same order.':
            'Tutte le schede hanno gli stessi pulsanti, nello stesso ordine.',
        'Use the Android package name, e.g. com.example.app.':
            'Usi il nome del pacchetto Android, ad es. com.example.app.',
        'The app signature hash is 11 characters (letters, digits, + / =).':
            'L’hash della firma dell’app ha 11 caratteri (lettere, cifre, + / =).',
        'App ID must be numeric.': 'L’App ID deve essere numerico.',
        'WhatsApp Business Account ID must be numeric.':
            'L’ID dell’account WhatsApp Business deve essere numerico.',
        'The App secret is required (Meta app → App settings → Basic).':
            'L’App secret è obbligatorio (app Meta → Impostazioni app → Di base).',
        'Access token looks too short.':
            'Il token di accesso sembra troppo corto.',
        'The PIN is 6 digits.': 'Il PIN ha 6 cifre.',
        'The rate card was not imported: ':
            'Il listino prezzi non è stato importato: ',
        'Finish the setup before enabling: ':
            'Completi la configurazione prima di attivare: ',
        'A step refers to a group that does not exist.':
            'Un passaggio fa riferimento a un gruppo che non esiste.',
        'The window must end at another time than it starts.':
            'La finestra deve terminare a un orario diverso da quello di inizio.',
        'Quiet hours must end at another time than they start.':
            'Le ore di silenzio devono terminare a un orario diverso da quello di inizio.',
        'Choose at least one day.': 'Scelga almeno un giorno.',
        'Choose at least one event.': 'Scelga almeno un evento.',
        'Enter a valid URL.': 'Inserisca un URL valido.',
        'This destination is not allowed: ':
            'Questa destinazione non è consentita: ',
        'The host name could not be resolved.':
            'Non è stato possibile risolvere il nome host.',
        'This plan cannot be requested':
            'Questo piano non può essere richiesto',
        'The workspace is on this plan already':
            'Lo spazio di lavoro ha già questo piano',
        'This plan cannot be chosen.': 'Questo piano non può essere scelto.',
        'The workspace is on this plan, contact tier and cycle already.':
            'Lo spazio di lavoro ha già questo piano, questa fascia di contatti e questo ciclo.',
        'The message balance is retired: every company pays Meta for its messages itself.':
            'Il saldo messaggi è stato ritirato: ogni azienda paga i propri messaggi direttamente a Meta.',
        "A company's tax number (VKN) has 10 digits.":
            'Il codice fiscale di un’azienda (VKN) ha 10 cifre.',
        'Enter the tax office.': 'Inserisca l’ufficio delle imposte.',
        'Enter a valid 11-digit Turkish identity number (TCKN).':
            'Inserisca un numero di identità turco (TCKN) valido di 11 cifre.',
        'Enter the company title or the full name.':
            'Inserisca la ragione sociale o il nome completo.',
        'Enter the invoice address.': 'Inserisca l’indirizzo di fatturazione.',
        'Enter the e-mail address invoices go to.':
            'Inserisca l’indirizzo e-mail a cui inviare le fatture.',
        'There is no such code.': 'Questo codice non esiste.',
        'Write a short subject': 'Scriva un oggetto breve',
        'Describe the problem or the question':
            'Descriva il problema o la domanda',
        'Write a reply': 'Scriva una risposta',
        'Choose one of the categories': 'Scelga una delle categorie',
        'Unknown category': 'Categoria sconosciuta',
        'At most %d files per message': 'Al massimo {1} file per messaggio',
        'An attachment was not found or was sent already; upload it again':
            'Un allegato non è stato trovato o è già stato inviato; lo carichi di nuovo',
        'Accept every declaration: ': 'Accetti tutte le dichiarazioni: ',
        'Give a reason (at most 500 characters)':
            'Indichi un motivo (al massimo 500 caratteri)',
        'Grant between 1 and 1,000,000,000 credits':
            'Assegni da 1 a 1.000.000.000 crediti',
        'Adjust by a whole number of credits other than 0':
            'Modifichi di un numero intero di crediti diverso da 0',
        'Between 1 and 1,000,000,000 credits, or null':
            'Da 1 a 1.000.000.000 crediti, oppure null',
        'Between 1 and 10,000,000 messages a day, or null':
            'Da 1 a 10.000.000 messaggi al giorno, oppure null',
        'A whole number of credits from 0 to 1,000,000':
            'Un numero intero di crediti da 0 a 1.000.000',
        'The range is at most %d days':
            'L’intervallo è al massimo di {1} giorni',
        'from is after to': 'from è successivo a to',
        'Unknown phone number': 'Numero di telefono sconosciuto',
        'The plan does not include the partner feature':
            'Il piano non include la funzione partner',
        'The plan does not include the public API':
            'Il piano non include l’API pubblica',
        'The applicant does not own this workspace':
            'Il richiedente non è il proprietario di questo spazio di lavoro',
        "Choose one of the applicant's workspaces":
            'Scelga uno degli spazi di lavoro del richiedente',
        'Give the applicant a reason': 'Indichi un motivo al richiedente',
        'Give the company a reason': 'Indichi un motivo all’azienda',
        'An account with this e-mail address already exists. Sign in, or reset your password.':
            'Esiste già un account con questo indirizzo e-mail. Acceda oppure reimposti la password.',
        'This verification link is invalid or was already used.':
            'Questo link di verifica non è valido o è già stato usato.',
        'This verification link has expired. Request a new one.':
            'Questo link di verifica è scaduto. Ne richieda uno nuovo.',
        "Enter your company's name": 'Inserisca il nome della Sua azienda',
        'This address is already taken': 'Questo indirizzo è già in uso',
        'This address is reserved': 'Questo indirizzo è riservato',
        'Passkeys are not available at this address. Sign in with your password.':
            'Le passkey non sono disponibili a questo indirizzo. Acceda con la password.',
        "The authenticator's answer could not be read. Try again.":
            'Non è stato possibile leggere la risposta dell’autenticatore. Riprovi.',
        'This sign-in method is not available.':
            'Questo metodo di accesso non è disponibile.',
        'This sign-in attempt expired or was already used. Start again.':
            'Questo tentativo di accesso è scaduto o è già stato usato. Ricominci.',
        'The provider did not confirm the sign-in. Try again.':
            'Il provider non ha confermato l’accesso. Riprovi.',
        'Unknown sector.': 'Settore sconosciuto.',
        'Choose immediate, hourly or daily.':
            'Scelga immediato, ogni ora o giornaliero.',
        'Write a message of at most %d characters':
            'Scriva un messaggio di al massimo {1} caratteri',
        'The title is at most 200 characters':
            'Il titolo può avere al massimo 200 caratteri',
        'The saved segment is no longer valid: ':
            'Il segmento salvato non è più valido: ',
        'Unknown contact field %q.': 'Campo contatto sconosciuto: “{1}”.',
        'definition is empty': 'la definizione è vuota',
        'a group needs at least one rule':
            'un gruppo richiede almeno una regola',
        'must be a string': 'deve essere una stringa',
        'must be a whole number of days between 1 and 3650':
            'deve essere un numero intero di giorni tra 1 e 3650',
        'must be a date (2026-01-31) or RFC 3339 time':
            'deve essere una data (2026-01-31) o un orario RFC 3339',
        'Choose contacts either by ids or by filter.':
            'Scelga i contatti tramite ID oppure tramite filtro.',
        "Choose exactly one audience: a segment, a group, a tag, all contacts, a previous campaign's unreached customers or a list of contacts.":
            'Scelga esattamente un pubblico: un segmento, un gruppo, un tag, tutti i contatti, i clienti non raggiunti di una campagna precedente o un elenco di contatti.',
        'Window must be between 1 and 10000 (0 = automatic).':
            'La finestra deve essere compresa tra 1 e 10000 (0 = automatica).',
        'This template has a %s header: add the %s (upload or https link).':
            'L’intestazione di questo modello contiene {1}: carichi il file o inserisca un link https.',
        "This template's header is a %s, not a %s.":
            'L’intestazione di questo modello è di tipo {1}, non {2}.',
        'Templates with a %s header are not supported.':
            'I modelli con intestazione {1} non sono supportati.',
        'Button %d needs the end of its web address.':
            'Il pulsante {1} richiede la parte finale del suo indirizzo web.',
        'At most 50 buttons can be mapped.':
            'Si possono associare al massimo 50 pulsanti.',
        'Button payloads are 1–256 characters.':
            'I payload dei pulsanti hanno da 1 a 256 caratteri.',
        'Each button is positive, negative or neutral.':
            'Ogni pulsante è positivo, negativo o neutro.',
        'Each quick reply maps to positive, negative or neutral.':
            'Ogni risposta rapida corrisponde a positivo, negativo o neutro.',
        'Choose the attribute.': 'Scelga l’attributo.',
        'Choose red, yellow or off.': 'Scelga rosso, giallo o disattivato.',
        'Category must be MARKETING, UTILITY or AUTHENTICATION.':
            'La categoria deve essere MARKETING, UTILITY o AUTHENTICATION.',
        'Language code is required, e.g. en_US.':
            'Il codice lingua è obbligatorio, ad es. en_US.',
        'Connect a WhatsApp account first.':
            'Colleghi prima un account WhatsApp.',
        'This workspace has several WhatsApp accounts: choose one.':
            'Questo spazio di lavoro ha più account WhatsApp: ne scelga uno.',
        'A template has at most one %s component.':
            'Un modello ha al massimo un componente {1}.',
        'A template is either a carousel or a limited-time offer, not both.':
            'Un modello è un carosello o un’offerta a tempo limitato, non entrambi.',
        'A limited-time offer needs a URL button (and optionally a copy code button).':
            'Un’offerta a tempo limitato richiede un pulsante URL (e facoltativamente un pulsante per copiare il codice).',
        '{{%s}}: named variables use lowercase letters, digits and underscores, e.g. {{first_name}}.':
            '{{{1}}}: le variabili con nome usano lettere minuscole, cifre e trattini bassi, ad es. {{first_name}}.',
        '{{%s}}: numbered templates use {{1}}, {{2}} …; switch the variable format to named for {{%s}}.':
            '{{{1}}}: nei modelli numerati le variabili sono numerate in ordine; per usare nomi, imposti il formato delle variabili su “con nome”.',
        'Give %d sample value(s), one per variable (got %d).':
            'Inserisca un valore di esempio per ogni variabile: ne servono {1}, ne sono stati inseriti {2}.',
        "A limited-time offer's header is an image or a video.":
            'L’intestazione di un’offerta a tempo limitato è un’immagine o un video.',
        'Location headers are for utility and marketing templates only.':
            'Le intestazioni con posizione sono solo per i modelli di utilità e marketing.',
        'Limited-time offer templates cannot have a footer.':
            'I modelli di offerta a tempo limitato non possono avere un piè di pagina.',
        'Carousel templates have a message body and cards only, no footer.':
            'I modelli carosello hanno solo il corpo del messaggio e le schede, senza piè di pagina.',
        'In a carousel, buttons belong to the cards.':
            'In un carosello i pulsanti appartengono alle schede.',
        'A limited-time offer has a copy code button and a URL button only.':
            'Un’offerta a tempo limitato ha solo un pulsante per copiare il codice e un pulsante URL.',
        'A template has at most %d %s button(s).':
            'Un modello ha al massimo {1} pulsanti di tipo {2}.',
        'A limited-time offer needs exactly one URL button.':
            'Un’offerta a tempo limitato richiede esattamente un pulsante URL.',
        'The call button stays active between 1440 minutes (1 day) and 43200 (30 days).':
            'Il pulsante di chiamata resta attivo tra 1440 minuti (1 giorno) e 43200 (30 giorni).',
        'One-time password buttons are for AUTHENTICATION templates only.':
            'I pulsanti per password monouso sono solo per i modelli AUTHENTICATION.',
        'The offer needs its short text (e.g. "Expiring offer!").':
            'L’offerta richiede il suo testo breve (ad es. "Offerta in scadenza!").',
        'The offer text is at most %d characters.':
            'Il testo dell’offerta può avere al massimo {1} caratteri.',
        'A carousel has %d to %d cards.':
            'Un carosello ha da {1} a {2} schede.',
        "A card's header is an image or a video.":
            'L’intestazione di una scheda è un’immagine o un video.',
        'A card has 1 to %d buttons (or none).':
            'Una scheda ha al massimo {1} pulsanti.',
        'Card buttons are quick reply, URL or phone number buttons.':
            'I pulsanti delle schede sono pulsanti di risposta rapida, URL o numero di telefono.',
        'An authentication template needs its one-time password button.':
            'Un modello di autenticazione richiede il pulsante per la password monouso.',
        'The code expires after 1 to 90 minutes.':
            'Il codice scade dopo 1–90 minuti.',
        'The autofill label is at most %d characters.':
            'L’etichetta di compilazione automatica può avere al massimo {1} caratteri.',
        'Name 1 to %d Android apps (package name and signature hash).':
            'Indichi da 1 a {1} app Android (nome del pacchetto e hash della firma).',
        "Zero-tap needs Meta's zero-tap terms to be accepted.":
            'Lo zero-tap richiede l’accettazione dei termini zero-tap di Meta.',
        'Template examples are JPEG, PNG or WebP images, MP4 videos or PDF documents.':
            'Gli esempi dei modelli sono immagini JPEG, PNG o WebP, video MP4 o documenti PDF.',
        'Add the App ID to this WhatsApp account (Channels → Edit) to create media templates.':
            'Aggiunga l’App ID a questo account WhatsApp (Canali → Modifica) per creare modelli multimediali.',
        'Meta rejected the file: ': 'Meta ha rifiutato il file: ',
        'The offer must end in the future (or end it now with status expired).':
            'L’offerta deve terminare in futuro (oppure la termini ora con lo stato expired).',
        'Template is %s; only approved templates can be sent.':
            'Stato del modello: {1}. Si possono inviare solo modelli approvati.',
        'The customer has not written to this number in the last 24 hours; only approved templates can be sent.':
            'Il cliente non ha scritto a questo numero nelle ultime 24 ore; si possono inviare solo modelli approvati.',
        'Recipient must be a phone number in international format, e.g. +905551112233.':
            'Il destinatario deve essere un numero di telefono in formato internazionale, ad es. +905551112233.',
        'Stickers cannot come from the library.':
            'Gli sticker non possono provenire dalla libreria.',
        'The library file of this message was deleted.':
            'Il file della libreria di questo messaggio è stato eliminato.',
        '%q cannot be sent as WhatsApp %s: WhatsApp accepts %s.':
            '“{1}” non può essere inviato come {2} su WhatsApp. WhatsApp accetta: {3}.',
        "Connecting through Messora's Meta app is not available.":
            'La connessione tramite l’app Meta di Messora non è disponibile.',
        "The code from Meta's popup is missing.":
            'Manca il codice della finestra popup di Meta.',
        'Phone number ID must be numeric.':
            'L’ID del numero di telefono deve essere numerico.',
        'Business ID must be numeric.': 'Il Business ID deve essere numerico.',
        'Turning the Tech Provider on needs the App ID, the App secret and the Embedded Signup configuration ID.':
            'Per attivare il Tech Provider servono l’App ID, l’App secret e l’ID di configurazione dell’Embedded Signup.',
        'This value looks too short (at least %d characters, no spaces).':
            'Questo valore sembra troppo corto (almeno {1} caratteri, senza spazi).',
        'This value looks too short (at least 8 characters, no spaces).':
            'Questo valore sembra troppo corto (almeno 8 caratteri, senza spazi).',
        'Credentials in the URL are not supported; verify requests with the signature instead.':
            'Le credenziali nell’URL non sono supportate; verifichi le richieste con la firma.',
        'The URL must not contain a fragment (#…).':
            'L’URL non deve contenere un frammento (#…).',
        'The overlap must be between 0 and %d hours.':
            'Il periodo in cui la vecchia chiave resta valida deve essere compreso tra 0 e {1} ore.',
        'Unknown event type %q.': 'Tipo di evento sconosciuto: “{1}”.',
        'The API key looks wrong (8–500 characters, no spaces).':
            'La chiave API non sembra corretta (8–500 caratteri, senza spazi).',
        'Name is required (at most 120 characters).':
            'Il nome è obbligatorio (al massimo 120 caratteri).',
        'A price for this model pattern and date already exists; edit it instead.':
            'Esiste già un prezzo per questo pattern di modello e questa data; lo modifichi.',
        'A price for this model pattern and date already exists.':
            'Esiste già un prezzo per questo pattern di modello e questa data.',
        'The system prompt is limited to %d characters.':
            'Il prompt di sistema può avere al massimo {1} caratteri.',
        'Model id is too long.': 'L’ID del modello è troppo lungo.',
        'The confidence threshold is between 0 and 1.':
            'La soglia di confidenza è compresa tra 0 e 1.',
        'Intents use lowercase letters, digits and underscores (at most 40).':
            'Gli intenti usano lettere minuscole, cifre e trattini bassi (al massimo 40).',
        'At most 50 critical intents.': 'Al massimo 50 intenti critici.',
        '%q has an unknown type %q.':
            'Il tipo del campo “{1}” è sconosciuto: “{2}”.',
        'The name field is text.': 'Il campo del nome è di tipo testo.',
        'Options are limited to 100 characters.':
            'Le opzioni possono avere al massimo 100 caratteri.',
        '%q needs 1–50 options.': 'Inserisca da 1 a 50 opzioni per “{1}”.',
        '%q is not a contact field or a custom attribute (attr:<key>).':
            '“{1}” non è un campo contatto né un attributo personalizzato.',
        '%q is listed twice.': '“{1}” è presente due volte.',
        'Labels are limited to 120 characters.':
            'Le etichette possono avere al massimo 120 caratteri.',
        '%q looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); the AI may not ask for it.':
            '“{1}” sembra una categoria particolare di dati personali o un’informazione segreta (salute, convinzioni, numeri di identità o di carta, password …); l’assistente Ora non può richiederla.',
        'At most 50 fields.': 'Al massimo 50 campi.',
        'Texts are limited to 1000 characters.':
            'I testi possono avere al massimo 1000 caratteri.',
        'Write the AI disclosure in at least one language.':
            'Scriva l’informativa sull’IA in almeno una lingua.',
        'Between 1 and 1000 AI replies per conversation and hour.':
            'Da 1 a 1000 risposte di Ora per conversazione e ora.',
        'Between 2 and %d messages.': 'Tra 2 e {1} messaggi.',
        "Messora's own keys cannot be DeepSeek keys.":
            'Le chiavi di Messora non possono essere chiavi DeepSeek.',
        'Choose active members who can open the AI settings.':
            'Scelga membri attivi che possono aprire le impostazioni Ora.',
        'Messora AI answers; a provider cannot be chosen.':
            'Risponde Ora; non è possibile scegliere un fornitore.',
        'Messora AI answers; a model cannot be chosen.':
            'Risponde Ora; non è possibile scegliere un modello.',
        'A DeepSeek key cannot serve Messora AI; choose another key.':
            'Una chiave DeepSeek non può servire Ora; scelga un’altra chiave.',
        'Choose the default model of the provider.':
            'Scelga il modello predefinito del provider.',
        'Choose the provider of the default model.':
            'Scelga il provider del modello predefinito.',
        "Choose the assistant's model.": 'Scelga il modello di Ora.',
        "Choose the provider of the assistant's model.":
            'Scelga il provider del modello di Ora.',
        'This number already has an AI profile.':
            'Questo numero ha già un profilo Ora.',
        'Use a model id, or a prefix ending in * (letters, digits and . _ : / @ -).':
            'Usi un ID di modello o un prefisso che termina con * (lettere, cifre e . _ : / @ -).',
        'Currency must be a three-letter ISO code.':
            'La valuta deve essere un codice ISO di tre lettere.',
        'Effective date is required.': 'La data di validità è obbligatoria.',
        'End date must be after the start date.':
            'La data di fine deve essere successiva alla data di inizio.',
        'AI is turned off for the company: turn it on in Settings → AI, or remove the AI steps.':
            'L’assistente Ora è disattivato per l’azienda: lo attivi in Impostazioni → Ora oppure rimuova i passaggi Ora.',
        'AI is not available on this server.':
            'L’assistente Ora non è disponibile su questo server.',
        'Enter a decimal number above 0, e.g. 0.001.':
            'Inserisca un numero decimale maggiore di 0, ad es. 0.001.',
        'Use 0 or more': 'Usi 0 o più',
        'Use a share above 0 and at most 1':
            'Usi una quota maggiore di 0 e al massimo 1',
        'Choose one of the AI credit packs.':
            'Scelga uno dei pacchetti di crediti Ora.',
        'The account credit cannot go below zero.':
            'Il credito dell’account non può scendere sotto zero.',
        'Choose monthly or yearly.': 'Scelga mensile o annuale.',
        'Choose company or individual.': 'Scelga azienda o persona fisica.',
        'This plan has no contact tiers.':
            'Questo piano non ha fasce di contatti.',
        "Choose one of the plan's contact tiers.":
            'Scelga una delle fasce di contatti del piano.',
        'Only incoming transfers (an amount above 0) are recorded.':
            'Vengono registrati solo i bonifici in entrata (importo maggiore di 0).',
        'This is not a valid payment reference (check the characters).':
            'Questo non è un riferimento di pagamento valido (controlli i caratteri).',
        'This is not an IBAN.': 'Questo non è un IBAN.',
        'Unknown proforma.': 'Proforma sconosciuta.',
        'Unknown company.': 'Azienda sconosciuta.',
        'Choose the proforma (or the company) the transfer belongs to.':
            'Scelga la proforma (o l’azienda) a cui appartiene il bonifico.',
        'The file must be UTF-8 encoded.':
            'Il file deve essere codificato in UTF-8.',
        'The file has no header row.':
            'Il file non ha una riga di intestazione.',
        'The header needs the columns date, amount and description (and optionally sender, sender_iban).':
            'L’intestazione richiede le colonne date, amount e description (e facoltativamente sender, sender_iban).',
        'Enter an IP address or a CIDR range, e.g. 193.192.0.0/24.':
            'Inserisca un indirizzo IP o un intervallo CIDR, ad es. 193.192.0.0/24.',
        'Turning card payments on needs the merchant id, key and salt.':
            'Per attivare i pagamenti con carta servono merchant id, key e salt.',
        'The end must be after the start.':
            'La fine deve essere successiva all’inizio.',
        'Enter the amount (negative to take away).':
            'Inserisca l’importo (negativo per sottrarre).',
        'Enter the percentage.': 'Inserisca la percentuale.',
        'A percentage between 0.01 and 100.': 'Una percentuale tra 0,01 e 100.',
        'How many billing periods (1–120)?':
            'Quanti periodi di fatturazione (1–120)?',
        'How many AI credits?': 'Quanti crediti Ora?',
        'How many days?': 'Quanti giorni?',
        'How many months?': 'Quanti mesi?',
        'Between 1 and %d days.': 'Tra 1 e {1} giorni.',
        'Choose a plan feature.': 'Scelga una funzione del piano.',
        'Choose the kind of code.': 'Scelga il tipo di codice.',
        '3–40 letters, digits, - or _, starting with a letter or digit.':
            '3–40 lettere, cifre, - o _, che inizino con una lettera o una cifra.',
        'The code has %d redemptions already.':
            'Il codice è già stato utilizzato {1} volte.',
        '2–12 letters or digits.': '2–12 lettere o cifre.',
        'Name the batch (2–120 characters).':
            'Dia un nome al lotto (2–120 caratteri).',
        'Between 1 and 10,000 codes.': 'Da 1 a 10.000 codici.',
        'Say why (3–500 characters).': 'Indichi il motivo (3–500 caratteri).',
        'Say why the credits are granted (3–500 characters).':
            'Indichi perché vengono assegnati i crediti (3–500 caratteri).',
        'The expiry must be in the future.':
            'La scadenza deve essere nel futuro.',
        'Enter the official invoice number.':
            'Inserisca il numero ufficiale della fattura.',
        'The PDF is larger than 5 MB.': 'Il PDF supera 5 MB.',
        'This is not a PDF file.': 'Questo non è un file PDF.',
        'Enter the USD → TL rate, e.g. 42.18.':
            'Inserisca il cambio USD → TL, ad es. 42.18.',
        'Choose a discount code (percent or fixed), not a bonus code.':
            'Scelga un codice sconto (percentuale o fisso), non un codice bonus.',
        'A tier needs 1 to 1000 paying referrals':
            'Una fascia richiede da 1 a 1000 inviti paganti',
        'Two tiers for %d referrals': 'Due fasce per {1} inviti',
        'Tier %d: %s': 'Fascia {1}: {2}',
        'At most 20 tiers': 'Al massimo 20 fasce',
        'Between 0 and 90 days': 'Tra 0 e 90 giorni',
        'Between 1 and 90 days': 'Tra 1 e 90 giorni',
        'Between 1 and 30 days': 'Tra 1 e 30 giorni',
        'Between 1 and 365 days': 'Tra 1 e 365 giorni',
        'Between 1 and 1000': 'Tra 1 e 1000',
        'Name the plan in Turkish and English':
            'Indichi il nome del piano in turco e in inglese',
        'Unknown feature: ': 'Funzione sconosciuta: ',
        'Unknown feature or value: ': 'Funzione o valore sconosciuto: ',
        'Unknown limit: ': 'Limite sconosciuto: ',
        'A limit is a whole number ≥ 0 (0 = no limit): ':
            'Un limite è un numero intero ≥ 0 (0 = nessun limite): ',
        'Unknown plan': 'Piano sconosciuto',
        'This plan is switched off; switch it on first':
            'Questo piano è disattivato; lo attivi prima',
        "Enter the company's name": 'Inserisca il nome dell’azienda',
        'Say why the company is suspended':
            'Indichi perché l’azienda viene sospesa',
        'Enter a domain name such as panel.example.com':
            'Inserisca un nome di dominio come panel.example.com',
        "Addresses under the platform domain are the companies' own sub-domains":
            'Gli indirizzi sotto il dominio della piattaforma sono i sottodomini delle aziende',
        "Say why you open the company's panel":
            'Indichi perché apre il pannello dell’azienda',
        'The start date is after the end date':
            'La data di inizio è successiva alla data di fine',
        'Choose a range of at most two years':
            'Scelga un intervallo di al massimo due anni',
        'This access token looks wrong (at least 20 characters, no spaces).':
            'Questo token di accesso non sembra corretto (almeno 20 caratteri, senza spazi).',
        'Use a mailto: address or an https:// URL.':
            'Usi un indirizzo mailto: o un URL https://.',
        'The client ID has no spaces.': 'Il client ID non contiene spazi.',
        'A client ID has no spaces.': 'Un client ID non contiene spazi.',
        'This secret looks too short (at least 8 characters, no spaces).':
            'Questo secret sembra troppo corto (almeno 8 caratteri, senza spazi).',
        'This is not an Apple private key. Paste the whole content of the .p8 file.':
            'Questa non è una chiave privata Apple. Incolli l’intero contenuto del file .p8.',
        'The team ID has 10 letters and digits.':
            'Il Team ID è composto da 10 lettere e cifre.',
        'The key ID has 10 letters and digits.':
            'Il Key ID è composto da 10 lettere e cifre.',
        'The bundle ID looks like com.example.app.':
            'Il Bundle ID ha la forma com.example.app.',
        'Turning Apple on needs the Services ID, team ID, key ID and private key.':
            'Per attivare Apple servono Services ID, Team ID, Key ID e chiave privata.',
        'Save the Services ID, team ID, key ID and private key first.':
            'Salvi prima Services ID, Team ID, Key ID e chiave privata.',
        'Turning a provider on needs its client ID and client secret.':
            'Per attivare un provider servono il suo client ID e il client secret.',
        'Not a valid e-mail address': 'Indirizzo e-mail non valido',
        'Not an e-mail address: ': 'Non è un indirizzo e-mail: ',
        'Listed twice': 'Presente due volte',
        'Between 1 and 1440 minutes': 'Tra 1 e 1440 minuti',
        'Use an http(s) address': 'Usi un indirizzo http(s)',
        'Use a host name such as app.example.com':
            'Usi un nome host come app.example.com',
        'Must be after starts_at': 'Deve essere successivo a starts_at',
        'Use a–z, 0–9 and _ (starting with a letter)':
            'Usi a–z, 0–9 e _ (iniziando con una lettera)',
        'Category keys must be unique':
            'Le chiavi delle categorie devono essere univoche',
        'The Turkish and the English label are required':
            'I nomi in turco e in inglese sono obbligatori',
        'Between 1 and 8760 hours': 'Tra 1 e 8760 ore',
        'The resolution target cannot be shorter than the first response target':
            'L’obiettivo di risoluzione non può essere più breve dell’obiettivo di prima risposta',
        'The alert must come before the resolution target':
            'L’avviso deve arrivare prima dell’obiettivo di risoluzione',
        'At least one category must be active':
            'Almeno una categoria deve essere attiva',
        'Files of 100 KB to 25 MB, 1 to 10 per message':
            'File da 100 KB a 25 MB, da 1 a 10 per messaggio',
        'Not an allowed media type: ': 'Tipo di media non consentito: ',
        'Allow at least one type': 'Consenta almeno un tipo',
        'Between 1 MB and 40 MB': 'Tra 1 MB e 40 MB',
        'Letters, digits and . _ + - before the @':
            'Lettere, cifre e . _ + - prima della @',
        'Each address once': 'Ogni indirizzo una sola volta',
        'Not an active platform admin':
            'Non è un amministratore della piattaforma attivo',
        'A ticket cannot be merged into itself':
            'Una richiesta non può essere unita a se stessa',
        'Ticket not found': 'Richiesta non trovata',
        'Only tickets of the same company can be merged':
            'Si possono unire solo richieste della stessa azienda',
        'This ticket has no company': 'Questa richiesta non ha un’azienda',
        'The test e-mail could not be sent: ':
            'Non è stato possibile inviare l’e-mail di prova: ',
        'Choose USD or TRY.': 'Scelga USD o TRY.',
        'Say why the region changes.': 'Indichi perché la regione cambia.',
        'Choose a country.': 'Scelga un Paese.',
        'A tax number has 4 to 20 letters and digits; leave it empty when you have none.':
            'Un numero fiscale ha da 4 a 20 lettere e cifre; lasci il campo vuoto se non ne ha uno.',
        'This is not a VAT number of the chosen country; leave it empty when you have none.':
            'Non è una partita IVA del Paese scelto; lasci il campo vuoto se non ne ha una.',
        'At most %s can be refunded.': 'Si possono rimborsare al massimo {1}.',
        'Enter an amount.': 'Inserisca un importo.',
        'Enter a dollar amount above zero.':
            'Inserisca un importo in dollari maggiore di zero.',
        'Enter a dollar amount above zero, or leave it empty.':
            'Inserisca un importo in dollari maggiore di zero oppure lasci il campo vuoto.',
        'Enter an amount other than zero.':
            'Inserisca un importo diverso da zero.',
        'Enter the amount in dollars.': 'Inserisca l’importo in dollari.',
        'Enter a price in dollars, e.g. 29 or 29.50':
            'Inserisca un prezzo in dollari, ad es. 29 o 29.50',
        'Enter a percentage between 0 and 100, e.g. 20.':
            'Inserisca una percentuale tra 0 e 100, ad es. 20.',
        'Name the tax as it is printed on documents, e.g. KDV or VAT.':
            'Indichi il nome dell’imposta come appare sui documenti, ad es. IVA.',
        'The last day is before the first one.':
            'L’ultimo giorno precede il primo.',
        'Enter the lira per dollar, e.g. 42.38.':
            'Inserisca il cambio in lire turche per dollaro, ad es. 42.38.',
        'Enter the lira per dollar of a dollar invoice, e.g. 42.38.':
            'Per una fattura in dollari inserisca il cambio in lire turche per dollaro, ad es. 42.38.',
        'The credit is less than a cent at this rate.':
            'A questo cambio il credito è inferiore a un centesimo.',
        "A member's role is lead or member.":
            'Il ruolo di un membro è lead o member.',
        'Choose the manager or agent role (owners and admins never need approval).':
            'Scelga il ruolo manager o agente (proprietari e amministratori non hanno mai bisogno di approvazione).',
        'Each member is listed once.': 'Ogni membro compare una sola volta.',
        'Every member must be an active member of the workspace.':
            'Ogni membro deve essere un membro attivo dello spazio di lavoro.',
        'Name either a member or a role.': 'Indichi un membro oppure un ruolo.',
        'No such member in this workspace.':
            'Questo membro non esiste in questo spazio di lavoro.',
        'The AI reply choice is on or off.':
            'La scelta di risposta Ora è on o off.',
        'The AI threshold is between 0 and 1.':
            'La soglia Ora è compresa tra 0 e 1.',
        'The assignment mode is pool, round_robin or least_busy.':
            'La modalità di assegnazione è pool, round_robin o least_busy.',
        'The business hours are a JSON object of at most 8 KB.':
            'L’orario è un oggetto JSON di al massimo 8 KB.',
        'The code is 2 to 32 lowercase letters, digits, _ or -, starting with a letter or digit.':
            'Il codice ha da 2 a 32 lettere minuscole, cifre, _ o -, e inizia con una lettera o una cifra.',
        'The description is at most 500 characters.':
            'La descrizione ha al massimo 500 caratteri.',
        'The member cap is at least 1.': 'Il limite per membro è almeno 1.',
        'The name is 1 to 80 characters.': 'Il nome ha da 1 a 80 caratteri.',
        'The reason is at most 1000 characters.':
            'Il motivo ha al massimo 1000 caratteri.',
        'The reopen rule is window, same or reroute.':
            'La regola di riapertura è window, same o reroute.',
        'The reopen window is 1 to 365 days.':
            'La finestra di riapertura è da 1 a 365 giorni.',
        'The status is active or archived.': 'Lo stato è active o archived.',
        'Transfer visibility is nobody, transferrer or old_department.':
            'La visibilità dopo il trasferimento è nobody, transferrer o old_department.',
        'Unknown AI profile.': 'Profilo Ora sconosciuto.',
        'Unknown action type.': 'Tipo di azione sconosciuto.',
        'The routing methods are number, tag, ai and external.':
            'I metodi di instradamento sono number, tag, ai ed external.',
        'Each routing method is listed once.':
            'Ogni metodo di instradamento compare una sola volta.',
        'Each number is listed once.': 'Ogni numero compare una sola volta.',
        'Each tag is listed once.': 'Ogni tag compare una sola volta.',
        'Rules can name active departments only.':
            'Le regole possono indicare solo reparti attivi.',
        'A rule names an unknown number or tag.':
            'Una regola indica un numero o un tag sconosciuto.',
        'Replies go to a department only while Departments mode runs.':
            'Le risposte vanno a un reparto solo mentre è attiva la modalità Reparti.',
        'The reply window is 1 to 720 hours.':
            'La finestra di risposta è da 1 a 720 ore.',
        'The default department must be an active department.':
            'Il reparto predefinito deve essere un reparto attivo.',
        'Group by purpose, campaign, department or day.':
            'Raggruppi per scopo, campagna, reparto o giorno.',
        'Unknown purpose.': 'Scopo sconosciuto.',
        'A department AI profile needs AI access.':
            'Un profilo Ora del reparto richiede l’accesso a Ora.',
        'Your system needs a public HTTPS address.':
            'Il tuo sistema richiede un indirizzo HTTPS pubblico.',
        'The mode is direct or webhook.': 'La modalità è direct o webhook.',
        'The timeout is 500 to 5000 ms.': 'Il timeout è da 500 a 5000 ms.',
        'The waiting time is 10 to 300 seconds.':
            'Il tempo di attesa è da 10 a 300 secondi.',
        'The limit is 1 to 100.': 'Il limite è da 1 a 100.',
        'The answer names no active department.':
            'La risposta non indica alcun reparto attivo.',
        'The sample message is 1 to 1000 characters.':
            'Il messaggio di esempio è da 1 a 1000 caratteri.',
        'Enter the address and create the secret first.':
            'Inserisci prima l’indirizzo e crea la chiave.',
        'A transfer note has at most 2000 characters.':
            'Una nota di trasferimento ha al massimo 2000 caratteri.',
        'Choose an active department.': 'Scegli un reparto attivo.',
        'The department is archived.': 'Il reparto è archiviato.',
        'The conversation is already in this department.':
            'La conversazione è già in questo reparto.',
        'The assignee is not a member of the department.':
            'L’assegnatario non è membro del reparto.',
        'The status is available, busy, break or offline.':
            'Lo stato è available, busy, break o offline.',
        'The return time is in the future.':
            'L’orario di rientro deve essere nel futuro.',
        'The range is up to 93 days and ends after it starts.':
            'L’intervallo è di massimo 93 giorni e finisce dopo l’inizio.',
        "This template is not opened to the conversation's department.":
            'Questo modello non è aperto al reparto della conversazione.',
        'At most 100 departments.': 'Al massimo 100 reparti.',
        'Choose active departments.': 'Scegli reparti attivi.',
        'A department note needs a conversation in a department.':
            'Una nota di reparto richiede una conversazione in un reparto.',
        'Choose an active member of the workspace.':
            'Scegli un membro attivo dello spazio di lavoro.',
        'A subject has 1 to 200 characters.':
            'Un oggetto ha da 1 a 200 caratteri.',
        'Choose low, normal, high or urgent.':
            'Scegli bassa, normale, alta o urgente.',
        'Choose a contact of the workspace.':
            'Scegli un contatto dello spazio di lavoro.',
        "Choose a conversation of the ticket's contact.":
            'Scegli una conversazione del contatto del ticket.',
        'Choose open, waiting_customer, waiting_internal, resolved or closed.':
            'Scegli aperto, in attesa del cliente, in attesa interna, risolto o chiuso.',
        'A closed ticket can only be opened again.':
            'Un ticket chiuso può solo essere riaperto.',
        'Link 1 to 100 messages.': 'Collega da 1 a 100 messaggi.',
        "Only messages of the ticket's contact can be linked.":
            'Si possono collegare solo i messaggi del contatto del ticket.',
        'Use me, unassigned or a user ID.':
            'Usa me, unassigned o un ID utente.',
        'Choose a phone number of the workspace.':
            'Scegli un numero di telefono dello spazio di lavoro.',
        'A ticket without a conversation needs the number to write from.':
            'Un ticket senza conversazione ha bisogno del numero da cui scrivere.',
        'A department note needs a ticket in a department.':
            'Una nota di reparto richiede un ticket in un reparto.',
        'At most 5 targets: one per ticket priority and one without.':
            'Al massimo 5 obiettivi: uno per priorità del ticket e uno senza.',
        'The priority is low, normal, high or urgent.':
            'La priorità è low, normal, high o urgent.',
        'Each ticket priority has at most one target row.':
            'Ogni priorità del ticket ha al massimo una riga di obiettivi.',
        'A target is 1 to 525600 minutes.':
            'Un obiettivo va da 1 a 525600 minuti.',
        'The warning comes 0 to 10080 minutes before the target.':
            'L’avviso arriva da 0 a 10080 minuti prima dell’obiettivo.',
        'The range ends after it starts and spans at most 93 days.':
            'L’intervallo termina dopo l’inizio e copre al massimo 93 giorni.',
        'Choose another, active department.': 'Scegli un altro reparto attivo.',
        'Business hours name days mon to sun, each with at most 3 HH:MM spans that end after they start and do not overlap.':
            'L’orario di lavoro indica i giorni da mon a sun, ciascuno con al massimo 3 fasce HH:MM che terminano dopo l’inizio e non si sovrappongono.',
    },
    stored: {
        'The uploaded file is missing.':
            'Il file caricato non è stato trovato.',
        'Could not read the file header.':
            'Non è stato possibile leggere l’intestazione del file.',
        'The file is not valid CSV near line %d.':
            'Il file non è un CSV valido vicino alla riga {1}.',
        "The plan's contact limit is reached: %d rows that would add new contacts were not imported (see the error report). Deleted contacts still count until the billing period ends; choose a larger contact tier to import more.":
            'È stato raggiunto il limite di contatti del piano: {1} righe che avrebbero aggiunto nuovi contatti non sono state importate (veda il report degli errori). I contatti eliminati contano fino alla fine del periodo di fatturazione; per importarne altri scelga una fascia di contatti più ampia.',
        '%d delivery attempts in a row failed since %s.':
            '{1} tentativi di consegna consecutivi non riusciti dal {2}.',
        'The receiver answered 410 Gone.':
            'Il destinatario ha risposto 410 Gone.',
        'The audience could not be resolved: ':
            'Non è stato possibile determinare il pubblico: ',
    },
    audit: {
        'iys.connection_test': 'Connessione İYS testata',
        'iys.evidence_export': 'Prove di consenso İYS esportate',
        'iys.exemption_add': 'Esenzione İYS concessa',
        'iys.exemption_remove': 'Esenzione İYS rimossa',
        'iys.gate_choice': 'Scelta nella finestra İYS registrata',
        'iys.report_approve': 'Comunicazione İYS approvata',
        'iys.report_cancel': 'Comunicazione İYS annullata',
        'iys.requirement_update': 'Obbligo İYS modificato',
        'iys.settings_update': 'Impostazioni İYS modificate',
        'acquisition.export': 'Fonti di registrazione esportate',
        'ai.budget_exceeded': 'Budget Ora esaurito',
        'ai.credits_exhausted': 'Crediti Ora esauriti',
        'ai.credits_grant': 'Crediti Ora aggiunti',
        'ai.price.apply': 'Prezzo Ora controllato applicato',
        'ai.price.create': 'Prezzo Ora aggiunto',
        'ai.price.delete': 'Prezzo Ora eliminato',
        'ai.price.import': 'Prezzi Ora importati',
        'ai.price.update': 'Prezzo Ora modificato',
        'ai.profile.create': 'Profilo Ora creato',
        'ai.profile.delete': 'Profilo Ora eliminato',
        'ai.profile.update': 'Profilo Ora modificato',
        'ai.provider.create': 'Provider IA aggiunto',
        'ai.provider.delete': 'Provider IA eliminato',
        'ai.provider.update': 'Provider IA modificato',
        'ai.settings.editors': 'Persone per le impostazioni Ora modificate',
        'ai.settings.update': 'Impostazioni Ora modificate',
        'api_key.create': 'Chiave API creata',
        'api_key.revoke': 'Chiave API revocata',
        'assistant.file_download': 'File di Ora scaricato',
        'assistant.file_export': 'File preparato con Ora',
        'assistant.tool_call': 'Ora ha usato uno strumento',
        'assistant.tool_denied': 'Azione di Ora rifiutata',
        'automation.create': 'Automazione creata',
        'automation.delete': 'Automazione eliminata',
        'automation.try_step':
            'Passaggio di automazione eseguito davvero in una prova',
        'automation.update': 'Automazione modificata',
        'billing.admin_adjust_account_credit':
            'Messora ha modificato il credito dell’account',
        'billing.admin_adjust_message_balance':
            'Messora ha modificato il saldo messaggi',
        'billing.admin_comp_months': 'Messora ha concesso mesi gratuiti',
        'billing.admin_extend_days': 'Messora ha esteso il periodo',
        'billing.admin_set_custom_price':
            'Messora ha impostato un prezzo personalizzato',
        'billing.admin_set_cycle':
            'Messora ha modificato il ciclo di fatturazione',
        'billing.admin_set_status':
            'Messora ha modificato lo stato dell’abbonamento',
        'billing.auto_renew': 'Rinnovo automatico modificato',
        'billing.card_checkout': 'Pagamento con carta avviato',
        'billing.card_default': 'Carta predefinita modificata',
        'billing.card_delete': 'Carta eliminata',
        'billing.card_payment': 'Pagato con carta',
        'billing.card_payment_failed': 'Pagamento con carta non riuscito',
        'billing.card_refund': 'Pagamento con carta rimborsato',
        'billing.card_renewal': 'Rinnovato con carta',
        'billing.change_cancel': 'Cambio di piano annullato',
        'billing.change_scheduled': 'Cambio di piano pianificato',
        'billing.code_period': 'Codice usato per un periodo',
        'billing.code_redeem': 'Codice riscattato',
        'billing.code_release': 'Codice rilasciato',
        'billing.code_reserve': 'Codice riservato',
        'billing.invoice_issued': 'Fattura emessa',
        'billing.invoice_pdf': 'PDF della fattura aggiunto',
        'billing.payment_received': 'Pagamento ricevuto',
        'billing.period_extend': 'Periodo esteso',
        'billing.plan_choice': 'Piano scelto',
        'billing.profile_update': 'Dati di fatturazione modificati',
        'billing.proforma_cancel': 'Proforma annullata',
        'billing.proforma_issue': 'Proforma emessa',
        'billing.proforma_paid': 'Proforma pagata',
        'billing.proforma_void': 'Proforma invalidata',
        'billing.reward': 'Premio ricevuto',
        'billing.status_change': 'Stato dell’abbonamento modificato',
        'billing.upgrade': 'Piano aggiornato',
        'campaign.cancelled': 'Campagna annullata',
        'campaign.create': 'Campagna creata',
        'campaign.export_download': 'Report della campagna scaricato',
        'campaign.comparison_export': 'File di confronto richiesto',
        'campaign.labels_assign': 'Etichette di più campagne modificate',
        'campaign.labels_set': 'Etichette della campagna modificate',
        'campaign_label.create': 'Etichetta campagna creata',
        'campaign_label.delete': 'Etichetta campagna eliminata',
        'campaign_label.merge': 'Etichette campagna unite',
        'campaign_label.update': 'Etichetta campagna modificata',
        'campaign.export_requested': 'Report della campagna richiesto',
        'campaign.paused': 'Campagna in pausa',
        'campaign.paused_limit': 'Campagna messa in pausa per un limite',
        'campaign.priority_change': 'Priorità della campagna modificata',
        'campaign.reaction_set': 'Azione di reazione della campagna modificata',
        'campaign.recipients_bulk':
            'Azione di massa sui destinatari della campagna',
        'campaign.resume_scheduled': 'Ripresa della campagna pianificata',
        'campaign.resend_plan':
            'Piano dei tentativi successivi della campagna modificato',
        'campaign.resumed': 'Campagna ripresa',
        'campaign.scheduled': 'Campagna pianificata',
        'campaign.settings_update': 'Impostazioni della campagna modificate',
        'campaign.started': 'Campagna avviata',
        'campaign.test': 'Messaggio di prova della campagna inviato',
        'channel.attention': 'Il canale richiede attenzione',
        'channel.connect': 'Canale collegato',
        'channel.default_number': 'Numero predefinito modificato',
        'channel.disconnect': 'Canale scollegato',
        'channel.disconnected': 'Collegamento WhatsApp perso',
        'channel.reconnected': 'WhatsApp ricollegato',
        'channel.retired':
            'Account WhatsApp precedente ritirato (numero spostato)',
        'channel.number_move': 'Numero spostato su un altro account',
        'channel.tech_provider.cancel': 'Connessione WhatsApp annullata',
        'channel.tech_provider.disconnect': 'Account WhatsApp scollegato',
        'channel.tech_provider.fail': 'Connessione WhatsApp non riuscita',
        'channel.coexistence_end':
            'Numero segnato come non più usato sul telefono',
        'channel.coexistence_sync': 'Dati WhatsApp richiesti al telefono',
        'channel.coexistence_sync_failed':
            'Dati WhatsApp del telefono non trasferiti',
        'channel.tech_provider.start': 'Connessione WhatsApp avviata',
        'channel.update': 'Canale modificato',
        'channel.verify_token_rotate':
            'Token di verifica del webhook rinnovato',
        'channel.webhook_key_rotate': 'Indirizzo del webhook rinnovato',
        'contact.ai': 'Impostazione Ora di un contatto modificata',
        'contact.bulk_add_tag': 'Tag aggiunto a più contatti',
        'contact.bulk_add_to_group': 'Più contatti aggiunti a un gruppo',
        'contact.bulk_delete': 'Più contatti eliminati',
        'contact.bulk_opt_in': 'Consenso registrato per più contatti',
        'contact.bulk_opt_out': 'Disiscrizione di più contatti',
        'contact.bulk_remove_from_group': 'Più contatti rimossi da un gruppo',
        'contact.bulk_remove_tag': 'Tag rimosso da più contatti',
        'contact.consent': 'Consenso del contatto modificato',
        'campaign.update': 'Campagna modificata',
        'contact_group.create': 'Gruppo di contatti creato',
        'contact.create': 'Contatto creato',
        'contact.delete': 'Contatto eliminato',
        'contact.restore': 'Contatto ripristinato',
        'contact.erase': 'Contatto eliminato definitivamente',
        'contact.trash_purge': 'Contatti eliminati scaduti rimossi',
        'conversation.bulk_handover': 'Conversazioni passate in blocco',
        'conversation.bulk_read': 'Conversazioni segnate come lette in blocco',
        'conversation.bulk_no_reply':
            'Conversazioni segnate in blocco come senza risposta necessaria',
        'conversation.bulk_no_reply_undo':
            '«Nessuna risposta necessaria» annullato in blocco',
        'conversation.no_reply_cleanup':
            'Vecchie risposte automatiche tolte dalla lista d’attesa',
        'contact.export': 'Contatti esportati',
        'contact.import_upload': 'File dei contatti caricato',
        'contact.opt_in': 'Consenso del contatto registrato',
        'contact.opt_out': 'Disiscrizione del contatto',
        'contact.update': 'Contatto modificato',
        'contact.verify_fields': 'Dati del contatto confermati',
        'conversation.ai_mode': 'Modalità Ora di una conversazione modificata',
        'conversation.automatic_replies':
            'Risposte automatiche di una conversazione sospese o riprese',
        'conversation.assigned': 'Conversazione assegnata',
        'conversation.close': 'Conversazione chiusa',
        'conversation.escalate': 'Conversazione inoltrata a una persona',
        'conversation.handoff': 'Conversazione passata a un altro',
        'conversation.reopen': 'Conversazione riaperta',
        'answer_review.settings_update':
            'Valutazione delle risposte attivata o disattivata',
        'answer_review.object': 'Obiezione a una valutazione',
        'answer_review.decide': 'Obiezione a una valutazione decisa',
        'answer_review.platform_update':
            'Valutazione delle risposte modificata per la piattaforma',
        'answer_review.permit_update':
            'Autorizzazione a valutare le risposte modificata',
        'assistant_routine.create': 'Attività regolare di Ora aggiunta',
        'assistant_routine.update': 'Attività regolare di Ora modificata',
        'assistant_routine.delete': 'Attività regolare di Ora eliminata',
        'assistant_routine.stop': 'Attività regolare di Ora fermata',
        'ai.profile.suggestion':
            'Decisione su un suggerimento per un profilo Ora',
        'colleague_question.ask': 'Domanda a un collega inviata',
        'team_question.answer': 'Domanda di Ora al team: risposta data',
        'conversation.takeover': 'Conversazione presa in carico',
        'conversation.unassigned': 'Assegnazione della conversazione rimossa',
        'data_request.approved': 'Richiesta di dati approvata',
        'data_request.auto_approved':
            'Richiesta di dati approvata automaticamente',
        'data_request.cancelled': 'Richiesta di dati annullata',
        'data_request.completed': 'Richiesta di dati completata',
        'data_request.cooling_off_started':
            'Periodo di attesa di una cancellazione avviato',
        'data_request.downloaded': 'Esportazione dei dati scaricata',
        'data_request.expired': 'Esportazione dei dati scaduta',
        'data_request.export_ready': 'Esportazione dei dati pronta',
        'data_request.failed': 'Richiesta di dati non riuscita',
        'data_request.password_viewed':
            'Password di un’esportazione dei dati visualizzata',
        'data_request.rejected': 'Richiesta di dati rifiutata',
        'data_request.requested': 'Richiesta di dati inviata',
        'data_request.started': 'Richiesta di dati avviata',
        'domain.add': 'Dominio aggiunto',
        'domain.primary': 'Dominio principale modificato',
        'domain.remove': 'Dominio rimosso',
        'domain.verify': 'Dominio verificato',
        'domain.unverify': 'Dominio non più verificato',
        'error_group.update': 'Gruppo di errori modificato',
        'failed_job.delete': 'Job non riuscito eliminato',
        'failed_job.retry': 'Job non riuscito rieseguito',
        'invitation.accept': 'Invito accettato',
        'invitation.create': 'Invito inviato',
        'invitation.revoke': 'Invito ritirato',
        'knowledge.answer_approve':
            'Risposta a una domanda senza risposta approvata',
        'knowledge.answer_reject':
            'Risposta a una domanda senza risposta rifiutata',
        'knowledge.answer_request':
            'Risposta a una domanda senza risposta scritta, in attesa di approvazione',
        'knowledge.answer_withdraw':
            'Risposta in attesa di approvazione ritirata',
        'knowledge.entry_create': 'Domanda aggiunta alla base di conoscenza',
        'knowledge.entry_delete': 'Domanda della base di conoscenza eliminata',
        'knowledge.entry_update': 'Domanda della base di conoscenza modificata',
        'knowledge.import': 'Domande importate nella base di conoscenza',
        'knowledge.profile_update':
            'Fonti della base di conoscenza di un profilo Ora modificate',
        'knowledge.question_dismiss':
            'Domanda senza risposta tolta dall’elenco',
        'knowledge.question_close':
            'Domanda senza risposta chiusa perché non necessaria',
        'knowledge.question_merge': 'Domande senza risposta unite',
        'knowledge.question_reopen': 'Domanda chiusa riaperta',
        'knowledge.question_split': 'Domande unite separate',
        'knowledge.source_create': 'Fonte aggiunta alla base di conoscenza',
        'knowledge.source_delete': 'Fonte della base di conoscenza eliminata',
        'knowledge.source_refresh': 'Fonte della base di conoscenza aggiornata',
        'knowledge.source_update': 'Fonte della base di conoscenza modificata',
        'library.delete': 'File della libreria eliminato',
        'library.folder_create': 'Cartella della libreria creata',
        'library.folder_delete': 'Cartella della libreria rimossa',
        'library.folder_rename': 'Cartella della libreria rinominata',
        'library.settings_update': 'Impostazioni della libreria modificate',
        'library.update': 'File della libreria modificato',
        'library.upload': 'File caricato nella libreria',
        'mcp.connection_create': 'Connessione MCP creata',
        'mcp.connection_revoke': 'Connessione MCP revocata',
        'mcp.refresh_reuse':
            'Connessione MCP chiusa: è stata riutilizzata una vecchia chiave',
        'mcp.tool_call': 'Strumento usato tramite MCP',
        'meta_rates.import': 'Prezzi di Meta importati',
        'offer.create': 'Offerta creata',
        'offer.delete': 'Offerta eliminata',
        'offer.update': 'Offerta modificata',
        'quick_reply.create': 'Risposta rapida creata',
        'quick_reply.delete': 'Risposta rapida eliminata',
        'quick_reply.update': 'Risposta rapida modificata',
        'partner_application.approve': 'Candidatura come provider approvata',
        'partner_application.reject': 'Candidatura come provider rifiutata',
        'partner_customer.create': 'Cliente creato',
        'partner_customer.update': 'Cliente modificato',
        'partner_opt_out.create': 'Disiscrizione aggiunta',
        'partner_opt_out.delete': 'Disiscrizione rimossa',
        'partner_settings.update': 'Impostazioni del provider modificate',
        'partner_template_cost.set':
            'Costo in crediti di un modello modificato',
        'partner_template.company_name':
            'Variabile del nome azienda di un modello modificata',
        'phone_number.notification_mode':
            'Modalità di notifica di un numero modificata',
        'plan.change': 'Piano modificato',
        'plan.change_request': 'Cambio di piano richiesto',
        'plan.create': 'Piano creato',
        'limit_template.create': 'Modello di limiti creato',
        'limit_template.update': 'Modello di limiti modificato',
        'limit_template.delete': 'Modello di limiti eliminato',
        'plan.update': 'Dettagli del piano modificati',
        'platform.admin_grant': 'Amministratore della piattaforma aggiunto',
        'platform.admin_revoke': 'Amministratore della piattaforma rimosso',
        'platform.admin_create': 'Amministratore della piattaforma creato',
        'platform.ai_provider_create': 'Provider IA della piattaforma aggiunto',
        'platform.ai_provider_delete':
            'Provider IA della piattaforma eliminato',
        'platform.ai_provider_update':
            'Provider IA della piattaforma modificato',
        'platform.ai_settings_update':
            'Impostazioni Ora della piattaforma modificate',
        'platform.alerts.update': 'Impostazioni degli avvisi modificate',
        'platform.billing_settings_update':
            'Impostazioni di fatturazione modificate',
        'platform.billing_transfer_ignore': 'Bonifico ignorato',
        'platform.billing_transfer_match': 'Bonifico abbinato',
        'platform.billing_transfer_record': 'Bonifico registrato',
        'platform.bootstrap': 'Primo amministratore della piattaforma creato',
        'platform.canned_response_create': 'Risposta predefinita creata',
        'platform.canned_response_delete': 'Risposta predefinita eliminata',
        'platform.canned_response_update': 'Risposta predefinita modificata',
        'platform.code_batch_create': 'Lotto di codici creato',
        'platform.code_batch_update': 'Lotto di codici modificato',
        'platform.code_create': 'Codice creato',
        'platform.code_export': 'Codici esportati',
        'platform.code_update': 'Codice modificato',
        'platform.data_request_settings_update':
            'Impostazioni delle richieste di dati modificate',
        'platform.email_update': 'Impostazioni e-mail modificate',
        'platform.fx_rate': 'Tasso di cambio modificato',
        'platform.fx_settings': 'Impostazioni del tasso di cambio modificate',
        'platform.google_settings_update': 'Impostazioni Google modificate',
        'platform.google_sitemap_submit': 'Sitemap inviata a Google',
        'platform.google_tag_create': 'Tag aggiunto in Tag Manager',
        'platform.google_tags_publish': 'Versione di Tag Manager pubblicata',
        'platform.login': 'Accesso dell’amministratore della piattaforma',
        'platform.logout':
            'Disconnessione dell’amministratore della piattaforma',
        'platform.mcp_connection_revoke': 'Connessione MCP revocata da Messora',
        'platform.mobile_push_update':
            'Impostazioni delle notifiche mobili modificate',
        'platform.passkey_login':
            'Accesso dell’amministratore della piattaforma con passkey',
        'platform.paytr_reprocess': 'Notifica PayTR elaborata di nuovo',
        'platform.paytr_update': 'Impostazioni PayTR modificate',
        'platform.plan_request_resolve': 'Richiesta di piano evasa',
        'platform.referral_settings_update':
            'Impostazioni degli inviti modificate',
        'platform.settings_update': 'Impostazioni della piattaforma modificate',
        'platform.sign_in_settings_update':
            'Impostazioni di accesso modificate',
        'platform.support_email_ticket': 'Richiesta aperta da un’e-mail',
        'platform.support_inbound_update':
            'Impostazioni delle e-mail di assistenza in arrivo modificate',
        'platform.support_settings_update':
            'Impostazioni dell’assistenza modificate',
        'platform.tech_provider_update':
            'Impostazioni del Tech Provider modificate',
        'platform.web_push_update':
            'Impostazioni delle notifiche web modificate',
        'message.auto_reply_correct':
            'Etichetta «Risposta automatica» corretta',
        'settings.auto_replies_update':
            'Impostazioni delle risposte automatiche modificate',
        'settings.auto_replies_recount':
            'Risposte automatiche delle campagne passate ricontate',
        'settings.campaign_protection_update':
            'Protezione delle campagne modificata',
        'settings.consent_update': 'Impostazioni del consenso modificate',
        'settings.email_update': 'Impostazioni e-mail modificate',
        'settings.logo_delete': 'Logo eliminato',
        'settings.logo_upload': 'Logo caricato',
        'settings.notifications_update':
            'Impostazioni delle notifiche modificate',
        'settings.quiet_hours_update': 'Ore di silenzio modificate',
        'settings.smtp_update': 'Impostazioni SMTP modificate',
        'settings.update': 'Impostazioni modificate',
        'status.incident.create': 'Incidente pubblicato',
        'status.incident.delete': 'Incidente eliminato',
        'status.incident.post_update':
            'Aggiornamento di un incidente pubblicato',
        'status.incident.update': 'Incidente modificato',
        'support.end': 'Accesso dell’assistenza terminato',
        'platform.feedback_questions_update':
            'Domande dei moduli di opinione modificate',
        'platform.feedback_settings_update':
            'Impostazioni dei moduli di opinione modificate',
        'platform.feedback_takedown':
            'Testo di una persona o azienda eliminata tolto dal sito',
        'tenant.feedback_publish':
            "Testo di un'opinione segnato come pubblicato",
        'tenant.feedback_response_update':
            'Risposta a un modulo di opinione modificata',
        'tenant.feedback_unpublish':
            "Testo di un'opinione segnato come rimosso",
        'support.feedback': 'Feedback inviato',
        'support.grant': 'Accesso dell’assistenza concesso',
        'support.session_open': 'Spazio di lavoro aperto dall’assistenza',
        'support.ticket_answer': 'Richiesta di assistenza evasa',
        'support.ticket_assign': 'Richiesta di assistenza assegnata',
        'support.ticket_close': 'Richiesta di assistenza chiusa',
        'support.ticket_create': 'Richiesta di assistenza aperta',
        'support.ticket_email_reply':
            'Richiesta di assistenza evasa via e-mail',
        'support.ticket_from_feedback':
            'Richiesta di assistenza aperta da un feedback',
        'support.ticket_merge': 'Richieste di assistenza unite',
        'support.ticket_note': 'Nota aggiunta a una richiesta di assistenza',
        'support.ticket_rate': 'Assistenza valutata',
        'support.ticket_reopen': 'Richiesta di assistenza riaperta',
        'support.ticket_reply': 'Risposta inviata all’assistenza',
        'support.ticket_update': 'Richiesta di assistenza modificata',
        'tech_provider.onboarding_abandon': 'Connessione WhatsApp abbandonata',
        'tech_provider.number_connect': 'Numero della nostra azienda collegato',
        'tech_provider.onboarding_retry': 'Connessione WhatsApp ritentata',
        'template_draft.create': 'Bozza di modello creata',
        'template_draft.update': 'Bozza di modello modificata',
        'template.create': 'Modello creato',
        'template.delete': 'Modello eliminato',
        'template.update': 'Modello modificato',
        'template.tags': 'Etichette di un modello cambiate',
        'template_tag.create': 'Etichetta di modello creata',
        'template_tag.update': 'Etichetta di modello modificata',
        'template_tag.delete': 'Etichetta di modello eliminata',
        'tenant.ai_credits_grant': 'Crediti Ora assegnati a un’azienda',
        'tenant.billing_adjust_account_credit':
            'Credito dell’account di un’azienda modificato',
        'tenant.billing_adjust_message_balance':
            'Saldo messaggi di un’azienda modificato',
        'tenant.billing_comp_months': 'Mesi gratuiti concessi a un’azienda',
        'tenant.billing_extend_days': 'Periodo di un’azienda esteso',
        'tenant.billing_paid': 'Pagamento di un’azienda registrato',
        'tenant.billing_set_custom_price':
            'Prezzo personalizzato impostato per un’azienda',
        'tenant.billing_set_cycle':
            'Ciclo di fatturazione di un’azienda modificato',
        'tenant.billing_set_status':
            'Stato dell’abbonamento di un’azienda modificato',
        'tenant.deletion_warned': 'Eliminazione dei dati annunciata',
        'tenant.deletion_cancelled': 'Eliminazione dei dati annullata',
        'tenant.card_payment': 'Un’azienda ha pagato con carta',
        'tenant.card_refund': 'Pagamento con carta di un’azienda rimborsato',
        'tenant.code_period': 'Un’azienda ha usato un codice per un periodo',
        'tenant.code_redeem': 'Un’azienda ha riscattato un codice',
        'tenant.code_release': 'Codice di un’azienda rilasciato',
        'tenant.code_reserve': 'Codice riservato per un’azienda',
        'tenant.create': 'Azienda creata',
        'tenant.feedback_update': 'Feedback di un’azienda modificato',
        'tenant.invoice_pdf': 'PDF della fattura di un’azienda aggiunto',
        'tenant.invoice_record': 'Fattura di un’azienda registrata',
        'tenant.owner_invite': 'Proprietario di un’azienda invitato',
        'tenant.plan_change': 'Piano di un’azienda modificato',
        'tenant.proforma_void': 'Proforma di un’azienda invalidata',
        'tenant.referral_cancel': 'Invito annullato',
        'tenant.referral_code_update': 'Codice di invito modificato',
        'tenant.referral_paid': 'L’azienda invitata ha pagato',
        'tenant.referral_qualify': 'Invito accettato',
        'tenant.referral_reject': 'Invito rifiutato',
        'tenant.referral_review': 'Invito messo in revisione',
        'tenant.referral_revoke': 'Invito revocato',
        'tenant.referral_reward': 'Premio per l’invito assegnato',
        'tenant.referral_reward_revoke': 'Premio per l’invito revocato',
        'tenant.referral_signup': 'Azienda registrata tramite invito',
        'tenant.reward': 'Premio assegnato a un’azienda',
        'tenant.signup': 'Azienda registrata',
        'tenant.subdomain': 'Sottodominio di un’azienda modificato',
        'tenant.subscription_status':
            'Stato dell’abbonamento di un’azienda modificato',
        'tenant.suspend': 'Azienda sospesa',
        'tenant.ticket_answer': 'Richiesta di un’azienda evasa',
        'tenant.ticket_assign': 'Richiesta di un’azienda assegnata',
        'tenant.ticket_email_reply': 'Richiesta di un’azienda evasa via e-mail',
        'tenant.ticket_from_feedback':
            'Richiesta aperta da un feedback di un’azienda',
        'tenant.ticket_merge': 'Richieste di un’azienda unite',
        'tenant.ticket_note': 'Nota aggiunta a una richiesta di un’azienda',
        'tenant.ticket_update': 'Richiesta di un’azienda modificata',
        'tenant.unsuspend': 'Azienda ripristinata',
        'tenant.region_update': 'Regione dell’azienda modificata',
        'tenant.update': 'Azienda modificata',
        'user.device_revoke': 'Dispositivo disconnesso',
        'user.disable': 'Utente disattivato',
        'user.email_change': 'Indirizzo e-mail modificato',
        'user.email_verify': 'Indirizzo e-mail confermato',
        'user.enable': 'Utente attivato',
        'user.force_password_reset': 'Nuova password richiesta a un utente',
        'user.identity_link': 'Account di accesso collegato',
        'user.identity_revoked':
            'Account di accesso interrotto presso il provider',
        'user.identity_unlink': 'Account di accesso scollegato',
        'user.login': 'Accesso effettuato',
        'user.login_failed': 'Accesso non riuscito',
        'user.logout': 'Disconnessione effettuata',
        'billing.subscription_cancel': 'Abbonamento disdetto',
        'billing.subscription_cancel_undo': 'Disdetta annullata',
        'contact.data_export': 'Dati di una persona esportati',
        'contact.data_export_download': 'Dati di una persona scaricati',
        'platform.admin_permission':
            'Permesso di un amministratore della piattaforma modificato',
        'tenant.subscription_cancel': 'L’azienda ha disdetto l’abbonamento',
        'tenant.subscription_cancel_undo': 'L’azienda ha annullato la disdetta',
        'user.mfa_reset': 'Accesso in due passaggi reimpostato dal supporto',
        'user.mfa_disable': 'Accesso in due passaggi disattivato',
        'user.mfa_enable': 'Accesso in due passaggi attivato',
        'user.mobile_refresh_reuse':
            'Sessione mobile chiusa: è stata riutilizzata una vecchia chiave',
        'user.oauth_login': 'Accesso con Google, GitHub o Apple',
        'user.passkey_add': 'Passkey aggiunta',
        'user.passkey_delete': 'Passkey eliminata',
        'user.passkey_login': 'Accesso con passkey',
        'user.passkey_rename': 'Passkey rinominata',
        'user.password_change': 'Password modificata',
        'user.password_reset': 'Password reimpostata',
        'user.password_reset_request':
            'Reimpostazione della password richiesta',
        'user.profile_update': 'Profilo modificato',
        'user.reauth': 'Identità confermata di nuovo',
        'user.recovery_code_used': 'Codice di recupero usato',
        'user.recovery_codes_regenerate': 'Codici di recupero rinnovati',
        'user.recognized_device_forget': 'Dispositivo riconosciuto dimenticato',
        'user.session_revoke': 'Sessione chiusa',
        'user.session_revoke_others': 'Altre sessioni chiuse',
        'user.update': 'Utente modificato',
        'user.workspace_switch': 'Spazio di lavoro cambiato',
        'webhook.create': 'Webhook creato',
        'webhook.delete': 'Webhook eliminato',
        'webhook.disable': 'Webhook disattivato',
        'webhook.redeliver': 'Consegna del webhook inviata di nuovo',
        'webhook.rotate_secret': 'Secret del webhook rinnovato',
        'webhook.update': 'Webhook modificato',
        'billing.admin_convert_account_credit':
            'Messora ha convertito il credito in lire turche in dollari',
        'platform.tax_rate_create': 'Aliquota aggiunta',
        'platform.tax_rate_delete': 'Aliquota eliminata',
        'platform.tax_rate_update': 'Aliquota modificata',
        'platform.try_price_rate': 'Cambio dei prezzi in TL impostato',
        'platform.try_price_rate_delete':
            'Cambio dei prezzi in TL programmato eliminato',
        'tenant.billing_convert_account_credit':
            'Credito in lire turche di un’azienda convertito',
        'approval.request': 'Approvazione richiesta',
        'approval.decide': 'Richiesta di approvazione decisa',
        'approval.cancel': 'Richiesta di approvazione annullata',
        'approval_policy.create': 'Regola «consenti sempre» aggiunta',
        'approval_policy.delete': 'Regola «consenti sempre» rimossa',
        'department.create': 'Reparto creato',
        'department.update': 'Reparto modificato',
        'department.archive': 'Reparto archiviato',
        'department.default': 'Reparto predefinito cambiato',
        'department.members': 'Membri del reparto modificati',
        'department.settings': 'Impostazioni dei reparti modificate',
        'department.routing': 'Instradamento modificato',
        'department.setup_complete': 'Configurazione dei reparti completata',
        'ai.access_lost': 'Accesso a Ora perso',
        'department.classifier':
            'Sistema proprio per l’instradamento modificato',
        'department.classifier_secret': 'Chiave del sistema proprio rinnovata',
        'account_deletion.cancelled': 'Eliminazione dell’account annullata',
        'account_deletion.completed': 'Account eliminato',
        'account_deletion.requested': 'Eliminazione dell’account richiesta',
        'billing.contract_accept': 'Contratti accettati',
        'billing.extension_cancel': 'Estensione disdetta',
        'billing.extension_pending_dropped': 'Estensione acquistata scartata',
        'billing.extension_pause_notice':
            'Sospensione dell’estensione annunciata',
        'billing.extension_purchase': 'Estensione acquistata',
        'billing.extension_resume': 'Rinnovo dell’estensione ripreso',
        'billing.extension_trial': 'Prova dell’estensione iniziata',
        'contact.conflict_dismissed': 'Possibile duplicato ignorato',
        'contact.merged': 'Contatti uniti',
        'tag.merged': 'Tag uniti',
        'contact.phone_changed': 'Numero di telefono del contatto modificato',
        'extension.admin_grant': 'Estensione concessa da Messora',
        'extension.admin_revoke': 'Estensione concessa da Messora terminata',
        'extension.card_action': 'Azione eseguita da una scheda cliente',
        'extension.person_matched':
            'Persona dell’estensione abbinata a un membro',
        'extension.work_retried': 'Operazione dell’estensione ritentata',
        'extension.connect': 'Estensione collegata',
        'extension.connection_rename': 'Connessione dell’estensione rinominata',
        'extension.disconnect': 'Estensione scollegata',
        'extension.grace': 'Estensione mantenuta fino alla fine del periodo',
        'extension.included_credit':
            'Estensione inclusa nel piano, giorni non usati accreditati',
        'clickfix.approve': 'Collegamento ClickFix approvato',
        'clickfix.connect': 'ClickFix collegato',
        'clickfix.disconnect': 'ClickFix scollegato',
        'clickfix.update': 'Collegamento ClickFix modificato',
        'extension.install': 'Estensione installata',
        'extension.late_payment_credit':
            'Pagamento tardivo di un’estensione convertito in credito',
        'extension.restore': 'Elementi dell’estensione ripristinati',
        'extension.purchase': 'Estensione pagata',
        'extension.settings_updated': "Impostazioni dell'estensione modificate",
        'extension.uninstall': 'Estensione rimossa',
        'mobile_error.update': 'Errore dell’app mobile modificato',
        'platform.admin_mcp_connection_create':
            'App IA collegata al pannello di amministrazione (MCP)',
        'platform.admin_mcp_connection_revoke':
            'App IA scollegata dal pannello di amministrazione (MCP)',
        'platform.admin_mcp_refresh_reuse':
            'Connessione MCP di amministrazione chiusa: è stata riutilizzata una vecchia chiave',
        'platform.admin_mcp_tool_call':
            'Strumento usato tramite l’MCP di amministrazione',
        'platform.extension_settings':
            'Distribuzione dell’estensione modificata',
        'platform.extension_state':
            'Stato di una versione dell’estensione modificato',
        'platform.google_conversions_export':
            'Conversioni scaricate per Google Ads',
        'platform.google_sync_request':
            'Sincronizzazione dei dati Google richiesta',
        'platform.mobile_sourcemap_token_rotate':
            'Token di caricamento delle source map dell’app mobile sostituito',
        'platform.mobile_versions_update':
            'Versioni dell’app mobile modificate',
        'platform.plan_extensions': 'Estensioni del piano modificate',
        'tenant.extension_grant': 'Estensione concessa a un’azienda',
        'tenant.extension_revoke': 'Estensione concessa a un’azienda terminata',
        'user.owner_transferred': 'Proprietà dello spazio di lavoro trasferita',
        'conversation.transfer': 'Conversazione trasferita',
        'template.button_automations':
            'Automazioni dei pulsanti del modello modificate',
        'template.departments': 'Modello aperto ai reparti',
        'department.restore': 'Reparto ripristinato',
        'department.delete': 'Reparto eliminato',
    },
    schema: {
        'minimum string length is 1': 'Questo campo è obbligatorio.',
        'minimum string length is %d': 'Inserisca almeno {1} caratteri.',
        'maximum string length is %d': 'Inserisca al massimo {1} caratteri.',
        'number must be at least %s': 'Inserisca {1} o più.',
        'number must be at most %s': 'Inserisca {1} o meno.',
        'number must be more than %s': 'Inserisca un valore maggiore di {1}.',
        'number must be less than %s': 'Inserisca un valore minore di {1}.',
        'minimum number of items is 1': 'Scelga almeno un’opzione.',
        'minimum number of items is %d': 'Scelga almeno {1} opzioni.',
        'maximum number of items is %d': 'Scelga al massimo {1} opzioni.',
        'duplicate items found': 'Lo stesso valore è stato inserito due volte.',
        'string doesn\'t match the format "email"%s':
            'Inserisca un indirizzo e-mail valido.',
        'string doesn\'t match the format "uri"%s':
            'Inserisca un indirizzo valido (https://…).',
        'string doesn\'t match the format "date"%s':
            'Inserisca una data valida.',
        'string doesn\'t match the format "date-time"%s':
            'Inserisca una data e un’ora valide.',
        'value doesn\'t match any schema from "%s"':
            'Questo valore non è valido.',
        "string doesn't match the %s": 'Il formato non è valido.',
        'value must be an integer': 'Inserisca un numero intero.',
        'value must be a number': 'Inserisca un numero.',
        'value is not one of the allowed values %s':
            'Scelga una delle opzioni.',
        'Value is not nullable': 'Questo campo è obbligatorio.',
        'property "%s" is missing': 'Questo campo è obbligatorio.',
    },
};

export default apiTexts;

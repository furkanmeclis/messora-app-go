import type { ApiTexts } from '../../api-texts.ts';

/** The API's English texts in Spanish (see ../../api-texts.ts). */
const apiTexts: ApiTexts = {
    validation: {
        'The file is protected by a password':
            'El archivo está protegido con contraseña.',
        'The file is damaged': 'El archivo está dañado.',
        'The file is empty': 'El archivo está vacío.',
        'The file is larger than %d MB': 'El archivo supera los {1} MB.',
        'Ora reads JPEG, PNG and WebP pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files':
            'Ora lee imágenes JPEG, PNG y WebP, y archivos PDF, Word (.docx), Excel (.xlsx), CSV y de texto.',
        'A message carries at most %d files':
            'Un mensaje admite como máximo {1} archivos.',
        'This file is not there any more: add it again':
            'Este archivo ya no está. Añádalo de nuevo.',
        'Trying again is automatic (auto), at a chosen time (at) or off.':
            'El nuevo intento es automático (auto), a una hora elegida (at) o desactivado (off).',
        'Choose one or two more tries.': 'Elija uno o dos intentos más.',
        'Choose the date and time of the next try; only a chosen time (at) has one.':
            'Elija la fecha y la hora del próximo intento; solo una hora elegida (at) las tiene.',
        'There is no last date when nobody is tried again.':
            'No hay fecha límite cuando no se vuelve a intentar con nadie.',
        'The next try is at least 24 hours after Meta put the message off; choose a later time.':
            'El próximo intento es como mínimo 24 horas después de que Meta aplazara el mensaje; elija una hora posterior.',
        'The next try is at most 30 days away.':
            'El próximo intento es como máximo dentro de 30 días.',
        'The last date is after the next try.':
            'La fecha límite debe ser posterior al próximo intento.',
        'The last date is at most 31 days away.':
            'La fecha límite es como máximo dentro de 31 días.',
        'A phrase needs at least 3 letters or digits.':
            'Una frase necesita al menos 3 letras o cifras.',
        'Use off, label or apply.': 'Use off, label o apply.',
        'Use 0 to %d seconds.': 'Indique de 0 a {1} segundos.',
        'Use at least the minimum and at most %d seconds.':
            'Al menos el valor mínimo y como máximo {1} segundos.',
        'At most %d phrases of your own.': 'Como máximo {1} frases propias.',
        'Turn on at least one signal, or turn the recognition off.':
            'Active al menos una señal o desactive la detección.',
        'Use at least 1 and at most the number of signals that are on.':
            'Al menos 1 y como máximo el número de señales activas.',
        'Choose at least one effect, or only label the messages.':
            'Elija al menos un efecto o solo marque los mensajes.',
        'Use 1 to %d messages a month.': 'Indique de 1 a {1} mensajes al mes.',
        'This step cannot be carried out here: the flow does not reach it, or it cannot run with this contact and data.':
            'Este paso no puede realizarse aquí: el flujo no llega a él o no puede ejecutarse con este contacto y estos datos.',
        'This number belongs to one of your contacts: choose the contact instead.':
            'Este número pertenece a uno de sus contactos: elija el contacto en su lugar.',
        'Enter a phone number for the sample contact.':
            'Introduzca un número de teléfono para el contacto de ejemplo.',
        'A campaign has at most 20 labels.':
            'Una campaña tiene como máximo 20 etiquetas.',
        'Unknown label.': 'Esta etiqueta ya no existe.',
        'Choose 1 to 500 campaigns.': 'Elija de 1 a 500 campañas.',
        'Choose a contact or sample data, not both.':
            'Elija un contacto o datos de ejemplo, no ambos.',
        'Name a campaign, or a template and its language.':
            'Indique una campaña, o una plantilla y su idioma.',
        'Nobody to take the sample from has a value for {{%s}}: choose another sample or add a fallback.':
            'Ninguna de las personas que sirven de ejemplo tiene un valor para {{{1}}}: elija otro ejemplo o añada un valor alternativo.',
        'The text has an unknown placeholder. Choose one from the Insert menu, such as {{first_name}}.':
            'El texto contiene un marcador desconocido. Elija uno del menú «Insertar», por ejemplo {{first_name}}.',
        'Only {{contact.name}} and {{agent.name}} can be used as placeholders.':
            'Como marcadores solo se pueden usar {{contact.name}} y {{agent.name}}.',
        'Set the working hours: at least one day, each opening ending after it starts.':
            'Defina el horario laboral: al menos un día y cada cierre después de su apertura.',
        'Choose İleti Merkezi, NetGSM or direct İYS access':
            'Elige İleti Merkezi, NetGSM o el acceso directo a İYS',
        "Use the İYS code's digits": 'Introduce los dígitos del código de İYS',
        "Use the brand code's digits":
            'Introduce los dígitos del código de marca',
        'A MERSİS number has 16 digits': 'Un número MERSİS tiene 16 dígitos',
        "Enter the company's trade name":
            'Introduce la razón social de la empresa',
        'Use at most 200 characters': 'Usa 200 caracteres como máximo',
        'Use at most 120 characters': 'Usa 120 caracteres como máximo',
        "Enter the sole trader's name":
            'Introduce el nombre del empresario individual',
        "Enter the sole trader's identity number":
            'Introduce el número de identidad del empresario individual',
        'Enter a valid 11-digit identity number':
            'Introduce un número de identidad válido de 11 dígitos',
        'Choose at most 20 people': 'Elige 20 personas como máximo',
        'Choose active members of the workspace':
            'Elige miembros activos del espacio de trabajo',
        'Not a field of this provider': 'No es un campo de este proveedor',
        'Choose install, consented_only or dismissed':
            'Elige install, consented_only o dismissed',
        'Say why the report is not sent':
            'Indica por qué no se envía la comunicación',
        'Say why (1–500 characters)': 'Indica el motivo (1–500 caracteres)',
        'Use a date (YYYY-MM-DD)': 'Introduce una fecha (AAAA-MM-DD)',
        'The end is before the start': 'El final es anterior al inicio',
        'Export at most 366 days at a time':
            'Exporta como máximo 366 días a la vez',
        'Confirm that your customers were informed and that you have a legal basis for handing over your contacts and chats.':
            'Confirme que ha informado a sus clientes y que tiene una base jurídica para transferir sus contactos y chats.',
        'Rollout is all or workspaces.': 'El alcance es all o workspaces.',
        'At most 1000 workspaces.': 'Como máximo 1000 espacios de trabajo.',
        'A workspace does not exist.': 'Un espacio de trabajo no existe.',
        'Name is required.': 'El nombre es obligatorio.',
        'Name is limited to 200 characters.':
            'El nombre puede tener como máximo 200 caracteres.',
        'Name is at most 120 characters.':
            'El nombre puede tener como máximo 120 caracteres.',
        'Name is 1–120 characters.':
            'El nombre debe tener entre 1 y 120 caracteres.',
        'Too long.': 'Demasiado largo.',
        'Nothing to change': 'No hay nada que cambiar.',
        'Text is required.': 'El texto es obligatorio.',
        'A title and a text are required':
            'El título y el texto son obligatorios.',
        'A title is required': 'El título es obligatorio.',
        'A text is required': 'El texto es obligatorio.',
        'At most 1024 characters.': 'Como máximo 1024 caracteres.',
        'At most 500 characters': 'Como máximo 500 caracteres.',
        'At most 200 characters': 'Como máximo 200 caracteres.',
        'At most 2000 characters': 'Como máximo 2000 caracteres.',
        'At most 4000 characters': 'Como máximo 4000 caracteres.',
        'Use HH:MM': 'Use el formato HH:MM.',
        'Use HH:MM.': 'Use el formato HH:MM.',
        'Use HH:MM (00:00–23:59).': 'Use el formato HH:MM (00:00–23:59).',
        'Unknown time zone': 'Zona horaria desconocida.',
        'Unknown time zone.': 'Zona horaria desconocida.',
        'Invalid cursor': 'La lista ha cambiado. Actualice la página.',
        'Invalid cursor.': 'La lista ha cambiado. Actualice la página.',
        'Invalid filter.': 'Filtro no válido.',
        'Search is limited to 100 characters.':
            'La búsqueda puede tener como máximo 100 caracteres.',
        'Enter your name': 'Introduzca su nombre.',
        'Enter a name.': 'Introduzca un nombre.',
        'Enter a valid phone number.':
            'Introduzca un número de teléfono válido.',
        'Enter a valid e-mail address':
            'Introduzca una dirección de correo electrónico válida.',
        'This is already your e-mail address':
            'Esta ya es su dirección de correo electrónico.',
        'Enter your password': 'Introduzca su contraseña.',
        'Current password is incorrect': 'La contraseña actual no es correcta.',
        'Use at least 12 characters': 'Use al menos 12 caracteres.',
        'Use at most 256 characters': 'Use como máximo 256 caracteres.',
        'This password is too common': 'Esta contraseña es demasiado común.',
        'Do not use your e-mail address in your password':
            'No use su dirección de correo electrónico en la contraseña.',
        'Use more varied characters': 'Use caracteres más variados.',
        'Enter the code from your authenticator app':
            'Introduzca el código de su aplicación de autenticación.',
        'Enter either an authenticator code or a recovery code':
            'Introduzca un código de autenticación o un código de recuperación.',
        'The code is incorrect. Check the time on your phone and try again.':
            'El código no es correcto. Compruebe la hora de su teléfono y vuelva a intentarlo.',
        'Name the passkey (at most 64 characters)':
            'Ponga un nombre a la llave de acceso (como máximo 64 caracteres).',
        'The passkey request expired. Try again.':
            'La solicitud de la llave de acceso ha caducado. Vuelva a intentarlo.',
        'The passkey could not be verified. Try again.':
            'No se ha podido verificar la llave de acceso. Vuelva a intentarlo.',
        'The passkey must verify you (PIN, fingerprint or face).':
            'La llave de acceso debe verificar su identidad (PIN, huella dactilar o rostro).',
        'This sign-up link expired. Start again with GitHub, Google or Apple.':
            'Este enlace de registro ha caducado. Vuelva a empezar con GitHub, Google o Apple.',
        'Use 3–30 lowercase letters, digits or single hyphens inside':
            'Use de 3 a 30 letras minúsculas, dígitos o guiones simples en el interior.',
        'The file is empty.': 'El archivo está vacío.',
        'The file is larger than %d MB.': 'El archivo supera los {1} MB.',
        'This file type is limited to %d MB.':
            'Este tipo de archivo puede tener como máximo {1} MB.',
        'WhatsApp does not accept this file type.':
            'WhatsApp no acepta este tipo de archivo.',
        'The upload could not be read.':
            'No se ha podido leer el archivo subido.',
        'The media library is not available.':
            'La biblioteca multimedia no está disponible.',
        'A file name is required.': 'El nombre del archivo es obligatorio.',
        'The logo must be a PNG, JPEG, WebP or SVG image.':
            'El logotipo debe ser una imagen PNG, JPEG, WebP o SVG.',
        'Web pages and SVG files cannot be stored in the library.':
            'Las páginas web y los archivos SVG no se pueden guardar en la biblioteca.',
        'This file is not a JPEG, PNG, WebP or GIF image.':
            'Este archivo no es una imagen JPEG, PNG, WebP o GIF.',
        'The library keeps images, videos, audio and documents (PDF, Office, text).':
            'La biblioteca guarda imágenes, vídeos, audio y documentos (PDF, Office, texto).',
        'Library files are limited to 100 MB.':
            'Los archivos de la biblioteca pueden tener como máximo 100 MB.',
        'This kind of media cannot come from the library.':
            'Este tipo de contenido multimedia no puede proceder de la biblioteca.',
        '%q is %.1f MB; WhatsApp accepts %s.':
            '«{1}» ocupa {2} MB; WhatsApp acepta {3}.',
        '%q is larger than %d pixels on an edge, which WhatsApp refuses.':
            '«{1}» supera los {2} píxeles en uno de sus lados, y WhatsApp lo rechaza.',
        '%q is a GIF: WhatsApp does not take GIF images (an animated one would show a single still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            '«{1}» es un GIF: WhatsApp no acepta imágenes GIF (uno animado mostraría un solo fotograma fijo). Envíalo como vídeo MP4 o guárdalo como JPEG o PNG.',
        '%q could not be read as an image when it was uploaded, so it cannot be prepared for WhatsApp.':
            '«{1}» no se pudo leer como imagen al subirlo, así que no se puede preparar para WhatsApp.',
        '%q is %d×%d pixels; images of up to %d megapixels are prepared for WhatsApp.':
            '«{1}» mide {2}×{3} píxeles; para WhatsApp se preparan imágenes de hasta {4} megapíxeles.',
        'Animated GIFs cannot be sent as WhatsApp images (WhatsApp would show one still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Los GIF animados no se pueden enviar como imágenes de WhatsApp (WhatsApp mostraría un solo fotograma fijo). Envíalo como vídeo MP4 o guárdalo como JPEG o PNG.',
        'GIF images cannot be sent as WhatsApp images. Save it as a JPEG or PNG.':
            'Las imágenes GIF no se pueden enviar como imágenes de WhatsApp. Guárdala como JPEG o PNG.',
        'Animated WebP images cannot be sent as WhatsApp images. Send it as an MP4 video, or save it as a JPEG or PNG.':
            'Las imágenes WebP animadas no se pueden enviar como imágenes de WhatsApp. Envíala como vídeo MP4 o guárdala como JPEG o PNG.',
        'This file is not a JPEG, PNG or WebP image.':
            'Este archivo no es una imagen JPEG, PNG o WebP.',
        'The image could not be read.': 'No se pudo leer la imagen.',
        'The image is %d×%d pixels; images of up to %d megapixels are converted for WhatsApp.':
            'La imagen mide {1}×{2} píxeles; para WhatsApp se convierten imágenes de hasta {3} megapíxeles.',
        'The image is larger than 100 MB.': 'La imagen supera los 100 MB.',
        'The image could not be made small enough for WhatsApp.':
            'No se pudo reducir la imagen lo suficiente para WhatsApp.',
        'Template examples are images, videos or documents.':
            'Los ejemplos de plantilla son imágenes, vídeos o documentos.',
        'A name of 1 to 240 characters is required.':
            'Se necesita un nombre de 1 a 240 caracteres.',
        'A folder name is at most 120 characters.':
            'El nombre de una carpeta puede tener como máximo 120 caracteres.',
        'A tag is at most 40 characters.':
            'Una etiqueta puede tener como máximo 40 caracteres.',
        'At most 20 tags.': 'Como máximo 20 etiquetas.',
        'This library file does not exist or is not shared with you.':
            'Este archivo de la biblioteca no existe o no se ha compartido con usted.',
        'Unknown segment.': 'Segmento desconocido.',
        'Unknown group.': 'Grupo desconocido.',
        'Unknown tag.': 'Etiqueta desconocida.',
        'Choose a tag.': 'Elija una etiqueta.',
        'Choose a group.': 'Elija un grupo.',
        'Note is empty.': 'La nota está vacía.',
        'Note is limited to 500 characters.':
            'La nota puede tener como máximo 500 caracteres.',
        'E-mail address is not valid.':
            'La dirección de correo electrónico no es válida.',
        'Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.':
            'Introduzca un número de teléfono válido: como se marca en su país o con el prefijo internacional, p. ej. +905551112233.',
        'A tag cannot be merged with itself.':
            'Una etiqueta no puede fusionarse consigo misma.',
        'A contact cannot be merged with itself.':
            'Un contacto no puede fusionarse consigo mismo.',
        'At most 50 extra attributes.': 'Como máximo 50 atributos adicionales.',
        'Attribute names are 1–60 characters, values up to 1000.':
            'Los nombres de los atributos tienen de 1 a 60 caracteres y los valores, hasta 1000.',
        'At most 50 tags per contact.':
            'Como máximo 50 etiquetas por contacto.',
        'Tags are 1–60 characters.':
            'Las etiquetas tienen de 1 a 60 caracteres.',
        'The contact type is at most 60 characters.':
            'El tipo de contacto puede tener como máximo 60 caracteres.',
        'Upload a CSV (.csv) or Excel (.xlsx) file.':
            'Suba un archivo CSV (.csv) o Excel (.xlsx).',
        'Could not read a header row from the file.':
            'No se ha podido leer una fila de encabezado del archivo.',
        'The file has more than %d columns.':
            'El archivo tiene más de {1} columnas.',
        'The file is not UTF-8 encoded; save it as "CSV UTF-8".':
            'El archivo no está codificado en UTF-8; guárdelo como «CSV UTF-8».',
        'Every column needs a unique, non-empty header.':
            'Cada columna necesita un encabezado único y no vacío.',
        'The file is not valid CSV near row %d.':
            'El archivo no es un CSV válido cerca de la fila {1}.',
        'The file has a header but no rows.':
            'El archivo tiene encabezado, pero no tiene filas.',
        'Choose the column that holds phone numbers.':
            'Elija la columna que contiene los números de teléfono.',
        'Column %q is not in the file.':
            'La columna «{1}» no está en el archivo.',
        'A bulk action is limited to %d contacts. Narrow the selection.':
            'Una acción masiva puede afectar como máximo a {1} contactos. Reduzca la selección.',
        'The file is not a readable Excel workbook (.xlsx).':
            'El archivo no es un libro de Excel (.xlsx) legible.',
        'The workbook has no worksheets.':
            'El libro no tiene hojas de cálculo.',
        'The first worksheet could not be read.':
            'No se ha podido leer la primera hoja de cálculo.',
        'Reason is limited to 500 characters.':
            'El motivo puede tener como máximo 500 caracteres.',
        '%q is also a stop word.': '«{1}» también es una palabra de baja.',
        'At most %d entries.': 'Como máximo {1} entradas.',
        'Entries are 1–%d characters and contain a letter or digit.':
            'Las entradas tienen de 1 a {1} caracteres y contienen una letra o un dígito.',
        'Messages are limited to %d characters.':
            'Los mensajes pueden tener como máximo {1} caracteres.',
        'Write the confirmation message or turn confirmations off.':
            'Escriba el mensaje de confirmación o desactive las confirmaciones.',
        'Text is limited to 4096 characters.':
            'El texto puede tener como máximo 4096 caracteres.',
        'Captions are limited to 1024 characters.':
            'Los pies de foto pueden tener como máximo 1024 caracteres.',
        'Audio and stickers cannot have a caption.':
            'El audio y los stickers no pueden llevar pie de foto.',
        'Choose an active user who can read conversations.':
            'Elija un usuario activo que pueda leer conversaciones.',
        'A note has 1 to 4000 characters.':
            'Una nota tiene de 1 a 4000 caracteres.',
        "This template is not available on the conversation's WhatsApp account.":
            'Esta plantilla no está disponible en la cuenta de WhatsApp de la conversación.',
        '{{%s}} is empty for this contact; type a value or add a fallback.':
            '{{{1}}} está vacío para este contacto; escriba un valor o añada un valor alternativo.',
        'This message is not in the conversation.':
            'Este mensaje no está en la conversación.',
        'This message has not reached WhatsApp yet; react once it is sent.':
            'Este mensaje aún no ha llegado a WhatsApp; reaccione cuando se haya enviado.',
        "No template with this name and language on the sender's account; sync templates first.":
            'No hay ninguna plantilla con este nombre e idioma en la cuenta del remitente; sincronice primero las plantillas.',
        'The template parameters are malformed.':
            'Los parámetros de la plantilla no tienen un formato correcto.',
        'Template name and language are required.':
            'El nombre y el idioma de la plantilla son obligatorios.',
        'Audience is required.': 'La audiencia es obligatoria.',
        'Invalid audience.': 'Audiencia no válida.',
        'Choose at least one contact.': 'Elija al menos un contacto.',
        'A contact list audience has at most %d contacts.':
            'Una audiencia de lista de contactos tiene como máximo {1} contactos.',
        'A follow-up campaign takes at most %d contacts; narrow the selection.':
            'Una campaña de seguimiento admite como máximo {1} contactos; reduzca la selección.',
        'The selection has no contacts.': 'La selección no tiene contactos.',
        'Choose the tag or group.': 'Elija la etiqueta o el grupo.',
        'Choose the earlier campaign.': 'Elija la campaña anterior.',
        'Choose at least one reason the customers were not reached.':
            'Elija al menos un motivo por el que no se llegó a los clientes.',
        'Unknown campaign.': 'Campaña desconocida.',
        'Unknown phone number.': 'Número de teléfono desconocido.',
        "The campaign's phone number no longer exists.":
            'El número de teléfono de la campaña ya no existe.',
        "The template does not exist on the sender's account; sync templates first.":
            'La plantilla no existe en la cuenta del remitente; sincronice primero las plantillas.',
        'The template is %s; only approved templates can be sent.':
            'El estado de la plantilla es {1}; solo se pueden enviar plantillas aprobadas.',
        'The template needs a value for {{%s}}.':
            'La plantilla necesita un valor para {{{1}}}.',
        'This template has no media header; remove the header media.':
            'Esta plantilla no tiene encabezado multimedia; quite el contenido multimedia del encabezado.',
        'This template has a location header: give the latitude and longitude.':
            'Esta plantilla tiene un encabezado de ubicación: indique la latitud y la longitud.',
        'Latitude is a number between -90 and 90.':
            'La latitud es un número entre -90 y 90.',
        'Longitude is a number between -180 and 180.':
            'La longitud es un número entre -180 y 180.',
        'This authentication template needs the one-time code.':
            'Esta plantilla de autenticación necesita el código de un solo uso.',
        'The code is at most %d characters.':
            'El código puede tener como máximo {1} caracteres.',
        'This template has a copy code button: give the code.':
            'Esta plantilla tiene un botón para copiar código: indique el código.',
        'A limited-time offer needs the time the offer ends.':
            'Una oferta por tiempo limitado necesita la hora en que termina la oferta.',
        'This carousel has %d cards: fill each of them.':
            'Este carrusel tiene {1} tarjetas: rellene cada una de ellas.',
        'Media links must use https.':
            'Los enlaces multimedia deben usar https.',
        'Unknown offer.': 'Oferta desconocida.',
        'The offer %q has ended; choose a running or upcoming offer.':
            'La oferta «{1}» ha terminado; elija una oferta en curso o próxima.',
        'The campaign is %s; only finished campaigns (completed, cancelled or failed) can be targeted again.':
            'Solo se puede volver a dirigir a campañas finalizadas (completadas, canceladas o fallidas).',
        'The window is 20–10000 sends.': 'La ventana es de 20 a 10 000 envíos.',
        'The minimum is between 1 and the window.':
            'El mínimo está entre 1 y el tamaño de la ventana.',
        'The rate is a percentage above 0.':
            'La tasa es un porcentaje superior a 0.',
        'The attribution window is 1–30 days.':
            'La ventana de atribución es de 1 a 30 días.',
        'The rate cap is between 0 and 1000 messages per second.':
            'El límite de velocidad está entre 0 y 1000 mensajes por segundo.',
        'Use a public https:// address.': 'Use una dirección https:// pública.',
        'Use a full web address (https://…).':
            'Use una dirección web completa (https://…).',
        'The title is required (at most 120 characters).':
            'El título es obligatorio (como máximo 120 caracteres).',
        'The description is at most 2000 characters.':
            'La descripción puede tener como máximo 2000 caracteres.',
        'The discount is at most 60 characters.':
            'El descuento puede tener como máximo 60 caracteres.',
        'The product is at most 200 characters.':
            'El producto puede tener como máximo 200 caracteres.',
        'Give the start and the end of the offer.':
            'Indique el inicio y el fin de la oferta.',
        'The offer must end after it starts.':
            'La oferta debe terminar después de empezar.',
        'The offer must end in the future.':
            'La oferta debe terminar en el futuro.',
        'The coupon code is at most 20 characters.':
            'El código de cupón puede tener como máximo 20 caracteres.',
        'Unknown template.': 'Plantilla desconocida.',
        'Limited-time offer templates take coupon codes of at most 15 characters.':
            'Las plantillas de oferta por tiempo limitado admiten códigos de cupón de como máximo 15 caracteres.',
        'A template with this name and language exists already. Choose another name.':
            'Ya existe una plantilla con este nombre e idioma. Elija otro nombre.',
        'Use lowercase letters, digits and underscores.':
            'Use letras minúsculas, dígitos y guiones bajos.',
        'A BODY component is required.': 'Se necesita un componente BODY.',
        'The body text is required.': 'El texto del cuerpo es obligatorio.',
        'The body is at most %d characters here.':
            'Aquí el cuerpo puede tener como máximo {1} caracteres.',
        'Meta needs a sample value for every variable.':
            'Meta necesita un valor de ejemplo para cada variable.',
        'Meta needs a sample value for {{%s}}.':
            'Meta necesita un valor de ejemplo para {{{1}}}.',
        "Meta needs a sample value for the URL's variable.":
            'Meta necesita un valor de ejemplo para la variable de la URL.',
        'Numbered variables must run {{1}}, {{2}}, {{3}} … without gaps.':
            'Las variables numeradas deben ir {{1}}, {{2}}, {{3}} … sin saltos.',
        'A text header needs its text.':
            'Un encabezado de texto necesita su texto.',
        'A text header is at most %d characters.':
            'Un encabezado de texto puede tener como máximo {1} caracteres.',
        'A text header has at most one variable.':
            'Un encabezado de texto tiene como máximo una variable.',
        'Meta reviews media headers with a sample file: upload one.':
            'Meta revisa los encabezados multimedia con un archivo de ejemplo: suba uno.',
        'A footer needs its text (or remove the footer).':
            'Un pie de página necesita su texto (o quite el pie de página).',
        'The footer is at most %d characters.':
            'El pie de página puede tener como máximo {1} caracteres.',
        'The body cannot start or end with a variable: write some text before and after it.':
            'El texto no puede empezar ni terminar con una variable: escriba algo antes y después.',
        'The footer cannot contain variables.':
            'El pie de página no puede contener variables.',
        'Add at least one button (or remove the buttons).':
            'Añada al menos un botón (o quite los botones).',
        'A template has at most %d buttons.':
            'Una plantilla tiene como máximo {1} botones.',
        'Keep quick reply buttons together: all of them before or after the other buttons.':
            'Mantenga juntos los botones de respuesta rápida: todos antes o después de los demás botones.',
        'The button needs a label.': 'El botón necesita una etiqueta.',
        'A button label is at most %d characters.':
            'La etiqueta de un botón puede tener como máximo {1} caracteres.',
        'Enter the phone number to call (at most %d characters).':
            'Introduzca el número de teléfono al que llamar (como máximo {1} caracteres).',
        'A copy code button needs a sample code.':
            'Un botón para copiar código necesita un código de ejemplo.',
        'Enter the web address (at most %d characters).':
            'Introduzca la dirección web (como máximo {1} caracteres).',
        'Enter a full web address starting with https://.':
            'Introduzca una dirección web completa que empiece por https://.',
        'A URL has at most one variable, at its very end (e.g. https://shop.example/{{1}}).':
            'Una URL tiene como máximo una variable, justo al final (p. ej., https://shop.example/{{1}}).',
        'Every card needs an image or video header.':
            'Cada tarjeta necesita un encabezado de imagen o vídeo.',
        'Upload a sample image or video for the card.':
            'Suba una imagen o un vídeo de ejemplo para la tarjeta.',
        'All cards use the same header type (all images or all videos).':
            'Todas las tarjetas usan el mismo tipo de encabezado (todas imágenes o todas vídeos).',
        'Card body text goes on every card or on none.':
            'El texto del cuerpo de la tarjeta va en todas las tarjetas o en ninguna.',
        'All cards have the same buttons, in the same order.':
            'Todas las tarjetas tienen los mismos botones, en el mismo orden.',
        'Use the Android package name, e.g. com.example.app.':
            'Use el nombre del paquete de Android, p. ej., com.example.app.',
        'The app signature hash is 11 characters (letters, digits, + / =).':
            'El hash de la firma de la aplicación tiene 11 caracteres (letras, dígitos, + / =).',
        'App ID must be numeric.': 'El App ID debe ser numérico.',
        'WhatsApp Business Account ID must be numeric.':
            'El ID de la cuenta de WhatsApp Business debe ser numérico.',
        'The App secret is required (Meta app → App settings → Basic).':
            'El App secret es obligatorio (aplicación de Meta → Configuración de la aplicación → Básica).',
        'Access token looks too short.':
            'El token de acceso parece demasiado corto.',
        'The PIN is 6 digits.': 'El PIN tiene 6 dígitos.',
        'The rate card was not imported: ':
            'No se ha importado la tabla de tarifas: ',
        'Finish the setup before enabling: ':
            'Complete la configuración antes de activar: ',
        'A step refers to a group that does not exist.':
            'Un paso hace referencia a un grupo que no existe.',
        'The window must end at another time than it starts.':
            'La ventana debe terminar a una hora distinta de la de inicio.',
        'Quiet hours must end at another time than they start.':
            'Las horas de silencio deben terminar a una hora distinta de la de inicio.',
        'Choose at least one day.': 'Elija al menos un día.',
        'Choose at least one event.': 'Elija al menos un evento.',
        'Enter a valid URL.': 'Introduzca una URL válida.',
        'This destination is not allowed: ': 'Este destino no está permitido: ',
        'The host name could not be resolved.':
            'No se ha podido resolver el nombre de host.',
        'This plan cannot be requested': 'Este plan no se puede solicitar.',
        'The workspace is on this plan already':
            'El espacio de trabajo ya tiene este plan.',
        'This plan cannot be chosen.': 'Este plan no se puede elegir.',
        'The workspace is on this plan, contact tier and cycle already.':
            'El espacio de trabajo ya tiene este plan, nivel de contactos y ciclo.',
        'The message balance is retired: every company pays Meta for its messages itself.':
            'El saldo de mensajes se ha retirado: cada empresa paga sus mensajes directamente a Meta.',
        "A company's tax number (VKN) has 10 digits.":
            'El número de identificación fiscal de una empresa (VKN) tiene 10 dígitos.',
        'Enter the tax office.': 'Introduzca la oficina tributaria.',
        'Enter a valid 11-digit Turkish identity number (TCKN).':
            'Introduzca un número de identidad turco (TCKN) válido de 11 dígitos.',
        'Enter the company title or the full name.':
            'Introduzca la razón social o el nombre completo.',
        'Enter the invoice address.': 'Introduzca la dirección de facturación.',
        'Enter the e-mail address invoices go to.':
            'Introduzca la dirección de correo electrónico a la que se envían las facturas.',
        'There is no such code.': 'No existe ese código.',
        'Write a short subject': 'Escriba un asunto breve.',
        'Describe the problem or the question':
            'Describa el problema o la pregunta.',
        'Write a reply': 'Escriba una respuesta.',
        'Choose one of the categories': 'Elija una de las categorías.',
        'Unknown category': 'Categoría desconocida.',
        'At most %d files per message': 'Como máximo {1} archivos por mensaje.',
        'An attachment was not found or was sent already; upload it again':
            'No se ha encontrado un archivo adjunto o ya se había enviado; vuelva a subirlo.',
        'Accept every declaration: ': 'Acepte todas las declaraciones: ',
        'Give a reason (at most 500 characters)':
            'Indique un motivo (como máximo 500 caracteres).',
        'Grant between 1 and 1,000,000,000 credits':
            'Conceda entre 1 y 1 000 000 000 de créditos.',
        'Adjust by a whole number of credits other than 0':
            'Ajuste por un número entero de créditos distinto de 0.',
        'Between 1 and 1,000,000,000 credits, or null':
            'Entre 1 y 1 000 000 000 de créditos, o null.',
        'Between 1 and 10,000,000 messages a day, or null':
            'Entre 1 y 10 000 000 de mensajes al día, o null.',
        'A whole number of credits from 0 to 1,000,000':
            'Un número entero de créditos de 0 a 1 000 000.',
        'The range is at most %d days':
            'El intervalo puede ser como máximo de {1} días.',
        'from is after to': '«from» es posterior a «to».',
        'Unknown phone number': 'Número de teléfono desconocido.',
        'The plan does not include the partner feature':
            'El plan no incluye la función de partner.',
        'The plan does not include the public API':
            'El plan no incluye la API pública.',
        'The applicant does not own this workspace':
            'El solicitante no es el propietario de este espacio de trabajo.',
        "Choose one of the applicant's workspaces":
            'Elija uno de los espacios de trabajo del solicitante.',
        'Give the applicant a reason': 'Indique un motivo al solicitante.',
        'Give the company a reason': 'Indique un motivo a la empresa.',
        'An account with this e-mail address already exists. Sign in, or reset your password.':
            'Ya existe una cuenta con esta dirección de correo electrónico. Inicie sesión o restablezca su contraseña.',
        'This verification link is invalid or was already used.':
            'Este enlace de verificación no es válido o ya se ha utilizado.',
        'This verification link has expired. Request a new one.':
            'Este enlace de verificación ha caducado. Solicite uno nuevo.',
        "Enter your company's name": 'Introduzca el nombre de su empresa.',
        'This address is already taken': 'Esta dirección ya está en uso.',
        'This address is reserved': 'Esta dirección está reservada.',
        'Passkeys are not available at this address. Sign in with your password.':
            'Las llaves de acceso no están disponibles en esta dirección. Inicie sesión con su contraseña.',
        "The authenticator's answer could not be read. Try again.":
            'No se ha podido leer la respuesta del autenticador. Vuelva a intentarlo.',
        'This sign-in method is not available.':
            'Este método de inicio de sesión no está disponible.',
        'This sign-in attempt expired or was already used. Start again.':
            'Este intento de inicio de sesión ha caducado o ya se ha utilizado. Vuelva a empezar.',
        'The provider did not confirm the sign-in. Try again.':
            'El proveedor no ha confirmado el inicio de sesión. Vuelva a intentarlo.',
        'Unknown sector.': 'Sector desconocido.',
        'Choose immediate, hourly or daily.':
            'Elija inmediato, cada hora o diario.',
        'Write a message of at most %d characters':
            'Escriba un mensaje de como máximo {1} caracteres.',
        'The title is at most 200 characters':
            'El título puede tener como máximo 200 caracteres.',
        'The saved segment is no longer valid: ':
            'El segmento guardado ya no es válido: ',
        'Unknown contact field %q.': 'Campo de contacto desconocido: «{1}».',
        'definition is empty': 'la definición está vacía',
        'a group needs at least one rule':
            'un grupo necesita al menos una regla',
        'must be a string': 'debe ser una cadena de texto',
        'must be a whole number of days between 1 and 3650':
            'debe ser un número entero de días entre 1 y 3650',
        'must be a date (2026-01-31) or RFC 3339 time':
            'debe ser una fecha (2026-01-31) o una hora RFC 3339',
        'Choose contacts either by ids or by filter.':
            'Elija los contactos por ID o por filtro.',
        "Choose exactly one audience: a segment, a group, a tag, all contacts, a previous campaign's unreached customers or a list of contacts.":
            'Elija exactamente una audiencia: un segmento, un grupo, una etiqueta, todos los contactos, los clientes no alcanzados de una campaña anterior o una lista de contactos.',
        'Window must be between 1 and 10000 (0 = automatic).':
            'La ventana debe estar entre 1 y 10 000 (0 = automático).',
        'This template has a %s header: add the %s (upload or https link).':
            'Esta plantilla tiene un encabezado de tipo {1}: suba el archivo o introduzca un enlace https.',
        "This template's header is a %s, not a %s.":
            'El encabezado de esta plantilla es de tipo {1}, no {2}.',
        'Templates with a %s header are not supported.':
            'No se admiten plantillas con encabezado de tipo {1}.',
        'Button %d needs the end of its web address.':
            'El botón {1} necesita el final de su dirección web.',
        'At most 50 buttons can be mapped.':
            'Se pueden asignar como máximo 50 botones.',
        'Button payloads are 1–256 characters.':
            'Las cargas útiles de los botones tienen de 1 a 256 caracteres.',
        'Each button is positive, negative or neutral.':
            'Cada botón es positivo, negativo o neutro.',
        'Each quick reply maps to positive, negative or neutral.':
            'Cada respuesta rápida se asigna a positivo, negativo o neutro.',
        'Choose the attribute.': 'Elija el atributo.',
        'Choose red, yellow or off.': 'Elija rojo, amarillo o desactivado.',
        'Category must be MARKETING, UTILITY or AUTHENTICATION.':
            'La categoría debe ser MARKETING, UTILITY o AUTHENTICATION.',
        'Language code is required, e.g. en_US.':
            'El código de idioma es obligatorio, p. ej., en_US.',
        'Connect a WhatsApp account first.':
            'Conecte primero una cuenta de WhatsApp.',
        'This workspace has several WhatsApp accounts: choose one.':
            'Este espacio de trabajo tiene varias cuentas de WhatsApp: elija una.',
        'A template has at most one %s component.':
            'Una plantilla tiene como máximo un componente {1}.',
        'A template is either a carousel or a limited-time offer, not both.':
            'Una plantilla es un carrusel o una oferta por tiempo limitado, pero no ambas cosas.',
        'A limited-time offer needs a URL button (and optionally a copy code button).':
            'Una oferta por tiempo limitado necesita un botón de URL (y, opcionalmente, un botón para copiar código).',
        '{{%s}}: named variables use lowercase letters, digits and underscores, e.g. {{first_name}}.':
            '{{{1}}}: las variables con nombre usan letras minúsculas, dígitos y guiones bajos, p. ej., {{first_name}}.',
        '{{%s}}: numbered templates use {{1}}, {{2}} …; switch the variable format to named for {{%s}}.':
            '{{{1}}}: en las plantillas numeradas, las variables se numeran en orden; cambie el formato de las variables a «con nombre» para usar nombres.',
        'Give %d sample value(s), one per variable (got %d).':
            'Indique un valor de ejemplo por variable: se necesitan {1} y se han indicado {2}.',
        "A limited-time offer's header is an image or a video.":
            'El encabezado de una oferta por tiempo limitado es una imagen o un vídeo.',
        'Location headers are for utility and marketing templates only.':
            'Los encabezados de ubicación son solo para plantillas de utilidad y de marketing.',
        'Limited-time offer templates cannot have a footer.':
            'Las plantillas de oferta por tiempo limitado no pueden tener pie de página.',
        'Carousel templates have a message body and cards only, no footer.':
            'Las plantillas de carrusel solo tienen un cuerpo de mensaje y tarjetas, sin pie de página.',
        'In a carousel, buttons belong to the cards.':
            'En un carrusel, los botones pertenecen a las tarjetas.',
        'A limited-time offer has a copy code button and a URL button only.':
            'Una oferta por tiempo limitado solo tiene un botón para copiar código y un botón de URL.',
        'A template has at most %d %s button(s).':
            'Una plantilla tiene como máximo {1} botones de tipo {2}.',
        'A limited-time offer needs exactly one URL button.':
            'Una oferta por tiempo limitado necesita exactamente un botón de URL.',
        'The call button stays active between 1440 minutes (1 day) and 43200 (30 days).':
            'El botón de llamada permanece activo entre 1440 minutos (1 día) y 43 200 (30 días).',
        'One-time password buttons are for AUTHENTICATION templates only.':
            'Los botones de contraseña de un solo uso son solo para plantillas AUTHENTICATION.',
        'The offer needs its short text (e.g. "Expiring offer!").':
            'La oferta necesita su texto breve (p. ej., «¡Oferta a punto de caducar!»).',
        'The offer text is at most %d characters.':
            'El texto de la oferta puede tener como máximo {1} caracteres.',
        'A carousel has %d to %d cards.':
            'Un carrusel tiene de {1} a {2} tarjetas.',
        "A card's header is an image or a video.":
            'El encabezado de una tarjeta es una imagen o un vídeo.',
        'A card has 1 to %d buttons (or none).':
            'Una tarjeta tiene como máximo {1} botones (o ninguno).',
        'Card buttons are quick reply, URL or phone number buttons.':
            'Los botones de las tarjetas son de respuesta rápida, de URL o de número de teléfono.',
        'An authentication template needs its one-time password button.':
            'Una plantilla de autenticación necesita su botón de contraseña de un solo uso.',
        'The code expires after 1 to 90 minutes.':
            'El código caduca al cabo de 1 a 90 minutos.',
        'The autofill label is at most %d characters.':
            'La etiqueta de autocompletado puede tener como máximo {1} caracteres.',
        'Name 1 to %d Android apps (package name and signature hash).':
            'Indique de 1 a {1} aplicaciones de Android (nombre del paquete y hash de la firma).',
        "Zero-tap needs Meta's zero-tap terms to be accepted.":
            'Zero-tap requiere aceptar las condiciones de zero-tap de Meta.',
        'Template examples are JPEG, PNG or WebP images, MP4 videos or PDF documents.':
            'Los ejemplos de plantilla son imágenes JPEG, PNG o WebP, vídeos MP4 o documentos PDF.',
        'Add the App ID to this WhatsApp account (Channels → Edit) to create media templates.':
            'Añada el App ID a esta cuenta de WhatsApp (Canales → Editar) para crear plantillas multimedia.',
        'Meta rejected the file: ': 'Meta ha rechazado el archivo: ',
        'The offer must end in the future (or end it now with status expired).':
            'La oferta debe terminar en el futuro (o termínela ahora con el estado caducada).',
        'Template is %s; only approved templates can be sent.':
            'Estado de la plantilla: {1}. Solo se pueden enviar plantillas aprobadas.',
        'The customer has not written to this number in the last 24 hours; only approved templates can be sent.':
            'El cliente no ha escrito a este número en las últimas 24 horas; solo se pueden enviar plantillas aprobadas.',
        'Recipient must be a phone number in international format, e.g. +905551112233.':
            'El destinatario debe ser un número de teléfono en formato internacional, p. ej., +905551112233.',
        'Stickers cannot come from the library.':
            'Los stickers no pueden proceder de la biblioteca.',
        'The library file of this message was deleted.':
            'Se ha eliminado el archivo de la biblioteca de este mensaje.',
        '%q cannot be sent as WhatsApp %s: WhatsApp accepts %s.':
            '«{1}» no se puede enviar como {2} de WhatsApp: WhatsApp acepta {3}.',
        "Connecting through Messora's Meta app is not available.":
            'La conexión a través de la aplicación de Meta de Messora no está disponible.',
        "The code from Meta's popup is missing.":
            'Falta el código de la ventana emergente de Meta.',
        'Phone number ID must be numeric.':
            'El ID del número de teléfono debe ser numérico.',
        'Business ID must be numeric.': 'El ID de empresa debe ser numérico.',
        'Turning the Tech Provider on needs the App ID, the App secret and the Embedded Signup configuration ID.':
            'Para activar el Tech Provider se necesitan el App ID, el App secret y el ID de configuración de Embedded Signup.',
        'This value looks too short (at least %d characters, no spaces).':
            'Este valor parece demasiado corto (al menos {1} caracteres, sin espacios).',
        'This value looks too short (at least 8 characters, no spaces).':
            'Este valor parece demasiado corto (al menos 8 caracteres, sin espacios).',
        'Credentials in the URL are not supported; verify requests with the signature instead.':
            'No se admiten credenciales en la URL; verifique las solicitudes con la firma.',
        'The URL must not contain a fragment (#…).':
            'La URL no debe contener un fragmento (#…).',
        'The overlap must be between 0 and %d hours.':
            'El solapamiento debe estar entre 0 y {1} horas.',
        'Unknown event type %q.': 'Tipo de evento desconocido: «{1}».',
        'The API key looks wrong (8–500 characters, no spaces).':
            'La clave de API no parece correcta (de 8 a 500 caracteres, sin espacios).',
        'Name is required (at most 120 characters).':
            'El nombre es obligatorio (como máximo 120 caracteres).',
        'A price for this model pattern and date already exists; edit it instead.':
            'Ya existe un precio para este patrón de modelo y fecha; edítelo.',
        'A price for this model pattern and date already exists.':
            'Ya existe un precio para este patrón de modelo y fecha.',
        'The system prompt is limited to %d characters.':
            'El prompt del sistema puede tener como máximo {1} caracteres.',
        'Model id is too long.': 'El ID del modelo es demasiado largo.',
        'The confidence threshold is between 0 and 1.':
            'El umbral de confianza está entre 0 y 1.',
        'Intents use lowercase letters, digits and underscores (at most 40).':
            'Las intenciones usan letras minúsculas, dígitos y guiones bajos (como máximo 40).',
        'At most 50 critical intents.': 'Como máximo 50 intenciones críticas.',
        '%q has an unknown type %q.': 'El tipo de «{1}» es desconocido: «{2}».',
        'The name field is text.': 'El campo del nombre es de texto.',
        'Options are limited to 100 characters.':
            'Las opciones pueden tener como máximo 100 caracteres.',
        '%q needs 1–50 options.': '«{1}» necesita de 1 a 50 opciones.',
        '%q is not a contact field or a custom attribute (attr:<key>).':
            '«{1}» no es un campo de contacto ni un atributo personalizado (attr:<key>).',
        '%q is listed twice.': '«{1}» aparece dos veces.',
        'Labels are limited to 120 characters.':
            'Las etiquetas pueden tener como máximo 120 caracteres.',
        '%q looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); the AI may not ask for it.':
            '«{1}» parece una categoría especial de datos personales o un secreto (salud, creencias, números de identidad, números de tarjeta, contraseñas …); Ora no puede pedirlo.',
        'At most 50 fields.': 'Como máximo 50 campos.',
        'Texts are limited to 1000 characters.':
            'Los textos pueden tener como máximo 1000 caracteres.',
        'Write the AI disclosure in at least one language.':
            'Escriba el aviso de uso de Ora en al menos un idioma.',
        'Between 1 and 1000 AI replies per conversation and hour.':
            'Entre 1 y 1000 respuestas de Ora por conversación y hora.',
        'Between 2 and %d messages.': 'Entre 2 y {1} mensajes.',
        "Messora's own keys cannot be DeepSeek keys.":
            'Las claves de Messora no pueden ser claves de DeepSeek.',
        'Choose active members who can open the AI settings.':
            'Elija miembros activos que puedan abrir la configuración de Ora.',
        'Messora AI answers; a provider cannot be chosen.':
            'Responde Ora; no se puede elegir un proveedor.',
        'Messora AI answers; a model cannot be chosen.':
            'Responde Ora; no se puede elegir un modelo.',
        'A DeepSeek key cannot serve Messora AI; choose another key.':
            'Una clave de DeepSeek no puede servir a Ora; elija otra clave.',
        'Choose the default model of the provider.':
            'Elija el modelo predeterminado del proveedor.',
        'Choose the provider of the default model.':
            'Elija el proveedor del modelo predeterminado.',
        "Choose the assistant's model.": 'Elija el modelo de Ora.',
        "Choose the provider of the assistant's model.":
            'Elija el proveedor del modelo de Ora.',
        'This number already has an AI profile.':
            'Este número ya tiene un perfil de Ora.',
        'Use a model id, or a prefix ending in * (letters, digits and . _ : / @ -).':
            'Use un ID de modelo o un prefijo que termine en * (letras, dígitos y . _ : / @ -).',
        'Currency must be a three-letter ISO code.':
            'La moneda debe ser un código ISO de tres letras.',
        'Effective date is required.':
            'La fecha de entrada en vigor es obligatoria.',
        'End date must be after the start date.':
            'La fecha de fin debe ser posterior a la fecha de inicio.',
        'AI is turned off for the company: turn it on in Settings → AI, or remove the AI steps.':
            'Ora está desactivada para la empresa: actívela en Configuración → Ora o quite los pasos de Ora.',
        'AI is not available on this server.':
            'Ora no está disponible en este servidor.',
        'Enter a decimal number above 0, e.g. 0.001.':
            'Introduzca un número decimal superior a 0, p. ej., 0.001.',
        'Use 0 or more': 'Use 0 o más.',
        'Use a share above 0 and at most 1':
            'Use una proporción superior a 0 y como máximo 1.',
        'Choose one of the AI credit packs.':
            'Elija uno de los paquetes de créditos de Ora.',
        'The account credit cannot go below zero.':
            'El crédito de la cuenta no puede ser inferior a cero.',
        'Choose monthly or yearly.': 'Elija mensual o anual.',
        'Choose company or individual.': 'Elija empresa o particular.',
        'This plan has no contact tiers.':
            'Este plan no tiene niveles de contactos.',
        "Choose one of the plan's contact tiers.":
            'Elija uno de los niveles de contactos del plan.',
        'Only incoming transfers (an amount above 0) are recorded.':
            'Solo se registran las transferencias entrantes (un importe superior a 0).',
        'This is not a valid payment reference (check the characters).':
            'Esta no es una referencia de pago válida (compruebe los caracteres).',
        'This is not an IBAN.': 'Esto no es un IBAN.',
        'Unknown proforma.': 'Proforma desconocida.',
        'Unknown company.': 'Empresa desconocida.',
        'Choose the proforma (or the company) the transfer belongs to.':
            'Elija la proforma (o la empresa) a la que pertenece la transferencia.',
        'The file must be UTF-8 encoded.':
            'El archivo debe estar codificado en UTF-8.',
        'The file has no header row.':
            'El archivo no tiene fila de encabezado.',
        'The header needs the columns date, amount and description (and optionally sender, sender_iban).':
            'El encabezado necesita las columnas date, amount y description (y, opcionalmente, sender y sender_iban).',
        'Enter an IP address or a CIDR range, e.g. 193.192.0.0/24.':
            'Introduzca una dirección IP o un rango CIDR, p. ej., 193.192.0.0/24.',
        'Turning card payments on needs the merchant id, key and salt.':
            'Para activar los pagos con tarjeta se necesitan el ID de comerciante, la clave y el salt.',
        'The end must be after the start.':
            'El fin debe ser posterior al inicio.',
        'Enter the amount (negative to take away).':
            'Introduzca el importe (negativo para restar).',
        'Enter the percentage.': 'Introduzca el porcentaje.',
        'A percentage between 0.01 and 100.': 'Un porcentaje entre 0,01 y 100.',
        'How many billing periods (1–120)?':
            '¿Cuántos periodos de facturación (1–120)?',
        'How many AI credits?': '¿Cuántos créditos de Ora?',
        'How many days?': '¿Cuántos días?',
        'How many months?': '¿Cuántos meses?',
        'Between 1 and %d days.': 'Entre 1 y {1} días.',
        'Choose a plan feature.': 'Elija una función del plan.',
        'Choose the kind of code.': 'Elija el tipo de código.',
        '3–40 letters, digits, - or _, starting with a letter or digit.':
            'De 3 a 40 letras, dígitos, - o _, empezando por una letra o un dígito.',
        'The code has %d redemptions already.':
            'El código ya se ha canjeado {1} veces.',
        '2–12 letters or digits.': 'De 2 a 12 letras o dígitos.',
        'Name the batch (2–120 characters).':
            'Ponga un nombre al lote (de 2 a 120 caracteres).',
        'Between 1 and 10,000 codes.': 'Entre 1 y 10 000 códigos.',
        'Say why (3–500 characters).':
            'Indique el motivo (de 3 a 500 caracteres).',
        'Say why the credits are granted (3–500 characters).':
            'Indique por qué se conceden los créditos (de 3 a 500 caracteres).',
        'The expiry must be in the future.':
            'La caducidad debe ser en el futuro.',
        'Enter the official invoice number.':
            'Introduzca el número de factura oficial.',
        'The PDF is larger than 5 MB.': 'El PDF supera los 5 MB.',
        'This is not a PDF file.': 'Este archivo no es un PDF.',
        'Enter the USD → TL rate, e.g. 42.18.':
            'Introduzca el tipo de cambio USD → TL, p. ej., 42.18.',
        'Choose a discount code (percent or fixed), not a bonus code.':
            'Elija un código de descuento (porcentual o fijo), no un código de bonificación.',
        'A tier needs 1 to 1000 paying referrals':
            'Un nivel necesita de 1 a 1000 referidos que paguen.',
        'Two tiers for %d referrals': 'Dos niveles para {1} referidos.',
        'Tier %d: %s': 'Nivel {1}: {2}',
        'At most 20 tiers': 'Como máximo 20 niveles.',
        'Between 0 and 90 days': 'Entre 0 y 90 días.',
        'Between 1 and 90 days': 'Entre 1 y 90 días.',
        'Between 1 and 30 days': 'Entre 1 y 30 días.',
        'Between 1 and 365 days': 'Entre 1 y 365 días.',
        'Between 1 and 1000': 'Entre 1 y 1000.',
        'Name the plan in Turkish and English':
            'Indique el nombre del plan en turco y en inglés.',
        'Unknown feature: ': 'Función desconocida: ',
        'Unknown feature or value: ': 'Función o valor desconocidos: ',
        'Unknown limit: ': 'Límite desconocido: ',
        'A limit is a whole number ≥ 0 (0 = no limit): ':
            'Un límite es un número entero ≥ 0 (0 = sin límite): ',
        'Unknown plan': 'Plan desconocido.',
        'This plan is switched off; switch it on first':
            'Este plan está desactivado; actívelo primero.',
        "Enter the company's name": 'Introduzca el nombre de la empresa.',
        'Say why the company is suspended':
            'Indique por qué se suspende la empresa.',
        'Enter a domain name such as panel.example.com':
            'Introduzca un nombre de dominio como panel.example.com.',
        "Addresses under the platform domain are the companies' own sub-domains":
            'Las direcciones bajo el dominio de la plataforma son los subdominios propios de las empresas.',
        "Say why you open the company's panel":
            'Indique por qué abre el panel de la empresa.',
        'The start date is after the end date':
            'La fecha de inicio es posterior a la fecha de fin.',
        'Choose a range of at most two years':
            'Elija un intervalo de dos años como máximo.',
        'This access token looks wrong (at least 20 characters, no spaces).':
            'Este token de acceso no parece correcto (al menos 20 caracteres, sin espacios).',
        'Use a mailto: address or an https:// URL.':
            'Use una dirección mailto: o una URL https://.',
        'The client ID has no spaces.': 'El client ID no tiene espacios.',
        'A client ID has no spaces.': 'Un client ID no tiene espacios.',
        'This secret looks too short (at least 8 characters, no spaces).':
            'Este secreto parece demasiado corto (al menos 8 caracteres, sin espacios).',
        'This is not an Apple private key. Paste the whole content of the .p8 file.':
            'Esto no es una clave privada de Apple. Pegue todo el contenido del archivo .p8.',
        'The team ID has 10 letters and digits.':
            'El ID del equipo tiene 10 letras y cifras.',
        'The key ID has 10 letters and digits.':
            'El ID de la clave tiene 10 letras y cifras.',
        'The bundle ID looks like com.example.app.':
            'El Bundle ID tiene la forma com.example.app.',
        'Turning Apple on needs the Services ID, team ID, key ID and private key.':
            'Para activar Apple se necesitan el Services ID, el ID del equipo, el ID de la clave y la clave privada.',
        'Save the Services ID, team ID, key ID and private key first.':
            'Guarde primero el Services ID, el ID del equipo, el ID de la clave y la clave privada.',
        'Turning a provider on needs its client ID and client secret.':
            'Para activar un proveedor se necesitan su client ID y su client secret.',
        'Not a valid e-mail address':
            'No es una dirección de correo electrónico válida.',
        'Not an e-mail address: ':
            'No es una dirección de correo electrónico: ',
        'Listed twice': 'Aparece dos veces.',
        'Between 1 and 1440 minutes': 'Entre 1 y 1440 minutos.',
        'Use an http(s) address': 'Use una dirección http(s).',
        'Use a host name such as app.example.com':
            'Use un nombre de host como app.example.com.',
        'Must be after starts_at': 'Debe ser posterior a starts_at.',
        'Use a–z, 0–9 and _ (starting with a letter)':
            'Use a–z, 0–9 y _ (empezando por una letra).',
        'Category keys must be unique':
            'Las claves de categoría deben ser únicas.',
        'The Turkish and the English label are required':
            'Los nombres en turco y en inglés son obligatorios',
        'Between 1 and 8760 hours': 'Entre 1 y 8760 horas.',
        'The resolution target cannot be shorter than the first response target':
            'El objetivo de resolución no puede ser más corto que el objetivo de primera respuesta.',
        'The alert must come before the resolution target':
            'La alerta debe llegar antes del objetivo de resolución.',
        'At least one category must be active':
            'Al menos una categoría debe estar activa.',
        'Files of 100 KB to 25 MB, 1 to 10 per message':
            'Archivos de 100 KB a 25 MB, de 1 a 10 por mensaje.',
        'Not an allowed media type: ':
            'No es un tipo de contenido multimedia permitido: ',
        'Allow at least one type': 'Permita al menos un tipo.',
        'Between 1 MB and 40 MB': 'Entre 1 MB y 40 MB.',
        'Letters, digits and . _ + - before the @':
            'Letras, dígitos y . _ + - antes de la @.',
        'Each address once': 'Cada dirección una sola vez.',
        'Not an active platform admin':
            'No es un administrador de plataforma activo.',
        'A ticket cannot be merged into itself':
            'Una solicitud no se puede fusionar consigo misma.',
        'Ticket not found': 'No se ha encontrado la solicitud.',
        'Only tickets of the same company can be merged':
            'Solo se pueden fusionar solicitudes de la misma empresa.',
        'This ticket has no company': 'Esta solicitud no tiene empresa.',
        'The test e-mail could not be sent: ':
            'No se ha podido enviar el correo electrónico de prueba: ',
        'Choose USD or TRY.': 'Elija USD o TRY.',
        'Say why the region changes.': 'Indique por qué cambia la región.',
        'Choose a country.': 'Elija un país.',
        'A tax number has 4 to 20 letters and digits; leave it empty when you have none.':
            'Un número fiscal tiene de 4 a 20 letras y cifras; deje el campo vacío si no tiene.',
        'This is not a VAT number of the chosen country; leave it empty when you have none.':
            'No es un número de IVA del país elegido; deje el campo vacío si no tiene.',
        'At most %s can be refunded.': 'Se pueden reembolsar como máximo {1}.',
        'Enter an amount.': 'Introduzca un importe.',
        'Enter a dollar amount above zero.':
            'Introduzca un importe en dólares superior a cero.',
        'Enter a dollar amount above zero, or leave it empty.':
            'Introduzca un importe en dólares superior a cero o deje el campo vacío.',
        'Enter an amount other than zero.':
            'Introduzca un importe distinto de cero.',
        'Enter the amount in dollars.': 'Introduzca el importe en dólares.',
        'Enter a price in dollars, e.g. 29 or 29.50':
            'Introduzca un precio en dólares, p. ej. 29 o 29.50',
        'Enter a percentage between 0 and 100, e.g. 20.':
            'Introduzca un porcentaje entre 0 y 100, p. ej. 20.',
        'Name the tax as it is printed on documents, e.g. KDV or VAT.':
            'Indique el nombre del impuesto tal como aparece en los documentos, p. ej. IVA.',
        'The last day is before the first one.':
            'El último día es anterior al primero.',
        'Enter the lira per dollar, e.g. 42.38.':
            'Introduzca el tipo en liras por dólar, p. ej. 42.38.',
        'Enter the lira per dollar of a dollar invoice, e.g. 42.38.':
            'Para una factura en dólares, introduzca el tipo en liras por dólar, p. ej. 42.38.',
        'The credit is less than a cent at this rate.':
            'A este tipo, el saldo es inferior a un centavo.',
        "A member's role is lead or member.":
            'El rol de un miembro es lead o member.',
        'Choose the manager or agent role (owners and admins never need approval).':
            'Elija el rol de gerente o de agente (los propietarios y administradores nunca necesitan aprobación).',
        'Each member is listed once.': 'Cada miembro aparece una sola vez.',
        'Every member must be an active member of the workspace.':
            'Cada miembro debe ser un miembro activo del espacio de trabajo.',
        'Name either a member or a role.': 'Indique un miembro o un rol.',
        'No such member in this workspace.':
            'No existe ese miembro en este espacio de trabajo.',
        'The AI reply choice is on or off.':
            'La opción de respuesta con Ora es on u off.',
        'The AI threshold is between 0 and 1.':
            'El umbral de Ora está entre 0 y 1.',
        'The assignment mode is pool, round_robin or least_busy.':
            'El modo de asignación es pool, round_robin o least_busy.',
        'The business hours are a JSON object of at most 8 KB.':
            'El horario es un objeto JSON de 8 KB como máximo.',
        'The code is 2 to 32 lowercase letters, digits, _ or -, starting with a letter or digit.':
            'El código tiene de 2 a 32 letras minúsculas, dígitos, _ o -, y empieza por una letra o un dígito.',
        'The description is at most 500 characters.':
            'La descripción tiene como máximo 500 caracteres.',
        'The member cap is at least 1.': 'El límite por miembro es al menos 1.',
        'The name is 1 to 80 characters.':
            'El nombre tiene de 1 a 80 caracteres.',
        'The reason is at most 1000 characters.':
            'El motivo tiene como máximo 1000 caracteres.',
        'The reopen rule is window, same or reroute.':
            'La regla de reapertura es window, same o reroute.',
        'The reopen window is 1 to 365 days.':
            'El plazo de reapertura es de 1 a 365 días.',
        'The status is active or archived.': 'El estado es active o archived.',
        'Transfer visibility is nobody, transferrer or old_department.':
            'La visibilidad tras transferir es nobody, transferrer u old_department.',
        'Unknown AI profile.': 'Perfil de Ora desconocido.',
        'Unknown action type.': 'Tipo de acción desconocido.',
        'The routing methods are number, tag, ai and external.':
            'Los métodos de enrutamiento son number, tag, ai y external.',
        'Each routing method is listed once.':
            'Cada método de enrutamiento aparece una sola vez.',
        'Each number is listed once.': 'Cada número aparece una sola vez.',
        'Each tag is listed once.': 'Cada etiqueta aparece una sola vez.',
        'Rules can name active departments only.':
            'Las reglas solo pueden indicar departamentos activos.',
        'A rule names an unknown number or tag.':
            'Una regla indica un número o una etiqueta desconocidos.',
        'Replies go to a department only while Departments mode runs.':
            'Las respuestas van a un departamento solo mientras funciona el modo Departamentos.',
        'The reply window is 1 to 720 hours.':
            'El plazo de respuesta es de 1 a 720 horas.',
        'The default department must be an active department.':
            'El departamento predeterminado debe ser un departamento activo.',
        'Group by purpose, campaign, department or day.':
            'Agrupe por finalidad, campaña, departamento o día.',
        'Unknown purpose.': 'Propósito desconocido.',
        'A department AI profile needs AI access.':
            'Un perfil de Ora del departamento necesita acceso a Ora.',
        'Your system needs a public HTTPS address.':
            'Su sistema necesita una dirección HTTPS pública.',
        'The mode is direct or webhook.': 'El modo es direct o webhook.',
        'The timeout is 500 to 5000 ms.':
            'El tiempo de espera es de 500 a 5000 ms.',
        'The waiting time is 10 to 300 seconds.':
            'El tiempo de espera es de 10 a 300 segundos.',
        'The limit is 1 to 100.': 'El límite es de 1 a 100.',
        'The answer names no active department.':
            'La respuesta no indica ningún departamento activo.',
        'The sample message is 1 to 1000 characters.':
            'El mensaje de ejemplo tiene de 1 a 1000 caracteres.',
        'Enter the address and create the secret first.':
            'Introduzca primero la dirección y cree la clave.',
        'A transfer note has at most 2000 characters.':
            'Una nota de transferencia tiene como máximo 2000 caracteres.',
        'Choose an active department.': 'Elija un departamento activo.',
        'The department is archived.': 'El departamento está archivado.',
        'The conversation is already in this department.':
            'La conversación ya está en este departamento.',
        'The assignee is not a member of the department.':
            'La persona asignada no es miembro del departamento.',
        'The status is available, busy, break or offline.':
            'El estado es available, busy, break u offline.',
        'The return time is in the future.':
            'La hora de regreso debe ser futura.',
        'The range is up to 93 days and ends after it starts.':
            'El rango es de hasta 93 días y termina después de empezar.',
        "This template is not opened to the conversation's department.":
            'Esta plantilla no está abierta al departamento de la conversación.',
        'At most 100 departments.': 'Como máximo 100 departamentos.',
        'Choose active departments.': 'Elija departamentos activos.',
        'A department note needs a conversation in a department.':
            'Una nota de departamento necesita una conversación en un departamento.',
        'Choose an active member of the workspace.':
            'Elija un miembro activo del espacio de trabajo.',
        'A subject has 1 to 200 characters.':
            'Un asunto tiene de 1 a 200 caracteres.',
        'Choose low, normal, high or urgent.':
            'Elija baja, normal, alta o urgente.',
        'Choose a contact of the workspace.':
            'Elija un contacto del espacio de trabajo.',
        "Choose a conversation of the ticket's contact.":
            'Elija una conversación del contacto del ticket.',
        'Choose open, waiting_customer, waiting_internal, resolved or closed.':
            'Elija abierto, esperando al cliente, esperando internamente, resuelto o cerrado.',
        'A closed ticket can only be opened again.':
            'Un ticket cerrado solo puede volver a abrirse.',
        'Link 1 to 100 messages.': 'Vincule de 1 a 100 mensajes.',
        "Only messages of the ticket's contact can be linked.":
            'Solo se pueden vincular mensajes del contacto del ticket.',
        'Use me, unassigned or a user ID.':
            'Use me, unassigned o un ID de usuario.',
        'Choose a phone number of the workspace.':
            'Elija un número de teléfono del espacio de trabajo.',
        'A ticket without a conversation needs the number to write from.':
            'Un ticket sin conversación necesita el número desde el que escribir.',
        'A department note needs a ticket in a department.':
            'Una nota de departamento necesita un ticket en un departamento.',
        'At most 5 targets: one per ticket priority and one without.':
            'Como máximo 5 objetivos: uno por prioridad de ticket y uno sin prioridad.',
        'The priority is low, normal, high or urgent.':
            'La prioridad es low, normal, high o urgent.',
        'Each ticket priority has at most one target row.':
            'Cada prioridad de ticket tiene como máximo una fila de objetivos.',
        'A target is 1 to 525600 minutes.':
            'Un objetivo es de 1 a 525600 minutos.',
        'The warning comes 0 to 10080 minutes before the target.':
            'El aviso llega de 0 a 10080 minutos antes del objetivo.',
        'The range ends after it starts and spans at most 93 days.':
            'El rango termina después de empezar y abarca como máximo 93 días.',
        'Choose another, active department.': 'Elija otro departamento activo.',
        'Business hours name days mon to sun, each with at most 3 HH:MM spans that end after they start and do not overlap.':
            'El horario laboral nombra los días mon a sun, cada uno con como máximo 3 tramos HH:MM que terminan después de empezar y no se solapan.',
    },
    stored: {
        'The uploaded file is missing.': 'Falta el archivo subido.',
        'Could not read the file header.':
            'No se ha podido leer el encabezado del archivo.',
        'The file is not valid CSV near line %d.':
            'El archivo no es un CSV válido cerca de la línea {1}.',
        "The plan's contact limit is reached: %d rows that would add new contacts were not imported (see the error report). Deleted contacts still count until the billing period ends; choose a larger contact tier to import more.":
            'Se ha alcanzado el límite de contactos del plan: no se han importado {1} filas que habrían añadido contactos nuevos (consulte el informe de errores). Los contactos eliminados siguen contando hasta que termine el periodo de facturación; elija un nivel de contactos mayor para importar más.',
        '%d delivery attempts in a row failed since %s.':
            'Han fallado {1} intentos de entrega seguidos desde el {2}.',
        'The receiver answered 410 Gone.':
            'El receptor ha respondido 410 Gone.',
        'The audience could not be resolved: ':
            'No se ha podido determinar la audiencia: ',
    },
    audit: {
        'iys.connection_test': 'Conexión con İYS probada',
        'iys.evidence_export': 'Pruebas de consentimiento de İYS exportadas',
        'iys.exemption_add': 'Exención de İYS concedida',
        'iys.exemption_remove': 'Exención de İYS retirada',
        'iys.gate_choice': 'Elección en el diálogo de İYS registrada',
        'iys.report_approve': 'Comunicación a İYS aprobada',
        'iys.report_cancel': 'Comunicación a İYS cancelada',
        'iys.requirement_update': 'Requisito de İYS cambiado',
        'iys.settings_update': 'Ajustes de İYS cambiados',
        'acquisition.export': 'Orígenes de registro exportados',
        'ai.budget_exceeded': 'Presupuesto de Ora agotado',
        'ai.credits_exhausted': 'Créditos de Ora agotados',
        'ai.credits_grant': 'Créditos de Ora añadidos',
        'ai.price.apply': 'Precio de Ora comprobado aplicado',
        'ai.price.create': 'Precio de Ora añadido',
        'ai.price.delete': 'Precio de Ora eliminado',
        'ai.price.import': 'Precios de Ora importados',
        'ai.price.update': 'Precio de Ora modificado',
        'ai.profile.create': 'Perfil de Ora creado',
        'ai.profile.delete': 'Perfil de Ora eliminado',
        'ai.profile.update': 'Perfil de Ora modificado',
        'ai.provider.create': 'Proveedor de IA añadido',
        'ai.provider.delete': 'Proveedor de IA eliminado',
        'ai.provider.update': 'Proveedor de IA modificado',
        'ai.settings.editors':
            'Personas de la configuración de Ora modificadas',
        'ai.settings.update': 'Configuración de Ora modificada',
        'api_key.create': 'Clave de API creada',
        'api_key.revoke': 'Clave de API revocada',
        'assistant.file_download': 'Archivo de Ora descargado',
        'assistant.file_export': 'Archivo preparado con Ora',
        'assistant.tool_call': 'Ora ha usado una herramienta',
        'assistant.tool_denied': 'Acción de Ora rechazada',
        'automation.create': 'Automatización creada',
        'automation.delete': 'Automatización eliminada',
        'automation.try_step':
            'Paso de automatización realizado de verdad en una prueba',
        'automation.update': 'Automatización modificada',
        'billing.admin_adjust_account_credit':
            'Messora ha modificado el crédito de la cuenta',
        'billing.admin_adjust_message_balance':
            'Messora ha modificado el saldo de mensajes',
        'billing.admin_comp_months': 'Messora ha concedido meses gratuitos',
        'billing.admin_extend_days': 'Messora ha ampliado el periodo',
        'billing.admin_set_custom_price':
            'Messora ha fijado un precio personalizado',
        'billing.admin_set_cycle':
            'Messora ha cambiado el ciclo de facturación',
        'billing.admin_set_status':
            'Messora ha cambiado el estado de la suscripción',
        'billing.auto_renew': 'Renovación automática modificada',
        'billing.card_checkout': 'Pago con tarjeta iniciado',
        'billing.card_default': 'Tarjeta predeterminada cambiada',
        'billing.card_delete': 'Tarjeta eliminada',
        'billing.card_payment': 'Pagado con tarjeta',
        'billing.card_payment_failed': 'Pago con tarjeta fallido',
        'billing.card_refund': 'Pago con tarjeta reembolsado',
        'billing.card_renewal': 'Renovado con tarjeta',
        'billing.change_cancel': 'Cambio de plan cancelado',
        'billing.change_scheduled': 'Cambio de plan programado',
        'billing.code_period': 'Código usado para un periodo',
        'billing.code_redeem': 'Código canjeado',
        'billing.code_release': 'Código liberado',
        'billing.code_reserve': 'Código reservado',
        'billing.invoice_issued': 'Factura emitida',
        'billing.invoice_pdf': 'PDF de factura añadido',
        'billing.payment_received': 'Pago recibido',
        'billing.period_extend': 'Periodo ampliado',
        'billing.plan_choice': 'Plan elegido',
        'billing.profile_update': 'Datos de facturación modificados',
        'billing.proforma_cancel': 'Proforma cancelada',
        'billing.proforma_issue': 'Proforma emitida',
        'billing.proforma_paid': 'Proforma pagada',
        'billing.proforma_void': 'Proforma anulada',
        'billing.reward': 'Recompensa recibida',
        'billing.status_change': 'Estado de la suscripción modificado',
        'billing.upgrade': 'Plan mejorado',
        'campaign.cancelled': 'Campaña cancelada',
        'campaign.create': 'Campaña creada',
        'campaign.export_download': 'Informe de campaña descargado',
        'campaign.comparison_export': 'Archivo de comparación solicitado',
        'campaign.labels_assign': 'Etiquetas de varias campañas modificadas',
        'campaign.labels_set': 'Etiquetas de la campaña modificadas',
        'campaign_label.create': 'Etiqueta de campaña creada',
        'campaign_label.delete': 'Etiqueta de campaña eliminada',
        'campaign_label.merge': 'Etiquetas de campaña combinadas',
        'campaign_label.update': 'Etiqueta de campaña modificada',
        'campaign.export_requested': 'Informe de campaña solicitado',
        'campaign.paused': 'Campaña pausada',
        'campaign.paused_limit': 'Campaña pausada al alcanzar un límite',
        'campaign.priority_change': 'Prioridad de la campaña modificada',
        'campaign.reaction_set': 'Acción de reacción de la campaña modificada',
        'campaign.recipients_bulk':
            'Acción masiva sobre destinatarios de la campaña',
        'campaign.resume_scheduled': 'Reanudación de la campaña programada',
        'campaign.resend_plan':
            'Plan de intentos posteriores de la campaña cambiado',
        'campaign.resumed': 'Campaña reanudada',
        'campaign.scheduled': 'Campaña programada',
        'campaign.settings_update': 'Configuración de la campaña modificada',
        'campaign.started': 'Campaña iniciada',
        'campaign.test': 'Mensaje de prueba de campaña enviado',
        'channel.attention': 'El canal requiere atención',
        'channel.connect': 'Canal conectado',
        'channel.default_number': 'Número predeterminado cambiado',
        'channel.disconnect': 'Canal desconectado',
        'channel.disconnected': 'Conexión de WhatsApp perdida',
        'channel.reconnected': 'WhatsApp conectado de nuevo',
        'channel.retired':
            'Cuenta de WhatsApp anterior retirada (su número se movió)',
        'channel.number_move': 'Número trasladado a otra cuenta',
        'channel.tech_provider.cancel': 'Conexión de WhatsApp cancelada',
        'channel.tech_provider.disconnect': 'Cuenta de WhatsApp desconectada',
        'channel.tech_provider.fail': 'Conexión de WhatsApp fallida',
        'channel.coexistence_end':
            'Número marcado como ya no usado en el teléfono',
        'channel.coexistence_sync': 'Datos de WhatsApp solicitados al teléfono',
        'channel.coexistence_sync_failed':
            'Datos de WhatsApp del teléfono no transferidos',
        'channel.tech_provider.start': 'Conexión de WhatsApp iniciada',
        'channel.update': 'Canal modificado',
        'channel.verify_token_rotate':
            'Token de verificación del webhook renovado',
        'channel.webhook_key_rotate': 'Dirección del webhook renovada',
        'contact.ai': 'Configuración de Ora de un contacto modificada',
        'contact.bulk_add_tag': 'Etiqueta añadida a varios contactos',
        'contact.bulk_add_to_group': 'Varios contactos añadidos a un grupo',
        'contact.bulk_delete': 'Varios contactos eliminados',
        'contact.bulk_opt_in':
            'Consentimiento registrado para varios contactos',
        'contact.bulk_opt_out': 'Baja de varios contactos',
        'contact.bulk_remove_from_group':
            'Varios contactos quitados de un grupo',
        'contact.bulk_remove_tag': 'Etiqueta quitada de varios contactos',
        'contact.consent': 'Consentimiento del contacto modificado',
        'campaign.update': 'Campaña modificada',
        'contact_group.create': 'Grupo de contactos creado',
        'contact.create': 'Contacto creado',
        'contact.delete': 'Contacto eliminado',
        'contact.restore': 'Contacto restaurado',
        'contact.erase': 'Contacto borrado definitivamente',
        'contact.trash_purge': 'Contactos eliminados caducados borrados',
        'conversation.bulk_handover': 'Conversaciones traspasadas en bloque',
        'conversation.bulk_read':
            'Conversaciones marcadas como leídas en bloque',
        'conversation.bulk_no_reply':
            'Conversaciones marcadas en bloque como que no requieren respuesta',
        'conversation.bulk_no_reply_undo':
            '«No requiere respuesta» deshecho en bloque',
        'conversation.no_reply_cleanup':
            'Respuestas automáticas antiguas retiradas de la lista de espera',
        'contact.export': 'Contactos exportados',
        'contact.import_upload': 'Archivo de contactos subido',
        'contact.opt_in': 'Consentimiento del contacto registrado',
        'contact.opt_out': 'Baja del contacto',
        'contact.update': 'Contacto modificado',
        'contact.verify_fields': 'Datos del contacto confirmados',
        'conversation.ai_mode': 'Modo de Ora de una conversación modificado',
        'conversation.automatic_replies':
            'Respuestas automáticas de una conversación pausadas o reanudadas',
        'conversation.assigned': 'Conversación asignada',
        'conversation.close': 'Conversación cerrada',
        'conversation.escalate': 'Conversación derivada a una persona',
        'conversation.handoff': 'Conversación transferida',
        'conversation.reopen': 'Conversación reabierta',
        'answer_review.settings_update':
            'Evaluación de respuestas activada o desactivada',
        'answer_review.object': 'Objeción a una evaluación',
        'answer_review.decide': 'Objeción a una evaluación decidida',
        'answer_review.platform_update':
            'Evaluación de respuestas cambiada para la plataforma',
        'answer_review.permit_update':
            'Permiso para evaluar respuestas cambiado',
        'assistant_routine.create': 'Tarea periódica de Ora añadida',
        'assistant_routine.update': 'Tarea periódica de Ora cambiada',
        'assistant_routine.delete': 'Tarea periódica de Ora eliminada',
        'assistant_routine.stop': 'Tarea periódica de Ora detenida',
        'ai.profile.suggestion':
            'Decisión sobre una sugerencia para un perfil de Ora',
        'colleague_question.ask': 'Pregunta a un colega enviada',
        'team_question.answer': 'Pregunta de Ora al equipo respondida',
        'conversation.takeover': 'Conversación asumida',
        'conversation.unassigned': 'Asignación de la conversación retirada',
        'data_request.approved': 'Solicitud de datos aprobada',
        'data_request.auto_approved':
            'Solicitud de datos aprobada automáticamente',
        'data_request.cancelled': 'Solicitud de datos cancelada',
        'data_request.completed': 'Solicitud de datos completada',
        'data_request.cooling_off_started':
            'Periodo de espera de una eliminación iniciado',
        'data_request.downloaded': 'Exportación de datos descargada',
        'data_request.expired': 'Exportación de datos caducada',
        'data_request.export_ready': 'Exportación de datos lista',
        'data_request.failed': 'Solicitud de datos fallida',
        'data_request.password_viewed':
            'Contraseña de una exportación de datos consultada',
        'data_request.rejected': 'Solicitud de datos rechazada',
        'data_request.requested': 'Solicitud de datos realizada',
        'data_request.started': 'Solicitud de datos iniciada',
        'domain.add': 'Dominio añadido',
        'domain.primary': 'Dominio principal cambiado',
        'domain.remove': 'Dominio eliminado',
        'domain.verify': 'Dominio verificado',
        'domain.unverify': 'Dominio ya no verificado',
        'error_group.update': 'Grupo de errores modificado',
        'failed_job.delete': 'Tarea fallida eliminada',
        'failed_job.retry': 'Tarea fallida reintentada',
        'invitation.accept': 'Invitación aceptada',
        'invitation.create': 'Invitación enviada',
        'invitation.revoke': 'Invitación retirada',
        'knowledge.answer_approve':
            'Respuesta a una pregunta sin respuesta aprobada',
        'knowledge.answer_reject':
            'Respuesta a una pregunta sin respuesta rechazada',
        'knowledge.answer_request':
            'Respuesta a una pregunta sin respuesta escrita, pendiente de aprobación',
        'knowledge.answer_withdraw':
            'Respuesta pendiente de aprobación retirada',
        'knowledge.entry_create': 'Pregunta añadida a la base de conocimiento',
        'knowledge.entry_delete':
            'Pregunta de la base de conocimiento eliminada',
        'knowledge.entry_update':
            'Pregunta de la base de conocimiento modificada',
        'knowledge.import': 'Preguntas importadas a la base de conocimiento',
        'knowledge.profile_update':
            'Fuentes de la base de conocimiento de un perfil de Ora modificadas',
        'knowledge.question_dismiss':
            'Pregunta sin respuesta quitada de la lista',
        'knowledge.question_close':
            'Pregunta sin respuesta cerrada por no hacer falta',
        'knowledge.question_merge': 'Preguntas sin respuesta unidas',
        'knowledge.question_reopen': 'Pregunta cerrada abierta de nuevo',
        'knowledge.question_split': 'Preguntas unidas separadas',
        'knowledge.source_create': 'Fuente añadida a la base de conocimiento',
        'knowledge.source_delete':
            'Fuente de la base de conocimiento eliminada',
        'knowledge.source_refresh':
            'Fuente de la base de conocimiento actualizada',
        'knowledge.source_update':
            'Fuente de la base de conocimiento modificada',
        'library.delete': 'Archivo de la biblioteca eliminado',
        'library.folder_create': 'Carpeta de la biblioteca creada',
        'library.folder_delete': 'Carpeta de la biblioteca quitada',
        'library.folder_rename': 'Nombre de carpeta de la biblioteca cambiado',
        'library.settings_update': 'Configuración de la biblioteca modificada',
        'library.update': 'Archivo de la biblioteca modificado',
        'library.upload': 'Archivo subido a la biblioteca',
        'mcp.connection_create': 'Conexión MCP creada',
        'mcp.connection_revoke': 'Conexión MCP revocada',
        'mcp.refresh_reuse':
            'Conexión MCP cerrada: se ha vuelto a usar una clave antigua',
        'mcp.tool_call': 'Herramienta usada a través de MCP',
        'meta_rates.import': 'Precios de Meta importados',
        'offer.create': 'Oferta creada',
        'offer.delete': 'Oferta eliminada',
        'offer.update': 'Oferta modificada',
        'quick_reply.create': 'Respuesta rápida creada',
        'quick_reply.delete': 'Respuesta rápida eliminada',
        'quick_reply.update': 'Respuesta rápida modificada',
        'partner_application.approve': 'Solicitud de proveedor aprobada',
        'partner_application.reject': 'Solicitud de proveedor rechazada',
        'partner_customer.create': 'Cliente creado',
        'partner_customer.update': 'Cliente modificado',
        'partner_opt_out.create': 'Baja añadida',
        'partner_opt_out.delete': 'Baja eliminada',
        'partner_settings.update': 'Configuración del proveedor modificada',
        'partner_template_cost.set':
            'Coste en créditos de una plantilla modificado',
        'partner_template.company_name':
            'Variable de nombre de empresa de una plantilla modificada',
        'phone_number.notification_mode':
            'Modo de notificación de un número modificado',
        'plan.change': 'Plan cambiado',
        'plan.change_request': 'Cambio de plan solicitado',
        'plan.create': 'Plan creado',
        'limit_template.create': 'Plantilla de límites creada',
        'limit_template.update': 'Plantilla de límites modificada',
        'limit_template.delete': 'Plantilla de límites eliminada',
        'plan.update': 'Datos del plan modificados',
        'platform.admin_grant': 'Administrador de la plataforma añadido',
        'platform.admin_revoke': 'Administrador de la plataforma quitado',
        'platform.admin_create': 'Administrador de plataforma creado',
        'platform.ai_provider_create':
            'Proveedor de IA de la plataforma añadido',
        'platform.ai_provider_delete':
            'Proveedor de IA de la plataforma eliminado',
        'platform.ai_provider_update':
            'Proveedor de IA de la plataforma modificado',
        'platform.ai_settings_update':
            'Configuración de Ora de la plataforma modificada',
        'platform.alerts.update': 'Configuración de alertas modificada',
        'platform.billing_settings_update':
            'Configuración de facturación modificada',
        'platform.billing_transfer_ignore': 'Transferencia bancaria ignorada',
        'platform.billing_transfer_match': 'Transferencia bancaria asociada',
        'platform.billing_transfer_record': 'Transferencia bancaria registrada',
        'platform.bootstrap': 'Primer administrador de plataforma creado',
        'platform.canned_response_create': 'Respuesta predefinida creada',
        'platform.canned_response_delete': 'Respuesta predefinida eliminada',
        'platform.canned_response_update': 'Respuesta predefinida modificada',
        'platform.code_batch_create': 'Lote de códigos creado',
        'platform.code_batch_update': 'Lote de códigos modificado',
        'platform.code_create': 'Código creado',
        'platform.code_export': 'Códigos exportados',
        'platform.code_update': 'Código modificado',
        'platform.data_request_settings_update':
            'Configuración de solicitudes de datos modificada',
        'platform.email_update':
            'Configuración de correo electrónico modificada',
        'platform.fx_rate': 'Tipo de cambio modificado',
        'platform.fx_settings': 'Configuración del tipo de cambio modificada',
        'platform.google_settings_update': 'Configuración de Google modificada',
        'platform.google_sitemap_submit': 'Sitemap enviado a Google',
        'platform.google_tag_create': 'Etiqueta añadida en Tag Manager',
        'platform.google_tags_publish': 'Versión de Tag Manager publicada',
        'platform.login': 'El administrador de plataforma ha iniciado sesión',
        'platform.logout': 'El administrador de plataforma ha cerrado sesión',
        'platform.mcp_connection_revoke': 'Conexión MCP revocada por Messora',
        'platform.mobile_push_update':
            'Configuración de notificaciones móviles modificada',
        'platform.passkey_login':
            'El administrador de plataforma ha iniciado sesión con una llave de acceso',
        'platform.paytr_reprocess': 'Notificación de PayTR procesada de nuevo',
        'platform.paytr_update': 'Configuración de PayTR modificada',
        'platform.plan_request_resolve': 'Solicitud de plan respondida',
        'platform.referral_settings_update':
            'Configuración de referidos modificada',
        'platform.settings_update': 'Configuración de la plataforma modificada',
        'platform.sign_in_settings_update':
            'Configuración de inicio de sesión modificada',
        'platform.support_email_ticket':
            'Solicitud abierta desde un correo electrónico',
        'platform.support_inbound_update':
            'Configuración del correo de soporte entrante modificada',
        'platform.support_settings_update':
            'Configuración del soporte modificada',
        'platform.tech_provider_update':
            'Configuración de Tech Provider modificada',
        'platform.web_push_update':
            'Configuración de notificaciones web modificada',
        'message.auto_reply_correct': 'Marca «Respuesta automática» corregida',
        'settings.auto_replies_update':
            'Ajustes de respuestas automáticas modificados',
        'settings.auto_replies_recount':
            'Respuestas automáticas de campañas anteriores contadas de nuevo',
        'settings.campaign_protection_update':
            'Protección de campañas modificada',
        'settings.consent_update': 'Configuración de consentimiento modificada',
        'settings.email_update':
            'Configuración de correo electrónico modificada',
        'settings.logo_delete': 'Logotipo eliminado',
        'settings.logo_upload': 'Logotipo subido',
        'settings.notifications_update':
            'Configuración de notificaciones modificada',
        'settings.quiet_hours_update': 'Horas de silencio modificadas',
        'settings.smtp_update': 'Configuración SMTP modificada',
        'settings.update': 'Configuración modificada',
        'status.incident.create': 'Incidencia publicada',
        'status.incident.delete': 'Incidencia eliminada',
        'status.incident.post_update':
            'Actualización de una incidencia publicada',
        'status.incident.update': 'Incidencia modificada',
        'support.end': 'Acceso de soporte finalizado',
        'platform.feedback_questions_update':
            'Preguntas de los formularios de opinión cambiadas',
        'platform.feedback_settings_update':
            'Ajustes de los formularios de opinión cambiados',
        'platform.feedback_takedown':
            'Texto de una persona o empresa eliminada quitado del sitio web',
        'tenant.feedback_publish': 'Texto de opinión marcado como publicado',
        'tenant.feedback_response_update':
            'Respuesta de un formulario de opinión cambiada',
        'tenant.feedback_unpublish': 'Texto de opinión marcado como quitado',
        'support.feedback': 'Comentarios enviados',
        'support.grant': 'Acceso de soporte abierto',
        'support.session_open': 'Espacio de trabajo abierto por soporte',
        'support.ticket_answer': 'Solicitud de soporte respondida',
        'support.ticket_assign': 'Solicitud de soporte asignada',
        'support.ticket_close': 'Solicitud de soporte cerrada',
        'support.ticket_create': 'Solicitud de soporte abierta',
        'support.ticket_email_reply':
            'Solicitud de soporte respondida por correo electrónico',
        'support.ticket_from_feedback':
            'Solicitud de soporte abierta a partir de comentarios',
        'support.ticket_merge': 'Solicitudes de soporte fusionadas',
        'support.ticket_note': 'Nota añadida a una solicitud de soporte',
        'support.ticket_rate': 'Soporte valorado',
        'support.ticket_reopen': 'Solicitud de soporte reabierta',
        'support.ticket_reply': 'Respuesta enviada al soporte',
        'support.ticket_update': 'Solicitud de soporte modificada',
        'tech_provider.onboarding_abandon': 'Conexión de WhatsApp abandonada',
        'tech_provider.number_connect': 'Número de nuestra empresa conectado',
        'tech_provider.onboarding_retry': 'Conexión de WhatsApp reintentada',
        'template_draft.create': 'Borrador de plantilla creado',
        'template_draft.update': 'Borrador de plantilla modificado',
        'template.create': 'Plantilla creada',
        'template.delete': 'Plantilla eliminada',
        'template.update': 'Plantilla editada',
        'template.tags': 'Etiquetas de una plantilla cambiadas',
        'template_tag.create': 'Etiqueta de plantilla creada',
        'template_tag.update': 'Etiqueta de plantilla cambiada',
        'template_tag.delete': 'Etiqueta de plantilla eliminada',
        'tenant.ai_credits_grant': 'Créditos de Ora concedidos a una empresa',
        'tenant.billing_adjust_account_credit':
            'Crédito de la cuenta de una empresa modificado',
        'tenant.billing_adjust_message_balance':
            'Saldo de mensajes de una empresa modificado',
        'tenant.billing_comp_months':
            'Meses gratuitos concedidos a una empresa',
        'tenant.billing_extend_days': 'Periodo de una empresa ampliado',
        'tenant.billing_paid': 'Pago de una empresa registrado',
        'tenant.billing_set_custom_price':
            'Precio personalizado fijado para una empresa',
        'tenant.billing_set_cycle':
            'Ciclo de facturación de una empresa cambiado',
        'tenant.billing_set_status':
            'Estado de la suscripción de una empresa cambiado',
        'tenant.deletion_warned': 'Eliminación de los datos anunciada',
        'tenant.deletion_cancelled': 'Eliminación de los datos cancelada',
        'tenant.card_payment': 'Una empresa ha pagado con tarjeta',
        'tenant.card_refund': 'Pago con tarjeta de una empresa reembolsado',
        'tenant.code_period': 'Una empresa ha usado un código para un periodo',
        'tenant.code_redeem': 'Una empresa ha canjeado un código',
        'tenant.code_release': 'Código de una empresa liberado',
        'tenant.code_reserve': 'Código reservado para una empresa',
        'tenant.create': 'Empresa creada',
        'tenant.feedback_update': 'Comentarios de una empresa modificados',
        'tenant.invoice_pdf': 'PDF de la factura de una empresa añadido',
        'tenant.invoice_record': 'Factura de una empresa registrada',
        'tenant.owner_invite': 'Propietario de una empresa invitado',
        'tenant.plan_change': 'Plan de una empresa cambiado',
        'tenant.proforma_void': 'Proforma de una empresa anulada',
        'tenant.referral_cancel': 'Referido cancelado',
        'tenant.referral_code_update': 'Código de referido modificado',
        'tenant.referral_paid': 'La empresa invitada ha pagado',
        'tenant.referral_qualify': 'Referido aceptado',
        'tenant.referral_reject': 'Referido rechazado',
        'tenant.referral_review': 'Referido enviado a revisión',
        'tenant.referral_revoke': 'Referido revocado',
        'tenant.referral_reward': 'Recompensa por referido concedida',
        'tenant.referral_reward_revoke': 'Recompensa por referido revocada',
        'tenant.referral_signup': 'Empresa registrada por referido',
        'tenant.reward': 'Recompensa concedida a una empresa',
        'tenant.signup': 'Empresa registrada',
        'tenant.subdomain': 'Subdominio de una empresa cambiado',
        'tenant.subscription_status':
            'Estado de la suscripción de una empresa cambiado',
        'tenant.suspend': 'Empresa suspendida',
        'tenant.ticket_answer': 'Solicitud de una empresa respondida',
        'tenant.ticket_assign': 'Solicitud de una empresa asignada',
        'tenant.ticket_email_reply':
            'Solicitud de una empresa respondida por correo electrónico',
        'tenant.ticket_from_feedback':
            'Solicitud abierta a partir de los comentarios de una empresa',
        'tenant.ticket_merge': 'Solicitudes de una empresa fusionadas',
        'tenant.ticket_note': 'Nota añadida a la solicitud de una empresa',
        'tenant.ticket_update': 'Solicitud de una empresa modificada',
        'tenant.unsuspend': 'Empresa restablecida',
        'tenant.region_update': 'Región de la empresa modificada',
        'tenant.update': 'Empresa modificada',
        'user.device_revoke': 'Sesión del dispositivo cerrada',
        'user.disable': 'Usuario desactivado',
        'user.email_change': 'Dirección de correo electrónico cambiada',
        'user.email_verify': 'Dirección de correo electrónico confirmada',
        'user.enable': 'Usuario activado',
        'user.force_password_reset': 'Nueva contraseña exigida a un usuario',
        'user.identity_link': 'Cuenta de inicio de sesión vinculada',
        'user.identity_revoked':
            'Cuenta de inicio de sesión finalizada en el proveedor',
        'user.identity_unlink': 'Cuenta de inicio de sesión desvinculada',
        'user.login': 'Sesión iniciada',
        'user.login_failed': 'Inicio de sesión fallido',
        'user.logout': 'Sesión cerrada',
        'billing.subscription_cancel': 'Suscripción cancelada',
        'billing.subscription_cancel_undo': 'Cancelación deshecha',
        'contact.data_export': 'Datos de una persona exportados',
        'contact.data_export_download': 'Datos de una persona descargados',
        'platform.admin_permission':
            'Permiso de un administrador de la plataforma cambiado',
        'tenant.subscription_cancel': 'La empresa canceló su suscripción',
        'tenant.subscription_cancel_undo': 'La empresa deshizo la cancelación',
        'user.mfa_reset': 'Verificación en dos pasos restablecida por soporte',
        'user.mfa_disable': 'Verificación en dos pasos desactivada',
        'user.mfa_enable': 'Verificación en dos pasos activada',
        'user.mobile_refresh_reuse':
            'Sesión móvil cerrada: se ha vuelto a usar una clave antigua',
        'user.oauth_login': 'Sesión iniciada con Google, GitHub o Apple',
        'user.passkey_add': 'Llave de acceso añadida',
        'user.passkey_delete': 'Llave de acceso eliminada',
        'user.passkey_login': 'Sesión iniciada con una llave de acceso',
        'user.passkey_rename': 'Llave de acceso renombrada',
        'user.password_change': 'Contraseña cambiada',
        'user.password_reset': 'Contraseña restablecida',
        'user.password_reset_request':
            'Restablecimiento de contraseña solicitado',
        'user.profile_update': 'Perfil modificado',
        'user.reauth': 'Identidad confirmada de nuevo',
        'user.recovery_code_used': 'Código de recuperación usado',
        'user.recovery_codes_regenerate': 'Códigos de recuperación renovados',
        'user.recognized_device_forget': 'Dispositivo reconocido olvidado',
        'user.session_revoke': 'Sesión cerrada',
        'user.session_revoke_others': 'Otras sesiones cerradas',
        'user.update': 'Usuario modificado',
        'user.workspace_switch': 'Espacio de trabajo cambiado',
        'webhook.create': 'Webhook creado',
        'webhook.delete': 'Webhook eliminado',
        'webhook.disable': 'Webhook desactivado',
        'webhook.redeliver': 'Entrega del webhook reenviada',
        'webhook.rotate_secret': 'Secreto del webhook renovado',
        'webhook.update': 'Webhook modificado',
        'billing.admin_convert_account_credit':
            'Messora convirtió el saldo en liras a dólares',
        'platform.tax_rate_create': 'Tipo impositivo añadido',
        'platform.tax_rate_delete': 'Tipo impositivo eliminado',
        'platform.tax_rate_update': 'Tipo impositivo modificado',
        'platform.try_price_rate': 'Tipo de precios en TL fijado',
        'platform.try_price_rate_delete':
            'Tipo de precios en TL programado eliminado',
        'tenant.billing_convert_account_credit':
            'Saldo en liras de una empresa convertido',
        'approval.request': 'Aprobación solicitada',
        'approval.decide': 'Solicitud de aprobación resuelta',
        'approval.cancel': 'Solicitud de aprobación cancelada',
        'approval_policy.create': 'Regla de permitir siempre añadida',
        'approval_policy.delete': 'Regla de permitir siempre eliminada',
        'department.create': 'Departamento creado',
        'department.update': 'Departamento modificado',
        'department.archive': 'Departamento archivado',
        'department.default': 'Departamento predeterminado cambiado',
        'department.members': 'Miembros del departamento cambiados',
        'department.settings': 'Ajustes de departamentos cambiados',
        'department.routing': 'Enrutamiento modificado',
        'department.setup_complete':
            'Configuración de departamentos completada',
        'ai.access_lost': 'Acceso a Ora perdido',
        'department.classifier': 'Sistema propio de enrutamiento modificado',
        'department.classifier_secret': 'Clave del sistema propio renovada',
        'account_deletion.cancelled': 'Eliminación de la cuenta cancelada',
        'account_deletion.completed': 'Cuenta eliminada',
        'account_deletion.requested': 'Eliminación de la cuenta solicitada',
        'billing.contract_accept': 'Contratos aceptados',
        'billing.extension_cancel': 'Extensión cancelada',
        'billing.extension_pending_dropped': 'Extensión comprada descartada',
        'billing.extension_pause_notice': 'Pausa de la extensión anunciada',
        'billing.extension_purchase': 'Extensión comprada',
        'billing.extension_resume': 'Renovación de la extensión reanudada',
        'billing.extension_trial': 'Prueba de la extensión iniciada',
        'contact.conflict_dismissed': 'Posible duplicado descartado',
        'contact.merged': 'Contactos fusionados',
        'tag.merged': 'Etiquetas fusionadas',
        'contact.phone_changed': 'Número de teléfono del contacto cambiado',
        'extension.admin_grant': 'Extensión concedida por Messora',
        'extension.admin_revoke': 'Extensión concedida por Messora finalizada',
        'extension.card_action': 'Acción realizada desde una ficha de cliente',
        'extension.person_matched':
            'Persona de la extensión asignada a un miembro',
        'extension.work_retried': 'Operación de la extensión reintentada',
        'extension.connect': 'Extensión conectada',
        'extension.connection_rename': 'Conexión de la extensión renombrada',
        'extension.disconnect': 'Extensión desconectada',
        'extension.grace': 'Extensión conservada hasta el final del periodo',
        'extension.included_credit':
            'Extensión incluida en el plan, días no usados abonados',
        'clickfix.approve': 'Conexión de ClickFix aprobada',
        'clickfix.connect': 'ClickFix conectado',
        'clickfix.disconnect': 'ClickFix desconectado',
        'clickfix.update': 'Conexión de ClickFix modificada',
        'extension.install': 'Extensión instalada',
        'extension.late_payment_credit':
            'Pago tardío de una extensión convertido en saldo a favor',
        'extension.restore': 'Elementos de la extensión restaurados',
        'extension.purchase': 'Extensión pagada',
        'extension.settings_updated': 'Ajustes de la extensión cambiados',
        'extension.uninstall': 'Extensión eliminada',
        'mobile_error.update': 'Error de la aplicación móvil cambiado',
        'platform.admin_mcp_connection_create':
            'Aplicación de IA conectada al panel de administración (MCP)',
        'platform.admin_mcp_connection_revoke':
            'Aplicación de IA desconectada del panel de administración (MCP)',
        'platform.admin_mcp_refresh_reuse':
            'Conexión MCP de administración cerrada: se reutilizó una clave antigua',
        'platform.admin_mcp_tool_call':
            'Herramienta usada mediante el MCP de administración',
        'platform.extension_settings': 'Despliegue de la extensión cambiado',
        'platform.extension_state':
            'Estado de una versión de la extensión cambiado',
        'platform.google_conversions_export':
            'Conversiones descargadas para Google Ads',
        'platform.google_sync_request':
            'Sincronización de las cifras de Google solicitada',
        'platform.mobile_sourcemap_token_rotate':
            'Token de subida de los source maps de la aplicación móvil reemplazado',
        'platform.mobile_versions_update':
            'Versiones de la aplicación móvil cambiadas',
        'platform.plan_extensions': 'Extensiones del plan cambiadas',
        'tenant.extension_grant': 'Extensión concedida a una empresa',
        'tenant.extension_revoke':
            'Extensión concedida a una empresa finalizada',
        'user.owner_transferred':
            'Propiedad del espacio de trabajo transferida',
        'conversation.transfer': 'Conversación transferida',
        'template.button_automations':
            'Automatizaciones de los botones de la plantilla cambiadas',
        'template.departments': 'Plantilla abierta a departamentos',
        'department.restore': 'Departamento restaurado',
        'department.delete': 'Departamento eliminado',
    },
    schema: {
        'minimum string length is 1': 'Este campo es obligatorio.',
        'minimum string length is %d': 'Introduzca al menos {1} caracteres.',
        'maximum string length is %d': 'Introduzca como máximo {1} caracteres.',
        'number must be at least %s': 'Introduzca {1} o más.',
        'number must be at most %s': 'Introduzca {1} o menos.',
        'number must be more than %s': 'Introduzca más de {1}.',
        'number must be less than %s': 'Introduzca menos de {1}.',
        'minimum number of items is 1': 'Elija al menos uno.',
        'minimum number of items is %d': 'Elija al menos {1}.',
        'maximum number of items is %d': 'Elija como máximo {1}.',
        'duplicate items found': 'El mismo valor se ha introducido dos veces.',
        'string doesn\'t match the format "email"%s':
            'Introduzca una dirección de correo electrónico válida.',
        'string doesn\'t match the format "uri"%s':
            'Introduzca una dirección válida (https://…).',
        'string doesn\'t match the format "date"%s':
            'Introduzca una fecha válida.',
        'string doesn\'t match the format "date-time"%s':
            'Introduzca una fecha y una hora válidas.',
        'value doesn\'t match any schema from "%s"': 'Este valor no es válido.',
        "string doesn't match the %s": 'El formato no es válido.',
        'value must be an integer': 'Introduzca un número entero.',
        'value must be a number': 'Introduzca un número.',
        'value is not one of the allowed values %s':
            'Elija una de las opciones.',
        'Value is not nullable': 'Este campo es obligatorio.',
        'property "%s" is missing': 'Este campo es obligatorio.',
    },
};

export default apiTexts;

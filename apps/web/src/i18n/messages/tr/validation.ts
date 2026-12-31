/**
 * Turkish for the API's validation messages. Validation errors share one
 * code (VALIDATION_ERROR) and say what is wrong in English only, so they
 * are translated by their text. %d, %s and %q are the API's own
 * placeholders; a key that ends with ": " also matches what follows it.
 * A message that is not listed here is shown as the API wrote it;
 * validation.test.ts fails when a listed one no longer exists in the API.
 */
export const validationMessages: Record<string, string> = {
    'The file is protected by a password': 'Dosya parolalı.',
    'The file is damaged': 'Dosya bozuk.',
    'The file is empty': 'Dosya boş.',
    'The file is larger than %d MB': 'Dosya {1} MB sınırından büyük.',
    'The assistant reads JPEG, PNG and WebP pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files':
        'Asistan JPEG, PNG ve WebP resimleri ile PDF, Word (.docx), Excel (.xlsx), CSV ve metin dosyalarını okur.',
    'A message carries at most %d files':
        'Bir mesaja en çok {1} dosya eklenir.',
    'This file is not there any more: add it again':
        'Bu dosya artık yok. Yeniden ekleyin.',
    'Trying again is automatic (auto), at a chosen time (at) or off.':
        'Yeniden deneme otomatik (auto), seçilen bir zamanda (at) ya da kapalı (off) olabilir.',
    'Choose one or two more tries.': 'Bir ya da iki deneme daha seçin.',
    'Choose the date and time of the next try; only a chosen time (at) has one.':
        'Sonraki denemenin tarih ve saatini seçin; yalnız seçilen zamanın (at) tarihi olur.',
    'There is no last date when nobody is tried again.':
        'Kimse yeniden denenmeyecekse son tarih olmaz.',
    'The next try is at least 24 hours after Meta put the message off; choose a later time.':
        'Sonraki deneme, Meta mesajı erteledikten en az 24 saat sonra olabilir; daha geç bir zaman seçin.',
    'The next try is at most 30 days away.':
        'Sonraki deneme en çok 30 gün sonrası için seçilebilir.',
    'The last date is after the next try.':
        'Son tarih sonraki denemeden sonra olmalıdır.',
    'The last date is at most 31 days away.':
        'Son tarih en çok 31 gün sonrası için seçilebilir.',
    'This step cannot be carried out here: the flow does not reach it, or it cannot run with this contact and data.':
        'Bu adım burada yapılamaz: akış bu adıma ulaşmıyor ya da adım bu kişi ve verilerle çalışamıyor.',
    'This number belongs to one of your contacts: choose the contact instead.':
        'Bu numara kişilerinizden birine ait: bunun yerine o kişiyi seçin.',
    'Enter a phone number for the sample contact.':
        'Örnek kişi için bir telefon numarası girin.',
    'A campaign has at most 20 labels.':
        'Bir kampanyada en çok 20 etiket olabilir.',
    'Unknown label.': 'Bu etiket artık yok.',
    'Choose 1 to 500 campaigns.': '1 ile 500 arasında kampanya seçin.',
    'Choose a contact or sample data, not both.':
        'Bir kişi ya da örnek veri seçin; ikisi birden olmaz.',
    'Name a campaign, or a template and its language.':
        'Bir kampanya ya da bir şablon ve dilini belirtin.',
    'Nobody to take the sample from has a value for {{%s}}: choose another sample or add a fallback.':
        'Örnek alınabilecek kişilerin hiçbirinde {{{1}}} değeri yok: başka bir örnek seçin ya da yedek değer ekleyin.',
    'The text has an unknown placeholder. Choose one from the Insert menu, such as {{first_name}}.':
        'Metinde bilinmeyen bir yer tutucu var. “Ekle” menüsünden seçin, örneğin {{first_name}}.',
    'Only {{contact.name}} and {{agent.name}} can be used as placeholders.':
        'Yer tutucu olarak yalnızca {{contact.name}} ve {{agent.name}} kullanılabilir.',
    'Set the working hours: at least one day, each opening ending after it starts.':
        'Çalışma saatlerini ayarlayın: en az bir gün, her aralık başladıktan sonra bitmeli.',
    // Otomatik yanıtlar
    'A phrase needs at least 3 letters or digits.':
        'Bir ifadede en az 3 harf ya da rakam olmalı.',
    'Use off, label or apply.': 'off, label ya da apply kullanın.',
    'Use 0 to %d seconds.': '0 ile {1} saniye arasında bir değer girin.',
    'Use at least the minimum and at most %d seconds.':
        'En az alt sınır kadar, en çok {1} saniye girin.',
    'At most %d phrases of your own.':
        'Kendi ifadelerinizden en fazla {1} tane olabilir.',
    'Turn on at least one signal, or turn the recognition off.':
        'En az bir işareti açın ya da tanımayı kapatın.',
    'Use at least 1 and at most the number of signals that are on.':
        'En az 1, en çok açık işaret sayısı kadar girin.',
    'Choose at least one effect, or only label the messages.':
        'En az bir etki seçin ya da mesajları yalnız işaretleyin.',
    'Use 1 to %d messages a month.':
        'Ayda 1 ile {1} mesaj arasında bir sınır girin.',
    // İYS
    'Choose İleti Merkezi, NetGSM or direct İYS access':
        'İleti Merkezi, NetGSM ya da doğrudan İYS erişimini seçin',
    "Use the İYS code's digits": 'İYS kodunu rakamlarla girin',
    "Use the brand code's digits": 'Marka kodunu rakamlarla girin',
    'A MERSİS number has 16 digits': 'MERSİS numarası 16 hanelidir',
    "Enter the company's trade name": 'Şirketin ticari unvanını girin',
    'Use at most 200 characters': 'En fazla 200 karakter kullanın',
    'Use at most 120 characters': 'En fazla 120 karakter kullanın',
    "Enter the sole trader's name": 'Şahıs işletmesi sahibinin adını girin',
    "Enter the sole trader's identity number":
        'Şahıs işletmesi sahibinin T.C. kimlik numarasını girin',
    'Enter a valid 11-digit identity number':
        'Geçerli, 11 haneli bir kimlik numarası girin',
    'Choose at most 20 people': 'En fazla 20 kişi seçin',
    'Choose active members of the workspace':
        'Çalışma alanının etkin üyelerini seçin',
    'Not a field of this provider': 'Bu entegratörün alanı değil',
    'Choose install, consented_only or dismissed':
        'install, consented_only ya da dismissed seçin',
    'Say why the report is not sent': 'Bildirimin neden gönderilmediğini yazın',
    'Say why (1–500 characters)': 'Nedenini yazın (1–500 karakter)',
    'Use a date (YYYY-MM-DD)': 'Bir tarih girin (YYYY-AA-GG)',
    'The end is before the start': 'Bitiş, başlangıçtan önce',
    'Export at most 366 days at a time':
        'Tek seferde en fazla 366 gün dışa aktarın',
    // Names, texts and other common fields
    'Confirm that your customers were informed and that you have a legal basis for handing over your contacts and chats.':
        'Müşterilerinizi aydınlattığınızı ve rehberinizle sohbetlerinizi aktarmak için hukuki dayanağınız olduğunu onaylayın.',
    'Rollout is all or workspaces.': 'Kapsam all ya da workspaces olmalıdır.',
    'At most 1000 workspaces.': 'En fazla 1000 çalışma alanı.',
    'A workspace does not exist.': 'Çalışma alanlarından biri yok.',
    'Name is required.': 'Ad zorunludur.',
    'Name is limited to 200 characters.': 'Ad en fazla 200 karakter olabilir.',
    'Name is at most 120 characters.': 'Ad en fazla 120 karakter olabilir.',
    'Name is 1–120 characters.': 'Ad 1–120 karakter olmalıdır.',
    'Too long.': 'Çok uzun.',
    'Nothing to change': 'Değişiklik yok.',
    'Text is required.': 'Metin zorunludur.',
    'A title and a text are required': 'Başlık ve metin zorunludur.',
    'A title is required': 'Başlık zorunludur.',
    'A text is required': 'Metin zorunludur.',
    'At most 1024 characters.': 'En fazla 1024 karakter.',
    'At most 500 characters': 'En fazla 500 karakter.',
    'At most 200 characters': 'En fazla 200 karakter.',
    'At most 2000 characters': 'En fazla 2000 karakter.',
    'At most 4000 characters': 'En fazla 4000 karakter.',
    'Use HH:MM': 'SS:DD biçimini kullanın.',
    'Use HH:MM.': 'SS:DD biçimini kullanın.',
    'Use HH:MM (00:00–23:59).': 'SS:DD biçimini kullanın (00:00–23:59).',
    'Unknown time zone': 'Bilinmeyen saat dilimi.',
    'Unknown time zone.': 'Bilinmeyen saat dilimi.',
    'Invalid cursor': 'Liste değişti. Sayfayı yenileyin.',
    'Invalid cursor.': 'Liste değişti. Sayfayı yenileyin.',
    'Invalid filter.': 'Filtre geçersiz.',
    'Search is limited to 100 characters.':
        'Arama en fazla 100 karakter olabilir.',

    // Sign-in, account and security
    'Enter your name': 'Adınızı girin.',
    'Enter a name.': 'Bir ad girin.',
    'Enter a valid phone number.': 'Geçerli bir telefon numarası girin.',
    'Enter a valid e-mail address': 'Geçerli bir e-posta adresi girin.',
    'This is already your e-mail address': 'Bu zaten sizin e-posta adresiniz.',
    'Enter your password': 'Şifrenizi girin.',
    'Current password is incorrect': 'Mevcut şifre hatalı.',
    'Use at least 12 characters': 'En az 12 karakter kullanın.',
    'Use at most 256 characters': 'En fazla 256 karakter kullanın.',
    'This password is too common': 'Bu şifre çok yaygın.',
    'Do not use your e-mail address in your password':
        'Şifrenizde e-posta adresinizi kullanmayın.',
    'Use more varied characters': 'Daha çeşitli karakterler kullanın.',
    'Enter the code from your authenticator app':
        'Doğrulama uygulamanızdaki kodu girin.',
    'Enter either an authenticator code or a recovery code':
        'Doğrulama uygulamasının kodunu ya da bir kurtarma kodu girin.',
    'The code is incorrect. Check the time on your phone and try again.':
        'Kod hatalı. Telefonunuzun saatini kontrol edip tekrar deneyin.',
    'Name the passkey (at most 64 characters)':
        'Passkey’e bir ad verin (en fazla 64 karakter).',
    'The passkey request expired. Try again.':
        'Passkey isteğinin süresi doldu. Tekrar deneyin.',
    'The passkey could not be verified. Try again.':
        'Passkey doğrulanamadı. Tekrar deneyin.',
    'The passkey must verify you (PIN, fingerprint or face).':
        'Passkey sizi doğrulamalı (PIN, parmak izi ya da yüz).',
    'This sign-up link expired. Start again with GitHub, Google or Apple.':
        'Bu kayıt bağlantısının süresi doldu. GitHub, Google ya da Apple ile yeniden başlayın.',
    'Use 3–30 lowercase letters, digits or single hyphens inside':
        '3–30 küçük harf, rakam ya da aralarda tek tire kullanın.',

    // Files
    'The file is empty.': 'Dosya boş.',
    'The file is larger than %d MB.': 'Dosya {1} MB’tan büyük.',
    'This file type is limited to %d MB.':
        'Bu dosya türü en fazla {1} MB olabilir.',
    'WhatsApp does not accept this file type.':
        'WhatsApp bu dosya türünü kabul etmiyor.',
    'The upload could not be read.': 'Yüklenen dosya okunamadı.',
    'The media library is not available.': 'Medya kütüphanesi kullanılamıyor.',
    'A file name is required.': 'Dosya adı zorunludur.',
    'The logo must be a PNG, JPEG, WebP or SVG image.':
        'Logo PNG, JPEG, WebP ya da SVG olmalıdır.',
    'Web pages and SVG files cannot be stored in the library.':
        'Web sayfaları ve SVG dosyaları kütüphaneye eklenemez.',
    'This file is not a JPEG, PNG, WebP or GIF image.':
        'Bu dosya JPEG, PNG, WebP ya da GIF değil.',
    'The library keeps images, videos, audio and documents (PDF, Office, text).':
        'Kütüphane görsel, video, ses ve belge (PDF, Office, metin) saklar.',
    'Library files are limited to 100 MB.':
        'Kütüphane dosyaları en fazla 100 MB olabilir.',
    'This kind of media cannot come from the library.':
        'Bu medya türü kütüphaneden seçilemez.',
    '%q is %.1f MB; WhatsApp accepts %s.':
        '“{1}” {2} MB; WhatsApp en fazla {3} kabul eder.',
    '%q is larger than %d pixels on an edge, which WhatsApp refuses.':
        '“{1}” bir kenarında {2} pikselden büyük; WhatsApp bunu reddeder.',
    '%q is a GIF: WhatsApp does not take GIF images (an animated one would show a single still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
        '“{1}” bir GIF: WhatsApp GIF görsel kabul etmez (hareketli bir GIF tek bir durağan kare olarak görünür). MP4 video olarak gönderin ya da JPEG veya PNG olarak kaydedin.',
    '%q could not be read as an image when it was uploaded, so it cannot be prepared for WhatsApp.':
        '“{1}” yüklenirken görsel olarak okunamadı; bu yüzden WhatsApp için hazırlanamıyor.',
    '%q is %d×%d pixels; images of up to %d megapixels are prepared for WhatsApp.':
        '“{1}” {2}×{3} piksel; WhatsApp için en fazla {4} megapiksellik görseller hazırlanır.',
    'Animated GIFs cannot be sent as WhatsApp images (WhatsApp would show one still frame). Send it as an MP4 video, or save it as a JPEG or PNG.':
        'Hareketli GIF’ler WhatsApp görseli olarak gönderilemez (WhatsApp tek bir durağan kare gösterir). MP4 video olarak gönderin ya da JPEG veya PNG olarak kaydedin.',
    'GIF images cannot be sent as WhatsApp images. Save it as a JPEG or PNG.':
        'GIF görseller WhatsApp görseli olarak gönderilemez. JPEG veya PNG olarak kaydedin.',
    'Animated WebP images cannot be sent as WhatsApp images. Send it as an MP4 video, or save it as a JPEG or PNG.':
        'Hareketli WebP görseller WhatsApp görseli olarak gönderilemez. MP4 video olarak gönderin ya da JPEG veya PNG olarak kaydedin.',
    'This file is not a JPEG, PNG or WebP image.':
        'Bu dosya bir JPEG, PNG ya da WebP görsel değil.',
    'The image could not be read.': 'Görsel okunamadı.',
    'The image is %d×%d pixels; images of up to %d megapixels are converted for WhatsApp.':
        'Görsel {1}×{2} piksel; WhatsApp için en fazla {3} megapiksellik görseller dönüştürülür.',
    'The image is larger than 100 MB.': 'Görsel 100 MB’tan büyük.',
    'The image could not be made small enough for WhatsApp.':
        'Görsel WhatsApp için yeterince küçültülemedi.',
    'Template examples are images, videos or documents.':
        'Şablon örnekleri görsel, video ya da belge olabilir.',
    'A name of 1 to 240 characters is required.':
        '1–240 karakterlik bir ad gerekli.',
    'A folder name is at most 120 characters.':
        'Klasör adı en fazla 120 karakter olabilir.',
    'A tag is at most 40 characters.':
        'Bir etiket en fazla 40 karakter olabilir.',
    'At most 20 tags.': 'En fazla 20 etiket.',
    'This library file does not exist or is not shared with you.':
        'Bu kütüphane dosyası yok ya da sizinle paylaşılmamış.',

    // Contacts, groups, segments and imports
    'Unknown segment.': 'Segment bulunamadı.',
    'Unknown group.': 'Grup bulunamadı.',
    'Unknown tag.': 'Etiket bulunamadı.',
    'Choose a tag.': 'Bir etiket seçin.',
    'Choose a group.': 'Bir grup seçin.',
    'Note is empty.': 'Not boş.',
    'Note is limited to 500 characters.': 'Not en fazla 500 karakter olabilir.',
    'E-mail address is not valid.': 'E-posta adresi geçerli değil.',
    'Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.':
        'Geçerli bir telefon numarası girin: 0532… ya da ülke koduyla, örn. +905551112233.',
    'A tag cannot be merged with itself.':
        'Bir etiket kendisiyle birleştirilemez.',
    'A contact cannot be merged with itself.':
        'Bir kişi kendisiyle birleştirilemez.',
    'At most 50 extra attributes.': 'En fazla 50 özel alan.',
    'Attribute names are 1–60 characters, values up to 1000.':
        'Özel alan adları 1–60, değerleri en fazla 1000 karakter olabilir.',
    'At most 50 tags per contact.': 'Bir kişide en fazla 50 etiket olabilir.',
    'Tags are 1–60 characters.': 'Etiketler 1–60 karakter olmalıdır.',
    'The contact type is at most 60 characters.':
        'Kişi türü en fazla 60 karakter olabilir.',
    'Upload a CSV (.csv) or Excel (.xlsx) file.':
        'CSV (.csv) ya da Excel (.xlsx) dosyası yükleyin.',
    'Could not read a header row from the file.':
        'Dosyanın başlık satırı okunamadı.',
    'The file has more than %d columns.': 'Dosyada {1} sütundan fazlası var.',
    'The file is not UTF-8 encoded; save it as "CSV UTF-8".':
        'Dosya UTF-8 değil; “CSV UTF-8” olarak kaydedin.',
    'Every column needs a unique, non-empty header.':
        'Her sütunun boş olmayan, benzersiz bir başlığı olmalı.',
    'The file is not valid CSV near row %d.':
        'Dosya {1}. satır civarında geçerli CSV değil.',
    'The file has a header but no rows.': 'Dosyada başlık var ama satır yok.',
    'Choose the column that holds phone numbers.':
        'Telefon numaralarının bulunduğu sütunu seçin.',
    'Column %q is not in the file.': '“{1}” sütunu dosyada yok.',
    'A bulk action is limited to %d contacts. Narrow the selection.':
        'Toplu işlem en fazla {1} kişiyle yapılabilir. Seçimi daraltın.',
    'The file is not a readable Excel workbook (.xlsx).':
        'Dosya okunabilir bir Excel kitabı (.xlsx) değil.',
    'The workbook has no worksheets.': 'Excel dosyasında sayfa yok.',
    'The first worksheet could not be read.':
        'Excel dosyasının ilk sayfası okunamadı.',
    'Reason is limited to 500 characters.':
        'Açıklama en fazla 500 karakter olabilir.',
    '%q is also a stop word.': '“{1}” aynı zamanda bir durdurma kelimesi.',
    'At most %d entries.': 'En fazla {1} kelime.',
    'Entries are 1–%d characters and contain a letter or digit.':
        'Kelimeler 1–{1} karakter olmalı ve harf ya da rakam içermelidir.',
    'Messages are limited to %d characters.':
        'Mesajlar en fazla {1} karakter olabilir.',
    'Write the confirmation message or turn confirmations off.':
        'Onay mesajını yazın ya da onayları kapatın.',

    // Conversations and messages
    'Text is limited to 4096 characters.':
        'Metin en fazla 4096 karakter olabilir.',
    'Captions are limited to 1024 characters.':
        'Açıklamalar en fazla 1024 karakter olabilir.',
    'Audio and stickers cannot have a caption.':
        'Ses ve çıkartmalara açıklama eklenemez.',
    'Choose an active user who can read conversations.':
        'Konuşmaları görebilen etkin bir kullanıcı seçin.',
    'A note has 1 to 4000 characters.': 'Not 1–4000 karakter olmalıdır.',
    "This template is not available on the conversation's WhatsApp account.":
        'Bu şablon konuşmanın WhatsApp hesabında yok.',
    '{{%s}} is empty for this contact; type a value or add a fallback.':
        '{{{1}}} bu kişide boş; bir değer yazın ya da yedek değer ekleyin.',
    'This message is not in the conversation.': 'Bu mesaj konuşmada yok.',
    'This message has not reached WhatsApp yet; react once it is sent.':
        'Bu mesaj henüz WhatsApp’a ulaşmadı; gönderilince tepki verin.',
    "No template with this name and language on the sender's account; sync templates first.":
        'Gönderen hesapta bu ad ve dilde şablon yok; önce şablonları eşitleyin.',
    'The template parameters are malformed.':
        'Şablon değerleri hatalı biçimde.',
    'Template name and language are required.':
        'Şablon adı ve dili zorunludur.',

    // Campaigns
    'Audience is required.': 'Hedef kitle zorunludur.',
    'Invalid audience.': 'Hedef kitle geçersiz.',
    'Choose at least one contact.': 'En az bir kişi seçin.',
    'A contact list audience has at most %d contacts.':
        'Kişi listesi en fazla {1} kişi içerebilir.',
    'A follow-up campaign takes at most %d contacts; narrow the selection.':
        'Takip kampanyası en fazla {1} kişi alır; seçimi daraltın.',
    'The selection has no contacts.': 'Seçimde kişi yok.',
    'Choose the tag or group.': 'Etiketi ya da grubu seçin.',
    'Choose the earlier campaign.': 'Önceki kampanyayı seçin.',
    'Choose at least one reason the customers were not reached.':
        'Müşterilere ulaşılamamasının en az bir nedenini seçin.',
    'Unknown campaign.': 'Kampanya bulunamadı.',
    'Unknown phone number.': 'Telefon numarası bulunamadı.',
    "The campaign's phone number no longer exists.":
        'Kampanyanın telefon numarası artık yok.',
    "The template does not exist on the sender's account; sync templates first.":
        'Şablon gönderen hesapta yok; önce şablonları eşitleyin.',
    'The template is %s; only approved templates can be sent.':
        'Şablonun durumu {1}; yalnızca onaylı şablonlar gönderilebilir.',
    'The template needs a value for {{%s}}.':
        'Şablon {{{1}}} için bir değer istiyor.',
    'This template has no media header; remove the header media.':
        'Bu şablonda medya başlığı yok; başlık medyasını kaldırın.',
    'This template has a location header: give the latitude and longitude.':
        'Bu şablonun başlığı konum: enlem ve boylamı girin.',
    'Latitude is a number between -90 and 90.':
        'Enlem -90 ile 90 arasında bir sayıdır.',
    'Longitude is a number between -180 and 180.':
        'Boylam -180 ile 180 arasında bir sayıdır.',
    'This authentication template needs the one-time code.':
        'Bu kimlik doğrulama şablonu tek kullanımlık kodu istiyor.',
    'The code is at most %d characters.': 'Kod en fazla {1} karakter olabilir.',
    'This template has a copy code button: give the code.':
        'Bu şablonda kod kopyalama butonu var: kodu girin.',
    'A limited-time offer needs the time the offer ends.':
        'Süreli teklifin bitiş zamanı gerekli.',
    'This carousel has %d cards: fill each of them.':
        'Bu carousel’de {1} kart var: hepsini doldurun.',
    'Media links must use https.': 'Medya bağlantıları https olmalıdır.',
    'Unknown offer.': 'Teklif bulunamadı.',
    'The offer %q has ended; choose a running or upcoming offer.':
        '“{1}” teklifi bitti; süren ya da gelecek bir teklif seçin.',
    'The campaign is %s; only finished campaigns (completed, cancelled or failed) can be targeted again.':
        'Yalnızca bitmiş kampanyalar (tamamlanan, iptal edilen ya da başarısız) yeniden hedeflenebilir.',
    'The window is 20–10000 sends.': 'Pencere 20–10.000 gönderimdir.',
    'The minimum is between 1 and the window.':
        'En az sayı 1 ile pencere arasındadır.',
    'The rate is a percentage above 0.': 'Oran 0’ın üzerinde bir yüzdedir.',
    'The attribution window is 1–30 days.': 'Atama penceresi 1–30 gündür.',
    'The rate cap is between 0 and 1000 messages per second.':
        'Hız sınırı saniyede 0 ile 1000 mesaj arasındadır.',

    // Offers
    'Use a public https:// address.':
        'Herkese açık bir https:// adresi kullanın.',
    'Use a full web address (https://…).':
        'Tam bir web adresi kullanın (https://…).',
    'The title is required (at most 120 characters).':
        'Başlık zorunludur (en fazla 120 karakter).',
    'The description is at most 2000 characters.':
        'Açıklama en fazla 2000 karakter olabilir.',
    'The discount is at most 60 characters.':
        'İndirim en fazla 60 karakter olabilir.',
    'The product is at most 200 characters.':
        'Ürün en fazla 200 karakter olabilir.',
    'Give the start and the end of the offer.':
        'Teklifin başlangıcını ve bitişini girin.',
    'The offer must end after it starts.':
        'Teklif başladıktan sonra bitmelidir.',
    'The offer must end in the future.': 'Teklifin bitişi ileride olmalıdır.',
    'The coupon code is at most 20 characters.':
        'Kupon kodu en fazla 20 karakter olabilir.',
    'Unknown template.': 'Şablon bulunamadı.',
    'Limited-time offer templates take coupon codes of at most 15 characters.':
        'Süreli teklif şablonlarında kupon kodu en fazla 15 karakter olabilir.',

    // Templates
    'A template with this name and language exists already. Choose another name.':
        'Bu adda ve dilde bir şablon zaten var. Başka bir ad yazın.',
    'Use lowercase letters, digits and underscores.':
        'Küçük harf, rakam ve alt çizgi kullanın.',
    'A BODY component is required.': 'Gövde metni zorunludur.',
    'The body text is required.': 'Gövde metni zorunludur.',
    'The body is at most %d characters here.':
        'Gövde burada en fazla {1} karakter olabilir.',
    'Meta needs a sample value for every variable.':
        'Meta her değişken için bir örnek değer ister.',
    'Meta needs a sample value for {{%s}}.':
        'Meta {{{1}}} için bir örnek değer ister.',
    "Meta needs a sample value for the URL's variable.":
        'Meta adresteki değişken için bir örnek değer ister.',
    'Numbered variables must run {{1}}, {{2}}, {{3}} … without gaps.':
        'Numaralı değişkenler {{1}}, {{2}}, {{3}} … biçiminde atlamadan ilerlemelidir.',
    'A text header needs its text.': 'Metin başlığının metni gerekli.',
    'A text header is at most %d characters.':
        'Metin başlığı en fazla {1} karakter olabilir.',
    'A text header has at most one variable.':
        'Metin başlığında en fazla bir değişken olabilir.',
    'Meta reviews media headers with a sample file: upload one.':
        'Meta medya başlıklarını örnek dosyayla inceler: bir dosya yükleyin.',
    'A footer needs its text (or remove the footer).':
        'Alt bilginin metni gerekli (ya da alt bilgiyi kaldırın).',
    'The footer is at most %d characters.':
        'Alt bilgi en fazla {1} karakter olabilir.',
    'The body cannot start or end with a variable: write some text before and after it.':
        'Metin bir değişkenle başlayamaz ya da bitemez; önüne ve arkasına metin yazın.',
    'The footer cannot contain variables.':
        'Alt bilgide değişken kullanılamaz.',
    'Add at least one button (or remove the buttons).':
        'En az bir buton ekleyin (ya da butonları kaldırın).',
    'A template has at most %d buttons.':
        'Bir şablonda en fazla {1} buton olabilir.',
    'Keep quick reply buttons together: all of them before or after the other buttons.':
        'Hızlı yanıt butonlarını bir arada tutun: hepsi diğer butonlardan önce ya da sonra.',
    'The button needs a label.': 'Butonun metni gerekli.',
    'A button label is at most %d characters.':
        'Buton metni en fazla {1} karakter olabilir.',
    'Enter the phone number to call (at most %d characters).':
        'Aranacak telefon numarasını girin (en fazla {1} karakter).',
    'A copy code button needs a sample code.':
        'Kod kopyalama butonunun örnek bir kodu olmalı.',
    'Enter the web address (at most %d characters).':
        'Web adresini girin (en fazla {1} karakter).',
    'Enter a full web address starting with https://.':
        'https:// ile başlayan tam bir web adresi girin.',
    'A URL has at most one variable, at its very end (e.g. https://shop.example/{{1}}).':
        'Adreste en fazla bir değişken olabilir ve en sonda durur (örn. https://shop.example/{{1}}).',
    'Every card needs an image or video header.':
        'Her kartın görsel ya da video başlığı olmalı.',
    'Upload a sample image or video for the card.':
        'Kart için örnek bir görsel ya da video yükleyin.',
    'All cards use the same header type (all images or all videos).':
        'Tüm kartlar aynı başlık türünü kullanır (hepsi görsel ya da hepsi video).',
    'Card body text goes on every card or on none.':
        'Kart metni ya tüm kartlarda olur ya da hiçbirinde.',
    'All cards have the same buttons, in the same order.':
        'Tüm kartlarda aynı butonlar aynı sırada olur.',
    'Use the Android package name, e.g. com.example.app.':
        'Android paket adını kullanın, örn. com.example.app.',
    'The app signature hash is 11 characters (letters, digits, + / =).':
        'Uygulama imza özeti 11 karakterdir (harf, rakam, + / =).',

    // WhatsApp accounts
    'App ID must be numeric.': 'App ID yalnızca rakamlardan oluşur.',
    'WhatsApp Business Account ID must be numeric.':
        'WhatsApp Business Hesap ID’si yalnızca rakamlardan oluşur.',
    'The App secret is required (Meta app → App settings → Basic).':
        'App secret zorunludur (Meta uygulaması → App settings → Basic).',
    'Access token looks too short.': 'Erişim token’ı çok kısa görünüyor.',
    'The PIN is 6 digits.': 'PIN 6 hanelidir.',
    'The rate card was not imported: ': 'Fiyat kartı içe aktarılmadı: ',

    // Automations, quiet hours and webhooks
    'Finish the setup before enabling: ': 'Açmadan önce kurulumu tamamlayın: ',
    'A step refers to a group that does not exist.':
        'Bir adım var olmayan bir grubu kullanıyor.',
    'The window must end at another time than it starts.':
        'Aralığın bitişi başlangıcından farklı olmalı.',
    'Quiet hours must end at another time than they start.':
        'Sessiz saatlerin bitişi başlangıcından farklı olmalı.',
    'Choose at least one day.': 'En az bir gün seçin.',
    'Choose at least one event.': 'En az bir olay seçin.',
    'Enter a valid URL.': 'Geçerli bir adres girin.',
    'This destination is not allowed: ': 'Bu hedefe izin verilmiyor: ',
    'The host name could not be resolved.': 'Alan adı çözümlenemedi.',

    // Plan and billing
    'This plan cannot be requested': 'Bu plan talep edilemez.',
    'The workspace is on this plan already': 'Çalışma alanı zaten bu planda.',
    'This plan cannot be chosen.': 'Bu plan seçilemez.',
    'The workspace is on this plan, contact tier and cycle already.':
        'Çalışma alanı zaten bu planda, kişi kademesinde ve ödeme döneminde.',
    'The message balance is retired: every company pays Meta for its messages itself.':
        "Mesaj bakiyesi kaldırıldı: her şirket mesaj ücretlerini Meta'ya kendisi öder.",
    "A company's tax number (VKN) has 10 digits.":
        'Firmanın vergi numarası (VKN) 10 hanelidir.',
    'Enter the tax office.': 'Vergi dairesini girin.',
    'Enter a valid 11-digit Turkish identity number (TCKN).':
        'Geçerli bir 11 haneli T.C. kimlik numarası (TCKN) girin.',
    'Enter the company title or the full name.':
        'Firma unvanını ya da ad soyadı girin.',
    'Enter the invoice address.': 'Fatura adresini girin.',
    'Enter the e-mail address invoices go to.':
        'Faturaların gideceği e-posta adresini girin.',
    'There is no such code.': 'Böyle bir kod yok.',

    // Support and data requests
    'Write a short subject': 'Kısa bir konu yazın.',
    'Describe the problem or the question': 'Sorunu ya da soruyu anlatın.',
    'Write a reply': 'Bir yanıt yazın.',
    'Choose one of the categories': 'Kategorilerden birini seçin.',
    'Unknown category': 'Kategori bulunamadı.',
    'At most %d files per message': 'Mesaj başına en fazla {1} dosya.',
    'An attachment was not found or was sent already; upload it again':
        'Bir ek bulunamadı ya da zaten gönderildi; yeniden yükleyin.',
    'Accept every declaration: ': 'Tüm beyanları kabul edin: ',

    // Providers
    'Give a reason (at most 500 characters)':
        'Bir açıklama yazın (en fazla 500 karakter).',
    'Grant between 1 and 1,000,000,000 credits':
        '1 ile 1.000.000.000 arasında kredi yükleyin.',
    'Adjust by a whole number of credits other than 0':
        '0 dışında tam sayı bir kredi tutarı girin.',
    'Between 1 and 1,000,000,000 credits, or null':
        '1 ile 1.000.000.000 arasında bir sayı girin ya da boş bırakın.',
    'Between 1 and 10,000,000 messages a day, or null':
        'Günde 1 ile 10.000.000 arasında bir sayı girin ya da boş bırakın.',
    'A whole number of credits from 0 to 1,000,000':
        '0 ile 1.000.000 arasında tam sayı bir kredi girin.',
    'The range is at most %d days': 'Aralık en fazla {1} gün olabilir.',
    'from is after to': 'Başlangıç bitişten sonra.',
    'Unknown phone number': 'Telefon numarası bulunamadı.',
    'The plan does not include the partner feature':
        'Plan sağlayıcı programını içermiyor.',
    'The plan does not include the public API': 'Plan Public API’yi içermiyor.',
    'The applicant does not own this workspace':
        'Bu çalışma alanının sahibi başvuran değil.',
    "Choose one of the applicant's workspaces":
        'Başvuranın çalışma alanlarından birini seçin.',
    'Give the applicant a reason': 'Başvurana bir gerekçe yazın.',
    'Give the company a reason': 'Firmaya bir gerekçe yazın.',

    // Account, sign-up and sign-in
    'An account with this e-mail address already exists. Sign in, or reset your password.':
        'Bu e-posta adresiyle bir hesap zaten var. Giriş yapın ya da şifrenizi sıfırlayın.',
    'This verification link is invalid or was already used.':
        'Bu doğrulama bağlantısı geçersiz ya da daha önce kullanılmış.',
    'This verification link has expired. Request a new one.':
        'Bu doğrulama bağlantısının süresi doldu. Yenisini isteyin.',
    "Enter your company's name": 'Firmanızın adını yazın',
    'This address is already taken': 'Bu adres alınmış',
    'This address is reserved': 'Bu adres ayrılmış; başka bir adres seçin',
    'Passkeys are not available at this address. Sign in with your password.':
        'Passkey bu adreste kullanılamıyor. Şifrenizle giriş yapın.',
    "The authenticator's answer could not be read. Try again.":
        'Cihazınızın passkey yanıtı okunamadı. Tekrar deneyin.',
    'This sign-in method is not available.': 'Bu giriş yöntemi kullanılamıyor.',
    'This sign-in attempt expired or was already used. Start again.':
        'Bu giriş denemesinin süresi doldu ya da daha önce kullanıldı. Baştan başlayın.',
    'The provider did not confirm the sign-in. Try again.':
        'Sağlayıcı girişi onaylamadı. Tekrar deneyin.',
    'Unknown sector.': 'Bilinmeyen sektör.',
    'Choose immediate, hourly or daily.':
        'Hemen, saatlik ya da günlük seçeneklerinden birini seçin.',
    'Write a message of at most %d characters':
        'En çok {1} karakterlik bir mesaj yazın',
    'The title is at most 200 characters':
        'Başlık en çok 200 karakter olabilir',
    // Contacts, groups and segments
    'The saved segment is no longer valid: ':
        'Kayıtlı segment artık geçerli değil: ',
    'Unknown contact field %q.': 'Bilinmeyen kişi alanı: “{1}”.',
    'definition is empty': 'Kural yok; en az bir kural ekleyin',
    'a group needs at least one rule': 'Kural grubunda en az bir kural olmalı',
    'must be a string': 'Bir değer yazın',
    'must be a whole number of days between 1 and 3650':
        '1 ile 3650 arasında bir gün sayısı yazın',
    'must be a date (2026-01-31) or RFC 3339 time': 'Bir tarih seçin',
    'Choose contacts either by ids or by filter.':
        'Kişileri ya tek tek ya da filtreyle seçin.',
    // Campaigns
    "Choose exactly one audience: a segment, a group, a tag, all contacts, a previous campaign's unreached customers or a list of contacts.":
        'Tek bir hedef kitle seçin: segment, grup, etiket, tüm kişiler, önceki bir kampanyada ulaşılamayanlar ya da bir kişi listesi.',
    'Window must be between 1 and 10000 (0 = automatic).':
        'Aynı anda yolda olan mesaj sayısı 1 ile 10000 arasında olmalı (0 = otomatik).',
    'This template has a %s header: add the %s (upload or https link).':
        'Şablonun başlığında {1} var: dosyayı yükleyin ya da https bağlantısını girin.',
    "This template's header is a %s, not a %s.":
        'Şablonun başlığı {1} türünde; {2} kullanılamaz.',
    'Templates with a %s header are not supported.':
        '{1} başlıklı şablonlar desteklenmiyor.',
    'Button %d needs the end of its web address.':
        '{1}. butonun web adresinin sonunu girin.',
    'At most 50 buttons can be mapped.': 'En çok 50 buton eşlenebilir.',
    'Button payloads are 1–256 characters.':
        'Buton değeri 1–256 karakter olmalı.',
    'Each button is positive, negative or neutral.':
        'Her buton olumlu, olumsuz ya da nötr olmalı.',
    'Each quick reply maps to positive, negative or neutral.':
        'Her hızlı yanıt olumlu, olumsuz ya da nötr olmalı.',
    'Choose the attribute.': 'Alanı seçin.',
    'Choose red, yellow or off.': 'Kırmızı, sarı ya da kapalı seçin.',
    // Templates
    'Category must be MARKETING, UTILITY or AUTHENTICATION.':
        'Kategori pazarlama, hizmet ya da kimlik doğrulama olmalı.',
    'Language code is required, e.g. en_US.':
        'Dil kodu zorunludur, örneğin tr ya da en_US.',
    'Connect a WhatsApp account first.': 'Önce bir WhatsApp hesabı bağlayın.',
    'This workspace has several WhatsApp accounts: choose one.':
        'Birden fazla WhatsApp hesabınız var: birini seçin.',
    'A template has at most one %s component.':
        'Bir şablonda en çok bir {1} bölümü olabilir.',
    'A template is either a carousel or a limited-time offer, not both.':
        'Bir şablon ya carousel ya da süreli teklif olabilir, ikisi birden olamaz.',
    'A limited-time offer needs a URL button (and optionally a copy code button).':
        'Süreli teklifte bir URL butonu olmalı (isterseniz bir de kod kopyalama butonu).',
    '{{%s}}: named variables use lowercase letters, digits and underscores, e.g. {{first_name}}.':
        '{{{1}}}: adlı değişkenlerde küçük harf (a–z), rakam ve alt çizgi kullanılır, örneğin {{first_name}}.',
    '{{%s}}: numbered templates use {{1}}, {{2}} …; switch the variable format to named for {{%s}}.':
        '{{{1}}}: numaralı şablonlarda değişkenler sırayla numaralanır; ad vermek için değişken biçimini “adlı” yapın.',
    'Give %d sample value(s), one per variable (got %d).':
        'Her değişken için bir örnek değer girin: {1} gerekli, {2} girildi.',
    "A limited-time offer's header is an image or a video.":
        'Süreli teklifin başlığı görsel ya da video olmalı.',
    'Location headers are for utility and marketing templates only.':
        'Konum başlığı yalnızca hizmet ve pazarlama şablonlarında kullanılır.',
    'Limited-time offer templates cannot have a footer.':
        'Süreli teklif şablonunda alt bilgi olamaz.',
    'Carousel templates have a message body and cards only, no footer.':
        'Carousel şablonunda yalnızca gövde metni ve kartlar olur, alt bilgi olmaz.',
    'In a carousel, buttons belong to the cards.':
        'Carousel şablonunda butonlar kartlara eklenir.',
    'A limited-time offer has a copy code button and a URL button only.':
        'Süreli teklifte yalnızca kod kopyalama ve URL butonu olabilir.',
    'A template has at most %d %s button(s).':
        'Bir şablonda en çok {1} adet {2} butonu olabilir.',
    'A limited-time offer needs exactly one URL button.':
        'Süreli teklifte tam olarak bir URL butonu olmalı.',
    'The call button stays active between 1440 minutes (1 day) and 43200 (30 days).':
        'Arama butonu 1440 dakika (1 gün) ile 43200 dakika (30 gün) arasında etkin kalabilir.',
    'One-time password buttons are for AUTHENTICATION templates only.':
        'Tek kullanımlık şifre butonu yalnızca kimlik doğrulama şablonlarında kullanılır.',
    'The offer needs its short text (e.g. "Expiring offer!").':
        'Teklifin kısa metnini yazın (örneğin “Son günler!”).',
    'The offer text is at most %d characters.':
        'Teklif metni en çok {1} karakter olabilir.',
    'A carousel has %d to %d cards.':
        'Carousel şablonunda {1} ile {2} arasında kart olmalı.',
    "A card's header is an image or a video.":
        'Kartın başlığı görsel ya da video olmalı.',
    'A card has 1 to %d buttons (or none).':
        'Bir kartta en çok {1} buton olabilir.',
    'Card buttons are quick reply, URL or phone number buttons.':
        'Kart butonları hızlı yanıt, URL ya da telefon numarası olabilir.',
    'An authentication template needs its one-time password button.':
        'Kimlik doğrulama şablonunda tek kullanımlık şifre butonu olmalı.',
    'The code expires after 1 to 90 minutes.':
        'Kodun geçerlilik süresi 1 ile 90 dakika arasında olmalı.',
    'The autofill label is at most %d characters.':
        'Otomatik doldurma etiketi en çok {1} karakter olabilir.',
    'Name 1 to %d Android apps (package name and signature hash).':
        '1 ile {1} arasında Android uygulaması girin (paket adı ve imza özeti).',
    "Zero-tap needs Meta's zero-tap terms to be accepted.":
        'Sıfır dokunuş için Meta’nın sıfır dokunuş koşullarını kabul edin.',
    'Template examples are JPEG, PNG or WebP images, MP4 videos or PDF documents.':
        'Şablon örnekleri JPEG, PNG ya da WebP görsel, MP4 video ya da PDF belge olabilir.',
    'Add the App ID to this WhatsApp account (Channels → Edit) to create media templates.':
        'Medyalı şablon oluşturmak için bu WhatsApp hesabına App ID’yi ekleyin (Kanallar → Düzenle).',
    'Meta rejected the file: ': 'Meta dosyayı reddetti: ',
    'The offer must end in the future (or end it now with status expired).':
        'Teklifin bitişi ileri bir tarih olmalı.',
    // Inbox and messages
    'Template is %s; only approved templates can be sent.':
        'Şablonun durumu: {1}. Yalnızca onaylı şablonlar gönderilebilir.',
    'The customer has not written to this number in the last 24 hours; only approved templates can be sent.':
        'Müşteri son 24 saatte bu numaraya yazmadı; yalnızca onaylı şablon gönderebilirsiniz.',
    'Recipient must be a phone number in international format, e.g. +905551112233.':
        'Alıcı, ülke koduyla yazılmış bir telefon numarası olmalı, örneğin +905551112233.',
    'Stickers cannot come from the library.':
        'Çıkartma kütüphaneden gönderilemez.',
    'The library file of this message was deleted.':
        'Bu mesajın kütüphane dosyası silinmiş.',
    '%q cannot be sent as WhatsApp %s: WhatsApp accepts %s.':
        '“{1}” WhatsApp’ta {2} olarak gönderilemez. WhatsApp’ın kabul ettikleri: {3}.',
    // WhatsApp accounts
    "Connecting through Messora's Meta app is not available.":
        'Messora’nın Meta uygulamasıyla bağlanma şu an kullanılamıyor.',
    "The code from Meta's popup is missing.":
        'Meta penceresinden kod gelmedi. Bağlantıyı baştan başlatın.',
    'Phone number ID must be numeric.':
        'Telefon numarası kimliği yalnızca rakamlardan oluşur.',
    'Business ID must be numeric.':
        'İşletme kimliği yalnızca rakamlardan oluşur.',
    'Turning the Tech Provider on needs the App ID, the App secret and the Embedded Signup configuration ID.':
        'Tech Provider’ı açmak için App ID, App secret ve Embedded Signup yapılandırma kimliği gerekir.',
    'This value looks too short (at least %d characters, no spaces).':
        'Bu değer çok kısa görünüyor (en az {1} karakter, boşluksuz).',
    'This value looks too short (at least 8 characters, no spaces).':
        'Bu değer çok kısa görünüyor (en az 8 karakter, boşluksuz).',
    // Webhooks
    'Credentials in the URL are not supported; verify requests with the signature instead.':
        'URL’de kullanıcı adı ve şifre kullanılamaz; istekleri imzayla doğrulayın.',
    'The URL must not contain a fragment (#…).':
        'URL’de # ile başlayan bölüm olamaz.',
    'The overlap must be between 0 and %d hours.':
        'Eski anahtarın geçerli kalacağı süre 0 ile {1} saat arasında olmalı.',
    'Unknown event type %q.': 'Bilinmeyen olay türü: “{1}”.',
    // AI
    'The API key looks wrong (8–500 characters, no spaces).':
        'API anahtarı hatalı görünüyor (8–500 karakter, boşluksuz).',
    'Name is required (at most 120 characters).':
        'Ad zorunludur (en çok 120 karakter).',
    'A price for this model pattern and date already exists; edit it instead.':
        'Bu model ve tarih için bir fiyat zaten var; onu düzenleyin.',
    'A price for this model pattern and date already exists.':
        'Bu model ve tarih için bir fiyat zaten var.',
    'The system prompt is limited to %d characters.':
        'Sistem promptu en çok {1} karakter olabilir.',
    'Model id is too long.': 'Model kimliği çok uzun.',
    'The confidence threshold is between 0 and 1.':
        'Güven eşiği 0 ile 1 arasında olmalı.',
    'Intents use lowercase letters, digits and underscores (at most 40).':
        'Niyetlerde küçük harf (a–z), rakam ve alt çizgi kullanılır (en çok 40 karakter).',
    'At most 50 critical intents.': 'En çok 50 niyet girilebilir.',
    '%q has an unknown type %q.': '“{1}” alanının türü bilinmiyor: “{2}”.',
    'The name field is text.': 'Ad alanı metin türünde olmalı.',
    'Options are limited to 100 characters.':
        'Seçenekler en çok 100 karakter olabilir.',
    '%q needs 1–50 options.': '“{1}” için 1–50 seçenek girin.',
    '%q is not a contact field or a custom attribute (attr:<key>).':
        '“{1}” bir kişi alanı ya da özel alan değil.',
    '%q is listed twice.': '“{1}” iki kez eklenmiş.',
    'Labels are limited to 120 characters.':
        'Etiketler en çok 120 karakter olabilir.',
    '%q looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); the AI may not ask for it.':
        '“{1}” özel nitelikli kişisel veri ya da gizli bilgi gibi görünüyor (sağlık, inanç, kimlik ya da kart numarası, şifre …); yapay zekâ bunu soramaz.',
    'At most 50 fields.': 'En çok 50 alan eklenebilir.',
    'Texts are limited to 1000 characters.':
        'Metinler en çok 1000 karakter olabilir.',
    'Write the AI disclosure in at least one language.':
        'Yapay zekâ bilgilendirmesini en az bir dilde yazın.',
    'Between 1 and 1000 AI replies per conversation and hour.':
        'Konuşma başına saatte 1 ile 1000 arasında yapay zekâ yanıtı.',
    'Between 2 and %d messages.': '2 ile {1} arasında mesaj.',
    "Messora's own keys cannot be DeepSeek keys.":
        'Messora’nın anahtarları DeepSeek anahtarı olamaz.',
    'Choose active members who can open the AI settings.':
        'Yapay zekâ ayarlarını açabilen etkin üyeleri seçin.',
    'Messora AI answers; a provider cannot be chosen.':
        'Messora AI yanıt verir; sağlayıcı seçilemez.',
    'Messora AI answers; a model cannot be chosen.':
        'Messora AI yanıt verir; model seçilemez.',
    'A DeepSeek key cannot serve Messora AI; choose another key.':
        'DeepSeek anahtarı Messora AI için kullanılamaz; başka bir anahtar seçin.',
    'Choose the default model of the provider.':
        'Sağlayıcının varsayılan modelini seçin.',
    'Choose the provider of the default model.':
        'Varsayılan modelin sağlayıcısını seçin.',
    "Choose the assistant's model.": 'Asistanın modelini seçin.',
    "Choose the provider of the assistant's model.":
        'Asistan modelinin sağlayıcısını seçin.',
    'This number already has an AI profile.':
        'Bu numaranın zaten bir yapay zekâ profili var.',
    'Use a model id, or a prefix ending in * (letters, digits and . _ : / @ -).':
        'Bir model kimliği ya da * ile biten bir önek yazın (harf, rakam ve . _ : / @ -).',
    'Currency must be a three-letter ISO code.':
        'Para birimi üç harfli ISO kodu olmalı, örneğin USD.',
    'Effective date is required.': 'Geçerlilik başlangıcı zorunludur.',
    'End date must be after the start date.':
        'Bitiş tarihi başlangıçtan sonra olmalı.',
    'AI is turned off for the company: turn it on in Settings → AI, or remove the AI steps.':
        'Yapay zekâ firma genelinde kapalı: Ayarlar → Yapay zekâ’dan açın ya da yapay zekâ adımlarını kaldırın.',
    'AI is not available on this server.':
        'Yapay zekâ bu sunucuda kullanılamıyor.',
    'Enter a decimal number above 0, e.g. 0.001.':
        '0’dan büyük bir ondalık sayı girin, örneğin 0.001.',
    'Use 0 or more': '0 ya da daha büyük bir sayı girin',
    'Use a share above 0 and at most 1':
        '0’dan büyük, en çok 1 olan bir oran girin',
    // Billing
    'Choose one of the AI credit packs.':
        'AI kredi paketlerinden birini seçin.',
    'The account credit cannot go below zero.':
        'Hesap alacağı sıfırın altına düşemez.',
    'Choose monthly or yearly.': 'Aylık ya da yıllık seçin.',
    'Choose company or individual.': 'Firma ya da şahıs seçin.',
    'This plan has no contact tiers.': 'Bu planın kişi kademeleri yok.',
    "Choose one of the plan's contact tiers.":
        'Planın kişi kademelerinden birini seçin.',
    'Only incoming transfers (an amount above 0) are recorded.':
        'Yalnızca gelen havaleler kaydedilir (tutar 0’dan büyük olmalı).',
    'This is not a valid payment reference (check the characters).':
        'Geçerli bir ödeme referansı değil; karakterleri kontrol edin.',
    'This is not an IBAN.': 'Geçerli bir IBAN değil.',
    'Unknown proforma.': 'Proforma bulunamadı.',
    'Unknown company.': 'Firma bulunamadı.',
    'Choose the proforma (or the company) the transfer belongs to.':
        'Havalenin ait olduğu proformayı (ya da firmayı) seçin.',
    'The file must be UTF-8 encoded.':
        'Dosya UTF-8 kodlamasıyla kaydedilmiş olmalı.',
    'The file has no header row.': 'Dosyada başlık satırı yok.',
    'The header needs the columns date, amount and description (and optionally sender, sender_iban).':
        'Başlıkta date, amount ve description sütunları olmalı (isteğe bağlı: sender, sender_iban).',
    'Enter an IP address or a CIDR range, e.g. 193.192.0.0/24.':
        'Bir IP adresi ya da CIDR aralığı girin, örneğin 193.192.0.0/24.',
    'Turning card payments on needs the merchant id, key and salt.':
        'Kartla ödemeyi açmak için mağaza numarası, anahtar ve tuz gerekir.',
    'The end must be after the start.': 'Bitiş başlangıçtan sonra olmalı.',
    'Enter the amount (negative to take away).':
        'Tutarı girin (düşmek için eksi yazın).',
    'Enter the percentage.': 'Yüzdeyi girin.',
    'A percentage between 0.01 and 100.':
        '0,01 ile 100 arasında bir yüzde girin.',
    'How many billing periods (1–120)?': 'Kaç fatura dönemi (1–120)?',
    'How many AI credits?': 'Kaç AI kredisi?',
    'How many days?': 'Kaç gün?',
    'How many months?': 'Kaç ay?',
    'Between 1 and %d days.': '1 ile {1} gün arasında olmalı.',
    'Choose a plan feature.': 'Bir plan özelliği seçin.',
    'Choose the kind of code.': 'Kodun türünü seçin.',
    '3–40 letters, digits, - or _, starting with a letter or digit.':
        '3–40 karakter: harf, rakam, - ya da _; harf ya da rakamla başlamalı.',
    'The code has %d redemptions already.': 'Kod zaten {1} kez kullanıldı.',
    '2–12 letters or digits.': '2–12 harf ya da rakam.',
    'Name the batch (2–120 characters).':
        'Partiye bir ad verin (2–120 karakter).',
    'Between 1 and 10,000 codes.': '1 ile 10.000 kod arasında olmalı.',
    'Say why (3–500 characters).': 'Gerekçeyi yazın (3–500 karakter).',
    'Say why the credits are granted (3–500 characters).':
        'Kredinin neden verildiğini yazın (3–500 karakter).',
    'The expiry must be in the future.': 'Bitiş ileri bir tarih olmalı.',
    'Enter the official invoice number.': 'Resmî fatura numarasını girin.',
    'The PDF is larger than 5 MB.': 'PDF 5 MB’tan büyük.',
    'This is not a PDF file.': 'Bu dosya PDF değil.',
    'Enter the USD → TL rate, e.g. 42.18.':
        'USD → TL kurunu girin, örneğin 42.18.',
    'Choose a discount code (percent or fixed), not a bonus code.':
        'Bonus kodu değil, bir indirim kodu seçin (yüzde ya da sabit tutar).',
    'A tier needs 1 to 1000 paying referrals':
        'Bir kademe için 1 ile 1000 arasında ödeme yapan davet gerekir',
    'Two tiers for %d referrals': '{1} davet için iki kademe var',
    'Tier %d: %s': '{1}. kademe: {2}',
    'At most 20 tiers': 'En çok 20 kademe',
    'Between 0 and 90 days': '0 ile 90 gün arasında olmalı',
    'Between 1 and 90 days': '1 ile 90 gün arasında olmalı',
    'Between 1 and 30 days': '1 ile 30 gün arasında olmalı',
    'Between 1 and 365 days': '1 ile 365 gün arasında olmalı',
    'Between 1 and 1000': '1 ile 1000 arasında olmalı',
    // Platform administration
    'Name the plan in Turkish and English':
        'Plana Türkçe ve İngilizce ad verin',
    'Unknown feature: ': 'Bilinmeyen özellik: ',
    'Unknown feature or value: ': 'Bilinmeyen özellik ya da değer: ',
    'Unknown limit: ': 'Bilinmeyen limit: ',
    'A limit is a whole number ≥ 0 (0 = no limit): ':
        'Limit 0 ya da daha büyük bir tam sayı olmalı (0 = sınırsız): ',
    'Unknown plan': 'Plan bulunamadı',
    'This plan is switched off; switch it on first':
        'Bu plan kapalı; önce açın',
    "Enter the company's name": 'Firmanın adını yazın',
    'Say why the company is suspended':
        'Firmanın neden askıya alındığını yazın',
    'Enter a domain name such as panel.example.com':
        'Bir alan adı yazın, örneğin panel.ornek.com',
    "Addresses under the platform domain are the companies' own sub-domains":
        'Platform alan adının altındaki adresler firmaların kendi alt alan adlarıdır',
    "Say why you open the company's panel":
        'Firmanın panelini neden açtığınızı yazın',
    'The start date is after the end date': 'Başlangıç tarihi bitişten sonra',
    'Choose a range of at most two years': 'En çok iki yıllık bir aralık seçin',
    'This access token looks wrong (at least 20 characters, no spaces).':
        'Erişim token’ı hatalı görünüyor (en az 20 karakter, boşluksuz).',
    'Use a mailto: address or an https:// URL.':
        'Bir mailto: adresi ya da https:// bağlantısı yazın.',
    'The client ID has no spaces.': 'Client ID’de boşluk olamaz.',
    'A client ID has no spaces.': 'İstemci kimliğinde boşluk olamaz.',
    'This secret looks too short (at least 8 characters, no spaces).':
        'Client secret çok kısa görünüyor (en az 8 karakter, boşluksuz).',
    'This is not an Apple private key. Paste the whole content of the .p8 file.':
        'Bu bir Apple özel anahtarı değil. .p8 dosyasının tüm içeriğini yapıştırın.',
    'The team ID has 10 letters and digits.':
        'Team ID 10 harf ve rakamdan oluşur.',
    'The key ID has 10 letters and digits.':
        'Key ID 10 harf ve rakamdan oluşur.',
    'The bundle ID looks like com.example.app.':
        'Bundle ID com.example.app biçiminde olur.',
    'Turning Apple on needs the Services ID, team ID, key ID and private key.':
        'Apple’ı açmak için Services ID, Team ID, Key ID ve özel anahtar gerekir.',
    'Save the Services ID, team ID, key ID and private key first.':
        'Önce Services ID, Team ID, Key ID ve özel anahtarı kaydedin.',
    'Turning a provider on needs its client ID and client secret.':
        'Bir giriş yöntemini açmak için client ID ve client secret gerekir.',
    'Not a valid e-mail address': 'Geçerli bir e-posta adresi değil',
    'Not an e-mail address: ': 'E-posta adresi değil: ',
    'Listed twice': 'İki kez yazılmış',
    'Between 1 and 1440 minutes': '1 ile 1440 dakika arasında olmalı',
    'Use an http(s) address':
        'http:// ya da https:// ile başlayan bir adres yazın',
    'Use a host name such as app.example.com':
        'Bir alan adı yazın, örneğin app.ornek.com',
    'Must be after starts_at': 'Bitiş başlangıçtan sonra olmalı',
    'Use a–z, 0–9 and _ (starting with a letter)':
        'a–z, 0–9 ve _ kullanın (harfle başlamalı)',
    'Category keys must be unique': 'Her kategorinin anahtarı farklı olmalı',
    'The Turkish and the English label are required':
        'Türkçe ve İngilizce ad gereklidir',
    'Between 1 and 8760 hours': '1 ile 8760 saat arasında olmalı',
    'The resolution target cannot be shorter than the first response target':
        'Çözüm hedefi ilk yanıt hedefinden kısa olamaz',
    'The alert must come before the resolution target':
        'Uyarı, çözüm hedefinden önce gelmeli',
    'At least one category must be active': 'En az bir kategori etkin olmalı',
    'Files of 100 KB to 25 MB, 1 to 10 per message':
        'Dosya başına 100 KB–25 MB, mesaj başına 1–10 dosya',
    'Not an allowed media type: ': 'İzin verilmeyen medya türü: ',
    'Allow at least one type': 'En az bir dosya türüne izin verin',
    'Between 1 MB and 40 MB': '1 MB ile 40 MB arasında olmalı',
    'Letters, digits and . _ + - before the @':
        '@ işaretinden önce harf, rakam ve . _ + - kullanılabilir',
    'Each address once': 'Her adres bir kez yazılabilir',
    'Not an active platform admin': 'Etkin bir platform yöneticisi değil',
    'A ticket cannot be merged into itself':
        'Bir talep kendisiyle birleştirilemez',
    'Ticket not found': 'Talep bulunamadı',
    'Only tickets of the same company can be merged':
        'Yalnızca aynı firmanın talepleri birleştirilebilir',
    'This ticket has no company': 'Bu talebin bir firması yok',
    'The test e-mail could not be sent: ': 'Test e-postası gönderilemedi: ',
    'Choose USD or TRY.': 'USD ya da TRY seçin.',
    'Say why the region changes.': 'Bölgenin neden değiştiğini yazın.',
    'Choose a country.': 'Bir ülke seçin.',
    'A tax number has 4 to 20 letters and digits; leave it empty when you have none.':
        'Vergi numarası 4–20 harf ve rakamdan oluşur; yoksa boş bırakın.',
    'This is not a VAT number of the chosen country; leave it empty when you have none.':
        'Bu numara, seçilen ülkenin KDV numarası biçimine uymuyor; numaranız yoksa boş bırakın.',
    'At most %s can be refunded.': 'En çok {1} iade edilebilir.',
    'Enter an amount.': 'Bir tutar girin.',
    'Enter a dollar amount above zero.':
        'Sıfırdan büyük bir dolar tutarı girin.',
    'Enter a dollar amount above zero, or leave it empty.':
        'Sıfırdan büyük bir dolar tutarı girin ya da boş bırakın.',
    'Enter an amount other than zero.': 'Sıfırdan farklı bir tutar girin.',
    'Enter the amount in dollars.': 'Tutarı dolar olarak girin.',
    'Enter a price in dollars, e.g. 29 or 29.50':
        'Dolar olarak bir fiyat girin, örneğin 29 ya da 29.50',
    'Enter a percentage between 0 and 100, e.g. 20.':
        '0 ile 100 arasında bir yüzde girin, örneğin 20.',
    'Name the tax as it is printed on documents, e.g. KDV or VAT.':
        'Verginin belgelerde yazacak adını girin, örneğin KDV ya da VAT.',
    'The last day is before the first one.': 'Son gün, ilk günden önce olamaz.',
    'Enter the lira per dollar, e.g. 42.38.':
        '1 doların kaç TL olduğunu girin, örneğin 42.38.',
    'Enter the lira per dollar of a dollar invoice, e.g. 42.38.':
        'Dolar faturası için 1 doların kaç TL olduğunu girin, örneğin 42.38.',
    'The credit is less than a cent at this rate.':
        'Bu kurla alacak bir sentin altında kalıyor.',
    "A member's role is lead or member.":
        'Üyenin rolü lead ya da member olmalıdır.',
    'Choose the manager or agent role (owners and admins never need approval).':
        'Yönetici ya da temsilci rolünü seçin (sahipler ve yöneticiler hiç onay gerektirmez).',
    'Each member is listed once.': 'Her üye bir kez listelenir.',
    'Every member must be an active member of the workspace.':
        'Her üye çalışma alanının etkin bir üyesi olmalıdır.',
    'Name either a member or a role.': 'Ya bir üye ya da bir rol belirtin.',
    'No such member in this workspace.':
        'Bu çalışma alanında böyle bir üye yok.',
    'The AI reply choice is on or off.':
        'AI yanıt seçimi on ya da off olmalıdır.',
    'The AI threshold is between 0 and 1.':
        'AI eşiği 0 ile 1 arasında olmalıdır.',
    'The assignment mode is pool, round_robin or least_busy.':
        'Atama yöntemi pool, round_robin ya da least_busy olmalıdır.',
    'The business hours are a JSON object of at most 8 KB.':
        "Çalışma saatleri en fazla 8 KB'lık bir JSON nesnesidir.",
    'The code is 2 to 32 lowercase letters, digits, _ or -, starting with a letter or digit.':
        'Kod, harf ya da rakamla başlayan 2–32 küçük harf, rakam, _ ya da - karakterinden oluşur.',
    'The description is at most 500 characters.':
        'Açıklama en fazla 500 karakter olabilir.',
    'The member cap is at least 1.': 'Üye sınırı en az 1 olmalıdır.',
    'The name is 1 to 80 characters.': 'Ad 1–80 karakter olmalıdır.',
    'The reason is at most 1000 characters.':
        'Gerekçe en fazla 1000 karakter olabilir.',
    'The reopen rule is window, same or reroute.':
        'Yeniden açılma kuralı window, same ya da reroute olmalıdır.',
    'The reopen window is 1 to 365 days.':
        'Yeniden açılma süresi 1–365 gündür.',
    'The status is active or archived.':
        'Durum active ya da archived olmalıdır.',
    'Transfer visibility is nobody, transferrer or old_department.':
        'Aktarım görünürlüğü nobody, transferrer ya da old_department olmalıdır.',
    'Unknown AI profile.': 'Bilinmeyen AI profili.',
    'Unknown action type.': 'Bilinmeyen işlem türü.',
    'The routing methods are number, tag, ai and external.':
        "Yönlendirme yöntemleri number, tag, ai ve external'dır.",
    'Each routing method is listed once.':
        'Her yönlendirme yöntemi bir kez listelenir.',
    'Each number is listed once.': 'Her numara bir kez listelenir.',
    'Each tag is listed once.': 'Her etiket bir kez listelenir.',
    'Rules can name active departments only.':
        'Kurallar yalnızca etkin departmanları gösterebilir.',
    'A rule names an unknown number or tag.':
        'Bir kural bilinmeyen bir numarayı ya da etiketi gösteriyor.',
    'Replies go to a department only while Departments mode runs.':
        'Yanıtlar yalnızca Departman modu açıkken bir departmana gider.',
    'The reply window is 1 to 720 hours.': 'Yanıt süresi 1–720 saattir.',
    'The default department must be an active department.':
        'Varsayılan departman etkin bir departman olmalıdır.',
    'Group by purpose, campaign, department or day.':
        'Amaca, kampanyaya, departmana veya güne göre gruplayın.',
    'Unknown purpose.': 'Bilinmeyen amaç.',
    'A department AI profile needs AI access.':
        'Departman AI profili için yapay zekâ erişimi gerekir.',
    'Your system needs a public HTTPS address.':
        'Sisteminiz için herkese açık bir HTTPS adresi gerekir.',
    'The mode is direct or webhook.': 'Mod direct ya da webhook olabilir.',
    'The timeout is 500 to 5000 ms.': "Zaman aşımı 500–5000 ms'dir.",
    'The waiting time is 10 to 300 seconds.':
        'Bekleme süresi 10–300 saniyedir.',
    'The limit is 1 to 100.': "Sınır 1–100'dür.",
    'The answer names no active department.':
        'Yanıt etkin bir departman göstermiyor.',
    'The sample message is 1 to 1000 characters.':
        'Örnek mesaj 1–1000 karakterdir.',
    'Enter the address and create the secret first.':
        'Önce adresi girin ve anahtarı oluşturun.',
    'A transfer note has at most 2000 characters.':
        'Aktarma notu en fazla 2000 karakterdir.',
    'Choose an active department.': 'Etkin bir departman seçin.',
    'The department is archived.': 'Departman arşivlenmiş.',
    'The conversation is already in this department.':
        'Konuşma zaten bu departmanda.',
    'The assignee is not a member of the department.':
        'Atanan kişi departmanın üyesi değil.',
    'The status is available, busy, break or offline.':
        'Durum available, busy, break ya da offline olur.',
    'The return time is in the future.': 'Dönüş zamanı ileride olmalı.',
    'The range is up to 93 days and ends after it starts.':
        'Aralık en fazla 93 gündür ve başladıktan sonra biter.',
    "This template is not opened to the conversation's department.":
        'Bu şablon konuşmanın departmanına açık değil.',
    'At most 100 departments.': 'En fazla 100 departman.',
    'Choose active departments.': 'Etkin departmanlar seçin.',
    'A department note needs a conversation in a department.':
        'Departman notu için konuşmanın bir departmanda olması gerekir.',
    'Choose an active member of the workspace.':
        'Çalışma alanının etkin bir üyesini seçin.',
    'A subject has 1 to 200 characters.':
        'Konu 1 ile 200 karakter arasında olmalı.',
    'Choose low, normal, high or urgent.':
        'Düşük, normal, yüksek ya da acil seçin.',
    'Choose a contact of the workspace.': 'Çalışma alanından bir kişi seçin.',
    "Choose a conversation of the ticket's contact.":
        'Talebin kişisine ait bir konuşma seçin.',
    'Choose open, waiting_customer, waiting_internal, resolved or closed.':
        'Açık, müşteri bekleniyor, ekip bekleniyor, çözüldü ya da kapalı seçin.',
    'A closed ticket can only be opened again.':
        'Kapalı bir talep yalnızca yeniden açılabilir.',
    'Link 1 to 100 messages.': '1 ile 100 arasında mesaj bağlayın.',
    "Only messages of the ticket's contact can be linked.":
        'Yalnızca talebin kişisine ait mesajlar bağlanabilir.',
    'Use me, unassigned or a user ID.':
        'me, unassigned ya da bir kullanıcı kimliği kullanın.',
    'Choose a phone number of the workspace.':
        'Çalışma alanının bir telefon numarasını seçin.',
    'A ticket without a conversation needs the number to write from.':
        'Konuşması olmayan bir talep için yazılacak numara gerekir.',
    'A department note needs a ticket in a department.':
        'Departman notu için talebin bir departmanda olması gerekir.',
    'At most 5 targets: one per ticket priority and one without.':
        'En fazla 5 hedef: her talep önceliği için bir ve önceliksiz bir tane.',
    'The priority is low, normal, high or urgent.':
        'Öncelik low, normal, high ya da urgent olur.',
    'Each ticket priority has at most one target row.':
        'Her talep önceliğinin en fazla bir hedef satırı olur.',
    'A target is 1 to 525600 minutes.':
        'Bir hedef 1 ile 525600 dakika arasındadır.',
    'The warning comes 0 to 10080 minutes before the target.':
        'Uyarı hedeften 0 ile 10080 dakika önce gelir.',
    'The range ends after it starts and spans at most 93 days.':
        'Aralık başladıktan sonra biter ve en fazla 93 gün sürer.',
    'Choose another, active department.': 'Başka, etkin bir departman seçin.',
    'Business hours name days mon to sun, each with at most 3 HH:MM spans that end after they start and do not overlap.':
        'Çalışma saatleri mon–sun günlerini adlandırır; her gün en fazla 3 SS:DD aralığı olur, her aralık başladıktan sonra biter ve aralıklar çakışmaz.',
};

/**
 * Turkish for the API's validation messages. Validation errors share one
 * code (VALIDATION_ERROR) and say what is wrong in English only, so they
 * are translated by their text. %d, %s and %q are the API's own
 * placeholders; a key that ends with ": " also matches what follows it.
 * A message that is not listed here is shown as the API wrote it;
 * validation.test.ts fails when a listed one no longer exists in the API.
 */
export const validationMessages: Record<string, string> = {
    // Names, texts and other common fields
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
    'This sign-up link expired. Start again with GitHub or Google.':
        'Bu kayıt bağlantısının süresi doldu. GitHub ya da Google ile yeniden başlayın.',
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
    'Phone number must be in international format, e.g. +905551112233.':
        'Telefon numarası uluslararası biçimde olmalı, örn. +905551112233.',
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
    'Enter the top-up amount.': 'Yüklenecek tutarı girin.',
    'The minimum top-up is %s TL (VAT excluded).':
        'En az {1} TL yüklenebilir (KDV hariç).',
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
};

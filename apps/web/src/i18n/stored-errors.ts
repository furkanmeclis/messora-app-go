import { apiTexts } from './api-texts.ts';
import { byText } from './by-text.ts';
import { locales, type Locale } from './config.ts';

/**
 * Problems the API stores with an account or a campaign (last_error, token
 * warnings): English there, shown in the panel's language.
 */
export const storedErrors: Record<string, string> = {
    'The access token has expired. Replace the access token under Channels (a System User token never expires).':
        'Erişim token’ının süresi doldu. Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).',
    "The access token was invalidated (password change, logout, or the app's access was removed). Replace the access token under Channels (a System User token never expires).":
        'Erişim token’ı geçersiz kılındı (şifre değişikliği, oturum kapatma ya da uygulama erişiminin kaldırılması). Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).',
    'Meta rejected the access token. Replace the access token under Channels (a System User token never expires).':
        'Meta erişim token’ını reddetti. Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).',
    'The access token lacks a permission (whatsapp_business_messaging and whatsapp_business_management are required, with access to this WhatsApp Business Account).':
        'Erişim token’ının bir izni eksik (bu WhatsApp Business hesabına erişimle birlikte whatsapp_business_messaging ve whatsapp_business_management gerekir).',
    'Meta has restricted this WhatsApp Business Account; check Business Manager.':
        'Meta bu WhatsApp Business hesabını kısıtladı; Business Manager’ı kontrol edin.',
    'The phone number is not registered for the Cloud API; register it under Channels.':
        'Telefon numarası Cloud API’ye kayıtlı değil; WhatsApp numaralarından kaydedin.',
    'The access token of %q expires on %s; afterwards nothing can be sent. Replace it with a System User token under Channels.':
        '“{1}” hesabının erişim token’ının süresi {2} tarihinde doluyor; sonrasında hiçbir şey gönderilemez. Yerine bir System User token’ı girin.',
    'The access token lacks the permission %s.':
        'Erişim token’ında şu izin eksik: {1}.',
    'The access token has no access to WhatsApp Business Account %s; assign the account to the System User in Business Settings.':
        'Erişim token’ının {1} WhatsApp Business hesabına erişimi yok; hesabı Business Settings’te System User’a atayın.',
    'Meta says this access token is not valid%s. Create a System User token in Business Settings (it never expires).':
        'Meta bu erişim token’ının geçerli olmadığını söylüyor{1}. Business Settings’te bir System User token’ı oluşturun (süresi dolmaz).',
    "Disconnected from Messora's Meta app. Connect it again with Meta, or with your own app.":
        'Messora’nın Meta uygulamasından ayrıldı. Meta ile yeniden ya da kendi uygulamanızla bağlayın.',
    'This token expires on %s. A System User token (Business Settings → System users → Generate token) never expires; replace it before then.':
        'Bu token’ın süresi {1} tarihinde doluyor. System User token’ının (Business Settings → System users → Generate token) süresi dolmaz; o tarihten önce değiştirin.',
    "Meta did not report this token's expiry, so Messora cannot warn before it stops working. Use a System User token, or add the App ID and App secret.":
        'Meta bu token’ın bitiş tarihini bildirmedi; Messora çalışmayı bırakmadan önce uyaramaz. System User token’ı kullanın ya da App ID ve App secret ekleyin.',
    'The uploaded file is missing.':
        'Yüklenen dosya bulunamadı. Dosyayı yeniden yükleyin.',
    'Could not read the file header.':
        'Dosyanın başlık satırı okunamadı. İlk satırda sütun adları olduğunu kontrol edip yeniden yükleyin.',
    'The file is not valid CSV near line %d.':
        'Dosya {1}. satır civarında geçerli bir CSV değil. Satırı düzeltip yeniden yükleyin.',
    "The plan's contact limit is reached: %d rows that would add new contacts were not imported (see the error report). Deleted contacts still count until the billing period ends; choose a larger contact tier to import more.":
        'Planınızın kişi sınırına ulaşıldı: yeni kişi ekleyecek {1} satır aktarılmadı (hata raporuna bakın). Silinen kişiler fatura dönemi bitene kadar sayılır; daha fazlası için daha büyük bir kişi kademesi seçin.',
    '%d delivery attempts in a row failed since %s.':
        '{2} tarihinden beri üst üste {1} teslimat denemesi başarısız oldu.',
    'The receiver answered 410 Gone.':
        'Alıcı 410 Gone yanıtı verdi (adres artık yok).',
    'The audience could not be resolved: ': 'Hedef kitle belirlenemedi: ',
};

const byLocale = Object.fromEntries(
    locales.map((l) => [
        l,
        byText(l === 'tr' ? storedErrors : (apiTexts[l]?.stored ?? {})),
    ]),
) as Record<Locale, (text: string) => string>;

export function storedError(locale: Locale, text: string): string {
    return locale === 'en' ? text : byLocale[locale](text);
}

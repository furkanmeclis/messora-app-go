import { apiTexts } from './api-texts.ts';
import { byText } from './by-text.ts';
import { locales, type Locale } from './config.ts';
import { validationMessages as english } from './messages/en/validation.ts';
import { isMetaProblem, metaLine, metaProblem } from './meta-texts.gen.ts';

/**
 * Problems the API stores (an import, a campaign, a webhook endpoint):
 * English there, shown in the panel's language. What Meta says about a
 * WhatsApp account is in meta-texts.gen.ts, shared with the mobile app.
 */
export const storedErrors: Record<string, string> = {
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
        byText(
            l === 'en'
                ? english
                : l === 'tr'
                  ? storedErrors
                  : (apiTexts[l]?.stored ?? {}),
        ),
    ]),
) as Record<Locale, (text: string) => string>;

export function storedError(locale: Locale, text: string): string {
    if (isMetaProblem(text)) return metaLine(metaProblem(locale, text));
    return byLocale[locale](text);
}

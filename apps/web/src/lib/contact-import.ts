import { fold } from '../i18n/text.ts';

/** What a column of an imported file can become. */
export const IMPORT_TARGETS = [
    'skip',
    'phone',
    'name',
    'email',
    'consent',
    'tags',
    'attr',
    'var1',
    'var2',
    'var3',
    'var4',
    'var5',
] as const;
export type ImportTarget = (typeof IMPORT_TARGETS)[number];

// Read in this order: "Müşteri e-posta izni" is about consent, not e-mail,
// and "Müşteri telefonu" is a phone number, not a name.
const HEADERS: [ImportTarget, RegExp][] = [
    [
        'consent',
        /consent|optin|izin|izn|onay|einwilligung|zustimmung|consentement|consenso|consentimiento|newsletter|iys/,
    ],
    ['email', /mail|eposta|correo/],
    [
        'phone',
        /phone|telefon|telefono|mobile|mobil|handy|msisdn|gsm|whatsapp|movil|cellulare|portable|^(cep|tel|telno|number|numara|nummer|numero|rufnummer)/,
    ],
    [
        'tags',
        /^(tags?|etiket(ler)?i?|labels?|etiquetas?|etichett[ae]|etiquettes?)$/,
    ],
    [
        'name',
        /^(musteri|kisi|customer|client|contact|kunden?|contatto|cliente?|contacto)?(full|first)?(name|names|ad|adi|adsoyad|adisoyadi|isim|ismi|isimsoyisim|nom|nome|nombre|vorname)$|^(musteri|kisi|customer|client|contact|kunde|contatto|cliente|contacto)$|^(nomeecognome|nometprenom|nombreyapellidos?|nombrecompleto|nomecompleto|vorundnachname)$/,
    ],
];

/** The target a column header suggests ("Müşteri Adı" → name). */
export function guessTarget(header: string): ImportTarget {
    const h = fold(header).replace(/[^a-z0-9]+/g, '');
    const v = /^(?:var|degisken|variable)([1-5])$/.exec(h);
    if (v) return `var${v[1]}` as ImportTarget;
    return HEADERS.find(([, re]) => re.test(h))?.[0] ?? 'skip';
}

export type ImportReason =
    | 'phoneMissing'
    | 'phoneInvalid'
    | 'emailInvalid'
    | 'consentInvalid'
    | 'tooLong'
    | 'encoding'
    | 'limit'
    | 'other';

const REASONS: [RegExp, ImportReason][] = [
    [/^phone number is missing/, 'phoneMissing'],
    [/^phone number/, 'phoneInvalid'],
    [/^e-mail/, 'emailInvalid'],
    [/^marketing consent/, 'consentInvalid'],
    [/longer than/, 'tooLong'],
    [/UTF-8/, 'encoding'],
    [/contact limit/, 'limit'],
];

export type FailedRow = { line: string; reason: ImportReason; row: string };

/** The first rows of the API's report of failed rows (line, reason, row). */
export function failedRows(csv: string, max: number): FailedRow[] {
    const out: FailedRow[] = [];
    let cells: string[] = [];
    let cell = '';
    let quoted = false;
    let first = true;
    for (let i = 0; i < csv.length && out.length < max; i++) {
        const c = csv[i]!;
        if (quoted) {
            if (c !== '"') cell += c;
            else if (csv[i + 1] === '"') cell += csv[++i];
            else quoted = false;
        } else if (c === '"') quoted = true;
        else if (c === ',') {
            cells.push(cell);
            cell = '';
        } else if (c === '\n') {
            cells.push(cell);
            const [line = '', reason = '', row = ''] = cells;
            if (!first) {
                out.push({
                    line,
                    reason:
                        REASONS.find(([re]) => re.test(reason))?.[1] ?? 'other',
                    row,
                });
            }
            first = false;
            cells = [];
            cell = '';
        } else if (c !== '\r') cell += c;
    }
    return out;
}

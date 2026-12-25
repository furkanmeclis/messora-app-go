import { fold } from '../../../../i18n/text.ts';

/** What the columns of an uploaded file mean, as far as their names tell. */

export const TARGETS = [
    'skip',
    'phone',
    'name',
    'email',
    'consent',
    'var1',
    'var2',
    'var3',
    'var4',
    'var5',
    'tags',
    'attr',
] as const;
export type Target = (typeof TARGETS)[number];
export type ColumnChoice = { target: Target; attr: string };

/** Compared without case, accents, blanks and punctuation. */
const plain = (s: string) => fold(s).replace(/[^a-z0-9:]+/g, '');

// Read in this order: "Müşteri e-posta izni" is about consent, not e-mail,
// and "Müşteri telefonu" is a phone number, not a name.
const NAMES: [Target, RegExp][] = [
    [
        'consent',
        /consent|optin|izin|izn|onay|einwilligung|zustimmung|consenso|consentimiento|newsletter|iys/,
    ],
    ['email', /mail|eposta|correo|courriel/],
    [
        'phone',
        /phone|telefon|mobil|handy|msisdn|gsm|whatsapp|movil|celular|cellulare|portable|^(cep|tel|ceptel|number|numara|nummer|numero|rufnummer)(no|numarasi)?$/,
    ],
    [
        'tags',
        /^(tags?|etiket(ler)?i?|labels?|etiquetas?|etichett[ae]|etiquettes?)$/,
    ],
    [
        'name',
        /^(musteri|kisi|customer|client|contact|kunden?|contatto|cliente?|contacto)?(full|first)?(name|names|ad|adi|adsoyad|adisoyadi|isim|ismi|isimsoyisim|nom|nome|nombre|vorname)$|^(musteri|kisi|customer|client|contact|kunde|contatto|cliente|contacto)$|^(nomcomplet|nomeecognome|nometprenom|nombreyapellidos?|nombrecompleto|nomecompleto|vorundnachname)$/,
    ],
];
/** A consent that is not for marketing: kept as a field of its own. */
const OTHER_CONSENT = /hizmet|service|servizio|servicio/;

/**
 * The columns an export has beside those a file can bring in, in every
 * language of the panel, and the names older exports used. They are left out
 * when such a file is imported again.
 */
const LEFT_OUT = new Set(
    [
        'profile_name|opted_out|created_at|wa_user_id|wa_username|marketing_consent|service_consent',
        'Profil adı|Tüm mesajlardan çıktı|Eklenme tarihi|WhatsApp kimliği|WhatsApp kullanıcı adı|Pazarlama izni|Hizmet izni',
        'Profile name|Opted out of all messages|Added on|WhatsApp ID|WhatsApp username|Marketing consent|Service consent',
        'Profilname|Von allen Nachrichten abgemeldet|Hinzugefügt am|WhatsApp-ID|WhatsApp-Benutzername|Marketing-Einwilligung|Service-Einwilligung',
        'Nom du profil|Désinscrit de tous les messages|Ajouté le|Identifiant WhatsApp|Nom d’utilisateur WhatsApp|Consentement marketing|Consentement service',
        'Nome del profilo|Disiscritto da tutti i messaggi|Aggiunto il|ID WhatsApp|Nome utente WhatsApp|Consenso marketing|Consenso servizio',
        'Nombre del perfil|Dado de baja de todos los mensajes|Añadido el|ID de WhatsApp|Usuario de WhatsApp|Consentimiento de marketing|Consentimiento de servicio',
        // Older exports.
        'Abonelikten çıktı|Opted out|Abgemeldet|Désinscrit|Disiscritto|Dado de baja',
    ].flatMap((l) => l.split('|').map(plain)),
);
/** Export columns whose names a file of the user's own may well have. */
const EXPORT_ONLY = new Set(
    'Kaynak|Gruplar|Source|Groups|Quelle|Gruppen|Groupes|Origine|Gruppi|Origen|Grupos'
        .split('|')
        .map(plain),
);
const REPORT_LINE = ['Satır', 'Line', 'Zeile', 'Ligne', 'Riga', 'Línea'];
const REPORT_REASON = [
    'Hata',
    'Error',
    'Fehler',
    'Erreur',
    'Errore',
    'Motivo del error',
    // Of skipped rows.
    'Neden',
    'Reason',
    'Grund',
    'Motif',
    'Motivo',
];

/** What a name means anywhere, whoever wrote the file. */
function meaning(h: string): Target | null {
    if (h.startsWith('attr:')) return 'attr';
    const v = /^(?:var|variable|variabile|degisken)([1-5])$/.exec(h);
    if (v) return `var${v[1]}` as Target;
    const found = NAMES.find(([, names]) => names.test(h))?.[0] ?? null;
    return found === 'consent' && OTHER_CONSENT.test(h) ? 'attr' : found;
}

export function guess(header: string): Target {
    const h = plain(header);
    return !h || LEFT_OUT.has(h) ? 'skip' : (meaning(h) ?? 'attr');
}

/** A custom field's name for a column: the column's own. */
export function attrName(header: string): string {
    return fold(header.trim())
        .replace(/^attr:/, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60);
}

/** The suggested meaning of every column; each target is used once. */
export function suggest(headers: string[]): ColumnChoice[] {
    const used = new Set<string>();
    const last = headers.length - 1;
    const report =
        last > 1 &&
        REPORT_LINE.includes(headers[0]!) &&
        REPORT_REASON.includes(headers[last]!);
    // A consent column alone may well be in a list of the user's own.
    const exported = headers
        .map(plain)
        .some((h) => LEFT_OUT.has(h) && meaning(h) !== 'consent');
    return headers.map((h, i) => {
        const attr = attrName(h);
        const added =
            (report && (i === 0 || i === last)) ||
            (exported && EXPORT_ONLY.has(plain(h)));
        let target: Target = added ? 'skip' : guess(h);
        if (!exported && meaning(plain(h)) === 'consent') target = 'consent';
        const key = target === 'attr' ? `attr:${attr}` : target;
        if (used.has(key) || key === 'attr:') target = 'skip';
        used.add(key);
        return { target, attr };
    });
}

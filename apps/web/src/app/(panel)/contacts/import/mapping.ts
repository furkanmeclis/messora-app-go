import { fold } from '../../../../i18n/text.ts';

/** What the columns of an uploaded file mean, as far as their names tell. */

export const TARGETS = [
    'skip',
    'phone',
    'name',
    'email',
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

const NAMES: [Target, RegExp][] = [
    [
        'phone',
        /^(phone|mobile|mobilephone|msisdn|gsm|telefon|tel|cep|ceptel|ceptelefonu|number|numara|whatsapp|telefonnummer|handy|mobil|rufnummer|telephone|portable|telefono|cellulare|movil|celular)(no|number|numarasi)?$/,
    ],
    [
        'name',
        /^(name|fullname|ad|adi|adsoyad|adisoyadi|isim|isimsoyisim|contact|contactname|nom|nomcomplet|nome|nomecompleto|nombre|nombrecompleto)$/,
    ],
    [
        'email',
        /^(email|mail|emailaddress|eposta|epostaadresi|courriel|correo|correoelectronico)$/,
    ],
    [
        'tags',
        /^(tags?|etiket(ler)?|labels?|etiquetas?|etichett[ae]|etiquettes?)$/,
    ],
];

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

export function guess(header: string): Target {
    const h = plain(header);
    if (h.startsWith('attr:')) return 'attr';
    for (const [target, names] of NAMES) if (names.test(h)) return target;
    const v = /^(?:var|variable|variabile|degisken)([1-5])$/.exec(h);
    if (v) return `var${v[1]}` as Target;
    return !h || LEFT_OUT.has(h) ? 'skip' : 'attr';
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
    const exported = headers.some((h) => LEFT_OUT.has(plain(h)));
    return headers.map((h, i) => {
        const attr = attrName(h);
        const added =
            (report && (i === 0 || i === last)) ||
            (exported && EXPORT_ONLY.has(plain(h)));
        let target = added ? 'skip' : guess(h);
        const key = target === 'attr' ? `attr:${attr}` : target;
        if (used.has(key) || key === 'attr:') target = 'skip';
        used.add(key);
        return { target, attr };
    });
}

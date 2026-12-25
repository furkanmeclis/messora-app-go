/**
 * The emoji picker's data: Emojibase's English dataset (bundled with the
 * panel, nothing is fetched from a CDN) shaped for frimousse, with search
 * words in Turkish and in the panel's language added.
 */

/** The fields of an Emojibase emoji the picker uses. */
export type RawEmoji = {
    emoji: string;
    label: string;
    group?: number;
    subgroup?: number;
    version: number;
    tags?: string[];
    skins?: { emoji: string; tone?: number | number[] }[];
};

/** Emojibase's message groups (categories) that the picker shows. */
export type RawGroup = { key: string; message: string; order: number };

export type PickerEmoji = {
    emoji: string;
    category: number;
    label: string;
    version: number;
    tags: string[];
    countryFlag?: true;
    skins?: Record<SkinKey, string>;
};
type SkinKey = 'light' | 'medium-light' | 'medium' | 'medium-dark' | 'dark';
const TONES: (SkinKey | undefined)[] = [
    undefined,
    'light',
    'medium-light',
    'medium',
    'medium-dark',
    'dark',
];

/**
 * The newest Emoji version shown. Later emojis render as empty boxes on
 * many current systems (Windows 10, older Android and macOS); 15.0 is
 * supported by every system the panel targets.
 */
export const MAX_EMOJI_VERSION = 15;

/**
 * Turkish search words, by the English word of an Emojibase label or tag
 * they stand for. Searching "kalp" finds every emoji tagged "heart". Not a
 * translation of every emoji: the words people search for most.
 */
export const TR_KEYWORDS: Record<string, string[]> = {
    smile: ['gülümseme', 'gülen'],
    smiling: ['gülümseyen', 'gülen'],
    grin: ['sırıtma'],
    grinning: ['sırıtan', 'gülen'],
    laugh: ['gülme', 'kahkaha'],
    laughing: ['gülen', 'kahkaha'],
    joy: ['sevinç', 'neşe', 'kahkaha'],
    happy: ['mutlu'],
    funny: ['komik'],
    lol: ['kahkaha'],
    tears: ['gözyaşı'],
    tear: ['gözyaşı'],
    cry: ['ağlama', 'ağla'],
    crying: ['ağlayan'],
    sad: ['üzgün', 'üzüntü'],
    sob: ['hıçkırık'],
    angry: ['kızgın', 'öfkeli'],
    anger: ['öfke'],
    mad: ['sinirli'],
    rage: ['öfke'],
    love: ['aşk', 'sevgi'],
    heart: ['kalp'],
    hearts: ['kalpler'],
    kiss: ['öpücük', 'öp'],
    wink: ['göz kırpma'],
    cool: ['havalı'],
    sunglasses: ['güneş gözlüğü'],
    think: ['düşün'],
    thinking: ['düşünen'],
    surprise: ['şaşkın', 'sürpriz'],
    surprised: ['şaşkın'],
    shock: ['şok'],
    astonished: ['şaşkın'],
    scared: ['korkmuş'],
    fear: ['korku'],
    sleep: ['uyku'],
    sleeping: ['uyuyan'],
    tired: ['yorgun'],
    sick: ['hasta'],
    ill: ['hasta'],
    party: ['parti', 'kutlama'],
    celebration: ['kutlama'],
    congratulations: ['tebrikler', 'tebrik'],
    birthday: ['doğum günü'],
    cake: ['pasta'],
    gift: ['hediye'],
    present: ['hediye'],
    balloon: ['balon'],
    thumbs: ['başparmak'],
    thumb: ['başparmak'],
    like: ['beğen', 'beğendim'],
    good: ['iyi', 'güzel'],
    yes: ['evet'],
    no: ['hayır'],
    ok: ['tamam'],
    okay: ['tamam'],
    hand: ['el'],
    hands: ['eller'],
    clap: ['alkış'],
    applause: ['alkış'],
    wave: ['el sallama', 'selam'],
    hello: ['merhaba', 'selam'],
    bye: ['güle güle', 'hoşça kal'],
    pray: ['dua', 'rica'],
    please: ['lütfen', 'rica'],
    thanks: ['teşekkür', 'teşekkürler', 'sağol'],
    'thank you': ['teşekkür', 'teşekkürler'],
    muscle: ['kas', 'güç'],
    strong: ['güçlü'],
    point: ['işaret'],
    fire: ['ateş', 'yangın'],
    hot: ['sıcak'],
    cold: ['soğuk'],
    star: ['yıldız'],
    sparkles: ['parıltı'],
    sun: ['güneş'],
    moon: ['ay'],
    rain: ['yağmur'],
    snow: ['kar'],
    cloud: ['bulut'],
    rainbow: ['gökkuşağı'],
    flower: ['çiçek'],
    rose: ['gül'],
    tree: ['ağaç'],
    dog: ['köpek'],
    cat: ['kedi'],
    bird: ['kuş'],
    fish: ['balık'],
    horse: ['at'],
    food: ['yemek'],
    coffee: ['kahve'],
    tea: ['çay'],
    water: ['su'],
    drink: ['içecek'],
    beer: ['bira'],
    wine: ['şarap'],
    bread: ['ekmek'],
    pizza: ['pizza'],
    fruit: ['meyve'],
    apple: ['elma'],
    money: ['para'],
    dollar: ['dolar'],
    euro: ['avro'],
    bag: ['çanta'],
    shopping: ['alışveriş'],
    cart: ['sepet'],
    package: ['paket', 'kargo'],
    box: ['kutu'],
    truck: ['kamyon', 'kargo'],
    delivery: ['teslimat', 'kargo'],
    car: ['araba'],
    airplane: ['uçak'],
    house: ['ev'],
    home: ['ev'],
    phone: ['telefon'],
    mobile: ['cep'],
    computer: ['bilgisayar'],
    mail: ['posta', 'e-posta'],
    envelope: ['zarf'],
    letter: ['mektup'],
    clock: ['saat'],
    time: ['zaman', 'saat'],
    calendar: ['takvim'],
    check: ['onay', 'tik'],
    mark: ['işaret'],
    cross: ['çarpı'],
    warning: ['uyarı'],
    question: ['soru'],
    exclamation: ['ünlem'],
    hundred: ['yüz'],
    eyes: ['gözler'],
    eye: ['göz'],
    mouth: ['ağız'],
    face: ['yüz', 'surat'],
    baby: ['bebek'],
    child: ['çocuk'],
    man: ['adam', 'erkek'],
    woman: ['kadın'],
    person: ['kişi'],
    family: ['aile'],
    friend: ['arkadaş'],
    flag: ['bayrak'],
    music: ['müzik'],
    ball: ['top'],
    soccer: ['futbol'],
    football: ['futbol'],
    game: ['oyun'],
    trophy: ['kupa'],
    medal: ['madalya'],
    book: ['kitap'],
    pen: ['kalem'],
    pencil: ['kalem'],
    key: ['anahtar'],
    lock: ['kilit'],
    light: ['ışık'],
    idea: ['fikir'],
    bulb: ['ampul'],
    rocket: ['roket'],
    sweat: ['ter'],
    silly: ['şapşal'],
    crazy: ['çılgın'],
    devil: ['şeytan'],
    angel: ['melek'],
    ghost: ['hayalet'],
    skull: ['kafatası'],
    poop: ['kaka'],
    nauseated: ['mide bulantısı'],
    vomit: ['kusma'],
    hug: ['sarılma'],
    hugging: ['sarılan'],
    shrug: ['omuz silkme'],
    facepalm: ['yüzünü kapatma'],
    sorry: ['özür'],
    win: ['kazanmak'],
    new: ['yeni'],
    free: ['ücretsiz'],
    sale: ['indirim'],
};

/**
 * The most used search words in the panel's other languages, by the same
 * English words: [de, fr, it, es].
 */
const KEYWORDS: Record<string, [string, string, string, string]> = {
    smile: ['lächeln', 'sourire', 'sorriso', 'sonrisa'],
    smiling: ['lächeln', 'sourire', 'sorriso', 'sonriente'],
    laughing: ['lachen', 'rire', 'risata', 'risa'],
    joy: ['freude', 'joie', 'gioia', 'alegría'],
    happy: ['glücklich', 'heureux', 'felice', 'feliz'],
    sad: ['traurig', 'triste', 'triste', 'triste'],
    crying: ['weinen', 'pleurer', 'piangere', 'llorar'],
    angry: ['wütend', 'en colère', 'arrabbiato', 'enfadado'],
    love: ['liebe', 'amour', 'amore', 'amor'],
    heart: ['herz', 'cœur', 'cuore', 'corazón'],
    kiss: ['kuss', 'bisou', 'bacio', 'beso'],
    wink: ['zwinkern', 'clin d’œil', 'occhiolino', 'guiño'],
    thinking: ['nachdenken', 'réfléchir', 'pensare', 'pensar'],
    surprised: ['überrascht', 'surpris', 'sorpreso', 'sorprendido'],
    tired: ['müde', 'fatigué', 'stanco', 'cansado'],
    sick: ['krank', 'malade', 'malato', 'enfermo'],
    party: ['feier', 'fête', 'festa', 'fiesta'],
    celebration: ['feier', 'fête', 'festa', 'celebración'],
    birthday: ['geburtstag', 'anniversaire', 'compleanno', 'cumpleaños'],
    cake: ['kuchen', 'gâteau', 'torta', 'pastel'],
    gift: ['geschenk', 'cadeau', 'regalo', 'regalo'],
    thumbs: ['daumen', 'pouce', 'pollice', 'pulgar'],
    like: ['gefällt mir', 'j’aime', 'mi piace', 'me gusta'],
    good: ['gut', 'bien', 'bene', 'bien'],
    yes: ['ja', 'oui', 'sì', 'sí'],
    no: ['nein', 'non', 'no', 'no'],
    hand: ['hand', 'main', 'mano', 'mano'],
    clap: ['klatschen', 'applaudir', 'applauso', 'aplauso'],
    wave: ['winken', 'saluer', 'salutare', 'saludar'],
    hello: ['hallo', 'bonjour', 'ciao', 'hola'],
    please: ['bitte', 's’il vous plaît', 'per favore', 'por favor'],
    thanks: ['danke', 'merci', 'grazie', 'gracias'],
    strong: ['stark', 'fort', 'forte', 'fuerte'],
    fire: ['feuer', 'feu', 'fuoco', 'fuego'],
    star: ['stern', 'étoile', 'stella', 'estrella'],
    sun: ['sonne', 'soleil', 'sole', 'sol'],
    rain: ['regen', 'pluie', 'pioggia', 'lluvia'],
    snow: ['schnee', 'neige', 'neve', 'nieve'],
    flower: ['blume', 'fleur', 'fiore', 'flor'],
    dog: ['hund', 'chien', 'cane', 'perro'],
    cat: ['katze', 'chat', 'gatto', 'gato'],
    food: ['essen', 'nourriture', 'cibo', 'comida'],
    coffee: ['kaffee', 'café', 'caffè', 'café'],
    money: ['geld', 'argent', 'soldi', 'dinero'],
    shopping: ['einkaufen', 'achats', 'acquisti', 'compras'],
    cart: ['einkaufswagen', 'panier', 'carrello', 'carrito'],
    package: ['paket', 'colis', 'pacco', 'paquete'],
    truck: ['lieferwagen', 'camion', 'camion', 'camión'],
    delivery: ['lieferung', 'livraison', 'consegna', 'entrega'],
    car: ['auto', 'voiture', 'auto', 'coche'],
    airplane: ['flugzeug', 'avion', 'aereo', 'avión'],
    house: ['haus', 'maison', 'casa', 'casa'],
    phone: ['telefon', 'téléphone', 'telefono', 'teléfono'],
    envelope: ['brief', 'enveloppe', 'busta', 'sobre'],
    time: ['zeit', 'temps', 'tempo', 'tiempo'],
    calendar: ['kalender', 'calendrier', 'calendario', 'calendario'],
    check: ['haken', 'coche', 'spunta', 'marca'],
    cross: ['kreuz', 'croix', 'croce', 'cruz'],
    warning: ['warnung', 'attention', 'attenzione', 'advertencia'],
    question: ['frage', 'question', 'domanda', 'pregunta'],
    eyes: ['augen', 'yeux', 'occhi', 'ojos'],
    music: ['musik', 'musique', 'musica', 'música'],
    trophy: ['pokal', 'trophée', 'trofeo', 'trofeo'],
    key: ['schlüssel', 'clé', 'chiave', 'llave'],
    idea: ['idee', 'idée', 'idea', 'idea'],
    rocket: ['rakete', 'fusée', 'razzo', 'cohete'],
    sale: ['rabatt', 'soldes', 'sconto', 'rebajas'],
};
const KEYWORD_LOCALES = ['de', 'fr', 'it', 'es'];

/** Lower case words of a label or tag ("thumbs up" → thumbs, up). */
function words(s: string): string[] {
    return s
        .toLowerCase()
        .split(/[^\p{L}\p{N}+]+/u)
        .filter(Boolean);
}

/** The words that find an emoji, by its English label and tags. */
function lookUp(
    label: string,
    tags: readonly string[],
    of: (english: string) => readonly string[],
): string[] {
    const out = new Set<string>();
    for (const phrase of [label, ...tags].map((t) => t.toLowerCase()))
        for (const word of [phrase, ...words(phrase)])
            for (const w of of(word)) out.add(w);
    return [...out];
}

/** The Turkish search words for an emoji's label and tags. */
export function turkishTags(label: string, tags: readonly string[]): string[] {
    return lookUp(label, tags, (w) => TR_KEYWORDS[w] ?? []);
}

/** The search words in German, French, Italian or Spanish. */
export function localTags(
    label: string,
    tags: readonly string[],
    locale: string,
): string[] {
    const at = KEYWORD_LOCALES.indexOf(locale);
    return lookUp(label, tags, (w) => {
        const word = KEYWORDS[w]?.[at];
        return word ? [word] : [];
    });
}

function skinsOf(e: RawEmoji): Record<SkinKey, string> | undefined {
    const out: Partial<Record<SkinKey, string>> = {};
    for (const s of e.skins ?? []) {
        // Mixed tones (two people) are not offered, as in frimousse.
        if (typeof s.tone !== 'number') continue;
        const key = TONES[s.tone];
        if (key) out[key] = s.emoji;
    }
    return Object.keys(out).length === 5
        ? (out as Record<SkinKey, string>)
        : undefined;
}

/**
 * Emojibase's data as the picker's: the shown groups (no skin tone
 * components), emojis up to maxVersion, labels from categoryLabels (by
 * group key, the panel's own translations) and search words in
 * Turkish and in the locale.
 */
export function toPickerData(
    raw: readonly RawEmoji[],
    groups: readonly RawGroup[],
    flagSubgroups: readonly number[],
    categoryLabels: Record<string, string>,
    skinToneLabels: Record<SkinKey, string>,
    locale: string,
    maxVersion = MAX_EMOJI_VERSION,
) {
    const shown = groups.filter((g) => g.key !== 'component');
    const ids = new Set(shown.map((g) => g.order));
    const flags = new Set(flagSubgroups);
    const emojis: PickerEmoji[] = [];
    for (const e of raw) {
        if (e.group === undefined || !ids.has(e.group)) continue;
        if (e.version > maxVersion) continue;
        const tags = e.tags ?? [];
        const skins = skinsOf(e);
        emojis.push({
            emoji: e.emoji,
            category: e.group,
            label: e.label.charAt(0).toUpperCase() + e.label.slice(1),
            version: e.version,
            tags: [
                ...tags,
                ...turkishTags(e.label, tags),
                ...localTags(e.label, tags, locale),
            ],
            ...(e.subgroup !== undefined && flags.has(e.subgroup)
                ? { countryFlag: true as const }
                : {}),
            ...(skins ? { skins } : {}),
        });
    }
    return {
        locale,
        emojis,
        categories: shown.map((g) => ({
            index: g.order,
            label: categoryLabels[g.key] ?? g.message,
        })),
        skinTones: skinToneLabels,
    };
}

// Languages of the site, shared by the build (src/) and the Node server.
//
// Turkish lives at the root, every other language under /<code>. Turkish and
// English are written by hand (both strings sit next to each other in the
// source: T('Türkçe', 'English')). German, French, Italian and Spanish are
// translated from the English string: server/i18n/<code>.mjs maps every
// English source string to its translation. A string without a translation
// fails the build (scripts/postbuild.mjs) and the server tests.
import de from './i18n/de.mjs';
import fr from './i18n/fr.mjs';
import it from './i18n/it.mjs';
import es from './i18n/es.mjs';

/** Every language, in the order the language menu lists them. */
export const LANGS = ['tr', 'en', 'de', 'fr', 'it', 'es'];
/** Languages written by hand; blog and help articles exist only in these. */
export const CORE = ['tr', 'en'];
/** Languages translated from English through the phrase books. */
export const EXTRA = ['de', 'fr', 'it', 'es'];

export const isLang = (v) => LANGS.includes(v);

/** Native name, BCP 47 tags and the locale of number and date formats. */
export const LANG_INFO = {
  tr: { name: 'Türkçe', label: 'Turkish', intl: 'tr-TR', og: 'tr_TR', ld: 'tr-TR' },
  en: { name: 'English', label: 'English', intl: 'en-GB', og: 'en_GB', ld: 'en' },
  de: { name: 'Deutsch', label: 'German', intl: 'de-DE', og: 'de_DE', ld: 'de' },
  fr: { name: 'Français', label: 'French', intl: 'fr-FR', og: 'fr_FR', ld: 'fr' },
  it: { name: 'Italiano', label: 'Italian', intl: 'it-IT', og: 'it_IT', ld: 'it' },
  es: { name: 'Español', label: 'Spanish', intl: 'es-ES', og: 'es_ES', ld: 'es' },
};

/** Path prefix of a language: '' for Turkish, '/en', '/de' … */
export const prefix = (lang) => (lang === 'tr' ? '' : `/${lang}`);

/** A page of the panel (/signup, /login …) that opens in the language of the site's page. */
export const panelUrl = (path, lang) => `https://app.messora.tech${path}?lang=${isLang(lang) ? lang : 'en'}`;

/** The language of a site path (/de/pricing → de, /pricing → tr). */
export function langOfPath(path) {
  const m = /^\/([a-z]{2})(?=\/|$)/.exec(path);
  return m && LANGS.includes(m[1]) ? m[1] : 'tr';
}

export const PHRASES = { de, fr, it, es };

/** Every lang + English string looked up without a translation in this process (tests read it). */
export const MISSES = new Set();

/** Fills {0}, {1} … in a string. */
export const fill = (s, args) => (args.length ? s.replace(/\{(\d)\}/g, (all, i) => (args[+i] ?? all)) : s);

/** Rewrites English-language site links in a translated string to the target language (Markdown and HTML). */
export function localizeLinks(s, lang) {
  if (!EXTRA.includes(lang)) return s;
  return s.replace(/(\]\(|href=")\/en(\/[^)"#\s]*)?([)"#])/g, (all, open, rest = '', close) =>
    /^\/(blog|help)(\/|$)/.test(rest) ? all : `${open}/${lang}${rest}${close}`);
}

/**
 * The phrase of a language. tr and en come straight from the source; the
 * others are looked up by the English string. onMiss is told about every
 * string that has no translation (the English one is used meanwhile).
 */
export function phrase(lang, tr, en, onMiss) {
  if (lang === 'tr') return tr;
  if (lang === 'en' || !EXTRA.includes(lang)) return en;
  const hit = PHRASES[lang][en];
  if (hit === undefined) {
    MISSES.add(`${lang}\u0000${en}`);
    (onMiss ?? globalThis.__msrI18nMiss)?.(lang, en);
    return en;
  }
  return localizeLinks(hit, lang);
}

/** T(tr, en, ...args) for a language; args fill {0}, {1} … after translation. */
export function picker(lang, onMiss) {
  return (tr, en, ...args) => fill(phrase(lang, tr, en, onMiss), args);
}

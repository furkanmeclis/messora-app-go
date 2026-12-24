// Company details: shape check and HTML for every place that shows them (legal
// texts, footer, contact card, data request page, Organization data). Shared
// by the Astro build (pages are rendered from a build-time snapshot) and the
// Node server (which fills the same places from the live API, see
// live-pages.mjs). No dependencies.
//
// Source: GET https://app.messora.tech/api/v1/company
//   { data: { company_name, mersis_no, trade_registry_office, … } }
// Each field is a string, or null when it is not set. The platform admin
// enters them under Settings → Billing.
import { LANGS, phrase, prefix } from './i18n.mjs';

export const COMPANY_API_URL = 'https://app.messora.tech/api/v1/company';
const SITE = 'https://messora.tech';
const API_KEYS = ['company_name', 'mersis_no', 'trade_registry_office', 'trade_registry_number', 'tax_office', 'tax_number', 'address', 'registered_city', 'kep_address', 'phone', 'data_controller_contact'];

/** The fields that come from the API, by the name of their token in the legal texts. */
export const FIELDS = {
  unvan: { tr: 'Şirket unvanı', en: 'Company legal name' },
  mersis: { tr: 'MERSİS numarası', en: 'MERSIS number' },
  ticaretSicil: { tr: 'Ticaret sicil müdürlüğü ve sicil numarası', en: 'Trade registry office and number' },
  vergiDairesi: { tr: 'Vergi dairesi', en: 'Tax office' },
  vergiNo: { tr: 'Vergi numarası', en: 'Tax number' },
  adres: { tr: 'Merkez adresi', en: 'Registered address' },
  sehir: { tr: 'Merkezin bulunduğu il', en: 'City of the registered seat' },
  kep: { tr: 'KEP adresi', en: 'Registered e-mail (KEP) address' },
  telefon: { tr: 'Telefon', en: 'Phone' },
  temsilci: { tr: 'Veri sorumlusu irtibat kişisi', en: 'Data controller contact person' },
};

// One line of text: control and direction characters go, spaces collapse.
const clean = (v) => v.replace(/[\u0000-\u001F\u007F-\u009F\u200E\u200F\u2028-\u202E\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600) || null;

/** Validates an API response; returns the fields by token name, or null when the shape is unexpected. */
export function normalizeCompany(json) {
  const d = json?.data;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  // Every field is always present (null = not set): an empty object is not "everything was emptied".
  for (const k of API_KEYS) if (d[k] !== null && typeof d[k] !== 'string') return null;
  const v = Object.fromEntries(API_KEYS.map((k) => [k, d[k] === null ? null : clean(d[k])]));
  return {
    unvan: v.company_name, mersis: v.mersis_no,
    ticaretSicil: [v.trade_registry_office, v.trade_registry_number].filter(Boolean).join(' / ') || null,
    vergiDairesi: v.tax_office, vergiNo: v.tax_number, adres: v.address, sehir: v.registered_city,
    kep: v.kep_address, telefon: v.phone, temsilci: v.data_controller_contact,
  };
}

export const emptyCompany = () => Object.fromEntries(Object.keys(FIELDS).map((k) => [k, null]));

/** The shape of the snapshot file (what normalizeSnapshot reads back). */
export function normalizeSnapshot(json) {
  if (!json || typeof json !== 'object') return null;
  return Object.fromEntries(Object.keys(FIELDS).map((k) => [k, typeof json[k] === 'string' ? clean(json[k]) : null]));
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const colon = (lang) => (lang === 'fr' ? '\u00a0: ' : ': ');

/** One field in running text: its value, or a visible placeholder. */
export const field = (c, key, lang) => (c[key]
  ? `<span data-co="${key}:${lang}">${esc(c[key])}</span>`
  : `<span class="ph" data-co="${key}:${lang}">[${esc(phrase(lang, FIELDS[key].tr, FIELDS[key].en))}]</span>`);

/** The footer line: the fields that are set. */
export function footerLine(c, lang) {
  const T = (tr, en) => phrase(lang, tr, en) + colon(lang);
  const parts = [['unvan', ''], ['mersis', T('MERSİS', 'MERSIS')], ['vergiDairesi', T('Vergi dairesi', 'Tax office')], ['vergiNo', T('Vergi no', 'Tax number')], ['adres', ''], ['telefon', '']]
    .filter(([k]) => c[k]).map(([k, label]) => esc(label + c[k]));
  return `<span data-co-line="${lang}"${parts.length ? '' : ' hidden'}>${parts.join(' · ')}</span>`;
}

/** The spaces between label, value and rows keep them apart when the page is read as plain text. */
/** The list of the company card: brand, website and privacy address always, the other fields when they are set. */
export function cardList(c, lang) {
  const T = (tr, en) => phrase(lang, tr, en);
  const rows = [
    [T('Unvan', 'Legal name'), c.unvan], [T('Marka', 'Brand'), 'Messora'], [T('Adres', 'Address'), c.adres],
    ['MERSİS', c.mersis], [T('Ticaret sicili', 'Trade registry'), c.ticaretSicil],
    [T('Vergi dairesi', 'Tax office'), c.vergiDairesi], [T('Vergi no', 'Tax number'), c.vergiNo],
    ['KEP', c.kep], [T('Telefon', 'Phone'), c.telefon],
    [T('Web sitesi', 'Website'), null, `<a href="${prefix(lang) || '/'}">messora.tech</a>`],
    [T('KVKK başvuruları', 'Privacy requests'), null, '<a href="mailto:kvkk@messora.tech">kvkk@messora.tech</a>'],
    [T('Veri sorumlusu irtibat kişisi', 'Data controller contact'), c.temsilci],
  ].filter(([, v, html]) => v || html);
  return `<dl data-co-card="${lang}">${rows.map(([l, v, html]) => `<div><dt>${esc(l)}</dt> <dd>${html ?? esc(v)}</dd></div>`).join(' ')}</dl>`;
}

const ORG_KEYS = ['legalName', 'address', 'telephone', 'taxID', 'identifier'];
/** What the Organization node of the structured data says about the company. */
export function orgFields(c) {
  return {
    ...(c.unvan && { legalName: c.unvan }),
    ...(c.adres && { address: { '@type': 'PostalAddress', streetAddress: c.adres, ...(c.sehir && { addressRegion: c.sehir }), addressCountry: 'TR' } }),
    ...(c.telefon && { telephone: c.telefon }),
    ...(c.vergiNo && { taxID: c.vergiNo }),
    ...(c.mersis && { identifier: { '@type': 'PropertyValue', propertyID: 'MERSIS', value: c.mersis } }),
  };
}
export const ldJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const L = LANGS.join('|');
const FIELD_RE = new RegExp(`<span (?:class="ph" )?data-co="(${Object.keys(FIELDS).join('|')}):(${L})">[^<]*</span>`, 'g');
const LINE_RE = new RegExp(`<span data-co-line="(${L})"(?: hidden)?>[^<]*</span>`, 'g');
const CARD_RE = new RegExp(`<dl data-co-card="(${L})">[\\s\\S]*?</dl>`, 'g');
const ORG_RE = /(<script type="application\/ld\+json" data-co-ld>)([\s\S]*?)(<\/script>)/g;

/** Fills every place for company details in a built page. Replacing again with other values gives the same result as a build with them. */
export function fillCompany(html, c) {
  return html
    .replace(FIELD_RE, (_, key, lang) => field(c, key, lang))
    .replace(LINE_RE, (_, lang) => footerLine(c, lang))
    .replace(CARD_RE, (_, lang) => cardList(c, lang))
    .replace(ORG_RE, (_, open, json, close) => {
      const ld = JSON.parse(json);
      ld['@graph'] = ld['@graph'].map((n) => {
        if (n['@id'] !== `${SITE}/#org`) return n;
        const rest = Object.fromEntries(Object.entries(n).filter(([k]) => !ORG_KEYS.includes(k)));
        return { ...rest, ...orgFields(c) };
      });
      return open + ldJson(ld) + close;
    });
}

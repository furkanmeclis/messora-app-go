// Plans and prices: shape check, formatting and HTML for every place that
// shows plan data. Shared by the Astro build (pages are rendered from a
// build-time snapshot) and the Node server (which re-renders the same blocks
// from the live API, see server.mjs). No dependencies.
//
// Source: GET https://app.messora.tech/api/v1/plans
//   { updated_at, plans: [{ key, name:{tr,en}, description:{tr,en},
//     prices:{ currency:'USD', monthly_usd, yearly_usd, tax_rate, tax_name, tax_included, custom_pricing,
//              monthly_try, yearly_try, tax_rate_try, tax_name_try },
//     limits:{ phone_numbers, users, ai_agents, automation_flows, ai_credits_per_month,
//              api_calls_per_month, webhook_endpoints, storage_bytes, campaign_messages_per_second },
//     features:{ custom_smtp, custom_domain, public_api, webhooks, ai_agents },
//     extensions:[{ key, name:{tr,en,de,fr,it,es}, package, state: included|purchasable|hidden }] }] }
// A null limit means unlimited.
// Unknown limit and feature keys are ignored; so are malformed extension
// entries (an older response without extensions shows no extension block).
// Extensions never carry a price: the Market shows them.
//
// Two currencies: dollars are the list, shown in every language but Turkish.
// The Turkish pages show the TL prices (buyers in Türkiye are priced, billed
// and invoiced in TL); without TL prices for every plan they show dollars.

import { LANGS, LANG_INFO, fill, panelUrl, phrase, picker, prefix } from './i18n.mjs';
import { marketUrl } from './market-pages.mjs';

export const PLANS_API_URL = 'https://app.messora.tech/api/v1/plans';
const SITE = 'https://messora.tech';
const POPULAR = 'growth';
const LIMIT_KEYS = ['phone_numbers', 'users', 'ai_agents', 'automation_flows', 'ai_credits_per_month', 'api_calls_per_month', 'webhook_endpoints', 'storage_bytes', 'campaign_messages_per_second'];
const LIMIT_ALIASES = { active_flows: 'automation_flows', monthly_ai_credits: 'ai_credits_per_month', api_calls_month: 'api_calls_per_month', campaign_msgs_per_sec: 'campaign_messages_per_second' };
const FEATURE_KEYS = ['custom_smtp', 'custom_domain', 'public_api', 'webhooks', 'ai_agents'];
const EXT_STATES = ['included', 'purchasable', 'hidden'];

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v) ? Number(v) : undefined));

/** A plan's extensions: well-formed entries only, a name in every language (English, else the key, for a missing one). */
function normalizeExtensions(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    const key = str(e?.key);
    if (!key || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(key) || !EXT_STATES.includes(e?.state) || out.some((x) => x.key === key)) continue;
    const en = str(e?.name?.en) ?? key;
    const name = Object.fromEntries(LANGS.map((l) => [l, str(e?.name?.[l]) ?? en]));
    const pkg = str(e?.package);
    out.push({ key, name, package: pkg && /^[a-z0-9][a-z0-9-]{1,39}$/.test(pkg) ? pkg : null, state: e.state });
  }
  return out;
}

/** Plan texts an older app version still sends, and what the site shows instead (tenants no longer bring their own AI key). */
const RETIRED_DESC = {
  'Özel limitler, kendi alan adınız, SMTP sunucunuz ve AI anahtarlarınız; teklifle.': 'Özel limitler, kendi alan adınız ve SMTP sunucunuz; teklifle.',
  'Custom limits, your own domain, SMTP server and AI keys; priced per offer.': 'Custom limits, your own domain and SMTP server; priced per offer.',
};
const desc = (v) => RETIRED_DESC[str(v)] ?? str(v);

/** Validates an API response; returns normalised plans or null when the shape is unexpected. */
export function normalize(json) {
  const list = Array.isArray(json) ? json : Array.isArray(json?.plans) ? json.plans : Array.isArray(json?.data) ? json.data : null;
  if (!list || !list.length || list.length > 12) return null;
  const out = [];
  for (const p of list) {
    const key = str(p?.key);
    const tr = str(p?.name?.tr), en = str(p?.name?.en) ?? tr;
    const pr = p?.prices ?? {};
    const custom = pr.custom_pricing === true;
    const monthly = num(pr.monthly_usd);
    if (!key || !/^[a-z0-9_-]{1,40}$/.test(key) || !tr) return null;
    if (monthly === undefined && !custom) return null;
    // Dollars or nothing: a number must never be shown in another currency than the app charges.
    if (pr.currency !== 'USD') return null;
    const tax = num(pr.tax_rate) ?? 0;
    if (tax > 1) return null;
    const tryMonthly = num(pr.monthly_try), tryTax = num(pr.tax_rate_try) ?? 0.2;
    if (tryTax > 1) return null;
    // TL prices: a monthly TL price, or none on a plan quoted only on request.
    const lira = tryMonthly !== undefined || (custom && monthly === undefined)
      ? { monthly: tryMonthly ?? null, yearly: num(pr.yearly_try) ?? null, tax: tryTax, taxName: str(pr.tax_name_try) ?? 'KDV' }
      : null;
    const limits = {};
    for (const [k, v] of Object.entries(p?.limits ?? {})) {
      const kk = LIMIT_KEYS.includes(k) ? k : LIMIT_ALIASES[k];
      if (!kk) continue;
      if (v === null) limits[kk] = null;
      else if (num(v) !== undefined) limits[kk] = num(v);
    }
    const features = {};
    for (const k of FEATURE_KEYS) if (typeof p?.features?.[k] === 'boolean') features[k] = p.features[k];
    out.push({
      key, custom, tax, taxName: str(pr.tax_name) ?? 'VAT', included: pr.tax_included === true,
      name: { tr, en },
      desc: { tr: desc(p?.description?.tr) ?? '', en: desc(p?.description?.en) ?? desc(p?.description?.tr) ?? '' },
      monthly: monthly ?? null,
      yearly: num(pr.yearly_usd) ?? null,
      lira, limits, features,
      extensions: normalizeExtensions(p?.extensions),
    });
  }
  if (new Set(out.map((p) => p.key)).size !== out.length) return null;
  return out;
}

/** Back to the API shape (used for the build snapshot file). */
export function toApiShape(plans, updatedAt = new Date().toISOString()) {
  return {
    updated_at: updatedAt,
    plans: plans.map((p) => ({
      key: p.key, name: p.name, description: p.desc,
      prices: {
        currency: 'USD', monthly_usd: p.monthly, yearly_usd: p.yearly, tax_rate: p.tax, tax_name: p.taxName, tax_included: p.included, custom_pricing: p.custom,
        ...(p.lira ? { monthly_try: p.lira.monthly, yearly_try: p.lira.yearly, tax_rate_try: p.lira.tax, tax_name_try: p.lira.taxName } : {}),
      },
      limits: p.limits, features: p.features, extensions: p.extensions ?? [],
    })),
  };
}

export function hashPlans(plans) {
  const s = JSON.stringify(plans);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// ── Formatting ─────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const intl = (lang) => (LANG_INFO[lang] ?? LANG_INFO.en).intl;
export const int = (n, lang) => new Intl.NumberFormat(intl(lang)).format(Math.round(n));
const digits = (n) => (Number.isInteger(n) ? 0 : 2);
/** A dollar price: whole dollars without cents ($29), others with two ($24.17). */
export const usd = (n, lang) => new Intl.NumberFormat(intl(lang), { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits(n), maximumFractionDigits: digits(n) }).format(n);
/** A TL price as Turkish invoices write it: 1.233 TL (kuruş only when there are any). */
export const lira = (n, lang) => `${new Intl.NumberFormat(intl(lang), { minimumFractionDigits: digits(n), maximumFractionDigits: digits(n) }).format(n)} TL`;
/** A price in the currency of the plans' view. */
export const money = (n, lang, cur) => (cur === 'TRY' ? lira(n, lang) : usd(n, lang));

/**
 * The plans in the currency of a language: TL prices and the tax of buyers in
 * Türkiye on the Turkish pages (when every plan has them), dollars elsewhere.
 * A TL view never shows a dollar amount, and a dollar view never a TL one.
 */
export function inCurrency(plans, lang) {
  if (plans.some((p) => p.cur)) return plans;
  if (lang === 'tr' && plans.length && plans.every((p) => p.lira)) {
    return plans.map((p) => ({ ...p, cur: 'TRY', monthly: p.lira.monthly, yearly: p.lira.yearly, tax: p.lira.tax, taxName: p.lira.taxName }));
  }
  return plans.map((p) => ({ ...p, cur: 'USD' }));
}
const short = (n, lang) => new Intl.NumberFormat(intl(lang), { maximumFractionDigits: 0 }).format(n);
// T(tr, en, ...args): German, French, Italian and Spanish come from the phrase books (server/i18n.mjs).
const L = (lang) => picker(lang);
/** Plan name and description in a language (the API has Turkish and English). */
export const planName = (p, lang) => phrase(lang, p.name.tr, p.name.en);
export const planDesc = (p, lang) => phrase(lang, p.desc.tr, p.desc.en);
const priced = (plans) => plans.filter((p) => !p.custom && p.monthly);
const yearlyMonthly = (p) => (p.yearly ? Math.round((p.yearly * 100) / 12) / 100 : null);

// ── Tax ────────────────────────────────────────────────────
// The API gives the default rate; what a buyer pays follows the country in their billing details.
/** KDV and VAT are one tax, named in the language; any other name is shown as the admin wrote it. */
const taxName = (p, lang) => (/^(kdv|vat)$/i.test(p.taxName) ? L(lang)('KDV', 'VAT') : p.taxName);
const percent = (p, lang) => new Intl.NumberFormat(intl(lang), { maximumFractionDigits: 3 }).format(p.tax * 100);
/** The monthly price with the tax on top, in whole cents, half up as the app rounds. */
export const withTax = (p) => {
  const cents = Math.round(p.monthly * 100);
  return (p.included ? cents : cents + Math.floor((cents * Math.round(p.tax * 1e5) + 5e4) / 1e5)) / 100;
};
const perMonth = (p, lang) => {
  const T = L(lang);
  if (!p.tax) return T('/ ay', '/ month');
  return p.included ? T('/ ay, {0} dahil', '/ month, {0} included', esc(taxName(p, lang))) : T('+ {0} / ay', '+ {0} / month', esc(taxName(p, lang)));
};

function big(n, lang) {
  const T = L(lang);
  if (n >= 1e6) return T('{0} milyon', '{0} million', short(n / 1e6, lang));
  if (n >= 1e3) return T('{0} bin', '{0}k', short(n / 1e3, lang));
  return int(n, lang);
}
function fmtLimit(p, k, lang) {
  const T = L(lang);
  const v = p.limits[k];
  if (v === undefined) return '—';
  if (k === 'api_calls_per_month' && (p.features.public_api === false || v === 0)) return p.features.webhooks === false ? '—' : T('Yalnızca webhook', 'Webhooks only');
  if (v === null) {
    if (k === 'ai_credits_per_month' && p.custom) return T('Özel havuz', 'Custom pool');
    return T('Sınırsız', 'Unlimited');
  }
  if (k === 'api_calls_per_month') return big(v, lang);
  if (k === 'storage_bytes') return `${short(v / 1024 ** 3, lang)} GB`; // 1024-based, as the panel shows it (apps/web/src/lib/plan.ts formatBytes)
  return int(v, lang);
}

const LIMIT_ROWS = [
  ['phone_numbers', 'WhatsApp numarası', 'WhatsApp numbers'],
  ['users', 'Kullanıcı', 'Users'],
  ['ai_agents', 'AI ajanı', 'AI agents'],
  ['automation_flows', 'Aktif otomasyon akışı', 'Active automation flows'],
  ['ai_credits_per_month', 'Aylık AI kredisi', 'AI credits per month', 'Standart modelde 1 kredi ≈ 1 AI yanıtı.', 'On the standard model 1 credit ≈ 1 AI reply.'],
  ['api_calls_per_month', 'API çağrısı / ay', 'API calls per month'],
  ['webhook_endpoints', 'Webhook adresi', 'Webhook endpoints'],
  ['storage_bytes', 'Dosya depolama', 'File storage'],
];
const ALL_ROWS = [
  ['Ekip gelen kutusu: atama, sahiplik, ekibe özel notlar', 'Team inbox: assignment, ownership, internal notes'],
  ['Kampanyalar, izin ve ret yönetimi', 'Campaigns, consent and opt-out'],
  ['Şablon oluşturucu (carousel, süreli teklif, OTP, Flows)', 'Template builder (carousel, limited-time offer, OTP, Flows)'],
  ['11 hazır otomasyon şablonu', '11 ready-made automation presets'],
  ['Gönderim öncesi maliyet ve tahmin', 'Cost and forecast before sending'],
  ['Dışa aktarım (CSV/Excel) ve PDF raporlar', 'Exports (CSV/Excel) and PDF reports'],
  ['İki adımlı doğrulama, roller, denetim kaydı', '2FA, roles, audit log'],
];
const FEATURE_ROWS = [
  ['custom_domain', 'Kendi alt alan adı ve alan adı (firma.messora.tech / panel.firmaniz.com)', 'Own subdomain and domain (company.messora.tech / panel.yourcompany.com)', 'Diğer paketler ve deneme ortak panelde: app.messora.tech', 'Other plans and the trial use the shared panel: app.messora.tech'],
  ['custom_smtp', 'Kendi SMTP sunucunuz', 'Your own SMTP server'],
];
const SUPPORT = {
  starter: ['E-posta', 'E-mail'], growth: ['E-posta', 'E-mail'], pro: ['Öncelikli e-posta', 'Priority e-mail'], enterprise: ['E-posta, atanmış yönetici', 'E-mail, account manager'],
};

/** Short, translated plan highlights for the plan cards. */
export function keyPoints(p, lang) {
  const T = L(lang);
  const out = [];
  const l = p.limits;
  if (p.custom) {
    if (['phone_numbers', 'users', 'ai_agents'].every((k) => l[k] === null)) out.push(T('Sınırsız numara, kullanıcı ve AI ajanı', 'Unlimited numbers, users and AI agents'));
    if (p.features.custom_domain) out.push(T('Kendi adresiniz: firma.messora.tech veya kendi alan adınız', 'Your own address: company.messora.tech or your own domain'));
    if (p.features.custom_smtp) out.push(T('Kendi SMTP sunucunuz', 'Your own SMTP server'));
    out.push(T('Sözleşmeli hizmet, atanmış yönetici', 'Contracted service, account manager'));
    return out;
  }
  if (l.phone_numbers !== undefined && l.users !== undefined) {
    const n = l.phone_numbers === null ? T('Sınırsız numara', 'Unlimited numbers') : `${int(l.phone_numbers, lang)} ${T('numara', l.phone_numbers === 1 ? 'number' : 'numbers')}`;
    const u = l.users === null ? T('sınırsız kullanıcı', 'unlimited users') : `${int(l.users, lang)} ${T('kullanıcı', l.users === 1 ? 'user' : 'users')}`;
    out.push(`${n}, ${u}`);
  }
  if (l.ai_agents !== undefined && p.features.ai_agents !== false) {
    const a = l.ai_agents === null ? T('Sınırsız AI ajanı', 'Unlimited AI agents') : `${int(l.ai_agents, lang)} ${T('AI ajanı', l.ai_agents === 1 ? 'AI agent' : 'AI agents')}`;
    out.push(l.ai_credits_per_month ? `${a}, ${int(l.ai_credits_per_month, lang)} ${T('AI kredisi/ay', 'AI credits/mo')}` : a);
  }
  if (l.automation_flows !== undefined) out.push(l.automation_flows === null ? T('Sınırsız otomasyon', 'Unlimited automations') : `${int(l.automation_flows, lang)} ${T('aktif otomasyon', 'active automations')}`);
  if (p.features.public_api === false || l.api_calls_per_month === 0) { if (p.features.webhooks !== false) out.push(T('Webhook’lar', 'Webhooks')); }
  else if (l.api_calls_per_month !== undefined) out.push(l.api_calls_per_month === null ? T('API: sınırsız çağrı', 'API: unlimited calls') : `API: ${big(l.api_calls_per_month, lang)} ${T('çağrı/ay', 'calls/mo')}`);
  return out;
}

// ── Phrases used inside copy (the server swaps old → new) ──
export function phrases(plans, lang) {
  plans = inCurrency(plans, lang);
  const T = L(lang);
  const tl = plans[0]?.cur === 'TRY';
  const pp = priced(plans);
  const from = pp.length ? Math.min(...pp.map((p) => p.monthly)) : null;
  const ratios = pp.filter((p) => p.yearly).map((p) => p.yearly / p.monthly);
  const tenFor12 = ratios.length && ratios.every((r) => Math.abs(r - 10) < 0.01);
  const save = ratios.length ? Math.round((1 - Math.min(...ratios) / 12) * 100) : 0;
  const ex = pp.find((p) => p.key === POPULAR) ?? pp[0];
  const first = pp[0] ?? plans[0];
  const tax = first?.tax ? taxName(first, lang) : '';
  const pick = (none, added, included) => (!tax ? none : first.included ? included : added);
  const m = (n) => money(n, lang, tl ? 'TRY' : 'USD');
  // TL is shown on the Turkish pages only: its sentences are written in Turkish.
  const lead = tl
    ? pick('Fiyatlar TL, aylık.', fill('Fiyatlar TL + {0}, aylık.', [tax]), fill('Fiyatlar TL, {0} dahil, aylık.', [tax]))
    : pick(
      T('Fiyatlar ABD doları, aylık.', 'Prices in US dollars per month.'),
      T('Fiyatlar ABD doları + {0}, aylık.', 'Prices in US dollars + {0} per month.', tax),
      T('Fiyatlar ABD doları, {0} dahil, aylık.', 'Prices in US dollars including {0}, per month.', tax));
  const taxLine = tl
    ? pick('Fiyatlar TL’dir; vergi eklenmez.', fill('Hayır. Fiyatlar TL’dir ve {0} hariçtir.', [tax]), fill('Evet. Fiyatlar TL’dir ve {0} dahildir.', [tax]))
    : pick(
      T('Fiyatlar ABD dolarıdır; vergi eklenmez.', 'Prices are in US dollars; no tax is added.'),
      T('Hayır. Fiyatlar ABD dolarıdır ve {0} hariçtir.', 'No. Prices are in US dollars and exclude {0}.', tax),
      T('Evet. Fiyatlar ABD dolarıdır ve {0} dahildir.', 'Yes. Prices are in US dollars and include {0}.', tax));
  return {
    from: !from ? T('teklifle belirlenir', 'are quoted on request') : pick(
      T('aylık {0} ile başlar', 'start at {0} per month', m(from)),
      T('aylık {0} + {1} ile başlar', 'start at {0} + {1} per month', m(from), tax),
      T('{1} dahil aylık {0} ile başlar', 'start at {0} per month including {1}', m(from), tax)),
    lead,
    yearly: !ratios.length ? '' : tenFor12 ? T('Yıllık ödemede 12 ay, 10 ay fiyatına.', 'Pay yearly: 12 months for the price of 10.') : T('Yıllık ödemede %{0}’e varan indirim.', 'Pay yearly and save up to {0}%.', save),
    yearlyChip: !ratios.length ? '' : tenFor12 ? T('2 ay bedava', '2 months free') : T('%{0}’e varan indirim', 'save up to {0}%', save),
    tax: taxLine,
    taxExample: !ex ? '' : pick(
      T('Örneğin {0} paketinin aylık fiyatı {1}.', 'For example, {0} is {1} per month.', planName(ex, lang), m(ex.monthly)),
      T('Örneğin {0} paketinin %{2} {3} dahil aylık fiyatı {1}.', 'For example, {0} is {1} per month with {2}% {3}.', planName(ex, lang), m(withTax(ex)), percent(ex, lang), tax),
      T('Örneğin {0} paketi için ödediğiniz aylık tutar {1}.', 'For example, the total you pay for {0} is {1} per month.', planName(ex, lang), m(ex.monthly))),
  };
}

/** [old, new] text pairs for both languages; empty when nothing changed. */
export function phrasePairs(oldPlans, newPlans) {
  const out = [];
  for (const lang of LANGS) {
    const a = phrases(oldPlans, lang), b = phrases(newPlans, lang);
    for (const k of Object.keys(a)) if (a[k] && a[k] !== b[k]) out.push([a[k], b[k]]);
  }
  return out;
}

// ── HTML blocks (wrapped in markers the server can find) ───
// The ticks of lists and tables are drawn by the style sheet (.checks, .tbl .y in global.css).
export const slot = (name, html) => `<i hidden data-ps="${name}"></i>${html}<i hidden data-pe="${name}"></i>`;
export const SLOT_RE = /<i hidden data-ps="([a-z]+(?:\.[a-z0-9-]+)*):(tr|en|de|fr|it|es)"><\/i>[\s\S]*?<i hidden data-pe="\1:\2"><\/i>/g;

export function pricingCards(plans, lang, contactHref) {
  plans = inCurrency(plans, lang);
  const T = L(lang);
  return `<div class="plans">${plans.map((p, i) => {
    const ym = yearlyMonthly(p);
    const from = p.custom ? `<small class="from">${T('başlangıç', 'from')}</small>` : '';
    const mPrice = p.monthly != null
      ? `<p class="price">${from}${money(p.monthly, lang, p.cur)}</p>`
      : `<p class="price price-q">${T('Teklifle', 'On request')}</p>`;
    const mPer = p.custom ? `${perMonth(p, lang)}, ${T('teklifle', 'by quote')}` : perMonth(p, lang);
    const yPrice = ym ? `<p class="price">${money(ym, lang, p.cur)}</p>` : mPrice;
    const yPer = ym ? `${perMonth(p, lang)} · ${T('yıllık {0}', '{0} yearly', money(p.yearly, lang, p.cur))}` : (p.custom ? T('sözleşmeyle', 'by contract') : mPer);
    const pop = p.key === POPULAR;
    const cta = p.custom
      ? `<a class="btn btn-ghost" href="${esc(contactHref)}">${T('Teklif isteyin', 'Get a quote')}</a>`
      : `<a class="btn${pop ? '' : ' btn-ghost'}" href="${panelUrl('/signup', lang)}&amp;plan=${encodeURIComponent(p.key)}" data-signup>${T('14 gün ücretsiz deneyin', 'Try free for 14 days')}</a>`;
    return `<div class="plan card rv${pop ? ' pop' : ''}" style="--rd:${i * 70}ms">${pop ? `<span class="badge">${T('Önerilen', 'Recommended')}</span>` : ''}<h2>${esc(planName(p, lang))}</h2><p class="bl">${esc(planDesc(p, lang))}</p><div class="pbox"><div class="mo">${mPrice}<p class="per">${mPer}</p></div><div class="yr">${yPrice}<p class="per">${yPer}</p></div></div><ul class="checks">${keyPoints(p, lang).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${cta}</div>`;
  }).join('')}</div>`;
}

export function taxNote(plans, lang) {
  plans = inCurrency(plans, lang);
  const T = L(lang);
  const pp = priced(plans);
  const taxed = pp.filter((p) => p.tax && !p.included);
  const list = taxed.map((p) => `${esc(planName(p, lang))} ${money(withTax(p), lang, p.cur)}`).join(' · ');
  // Who pays in which currency; the TL sentence appears on the Turkish pages only.
  const who = plans[0]?.cur === 'TRY'
    ? 'TL fiyatlar Türkiye’deki işletmeler içindir ve dönemsel olarak güncellenir; yurt dışındaki işletmeler ABD doları ile öder ve Türk KDV’si eklenmez (hizmet ihracatı).'
    : T('Türkiye’deki işletmeler TL + KDV öder; yurt dışındaki işletmeler ABD doları ile öder ve Türk KDV’si eklenmez.', 'Businesses in Türkiye pay in Turkish lira plus VAT; businesses abroad pay in US dollars, without Turkish VAT.');
  const label = list ? T('%{0} {1} dahil aylık', 'Monthly with {0}% {1}', percent(taxed[0], lang), esc(taxName(taxed[0], lang))) : '';
  return `<p class="note center">${list ? `${label}${lang === 'fr' ? '\u00a0' : ''}: ${list}. ` : ''}${who} ${T('Ödeme havale/EFT ile; kartla ödeme yakında (PayTR).', 'Payment by bank transfer; card payments coming soon.')}</p>`;
}

export function compareTable(plans, lang) {
  const T = L(lang);
  const tick = `<span class="sr-only">${T('Var', 'Included')}</span>`;
  const no = `<span class="no"><span aria-hidden="true">—</span><span class="sr-only">${T('Yok', 'Not included')}</span></span>`;
  const row = (label, cells, hint) => `<tr><th scope="row">${esc(label)}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</th>${cells.map((c) => `<td${c === tick ? ' class="y"' : ''}>${c}</td>`).join('')}</tr>`;
  const rows = [];
  for (const [k, tr, en, htr, hen] of LIMIT_ROWS) {
    if (!plans.some((p) => p.limits[k] !== undefined)) continue;
    rows.push(row(T(tr, en), plans.map((p) => esc(fmtLimit(p, k, lang))), htr ? T(htr, hen) : null));
  }
  rows.push(row(T('Kişi (alıcı)', 'Contacts'), plans.map(() => T('Sınırsız*', 'Unlimited*')), T('* Adil kullanım koşuluyla.', '* Subject to fair use.')));
  for (const [tr, en] of ALL_ROWS) rows.push(row(T(tr, en), plans.map(() => tick)));
  for (const [k, tr, en, htr, hen] of FEATURE_ROWS) {
    if (!plans.some((p) => typeof p.features[k] === 'boolean')) continue;
    rows.push(row(T(tr, en), plans.map((p) => (p.features[k] ? tick : no)), htr ? T(htr, hen) : null));
  }
  rows.push(row(T('Destek', 'Support'), plans.map((p) => esc(T(...(SUPPORT[p.key] ?? (p.custom ? SUPPORT.enterprise : SUPPORT.starter)))))));
  return `<table class="tbl"><caption class="sr-only">${T('Paket karşılaştırması', 'Plan comparison')}</caption><thead><tr><th scope="col">${T('Özellik', 'Feature')}</th>${plans.map((p) => `<th scope="col"${p.key === POPULAR ? ' class="pop"' : ''}>${esc(planName(p, lang))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

// ── Extensions ─────────────────────────────────────────────
/** The extensions any plan offers, in the order of the first plan that lists them (main extension before its packs). */
function offeredExtensions(plans) {
  const seen = new Map();
  for (const p of plans) for (const e of p.extensions ?? []) if (!seen.has(e.key)) seen.set(e.key, e);
  const offered = [...seen.values()].filter((e) => plans.some((p) => (p.extensions ?? []).some((x) => x.key === e.key && x.state !== 'hidden')));
  const mains = offered.filter((e) => !e.package || !offered.some((m) => m.key === e.package));
  return mains.flatMap((m) => [m, ...offered.filter((e) => e.package === m.key)]);
}
const stateOf = (p, key) => (p.extensions ?? []).find((e) => e.key === key)?.state ?? 'hidden';

/** The "included extensions" table: ✓ included, "available to buy", — not offered; '' when no plan offers any. */
export function extensionsTable(plans, lang) {
  const T = L(lang);
  const list = offeredExtensions(plans);
  if (!list.length) return '';
  const tick = `<span class="sr-only">${T('Dahil', 'Included')}</span>`;
  const buy = `<span class="buy">${T('Satın alınabilir', 'Available to buy')}</span>`;
  const no = `<span class="no"><span aria-hidden="true">—</span><span class="sr-only">${T('Sunulmuyor', 'Not offered')}</span></span>`;
  const cell = (state) => ({ included: tick, purchasable: buy }[state] ?? no);
  const row = (e, label, hint, cells) => `<tr${e.package ? ' class="sub"' : ''}><th scope="row"><a href="${esc(marketUrl(e.key, lang))}">${esc(label)}</a>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</th>${cells.map((c) => `<td${c === tick ? ' class="y"' : ''}>${c}</td>`).join('')}</tr>`;
  // MCP's tool packs ("MCP: contacts", "MCP: inbox" …) share one row.
  const packs = list.filter((e) => e.package === 'mcp' && e.key.startsWith('mcp-'));
  const names = (es) => new Intl.ListFormat(intl(lang), { type: 'conjunction' }).format(es.map((e) => (e.name[lang] ?? e.name.en).replace(/^MCP\s*:\s*/, '')));
  const packCell = (p) => {
    // The packs work through the MCP server: a plan without it includes none of them.
    const main = stateOf(p, 'mcp');
    if (main !== 'included') return cell(main);
    const missing = packs.filter((e) => stateOf(p, e.key) !== 'included');
    if (!missing.length) return tick;
    const sold = missing.filter((e) => stateOf(p, e.key) === 'purchasable');
    if (missing.length === packs.length) return sold.length ? buy : no;
    return `${T('Kısmen dahil', 'Partly included')}${sold.length ? `<span class="hint">${esc(T('Satın alınabilir: {0}', 'Available to buy: {0}', names(sold)))}</span>` : ''}`;
  };
  const rows = list.filter((e) => !packs.includes(e) || e === packs[0]).map((e) => (e === packs[0]
    ? row({ key: 'mcp', package: 'mcp' }, T('MCP paketleri', 'MCP packs'), names(packs), plans.map(packCell))
    : row(e, e.name[lang] ?? e.name.en, null, plans.map((p) => cell(stateOf(p, e.key))))));
  return `<table class="tbl ext"><caption class="sr-only">${T('Paketlere dahil eklentiler', 'Extensions included in each plan')}</caption><thead><tr><th scope="col">${T('Eklenti', 'Extension')}</th>${plans.map((p) => `<th scope="col"${p.key === POPULAR ? ' class="pop"' : ''}>${esc(planName(p, lang))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/** Which plans include extension key, as a sentence for its page ('' when the data does not know it). */
export function includedIn(plans, key, lang) {
  const T = L(lang);
  const known = plans.some((p) => (p.extensions ?? []).some((e) => e.key === key));
  if (!known) return '';
  const inc = plans.filter((p) => stateOf(p, key) === 'included').map((p) => planName(p, lang));
  if (inc.length === plans.length) return T('Her pakete dahil.', 'Included in every plan.');
  if (inc.length) return T('{0} paketlerine dahil.', 'Included in {0}.', new Intl.ListFormat(intl(lang), { type: 'conjunction' }).format(inc));
  if (plans.some((p) => stateOf(p, key) === 'purchasable')) return T('Market’te ayrıca satın alınabilir.', 'Available to buy separately in the Market.');
  return '';
}

/** The extension lines of a page about keys: name, then which plans include it. */
export function extensionLines(plans, keys, lang) {
  const items = keys.map((k) => {
    const e = plans.flatMap((p) => p.extensions ?? []).find((x) => x.key === k);
    const line = includedIn(plans, k, lang);
    return e && line ? `<li><a href="${esc(marketUrl(k, lang))}">${esc(e.name[lang] ?? e.name.en)}</a>${lang === 'fr' ? '\u00a0' : ''}: ${esc(line)}</li>` : '';
  }).filter(Boolean);
  return items.length ? `<ul class="ext-lines">${items.join('')}</ul>` : '';
}

export function teaser(plans, lang) {
  plans = inCurrency(plans, lang);
  const T = L(lang);
  return `<div class="grid g4 plans-mini">${plans.map((p) => {
    const price = p.monthly != null
      ? `<p class="price">${p.custom ? `<small class="from">${T('başlangıç', 'from')}</small>` : ''}${money(p.monthly, lang, p.cur)}</p>`
      : `<p class="price">${T('Teklifle', 'On request')}</p>`;
    return `<div class="card rv${p.key === POPULAR ? ' pop' : ''}">${p.key === POPULAR ? `<span class="pop-tag">${T('Önerilen', 'Recommended')}</span>` : ''}<h3>${esc(planName(p, lang))}</h3>${price}<p class="per">${perMonth(p, lang)}</p><p>${esc(planDesc(p, lang))}</p></div>`;
  }).join('')}</div>`;
}

// ── Structured data ────────────────────────────────────────
const pricingUrl = (lang) => `${SITE}${prefix(lang)}/pricing`;
const pricingImage = (lang) => `${SITE}/og/${lang === 'tr' ? 'pricing' : `${lang}--pricing`}.png`;
export function softwareLd(plans, lang) {
  plans = inCurrency(plans, lang);
  const pp = plans.filter((p) => p.monthly);
  return {
    '@type': 'SoftwareApplication', '@id': `${SITE}/#app`, name: 'Messora',
    applicationCategory: 'BusinessApplication', applicationSubCategory: 'WhatsApp Business API platform', operatingSystem: 'Web', url: SITE, inLanguage: ['tr', 'en'],
    description: L(lang)('WhatsApp Business Cloud API üzerinde ekip gelen kutusu, izinli kampanyalar, yapay zekâ ajanları, otomasyonlar, analitik ve API.',
      'Team inbox, consent-aware campaigns, AI agents, automations, analytics and an API on the WhatsApp Business Cloud API.'),
    publisher: { '@id': `${SITE}/#org` },
    ...(pp.length ? { offers: { '@type': 'AggregateOffer', priceCurrency: plans[0].cur, lowPrice: Math.min(...pp.map((p) => p.monthly)), highPrice: Math.max(...priced(plans).map((p) => p.monthly), Math.min(...pp.map((p) => p.monthly))), offerCount: plans.length, url: pricingUrl(lang) } } : {}),
  };
}
export function productsLd(plans, lang) {
  plans = inCurrency(plans, lang);
  return plans.filter((p) => p.monthly).map((p) => ({
    '@type': 'Product', name: `Messora ${planName(p, lang)}`, description: planDesc(p, lang), image: pricingImage(lang), brand: { '@type': 'Brand', name: 'Messora' },
    offers: {
      '@type': 'Offer', url: pricingUrl(lang), priceCurrency: p.cur, price: p.monthly, availability: 'https://schema.org/InStock',
      priceSpecification: { '@type': 'UnitPriceSpecification', price: p.monthly, priceCurrency: p.cur, unitCode: 'MON', valueAddedTaxIncluded: p.included, ...(p.custom ? { minPrice: p.monthly } : {}) },
    },
  }));
}
/** JSON-LD for a page kind ('home' | 'pricing'), as the text of a <script type="application/ld+json">. */
export function plansLdJson(plans, kind, lang) {
  const graph = [softwareLd(plans, lang), ...(kind === 'pricing' ? productsLd(plans, lang) : [])];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
export const LD_RE = /<script type="application\/ld\+json" data-plans-ld="(home|pricing):(tr|en|de|fr|it|es)">[\s\S]*?<\/script>/g;

/** Re-renders every plan block in a built page for new plan data. */
export function rerender(html, oldPlans, newPlans, contactHref) {
  let out = html.replace(SLOT_RE, (_m, name, lang) => {
    const [kind, ...keys] = name.split('.');
    const f = { cards: () => pricingCards(newPlans, lang, contactHref(lang)), tax: () => taxNote(newPlans, lang), table: () => compareTable(newPlans, lang), teaser: () => teaser(newPlans, lang),
      exts: () => extensionsTable(newPlans, lang), inc: () => extensionLines(newPlans, keys, lang) }[kind];
    return f ? slot(`${name}:${lang}`, f()) : _m;
  });
  out = out.replace(LD_RE, (_m, kind, lang) => `<script type="application/ld+json" data-plans-ld="${kind}:${lang}">${plansLdJson(newPlans, kind, lang)}</script>`);
  for (const [a, b] of phrasePairs(oldPlans, newPlans)) out = out.split(a).join(b);
  return out;
}

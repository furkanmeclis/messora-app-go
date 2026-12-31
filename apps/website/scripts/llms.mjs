// robots.txt, ai.txt, llms.txt and llms-full.txt (https://llmstxt.org), written by
// scripts/postbuild.mjs from the built pages. llms.txt lists only pages the
// build produced, with their own titles and descriptions, so it cannot point
// at a missing page or say something the page does not.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const SITE = 'https://messora.tech';

// Search and AI crawlers are welcome. A crawler that finds a group naming it
// ignores the * group, so each named group repeats the same rules.
export const AI_CRAWLERS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
  'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended',
];

// Content Signals (https://contentsignals.org): the site may be shown in search,
// used as input to AI answers and used to train models. ai.txt says the same.
export const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes';

export function robotsTxt() {
  const rules = `Content-Signal: ${CONTENT_SIGNAL}\nAllow: /\nDisallow: /api/\n`;
  return `User-agent: *\n${rules}\n${AI_CRAWLERS.map((b) => `User-agent: ${b}\n`).join('')}${rules}\nSitemap: ${SITE}/sitemap.xml\n`;
}

/** ai.txt: AI use of the site's text and media is allowed; /api/ stays out. */
export function aiTxt() {
  return `# ai.txt for ${SITE}\n# The text and media on this site may be used by AI systems, for answers and for training.\nUser-Agent: *\nAllow: /\nDisallow: /api/\n`;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decode = (s) => s.replace(/&(#\d+|#x[\da-f]+|amp|lt|gt|quot|apos);/gi, (_, e) =>
  e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()]);

/** Language, title (without the brand suffix), description and article headline of a built page. */
export function pageInfo(html) {
  const lang = html.match(/<html lang="([^"]+)"/)?.[1];
  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/ \| Messora$/, '');
  const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  let headline;
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const node = (j['@graph'] ?? [j]).find((n) => n['@type'] === 'Article' || n['@type'] === 'TechArticle');
      if (node) { headline = node.headline; break; }
    } catch { /* not ours */ }
  }
  return { lang, title, description, headline };
}

const SECTIONS = [
  { key: 'product', en: 'Product', tr: 'Ürün', test: (p) => /^(|\/features(\/.*)?|\/solutions(\/.*)?|\/market(\/.*)?|\/pricing|\/security|\/faq|\/about|\/demo|\/contact|\/customer-reviews|\/partners|\/provider-programme)$/.test(p) },
  { key: 'guides', en: 'Guides', tr: 'Rehberler', test: (p) => /^(\/resources|\/what-is-whatsapp-business-api|\/blog\/.+)$/.test(p) },
  { key: 'help', en: 'Help center', tr: 'Yardım merkezi', test: (p) => /^(\/help(\/.+)?|\/status)$/.test(p) },
  { key: 'legal', en: 'Legal and privacy', tr: 'Hukuki metinler ve gizlilik', test: (p) => /^(\/legal(\/.+)?|\/delete-account|\/data-request)$/.test(p) },
];
const ORDER = ['', '/features', '/solutions', '/pricing', '/market', '/security', '/faq', '/about', '/demo', '/contact', '/customer-reviews', '/partners', '/provider-programme', '/resources', '/what-is-whatsapp-business-api', '/help', '/status', '/legal'];
const OTHER = { de: 'Deutsch', fr: 'Français', it: 'Italiano', es: 'Español' };

/** A page's path without its language prefix (/en/pricing → /pricing, the Turkish home → ''). */
export const bare = (loc) => loc.slice(SITE.length).replace(/^\/(en|de|fr|it|es)(?=\/|$)/, '');
const rank = (p) => { const i = ORDER.indexOf(p); return i < 0 ? ORDER.length : i; };
const item = (e) => `- [${e.title}](${e.loc})${e.description ? `: ${e.description}` : ''}`;

/** entries: the indexable pages ({ loc, lang, title, description }). */
export function llmsTxt(entries) {
  const home = (l) => entries.find((e) => e.lang === l && bare(e.loc) === '');
  const out = [
    '# Messora', '',
    `> ${home('en')?.description ?? 'WhatsApp Business API platform: team inbox, campaigns, AI agents and automations.'}`, '',
    'Messora is a WhatsApp Business API platform for businesses: a team inbox, consent-aware WhatsApp campaigns, AI agents and automations in one panel. It works only with Meta\'s WhatsApp Business Cloud API, and it shows Meta\'s message fee before a campaign is sent. Plans are priced in TL + VAT per month; Meta\'s fees are separate. The free trial lasts 14 days and needs no card.', '',
    'Messora, işletmeler için bir WhatsApp Business API platformudur: ekip gelen kutusu, izinli WhatsApp kampanyaları, yapay zekâ ajanları ve otomasyonlar tek panelde. Yalnızca Meta\'nın WhatsApp Business Cloud API\'si ile çalışır ve Meta\'nın mesaj ücretini kampanya gönderilmeden önce gösterir. Fiyatlar TL + KDV, aylıktır; Meta ücretleri ayrıdır. 14 gün ücretsiz deneyin, kart gerekmez.', '',
    `The site is in Turkish (${SITE}) and English (${SITE}/en); the main pages are also in German, French, Italian and Spanish. Sign-up and the product itself are at https://app.messora.tech.`, '',
  ];
  let optional = false;
  for (const s of SECTIONS) {
    for (const lang of ['en', 'tr']) {
      const list = entries.filter((e) => e.lang === lang && s.test(bare(e.loc)))
        .sort((a, b) => rank(bare(a.loc)) - rank(bare(b.loc)) || a.loc.localeCompare(b.loc));
      if (!list.length) continue;
      // llmstxt.org: links under "Optional" can be skipped when a shorter context is needed.
      if (s.key === 'legal' && !optional) { out.push('## Optional', ''); optional = true; }
      out.push(`${optional ? '###' : '##'} ${lang === 'en' ? `${s.en} (English)` : `${s.tr} (Türkçe)`}`, '', ...list.map(item), '');
    }
  }
  const others = Object.entries(OTHER).filter(([l]) => home(l)).map(([l, name]) => `- [Messora (${name})](${home(l).loc})`);
  if (others.length) out.splice(out.indexOf('## Optional') < 0 ? out.length : out.indexOf('## Optional'), 0, '## Other languages', '', ...others, '');
  out.push('## More', '', `- [Sitemap](${SITE}/sitemap.xml)`, `- [Full text of the guides and help articles](${SITE}/llms-full.txt)`, '');
  return out.join('\n');
}

/** The Markdown of every Turkish and English guide and help article, matched to
 * its built page by the headline the page states. contentDir: src/content. */
export async function llmsFull(entries, contentDir) {
  const parts = [];
  for (const dir of ['pages', 'blog', 'help']) {
    for (const lang of ['en', 'tr']) {
      let names = [];
      try { names = (await readdir(join(contentDir, dir, lang))).filter((f) => f.endsWith('.md')).sort(); } catch { continue; }
      for (const name of names) {
        const raw = await readFile(join(contentDir, dir, lang, name), 'utf8');
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
        if (!m) continue;
        const front = parseYaml(m[1]) ?? {};
        const page = entries.find((e) => e.lang === lang && e.headline === front.title);
        if (!page) continue;   // not published by this build
        const body = m[2]
          .replace(/\{\{shot:[^|}]+\|([^}]+)\}\}/g, '[Screenshot: $1]')
          .replace(/\]\((\/[^)]*)\)/g, `](${SITE}$1)`)
          .trim();
        const faq = (front.faq ?? []).map((f) => `**${f.q}**\n\n${f.a}`).join('\n\n');
        parts.push([
          `# ${front.title}`, '', `URL: ${page.loc}`, ...(page.lastmod ? [`Updated: ${page.lastmod}`] : []), '',
          `> ${front.description}`, '', body,
          ...(faq ? ['', `## ${lang === 'tr' ? 'Sık sorulan sorular' : 'FAQ'}`, '', faq] : []),
        ].join('\n'));
      }
    }
  }
  const head = `# Messora: guides and help articles\n\n> The full text of Messora's Turkish and English guides and help center articles. The short index is ${SITE}/llms.txt.`;
  return { text: [head, ...parts].join('\n\n---\n\n') + '\n', count: parts.length };
}

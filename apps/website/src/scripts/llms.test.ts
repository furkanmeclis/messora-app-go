// node --test src/scripts/llms.test.ts
// robots.txt and llms.txt from the built pages (scripts/llms.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore: a plain ES module of the build scripts, without types
import { robotsTxt, aiTxt, llmsTxt, pageInfo, bare, AI_CRAWLERS } from '../../scripts/llms.mjs';

test('robots.txt lets search and AI crawlers in, keeps /api/ out', () => {
  const txt = robotsTxt();
  for (const bot of ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'anthropic-ai', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended']) {
    assert.ok(AI_CRAWLERS.includes(bot), bot);
    assert.match(txt, new RegExp(`^User-agent: ${bot}$`, 'm'));
  }
  // Every group (the * group and the named one) allows / and keeps /api/ out.
  const groups = txt.split('\n\n').filter((g) => g.startsWith('User-agent'));
  assert.equal(groups.length, 2);
  for (const g of groups) { assert.match(g, /^Allow: \/$/m); assert.match(g, /^Disallow: \/api\/$/m); assert.doesNotMatch(g, /^Disallow: \/$/m); assert.match(g, /^Content-Signal: search=yes, ai-input=yes, ai-train=yes$/m); }
  assert.match(txt, /^Sitemap: https:\/\/messora\.tech\/sitemap\.xml$/m);
});

test('ai.txt allows AI use of the site, keeps /api/ out', () => {
  const txt = aiTxt();
  assert.match(txt, /^User-Agent: \*$/m);
  assert.match(txt, /^Allow: \/$/m);
  assert.match(txt, /^Disallow: \/api\/$/m);
});

test('pageInfo reads the language, title, description and article headline', () => {
  const html = '<html lang="tr"><head><title>API anahtarları ve webhook&#39;lar | Messora</title><meta name="description" content="A &amp; B">'
    + '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":"TechArticle","headline":"API anahtarları"}]}</script></head></html>';
  assert.deepEqual(pageInfo(html), { lang: 'tr', title: "API anahtarları ve webhook'lar", description: 'A & B', headline: 'API anahtarları' });
});

test('llms.txt lists the Turkish and English pages by section', () => {
  const e = (loc: string, lang: string, title: string) => ({ loc, lang, title, description: `${title} description` });
  const txt = llmsTxt([
    e('https://messora.tech', 'tr', 'Ana sayfa'), e('https://messora.tech/en', 'en', 'Home'),
    e('https://messora.tech/pricing', 'tr', 'Fiyatlar'), e('https://messora.tech/en/pricing', 'en', 'Pricing'),
    e('https://messora.tech/en/help/campaigns', 'en', 'Campaigns'), e('https://messora.tech/legal/privacy', 'tr', 'Gizlilik'),
    e('https://messora.tech/de', 'de', 'Startseite'), e('https://messora.tech/de/pricing', 'de', 'Preise'),
  ]);
  assert.match(txt, /^# Messora\n\n> Home description\n/);
  assert.match(txt, /## Product \(English\)\n\n- \[Home\]\(https:\/\/messora\.tech\/en\): Home description\n- \[Pricing\]/);
  assert.match(txt, /## Ürün \(Türkçe\)\n\n- \[Ana sayfa\]\(https:\/\/messora\.tech\): /);
  assert.match(txt, /## Help center \(English\)\n\n- \[Campaigns\]/);
  assert.match(txt, /## Other languages\n\n- \[Messora \(Deutsch\)\]\(https:\/\/messora\.tech\/de\)\n\n## Optional\n\n### Hukuki metinler/);
  assert.doesNotMatch(txt, /Preise/);   // other languages: only their home page
  assert.equal(bare('https://messora.tech/en/help/campaigns'), '/help/campaigns');
  assert.equal(bare('https://messora.tech'), '');
});

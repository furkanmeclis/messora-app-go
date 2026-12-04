// node --test src/scripts/legal.test.ts
// The legal texts exist in every language with the same structure: the same
// documents, versions and dates, headings, clause numbers, tables, company
// tokens, code and numbers, and links to the same pages in the own language.
// Wording is a translator's work; this catches what a translation lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
// @ts-ignore: plain ES module shared with the server, without types
import { LANGS } from '../../server/i18n.mjs';

const DIR = new URL('../content/legal/', import.meta.url);
const docs = readdirSync(new URL('en/', DIR)).filter((f) => f.endsWith('.md')).sort();

function read(lang: string, file: string) {
  const [, front, body] = readFileSync(new URL(`${lang}/${file}`, DIR), 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)!;
  return { front: parse(front), body };
}

const all = (s: string, re: RegExp) => [...s.matchAll(re)].map((m) => m[1] ?? m[0]);
const sorted = (a: string[]) => [...a].sort();

/** What every language version of a document has in common, in document order where order is fixed. */
function shape(lang: string, file: string) {
  const { front, body } = read(lang, file);
  const lines = body.split('\n');
  return {
    updated: String(front.updated), version: front.version,
    headings: lines.filter((l) => /^#+ /.test(l)).map((l) => l.match(/^(#+) ([\d.]*)/)!.slice(1).join(' ')),
    clauses: all(body, /^(?:\*\*)?(\d+\.\d+(?:\.\d+)?)\.(?: |\*\*)/gm),
    tables: lines.filter((l) => l.startsWith('|')).map((l) => l.split('|').length - 2),
    bullets: lines.filter((l) => /^\s*- /.test(l)).map((l) => l.indexOf('-')),
    numbered: lines.filter((l) => /^\d+\. /.test(l)).length,
    code: sorted(all(body, /`([^`]+)`/g)),
    tokens: sorted(all(body, /\{\{(\w+)\}\}/g).filter((t) => !['marka', 'unvan'].includes(t))),
    links: sorted(all(body, /\]\(([^)]+)\)/g).map((l) => l.replace(/^\/(en|de|fr|it|es)\//, '/'))),
  };
}

test('every language has every legal document', () => {
  assert.ok(docs.length >= 11);
  for (const lang of LANGS) assert.deepEqual(readdirSync(new URL(`${lang}/`, DIR)).filter((f) => f.endsWith('.md')).sort(), docs, lang);
});

test('the translations have the structure of the English text', () => {
  for (const file of docs) {
    const en = shape('en', file);
    for (const lang of LANGS) if (lang !== 'en') assert.deepEqual(shape(lang, file), en, `${lang}/${file}`);
  }
});

test('numbers (periods, articles, laws) survive the translation', () => {
  const numbers = (lang: string, file: string) => sorted(all(read(lang, file).body, /\d+/g));
  // The Turkish text writes a few law numbers differently, so it is not compared here.
  for (const file of docs) for (const lang of LANGS) if (lang !== 'en' && lang !== 'tr') assert.deepEqual(numbers(lang, file), numbers('en', file), `${lang}/${file}`);
});

test('links stay in the language of the text', () => {
  for (const lang of LANGS) for (const file of docs) {
    for (const l of all(read(lang, file).body, /\]\((\/[^)]*)\)/g)) {
      assert.ok(lang === 'tr' ? !/^\/(en|de|fr|it|es)(\/|$)/.test(l) : l.startsWith(`/${lang}/`), `${lang}/${file}: ${l}`);
    }
  }
});

test('public texts name no server region and no database internals', () => {
  for (const lang of LANGS) for (const file of docs) {
    const { front, body } = read(lang, file);
    const hit = (JSON.stringify(front) + body).match(/frankfurt|fráncfort|francfort|francoforte|eu-central|postgres|\bredis\b|row-level|tenant_id/i);
    assert.equal(hit?.[0], undefined, `${lang}/${file}`);
  }
});

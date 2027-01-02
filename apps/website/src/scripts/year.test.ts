import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copyrightYear, showCopyrightYear } from './year.ts';

const now = new Date(2027, 0, 2);

test('a page built last year shows the current year', () => {
  const el = { textContent: '2026' };
  const asked: string[] = [];
  const root = { querySelectorAll: (s: string) => (asked.push(s), [el]) };
  showCopyrightYear(root as unknown as ParentNode, now);
  assert.equal(el.textContent, '2027');
  assert.deepEqual(asked, ['[data-year]']);
});

test('the year of the build stays when the clock of the device is behind', () => {
  assert.equal(copyrightYear('2027', new Date(2020, 5, 1)), '2027');
  assert.equal(copyrightYear('2027', now), '2027');
  assert.equal(copyrightYear('', now), '2027');
});

test('the footer writes the year of the build into the page, for the script to find', () => {
  const footer = readFileSync(new URL('../components/Footer.astro', import.meta.url), 'utf8');
  assert.match(footer, /© <span data-year>\{year\}<\/span> Messora/);
  const site = readFileSync(new URL('./site.ts', import.meta.url), 'utf8');
  assert.match(site, /^showCopyrightYear\(\);$/m);
});

// The public Market pages follow the extensions registry (extensions/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { MARKET_PAGES, marketUrl } from '../../server/market-pages.mjs';
import { REGISTRY, snapshot } from '../../scripts/market-snapshot.mjs';

const listed = Object.values(MARKET_PAGES).flat() as string[];
const registry = existsSync(REGISTRY) ? false : 'the extensions registry is not in this checkout';

test('market.json is up to date (npm run market)', { skip: registry }, async () => {
  assert.equal(readFileSync(join(import.meta.dirname, '../data/market.json'), 'utf8'), await snapshot());
});

const manifests = registry
  ? []
  : readdirSync(REGISTRY, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(REGISTRY, d.name, 'extension.yaml')))
      .map((d) => parse(readFileSync(join(REGISTRY, d.name, 'extension.yaml'), 'utf8')));

test('every published extension has a page; designs (below 1.0.0) and those of some workspaces only have none', { skip: registry }, () => {
  const published = manifests.filter((y) => !y.version.startsWith('0.') && y.rollout !== 'workspaces').map((y) => y.key);
  assert.deepEqual([...listed].sort(), published.sort());
});

test('an extension of some workspaces only is named nowhere on the site', { skip: registry }, () => {
  const hidden = manifests.filter((y) => y.rollout === 'workspaces').map((y) => y.key);
  assert.ok(hidden.length > 0);
  const root = join(import.meta.dirname, '../..');
  for (const dir of ['src', 'server', 'public']) {
    for (const f of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
      if (!f.isFile() || !/\.(astro|mjs|ts|json|md|mdx|txt|xml|html|svg)$/.test(f.name)) continue;
      const text = readFileSync(join(f.parentPath, f.name), 'utf8');
      for (const key of hidden) assert.ok(!text.includes(key), `${key} is in ${dir}/${f.name}`);
    }
  }
});

test('links: a page of its own, a part on its package’s page, the panel for an unknown one', () => {
  assert.equal(marketUrl('woocommerce', 'tr'), '/market/woocommerce');
  assert.equal(marketUrl('mcp-inbox', 'de'), '/de/market/mcp#mcp-inbox');
  assert.equal(marketUrl('automation-welcome', 'en'), '/en/market/ready-automations#automation-welcome');
  assert.equal(marketUrl('brand-new', 'fr'), 'https://app.messora.tech/market/brand-new?lang=fr');
});

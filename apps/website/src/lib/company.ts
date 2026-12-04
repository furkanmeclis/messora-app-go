// Build-time company details, as src/lib/plans.ts does for the plans:
// COMPANY_API_URL (default: the live app API; `file:<path>` reads a local
// fixture; `off` leaves every field unset). Without an answer every field is
// unset too. The result is written to /company-snapshot.json, which the Node
// server uses until it has the live data (server/live-pages.mjs).
import { readFile } from 'node:fs/promises';
// @ts-ignore plain ES module shared with the server
import * as core from '../../server/company-core.mjs';

async function load(): Promise<Record<string, string | null>> {
  const url = process.env.COMPANY_API_URL || core.COMPANY_API_URL;
  if (url === 'off') return core.emptyCompany();
  try {
    const json = url.startsWith('file:')
      ? JSON.parse(await readFile(url.slice(5), 'utf8'))
      : await (await fetch(url, { signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } })).json();
    const c = core.normalizeCompany(json);
    if (c) return c;
    console.warn(`[company] unexpected response from ${url}; building with placeholders`);
  } catch (e) {
    console.warn(`[company] ${url} unreachable (${(e as Error).message}); building with placeholders`);
  }
  return core.emptyCompany();
}

export const companyData = await load();
export const C = core;

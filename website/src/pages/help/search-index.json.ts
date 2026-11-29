// The Turkish help center search index (src/scripts/help-search.ts).
import type { APIRoute } from 'astro';
import { helpIndex } from '../../lib/help';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await helpIndex('tr')), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });

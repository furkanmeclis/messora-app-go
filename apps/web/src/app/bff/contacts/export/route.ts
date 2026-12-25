import type { NextRequest } from 'next/server';
import { isLocale } from '@/i18n/config';
import { contactParams, parseContactFilters } from '@/lib/contact-filters';
import { streamDownload } from '@/lib/server/stream';

/**
 * Downloads the contacts matching the list filters as CSV or Excel. The API
 * checks `contacts.export` and streams the rows; only known filters are
 * passed on.
 */
export async function GET(req: NextRequest) {
    const sp = req.nextUrl.searchParams;
    const q = contactParams(parseContactFilters(sp));
    q.set('format', sp.get('format') === 'xlsx' ? 'xlsx' : 'csv');
    // The file is for the person who downloads it.
    const lang = sp.get('lang');
    if (isLocale(lang)) q.set('lang', lang);
    return streamDownload(req, `/contact-exports?${q}`);
}

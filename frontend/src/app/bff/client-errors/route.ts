import { NextResponse, type NextRequest } from 'next/server';
import { requestHost } from '@/lib/host';
import { api } from '@/lib/server/api';

/** Larger reports are dropped (the reporter caps message and stack). */
const MAX_BYTES = 16 * 1024;
const KINDS = new Set(['unhandled', 'rejection', 'boundary']);

const done = () => new NextResponse(null, { status: 204 });

const text = (v: unknown, max: number) =>
    typeof v === 'string' ? v.slice(0, max) : '';

/**
 * Takes an unhandled browser error from this origin's pages
 * (components/error-reporter) to the API's error tracking (BFF-only
 * POST /api/v1/client-errors). It answers 204 whatever happens: the
 * reporter never retries and never learns more than that.
 */
export async function POST(req: NextRequest) {
    try {
        const host = requestHost(req.headers);
        const origin = req.headers.get('origin');
        const site = req.headers.get('sec-fetch-site');
        if (site && site !== 'same-origin') return done();
        if (origin) {
            let o: string | null = null;
            try {
                o = new URL(origin).host.toLowerCase();
            } catch {
                return done();
            }
            if (!host || o !== host) return done();
        }
        const len = Number(req.headers.get('content-length') ?? '0');
        if (len > MAX_BYTES) return done();
        const raw = await req.text();
        if (raw.length > MAX_BYTES) return done();
        const v = JSON.parse(raw) as Record<string, unknown>;
        const kind =
            typeof v.kind === 'string' && KINDS.has(v.kind) ? v.kind : '';
        const message = text(v.message, 1000).trim();
        if (!kind || !message) return done();
        // The path only: a query string may carry tokens.
        const path = text(v.path, 300).split(/[?#]/)[0];
        await api('/client-errors', {
            method: 'POST',
            auth: 'none',
            timeoutMs: 3000,
            body: {
                kind,
                message,
                stack: text(v.stack, 8000),
                path,
                release: process.env.MESSORA_VERSION || undefined,
            },
        });
    } catch {
        // Best effort.
    }
    return done();
}

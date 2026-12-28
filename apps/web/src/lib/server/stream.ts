import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';
import { apiErrorText } from '@/i18n/api-error';
import { getLocale, getT } from '@/i18n/server';
import { validationMessage } from '@/i18n/validation';
import { serverConfig } from './config';
import { getPlatformToken, getSessionToken } from './session';
import { forwardHost } from './tenant-host';

/** Headers of a file download that the browser may see. */
const PASS = [
    'content-type',
    'content-length',
    'content-disposition',
    'last-modified',
    'cache-control',
];

/** Further headers of a file that is shown (a picture, a video's range). */
const PASS_SHOWN = ['etag', 'content-range', 'accept-ranges'];

/** Request headers the API needs to answer with 304 or a part of a file. */
const ASK_SHOWN = ['if-none-match', 'range', 'if-range'];

/**
 * Only the panel itself may call these routes: a cross-site page must not
 * trigger an upload or a download with the user's cookie.
 */
function crossSite(req: NextRequest): boolean {
    const site = req.headers.get('sec-fetch-site');
    return !!site && site !== 'same-origin' && site !== 'none';
}

async function apiHeaders(
    req: NextRequest,
    auth: 'session' | 'platform' = 'session',
): Promise<Headers | null> {
    const token =
        auth === 'platform'
            ? await getPlatformToken()
            : await getSessionToken();
    if (!token) return null;
    const { bffSharedSecret } = serverConfig();
    const h = new Headers({
        'X-Messora-BFF': bffSharedSecret,
        'X-Request-ID': crypto.randomUUID(),
        Authorization: `Bearer ${token}`,
    });
    forwardHost(req.headers, h);
    const xff = req.headers.get('x-forwarded-for');
    if (xff) h.set('X-Forwarded-For', xff.split(',').pop()!.trim());
    const ua = req.headers.get('user-agent');
    if (ua) h.set('User-Agent', ua.slice(0, 512));
    return h;
}

function plain(status: number, text: string) {
    return new NextResponse(text, {
        status,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

/** The error's message in the user's language, for a failed download. */
async function errorText(res: Response): Promise<string> {
    const body = (await res.json().catch(() => null)) as {
        error?: {
            code?: string;
            message?: string;
            details?: { field?: string; message?: string }[];
        };
    } | null;
    return body?.error?.message
        ? apiErrorText(
              await getLocale(),
              body.error.code ?? '',
              body.error.message,
              body.error.details,
          )
        : (await getT())('errors.UNEXPECTED_RESPONSE');
}

/**
 * The API's JSON error with its message (and its details') in the user's
 * language; the code and everything else stay.
 */
async function localizedError(text: string): Promise<string> {
    const locale = await getLocale();
    try {
        const body = JSON.parse(text) as {
            error?: {
                code?: string;
                message?: string;
                details?: { field?: string; message?: string }[];
            };
        };
        if (!body.error?.message) return text;
        body.error.message = apiErrorText(
            locale,
            body.error.code ?? '',
            body.error.message,
            body.error.details,
        );
        for (const d of body.error.details ?? []) {
            if (d.message) d.message = validationMessage(locale, d.message);
        }
        return JSON.stringify(body);
    } catch {
        return text;
    }
}

/** The panel's own JSON error, in the user's language and the API's shape. */
async function failure(
    status: number,
    code: 'FORBIDDEN' | 'UNAUTHORIZED' | 'VALIDATION_ERROR' | 'API_UNREACHABLE',
    detail?: { key: 'fileTooLarge' | 'fileEmpty' | 'textTooLong'; mb?: number },
) {
    const t = await getT();
    const message = detail
        ? t(`common.${detail.key}`, { mb: detail.mb ?? 0 })
        : t(`errors.${code === 'UNAUTHORIZED' ? 'SESSION_INVALID' : code}`);
    return NextResponse.json(
        { error: { code, message, details: [] }, meta: {} },
        { status, headers: { 'Cache-Control': 'no-store' } },
    );
}

/**
 * Streams a file from the Go API (`path` below /api/v1) to the browser with
 * the user's session. Nothing is buffered, so large exports start at once.
 *
 * The browser keeps nothing (`no-store`), unless the file is one the panel
 * shows (`shown`: pictures, video, audio): then the API's own Cache-Control
 * and ETag pass, and ranges and 304 work (docs/STORAGE.md).
 */
export async function streamDownload(
    req: NextRequest,
    path: string,
    auth: 'session' | 'platform' = 'session',
    { shown = false }: { shown?: boolean } = {},
): Promise<NextResponse> {
    if (crossSite(req)) return plain(403, 'Forbidden');
    const h = await apiHeaders(req, auth);
    if (!h) return plain(401, (await getT())('errors.SESSION_INVALID'));
    for (const k of shown ? ASK_SHOWN : []) {
        const v = req.headers.get(k);
        if (v) h.set(k, v);
    }
    let res: Response;
    try {
        res = await fetch(`${serverConfig().apiInternalUrl}/api/v1${path}`, {
            headers: h,
            cache: 'no-store',
            signal: req.signal,
        });
    } catch {
        return plain(503, (await getT())('errors.API_UNREACHABLE'));
    }
    const unchanged = shown && res.status === 304;
    if (!unchanged && (!res.ok || !res.body)) {
        const status = [
            400,
            401,
            402,
            403,
            404,
            409,
            422,
            ...(shown ? [416] : []),
        ].includes(res.status)
            ? res.status
            : 502;
        return plain(status, await errorText(res));
    }
    const out = new Headers();
    for (const k of shown ? [...PASS, ...PASS_SHOWN] : PASS) {
        const v = res.headers.get(k);
        if (v) out.set(k, v);
    }
    if (!shown || !out.has('cache-control')) {
        out.set('Cache-Control', 'no-store');
    }
    out.set('X-Content-Type-Options', 'nosniff');
    out.set('Content-Security-Policy', "default-src 'none'; sandbox");
    return new NextResponse(unchanged ? null : res.body, {
        status: shown ? res.status : 200,
        headers: out,
    });
}

/**
 * Streams the request body (a file) to the Go API and returns its JSON
 * answer, so the browser sees the usual envelope and error details (errors
 * in the user's language). The body is never held in memory.
 */
export async function streamUpload(
    req: NextRequest,
    path: string,
    maxBytes: number,
    method: 'POST' | 'PUT' = 'POST',
    auth: 'session' | 'platform' = 'session',
): Promise<NextResponse> {
    if (crossSite(req)) return failure(403, 'FORBIDDEN');
    const h = await apiHeaders(req, auth);
    if (!h) {
        return failure(401, 'UNAUTHORIZED');
    }
    const length = Number(req.headers.get('content-length') ?? '0');
    if (length > maxBytes) {
        return failure(413, 'VALIDATION_ERROR', {
            key: 'fileTooLarge',
            mb: Math.round(maxBytes / 1024 / 1024),
        });
    }
    if (!req.body) {
        return failure(422, 'VALIDATION_ERROR', { key: 'fileEmpty' });
    }
    h.set(
        'Content-Type',
        req.headers.get('content-type') || 'application/octet-stream',
    );
    if (length > 0) h.set('Content-Length', String(length));
    h.set('Accept', 'application/json');
    let res: Response;
    try {
        res = await fetch(`${serverConfig().apiInternalUrl}/api/v1${path}`, {
            method,
            headers: h,
            body: req.body,
            cache: 'no-store',
            signal: req.signal,
            // Required by Node's fetch to send a streamed body.
            duplex: 'half',
        } as RequestInit & { duplex: 'half' });
    } catch {
        return failure(503, 'API_UNREACHABLE');
    }
    const text = await res.text();
    return new NextResponse(res.ok ? text : await localizedError(text), {
        status: res.status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

/**
 * Posts a small JSON body to the Go API and streams its server-sent events
 * back unbuffered (the AI assistant's runs). A run the API refuses before
 * it starts answers with its usual JSON error and status. Closing the
 * browser's request closes the API's, which cancels the run.
 */
export async function streamEvents(
    req: NextRequest,
    path: string,
): Promise<NextResponse> {
    if (crossSite(req)) return failure(403, 'FORBIDDEN');
    const h = await apiHeaders(req);
    if (!h) return failure(401, 'UNAUTHORIZED');
    const body = await req.text();
    if (body.length > 64 * 1024) {
        return failure(413, 'VALIDATION_ERROR', { key: 'textTooLong' });
    }
    h.set('Content-Type', 'application/json');
    h.set('Accept', 'text/event-stream');
    let res: Response;
    try {
        res = await fetch(`${serverConfig().apiInternalUrl}/api/v1${path}`, {
            method: 'POST',
            headers: h,
            body,
            cache: 'no-store',
            signal: req.signal,
        });
    } catch {
        return failure(503, 'API_UNREACHABLE');
    }
    const type = res.headers.get('content-type') ?? '';
    if (!type.startsWith('text/event-stream') || !res.body) {
        return new NextResponse(await localizedError(await res.text()), {
            status: res.status,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
            },
        });
    }
    return new NextResponse(res.body, {
        status: 200,
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store, no-transform',
            'X-Accel-Buffering': 'no',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

export const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

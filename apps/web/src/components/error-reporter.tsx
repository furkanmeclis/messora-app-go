'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { useT } from '@/i18n/client';
import { isNetworkNoise, isStaleBuild } from '@/lib/client-error';

/*
 * Unhandled browser errors go to Messora's own error tracking (platform
 * admin panel → Errors) through the BFF (/bff/client-errors → the API's
 * BFF-only POST /api/v1/client-errors). Only the path is sent, never the
 * query string; the API scrubs messages and stacks again before storing.
 */

export type ClientErrorKind = 'unhandled' | 'rejection' | 'boundary';

const ENDPOINT = '/bff/client-errors';
/** At most this many reports per page load. */
const MAX_REPORTS = 10;
const seen = new Set<string>();
let sent = 0;

function describe(reason: unknown): { message: string; stack: string } {
    if (reason instanceof Error) {
        return {
            message: `${reason.name}: ${reason.message}`,
            stack: reason.stack ?? '',
        };
    }
    if (typeof reason === 'string') return { message: reason, stack: '' };
    try {
        return { message: JSON.stringify(reason) ?? String(reason), stack: '' };
    } catch {
        return { message: String(reason), stack: '' };
    }
}

/** Reports one error (deduplicated, bounded per page load). Never throws. */
export function reportClientError(kind: ClientErrorKind, reason: unknown) {
    try {
        if (typeof window === 'undefined' || sent >= MAX_REPORTS) return;
        // A request the network dropped is not a bug (see isNetworkNoise).
        // Neither is a tab that was open during a deploy (isStaleBuild).
        if (isNetworkNoise(reason) || isStaleBuild(reason)) return;
        const { message, stack: own } = describe(reason);
        // A failed server render arrives without its message; the digest
        // finds the server's report of it (instrumentation.ts).
        const digest = (reason as { digest?: unknown } | null)?.digest;
        const stack =
            typeof digest === 'string' ? `digest ${digest}\n${own}` : own;
        const msg = (message || 'Unknown error').slice(0, 1000);
        const key = `${kind}|${msg}|${stack.slice(0, 200)}`;
        if (seen.has(key)) return;
        seen.add(key);
        sent++;
        const body = JSON.stringify({
            kind,
            message: msg,
            stack: stack.slice(0, 8000),
            path: window.location.pathname.slice(0, 300),
        });
        // keepalive lets a report leave while the page unloads.
        void fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            keepalive: body.length < 60_000,
            credentials: 'same-origin',
        }).catch(() => undefined);
    } catch {
        // Reporting must never cause another error.
    }
}

/**
 * Listens for window errors and unhandled promise rejections. When the tab
 * is older than the server, the user is asked to reload: the click that
 * failed will keep failing, and a forced reload could lose typed text.
 */
export function ErrorReporter() {
    const t = useT();
    useEffect(() => {
        const handle = (kind: ClientErrorKind, reason: unknown) => {
            if (!isStaleBuild(reason)) return reportClientError(kind, reason);
            toast.info(t('common.updated.title'), {
                id: 'stale-build',
                description: t('common.updated.body'),
                duration: Infinity,
                action: {
                    label: t('common.updated.reload'),
                    onClick: () => window.location.reload(),
                },
            });
        };
        const onError = (e: ErrorEvent) =>
            handle('unhandled', e.error ?? e.message);
        const onRejection = (e: PromiseRejectionEvent) =>
            handle('rejection', e.reason);
        window.addEventListener('error', onError);
        window.addEventListener('unhandledrejection', onRejection);
        return () => {
            window.removeEventListener('error', onError);
            window.removeEventListener('unhandledrejection', onRejection);
        };
    }, [t]);
    return null;
}

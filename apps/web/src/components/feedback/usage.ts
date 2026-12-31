'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { OPEN_EVENT } from '@/components/assistant/events';
import { moduleOfPath } from '@/lib/feedback';

const EVERY_MS = 5 * 60_000;

/**
 * Counts how often each module is opened and sends the numbers every few
 * minutes and when the page is left: nothing else, and nothing that a page
 * would wait for.
 */
export function useModuleUsage(on: boolean) {
    const path = usePathname();
    const counts = useRef<Record<string, number>>({});
    const last = useRef<string | null>(null);

    useEffect(() => {
        const opened = moduleOfPath(path);
        if (on && opened && opened !== last.current)
            counts.current[opened] = (counts.current[opened] ?? 0) + 1;
        last.current = opened;
    }, [on, path]);

    useEffect(() => {
        if (!on) return;
        const flush = () => {
            if (Object.keys(counts.current).length === 0) return;
            const body = JSON.stringify({ modules: counts.current });
            counts.current = {};
            // Also while the page goes away; what is lost is lost.
            void fetch('/bff/module-usage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                keepalive: true,
            }).catch(() => {});
        };
        const hidden = () => {
            if (document.visibilityState === 'hidden') flush();
        };
        const assistant = () => {
            counts.current['ai-assistant'] =
                (counts.current['ai-assistant'] ?? 0) + 1;
        };
        const timer = setInterval(flush, EVERY_MS);
        document.addEventListener('visibilitychange', hidden);
        window.addEventListener(OPEN_EVENT, assistant);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', hidden);
            window.removeEventListener(OPEN_EVENT, assistant);
            flush();
        };
    }, [on]);
}

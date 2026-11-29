'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useT } from '@/i18n/client';
import { notify } from '@/components/notify';
import { resolveRecord, takeDeepLink } from '@/lib/deep-link';
import type { ActionResult } from '@/lib/types';

/**
 * Opens a create dialog when the page was opened with ?<name>=1 (the
 * command palette's quick actions link to e.g. /contacts?new=1), then
 * drops the parameter so a reload or the back button does not open it
 * again.
 */
export function useOpenFromQuery(open: (o: boolean) => void, name = 'new') {
    useEffect(() => {
        const url = new URL(window.location.href);
        if (url.searchParams.get(name) !== '1') return;
        url.searchParams.delete(name);
        window.history.replaceState(window.history.state, '', url);
        open(true);
    }, [open, name]);
}

/**
 * Opens a record when the page was opened with ?id=<uuid> (search results
 * link to e.g. /templates?id=…), then drops the parameter. The record is
 * looked up in the page's rows (find) and, when they do not hold it (a
 * capped or filtered list), by id through load. Only a missing record
 * (no row, and the API answers 404) shows the "not found" toast; another
 * failure shows the API's error. Without load the rows are the whole list.
 */
export function useOpenRecordFromQuery<T>(
    find: (id: string) => T | undefined,
    open: (record: T) => void,
    load?: (id: string) => Promise<ActionResult<T>>,
) {
    const t = useT();
    // The latest callbacks, so the link is taken once on mount and a slow
    // load still opens the record after the rows refreshed.
    const latest = useRef({ find, open, load, t });
    useEffect(() => {
        latest.current = { find, open, load, t };
    });
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    useEffect(() => {
        const link = takeDeepLink(window.location.href);
        if (!link) return;
        window.history.replaceState(window.history.state, '', link.url);
        const notFound = () => toast.error(latest.current.t('search.notFound'));
        const id = link.id;
        if (!id) return void notFound();
        void resolveRecord(
            id,
            (x) => latest.current.find(x),
            latest.current.load,
        ).then((r) => {
            if (!mounted.current) return;
            if (r.kind === 'found') latest.current.open(r.record);
            else if (r.kind === 'missing') notFound();
            else notify(r.result);
        });
    }, []);
}

'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { useT } from '@/i18n/client';
import { takeDeepLink } from '@/lib/deep-link';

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
 * link to e.g. /templates?id=…), then drops the parameter. open returns
 * false when the list does not hold the record (deleted, filtered out or
 * not visible to the user): the list stays and a "not found" toast shows.
 */
export function useOpenRecordFromQuery(open: (id: string) => boolean) {
    const t = useT();
    useEffect(() => {
        const link = takeDeepLink(window.location.href);
        if (!link) return;
        window.history.replaceState(window.history.state, '', link.url);
        if (!link.id || !open(link.id)) toast.error(t('search.notFound'));
    }, [open, t]);
}

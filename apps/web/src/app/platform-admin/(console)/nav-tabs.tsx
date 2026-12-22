'use client';

import { usePathname } from 'next/navigation';
import { TabNav } from '@/components/tab-nav';
import { useT } from '@/i18n/client';
import { activeItem } from './nav';

/**
 * The tabs of the current nav item (nav.ts `pages`), under the page title.
 * Nothing for an item without tabs. The capability filter does not matter
 * here: no item shown only with a capability has tabs.
 */
export function NavTabs() {
    const t = useT();
    const pathname = usePathname();
    const hit = activeItem(pathname, { techProvider: true });
    if (!hit?.item.pages) return null;
    return (
        <TabNav
            className="mt-5"
            label={t(hit.item.label)}
            items={hit.item.pages.map((p) => ({
                href: p.href,
                label: t(p.label),
                active: p.href === hit.tab?.href,
            }))}
        />
    );
}

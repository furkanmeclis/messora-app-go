'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { searchAPI, sectionOf } from '@/lib/sections';

/**
 * Fumadocs' providers; search runs over the reference the visitor is in
 * (each reference has its own search route).
 */
export function Providers({
    nonce,
    children,
}: {
    nonce: string | undefined;
    children: ReactNode;
}) {
    const section = sectionOf(usePathname());
    return (
        <RootProvider
            theme={{ nonce }}
            search={{ options: { api: searchAPI(section) } }}
        >
            {children}
        </RootProvider>
    );
}

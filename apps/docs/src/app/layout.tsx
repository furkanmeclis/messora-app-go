import { RootProvider } from 'fumadocs-ui/provider/next';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cspNonce } from '@/lib/host';
import './global.css';

/**
 * Defaults for every page: not indexed (the home page overrides it, see
 * [[...slug]]/page.tsx).
 */
export const metadata: Metadata = {
    title: { default: 'Messora API reference', template: '%s · Messora API' },
    description:
        'WhatsApp messages, contacts, campaigns, the shared inbox and webhooks from your own systems.',
    robots: { index: false, follow: true },
};

/** Search runs on this app's own route (below the base path). */
const SEARCH_API = '/docs/api/api/search';

export default async function RootLayout({
    children,
}: {
    children: ReactNode;
}) {
    const nonce = await cspNonce();
    return (
        <html lang="en" suppressHydrationWarning>
            <body className="flex min-h-screen flex-col font-sans">
                <RootProvider
                    theme={{ nonce }}
                    search={{ options: { api: SEARCH_API } }}
                >
                    {children}
                </RootProvider>
            </body>
        </html>
    );
}

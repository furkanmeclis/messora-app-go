import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { cspNonce } from '@/lib/host';
import './global.css';

/**
 * Defaults for every page: not indexed (each reference's home page
 * overrides it, see components/reference.tsx).
 */
export const metadata: Metadata = {
    title: { default: 'Messora API reference', template: '%s · Messora API' },
    description:
        'WhatsApp messages, contacts, campaigns, the shared inbox and webhooks from your own systems.',
    robots: { index: false, follow: true },
};

export default async function RootLayout({
    children,
}: {
    children: ReactNode;
}) {
    const nonce = await cspNonce();
    return (
        <html lang="en" suppressHydrationWarning>
            <body className="flex min-h-screen flex-col font-sans">
                <Providers nonce={nonce}>{children}</Providers>
            </body>
        </html>
    );
}

import type { Metadata, Viewport } from 'next';
import { ErrorReporter } from '@/components/error-reporter';
import { ServiceWorkerCleanup } from '@/components/service-worker-cleanup';
import { headers } from 'next/headers';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { I18nProvider } from '@/i18n/client';
import { getLocale, getT } from '@/i18n/server';
import { getAppearance } from '@/lib/server/appearance';
import './globals.css';

// Every page is rendered per request: pages depend on the session, and the
// CSP nonce changes on each response.
export const dynamic = 'force-dynamic';

/** A phone's keyboard makes the page shorter instead of covering it. */
export const viewport: Viewport = { interactiveWidget: 'resizes-content' };

export async function generateMetadata(): Promise<Metadata> {
    const { organization_name: org, logo } = await getAppearance();
    // The version changes with the logo, so browsers refetch it. Browsers
    // keep a tab icon per address: a new Messora mark needs a new version.
    const v = encodeURIComponent(logo?.version ?? 'messora-2');
    const banner = (await headers()).get('x-app-banner');
    return {
        title: { default: org, template: `%s · ${org}` },
        icons: {
            icon: [
                {
                    url: `/bff/favicon?v=${v}`,
                    type: logo?.content_type ?? 'image/svg+xml',
                },
            ],
        },
        description: (await getT())('common.appDescription'),
        robots: { index: false, follow: false },
        // Safari's Smart App Banner (set by the proxy on workspace hosts).
        ...(banner ? { other: { 'apple-itunes-app': banner } } : {}),
    };
}

export default async function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [nonce, locale] = await Promise.all([
        headers().then((h) => h.get('x-nonce') ?? undefined),
        getLocale(),
    ]);
    return (
        <html lang={locale} className="font-sans" suppressHydrationWarning>
            <body className="antialiased">
                <ThemeProvider nonce={nonce}>
                    <I18nProvider locale={locale}>
                        <ServiceWorkerCleanup />
                        <ErrorReporter />
                        <TooltipProvider>{children}</TooltipProvider>
                        {/* Not at the bottom: the reply box and most save
                            buttons are there. */}
                        <Toaster
                            richColors
                            position="top-center"
                            offset={{ top: 64 }}
                            mobileOffset={{ top: 64 }}
                        />
                    </I18nProvider>
                </ThemeProvider>
            </body>
        </html>
    );
}

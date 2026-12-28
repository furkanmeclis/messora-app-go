import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { ConfirmProvider } from '@/components/confirm';
import { DisplayPreferences } from '@/components/display-preferences';
import { RealtimeProvider } from '@/components/realtime';
import { getLocale } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminHeader } from './admin-header';
import { AdminShortcuts } from './admin-shortcuts';
import type { NavContext } from './nav';
import { PlatformSidebar } from './sidebar';

/** Whether Tech Provider is switched on (its tracking page shows then). */
async function navContext(): Promise<NavContext> {
    try {
        const r = await papi<Schemas['PlatformOnboardingStats']>(
            '/platform/tech-provider/onboarding-stats',
        );
        return { techProvider: r.data.enabled };
    } catch {
        return { techProvider: false };
    }
}

/** The signed-in part of the platform admin panel (two-factor required). */
export default async function ConsoleLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [me, locale, nav] = await Promise.all([
        requirePlatformMe(),
        getLocale(),
        navContext(),
    ]);
    return (
        <RealtimeProvider channels={[]} identity={me.admin.id}>
            <SidebarProvider>
                <PlatformSidebar admin={me.admin} nav={nav} />
                <SidebarInset>
                    <AdminHeader
                        email={me.admin.email}
                        locale={locale}
                        nav={nav}
                    />
                    <AdminShortcuts nav={nav} />
                    <ConfirmProvider>
                        <DisplayPreferences
                            timeZone="Europe/Istanbul"
                            locale={locale}
                        >
                            <div className="w-full min-w-0 flex-1 px-4 py-5 md:px-6 md:py-6 xl:px-8">
                                {children}
                            </div>
                        </DisplayPreferences>
                    </ConfirmProvider>
                </SidebarInset>
            </SidebarProvider>
        </RealtimeProvider>
    );
}

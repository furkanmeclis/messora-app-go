import type { Metadata } from 'next';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { requireMe } from '@/lib/server/auth';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.notifications.title') };
}

/**
 * Settings → Notifications. Preferences are per person (Phase 18 P6 adds
 * them to the account); this entry points there.
 */
export default async function NotificationSettingsPage() {
    await requireMe();
    const t = await getT();
    return (
        <>
            <SettingsHeading page="notifications" />
            <div className="flex max-w-3xl flex-col items-start gap-4 rounded-2xl border bg-card p-6 shadow-xs sm:flex-row sm:items-center">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Bell className="size-5" />
                </span>
                <p className="flex-1 text-sm text-muted-foreground">
                    {t('settingsNav.pages.notifications.body')}
                </p>
                <Button asChild variant="outline">
                    <Link href="/account/profile">
                        {t('settingsNav.pages.notifications.open')}
                    </Link>
                </Button>
            </div>
        </>
    );
}

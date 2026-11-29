import { UnsavedGuard } from '@/components/unsaved-guard';
import { requireMe } from '@/lib/server/auth';
import { settingsNavFor } from '@/lib/settings-nav';
import { SettingsNav } from './settings-tabs';

/**
 * The settings area (Phase 18 P3): its own grouped navigation beside the
 * page. Each page renders its own heading; unsaved changes are guarded.
 */
export default async function SettingsLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const me = await requireMe();
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10">
            <SettingsNav groups={settingsNavFor(me)} />
            <div className="min-w-0">
                <UnsavedGuard>{children}</UnsavedGuard>
            </div>
        </div>
    );
}

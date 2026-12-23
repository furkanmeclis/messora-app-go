import { UnsavedGuard } from '@/components/unsaved-guard';
import { api } from '@/lib/server/api';
import { can, requireMe } from '@/lib/server/auth';
import { settingsNavFor } from '@/lib/settings-nav';
import type { Schemas } from '@/lib/types';
import { SettingsNav } from './settings-tabs';

/**
 * The settings area: its own grouped navigation beside the
 * page. Each page renders its own heading; unsaved changes are guarded.
 */
export default async function SettingsLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const me = await requireMe();
    // Pages of extensions show while the extension is installed, Invites
    // while the invite programme runs.
    const installed: string[] = [];
    if (can(me, 'iys.read')) {
        const st = await api<Schemas['IysStatus']>('/iys/status')
            .then((r) => r.data)
            .catch(() => null);
        if (st && st.extension.state !== 'not_installed' && st.extension.state)
            installed.push('iys');
    }
    if (can(me, 'settings.read')) {
        const referrals = await api<Schemas['ReferralOverview']>('/referrals')
            .then((r) => r.data)
            .catch(() => null);
        if (referrals?.enabled) installed.push('referrals');
    }
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10">
            <SettingsNav groups={settingsNavFor(me, installed)} />
            <div className="min-w-0">
                <UnsavedGuard>{children}</UnsavedGuard>
            </div>
        </div>
    );
}

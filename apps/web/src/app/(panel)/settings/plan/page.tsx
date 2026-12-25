import type { Metadata } from 'next';
import { getLocale, getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { ExtensionsSection, type InstalledRow } from './extensions-section';
import { PlanPage } from './plan-client';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('plans.title') };
}

/**
 * The installed extensions with their offer (source, cost, renewal), for
 * a member who may open the Market; null otherwise or when the Market
 * cannot be read.
 */
async function installedExtensions(
    allowed: boolean,
): Promise<InstalledRow[] | null> {
    if (!allowed) return null;
    const locale = await getLocale();
    try {
        const [catalogue, installed] = await Promise.all([
            api<Schemas['Extension'][]>(`/extensions?lang=${locale}`),
            api<Schemas['InstalledExtension'][]>(
                `/extension-installations?lang=${locale}`,
            ),
        ]);
        const byKey = new Map(catalogue.data.map((e) => [e.key, e]));
        return installed.data.map((i) => {
            const e = byKey.get(i.key);
            return {
                key: i.key,
                name: i.name,
                icon_svg: i.icon_svg,
                free: e?.free ?? true,
                offer: e?.offer,
            };
        });
    } catch {
        return null;
    }
}

export default async function PlanSettingsPage() {
    const me = await requirePermission('settings.read');
    const [overview, plans, extensions] = await Promise.all([
        api<Schemas['PlanOverview']>('/plan').then((r) => r.data),
        api<Schemas['CatalogPlan'][]>('/plan/catalog').then((r) => r.data),
        installedExtensions(can(me, 'extensions.manage')),
    ]);
    return (
        <>
            <SettingsHeading page="plan" />
            <div className="max-w-6xl">
                <PlanPage
                    overview={overview}
                    plans={plans}
                    canRequest={can(me, 'settings.update') && !me.support}
                    extensions={me.tenant?.plan?.extensions}
                    canInstall={can(me, 'extensions.manage')}
                />
                {extensions && (
                    <div className="mt-6">
                        <ExtensionsSection rows={extensions} />
                    </div>
                )}
            </div>
        </>
    );
}

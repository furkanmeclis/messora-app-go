import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { CodesClient } from './codes-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('codes.admin.title') };
}

/** Discount and bonus codes: codes, batches, redemptions and totals. */
export default async function CodesPage() {
    const [stats, codes, batches, redemptions, plans, catalogue, extensions] =
        await Promise.all([
            papi<Schemas['PromoStats']>('/platform/billing/codes/stats').then(
                (r) => r.data,
            ),
            papi<Schemas['PromoCode'][]>(
                '/platform/billing/codes?limit=1000',
            ).then((r) => r.data),
            papi<Schemas['PromoBatch'][]>(
                '/platform/billing/code-batches',
            ).then((r) => r.data),
            papi<Schemas['PromoRedemption'][]>(
                '/platform/billing/code-redemptions?limit=1000',
            ).then((r) => r.data),
            papi<Schemas['PlatformPlan'][]>('/platform/plans').then(
                (r) => r.data,
            ),
            papi<Schemas['PlatformEntitlementCatalogue']>(
                '/platform/entitlements/catalogue',
            ).then((r) => r.data),
            papi<Schemas['PlatformExtension'][]>('/platform/extensions').then(
                (r) => r.data,
            ),
        ]);
    return (
        <CodesClient
            stats={stats}
            codes={codes}
            batches={batches}
            redemptions={redemptions}
            plans={plans.map((p) => ({
                key: p.key,
                name_tr: p.name_tr,
                name_en: p.name_en,
            }))}
            features={catalogue.features
                .filter((f) => f.status === 'available')
                .map((f) => f.key)}
            extensions={extensions.map((e) => ({ key: e.key, name: e.name }))}
        />
    );
}

import type { Metadata } from 'next';
import { Gem } from 'lucide-react';
import { getT } from '@/i18n/server';
import { editableFeatures } from '@/lib/plan-editor';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { PlansClient } from './plans-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('plans.admin.plans.title') };
}

/** The plan catalogue: limits, features, list prices and visibility. */
export default async function PlatformPlansPage() {
    const [t, plans, catalogue] = await Promise.all([
        getT(),
        papi<Schemas['PlatformPlan'][]>('/platform/plans').then((r) => r.data),
        papi<Schemas['PlatformEntitlementCatalogue']>(
            '/platform/entitlements/catalogue',
        ).then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<Gem />}
            title={t('plans.admin.plans.title')}
            description={t('plans.admin.plans.description')}
        >
            <PlansClient
                plans={plans}
                features={editableFeatures(catalogue.features)}
            />
        </AdminListPage>
    );
}

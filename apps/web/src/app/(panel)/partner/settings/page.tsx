import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { hasFeature } from '@/lib/plan';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import {
    ConnectCard,
    NumbersCard,
    TariffCard,
    ThresholdCard,
} from './settings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.settings.title') };
}

/** The tariff and company-name mapping, the default threshold, the
 * notification numbers and where the API keys and webhooks live. */
export default async function PartnerSettingsPage() {
    const me = await requirePermission('partner.read');
    const [t, templates, settings, numbers] = await Promise.all([
        getT(),
        api<Schemas['PartnerTemplate'][]>('/partner/templates').then(
            (r) => r.data,
        ),
        api<Schemas['PartnerSettings']>('/partner/settings').then(
            (r) => r.data,
        ),
        api<Schemas['PartnerNumber'][]>('/partner/numbers').then((r) => r.data),
    ]);
    const manage = can(me, 'partner.manage');
    return (
        <>
            <PageHeading
                title={t('provider.settings.title')}
                description={t('provider.settings.description')}
            />
            <div className="space-y-6">
                <TariffCard templates={templates} manage={manage} />
                <div className="grid gap-6 xl:grid-cols-2">
                    <ThresholdCard
                        key={`${settings.credit_low_threshold}-${settings.failed_alert_threshold}`}
                        threshold={settings.credit_low_threshold ?? null}
                        failed={settings.failed_alert_threshold ?? null}
                        manage={manage}
                    />
                    <NumbersCard
                        numbers={numbers}
                        canChange={can(me, 'channels.read')}
                    />
                </div>
                <ConnectCard
                    keys={can(me, 'api_keys.manage')}
                    webhooks={can(me, 'webhooks.manage')}
                    keysReady={hasFeature(me, 'public_api')}
                    webhooksReady={hasFeature(me, 'webhooks')}
                />
            </div>
        </>
    );
}

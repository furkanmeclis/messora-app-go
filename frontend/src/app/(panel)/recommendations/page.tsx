import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requireMe } from '@/lib/server/auth';
import { isIndustry } from '@/lib/sector-guide';
import type { Schemas, Settings, WhatsAppAccount } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { RecommendationsClient } from './recommendations-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('guide.title') };
}

/** "Suggestions for your sector": the setup wizard's guide, any time. */
export default async function RecommendationsPage() {
    const me = await requireMe();
    const t = await getT();
    const [settings, presets, accounts] = await Promise.all([
        can(me, 'settings.read')
            ? api<Settings>('/settings')
                  .then((r) => r.data)
                  .catch(() => null)
            : Promise.resolve(null),
        can(me, 'automations.read')
            ? api<Schemas['AutomationPreset'][]>('/automations/presets')
                  .then((r) => r.data)
                  .catch(() => [] as Schemas['AutomationPreset'][])
            : Promise.resolve([] as Schemas['AutomationPreset'][]),
        can(me, 'channels.read')
            ? api<WhatsAppAccount[]>('/channels/accounts')
                  .then((r) => r.data)
                  .catch(() => [] as WhatsAppAccount[])
            : Promise.resolve([] as WhatsAppAccount[]),
    ]);
    const industry = isIndustry(settings?.industry) ? settings.industry : null;
    return (
        <>
            <PageHeading
                title={t('guide.title')}
                description={t('guide.description')}
            />
            <RecommendationsClient
                industry={industry}
                queued={settings?.setup.suggestions ?? null}
                presets={presets}
                hasWhatsApp={accounts.some((a) => a.status !== 'disabled')}
                canCreate={
                    can(me, 'templates.manage') && can(me, 'automations.manage')
                }
                canChangeSector={can(me, 'settings.update')}
            />
        </>
    );
}

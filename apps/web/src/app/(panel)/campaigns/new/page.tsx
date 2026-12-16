import type { Metadata } from 'next';
import { requirePermission } from '@/lib/server/auth';
import { getT } from '@/i18n/server';
import { PageHeading } from '../../panel-header';
import { loadWizardData } from '../wizard-data';
import { CampaignWizard } from '../wizard';
import { UUID_RE } from '@/lib/server/stream';
import { presetAudience } from '@/lib/campaign-audience';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('campaigns.newCampaign') };
}

export default async function NewCampaignPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('campaigns.create');
    // "Use in a campaign" from the templates page: name|language.
    const sp = await searchParams;
    const template = (sp.template ?? '').slice(0, 600);
    // "Add to a campaign" from the command palette: contact IDs.
    const contacts = [
        ...new Set(
            (sp.contacts ?? '')
                .split(',')
                .filter((id) => UUID_RE.test(id))
                .slice(0, 100),
        ),
    ];
    // "Start a campaign with this offer" from the offer screen.
    const offer = UUID_RE.test(sp.offer ?? '') ? sp.offer : undefined;
    // "Send a campaign" from the command palette: a group or a segment.
    const audience = {
        group: UUID_RE.test(sp.group ?? '') ? sp.group : undefined,
        segment: UUID_RE.test(sp.segment ?? '') ? sp.segment : undefined,
    };
    const [data, t] = await Promise.all([loadWizardData(me), getT()]);
    return (
        <>
            <PageHeading
                title={t('campaigns.newCampaign')}
                description={t('campaigns.newDescription')}
            />
            <CampaignWizard
                data={data}
                initialTemplate={template}
                initialContacts={contacts}
                initialOffer={offer}
                initialAudience={presetAudience(audience, data)}
            />
        </>
    );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { getT } from '@/i18n/server';
import type {
    Template,
    Campaign,
    CampaignEventItem,
    Offer,
    PhoneNumber,
    Schemas,
} from '@/lib/types';
import type { CampaignLabel } from '../compare-actions';
import { CampaignDashboard } from './dashboard';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('campaigns.campaign') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function CampaignPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    if (!UUID.test(id)) notFound();
    const me = await requirePermission('campaigns.read');
    let campaign: Campaign;
    let events: CampaignEventItem[];
    let pauses: Schemas['CampaignPause'][];
    let labels: CampaignLabel[];
    try {
        const [c, e, p, l] = await Promise.all([
            api<Campaign>(`/campaigns/${id}`),
            api<CampaignEventItem[]>(`/campaigns/${id}/events`),
            api<Schemas['CampaignPause'][]>(`/campaigns/${id}/pauses`),
            api<CampaignLabel[]>('/campaign-labels'),
        ]);
        pauses = p.data;
        labels = l.data;
        campaign = c.data;
        events = e.data;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
    const sender = can(me, 'channels.read')
        ? await api<PhoneNumber[]>('/channels/phone-numbers')
              .then((r) =>
                  r.data.find((n) => n.id === campaign.phone_number_id),
              )
              .catch(() => undefined)
        : undefined;

    // The audience and the offer by name; a deleted one keeps its kind.
    const a = campaign.audience;
    const named = <T,>(
        perm: string,
        path: string | false | null | undefined,
    ) =>
        path && can(me, perm)
            ? api<T>(path)
                  .then((r) => r.data)
                  .catch(() => undefined)
            : undefined;
    type Item = { id: string; name: string };
    const [items, previous, offer] = await Promise.all([
        a.segment_id
            ? named<Item[]>('segments.read', '/segments')
            : named<Item[]>(
                  'contacts.read',
                  a.group_id ? '/groups' : a.tag_id && '/tags',
              ),
        named<Campaign>(
            'campaigns.read',
            a.previous_campaign &&
                `/campaigns/${a.previous_campaign.campaign_id}`,
        ),
        named<Offer>(
            'templates.read',
            campaign.offer_id && `/offers/${campaign.offer_id}`,
        ),
    ]);
    const buttons = await named<Schemas['CampaignButtons']>(
        'campaigns.read',
        `/campaigns/${id}/button-automations`,
    );
    const planned =
        campaign.status === 'draft' || campaign.status === 'scheduled';
    const templates = planned
        ? await named<Template[]>('templates.read', '/templates')
        : undefined;
    const template = templates?.find(
        (x) =>
            x.name === campaign.template_name &&
            x.language === campaign.template_language &&
            (!sender || x.account_id === sender.account_id),
    );
    const source = [...(items ?? []), ...(previous ? [previous] : [])].find(
        (x) =>
            x.id ===
            (a.segment_id ??
                a.group_id ??
                a.tag_id ??
                a.previous_campaign?.campaign_id),
    );

    return (
        <CampaignDashboard
            campaign={campaign}
            names={source ? { [source.id]: source.name } : {}}
            offer={offer?.title}
            template={template}
            pauses={pauses}
            buttons={buttons}
            labels={labels}
            events={events}
            sender={sender?.display_phone_number}
            timezone={me.user.timezone || 'UTC'}
            perms={{
                edit: can(me, 'campaigns.create'),
                start: can(me, 'campaigns.start'),
                pause: can(me, 'campaigns.pause'),
                del: can(me, 'campaigns.delete'),
            }}
        />
    );
}

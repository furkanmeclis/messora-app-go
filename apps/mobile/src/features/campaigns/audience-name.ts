import { useTags } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';

import { useCampaign, useGroups, useSegments } from './api';
import type { Audience } from './model';

/**
 * Who a campaign goes to, by name: "VIP customers" and what that is (a
 * tag, a group, a segment). The name is missing while it loads and when
 * the tag or group was deleted since.
 */
export function useAudienceName(a: Audience | undefined): {
    kind: string;
    name?: string;
} {
    const { t } = useI18n();
    const tags = useTags();
    const groups = useGroups(Boolean(a?.group_id));
    const segments = useSegments(Boolean(a?.segment_id));
    const previous = useCampaign(a?.previous_campaign?.campaign_id);
    if (a?.all) return { kind: t('campaigns.audienceAll') };
    if (a?.tag_id)
        return {
            kind: t('campaigns.audienceTag'),
            name: tags.data?.find((x) => x.id === a.tag_id)?.name,
        };
    if (a?.group_id)
        return {
            kind: t('campaigns.audienceGroup'),
            name: groups.data?.find((x) => x.id === a.group_id)?.name,
        };
    if (a?.segment_id)
        return {
            kind: t('campaigns.audienceSegment'),
            name: segments.data?.find((x) => x.id === a.segment_id)?.name,
        };
    if (a?.previous_campaign)
        return {
            kind: t('campaigns.audiencePrevious'),
            name: previous.data?.name,
        };
    return {
        kind: t('campaigns.audienceContacts'),
        name: a?.contact_ids?.length
            ? t('campaigns.recipients', { count: a.contact_ids.length })
            : undefined,
    };
}

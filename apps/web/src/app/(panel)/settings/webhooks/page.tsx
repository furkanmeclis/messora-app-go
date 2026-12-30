import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { ClickfixSuggestion } from '@/components/clickfix-suggestion';
import { mayOfferClickfix } from '@/lib/server/clickfix';
import { hasFeature } from '@/lib/plan';
import { UpgradeHint } from '@/components/plan-hint';
import { FeatureLockedPage } from '@/components/feature-intro';
import { planCatalog } from '@/lib/server/plan-catalog';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { EndpointDialog } from './endpoint-editor';
import { EndpointTable } from './webhooks-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('webhooks.title') };
}

export default async function WebhooksPage() {
    const me = await requirePermission('webhooks.manage');
    const enabled = hasFeature(me, 'webhooks');
    const [
        endpoints,
        standardCatalogue,
        partnerCatalogue,
        partnerSubs,
        t,
        offer,
    ] = await Promise.all([
        api<Schemas['WebhookEndpoint'][]>('/webhook-endpoints'),
        api<Schemas['WebhookEventTypeInfo'][]>('/webhook-event-types'),
        // A provider workspace (the partner feature) also subscribes to
        // the Partner API's events; others get 403 and see none.
        api<Schemas['PartnerWebhookEventTypeInfo'][]>('/partner/webhook-events')
            .then((r) => r.data)
            .catch(() => null),
        api<Schemas['PartnerWebhookSubscription'][]>(
            '/partner/webhook-endpoints',
        )
            .then((r) => r.data)
            .catch(() => null),
        getT(),
        mayOfferClickfix(me),
    ]);
    const partner = partnerCatalogue !== null;
    // The Partner API's events join the catalogue (their own group) and
    // each endpoint's list, so the editor treats them alike.
    const catalogue = {
        data: [
            ...standardCatalogue.data,
            ...((partnerCatalogue ??
                []) as unknown as Schemas['WebhookEventTypeInfo'][]),
        ],
    };
    const subs = new Map(
        (partnerSubs ?? []).map((s) => [s.endpoint_id, s.event_types]),
    );
    endpoints.data = endpoints.data.map((e) => ({
        ...e,
        event_types: [
            ...e.event_types,
            ...((subs.get(e.id) ??
                []) as string[] as Schemas['WebhookEventType'][]),
        ],
    }));
    // Locked and nothing to clean up: the feature intro, full page.
    if (!enabled && endpoints.data.length === 0) {
        return (
            <FeatureLockedPage
                feature="webhooks"
                plans={await planCatalog()}
                states={me.tenant?.plan?.extensions}
            />
        );
    }
    return (
        <>
            <PageHeading
                title={t('webhooks.title')}
                description={t('webhooks.description')}
                actions={
                    enabled && (
                        <EndpointDialog
                            catalogue={catalogue.data}
                            partner={partner}
                        />
                    )
                }
            />
            {!enabled && (
                <div className="mb-4">
                    <UpgradeHint
                        testId="webhooks-locked"
                        feature="webhooks"
                        states={me.tenant?.plan?.extensions}
                    >
                        {t('plans.gate.webhooks')}
                    </UpgradeHint>
                </div>
            )}
            <EndpointTable
                endpoints={endpoints.data}
                catalogue={catalogue.data}
                partner={partner}
            />
            {offer && <ClickfixSuggestion userId={me.user.id} variant="line" />}
        </>
    );
}

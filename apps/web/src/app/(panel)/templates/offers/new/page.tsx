import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Offer, Template, WhatsAppAccount } from '@/lib/types';
import { PageHeading } from '../../../panel-header';
import { templateDepartments } from '../../departments';
import type { TemplateDefaults } from '../../new/draft';
import { OfferGuide } from './offer-guide';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('offers.guide.title') };
}

/**
 * The offer screen: one guided form with a live WhatsApp preview makes the
 * offer and its limited-time offer template together.
 */
export default async function NewOfferPage() {
    const me = await requirePermission('templates.manage');
    const [offers, templates, accounts, defaults, departments, t] =
        await Promise.all([
            api<Offer[]>('/offers')
                .then((r) => r.data)
                .catch(() => [] as Offer[]),
            api<Template[]>('/templates')
                .then((r) => r.data)
                .catch(() => [] as Template[]),
            can(me, 'channels.read')
                ? api<WhatsAppAccount[]>('/channels/accounts')
                      .then((r) =>
                          r.data.map((a) => ({ id: a.id, name: a.name })),
                      )
                      .catch(() => [])
                : Promise.resolve([]),
            api<TemplateDefaults>('/settings/template-defaults')
                .then((r) => r.data)
                .catch(() => undefined),
            templateDepartments(me),
            getT(),
        ]);
    return (
        <>
            <PageHeading
                title={t('offers.guide.title')}
                description={t('offers.guide.description')}
            />
            <OfferGuide
                offers={offers}
                templates={templates}
                accounts={accounts}
                departments={departments}
                language={defaults?.language || 'tr'}
                canStart={can(me, 'campaigns.create')}
            />
        </>
    );
}

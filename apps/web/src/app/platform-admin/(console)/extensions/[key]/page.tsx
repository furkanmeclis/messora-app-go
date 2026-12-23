import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExtensionIcon } from '@/components/extension-icon';
import { Badge } from '@/components/ui/badge';
import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminDetailPage, FactsCard } from '../../detail-page';
import { ExtensionDetail } from './extension-detail';

type Ext = Schemas['PlatformExtension'];
type Params = { params: Promise<{ key: string }> };

const list = () => papi<Ext[]>('/platform/extensions').then((r) => r.data);

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('market.admin.title') };
}

/** One extension: versions, price, who sees it and what it belongs to. */
export default async function ExtensionPage({ params }: Params) {
    const [{ key }, t, extensions] = await Promise.all([
        params,
        getT(),
        list(),
    ]);
    const ext = extensions.find((e) => e.key === key);
    if (!ext) notFound();
    const live = ext.versions.find((v) => v.state === 'live');
    const links = (keys: string[]) => (
        <ul className="grid gap-2">
            {keys.map((k) => {
                const e = extensions.find((x) => x.key === k);
                return (
                    <li key={k} className="flex items-center gap-2">
                        <ExtensionIcon
                            svg={e?.icon_svg}
                            className="size-7 rounded-lg"
                        />
                        {e ? (
                            <Link
                                href={`/extensions/${k}`}
                                className="min-w-0 truncate hover:underline"
                            >
                                {e.name}
                            </Link>
                        ) : (
                            <code className="text-xs">{k}</code>
                        )}
                    </li>
                );
            })}
        </ul>
    );
    const subs = extensions
        .filter((e) => e.package === ext.key)
        .map((e) => e.key);
    const facts: [string, React.ReactNode][] = [
        [
            t('market.admin.columns.kind'),
            t(`market.kinds.${ext.kind}` as MessageKey),
        ],
        [
            t('market.admin.columns.runtime'),
            t(`market.admin.runtime.${ext.runtime}` as MessageKey),
        ],
        [t('market.admin.columns.live'), live?.version ?? '—'],
        [t('market.admin.installs'), ext.installs],
        [
            t('market.admin.rollout'),
            ext.rollout === 'all'
                ? t('market.admin.rolloutAll')
                : t('market.admin.workspacesCount', {
                      count: ext.workspaces.length,
                  }),
        ],
    ];
    return (
        <AdminDetailPage
            back={{ href: '/extensions', label: t('market.admin.back') }}
            icon={<ExtensionIcon svg={ext.icon_svg} className="size-11" />}
            title={ext.name}
            description={<code className="text-xs">{ext.key}</code>}
            status={
                <>
                    <Badge variant="outline">
                        {live
                            ? t('market.admin.states.live')
                            : t('market.admin.states.draft')}
                    </Badge>
                    {ext.featured && (
                        <Badge variant="secondary">
                            {t('market.admin.featured')}
                        </Badge>
                    )}
                </>
            }
            facts={
                <>
                    <FactsCard data-testid="extension-facts">
                        <dl className="grid gap-2">
                            {facts.map(([k, v]) => (
                                <div
                                    key={k}
                                    className="flex justify-between gap-3"
                                >
                                    <dt className="text-muted-foreground">
                                        {k}
                                    </dt>
                                    <dd className="text-right font-medium">
                                        {v}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </FactsCard>
                    {ext.requires.length > 0 && (
                        <FactsCard title={t('market.admin.requires')}>
                            {links(ext.requires)}
                        </FactsCard>
                    )}
                    {subs.length > 0 && (
                        <FactsCard title={t('market.admin.subExtensions')}>
                            {links(subs)}
                        </FactsCard>
                    )}
                </>
            }
        >
            <ExtensionDetail ext={ext} />
        </AdminDetailPage>
    );
}

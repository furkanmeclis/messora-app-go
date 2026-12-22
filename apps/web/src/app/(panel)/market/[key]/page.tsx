import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { getLocale, getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { byKind, categoryKey } from '@/lib/market';
import { ApiError, api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { ExtensionIcon } from '@/components/extension-icon';
import { Markdown } from '../markdown';
import { ConnectionsPanel } from './connections-panel';
import { InstallPanel } from './install-panel';
import { PurchasePanel, type PurchaseRow } from './purchase-panel';
import { OfferBadges } from '../offer-badge';
import { ExtensionPreviews } from './previews';

type Params = { params: Promise<{ key: string }> };

async function load(key: string) {
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(key)) notFound();
    const locale = await getLocale();
    try {
        return (
            await api<Schemas['ExtensionDetail']>(
                `/extensions/${key}?lang=${locale}`,
            )
        ).data;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
    const { key } = await params;
    const t = await getT();
    try {
        return { title: `${(await load(key)).name} · ${t('market.title')}` };
    } catch {
        return { title: t('market.title') };
    }
}

/**
 * The members of package key (catalogue entries whose offer names it as
 * their package), each with its privacy declaration in short. A member
 * whose page cannot be read shows without it.
 */
async function packageMembers(
    key: string,
    locale: string,
): Promise<PurchaseRow[]> {
    const all = (
        await api<Schemas['Extension'][]>(`/extensions?lang=${locale}`)
    ).data.filter((e) => e.offer.package === key);
    return Promise.all(
        all.map(async (e) => {
            const privacy = await api<Schemas['ExtensionDetail']>(
                `/extensions/${e.key}?lang=${locale}`,
            )
                .then((r) => ({
                    flows: r.data.privacy.flows.length,
                    subprocessor: r.data.privacy.subprocessor,
                }))
                .catch(() => null);
            return {
                key: e.key,
                name: e.name,
                free: e.free,
                offer: e.offer,
                privacy,
            };
        }),
    );
}

/**
 * One extension: guide, what it adds (in full when its manifest allows
 * previews), privacy declaration, install.
 */
export default async function ExtensionPage({ params }: Params) {
    const me = await requirePermission('extensions.manage');
    const { key } = await params;
    const [t, locale, ext] = await Promise.all([
        getT(),
        getLocale(),
        load(key),
    ]);
    const members = await packageMembers(key, locale);
    const p = ext.privacy;
    const connections =
        ext.installation && ext.connection
            ? (
                  await api<Schemas['ExtensionConnection'][]>(
                      `/extensions/${key}/connections`,
                  )
              ).data
            : [];
    return (
        <>
            <PageHeading
                title={ext.name}
                description={ext.summary}
                actions={
                    <>
                        {key === 'iys' && ext.installation && (
                            <Button asChild>
                                <Link href="/settings/iys">
                                    {t('iys.openSettings')}
                                </Link>
                            </Button>
                        )}
                        <Button asChild variant="outline">
                            <Link href="/market">
                                <ArrowLeft /> {t('market.back')}
                            </Link>
                        </Button>
                    </>
                }
            />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="space-y-6">
                    <Card>
                        <CardHeader className="flex flex-row items-start gap-4">
                            <ExtensionIcon
                                svg={ext.icon_svg}
                                className="size-16"
                            />
                            <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap gap-1.5">
                                    <Badge variant="outline">
                                        {t(
                                            `market.kinds.${ext.kind}` as MessageKey,
                                        )}
                                    </Badge>
                                    {ext.categories
                                        .filter((c) => c !== ext.kind)
                                        .map((c) => {
                                            const k = categoryKey(c);
                                            return k ? (
                                                <Badge
                                                    key={c}
                                                    variant="secondary"
                                                >
                                                    {t(k)}
                                                </Badge>
                                            ) : null;
                                        })}
                                    <OfferBadges
                                        free={ext.free}
                                        offer={ext.offer}
                                        withUpgrade
                                    />
                                    <Badge variant="outline">
                                        {t('market.version', {
                                            version: ext.version,
                                        })}
                                    </Badge>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    {ext.description}
                                </p>
                            </div>
                        </CardHeader>
                    </Card>
                    {ext.previews && (
                        <ExtensionPreviews previews={ext.previews} />
                    )}
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('market.detail.guide')}</CardTitle>
                        </CardHeader>
                        <CardContent data-testid="extension-guide">
                            <Markdown source={ext.guide} />
                        </CardContent>
                    </Card>
                    <Card data-testid="extension-privacy">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <ShieldCheck className="size-4 text-primary" />
                                {t('market.detail.privacy')}
                            </CardTitle>
                            <CardDescription>
                                {t('market.detail.privacyVersion', {
                                    version: p.version,
                                })}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4 text-sm">
                            <Section title={t('market.privacy.role')}>
                                <p>{p.role}</p>
                            </Section>
                            <Section title={t('market.privacy.flows')}>
                                {p.flows.length === 0 ? (
                                    <p>{t('market.privacy.noFlows')}</p>
                                ) : (
                                    <ul className="list-disc space-y-1 pl-5">
                                        {p.flows.map((f) => (
                                            <li key={f.id}>
                                                {f.purpose}{' '}
                                                <span className="text-muted-foreground">
                                                    ({f.data.join(', ')}
                                                    {f.destination
                                                        ? ` → ${f.destination}`
                                                        : ''}
                                                    {f.optional
                                                        ? `, ${t('market.privacy.optional')}`
                                                        : ''}
                                                    )
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </Section>
                            {p.stored.length > 0 && (
                                <Section title={t('market.privacy.stored')}>
                                    <ul className="list-disc space-y-1 pl-5">
                                        {p.stored.map((s, i) => (
                                            <li key={i}>
                                                {s.purpose ?? s.data.join(', ')}{' '}
                                                <span className="text-muted-foreground">
                                                    (
                                                    {t(
                                                        `market.privacy.forms.${s.form}` as MessageKey,
                                                    )}
                                                    ,{' '}
                                                    {t(
                                                        `market.privacy.retention.${s.retention}` as MessageKey,
                                                    )}
                                                    )
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </Section>
                            )}
                            {p.not_done.length > 0 && (
                                <Section title={t('market.privacy.notDone')}>
                                    <ul className="list-disc space-y-1 pl-5">
                                        {p.not_done.map((n, i) => (
                                            <li key={i}>{n}</li>
                                        ))}
                                    </ul>
                                </Section>
                            )}
                            <Section title={t('market.privacy.responsibility')}>
                                <p>{p.responsibility}</p>
                            </Section>
                            <p className="text-muted-foreground">
                                {p.subprocessor
                                    ? t('market.privacy.subprocessor')
                                    : t('market.privacy.noSubprocessor')}
                            </p>
                        </CardContent>
                    </Card>
                </div>
                <div className="space-y-6">
                    <PurchasePanel
                        main={{
                            key: ext.key,
                            name: ext.name,
                            free: ext.free,
                            offer: ext.offer,
                            privacy: {
                                flows: p.flows.length,
                                subprocessor: p.subprocessor,
                            },
                        }}
                        members={members}
                        canPurchase={can(me, 'settings.update') && !me.support}
                    />
                    <InstallPanel
                        extensionKey={ext.key}
                        name={ext.name}
                        privacyVersion={p.version}
                        lang={locale}
                        workspaceLanguage={ext.workspace_language}
                        installation={ext.installation ?? null}
                        itemCount={ext.items.length}
                    />
                    {ext.installation && ext.connection && (
                        <ConnectionsPanel
                            extensionKey={ext.key}
                            name={ext.name}
                            spec={ext.connection}
                            initial={connections}
                        />
                    )}
                    {ext.items.length > 0 && (
                        <Card data-testid="extension-adds">
                            <CardHeader>
                                <CardTitle>{t('market.detail.adds')}</CardTitle>
                                <CardDescription>
                                    {t('market.detail.addsHint')}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {byKind(ext.items).map(([kind, list]) => (
                                    <div key={kind}>
                                        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                                            {t(
                                                `market.items.${kind}` as MessageKey,
                                            )}{' '}
                                            ({list.length})
                                        </p>
                                        <ul className="space-y-1.5 text-sm">
                                            {list.map((it) => (
                                                <li key={it.key}>
                                                    <span className="font-medium">
                                                        {it.name}
                                                    </span>
                                                    {it.category && (
                                                        <Badge
                                                            variant="outline"
                                                            className="ml-1.5"
                                                        >
                                                            {it.category}
                                                        </Badge>
                                                    )}
                                                    {it.description &&
                                                        kind !==
                                                            'template_draft' && (
                                                            <p className="text-xs text-muted-foreground">
                                                                {it.description}
                                                            </p>
                                                        )}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </>
    );
}

function Section({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1">
            <p className="font-medium">{title}</p>
            {children}
        </div>
    );
}

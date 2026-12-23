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
import { PrivacyBody } from './privacy-body';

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
 * their package), each with its privacy declaration: the package page
 * shows every member's in full (spec §3.4). A member whose page cannot be
 * read shows without it.
 */
async function packageMembers(
    key: string,
    locale: string,
): Promise<
    { row: PurchaseRow; declaration: Schemas['ExtensionPrivacy'] | null }[]
> {
    const all = (
        await api<Schemas['Extension'][]>(`/extensions?lang=${locale}`)
    ).data.filter((e) => e.offer.package === key);
    return Promise.all(
        all.map(async (e) => {
            const declaration = await api<Schemas['ExtensionDetail']>(
                `/extensions/${e.key}?lang=${locale}`,
            )
                .then((r) => r.data.privacy)
                .catch(() => null);
            return {
                row: {
                    key: e.key,
                    name: e.name,
                    free: e.free,
                    offer: e.offer,
                    privacy: declaration && {
                        flows: declaration.flows.length,
                        subprocessor: declaration.subprocessor,
                    },
                },
                declaration,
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
    // Departments start working only once their setup is finished.
    const departmentsSetUp =
        key === 'departments' &&
        ext.installation &&
        can(me, 'departments.manage')
            ? await api<Schemas['DepartmentSettings']>('/departments/settings')
                  .then((r) => !!r.data.setup_completed_at)
                  .catch(() => null)
            : null;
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
                        {departmentsSetUp !== null && (
                            <Button asChild>
                                <Link
                                    href={
                                        departmentsSetUp
                                            ? '/departments'
                                            : '/departments/setup'
                                    }
                                >
                                    {departmentsSetUp
                                        ? t('departments.title')
                                        : t('departments.openSetup')}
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
                            <PrivacyBody privacy={p} />
                            <p className="text-muted-foreground">
                                {t('market.detail.privacyAccept', {
                                    name: ext.name,
                                })}
                            </p>
                        </CardContent>
                    </Card>
                    {members.length > 0 && (
                        <Card data-testid="package-privacy">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <ShieldCheck className="size-4 text-primary" />
                                    {t('market.detail.membersPrivacy')}
                                </CardTitle>
                                <CardDescription>
                                    {t('market.detail.membersPrivacyHint')}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                                {members.map(({ row, declaration }) => (
                                    <details
                                        key={row.key}
                                        className="rounded-lg border px-3 py-2"
                                        data-testid="member-privacy"
                                        data-extension-key={row.key}
                                    >
                                        <summary className="cursor-pointer font-medium">
                                            {row.name}
                                            {declaration && (
                                                <span className="ml-2 text-xs font-normal text-muted-foreground">
                                                    {t(
                                                        'market.detail.privacyVersion',
                                                        {
                                                            version:
                                                                declaration.version,
                                                        },
                                                    )}
                                                </span>
                                            )}
                                        </summary>
                                        <div className="mt-3 space-y-4">
                                            {declaration ? (
                                                <PrivacyBody
                                                    privacy={declaration}
                                                />
                                            ) : (
                                                <Link
                                                    href={`/market/${row.key}`}
                                                    className="text-primary hover:underline"
                                                >
                                                    {row.name}
                                                </Link>
                                            )}
                                            <p className="text-muted-foreground">
                                                {t(
                                                    'market.detail.privacyAccept',
                                                    { name: row.name },
                                                )}
                                            </p>
                                        </div>
                                    </details>
                                ))}
                            </CardContent>
                        </Card>
                    )}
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
                        members={members.map((m) => m.row)}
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

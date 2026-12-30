import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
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
import { needsHigherPlan } from '@/lib/extension-offer';
import { isFolded } from '@/lib/market-package';
import { planCatalog } from '@/lib/server/plan-catalog';
import { ApiError, api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { ExtensionIcon } from '@/components/extension-icon';
import { Markdown } from '../markdown';
import { ClickfixPanel } from './clickfix-panel';
import { ConnectionsPanel } from './connections-panel';
import { InstallPanel } from './install-panel';
import { ManageExtension, ManageLoading } from './manage';
import { PackagePanel, type PackagePart } from './package-panel';
import { PurchasePanel } from './purchase-panel';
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

/** An extension as a part of its package, with its privacy declaration as
 * the member reads it before accepting it. */
function asPart(
    e: Schemas['Extension'] | Schemas['ExtensionDetail'],
    declaration: Schemas['ExtensionPrivacy'] | null,
): PackagePart {
    return {
        key: e.key,
        name: e.name,
        summary: e.summary,
        icon: e.icon_svg,
        free: e.free,
        installed: e.installed,
        offer: e.offer,
        privacy: declaration && {
            version: declaration.version,
            body: <PrivacyBody privacy={declaration} />,
        },
    };
}

/**
 * The parts of a package (catalogue entries whose offer names it as their
 * package), each with its privacy declaration in full (spec §3.4). A part
 * whose page cannot be read shows without it.
 */
async function packageParts(
    key: string,
    catalogue: Schemas['Extension'][],
    locale: string,
): Promise<PackagePart[]> {
    return Promise.all(
        catalogue
            .filter((e) => e.offer.package === key)
            .map(async (e) =>
                asPart(
                    e,
                    await api<Schemas['ExtensionDetail']>(
                        `/extensions/${e.key}?lang=${locale}`,
                    )
                        .then((r) => r.data.privacy)
                        .catch(() => null),
                ),
            ),
    );
}

/**
 * One extension: guide, what it adds (in full when its manifest allows
 * previews), privacy declaration, install. A package (MCP) lists its parts
 * instead, to choose from; a part's own address opens its package.
 */
export default async function ExtensionPage({ params }: Params) {
    const me = await requirePermission('extensions.manage');
    const { key } = await params;
    const [t, locale, ext] = await Promise.all([
        getT(),
        getLocale(),
        load(key),
    ]);
    const catalogue = (
        await api<Schemas['Extension'][]>(`/extensions?lang=${locale}`)
    ).data;
    const pkg = ext.offer.package;
    // A part with its own items or accounts to connect keeps its page.
    if (
        isFolded(ext, pkg) &&
        ext.items.length === 0 &&
        !ext.connection &&
        catalogue.some((e) => e.key === pkg)
    )
        redirect(`/market/${pkg}`);
    const parts = await packageParts(key, catalogue, locale);
    const isPackage = parts.length > 0;
    const p = ext.privacy;
    const planNames =
        !isPackage && needsHigherPlan(ext.offer)
            ? (await planCatalog())
                  .filter((x) => ext.offer.included_in.includes(x.key))
                  .map((x) => (locale === 'tr' ? x.name_tr : x.name_en))
            : [];
    const canPurchase = can(me, 'settings.update') && !me.support;
    const connections =
        ext.installation && ext.connection
            ? (
                  await api<Schemas['ExtensionConnection'][]>(
                      `/extensions/${key}/connections`,
                  )
              ).data
            : [];
    const stores =
        connections.length > 0 && can(me, 'commerce.read')
            ? await api<Schemas['Store'][]>('/stores')
                  .then((r) =>
                      Object.fromEntries(
                          r.data.map((s) => [s.connection_id, s.id]),
                      ),
                  )
                  .catch(() => ({}))
            : {};
    // Departments start working only once their setup is finished.
    const departmentsSetUp =
        key === 'departments' &&
        ext.installation &&
        can(me, 'departments.manage')
            ? await api<Schemas['DepartmentSettings']>('/departments/settings')
                  .then((r) => !!r.data.setup_completed_at)
                  .catch(() => null)
            : null;
    const clickfix =
        key === 'clickfix' && ext.installation
            ? (await api<Schemas['ClickfixOverview']>('/clickfix/connections'))
                  .data
            : null;
    const guide = (
        <Card>
            <CardHeader>
                <CardTitle>{t('market.detail.guide')}</CardTitle>
            </CardHeader>
            <CardContent data-testid="extension-guide">
                <Markdown source={ext.guide} />
            </CardContent>
        </Card>
    );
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
                    {ext.installation && ext.connection && (
                        <Suspense fallback={<ManageLoading />}>
                            <ManageExtension
                                extensionKey={ext.key}
                                connected={connections.some(
                                    (c) => c.status !== 'removing',
                                )}
                            />
                        </Suspense>
                    )}
                    {clickfix && <ClickfixPanel overview={clickfix} />}
                    {ext.previews && (
                        <ExtensionPreviews previews={ext.previews} />
                    )}
                    {isPackage && (
                        <PackagePanel
                            main={asPart(ext, p)}
                            parts={parts}
                            lang={locale}
                            installedKeys={catalogue
                                .filter((e) => e.installed)
                                .map((e) => e.key)}
                            names={Object.fromEntries(
                                catalogue.map((e) => [e.key, e.name]),
                            )}
                            canPurchase={canPurchase}
                        />
                    )}
                    {!isPackage && guide}
                    {!isPackage && (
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
                    )}
                </div>
                {/* On a phone the button comes before the long guide. */}
                <div className="space-y-6 max-lg:order-first">
                    {!isPackage && (
                        <PurchasePanel
                            main={ext}
                            canPurchase={canPurchase}
                            plans={planNames}
                        />
                    )}
                    {(!isPackage || ext.items.length > 0) && (
                        <InstallPanel
                            extensionKey={ext.key}
                            name={ext.name}
                            privacyVersion={p.version}
                            lang={locale}
                            workspaceLanguage={ext.workspace_language}
                            installation={ext.installation ?? null}
                            itemCount={ext.items.length}
                            entitled={
                                ext.offer.state === 'included' ||
                                ext.offer.state === 'owned'
                            }
                            missing={catalogue.filter(
                                (e) =>
                                    ext.offer.requires.includes(e.key) &&
                                    !e.installed,
                            )}
                        />
                    )}
                    {isPackage && guide}
                    {ext.installation && ext.connection && (
                        <ConnectionsPanel
                            extensionKey={ext.key}
                            name={ext.name}
                            spec={ext.connection}
                            initial={connections}
                            stores={stores}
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

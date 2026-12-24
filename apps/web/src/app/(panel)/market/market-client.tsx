'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowRight,
    CheckCircle2,
    Puzzle,
    Search,
    Sparkles,
    X,
} from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { ExtensionIcon } from '@/components/extension-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    categoryKey,
    facetsOf,
    filterCatalogue,
    initialFacet,
    type Facet,
} from '@/lib/market';
import { groupPackages, isFolded, partName } from '@/lib/market-package';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { InstalledItems } from './items';
import { OfferBadges } from './offer-badge';
import { UninstallButton } from './uninstall-button';

/** An entry of the catalogue: an extension, or a package with its parts. */
type Extension = Schemas['Extension'] & { parts: Schemas['Extension'][] };

function Nothing({ text, action }: { text: string; action?: React.ReactNode }) {
    return (
        <Empty className="border">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Puzzle />
                </EmptyMedia>
                <EmptyDescription>{text}</EmptyDescription>
            </EmptyHeader>
            {action}
        </Empty>
    );
}

/** The label of a facet chip. */
function useFacetLabel() {
    const t = useT();
    return (f: Facet): string => {
        if (f === 'all') return t('market.facets.all');
        if (f === 'installed') return t('market.facets.installed');
        if (f === 'free') return t('market.facets.free');
        if (f.startsWith('kind:'))
            return t(`market.kinds.${f.slice(5)}` as MessageKey);
        const k = categoryKey(f.slice(4));
        return k ? t(k) : f.slice(4);
    };
}

/** The top of the catalogue: what the Market is, the search and counts. */
function Hero({
    catalogue,
    query,
    onQuery,
}: {
    catalogue: Extension[];
    query: string;
    onQuery: (q: string) => void;
}) {
    const t = useT();
    const installed = catalogue.filter((e) => e.installed).length;
    const icons = catalogue.filter((e) => e.icon_svg).slice(0, 4);
    return (
        <section
            className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-card to-card p-5 sm:p-7"
            aria-labelledby="market-hero-title"
        >
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                <div className="max-w-2xl space-y-3">
                    <p className="inline-flex items-center gap-1.5 rounded-full border bg-background/70 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        <Sparkles className="size-3.5 text-primary" />
                        {t('market.hero.stats', {
                            count: catalogue.length,
                            installed,
                        })}
                    </p>
                    <h2
                        id="market-hero-title"
                        className="text-xl font-semibold tracking-tight text-balance sm:text-2xl"
                    >
                        {t('market.hero.title')}
                    </h2>
                    <p className="text-sm text-pretty text-muted-foreground">
                        {t('market.hero.subtitle')}
                    </p>
                    <div className="relative max-w-md pt-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 mt-0.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="search"
                            value={query}
                            onChange={(e) => onQuery(e.target.value)}
                            placeholder={t('market.search.placeholder')}
                            aria-label={t('market.search.label')}
                            className="h-10 rounded-xl bg-background pl-9 dark:bg-background"
                            data-testid="market-search"
                        />
                    </div>
                </div>
                {icons.length > 0 && (
                    <div
                        aria-hidden
                        className="hidden shrink-0 grid-cols-2 gap-3 md:grid"
                    >
                        {icons.map((e, i) => (
                            <ExtensionIcon
                                key={e.key}
                                svg={e.icon_svg}
                                className={cn(
                                    'size-16 rounded-2xl border bg-background shadow-sm',
                                    i % 2 === 1 && 'translate-y-4',
                                )}
                            />
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

/** One extension of the catalogue; the whole card opens its page. */
function ExtensionCard({ e }: { e: Extension }) {
    const t = useT();
    const cats = e.categories
        .filter((c) => c !== e.kind)
        .map(categoryKey)
        .filter((k): k is MessageKey => k !== null)
        .slice(0, 2);
    return (
        <Link
            href={`/market/${e.key}`}
            className="group rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            data-testid="extension-card"
            data-extension-key={e.key}
        >
            <Card className="h-full gap-0 py-0 transition-[box-shadow,transform] group-hover:-translate-y-0.5 group-hover:shadow-md group-hover:ring-primary/40">
                <div className="flex items-start gap-4 p-5 pb-3">
                    <ExtensionIcon
                        svg={e.icon_svg}
                        className="size-14 rounded-2xl border bg-background"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <h3 className="flex items-center gap-2 leading-tight font-semibold">
                            <span className="truncate">{e.name}</span>
                            {e.featured && (
                                <Sparkles
                                    className="size-3.5 shrink-0 text-amber-500"
                                    aria-label={t('market.featured')}
                                />
                            )}
                        </h3>
                        <div className="flex flex-wrap gap-1">
                            <Badge variant="outline">
                                {t(`market.kinds.${e.kind}` as MessageKey)}
                            </Badge>
                            {cats.map((k) => (
                                <Badge key={k} variant="secondary">
                                    {t(k)}
                                </Badge>
                            ))}
                        </div>
                    </div>
                </div>
                <p className="line-clamp-2 min-h-10 flex-1 px-5 text-sm text-muted-foreground">
                    {e.summary}
                </p>
                {e.parts.length > 0 && (
                    <p
                        className="px-5 pt-2 text-xs font-medium text-muted-foreground"
                        data-testid="extension-parts"
                    >
                        {e.installed
                            ? t('market.package.installed', {
                                  installed:
                                      1 +
                                      e.parts.filter((p) => p.installed).length,
                                  total: 1 + e.parts.length,
                              })
                            : t('market.package.count', {
                                  count: 1 + e.parts.length,
                              })}
                    </p>
                )}
                <div className="mt-4 flex items-center justify-between gap-2 border-t px-5 py-3 text-sm">
                    <OfferBadges free={e.free} offer={e.offer} />
                    {e.installed ? (
                        <span
                            className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400"
                            data-testid="extension-installed"
                        >
                            <CheckCircle2 className="size-4" />
                            {t('market.installedBadge')}
                        </span>
                    ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-primary">
                            {e.offer.state === 'hidden'
                                ? t('market.offer.upgradeCta')
                                : t('market.open')}
                            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                    )}
                </div>
            </Card>
        </Link>
    );
}

/**
 * The catalogue: hero with search, filter chips and the cards. A shelf
 * link (`?category=automation-recipes`) opens it filtered to that category.
 */
function Catalogue({
    catalogue,
    category,
}: {
    catalogue: Extension[];
    category?: string;
}) {
    const t = useT();
    const label = useFacetLabel();
    const [query, setQuery] = useState('');
    const [facet, setFacet] = useState<Facet>(() => initialFacet(category));
    const facets = useMemo(() => {
        const out: { facet: Facet; count: number }[] = [
            { facet: 'all', count: catalogue.length },
        ];
        const installed = catalogue.filter((e) => e.installed).length;
        if (installed > 0) out.push({ facet: 'installed', count: installed });
        const free = catalogue.filter((e) => e.free).length;
        if (free > 0 && free < catalogue.length)
            out.push({ facet: 'free', count: free });
        return [...out, ...facetsOf(catalogue)];
    }, [catalogue]);
    const shown = filterCatalogue(catalogue, query, facet);
    const filtered = query.trim() !== '' || facet !== 'all';

    return (
        <div className="space-y-5">
            <Hero catalogue={catalogue} query={query} onQuery={setQuery} />
            {catalogue.length === 0 ? (
                <Nothing text={t('market.empty')} />
            ) : (
                <>
                    <div
                        role="group"
                        aria-label={t('market.facets.label')}
                        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
                        data-testid="market-facets"
                    >
                        {facets.map(({ facet: f, count }) => (
                            <Button
                                key={f}
                                type="button"
                                size="sm"
                                variant={facet === f ? 'default' : 'outline'}
                                aria-pressed={facet === f}
                                onClick={() => setFacet(f)}
                                className="shrink-0 rounded-full"
                            >
                                {label(f)}
                                <span
                                    className={cn(
                                        'tabular-nums',
                                        facet === f
                                            ? 'opacity-80'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    {count}
                                </span>
                            </Button>
                        ))}
                    </div>
                    {shown.length === 0 ? (
                        <Nothing
                            text={t('market.search.none')}
                            action={
                                filtered && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            setQuery('');
                                            setFacet('all');
                                        }}
                                    >
                                        <X />
                                        {t('market.search.clear')}
                                    </Button>
                                )
                            }
                        />
                    ) : (
                        <div
                            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
                            data-testid="market-catalogue"
                        >
                            {shown.map((e) => (
                                <ExtensionCard key={e.key} e={e} />
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

/** The catalogue and the installed extensions, as two tabs. */
export function Market({
    catalogue,
    installed,
    tab,
    category,
}: {
    catalogue: Schemas['Extension'][];
    installed: Schemas['InstalledExtension'][];
    tab: 'catalogue' | 'installed';
    /** The category the catalogue opens filtered to (a shelf link). */
    category?: string;
}) {
    const t = useT();
    const locale = useLocale();
    const formatDate = useFormatDate();
    const entries = useMemo(() => groupPackages(catalogue), [catalogue]);
    // A package's parts stand under it, not as extensions of their own.
    const packageOf = new Map(catalogue.map((e) => [e.key, e.offer.package]));
    const inside = (i: Schemas['InstalledExtension']) => {
        const pkg = packageOf.get(i.key) ?? null;
        return isFolded(i, pkg) && installed.some((x) => x.key === pkg);
    };
    const shown = installed.filter((i) => !inside(i));
    const partsOf = (key: string) =>
        installed.filter((i) => inside(i) && packageOf.get(i.key) === key);
    return (
        <Tabs defaultValue={tab}>
            <TabsList>
                <TabsTrigger value="catalogue">
                    {t('market.tabs.catalogue')}
                </TabsTrigger>
                <TabsTrigger
                    value="installed"
                    data-testid="market-installed-tab"
                >
                    {t('market.tabs.installed')} ({shown.length})
                </TabsTrigger>
            </TabsList>
            <TabsContent value="catalogue" className="mt-4">
                <Catalogue catalogue={entries} category={category} />
            </TabsContent>
            <TabsContent value="installed" className="mt-4">
                {installed.length === 0 ? (
                    <Nothing text={t('market.installedEmpty')} />
                ) : (
                    <div className="space-y-4" data-testid="market-installed">
                        {shown.map((i) => (
                            <Card key={i.key}>
                                <CardHeader className="flex flex-row items-start gap-3">
                                    <ExtensionIcon
                                        svg={i.icon_svg}
                                        className="size-10"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <CardTitle>
                                            <Link
                                                href={`/market/${i.key}`}
                                                className="hover:underline"
                                            >
                                                {i.name}
                                            </Link>
                                        </CardTitle>
                                        <CardDescription>
                                            {t('market.version', {
                                                version: i.version,
                                            })}{' '}
                                            ·{' '}
                                            {t('market.installedOn', {
                                                date: formatDate(
                                                    i.installed_at,
                                                ),
                                            })}
                                        </CardDescription>
                                    </div>
                                    {partsOf(i.key).length > 0 ? (
                                        <Button
                                            asChild
                                            variant="outline"
                                            size="sm"
                                        >
                                            <Link href={`/market/${i.key}`}>
                                                {t('market.package.manage')}
                                            </Link>
                                        </Button>
                                    ) : (
                                        <UninstallButton
                                            extensionKey={i.key}
                                            name={i.name}
                                            items={i.items}
                                        />
                                    )}
                                </CardHeader>
                                {partsOf(i.key).length > 0 && (
                                    <CardContent
                                        className="flex flex-wrap gap-1.5"
                                        data-testid="installed-parts"
                                    >
                                        {partsOf(i.key).map((p) => (
                                            <Badge
                                                key={p.key}
                                                variant="secondary"
                                            >
                                                {partName(p.name, locale)}
                                            </Badge>
                                        ))}
                                    </CardContent>
                                )}
                                {i.items.length > 0 && (
                                    <CardContent>
                                        <InstalledItems items={i.items} />
                                    </CardContent>
                                )}
                            </Card>
                        ))}
                    </div>
                )}
            </TabsContent>
        </Tabs>
    );
}

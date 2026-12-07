'use client';

import Link from 'next/link';
import { Puzzle } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
} from '@/components/ui/empty';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { categoryKey } from '@/lib/market';
import type { Schemas } from '@/lib/types';
import { ExtensionIcon } from '@/components/extension-icon';
import { InstalledItems } from './items';
import { UninstallButton } from './uninstall-button';

function Nothing({ text }: { text: string }) {
    return (
        <Empty className="border">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Puzzle />
                </EmptyMedia>
                <EmptyDescription>{text}</EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
}

/** The catalogue's cards and the installed extensions, as two tabs. */
export function Market({
    catalogue,
    installed,
    tab,
}: {
    catalogue: Schemas['Extension'][];
    installed: Schemas['InstalledExtension'][];
    tab: 'catalogue' | 'installed';
}) {
    const t = useT();
    const formatDate = useFormatDate();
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
                    {t('market.tabs.installed')} ({installed.length})
                </TabsTrigger>
            </TabsList>
            <TabsContent value="catalogue" className="mt-4">
                {catalogue.length === 0 ? (
                    <Nothing text={t('market.empty')} />
                ) : (
                    <div
                        className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
                        data-testid="market-catalogue"
                    >
                        {catalogue.map((e) => (
                            <Card
                                key={e.key}
                                className="flex flex-col"
                                data-testid="extension-card"
                                data-extension-key={e.key}
                            >
                                <CardHeader className="flex flex-row items-start gap-3">
                                    <ExtensionIcon svg={e.icon_svg} />
                                    <div className="min-w-0 space-y-1">
                                        <CardTitle className="flex flex-wrap items-center gap-2">
                                            {e.name}
                                            {e.installed && (
                                                <Badge data-testid="extension-installed">
                                                    {t('market.installedBadge')}
                                                </Badge>
                                            )}
                                        </CardTitle>
                                        <div className="flex flex-wrap gap-1.5">
                                            <Badge variant="outline">
                                                {t(
                                                    `market.kinds.${e.kind}` as MessageKey,
                                                )}
                                            </Badge>
                                            {e.categories
                                                .filter((c) => c !== e.kind)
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
                                            {e.featured && (
                                                <Badge variant="secondary">
                                                    {t('market.featured')}
                                                </Badge>
                                            )}
                                            {e.free && (
                                                <Badge variant="secondary">
                                                    {t('market.free')}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex-1">
                                    <CardDescription>
                                        {e.summary}
                                    </CardDescription>
                                </CardContent>
                                <CardFooter>
                                    <Button asChild variant="outline" size="sm">
                                        <Link href={`/market/${e.key}`}>
                                            {t('market.open')}
                                        </Link>
                                    </Button>
                                </CardFooter>
                            </Card>
                        ))}
                    </div>
                )}
            </TabsContent>
            <TabsContent value="installed" className="mt-4">
                {installed.length === 0 ? (
                    <Nothing text={t('market.installedEmpty')} />
                ) : (
                    <div className="space-y-4" data-testid="market-installed">
                        {installed.map((i) => (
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
                                    <UninstallButton
                                        extensionKey={i.key}
                                        name={i.name}
                                    />
                                </CardHeader>
                                <CardContent>
                                    <InstalledItems items={i.items} />
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </TabsContent>
        </Tabs>
    );
}

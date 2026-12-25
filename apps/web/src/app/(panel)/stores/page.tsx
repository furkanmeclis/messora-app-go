import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Store as StoreIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { storeTone } from '@/lib/stores';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('stores.title') };
}

/** The connected online stores. */
export default async function StoresPage() {
    const me = await requirePermission('commerce.read');
    const t = await getT();
    const stores = (await api<Schemas['Store'][]>('/stores')).data;
    return (
        <>
            <PageHeading
                title={t('stores.title')}
                description={t('stores.description')}
            />
            {stores.length === 0 ? (
                <Empty className="border">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <StoreIcon />
                        </EmptyMedia>
                        <EmptyTitle>{t('stores.none')}</EmptyTitle>
                        <EmptyDescription>
                            {t('stores.noneHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                    {can(me, 'extensions.manage') && (
                        <EmptyContent>
                            <Button asChild>
                                <Link href="/market">
                                    {t('stores.openMarket')}
                                </Link>
                            </Button>
                        </EmptyContent>
                    )}
                </Empty>
            ) : (
                <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {stores.map((s) => (
                        <li key={s.id}>
                            <Link
                                href={`/stores/${s.id}`}
                                className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            >
                                <span className="min-w-0 flex-1 space-y-1.5">
                                    <span className="block truncate font-medium">
                                        {s.name}
                                    </span>
                                    <span className="block truncate text-xs text-muted-foreground">
                                        {s.url}
                                    </span>
                                    <Badge variant={storeTone[s.state]}>
                                        {t(`stores.state.${s.state}`)}
                                    </Badge>
                                </span>
                                <ChevronRight
                                    aria-hidden
                                    className="size-4 shrink-0 text-muted-foreground"
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}

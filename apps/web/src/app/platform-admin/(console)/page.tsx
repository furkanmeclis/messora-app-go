import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    CircleHelp,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { adminSummary, adminWaitingCount, healthState } from '@/lib/admin-home';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AdminAttention, AdminFigures, RecentCard } from './overview-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.nav.sections.today') };
}

/**
 * Today: how many things wait and the most pressing one, the ranked list,
 * the period's figures, then the system in one line and what happened.
 */
export default async function OverviewPage() {
    const [t, o] = await Promise.all([
        getT(),
        papi<Schemas['PlatformOverview']>('/platform/overview').then(
            (r) => r.data,
        ),
    ]);
    const waiting = adminWaitingCount(o);
    const summary = adminSummary(o, t);
    return (
        <div className="grid gap-8" data-testid="admin-home">
            <header className="min-w-0">
                <h1
                    className="text-2xl font-semibold tracking-tight break-words"
                    data-testid="admin-home-heading"
                >
                    {waiting > 0
                        ? t('adminHome.heading.waiting', { count: waiting })
                        : t('adminHome.heading.calm')}
                </h1>
                {summary && (
                    <p
                        className="mt-1 text-muted-foreground"
                        data-testid="admin-home-summary"
                    >
                        {summary}
                    </p>
                )}
            </header>
            <AdminAttention overview={o} />
            <AdminFigures overview={o} />
            <div className="grid gap-3">
                <Suspense
                    fallback={<Skeleton className="h-11 w-full rounded-xl" />}
                >
                    <SystemLine />
                </Suspense>
                <RecentCard events={o.recent} />
            </div>
        </div>
    );
}

/** The system in one sentence: red only when a component is down. */
async function SystemLine() {
    const [t, h] = await Promise.all([
        getT(),
        papi<Schemas['PlatformSystemHealth']>('/platform/system/health')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    const { state, failing } = healthState(h);
    const Icon =
        state === 'ok'
            ? CheckCircle2
            : state === 'down'
              ? CircleAlert
              : CircleHelp;
    const text =
        state === 'ok'
            ? t('adminHome.system.ok')
            : state === 'down'
              ? t('adminHome.system.problem', {
                    names: failing
                        .map((k) =>
                            t(`ops.health.componentNames.${k}` as MessageKey),
                        )
                        .join(', '),
                })
              : t('adminHome.system.unknown');
    return (
        <Link
            href="/system"
            className={cn(
                'group flex items-center gap-2.5 rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-foreground/10 transition-colors outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50',
                state === 'down' &&
                    'bg-destructive/5 text-destructive ring-destructive/30',
            )}
            data-testid="overview-system"
            data-healthy={state === 'ok'}
            data-state={state}
        >
            <Icon
                className={cn(
                    'size-4 shrink-0',
                    state === 'ok' && 'text-success',
                    state === 'unknown' && 'text-muted-foreground',
                )}
                aria-hidden
            />
            <span className="min-w-0 flex-1 font-medium">{text}</span>
            {h && (
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                    {[
                        t('adminHome.system.failedJobs', {
                            count: h.failed_jobs.total,
                        }),
                        t('adminHome.system.version', { version: h.version }),
                    ].join(' · ')}
                </span>
            )}
            <ChevronRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden
            />
        </Link>
    );
}

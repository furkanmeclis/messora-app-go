import { cache, Suspense } from 'react';
import { getLocale, getT } from '@/i18n/server';
import { intlLocale } from '@/i18n/config';
import { dayOf } from '@/lib/admin-days';
import { resolvePeriod, type Period } from '@/lib/admin-period';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import { cn } from '@/lib/utils';
import { Heading } from '../heading';
import { CARD_HEIGHT, KPI_HEIGHT, LoadFailed } from './cards';
import { PeriodBar } from './period-bar';

/** The server half of the dashboard kit: period, header and card slots. */

export type PeriodParams = Promise<{
    period?: string;
    from?: string;
    to?: string;
    compare?: string;
}>;

export async function readPeriod(params: PeriodParams): Promise<Period> {
    return resolvePeriod(await params, dayOf(new Date().toISOString()));
}

/**
 * One card's figures; null when they could not be read, so the other cards
 * stay. Cards that show the same figures share one read per page view.
 */
export const cardRead = cache(async (path: string): Promise<unknown> => {
    try {
        return (await papi<unknown>(path)).data;
    } catch (err) {
        if (err instanceof ApiError) return null;
        throw err;
    }
});

/** The title with the period and the one before it, and the filter bar. */
export async function DashboardHeading({
    title,
    icon,
    period: p,
    testId,
}: {
    title: string;
    icon: React.ReactNode;
    period: Period;
    testId?: string;
}) {
    const [t, locale] = await Promise.all([getT(), getLocale()]);
    const format = new Intl.DateTimeFormat(intlLocale(locale), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
    const range = (from: string, to: string) =>
        from === to
            ? format.format(new Date(from))
            : format.formatRange(new Date(from), new Date(to));
    return (
        <Heading
            icon={icon}
            title={title}
            testId={testId}
            description={[
                range(p.from, p.to),
                p.compare &&
                    t('dashboard.period.before', {
                        range: range(p.previousFrom, p.previousTo),
                    }),
            ]
                .filter(Boolean)
                .join(' · ')}
            actions={<PeriodBar period={p} />}
        />
    );
}

/**
 * Loads one card by itself: a skeleton of the card's height until its
 * figures are there, and a line in its place when they cannot be read.
 */
export function Slot<T>({
    path,
    children,
    className,
    kpi = false,
}: {
    path: string;
    children: (data: T) => React.ReactNode;
    className?: string;
    /** The strip of figures instead of a card. */
    kpi?: boolean;
}) {
    const height = kpi ? KPI_HEIGHT : CARD_HEIGHT;
    return (
        <div className={cn('grid min-w-0', className)}>
            <Suspense
                key={path}
                fallback={
                    <div
                        className={cn(
                            'animate-pulse rounded-xl bg-muted motion-reduce:animate-none',
                            height,
                        )}
                        data-testid="card-loading"
                    />
                }
            >
                <Loaded path={path} height={height}>
                    {children}
                </Loaded>
            </Suspense>
        </div>
    );
}

async function Loaded<T>({
    path,
    height,
    children,
}: {
    path: string;
    height: string;
    children: (data: T) => React.ReactNode;
}) {
    const data = (await cardRead(path)) as T | null;
    return data === null ? <LoadFailed className={height} /> : children(data);
}

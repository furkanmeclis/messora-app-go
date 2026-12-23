'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowRight,
    ExternalLink,
    RefreshCw,
    TriangleAlert,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useNumbers, useT } from '@/i18n/client';
import {
    checkState,
    rateDiffs,
    safeChanges,
    type CheckState,
} from '@/lib/price-check';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    applyPriceChangesAction,
    runPriceChecksAction,
} from '../price-check-actions';

type Checks = Schemas['PriceChecks'];
type Provider = Schemas['PriceCheckProvider'];
type Change = Schemas['PriceCheckChange'];
type Source = Schemas['PriceCheckSource'];

const NAMES: Record<string, string> = {
    openai: 'OpenAI',
    anthropic: 'Anthropic',
    gemini: 'Google Gemini',
};
const TONE: Record<CheckState, string> = {
    never: 'text-muted-foreground',
    failed: 'border-destructive/40 bg-destructive/10 text-destructive',
    open: 'border-warning/40 bg-warning/10 text-warning',
    ok: 'border-success/40 bg-success/10 text-success',
};
/** On a phone the buttons go below the text. */
const ACTION =
    'max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-3 max-sm:mt-2 max-sm:justify-self-start';
/** Changes shown before "show all". */
const FIRST = 6;

function useRun(sources: Source[]) {
    const router = useRouter();
    const [busy, start] = useTransition();
    return {
        busy,
        check: () =>
            start(async () => {
                if (notify(await runPriceChecksAction(sources)))
                    router.refresh();
            }),
    };
}

function CheckButton({ busy, check }: ReturnType<typeof useRun>) {
    const t = useT();
    return (
        <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={check}
            data-testid="price-check-run"
        >
            <RefreshCw className={cn(busy && 'animate-spin')} />
            {t(busy ? 'priceCheck.checking' : 'priceCheck.check')}
        </Button>
    );
}

/** Last check, last update and the page that is read. */
function Facts({
    status,
    updated,
}: {
    status: Schemas['PriceCheckStatus'];
    updated: string | null;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const at = (d: string | null | undefined) =>
        d ? fmt(d) : t('priceCheck.notYet');
    return (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <div className="flex gap-1">
                <dt>{t('priceCheck.lastCheck')}</dt>
                <dd className="text-foreground">
                    {at(status.last_checked_at)}
                </dd>
            </div>
            {status.error && (
                <div className="flex gap-1">
                    <dt>{t('priceCheck.lastRead')}</dt>
                    <dd className="text-foreground">
                        {at(status.last_read_at)}
                    </dd>
                </div>
            )}
            <div className="flex gap-1">
                <dt>{t('priceCheck.lastUpdate')}</dt>
                <dd className="text-foreground">{at(updated)}</dd>
            </div>
            <a
                href={status.url.replace(/\.md$/, '')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
            >
                {t('priceCheck.source')}
                <ExternalLink className="size-3" />
            </a>
        </dl>
    );
}

function Failure({ status }: { status: Schemas['PriceCheckStatus'] }) {
    const t = useT();
    if (!status.error) return null;
    return (
        <Alert variant="destructive" data-testid="price-check-error">
            <TriangleAlert />
            <AlertTitle>{t('priceCheck.failed')}</AlertTitle>
            <AlertDescription>
                <p>{t('priceCheck.failedHint')}</p>
                <p className="font-mono text-xs break-all">{status.error}</p>
            </AlertDescription>
        </Alert>
    );
}

function Off({ scheduled }: { scheduled: boolean }) {
    const t = useT();
    return scheduled ? null : (
        <p className="text-xs text-muted-foreground">{t('priceCheck.off')}</p>
    );
}

/** Whether Meta published a rate card that is not imported. */
export function MetaPriceCheck({ checks }: { checks: Checks }) {
    const t = useT();
    const day = useFormatDate();
    const run = useRun(['meta']);
    const { status, cards, last_updated_at } = checks.meta;
    const state = checkState(
        status,
        cards.some((c) => !c.imported),
    );
    return (
        <Card className="mb-6" data-testid="price-check-meta">
            <CardHeader className="max-sm:grid-cols-1!">
                <CardTitle className="flex flex-wrap items-center gap-2">
                    {t('priceCheck.title')}
                    <Badge variant="outline" className={TONE[state]}>
                        {t(`priceCheck.metaState.${state}`)}
                    </Badge>
                </CardTitle>
                <CardDescription>{t('priceCheck.metaAbout')}</CardDescription>
                <CardAction className={ACTION}>
                    <CheckButton {...run} />
                </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
                <Failure status={status} />
                {cards.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {cards.map((c) => (
                            <li
                                key={c.effective_from}
                                className="flex items-center justify-between gap-3 rounded-lg border p-3"
                            >
                                <span className="grid gap-0.5">
                                    <span className="text-xs text-muted-foreground">
                                        {t(
                                            c.upcoming
                                                ? 'priceCheck.upcoming'
                                                : 'priceCheck.inForce',
                                        )}
                                    </span>
                                    <span className="font-medium">
                                        {day(c.effective_from)}
                                    </span>
                                </span>
                                <Badge
                                    variant="outline"
                                    className={TONE[c.imported ? 'ok' : 'open']}
                                >
                                    {t(
                                        c.imported
                                            ? 'priceCheck.imported'
                                            : 'priceCheck.missing',
                                    )}
                                </Badge>
                            </li>
                        ))}
                    </ul>
                )}
                {state === 'open' && (
                    <p className="text-sm">{t('priceCheck.metaTodo')}</p>
                )}
                <Facts status={status} updated={last_updated_at ?? null} />
                <Off scheduled={checks.scheduled} />
            </CardContent>
        </Card>
    );
}

/** The AI prices that differ from the providers' pages. */
export function AIPriceCheck({ checks }: { checks: Checks }) {
    const t = useT();
    const run = useRun(['openai', 'anthropic', 'gemini']);
    const router = useRouter();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const apply = async (picked: [Provider, Change][]) => {
        const held = picked.some(([, c]) => c.held.length > 0);
        const ok = await ask({
            title: t('priceCheck.applyTitle', { count: picked.length }),
            description: t(
                held ? 'priceCheck.applyHeld' : 'priceCheck.applyBody',
            ),
            confirmLabel: t('priceCheck.apply'),
            destructive: held,
        });
        if (!ok) return;
        start(async () => {
            notify(
                await applyPriceChangesAction(
                    picked.map(([p, c]) => ({
                        provider_kind: p.provider_kind,
                        model: c.model,
                        digest: c.digest,
                        confirm_held: held,
                    })),
                ),
            );
            router.refresh();
        });
    };
    const safe = checks.providers.flatMap((p) =>
        safeChanges(p.changes).map((c): [Provider, Change] => [p, c]),
    );
    return (
        <Card className="mb-6" data-testid="price-check-ai">
            <CardHeader className="max-sm:grid-cols-1!">
                <CardTitle>{t('priceCheck.title')}</CardTitle>
                <CardDescription>{t('priceCheck.aiAbout')}</CardDescription>
                <CardAction className={cn(ACTION, 'flex flex-wrap gap-2')}>
                    <CheckButton {...run} />
                    {safe.length > 1 && (
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => apply(safe)}
                            data-testid="price-check-apply-all"
                        >
                            {t('priceCheck.applyAll', { count: safe.length })}
                        </Button>
                    )}
                </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
                <Off scheduled={checks.scheduled} />
                <div className="divide-y rounded-lg border">
                    {checks.providers.map((p) => (
                        <ProviderCheck
                            key={p.provider_kind}
                            provider={p}
                            busy={busy}
                            onApply={(c) => apply([[p, c]])}
                        />
                    ))}
                </div>
                <p className="text-xs text-muted-foreground">
                    {t('priceCheck.notChecked')}
                </p>
            </CardContent>
        </Card>
    );
}

function ProviderCheck({
    provider: p,
    busy,
    onApply,
}: {
    provider: Provider;
    busy: boolean;
    onApply: (c: Change) => void;
}) {
    const t = useT();
    const [all, setAll] = useState(false);
    const state = checkState(p.status, p.changes.length > 0);
    // Changed prices first: a new one only waits for its first figures.
    const changes = p.changes.toSorted((a, b) =>
        a.change === b.change ? 0 : a.change === 'changed' ? -1 : 1,
    );
    const shown = all ? changes : changes.slice(0, FIRST);
    return (
        <section
            className="grid gap-3 p-4"
            data-testid={`price-check-${p.provider_kind}`}
        >
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-medium">{NAMES[p.provider_kind]}</h3>
                <Badge variant="outline" className={TONE[state]}>
                    {state === 'open'
                        ? t('priceCheck.differences', {
                              count: p.changes.length,
                          })
                        : t(`priceCheck.state.${state}`)}
                </Badge>
            </div>
            <Failure status={p.status} />
            {shown.length > 0 && (
                <ul className="grid gap-2">
                    {shown.map((c) => (
                        <ChangeRow
                            key={c.model}
                            change={c}
                            busy={busy}
                            onApply={() => onApply(c)}
                        />
                    ))}
                </ul>
            )}
            {changes.length > FIRST && (
                <Button
                    variant="ghost"
                    size="sm"
                    className="justify-self-start"
                    onClick={() => setAll(!all)}
                >
                    {all
                        ? t('priceCheck.showLess')
                        : t('priceCheck.showAll', { count: changes.length })}
                </Button>
            )}
            {p.unchecked.length > 0 && (
                <p className="text-xs text-muted-foreground">
                    {t('priceCheck.unlisted')}{' '}
                    <span className="font-mono break-words">
                        {p.unchecked.join(', ')}
                    </span>
                </p>
            )}
            <Facts status={p.status} updated={p.last_updated_at ?? null} />
        </section>
    );
}

function ChangeRow({
    change: c,
    busy,
    onApply,
}: {
    change: Change;
    busy: boolean;
    onApply: () => void;
}) {
    const t = useT();
    const { amount, number } = useNumbers();
    const other = c.current && c.current.currency !== 'USD';
    const money = (v: string | null, currency?: string) =>
        v === null ? '–' : currency ? amount(v, currency) : `$${amount(v)}`;
    const diffs = rateDiffs(c.current, c.next);
    const levels = [...new Set(diffs.map((d) => d.over))];
    const held = c.held.length > 0;
    return (
        <li
            className={cn(
                'grid gap-3 rounded-lg bg-muted/40 p-3 sm:grid-cols-[1fr_auto] sm:items-start',
                held && 'bg-warning/10',
            )}
            data-testid={`price-change-${c.model}`}
        >
            <div className="grid min-w-0 gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm break-all">
                        {c.model}
                    </span>
                    {c.change === 'new' && (
                        <Badge variant="secondary">{t('priceCheck.new')}</Badge>
                    )}
                    {held && (
                        <Badge variant="outline" className={TONE.open}>
                            {t('priceCheck.heldBadge')}
                        </Badge>
                    )}
                </div>
                {levels.map((over) => (
                    <div
                        key={over ?? 'base'}
                        className="flex flex-wrap gap-x-5 gap-y-1 text-sm"
                    >
                        {over !== null && (
                            <span className="w-full text-xs text-muted-foreground">
                                {t('priceCheck.over', { count: number(over) })}
                            </span>
                        )}
                        {diffs
                            .filter((d) => d.over === over)
                            .map((d) => (
                                <span
                                    key={d.rate}
                                    className="inline-flex items-center gap-1"
                                >
                                    <span className="text-muted-foreground">
                                        {t(`priceCheck.rates.${d.rate}`)}
                                    </span>
                                    {d.from !== null && (
                                        <>
                                            <span className="tabular-nums line-through decoration-muted-foreground">
                                                {money(
                                                    d.from,
                                                    other
                                                        ? c.current?.currency
                                                        : undefined,
                                                )}
                                            </span>
                                            <ArrowRight className="size-3 text-muted-foreground" />
                                        </>
                                    )}
                                    <span className="font-medium tabular-nums">
                                        {money(d.to)}
                                    </span>
                                </span>
                            ))}
                    </div>
                ))}
                {held && (
                    <p className="text-xs text-warning">
                        {c.held.map((h) => t(`priceCheck.held.${h}`)).join(' ')}
                    </p>
                )}
            </div>
            <Button
                size="sm"
                variant={held ? 'outline' : 'secondary'}
                className="justify-self-start"
                disabled={busy}
                onClick={onApply}
            >
                {t(held ? 'priceCheck.reviewApply' : 'priceCheck.apply')}
            </Button>
        </li>
    );
}

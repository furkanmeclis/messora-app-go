'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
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
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import { formatCredits } from '@/lib/plan';
import {
    dayName,
    daysKey,
    goingOn,
    inOrder,
    runReason,
    type Routine,
    type RoutineKind,
    type RoutineRun,
} from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import {
    deleteRoutineAction,
    routineRunsAction,
    runRoutineAction,
    updateRoutineAction,
} from './actions';
import { RoutineForm } from './routine-form';
import { NightSummary } from './summary';

type Form = { kind: RoutineKind; routine?: Routine };

/** What Ora does by itself for the member: list, add, change, last runs. */
export function RoutinesClient({
    routines,
    options,
    run,
}: {
    routines: Routine[];
    options: Schemas['AssistantRoutineOptions'];
    /** The run a notification points at. */
    run: RoutineRun | null;
}) {
    const t = useT();
    const router = useRouter();
    const [form, setForm] = useState<Form | null>(null);
    const [shown, setShown] = useState<RoutineRun | null>(run);
    const close = () => {
        setShown(null);
        if (run) router.replace('/assistant/routines', { scroll: false });
    };
    const free = options.kinds.filter(
        (k) => k.kind === 'task' || !routines.some((r) => r.kind === k.kind),
    );
    return (
        <div className="grid max-w-4xl gap-8">
            {routines.length === 0 ? (
                <div
                    className="rounded-2xl border border-dashed p-6 text-center"
                    data-testid="routines-empty"
                >
                    <p className="font-medium">{t('routines.empty')}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {t('routines.emptyHint')}
                    </p>
                </div>
            ) : (
                <ul className="grid gap-4" data-testid="routines">
                    {routines.map((r) => (
                        <li key={r.id}>
                            <RoutineCard
                                r={r}
                                onEdit={() =>
                                    setForm({ kind: r.kind, routine: r })
                                }
                                onSummary={setShown}
                            />
                        </li>
                    ))}
                </ul>
            )}
            {free.length > 0 && (
                <section aria-label={t('routines.add')}>
                    <h2 className="mb-3 font-semibold">{t('routines.add')}</h2>
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {free.map((k) => (
                            <li
                                key={k.kind}
                                className="flex flex-col rounded-2xl border bg-card p-4"
                            >
                                <h3 className="text-sm font-medium">
                                    {t(`routines.kinds.${k.kind}`)}
                                </h3>
                                <p className="mt-1 mb-3 flex-1 text-sm text-muted-foreground">
                                    {t(`routines.kindHints.${k.kind}`)}
                                </p>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="self-start"
                                    data-testid={`routine-add-${k.kind}`}
                                    aria-label={t('routines.addTitle', {
                                        kind: t(`routines.kinds.${k.kind}`),
                                    })}
                                    onClick={() => setForm({ kind: k.kind })}
                                >
                                    <Plus /> {t('routines.add')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {form && (
                <RoutineForm
                    {...form}
                    timezone={options.timezone}
                    estimate={options.kinds.find((k) => k.kind === form.kind)}
                    onClose={() => setForm(null)}
                />
            )}
            <Dialog open={!!shown?.summary} onOpenChange={(o) => !o && close()}>
                <DialogContent
                    aria-describedby={undefined}
                    className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
                >
                    <DialogHeader>
                        <DialogTitle>{t('routines.summary.title')}</DialogTitle>
                    </DialogHeader>
                    {shown?.summary && <NightSummary s={shown.summary} />}
                </DialogContent>
            </Dialog>
        </div>
    );
}

function RoutineCard({
    r,
    onEdit,
    onSummary,
}: {
    r: Routine;
    onEdit: () => void;
    onSummary: (run: RoutineRun) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const date = useFormatDateTime();
    const router = useRouter();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const [runs, setRuns] = useState<RoutineRun[] | null>(null);
    const name = r.title || t(`routines.kinds.${r.kind}`);
    const known = daysKey(r.days);
    const days = known
        ? t(known)
        : inOrder(r.days)
              .map((d) => dayName(d, locale))
              .join(', ');
    const last = r.last_run;
    const running = goingOn(last);
    const load = useCallback(async () => {
        const x = await routineRunsAction(r.id);
        if (x.ok) setRuns(x.data ?? []);
    }, [r.id]);
    // A run that was started here ends within minutes: look until it did.
    useEffect(() => {
        if (!running) return;
        const timer = setInterval(() => router.refresh(), 4000);
        return () => clearInterval(timer);
    }, [running, router]);
    const act = (fn: () => Promise<{ ok: boolean }>) =>
        start(async () => {
            await fn();
            router.refresh();
        });
    const remove = async () => {
        if (
            await ask({
                title: t('routines.deleteTitle'),
                description: t('routines.deleteBody'),
                confirmLabel: t('routines.delete'),
                destructive: true,
            })
        )
            act(async () => {
                const x = await deleteRoutineAction(r.id);
                notify(x);
                return x;
            });
    };
    return (
        <Card data-testid="routine" data-kind={r.kind} data-status={r.status}>
            <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 break-words">{name}</span>
                    <Badge
                        variant={
                            r.status === 'active'
                                ? 'secondary'
                                : r.status === 'stopped'
                                  ? 'destructive'
                                  : 'outline'
                        }
                    >
                        {t(`routines.status.${r.status}`)}
                    </Badge>
                </CardTitle>
                <CardDescription>
                    {t('routines.at', { days, time: r.time })} ·{' '}
                    {t('routines.zone', {
                        zone: r.timezone.replaceAll('_', ' '),
                    })}
                    {r.next_run_at && (
                        <>
                            <br />
                            {t('routines.next', { when: date(r.next_run_at) })}
                        </>
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {r.stop_reason && (
                    <p className="text-sm text-destructive" role="status">
                        {t(`routines.stop.${r.stop_reason}`)}
                    </p>
                )}
                {r.kind === 'task' && (
                    <p className="line-clamp-3 text-sm whitespace-pre-line text-muted-foreground">
                        {r.instructions}
                    </p>
                )}
                {last ? (
                    <RunLine run={last} onSummary={onSummary} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {t('routines.noRuns')}
                    </p>
                )}
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || running}
                        onClick={() =>
                            act(async () => {
                                const x = await runRoutineAction(r.id);
                                notify(x);
                                return x;
                            })
                        }
                    >
                        {running ? <Spinner /> : <Play />}
                        {t('routines.runNow')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={onEdit}
                    >
                        <Pencil /> {t('routines.edit')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                            act(async () => {
                                const x = await updateRoutineAction(r.id, {
                                    active: r.status !== 'active',
                                });
                                notify(x);
                                return x;
                            })
                        }
                    >
                        {r.status === 'active' ? <Pause /> : <Play />}
                        {t(
                            r.status === 'active'
                                ? 'routines.pause'
                                : 'routines.start',
                        )}
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={busy}
                        onClick={() => void remove()}
                    >
                        <Trash2 /> {t('routines.delete')}
                    </Button>
                </div>
                {last && (
                    <details
                        className="text-sm"
                        onToggle={(e) =>
                            e.currentTarget.open && runs === null && void load()
                        }
                    >
                        <summary className="cursor-pointer font-medium">
                            {t('routines.runs')}
                        </summary>
                        {runs === null ? (
                            <Spinner className="mt-3" />
                        ) : (
                            <ul className="mt-3 divide-y">
                                {runs.map((x) => (
                                    <li key={x.id} className="py-2">
                                        <RunLine
                                            run={x}
                                            onSummary={onSummary}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </details>
                )}
            </CardContent>
        </Card>
    );
}

function RunLine({
    run,
    onSummary,
}: {
    run: RoutineRun;
    onSummary: (run: RoutineRun) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const date = useFormatDateTime();
    const why = runReason(run);
    return (
        <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
            data-testid="routine-run"
            data-status={run.status}
        >
            <span className="text-muted-foreground">{date(run.due_at)}</span>
            <span className="font-medium">
                {t(`routines.runStatus.${run.status}`)}
            </span>
            {run.credits > 0 && (
                <span className="text-muted-foreground">
                    {t('routines.credits', {
                        credits: formatCredits(run.credits, locale),
                    })}
                </span>
            )}
            {run.waits_for_approval && (
                <Badge variant="outline">{t('routines.waits')}</Badge>
            )}
            {run.summary && (
                <Button
                    size="sm"
                    variant="link"
                    className="h-auto p-0"
                    onClick={() => onSummary(run)}
                >
                    {t('routines.openSummary')}
                </Button>
            )}
            {run.kind === 'suggestions' && run.status === 'done' && (
                <Button asChild size="sm" variant="link" className="h-auto p-0">
                    <Link href="/ai-profiles/suggestions">
                        {t('routines.suggestions.link')}
                    </Link>
                </Button>
            )}
            {run.thread_id && (
                <Button asChild size="sm" variant="link" className="h-auto p-0">
                    <Link href={`/assistant?chat=${run.thread_id}`}>
                        <ExternalLink /> {t('routines.openChat')}
                    </Link>
                </Button>
            )}
            {why && (
                <span className="w-full text-muted-foreground">{t(why)}</span>
            )}
        </div>
    );
}

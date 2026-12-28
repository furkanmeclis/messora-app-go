'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Database, FileText, Search, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useLocale, useT } from '@/i18n/client';
import { formatBytes } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { purgeRunAction, startPurgeAction } from '../purge-actions';
import { useNum } from './google/google-ui';

type Run = Schemas['PlatformPurgeRun'];

const over = (r: Run) => r.status !== 'queued' && r.status !== 'running';

/**
 * Deletes a company or an account for good. Opening it counts what would go
 * (nothing changes yet); the button works only after the company's address,
 * or the account's e-mail, is typed.
 */
export function PurgeDialog({
    kind,
    targetId,
    name,
    back,
    ended = false,
}: {
    kind: Schemas['PlatformPurgeKind'];
    targetId: string;
    name: string;
    /** Where to go when the record is gone. */
    back: string;
    /** The approved deletion of an ended workspace. */
    ended?: boolean;
}) {
    const t = useT();
    const id = useId();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [check, setCheck] = useState<Run | null>(null);
    const [counting, setCounting] = useState(false);
    const [purging, setPurging] = useState(false);
    const [accounts, setAccounts] = useState(false);
    const [typed, setTyped] = useState('');
    const [error, setError] = useState<string | null>(null);
    // A newer start, or closing, ends the polling of an older run.
    const turn = useRef(0);
    useEffect(
        () => () => {
            turn.current++;
        },
        [],
    );

    const run = useCallback(
        async (
            body: Pick<
                Schemas['CreatePlatformPurgeRequest'],
                'execute' | 'include_accounts' | 'confirm'
            >,
        ): Promise<Run | null> => {
            const mine = ++turn.current;
            setError(null);
            let r = await startPurgeAction({
                kind,
                target_id: targetId,
                ended,
                ...body,
            });
            while (mine === turn.current) {
                if (!r.ok) {
                    setError(r.message);
                    return null;
                }
                if (over(r.data)) return r.data;
                await new Promise((next) => setTimeout(next, 1000));
                if (mine !== turn.current) return null;
                r = await purgeRunAction(r.data.id);
            }
            return null;
        },
        [kind, targetId, ended],
    );

    const count = async (withAccounts: boolean) => {
        // The last figures stay in place while they are counted again.
        setCounting(true);
        const r = await run({
            execute: false,
            include_accounts: withAccounts,
        });
        setCounting(false);
        if (r?.status === 'failed') setError(t('platform.purge.checkFailed'));
        else if (r) setCheck(r);
    };

    const execute = async () => {
        setPurging(true);
        const r = await run({
            execute: true,
            include_accounts: accounts,
            confirm: typed.trim(),
        });
        setPurging(false);
        if (!r) return;
        if (r.status === 'completed') {
            toast.success(t('platform.purge.done', { name }));
            setOpen(false);
            router.push(back);
            router.refresh();
            return;
        }
        // Refused at the last moment: show why. Failed: it can be started
        // again.
        if (r.status === 'refused') setCheck(r);
        else setError(t('platform.purge.failed'));
    };

    const change = (o: boolean) => {
        // The worker goes on; closing must not hide it by accident.
        if (purging) return;
        setOpen(o);
        if (o) {
            setAccounts(false);
            setTyped('');
            setCheck(null);
            void count(false);
        } else turn.current++;
    };

    const report = check?.report;
    const blocked = (report?.blockers.length ?? 0) > 0;
    const confirm = report?.confirm ?? '';
    return (
        <>
            <Button
                variant="destructive"
                onClick={() => change(true)}
                data-testid="purge-open"
            >
                <Trash2 /> {t('platform.purge.button')}
            </Button>
            <Dialog open={open} onOpenChange={change}>
                <DialogContent
                    className="max-h-[90svh] overflow-y-auto sm:max-w-xl"
                    data-testid="purge-dialog"
                >
                    <DialogHeader>
                        <DialogTitle>
                            {t('platform.purge.title', { name })}
                        </DialogTitle>
                        <DialogDescription>
                            {ended
                                ? t('platform.purge.endedBody')
                                : kind === 'company'
                                  ? t('platform.purge.companyBody')
                                  : t('platform.purge.accountBody')}
                        </DialogDescription>
                    </DialogHeader>

                    {error && (
                        <Alert variant="destructive">
                            <Ban />
                            <AlertTitle>{error}</AlertTitle>
                        </Alert>
                    )}
                    {!report && !error && (
                        <div
                            className="grid gap-3"
                            aria-busy="true"
                            aria-label={t('platform.purge.checking')}
                        >
                            <p className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Spinner /> {t('platform.purge.checking')}
                            </p>
                            <Skeleton className="h-20" />
                        </div>
                    )}
                    {report && blocked && (
                        <Alert
                            variant="destructive"
                            data-testid="purge-blocked"
                        >
                            <Ban />
                            <AlertTitle>
                                {t('platform.purge.blocked')}
                            </AlertTitle>
                            <AlertDescription>
                                <ul className="list-disc pl-4">
                                    {report.blockers.map((b) => (
                                        <li key={b.code}>
                                            {t(
                                                `platform.purge.blockers.${b.code}`,
                                                { count: b.count },
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </AlertDescription>
                        </Alert>
                    )}
                    {report && !blocked && (
                        <>
                            <div
                                className={cn(counting && 'opacity-50')}
                                aria-busy={counting}
                            >
                                <Report report={report} kind={kind} />
                            </div>
                            {report.keeps_records && (
                                <Alert data-testid="purge-keeps">
                                    <FileText />
                                    <AlertDescription>
                                        {t('platform.purge.keepsRecords')}
                                    </AlertDescription>
                                </Alert>
                            )}
                            {kind === 'company' &&
                                !ended &&
                                report.sole_accounts > 0 && (
                                    <Label
                                        htmlFor={`${id}-accounts`}
                                        className="flex items-start gap-3 rounded-lg border p-3 font-normal"
                                    >
                                        <Switch
                                            id={`${id}-accounts`}
                                            checked={accounts}
                                            disabled={purging || counting}
                                            onCheckedChange={(v) => {
                                                setAccounts(v);
                                                void count(v);
                                            }}
                                        />
                                        <span className="grid gap-0.5">
                                            <span className="font-medium">
                                                {t(
                                                    'platform.purge.includeAccounts',
                                                    {
                                                        count: report.sole_accounts,
                                                    },
                                                )}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {t(
                                                    'platform.purge.includeAccountsHint',
                                                )}
                                            </span>
                                        </span>
                                    </Label>
                                )}
                            <div className="grid gap-2">
                                <Label htmlFor={`${id}-confirm`}>
                                    <span>
                                        {t('platform.purge.type', {
                                            value: confirm,
                                        })}
                                    </span>
                                </Label>
                                <Input
                                    id={`${id}-confirm`}
                                    value={typed}
                                    autoComplete="off"
                                    spellCheck={false}
                                    disabled={purging}
                                    placeholder={confirm}
                                    className="font-mono"
                                    onChange={(e) => setTyped(e.target.value)}
                                />
                            </div>
                        </>
                    )}

                    <DialogFooter>
                        <Button
                            variant="ghost"
                            disabled={purging}
                            onClick={() => change(false)}
                        >
                            {blocked ? t('common.close') : t('common.cancel')}
                        </Button>
                        {error && !purging && (
                            <Button
                                variant="outline"
                                onClick={() => void count(accounts)}
                            >
                                {t('platform.purge.again')}
                            </Button>
                        )}
                        {!blocked && (
                            <Button
                                variant="destructive"
                                disabled={
                                    purging ||
                                    counting ||
                                    !report ||
                                    !confirm ||
                                    typed.trim().toLowerCase() !==
                                        confirm.toLowerCase()
                                }
                                onClick={() => void execute()}
                                data-testid="purge-execute"
                            >
                                {purging ? <Spinner /> : <Trash2 />}
                                {purging
                                    ? t('platform.purge.running')
                                    : t('platform.purge.button')}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

/** What would go, in numbers; the tables behind them on demand. */
function Report({
    report,
    kind,
}: {
    report: Schemas['PlatformPurgeReport'];
    kind: Schemas['PlatformPurgeKind'];
}) {
    const t = useT();
    const locale = useLocale();
    const num = useNum();
    const cells = [
        {
            icon: Database,
            label: t('platform.purge.rows'),
            value: num(report.rows),
        },
        {
            icon: FileText,
            label: t('platform.purge.files'),
            value: num(report.file_count),
            hint:
                report.file_count > 0
                    ? formatBytes(report.file_bytes, locale)
                    : undefined,
        },
        ...(report.search_documents !== undefined
            ? [
                  {
                      icon: Search,
                      label: t('platform.purge.search'),
                      value: num(report.search_documents),
                  },
              ]
            : []),
        ...(kind === 'company'
            ? [
                  {
                      icon: Users,
                      label: t('platform.purge.accounts'),
                      value: num(report.accounts),
                  },
              ]
            : []),
    ];
    const tables = Object.entries(report.tables).sort(
        ([a, x], [b, y]) => y - x || a.localeCompare(b),
    );
    return (
        <div className="grid gap-3" data-testid="purge-report">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {cells.map((c) => (
                    <div key={c.label} className="rounded-lg border p-3">
                        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <c.icon className="size-3.5 shrink-0" />
                            {c.label}
                        </dt>
                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                            {c.value}
                        </dd>
                        {c.hint && (
                            <dd className="text-xs text-muted-foreground">
                                {c.hint}
                            </dd>
                        )}
                    </div>
                ))}
            </dl>
            {tables.length > 0 && (
                <details className="rounded-lg border text-sm">
                    <summary className="cursor-pointer px-3 py-2 font-medium">
                        {t('platform.purge.tables', { count: tables.length })}
                    </summary>
                    <ul className="max-h-48 divide-y overflow-y-auto border-t px-3">
                        {tables.map(([name, n]) => (
                            <li
                                key={name}
                                className="flex justify-between gap-4 py-1.5"
                            >
                                <span className="font-mono text-xs break-all">
                                    {name}
                                </span>
                                <span className="tabular-nums">{num(n)}</span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}

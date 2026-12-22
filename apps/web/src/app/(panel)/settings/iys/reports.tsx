'use client';

import { useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { overdue } from '@/lib/iys';
import type { Schemas } from '@/lib/types';
import { Section } from '../section';
import {
    approveIysReportAction,
    cancelIysReportAction,
    listIysReportsAction,
} from './actions';

type Report = Schemas['IysReport'];
type State = Report['state'];
const STATES: State[] = [
    'awaiting_approval',
    'queued',
    'sent',
    'failed',
    'cancelled',
];

/** Opt-out reports to İYS: approve, cancel with a reason, filter. */
export function IysReports({
    initial,
    readOnly,
}: {
    initial: { items: Report[]; next: string | null };
    readOnly: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [state, setState] = useState<State | ''>('');
    const [items, setItems] = useState(initial.items);
    const [next, setNext] = useState(initial.next);
    const [cancelling, setCancelling] = useState<Report | null>(null);
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();

    const load = (s: State | '', cursor = '') =>
        start(async () => {
            const r = await listIysReportsAction(s, cursor);
            if (!notify(r)) return;
            setItems((cur) =>
                cursor ? [...cur, ...r.data.items] : r.data.items,
            );
            setNext(r.data.next);
        });
    const replace = (r: Report) =>
        setItems((cur) => cur.map((x) => (x.id === r.id ? r : x)));
    const approve = (id: string) =>
        start(async () => {
            const r = await approveIysReportAction(id);
            if (notify(r)) replace(r.data);
        });
    const cancel = () =>
        start(async () => {
            if (!cancelling) return;
            const r = await cancelIysReportAction(cancelling.id, reason.trim());
            if (notify(r)) {
                replace(r.data);
                setCancelling(null);
                setReason('');
            }
        });

    return (
        <Section
            title={t('iys.reports.title')}
            description={t('iys.reports.description')}
        >
            <div id="reports" className="flex flex-wrap gap-1.5">
                {(['', ...STATES] as const).map((s) => (
                    <Button
                        key={s || 'all'}
                        type="button"
                        size="sm"
                        variant={state === s ? 'default' : 'outline'}
                        disabled={pending}
                        onClick={() => {
                            setState(s);
                            load(s);
                        }}
                    >
                        {s
                            ? t(`iys.reports.states.${s}`)
                            : t('iys.reports.all')}
                    </Button>
                ))}
            </div>
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('iys.reports.empty')}
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm" data-testid="iys-reports">
                        <thead className="text-left text-xs text-muted-foreground">
                            <tr>
                                <th className="py-2 pr-3 font-medium">
                                    {t('iys.reports.columns.phone')}
                                </th>
                                <th className="py-2 pr-3 font-medium">
                                    {t('iys.reports.columns.consentAt')}
                                </th>
                                <th className="py-2 pr-3 font-medium">
                                    {t('iys.reports.columns.source')}
                                </th>
                                <th className="py-2 pr-3 font-medium">
                                    {t('iys.reports.columns.due')}
                                </th>
                                <th className="py-2 pr-3 font-medium">
                                    {t('iys.reports.columns.state')}
                                </th>
                                <th className="py-2" />
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {items.map((r) => (
                                <tr key={r.id} data-state={r.state}>
                                    <td className="py-2 pr-3 tabular-nums">
                                        {r.phone}
                                    </td>
                                    <td className="py-2 pr-3">
                                        {formatDateTime(r.consent_at)}
                                    </td>
                                    <td className="py-2 pr-3">
                                        {t(`iys.reports.sources.${r.source}`)}
                                    </td>
                                    <td className="py-2 pr-3">
                                        {formatDateTime(r.due_at)}
                                        {overdue(r) && (
                                            <Badge
                                                variant="destructive"
                                                className="ml-1.5"
                                            >
                                                {t('iys.reports.overdue')}
                                            </Badge>
                                        )}
                                    </td>
                                    <td className="py-2 pr-3">
                                        <Badge variant="outline">
                                            {t(`iys.reports.states.${r.state}`)}
                                        </Badge>
                                        {r.last_error && (
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {t('iys.reports.attempts', {
                                                    n: r.attempts,
                                                    error: r.last_error,
                                                })}
                                            </p>
                                        )}
                                        {r.cancel_reason && (
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {r.cancel_reason}
                                            </p>
                                        )}
                                    </td>
                                    <td className="py-2 text-right whitespace-nowrap">
                                        {!readOnly &&
                                            (r.state === 'awaiting_approval' ||
                                                r.state === 'failed') && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={pending}
                                                    onClick={() =>
                                                        approve(r.id)
                                                    }
                                                >
                                                    {t('iys.reports.approve')}
                                                </Button>
                                            )}
                                        {!readOnly &&
                                            (r.state === 'awaiting_approval' ||
                                                r.state === 'failed' ||
                                                r.state === 'queued') && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    disabled={pending}
                                                    onClick={() =>
                                                        setCancelling(r)
                                                    }
                                                >
                                                    {t('iys.reports.cancel')}
                                                </Button>
                                            )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {next && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => load(state, next)}
                >
                    {t('iys.reports.more')}
                </Button>
            )}

            <Dialog
                open={!!cancelling}
                onOpenChange={(o) => {
                    if (!o) setCancelling(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('iys.reports.cancelTitle')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('iys.reports.cancelBody')}
                        </DialogDescription>
                    </DialogHeader>
                    <label className="space-y-1.5 text-sm">
                        <span className="font-medium">
                            {t('iys.reports.cancelReason')}
                        </span>
                        <Textarea
                            rows={3}
                            maxLength={500}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </label>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={pending || !reason.trim()}
                            onClick={cancel}
                        >
                            {t('iys.reports.cancel')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Section>
    );
}

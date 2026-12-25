'use client';

import { useState, useTransition } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Section } from '../../../settings/section';
import { saveSLAPoliciesAction } from '../../actions';

type Policy = Schemas['SLAPolicy'];
type Priority = Schemas['TicketPriority'];
const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];

const blank = (p: Priority | null): Policy => ({
    ticket_priority: p,
    first_response_minutes: null,
    next_response_minutes: null,
    resolution_minutes: null,
    warn_before_minutes: 15,
});

function Labelled({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{label}</div>
            {children}
        </div>
    );
}

/** SLA targets of a department, one row per ticket priority, and its
 * breaches. */
export function SLAClient({
    departmentId,
    policies,
    report,
    names,
    tickets,
    manage,
}: {
    departmentId: string;
    policies: Policy[];
    report: Schemas['SLAReportRow'][];
    names: Record<string, string>;
    tickets: boolean;
    manage: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const initial = policies.some((p) => p.ticket_priority === null)
        ? policies
        : [blank(null), ...policies];
    const [server, setServer] = useState(initial);
    const [rows, setRows] = useState(initial);
    const [saving, start] = useTransition();
    const dirty = JSON.stringify(rows) !== JSON.stringify(server);
    const unused = PRIORITIES.filter(
        (p) => !rows.some((r) => r.ticket_priority === p),
    );
    const set = (i: number, patch: Partial<Policy>) =>
        setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const save = () =>
        start(async () => {
            const r = await saveSLAPoliciesAction(departmentId, rows);
            if (notify(r)) {
                setServer(r.data);
                setRows(r.data);
            }
        });
    const target = (
        i: number,
        name: string,
        label: string,
        k:
            | 'first_response_minutes'
            | 'next_response_minutes'
            | 'resolution_minutes',
    ) => (
        <Labelled label={label}>
            <NumberField
                className="w-full max-w-36"
                aria-label={`${name}: ${label}`}
                min={1}
                max={525600}
                value={rows[i]?.[k] ?? null}
                disabled={!manage}
                onValueChange={(n) => set(i, { [k]: n })}
            />
        </Labelled>
    );
    return (
        <div className="space-y-6">
            <Section
                title={t('sla.policies')}
                description={t('sla.policiesHint')}
                readOnly={!manage}
                dirty={dirty}
                saving={saving}
                onSave={save}
                onReset={() => setRows(server)}
            >
                <p className="text-sm text-muted-foreground">
                    {t('sla.whoIsTold')}
                </p>
                <ul className="-my-3 divide-y">
                    {rows.map((r, i) => {
                        const name = r.ticket_priority
                            ? t(`tickets.priorities.${r.ticket_priority}`)
                            : t('sla.conversations');
                        return (
                            <li
                                key={r.ticket_priority ?? 'all'}
                                className="space-y-3 py-4"
                            >
                                <div className="flex min-h-8 items-center justify-between gap-2 text-sm font-medium">
                                    {name}
                                    {manage && r.ticket_priority && (
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`${t('common.remove')}: ${name}`}
                                            onClick={() =>
                                                setRows((rs) =>
                                                    rs.filter(
                                                        (_, j) => j !== i,
                                                    ),
                                                )
                                            }
                                        >
                                            <Trash2 />
                                        </Button>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4">
                                    {target(
                                        i,
                                        name,
                                        t('sla.firstResponse'),
                                        'first_response_minutes',
                                    )}
                                    {target(
                                        i,
                                        name,
                                        t('sla.nextResponse'),
                                        'next_response_minutes',
                                    )}
                                    {tickets &&
                                        target(
                                            i,
                                            name,
                                            t('sla.resolution'),
                                            'resolution_minutes',
                                        )}
                                    <Labelled label={t('sla.warnBefore')}>
                                        <NumberField
                                            className="w-full max-w-36"
                                            aria-label={`${name}: ${t('sla.warnBefore')}`}
                                            min={0}
                                            max={10080}
                                            value={r.warn_before_minutes}
                                            disabled={!manage}
                                            onValueChange={(n) =>
                                                set(i, {
                                                    warn_before_minutes: n ?? 0,
                                                })
                                            }
                                        />
                                    </Labelled>
                                </div>
                            </li>
                        );
                    })}
                </ul>
                {manage && tickets && unused.length > 0 && (
                    <Select
                        value=""
                        onValueChange={(p) =>
                            setRows((rs) => [...rs, blank(p as Priority)])
                        }
                    >
                        <SelectTrigger className="w-56">
                            <Plus className="size-4" />
                            <SelectValue placeholder={t('sla.addPriority')} />
                        </SelectTrigger>
                        <SelectContent>
                            {unused.map((p) => (
                                <SelectItem key={p} value={p}>
                                    {t(`tickets.priorities.${p}`)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                )}
            </Section>
            <Section title={t('sla.report')} description={t('sla.reportHint')}>
                {report.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('sla.noBreaches')}
                    </p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('sla.day')}</TableHead>
                                <TableHead>{t('sla.member')}</TableHead>
                                <TableHead className="text-right">
                                    {t('sla.breaches')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {report.map((r) => (
                                <TableRow
                                    key={`${r.day}-${r.assignee_id ?? ''}`}
                                >
                                    <TableCell>
                                        {new Date(
                                            `${r.day}T00:00:00Z`,
                                        ).toLocaleDateString(locale, {
                                            timeZone: 'UTC',
                                            day: '2-digit',
                                            month: '2-digit',
                                            year: 'numeric',
                                        })}
                                    </TableCell>
                                    <TableCell>
                                        {r.assignee_id
                                            ? (names[r.assignee_id] ?? '—')
                                            : '—'}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {r.breaches}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Section>
        </div>
    );
}

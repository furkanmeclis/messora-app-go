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
import { useT } from '@/i18n/client';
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
    const minutes = (i: number, k: keyof Policy, v: number | null) => (
        <NumberField
            className="w-28"
            min={1}
            max={525600}
            value={v}
            disabled={!manage}
            onValueChange={(n) => set(i, { [k]: n } as Partial<Policy>)}
        />
    );
    return (
        <div className="max-w-4xl space-y-6">
            <Section
                title={t('sla.policies')}
                description={t('sla.policiesHint')}
                readOnly={!manage}
                dirty={dirty}
                saving={saving}
                onSave={save}
                onReset={() => setRows(server)}
            >
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead />
                            <TableHead>{t('sla.firstResponse')}</TableHead>
                            <TableHead>{t('sla.nextResponse')}</TableHead>
                            {tickets && (
                                <TableHead>{t('sla.resolution')}</TableHead>
                            )}
                            <TableHead>{t('sla.warnBefore')}</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((r, i) => (
                            <TableRow key={r.ticket_priority ?? 'all'}>
                                <TableCell className="text-sm">
                                    {r.ticket_priority
                                        ? t(
                                              `tickets.priorities.${r.ticket_priority}`,
                                          )
                                        : t('sla.conversations')}
                                </TableCell>
                                <TableCell>
                                    {minutes(
                                        i,
                                        'first_response_minutes',
                                        r.first_response_minutes,
                                    )}
                                </TableCell>
                                <TableCell>
                                    {minutes(
                                        i,
                                        'next_response_minutes',
                                        r.next_response_minutes,
                                    )}
                                </TableCell>
                                {tickets && (
                                    <TableCell>
                                        {minutes(
                                            i,
                                            'resolution_minutes',
                                            r.resolution_minutes,
                                        )}
                                    </TableCell>
                                )}
                                <TableCell>
                                    <NumberField
                                        className="w-24"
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
                                </TableCell>
                                <TableCell>
                                    {manage && r.ticket_priority && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={t(
                                                'departments.removeMember',
                                            )}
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
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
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
                                    <TableCell>{r.day}</TableCell>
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

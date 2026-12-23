'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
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

type Ticket = Schemas['Ticket'];
type Status = Schemas['TicketStatus'];
type Priority = Schemas['TicketPriority'];
const STATUSES: Status[] = [
    'open',
    'waiting_customer',
    'waiting_internal',
    'resolved',
    'closed',
];
const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];
const ALL = '__all__';

/** The tone of a priority badge. */
export function priorityVariant(
    p: Priority,
): 'destructive' | 'secondary' | 'outline' {
    return p === 'urgent'
        ? 'destructive'
        : p === 'high'
          ? 'secondary'
          : 'outline';
}

/** The tickets table with its filters (kept in the address). */
export function TicketsClient({
    tickets,
    departments,
    filters,
}: {
    tickets: Ticket[];
    departments: Schemas['DepartmentRef'][];
    filters: {
        status: string;
        priority: string;
        department: string;
        mine: boolean;
    };
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const path = usePathname();
    const go = (
        patch: Partial<
            Record<'status' | 'priority' | 'department' | 'mine', string>
        >,
    ) => {
        const p = new URLSearchParams();
        const next = {
            status: filters.status,
            priority: filters.priority,
            department: filters.department,
            mine: filters.mine ? '1' : '',
            ...patch,
        };
        for (const [k, v] of Object.entries(next))
            if (v && v !== ALL) p.set(k, v);
        router.push(p.toString() ? `${path}?${p}` : path);
    };
    const select = (
        value: string,
        onChange: (v: string) => void,
        items: [string, string][],
        label: string,
    ) => (
        <Select value={value || ALL} onValueChange={onChange}>
            <SelectTrigger className="w-48" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>{t('tickets.all')}</SelectItem>
                {items.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                        {l}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                {select(
                    filters.status,
                    (v) => go({ status: v }),
                    STATUSES.map((s) => [s, t(`tickets.statuses.${s}`)]),
                    t('tickets.fields.status'),
                )}
                {select(
                    filters.priority,
                    (v) => go({ priority: v }),
                    PRIORITIES.map((s) => [s, t(`tickets.priorities.${s}`)]),
                    t('tickets.fields.priority'),
                )}
                {departments.length > 0 &&
                    select(
                        filters.department,
                        (v) => go({ department: v }),
                        departments.map((d) => [d.id, d.name]),
                        t('tickets.fields.department'),
                    )}
                <label className="flex items-center gap-2 text-sm">
                    <Switch
                        checked={filters.mine}
                        onCheckedChange={(on) => go({ mine: on ? '1' : '' })}
                    />
                    {t('tickets.mine')}
                </label>
            </div>
            {tickets.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {t('tickets.empty')}
                </p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('tickets.fields.number')}</TableHead>
                            <TableHead>{t('tickets.fields.subject')}</TableHead>
                            <TableHead>{t('tickets.fields.status')}</TableHead>
                            <TableHead>
                                {t('tickets.fields.priority')}
                            </TableHead>
                            <TableHead>
                                {t('tickets.fields.department')}
                            </TableHead>
                            <TableHead>
                                {t('tickets.fields.assignee')}
                            </TableHead>
                            <TableHead>{t('tickets.fields.updated')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {tickets.map((x) => (
                            <TableRow key={x.id} data-testid="ticket-row">
                                <TableCell className="tabular-nums">
                                    #{x.number}
                                </TableCell>
                                <TableCell>
                                    <Link
                                        className="font-medium hover:underline"
                                        href={`/tickets/${x.id}`}
                                    >
                                        {x.subject}
                                    </Link>
                                    <div className="text-xs text-muted-foreground">
                                        {x.contact.name}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    {t(`tickets.statuses.${x.status}`)}
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        variant={priorityVariant(x.priority)}
                                    >
                                        {t(`tickets.priorities.${x.priority}`)}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    {x.department?.name ?? '—'}
                                </TableCell>
                                <TableCell>{x.assignee?.name ?? '—'}</TableCell>
                                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                                    {new Date(x.updated_at).toLocaleString(
                                        locale,
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    );
}

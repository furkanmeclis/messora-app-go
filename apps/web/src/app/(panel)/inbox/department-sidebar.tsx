'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/i18n/client';
import { statusTone } from '@/lib/inbox-departments';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { departmentPresenceAction } from '../departments/actions';
import { useInboxDepartments } from './departments-context';

/** The department picker above the list, with the chosen department's
 * members, their status and open conversations. */
export function DepartmentSidebar({
    selected,
    query,
}: {
    selected?: string;
    /** The list's other filters (kept by the chips). */
    query: string;
}) {
    const hrefFor = (department?: string) => {
        const p = new URLSearchParams(query);
        if (department) p.set('department', department);
        const qs = p.toString();
        return qs ? `/inbox?${qs}` : '/inbox';
    };
    const t = useT();
    const ctx = useInboxDepartments();
    const [members, setMembers] = useState<Schemas['DepartmentPresence'][]>([]);
    useEffect(() => {
        if (!selected) return;
        let live = true;
        void departmentPresenceAction(selected).then((r) => {
            if (live && r.ok) setMembers(r.data);
        });
        return () => {
            live = false;
        };
    }, [selected]);
    if (!ctx || ctx.departments.length === 0) return null;
    const chip = (href: string, active: boolean, label: string) => (
        <Link
            key={href}
            href={href}
            aria-current={active ? 'true' : undefined}
            className={cn(
                'rounded-full border px-2.5 py-0.5 text-xs whitespace-nowrap hover:bg-muted',
                active && 'border-primary bg-primary/10 text-primary',
            )}
        >
            {label}
        </Link>
    );
    return (
        <div
            className="space-y-2 border-b px-3 py-2"
            data-testid="department-sidebar"
        >
            <div className="flex gap-1.5 overflow-x-auto">
                {chip(
                    hrefFor(undefined),
                    !selected,
                    t('departments.inbox.all'),
                )}
                {(ctx.me.readAll
                    ? ctx.departments
                    : ctx.departments.filter((d) =>
                          ctx.me.departments.includes(d.id),
                      )
                ).map((d) => chip(hrefFor(d.id), d.id === selected, d.name))}
            </div>
            {selected && members.length > 0 && (
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {members.map((m) => (
                        <li key={m.user_id} className="flex items-center gap-1">
                            <span
                                aria-label={t(`departments.status.${m.status}`)}
                                className={cn(
                                    'size-2 rounded-full',
                                    statusTone(m.status),
                                )}
                            />
                            {m.name}
                            <span className="tabular-nums">
                                ({m.open_count})
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

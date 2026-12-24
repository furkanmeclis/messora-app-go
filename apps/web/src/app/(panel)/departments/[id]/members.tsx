'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { Search, Trash2, UserPlus, Users } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import {
    RESYNCED,
    useDebouncedRefresh,
    useRealtimeChannel,
    useRealtimeEvents,
} from '@/components/realtime';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import { fold } from '@/i18n/text';
import type { Schemas } from '@/lib/types';
import { Section } from '../../settings/section';
import { setMembersAction } from '../actions';
import { PersonAvatar } from '../person-avatar';

type Role = Schemas['DepartmentRole'];
type Candidate = Schemas['DepartmentMemberCandidate'];
type Member = { user_id: string; name: string; role: Role };

/** The department's members. Every change (add, role, remove) is saved at
 * once; the list shows what the server has. */
export function Members({
    department,
    candidates,
    presence,
    manage,
    canInvite,
    live,
}: {
    department: Schemas['Department'];
    candidates: Candidate[];
    presence: Schemas['DepartmentPresence'][];
    manage: boolean;
    canInvite: boolean;
    /** The member may follow the department's channel. */
    live: boolean;
}) {
    const t = useT();
    const ask = useConfirm();
    const channel = `inbox:department:${department.id}`;
    const refresh = useDebouncedRefresh();
    useRealtimeChannel(live ? channel : undefined);
    useRealtimeEvents((c, e) => {
        if (
            c === channel &&
            (e.type === 'presence.updated' ||
                e.type === 'conversation.updated' ||
                e.type === RESYNCED)
        )
            refresh();
    });
    const [saving, start] = useTransition();
    const server = useMemo<Member[]>(
        () =>
            (department.members ?? []).map((m) => ({
                user_id: m.user.id,
                name: m.user.name,
                role: m.role,
            })),
        [department.members],
    );
    // What was sent, until the page shows the server's answer.
    const [sent, setSent] = useState<{ on: Member[]; rows: Member[] } | null>(
        null,
    );
    const rows = sent && sent.on === server ? sent.rows : server;
    const status = new Map(presence.map((p) => [p.user_id, p]));

    const save = (next: Member[], message: string) => {
        setSent({ on: server, rows: next });
        start(async () => {
            const r = await setMembersAction(
                department.id,
                next.map(({ user_id, role }) => ({ user_id, role })),
                true,
            );
            if (!r.ok) setSent(null);
            notify(r.ok ? { ...r, message } : r);
        });
    };
    const add = (c: Candidate) =>
        save(
            [...rows, { user_id: c.user_id, name: c.name, role: 'member' }],
            t('departments.memberAdded', { name: c.name }),
        );
    const remove = async (m: Member) => {
        if (
            !(await ask({
                title: t('departments.removeConfirm', { name: m.name }),
                description: t('departments.removeConfirmHint'),
                destructive: true,
            }))
        )
            return;
        save(
            rows.filter((x) => x.user_id !== m.user_id),
            t('departments.memberRemoved', { name: m.name }),
        );
    };
    const free = candidates.filter(
        (c) => !rows.some((r) => r.user_id === c.user_id),
    );

    return (
        <Section
            title={
                <span className="flex flex-wrap items-center justify-between gap-2">
                    {t('departments.membersTitle')}
                    {manage && (
                        <AddMember
                            candidates={free}
                            busy={saving}
                            canInvite={canInvite}
                            onAdd={add}
                        />
                    )}
                </span>
            }
            description={t('departments.membersHint')}
        >
            {rows.length === 0 ? (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <Users />
                        </EmptyMedia>
                        <EmptyTitle>{t('departments.noMembers')}</EmptyTitle>
                        <EmptyDescription>
                            {t('departments.noMembersHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <ul className="-my-2 divide-y" data-testid="department-members">
                    {rows.map((m) => {
                        const p = status.get(m.user_id);
                        return (
                            <li
                                key={m.user_id}
                                className="flex items-center gap-2 py-3 text-sm sm:gap-3"
                                data-testid="department-member"
                            >
                                <PersonAvatar
                                    name={m.name}
                                    status={p?.status ?? 'offline'}
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">
                                        {m.name}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {t(
                                            `departments.status.${p?.status ?? 'offline'}`,
                                        )}
                                        {' · '}
                                        {t('departments.openCount', {
                                            count: p?.open_count ?? 0,
                                        })}
                                    </div>
                                </div>
                                {manage ? (
                                    <>
                                        <Select
                                            value={m.role}
                                            disabled={saving}
                                            onValueChange={(v) =>
                                                save(
                                                    rows.map((x) =>
                                                        x.user_id === m.user_id
                                                            ? {
                                                                  ...x,
                                                                  role: v as Role,
                                                              }
                                                            : x,
                                                    ),
                                                    t(
                                                        'departments.membersSaved',
                                                    ),
                                                )
                                            }
                                        >
                                            <SelectTrigger
                                                size="sm"
                                                className="w-26 sm:w-32"
                                                aria-label={t(
                                                    'departments.roleOf',
                                                    { name: m.name },
                                                )}
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="member">
                                                    {t(
                                                        'departments.roles.member',
                                                    )}
                                                </SelectItem>
                                                <SelectItem value="lead">
                                                    {t(
                                                        'departments.roles.lead',
                                                    )}
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            disabled={saving}
                                            aria-label={t(
                                                'departments.removeNamed',
                                                { name: m.name },
                                            )}
                                            onClick={() => void remove(m)}
                                        >
                                            <Trash2 />
                                        </Button>
                                    </>
                                ) : (
                                    <span className="text-muted-foreground">
                                        {t(`departments.roles.${m.role}`)}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Section>
    );
}

/** "Add a member": choosing a person adds them right away. When nobody is
 * left, it says so and where new people come from. */
function AddMember({
    candidates,
    busy,
    canInvite,
    onAdd,
}: {
    candidates: Candidate[];
    busy: boolean;
    canInvite: boolean;
    onAdd: (c: Candidate) => void;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState('');
    const needle = fold(q.trim());
    const shown = candidates.filter((c) => fold(c.name).includes(needle));
    return (
        <Popover
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                setQ('');
            }}
        >
            <PopoverTrigger asChild>
                <Button size="sm" data-testid="add-member">
                    <UserPlus /> {t('departments.addMember')}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 gap-0 p-0">
                {candidates.length === 0 ? (
                    <div
                        className="space-y-2 p-4 text-sm"
                        data-testid="no-candidates"
                    >
                        <p className="font-medium">
                            {t('departments.everyoneIn')}
                        </p>
                        <p className="text-muted-foreground">
                            {t(
                                canInvite
                                    ? 'departments.everyoneInHint'
                                    : 'departments.everyoneInAsk',
                            )}
                        </p>
                        {canInvite && (
                            <Button size="sm" variant="outline" asChild>
                                <Link href="/settings/team">
                                    {t('departments.inviteTeam')}
                                </Link>
                            </Button>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="flex items-center gap-2 border-b px-3">
                            <Search className="size-4 text-muted-foreground" />
                            <input
                                autoFocus
                                value={q}
                                aria-label={t('departments.searchPeople')}
                                placeholder={t('departments.searchPeople')}
                                className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                                onChange={(e) => setQ(e.target.value)}
                            />
                        </div>
                        <ul className="max-h-72 overflow-y-auto p-1">
                            {shown.length === 0 && (
                                <li className="px-2 py-6 text-center text-sm text-muted-foreground">
                                    {t('common.noResults')}
                                </li>
                            )}
                            {shown.map((c) => (
                                <li key={c.user_id}>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onAdd(c)}
                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-normal outline-none hover:bg-accent focus-visible:bg-accent disabled:opacity-50"
                                    >
                                        <PersonAvatar name={c.name} size="sm" />
                                        <span className="truncate">
                                            {c.name}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </PopoverContent>
        </Popover>
    );
}

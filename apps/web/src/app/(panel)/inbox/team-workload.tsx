'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, UsersRound } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { PersonAvatar } from '../departments/person-avatar';
import { handOverAllAction, teamWorkloadAction } from './actions';
import { useInboxDepartments } from './departments-context';

type Person = Schemas['ConversationAssignee'];
type Target = 'user' | 'department' | 'pool';

/** How much everyone has open, and handing all of it over (holiday,
 * illness). Without readAll only one's own can be handed over. */
export function TeamWorkload({
    me,
    readAll,
}: {
    me: string;
    readAll: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [people, setPeople] = useState<Person[] | null>(null);
    const [from, setFrom] = useState<Person | null>(null);
    const [loading, start] = useTransition();
    const load = () =>
        start(async () => {
            const r = await teamWorkloadAction();
            if (r.ok) setPeople(r.data);
            else notify(r);
        });
    return (
        <Sheet
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) load();
            }}
        >
            <Button
                variant="ghost"
                size="icon"
                aria-label={t('inbox.team.button')}
                title={t('inbox.team.button')}
                data-testid="team-workload"
                onClick={() => {
                    setOpen(true);
                    load();
                }}
            >
                <UsersRound />
            </Button>
            <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
                <SheetHeader>
                    <SheetTitle>{t('inbox.team.title')}</SheetTitle>
                    <SheetDescription>{t('inbox.team.hint')}</SheetDescription>
                </SheetHeader>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                    {!people ? (
                        loading && <Spinner className="mx-auto my-8" />
                    ) : people.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('inbox.team.empty')}
                        </p>
                    ) : (
                        <ul className="divide-y" data-testid="team-list">
                            {people.map((p) => (
                                <PersonRow
                                    key={p.id}
                                    p={p}
                                    showAll={readAll}
                                    mine={p.id === me}
                                    onShow={() => setOpen(false)}
                                    onHandOver={
                                        p.open > 0 && (readAll || p.id === me)
                                            ? () => setFrom(p)
                                            : undefined
                                    }
                                />
                            ))}
                        </ul>
                    )}
                </div>
            </SheetContent>
            {from && people && (
                <HandOverDialog
                    from={from}
                    people={people.filter((p) => p.active && p.id !== from.id)}
                    me={me}
                    onClose={() => setFrom(null)}
                    onDone={() => {
                        setFrom(null);
                        load();
                        router.refresh();
                    }}
                />
            )}
        </Sheet>
    );
}

function PersonRow({
    p,
    showAll,
    mine,
    onShow,
    onHandOver,
}: {
    p: Person;
    showAll: boolean;
    mine: boolean;
    onShow: () => void;
    onHandOver?: () => void;
}) {
    const t = useT();
    const counts = (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
            {t('inbox.team.open', { count: p.open })}
            {p.tickets > 0 && (
                <span>· {t('inbox.team.tickets', { count: p.tickets })}</span>
            )}
            {p.overdue + p.overdue_tickets > 0 && (
                <Badge variant="destructive" className="h-5 px-1.5">
                    {t('inbox.team.overdue', {
                        count: p.overdue + p.overdue_tickets,
                    })}
                </Badge>
            )}
        </span>
    );
    const name = (
        <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{p.name}</span>
            {!p.active && (
                <Badge variant="outline">{t('inbox.team.inactive')}</Badge>
            )}
        </span>
    );
    const visible = showAll || mine;
    return (
        <li
            className="flex items-center gap-3 py-3"
            data-testid="team-person"
            data-person={p.id}
        >
            <PersonAvatar name={p.name} status={p.status} size="sm" />
            {visible ? (
                <Link
                    href={`/inbox?assignee=${mine ? 'me' : p.id}`}
                    onClick={onShow}
                    aria-label={t('inbox.team.show', { name: p.name })}
                    aria-describedby={`team-${p.id}`}
                    className="min-w-0 flex-1 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {name}
                    <span id={`team-${p.id}`}>{counts}</span>
                </Link>
            ) : (
                <span className="min-w-0 flex-1">
                    {name}
                    {counts}
                </span>
            )}
            {onHandOver && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={onHandOver}
                    aria-label={t('inbox.team.handOverOf', { name: p.name })}
                    data-testid="hand-over"
                >
                    <ArrowRightLeft /> {t('inbox.team.handOver')}
                </Button>
            )}
        </li>
    );
}

function HandOverDialog({
    from,
    people,
    me,
    onClose,
    onDone,
}: {
    from: Person;
    people: Person[];
    me: string;
    onClose: () => void;
    onDone: () => void;
}) {
    const t = useT();
    const ctx = useInboxDepartments();
    const departments = ctx?.canTransfer ? ctx.departments : [];
    const [to, setTo] = useState<Target>('user');
    const [user, setUser] = useState('');
    const [department, setDepartment] = useState('');
    const [busy, start] = useTransition();
    const ready =
        to === 'pool' || (to === 'user' ? user !== '' : department !== '');
    const submit = () =>
        start(async () => {
            const r = await handOverAllAction({
                from_user_id: from.id,
                to,
                ...(to === 'user' ? { assignee_id: user } : {}),
                ...(to === 'department' ? { department_id: department } : {}),
            });
            if (!r.ok) {
                notify(r);
                return;
            }
            notify({
                ok: true,
                data: undefined,
                message: t('inbox.team.done', { count: r.data }),
            });
            onDone();
        });
    return (
        <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
            <DialogContent data-testid="hand-over-dialog">
                <DialogHeader>
                    <DialogTitle>
                        {t('inbox.team.dialogTitle', { name: from.name })}
                    </DialogTitle>
                    <DialogDescription>
                        {t('inbox.team.dialogBody', { count: from.open })}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <RadioCards
                        aria-label={t('inbox.team.to')}
                        value={to}
                        onValueChange={(v) => setTo(v as Target)}
                        disabled={busy}
                    >
                        <RadioCard value="user" data-testid="hand-over-user">
                            {t('inbox.team.toUser')}
                        </RadioCard>
                        {departments.length > 0 && (
                            <RadioCard
                                value="department"
                                data-testid="hand-over-department"
                            >
                                {t('inbox.team.toDepartment')}
                            </RadioCard>
                        )}
                        <RadioCard value="pool" data-testid="hand-over-pool">
                            <span className="block">
                                {t('inbox.team.toPool')}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {t('inbox.team.toPoolHint')}
                            </span>
                        </RadioCard>
                    </RadioCards>
                    {to === 'user' && (
                        <Combobox
                            className="w-full"
                            aria-label={t('inbox.team.person')}
                            placeholder={t('inbox.team.choose')}
                            value={user}
                            onValueChange={setUser}
                            disabled={busy}
                            options={people.map((p) => ({
                                value: p.id,
                                label:
                                    p.id === me ? t('inbox.thread.me') : p.name,
                                hint: t('inbox.team.open', { count: p.open }),
                            }))}
                        />
                    )}
                    {to === 'department' && (
                        <Combobox
                            className="w-full"
                            aria-label={t('inbox.team.department')}
                            placeholder={t('inbox.team.choose')}
                            value={department}
                            onValueChange={setDepartment}
                            disabled={busy}
                            options={departments.map((d) => ({
                                value: d.id,
                                label: d.name,
                            }))}
                        />
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={busy}>
                        {t('common.cancel')}
                    </Button>
                    <Button
                        onClick={submit}
                        disabled={busy || !ready}
                        data-testid="hand-over-confirm"
                    >
                        {busy ? <Spinner /> : <ArrowRightLeft />}
                        {t('inbox.team.confirm', { count: from.open })}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

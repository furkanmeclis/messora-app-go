'use client';

import { Fragment, useState, useTransition } from 'react';
import {
    AlertTriangle,
    Ban,
    Check,
    CheckCircle2,
    ClipboardCheck,
    Clock,
    Trash2,
    UserRound,
    UsersRound,
    X,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { roleLabel } from '@/i18n/roles';
import type { Schemas } from '@/lib/types';
import { Section } from '../section';
import {
    addApprovalPolicyAction,
    decideApprovalAction,
    deleteApprovalPolicyAction,
} from './actions';

type Request = Schemas['ApprovalRequest'];
type Ref = { id: string; name: string };

const STATUS: Record<
    Request['status'],
    { variant: 'secondary' | 'outline' | 'destructive'; icon: LucideIcon }
> = {
    pending: { variant: 'outline', icon: Clock },
    approved: { variant: 'secondary', icon: CheckCircle2 },
    rejected: { variant: 'destructive', icon: XCircle },
    cancelled: { variant: 'outline', icon: Ban },
    failed: { variant: 'destructive', icon: AlertTriangle },
};

function StatusBadge({ status }: { status: Request['status'] }) {
    const t = useT();
    const { variant, icon: Icon } = STATUS[status];
    return (
        <Badge variant={variant} className="gap-1">
            <Icon className="size-3.5" />
            {t(`approvals.statuses.${status}`)}
        </Badge>
    );
}

/** Approval requests and the always-allow list. */
export function ApprovalsClient({
    pending,
    decided,
    policies,
    users,
    requested,
}: {
    pending: Request[];
    decided: Request[];
    policies: Schemas['ApprovalPolicy'][];
    users: Ref[];
    /** The request a notification links to (?request=…). */
    requested?: string;
}) {
    const t = useT();
    const linked = [...pending, ...decided].find((r) => r.id === requested);
    const [tab, setTab] = useState<'pending' | 'decided'>(
        linked && linked.status !== 'pending' ? 'decided' : 'pending',
    );
    // The request stays set while the sheet animates out.
    const [shown, setShown] = useState<Request | null>(linked ?? null);
    const [open, setOpen] = useState(!!linked);
    const show = (r: Request) => {
        setShown(r);
        setOpen(true);
    };
    return (
        <div className="space-y-6">
            <RequestTable
                key={tab}
                rows={tab === 'pending' ? pending : decided}
                tab={tab}
                onOpen={show}
                toolbar={
                    <Segmented
                        aria-label={t('approvals.title')}
                        value={tab}
                        onValueChange={setTab}
                        options={[
                            {
                                value: 'pending',
                                label: `${t('approvals.pending')} (${pending.length})`,
                            },
                            {
                                value: 'decided',
                                label: t('approvals.decided'),
                            },
                        ]}
                    />
                }
            />
            <div className="max-w-3xl">
                <Policies policies={policies} users={users} />
            </div>
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent
                    className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
                    data-testid="approval-detail"
                >
                    {shown && (
                        <RequestDetail
                            key={shown.id}
                            r={shown}
                            onDone={() => setOpen(false)}
                        />
                    )}
                </SheetContent>
            </Sheet>
        </div>
    );
}

function RequestTable({
    rows,
    tab,
    toolbar,
    onOpen,
}: {
    rows: Request[];
    tab: 'pending' | 'decided';
    toolbar: React.ReactNode;
    onOpen: (r: Request) => void;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <ClientDataTable
            rows={rows}
            rowId={(r) => r.id}
            rowTestId="approval-request"
            storageKey="approvals"
            initialSort="-when"
            toolbar={toolbar}
            searchText={(r) => `${r.summary} ${r.requester.name}`}
            searchPlaceholder={t('table.search')}
            onRowClick={onOpen}
            empty={
                <Empty className="py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <ClipboardCheck />
                        </EmptyMedia>
                        <EmptyTitle>
                            {t(
                                tab === 'pending'
                                    ? 'approvals.nonePending'
                                    : 'approvals.noneDecided',
                            )}
                        </EmptyTitle>
                        <EmptyDescription>
                            {t('approvals.description')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            }
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            columns={[
                {
                    id: 'summary',
                    header: t('approvals.columns.request'),
                    hideable: false,
                    sortValue: (r) => r.summary,
                    cell: (r) => (
                        <span className="font-medium">{r.summary}</span>
                    ),
                },
                {
                    id: 'who',
                    header: t('approvals.columns.who'),
                    sortValue: (r) => r.requester.name,
                    cell: (r) => (
                        <span className="text-sm">{r.requester.name}</span>
                    ),
                },
                {
                    id: 'when',
                    header: t('approvals.columns.when'),
                    sortValue: (r) => r.created_at,
                    cell: (r) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(r.created_at)}
                        </span>
                    ),
                },
                {
                    id: 'status',
                    header: t('approvals.columns.status'),
                    sortValue: (r) => r.status,
                    cell: (r) => <StatusBadge status={r.status} />,
                },
            ]}
        />
    );
}

/** One request; a pending one is decided here. */
function RequestDetail({ r, onDone }: { r: Request; onDone: () => void }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [reason, setReason] = useState('');
    const [busy, start] = useTransition();
    const decide = (approve: boolean) =>
        start(async () => {
            if (
                notify(await decideApprovalAction(r.id, approve, reason.trim()))
            )
                onDone();
        });
    const facts: [string, React.ReactNode][] = [
        [
            t('approvals.columns.status'),
            <StatusBadge key="s" status={r.status} />,
        ],
        [t('approvals.columns.who'), r.requester.name],
        [t('approvals.columns.when'), formatDateTime(r.created_at)],
    ];
    if (r.decided_by) facts.push([t('approvals.decidedBy'), r.decided_by.name]);
    if (r.decided_at)
        facts.push([t('approvals.decidedAt'), formatDateTime(r.decided_at)]);
    if (r.reason) facts.push([t('approvals.reasonShort'), r.reason]);
    return (
        <>
            <SheetHeader className="border-b pr-12">
                <SheetTitle className="text-lg font-semibold">
                    {r.summary}
                </SheetTitle>
                <SheetDescription>
                    {t(
                        r.action_type === 'template.update'
                            ? 'approvals.templateEditRequest'
                            : 'approvals.templateRequest',
                    )}
                </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 text-sm sm:p-6">
                <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
                    {facts.map(([k, v]) => (
                        <Fragment key={k}>
                            <dt className="text-muted-foreground">{k}</dt>
                            <dd className="min-w-0 break-words">{v}</dd>
                        </Fragment>
                    ))}
                </dl>
                {r.status === 'pending' && (
                    <div className="space-y-1.5">
                        <Label htmlFor="approval-reason">
                            {t('approvals.reason')}
                        </Label>
                        <Textarea
                            id="approval-reason"
                            value={reason}
                            rows={3}
                            maxLength={1000}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                )}
            </div>
            {r.status === 'pending' && (
                <footer className="flex justify-end gap-2 border-t bg-muted/30 p-4">
                    <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => decide(false)}
                    >
                        <X /> {t('approvals.reject')}
                    </Button>
                    <Button
                        disabled={busy}
                        onClick={() => decide(true)}
                        data-testid="approval-approve"
                    >
                        {busy ? <Spinner /> : <Check />}{' '}
                        {t('approvals.approve')}
                    </Button>
                </footer>
            )}
        </>
    );
}

function Policies({
    policies,
    users,
}: {
    policies: Schemas['ApprovalPolicy'][];
    users: Ref[];
}) {
    const t = useT();
    const [busy, start] = useTransition();
    const add = (body: Schemas['ApprovalPolicyInput']) =>
        start(async () => void notify(await addApprovalPolicyAction(body)));
    const remove = (id: string) =>
        start(async () => void notify(await deleteApprovalPolicyAction(id)));
    const taken = new Set(policies.map((p) => p.user?.id ?? p.role_key));
    return (
        <Section
            title={t('approvals.always')}
            description={t('approvals.alwaysHint')}
        >
            {policies.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('approvals.alwaysNone')}
                </p>
            )}
            <ul className="divide-y rounded-xl border text-sm empty:hidden">
                {policies.map((p) => (
                    <li
                        key={p.id}
                        className="flex items-center gap-3 px-3 py-1.5"
                    >
                        {p.user ? (
                            <UserRound className="size-4 text-muted-foreground" />
                        ) : (
                            <UsersRound className="size-4 text-muted-foreground" />
                        )}
                        <span className="flex-1">
                            {p.user
                                ? p.user.name
                                : roleLabel(t, p.role_key ?? '')}
                        </span>
                        <Button
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            aria-label={t('approvals.remove')}
                            onClick={() => remove(p.id)}
                        >
                            <Trash2 />
                        </Button>
                    </li>
                ))}
            </ul>
            <div className="flex flex-wrap gap-2">
                <Select
                    value=""
                    disabled={busy}
                    onValueChange={(id) =>
                        add({ action_type: 'template.create', user_id: id })
                    }
                >
                    <SelectTrigger className="w-56">
                        <SelectValue placeholder={t('approvals.addPerson')} />
                    </SelectTrigger>
                    <SelectContent>
                        {users
                            .filter((u) => !taken.has(u.id))
                            .map((u) => (
                                <SelectItem key={u.id} value={u.id}>
                                    {u.name}
                                </SelectItem>
                            ))}
                    </SelectContent>
                </Select>
                <Select
                    value=""
                    disabled={busy}
                    onValueChange={(k) =>
                        add({
                            action_type: 'template.create',
                            role_key: k as 'manager' | 'agent',
                        })
                    }
                >
                    <SelectTrigger className="w-56">
                        <SelectValue placeholder={t('approvals.addRole')} />
                    </SelectTrigger>
                    <SelectContent>
                        {(['manager', 'agent'] as const)
                            .filter((k) => !taken.has(k))
                            .map((k) => (
                                <SelectItem key={k} value={k}>
                                    {roleLabel(t, k)}
                                </SelectItem>
                            ))}
                    </SelectContent>
                </Select>
            </div>
        </Section>
    );
}

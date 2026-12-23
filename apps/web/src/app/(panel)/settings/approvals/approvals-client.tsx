'use client';

import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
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

/** Approval requests and the always-allow list. */
export function ApprovalsClient({
    pending,
    decided,
    policies,
    users,
}: {
    pending: Request[];
    decided: Request[];
    policies: Schemas['ApprovalPolicy'][];
    users: Ref[];
}) {
    const t = useT();
    return (
        <div className="max-w-3xl space-y-6">
            <Tabs defaultValue="pending">
                <TabsList>
                    <TabsTrigger value="pending">
                        {t('approvals.pending')} ({pending.length})
                    </TabsTrigger>
                    <TabsTrigger value="decided">
                        {t('approvals.decided')}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="pending" className="space-y-3">
                    {pending.length === 0 && (
                        <p className="py-6 text-sm text-muted-foreground">
                            {t('approvals.empty')}
                        </p>
                    )}
                    {pending.map((r) => (
                        <PendingCard key={r.id} r={r} />
                    ))}
                </TabsContent>
                <TabsContent value="decided" className="space-y-3">
                    {decided.length === 0 && (
                        <p className="py-6 text-sm text-muted-foreground">
                            {t('approvals.empty')}
                        </p>
                    )}
                    {decided.map((r) => (
                        <RequestLine key={r.id} r={r} />
                    ))}
                </TabsContent>
            </Tabs>
            <Policies policies={policies} users={users} />
        </div>
    );
}

function RequestLine({ r }: { r: Request }) {
    const t = useT();
    const locale = useLocale();
    return (
        <div
            className="rounded-xl border p-3 text-sm"
            data-testid="approval-request"
        >
            <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{r.summary}</span>
                <Badge
                    variant={
                        r.status === 'approved'
                            ? 'secondary'
                            : r.status === 'pending'
                              ? 'outline'
                              : 'destructive'
                    }
                >
                    {t(`approvals.statuses.${r.status}`)}
                </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
                {t('approvals.requestedBy', {
                    name: r.requester.name,
                    when: new Date(r.created_at).toLocaleString(locale),
                })}
            </p>
            {r.reason && <p className="mt-1 text-xs">{r.reason}</p>}
        </div>
    );
}

function PendingCard({ r }: { r: Request }) {
    const t = useT();
    const [reason, setReason] = useState('');
    const [busy, start] = useTransition();
    const decide = (approve: boolean) =>
        start(
            async () =>
                void notify(
                    await decideApprovalAction(r.id, approve, reason.trim()),
                ),
        );
    return (
        <div className="space-y-2">
            <RequestLine r={r} />
            <Textarea
                value={reason}
                rows={2}
                maxLength={1000}
                placeholder={t('approvals.reason')}
                onChange={(e) => setReason(e.target.value)}
            />
            <div className="flex gap-2">
                <Button
                    disabled={busy}
                    onClick={() => decide(true)}
                    data-testid="approval-approve"
                >
                    {t('approvals.approve')}
                </Button>
                <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => decide(false)}
                >
                    {t('approvals.reject')}
                </Button>
            </div>
        </div>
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
            <ul className="space-y-1 text-sm">
                {policies.map((p) => (
                    <li
                        key={p.id}
                        className="flex items-center justify-between gap-2"
                    >
                        <span>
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

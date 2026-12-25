'use client';

import {
    useOpenFromQuery,
    useOpenRecordFromQuery,
} from '@/hooks/use-open-from-query';
import { useActionState, useState, useTransition } from 'react';
import { Ban, Copy, Mail, UserCheck, UserPlus, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import {
    FormStatus,
    SubmitButton,
    TextField,
    fieldError,
} from '@/components/forms';
import { newIdempotencyKey, notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    Field,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type {
    ActionResult,
    Invitation,
    RoleKey,
    Schemas,
    User,
} from '@/lib/types';
import {
    inviteAction,
    revokeInvitationAction,
    updateUserAction,
} from '../../actions';
import { roleLabel } from '@/i18n/roles';

type RoleOption = {
    key: RoleKey;
    name: string;
    /** What the role may do, in one sentence (built-in roles). */
    summary?: string;
};
const RANK: Record<string, number> = {
    owner: 0,
    admin: 10,
    manager: 20,
    agent: 30,
};

function copyText(text: string, done: string) {
    void navigator.clipboard.writeText(text).then(
        () => toast.success(done),
        () => undefined,
    );
}

export function UserTable({
    users,
    meId,
    meIsOwner,
    myRank,
    roles,
}: {
    users: User[];
    meId: string;
    meIsOwner: boolean;
    myRank: number;
    roles: RoleOption[];
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [pending, startTransition] = useTransition();
    // ?id= (search results) marks the member's row.
    const [highlight, setHighlight] = useState<string>();
    // The page holds every member, so a miss is a real "not found".
    useOpenRecordFromQuery(
        (id) => users.find((u) => u.id === id),
        (u: User) => setHighlight(u.id),
    );
    const update = (
        id: string,
        patch: Parameters<typeof updateUserAction>[1],
    ) =>
        startTransition(
            async () => void notify(await updateUserAction(id, patch)),
        );
    const editable = (u: User) =>
        u.id !== meId && (meIsOwner || (RANK[u.role.key] ?? 0) > myRank);
    const ask = useConfirm();
    const toggle = async (u: User) => {
        const disable = u.status === 'active';
        if (
            disable &&
            !(await ask({
                title: t('users.disableTitle', { name: u.name }),
                description: t('users.disableText'),
                confirmLabel: t('users.disable'),
                destructive: true,
            }))
        ) {
            return;
        }
        update(u.id, { status: disable ? 'disabled' : 'active' });
    };

    return (
        <ClientDataTable
            rows={users}
            rowId={(u) => u.id}
            storageKey="users"
            initialSort="name"
            highlightId={highlight}
            searchText={(u) => `${u.name} ${u.email}`}
            searchPlaceholder={t('table.search')}
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            columns={[
                {
                    id: 'name',
                    header: t('users.columns.name'),
                    hideable: false,
                    sortValue: (u) => u.name,
                    cell: (u) => (
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 font-medium">
                                {u.name}
                                {u.id === meId && (
                                    <Badge variant="outline">
                                        {t('users.you')}
                                    </Badge>
                                )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {u.email}
                            </div>
                        </div>
                    ),
                },
                {
                    id: 'role',
                    header: t('users.columns.role'),
                    sortValue: (u) => RANK[u.role.key] ?? 99,
                    cell: (u) =>
                        editable(u) ? (
                            <Select
                                defaultValue={u.role.key}
                                disabled={pending}
                                onValueChange={(role) => update(u.id, { role })}
                            >
                                <SelectTrigger
                                    className="w-32"
                                    aria-label={t('users.roleOf', {
                                        name: u.name,
                                    })}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {roles.map((r) => (
                                        <SelectItem key={r.key} value={r.key}>
                                            {r.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <span>{roleLabel(t, u.role)}</span>
                        ),
                },
                {
                    id: 'twoFactor',
                    header: t('users.columns.twoFactor'),
                    sortValue: (u) => (u.mfa_enabled ? 1 : 0),
                    cell: (u) => (
                        <Badge
                            variant={u.mfa_enabled ? 'secondary' : 'outline'}
                        >
                            {u.mfa_enabled ? t('users.on') : t('users.off')}
                        </Badge>
                    ),
                },
                {
                    id: 'lastSignIn',
                    header: t('users.columns.lastSignIn'),
                    sortValue: (u) => u.last_login_at,
                    cell: (u) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(u.last_login_at)}
                        </span>
                    ),
                },
                {
                    id: 'status',
                    header: t('users.columns.status'),
                    sortValue: (u) => u.status,
                    cell: (u) => (
                        <Badge
                            variant={
                                u.status === 'active'
                                    ? 'secondary'
                                    : 'destructive'
                            }
                        >
                            {t(`users.statuses.${u.status}`)}
                        </Badge>
                    ),
                },
            ]}
            rowActions={(u) =>
                editable(u) ? (
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => void toggle(u)}
                    >
                        {u.status === 'active'
                            ? t('users.disable')
                            : t('users.enable')}
                    </Button>
                ) : null
            }
            rowMenu={(u) => [
                [
                    {
                        id: 'email',
                        label: t('contextMenu.copyEmail'),
                        icon: Mail,
                        run: () => copyText(u.email, t('contextMenu.copied')),
                    },
                    ...(editable(u)
                        ? [
                              {
                                  id: 'status',
                                  label:
                                      u.status === 'active'
                                          ? t('users.disable')
                                          : t('users.enable'),
                                  icon:
                                      u.status === 'active' ? UserX : UserCheck,
                                  danger: u.status === 'active',
                                  disabled: pending,
                                  run: () => void toggle(u),
                              },
                          ]
                        : []),
                ],
            ]}
        />
    );
}

export function InviteDialog({
    roles,
    openInvitations = 0,
}: {
    roles: RoleOption[];
    /** Invitations not accepted yet: they count towards the plan's users. */
    openInvitations?: number;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    // Every opening starts with an empty form: a new round remounts it.
    const [round, setRound] = useState(0);
    useOpenFromQuery(setOpen, 'invite');
    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                if (o) setRound((n) => n + 1);
                setOpen(o);
            }}
        >
            <DialogTrigger asChild>
                <Button shortcut="n">
                    <UserPlus /> {t('users.invite.button')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('users.invite.title')}</DialogTitle>
                    <DialogDescription>
                        {t('users.invite.description')}
                    </DialogDescription>
                </DialogHeader>
                <InviteForm
                    key={round}
                    roles={roles}
                    openInvitations={openInvitations}
                    onDone={() => setOpen(false)}
                    onAnother={() => setRound((n) => n + 1)}
                />
            </DialogContent>
        </Dialog>
    );
}

function InviteForm({
    roles,
    openInvitations,
    onDone,
    onAnother,
}: {
    roles: RoleOption[];
    openInvitations: number;
    onDone: () => void;
    onAnother: () => void;
}) {
    const t = useT();
    const [key] = useState(newIdempotencyKey);
    // Both are kept when the invitation is refused.
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<string>(roles.at(-1)?.key ?? '');
    const [state, action] = useActionState<
        ActionResult<Schemas['InvitationCreated']> | null,
        FormData
    >(inviteAction, null);
    const created = state?.ok ? state.data : null;

    if (created) {
        return (
            <div className="space-y-3 text-sm">
                <p>
                    {created.email_sent
                        ? t('users.invite.emailed', {
                              email: created.invitation.email,
                          })
                        : t('users.invite.noEmail', {
                              email: created.invitation.email,
                          })}
                </p>
                <div className="flex gap-2">
                    <Input
                        readOnly
                        value={created.accept_url}
                        aria-label={t('users.invite.copyLink')}
                        className="font-mono text-xs"
                    />
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={t('users.invite.copyLink')}
                        onClick={() => {
                            void navigator.clipboard.writeText(
                                created.accept_url,
                            );
                            toast.success(t('users.invite.linkCopied'));
                        }}
                    >
                        <Copy />
                    </Button>
                </div>
                <div className="flex flex-wrap gap-2 [&>*]:flex-1">
                    <Button variant="outline" onClick={onAnother}>
                        {t('users.invite.another')}
                    </Button>
                    <Button onClick={onDone}>{t('users.invite.done')}</Button>
                </div>
            </div>
        );
    }
    const roleError = fieldError(state, 'role');
    const summary = roles.find((r) => r.key === role)?.summary;
    const full = state?.ok === false && state.code === 'PLAN_LIMIT_REACHED';
    return (
        <form action={action} className="space-y-4">
            <input type="hidden" name="idempotency_key" value={key} />
            <FormStatus state={state} />
            {full && openInvitations > 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('users.invite.openInvitations', {
                        count: openInvitations,
                    })}
                </p>
            )}
            <FieldGroup>
                <TextField
                    label={t('users.invite.email')}
                    name="email"
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={fieldError(state, 'email')}
                />
                <Field data-invalid={!!roleError || undefined}>
                    <FieldLabel htmlFor="field-role">
                        {t('users.invite.role')}
                    </FieldLabel>
                    <input type="hidden" name="role" value={role} />
                    <Select value={role} onValueChange={setRole}>
                        <SelectTrigger
                            id="field-role"
                            className="w-full"
                            aria-invalid={!!roleError || undefined}
                            aria-describedby="field-role-hint"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {roles.map((r) => (
                                <SelectItem key={r.key} value={r.key}>
                                    {r.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {summary && (
                        <FieldDescription id="field-role-hint">
                            {summary}
                        </FieldDescription>
                    )}
                    {roleError && <FieldError>{roleError}</FieldError>}
                </Field>
            </FieldGroup>
            <SubmitButton className="w-full">
                {t('users.invite.send')}
            </SubmitButton>
        </form>
    );
}

export function InvitationList({ invitations }: { invitations: Invitation[] }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [pending, startTransition] = useTransition();
    const ask = useConfirm();
    const revoke = (ids: string[], done?: () => void) =>
        startTransition(async () => {
            const ok = await ask({
                title: t('users.invitation.revokeTitle'),
                description: t('users.invitation.revokeText', {
                    who: invitations
                        .filter((i) => ids.includes(i.id))
                        .map((i) => i.email)
                        .join(', '),
                }),
                confirmLabel: t('users.invitation.revoke'),
                destructive: true,
            });
            if (!ok) return;
            if (ids.length === 1) {
                if (notify(await revokeInvitationAction(ids[0]!))) done?.();
                return;
            }
            let revoked = 0;
            for (const id of ids) {
                const r = await revokeInvitationAction(id);
                if (!r.ok) {
                    void notify(r);
                    break;
                }
                revoked++;
            }
            if (revoked > 0) {
                toast.success(
                    t('users.invitation.revokedMany', { count: revoked }),
                );
                done?.();
            }
        });
    return (
        <ClientDataTable
            rows={invitations}
            rowId={(i) => i.id}
            storageKey="invitations"
            initialSort="expires"
            searchText={(i) => `${i.email} ${i.invited_by ?? ''}`}
            searchPlaceholder={t('table.search')}
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            selectable
            bulkActions={(ids, clear) => (
                <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => revoke(ids, clear)}
                >
                    {pending ? <Spinner /> : <Ban />}
                    {t('users.invitation.revoke')}
                </Button>
            )}
            columns={[
                {
                    id: 'email',
                    header: t('users.invite.email'),
                    hideable: false,
                    sortValue: (i) => i.email,
                    cell: (i) => (
                        <span className="font-medium max-sm:text-sm max-sm:break-all max-sm:whitespace-normal">
                            {i.email}
                        </span>
                    ),
                },
                {
                    id: 'role',
                    className: 'max-sm:hidden',
                    header: t('users.columns.role'),
                    sortValue: (i) => RANK[i.role.key] ?? 99,
                    cell: (i) => roleLabel(t, i.role),
                },
                {
                    id: 'invitedBy',
                    // On a phone the row ends with its button in sight.
                    className: 'max-sm:hidden',
                    header: t('users.invitation.invitedBy'),
                    sortValue: (i) => i.invited_by,
                    cell: (i) => (
                        <span className="text-sm text-muted-foreground">
                            {i.invited_by ?? t('users.invitation.unknown')}
                        </span>
                    ),
                },
                {
                    id: 'expires',
                    className: 'max-sm:hidden',
                    header: t('users.invitation.expires'),
                    sortValue: (i) => i.expires_at,
                    cell: (i) => (
                        <span className="flex items-center gap-2 text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(i.expires_at)}
                            {i.status === 'expired' && (
                                <Badge variant="outline">
                                    {t('users.invitation.expired')}
                                </Badge>
                            )}
                        </span>
                    ),
                },
            ]}
            rowActions={(i) => (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => revoke([i.id])}
                >
                    {t('users.invitation.revoke')}
                </Button>
            )}
            rowMenu={(i) => [
                [
                    {
                        id: 'email',
                        label: t('contextMenu.copyEmail'),
                        icon: Mail,
                        run: () => copyText(i.email, t('contextMenu.copied')),
                    },
                ],
                [
                    {
                        id: 'revoke',
                        label: t('users.invitation.revoke'),
                        icon: Ban,
                        danger: true,
                        disabled: pending,
                        run: () => revoke([i.id]),
                    },
                ],
            ]}
        />
    );
}

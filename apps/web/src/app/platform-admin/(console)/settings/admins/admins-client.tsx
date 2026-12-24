'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, ShieldOff, UserMinus, UserPlus } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardAction,
    CardContent,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import { isReason, removeBlock } from '@/lib/platform-admins';
import type { Schemas } from '@/lib/types';
import {
    checkNewAdminAction,
    grantPlatformAdminAction,
    revokePlatformAdminAction,
} from '../../../admins-actions';
import { ReasonField, StepUpDialog } from '../../step-up-dialog';

type Admin = Schemas['PlatformAdminAccount'];

/**
 * The platform admins with their two-factor state and last sign-in. Adding
 * and removing one are dialogs: who and why, then the authenticator code,
 * then the outcome.
 */
export function AdminsClient({ admins }: { admins: Admin[] }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<Admin | null>(null);
    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>{t('admin.admins.listTitle')}</CardTitle>
                    <CardAction>
                        <Button
                            size="sm"
                            onClick={() => setAdding(true)}
                            data-testid="platform-admin-add"
                        >
                            <UserPlus /> {t('admin.admins.add')}
                        </Button>
                    </CardAction>
                </CardHeader>
                <CardContent>
                    <ul className="divide-y" data-testid="platform-admins">
                        {admins.map((a) => {
                            const block = removeBlock(a, admins);
                            return (
                                <li
                                    key={a.id}
                                    className="flex flex-wrap items-center gap-x-6 gap-y-3 py-3 first:pt-0 last:pb-0"
                                    data-testid="platform-admin-row"
                                >
                                    <div className="min-w-0 flex-1 basis-56 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium">
                                                {a.name || a.email}
                                            </span>
                                            {a.is_self && (
                                                <Badge variant="secondary">
                                                    {t('admin.admins.you')}
                                                </Badge>
                                            )}
                                            {a.status === 'disabled' && (
                                                <Badge variant="outline">
                                                    {t('admin.admins.disabled')}
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="truncate text-sm text-muted-foreground">
                                            {a.email}
                                        </p>
                                        {block && (
                                            <p className="text-xs text-muted-foreground">
                                                {block === 'self'
                                                    ? t('admin.admins.selfHint')
                                                    : t(
                                                          'admin.admins.lastHint',
                                                      )}
                                            </p>
                                        )}
                                    </div>
                                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-[8.5rem_8.5rem_8.5rem]">
                                        <Fact label={t('admin.admins.mfa')}>
                                            <Badge
                                                variant={
                                                    a.mfa_enabled
                                                        ? 'outline'
                                                        : 'destructive'
                                                }
                                            >
                                                {a.mfa_enabled ? (
                                                    <ShieldCheck />
                                                ) : (
                                                    <ShieldOff />
                                                )}
                                                {a.mfa_enabled
                                                    ? t('admin.admins.mfaOn')
                                                    : t('admin.admins.mfaOff')}
                                            </Badge>
                                        </Fact>
                                        <Fact
                                            label={t('admin.admins.lastLogin')}
                                        >
                                            {a.last_login_at
                                                ? fmt(a.last_login_at)
                                                : t('admin.admins.never')}
                                        </Fact>
                                        <Fact label={t('admin.admins.since')}>
                                            {fmt(a.admin_since ?? a.created_at)}
                                        </Fact>
                                    </dl>
                                    <div className="flex w-full justify-end sm:w-24">
                                        {!block && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-destructive"
                                                onClick={() => setRemoving(a)}
                                                data-testid="platform-admin-remove"
                                            >
                                                <UserMinus />{' '}
                                                {t('admin.admins.remove')}
                                            </Button>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </CardContent>
            </Card>
            {adding && <AddAdmin onClose={() => setAdding(false)} />}
            {removing && (
                <RemoveAdmin
                    admin={removing}
                    onClose={() => setRemoving(null)}
                />
            )}
        </>
    );
}

function Fact({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="grid content-start gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{children}</dd>
        </div>
    );
}

function AddAdmin({ onClose }: { onClose: () => void }) {
    const t = useT();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [reason, setReason] = useState('');
    const [added, setAdded] = useState<Admin | null>(null);
    const to = email.trim();
    return (
        <StepUpDialog
            open
            onOpenChange={(o) => !o && onClose()}
            testId="admin-add"
            title={t('admin.admins.addTitle')}
            description={t('admin.admins.addDescription')}
            details={{
                content: (
                    <>
                        <div className="grid gap-1.5">
                            <Label htmlFor="admin-email">
                                {t('admin.admins.email')}
                            </Label>
                            <Input
                                id="admin-email"
                                type="email"
                                autoComplete="off"
                                required
                                autoFocus
                                maxLength={254}
                                placeholder={t('admin.admins.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <ReasonField
                            id="admin-add-reason"
                            value={reason}
                            placeholder={t('admin.admins.addReason')}
                            onChange={setReason}
                        />
                    </>
                ),
                ready: to !== '' && isReason(reason),
                onNext: () => checkNewAdminAction(to),
            }}
            summary={t('admin.admins.addSummary', { email: to })}
            confirmLabel={t('admin.admins.add')}
            onConfirm={async (code) => {
                const r = await grantPlatformAdminAction(to, reason, code);
                if (r.ok) {
                    setAdded(r.data);
                    router.refresh();
                }
                return r;
            }}
            done={{
                title: t('admin.admins.addedTitle'),
                body: t(
                    added?.mfa_enabled
                        ? 'admin.admins.addedReady'
                        : 'admin.admins.addedSetup',
                    { email: added?.email ?? to },
                ),
            }}
        />
    );
}

function RemoveAdmin({
    admin,
    onClose,
}: {
    admin: Admin;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [reason, setReason] = useState('');
    return (
        <StepUpDialog
            open
            onOpenChange={(o) => !o && onClose()}
            testId="admin-remove"
            title={t('admin.admins.removeTitle', { email: admin.email })}
            description={t('admin.admins.removeBody')}
            details={{
                content: (
                    <ReasonField
                        id="admin-remove-reason"
                        value={reason}
                        placeholder={t('admin.admins.removeReason')}
                        onChange={setReason}
                        autoFocus
                    />
                ),
                ready: isReason(reason),
            }}
            summary={t('admin.admins.removeBody')}
            confirmLabel={t('admin.admins.remove')}
            destructive
            onConfirm={async (code) => {
                const r = await revokePlatformAdminAction(
                    admin.id,
                    reason,
                    code,
                );
                if (r.ok) router.refresh();
                return r;
            }}
            done={{
                title: t('admin.admins.removedTitle'),
                body: t('admin.admins.removedBody', { email: admin.email }),
            }}
        />
    );
}

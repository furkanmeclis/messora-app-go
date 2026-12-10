'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, ShieldOff, UserPlus, UserMinus } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import { codeInput, isTotpCode, removeBlock } from '@/lib/platform-admins';
import type { Schemas } from '@/lib/types';
import {
    grantPlatformAdminAction,
    revokePlatformAdminAction,
} from '../../../admins-actions';

type Admin = Schemas['PlatformAdminAccount'];

/**
 * The platform admins with their two-factor state and last sign-in, a form
 * to add one by e-mail and a remove button per admin. One code field
 * confirms either step (the API asks for a current authenticator code).
 */
export function AdminsClient({ admins }: { admins: Admin[] }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const fmt = useFormatDateTime();
    const [pending, start] = useTransition();
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const codeOk = isTotpCode(code);

    const add = () =>
        start(async () => {
            if (notify(await grantPlatformAdminAction(email, code))) {
                setEmail('');
                setCode('');
                router.refresh();
            }
        });

    const remove = (a: Admin) =>
        start(async () => {
            if (
                !(await ask({
                    destructive: true,
                    title: t('admin.admins.removeTitle', { email: a.email }),
                    description: t('admin.admins.removeBody'),
                    confirmLabel: t('admin.admins.remove'),
                }))
            )
                return;
            if (notify(await revokePlatformAdminAction(a.id, code))) {
                setCode('');
                router.refresh();
            }
        });

    return (
        <div className="grid max-w-4xl gap-6">
            <div className="max-w-xs space-y-1.5">
                <Label htmlFor="admin-totp">{t('admin.admins.code')}</Label>
                <Input
                    id="admin-totp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(codeInput(e.target.value))}
                />
                <p className="text-xs text-muted-foreground">
                    {t('admin.admins.codeHint')}
                </p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>{t('admin.admins.listTitle')}</CardTitle>
                </CardHeader>
                <CardContent>
                    <ul className="divide-y" data-testid="platform-admins">
                        {admins.map((a) => {
                            const block = removeBlock(a, admins);
                            return (
                                <li
                                    key={a.id}
                                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                                    data-testid="platform-admin-row"
                                >
                                    <div className="min-w-0 space-y-1">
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
                                            <Badge
                                                variant={
                                                    a.mfa_enabled
                                                        ? 'outline'
                                                        : 'destructive'
                                                }
                                                title={t('admin.admins.mfa')}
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
                                        </div>
                                        <p className="truncate text-sm text-muted-foreground">
                                            {a.email}
                                        </p>
                                        <p className="text-xs text-muted-foreground tabular-nums">
                                            {t('admin.admins.lastLogin')}:{' '}
                                            {a.last_login_at
                                                ? fmt(a.last_login_at)
                                                : t('admin.admins.never')}
                                            {' · '}
                                            {t('admin.admins.since')}:{' '}
                                            {fmt(a.admin_since ?? a.created_at)}
                                        </p>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-destructive"
                                        disabled={
                                            pending || !codeOk || block !== null
                                        }
                                        title={
                                            block === 'self'
                                                ? t('admin.admins.selfHint')
                                                : block === 'last'
                                                  ? t('admin.admins.lastHint')
                                                  : undefined
                                        }
                                        onClick={() => remove(a)}
                                    >
                                        <UserMinus /> {t('admin.admins.remove')}
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{t('admin.admins.addTitle')}</CardTitle>
                    <CardDescription>
                        {t('admin.admins.addDescription')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form
                        className="flex flex-wrap items-end gap-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            add();
                        }}
                    >
                        <div className="min-w-64 flex-1 space-y-1.5">
                            <Label htmlFor="admin-email">
                                {t('admin.admins.email')}
                            </Label>
                            <Input
                                id="admin-email"
                                type="email"
                                autoComplete="off"
                                required
                                maxLength={254}
                                placeholder={t('admin.admins.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <Button
                            type="submit"
                            disabled={pending || !codeOk || !email.trim()}
                        >
                            <UserPlus /> {t('admin.admins.add')}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}

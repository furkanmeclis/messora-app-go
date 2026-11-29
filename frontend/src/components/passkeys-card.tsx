'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Fingerprint, Pencil, Plus, RefreshCcw, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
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
import { formatDateTime } from '@/lib/format';
import {
    createPasskey,
    deviceName,
    isCancel,
    passkeysSupported,
} from '@/lib/passkey';
import type { ActionResult, Schemas } from '@/lib/types';
import {
    deletePasskeyAction,
    registerPasskeyAction,
    renamePasskeyAction,
    startPasskeyRegistrationAction,
} from '@/app/(panel)/account/security/signin-actions';

/** notify() with the success message given here. */
function done<T>(r: ActionResult<T>, message: string): boolean {
    return notify(r.ok ? { ...r, message } : r);
}

type Guard = <T>(
    fn: () => Promise<ActionResult<T>>,
) => Promise<ActionResult<T>>;

/**
 * Passkeys of the signed-in person: add (named), rename, remove, last use.
 * Workspace sessions confirm with the re-authentication dialog (`guard`);
 * the admin panel asks for a current TOTP code (`platform`).
 */
export function PasskeysCard({
    passkeys,
    available,
    base,
    platform = false,
    guard = (fn) => fn(),
}: {
    passkeys: Schemas['Passkey'][];
    /** Passkeys work at this address (not on custom domains). */
    available: boolean;
    base: string;
    platform?: boolean;
    guard?: Guard;
}) {
    const t = useT();
    const router = useRouter();
    const confirmDialog = useConfirm();
    const [pending, startTransition] = useTransition();
    const [adding, setAdding] = useState(false);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [renaming, setRenaming] = useState<string | null>(null);
    const [newName, setNewName] = useState('');

    const add = () =>
        startTransition(async () => {
            if (!passkeysSupported()) {
                notify({
                    ok: false,
                    code: 'UNSUPPORTED',
                    message: t('signin.passkeys.unsupported'),
                });
                return;
            }
            const o = await guard(() =>
                startPasskeyRegistrationAction(platform, code || undefined),
            );
            if (!notify(o)) return;
            let cred: Record<string, unknown>;
            try {
                cred = await createPasskey(o.data.options);
            } catch (err) {
                if (!isCancel(err)) {
                    notify({
                        ok: false,
                        code: 'PASSKEY',
                        message: t('signin.passkey.failed'),
                    });
                }
                return;
            }
            const r = await registerPasskeyAction(
                platform,
                o.data.ceremony_token,
                name.trim() || deviceName(navigator.userAgent),
                cred,
            );
            if (done(r, t('signin.passkeys.added'))) {
                setAdding(false);
                setName('');
                setCode('');
                router.refresh();
            }
        });

    const rename = (id: string) =>
        startTransition(async () => {
            const r = await renamePasskeyAction(platform, id, newName.trim());
            if (done(r, t('signin.passkeys.renamed'))) {
                setRenaming(null);
                router.refresh();
            }
        });

    const remove = (id: string) =>
        startTransition(async () => {
            if (
                !(await confirmDialog({
                    destructive: true,
                    title: t('signin.passkeys.removeTitle'),
                    description: t('signin.passkeys.removeBody'),
                    confirmLabel: t('signin.passkeys.remove'),
                }))
            )
                return;
            const r = await guard(() =>
                deletePasskeyAction(platform, id, code || undefined),
            );
            if (done(r, t('signin.passkeys.removed'))) {
                setCode('');
                router.refresh();
            }
        });

    return (
        <Card id="passkeys" className="scroll-mt-20">
            <CardHeader className="flex flex-row items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Fingerprint className="size-5" />
                </span>
                <div className="min-w-0 space-y-1.5">
                    <CardTitle>{t('signin.passkeys.title')}</CardTitle>
                    <CardDescription>
                        {t('signin.passkeys.description')}
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {!available && (
                    <p className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                        {t('signin.passkeys.unavailable', { base })}
                    </p>
                )}
                {passkeys.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('signin.passkeys.none')}
                    </p>
                ) : (
                    <ul
                        className="divide-y rounded-xl border"
                        data-testid="passkey-list"
                    >
                        {passkeys.map((p) => (
                            <li
                                key={p.id}
                                className="flex flex-wrap items-center gap-3 p-3"
                            >
                                <Fingerprint className="size-4 text-muted-foreground" />
                                <div className="min-w-0 flex-1">
                                    {renaming === p.id ? (
                                        <form
                                            className="flex gap-2"
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                rename(p.id);
                                            }}
                                        >
                                            <Input
                                                value={newName}
                                                maxLength={64}
                                                aria-label={t(
                                                    'signin.passkeys.name',
                                                )}
                                                onChange={(e) =>
                                                    setNewName(e.target.value)
                                                }
                                                autoFocus
                                            />
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={
                                                    pending || !newName.trim()
                                                }
                                            >
                                                {t('signin.passkeys.save')}
                                            </Button>
                                        </form>
                                    ) : (
                                        <p className="flex items-center gap-2 font-medium">
                                            {p.name}
                                            {p.synced && (
                                                <Badge
                                                    variant="outline"
                                                    className="gap-1"
                                                >
                                                    <RefreshCcw className="size-3" />
                                                    {t(
                                                        'signin.passkeys.synced',
                                                    )}
                                                </Badge>
                                            )}
                                        </p>
                                    )}
                                    <p className="text-xs text-muted-foreground">
                                        {t('signin.passkeys.created', {
                                            date: formatDateTime(p.created_at),
                                        })}
                                        {' · '}
                                        {p.last_used_at
                                            ? t('signin.passkeys.lastUsed', {
                                                  date: formatDateTime(
                                                      p.last_used_at,
                                                  ),
                                              })
                                            : t('signin.passkeys.neverUsed')}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={pending}
                                    onClick={() => {
                                        setRenaming(p.id);
                                        setNewName(p.name);
                                    }}
                                >
                                    <Pencil /> {t('signin.passkeys.rename')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive"
                                    disabled={
                                        pending ||
                                        (platform && code.length !== 6)
                                    }
                                    onClick={() => remove(p.id)}
                                >
                                    <Trash2 /> {t('signin.passkeys.remove')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                {platform && (
                    <div className="max-w-xs space-y-1.5">
                        <Label htmlFor="passkey-totp">
                            {t('signin.passkeys.totpCode')}
                        </Label>
                        <Input
                            id="passkey-totp"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={code}
                            onChange={(e) =>
                                setCode(e.target.value.replace(/\D/g, ''))
                            }
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('signin.passkeys.totpHint')}
                        </p>
                    </div>
                )}
                {available &&
                    (adding ? (
                        <form
                            className="flex max-w-md flex-wrap items-end gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                add();
                            }}
                        >
                            <div className="min-w-48 flex-1 space-y-1.5">
                                <Label htmlFor="passkey-name">
                                    {t('signin.passkeys.name')}
                                </Label>
                                <Input
                                    id="passkey-name"
                                    value={name}
                                    maxLength={64}
                                    placeholder={t(
                                        'signin.passkeys.namePlaceholder',
                                    )}
                                    onChange={(e) => setName(e.target.value)}
                                    autoFocus
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={
                                    pending || (platform && code.length !== 6)
                                }
                            >
                                {t('signin.passkeys.save')}
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setAdding(false)}
                            >
                                {t('common.cancel')}
                            </Button>
                        </form>
                    ) : (
                        <Button
                            onClick={() => setAdding(true)}
                            disabled={pending}
                        >
                            <Plus /> {t('signin.passkeys.add')}
                        </Button>
                    ))}
            </CardContent>
        </Card>
    );
}

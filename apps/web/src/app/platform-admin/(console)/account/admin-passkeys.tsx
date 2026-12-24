'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Fingerprint, Pencil, Plus, RefreshCcw, Trash2 } from 'lucide-react';
import {
    deletePasskeyAction,
    registerPasskeyAction,
    renamePasskeyAction,
    startPasskeyRegistrationAction,
} from '@/app/(panel)/account/security/signin-actions';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import {
    createPasskey,
    deviceName,
    isCancel,
    passkeysSupported,
} from '@/lib/passkey';
import type { ActionResult, Schemas } from '@/lib/types';
import { StepUpDialog } from '../step-up-dialog';

type Passkey = Schemas['Passkey'];

/**
 * The admin's own passkeys. Adding asks for the device's name, then the
 * authenticator code, then the browser's own prompt; removing asks for the
 * code.
 */
export function AdminPasskeys({
    passkeys,
    available,
    base,
}: {
    passkeys: Passkey[];
    /** Passkeys work at this address. */
    available: boolean;
    base: string;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<Passkey | null>(null);
    const [renaming, setRenaming] = useState<string | null>(null);
    return (
        <Card id="passkeys" className="scroll-mt-20">
            <CardHeader>
                <CardTitle>{t('signin.passkeys.title')}</CardTitle>
                <CardDescription>
                    {t('signin.passkeys.description')}
                </CardDescription>
                {available && (
                    <CardAction>
                        <Button
                            size="sm"
                            onClick={() => setAdding(true)}
                            data-testid="passkey-add"
                        >
                            <Plus /> {t('signin.passkeys.add')}
                        </Button>
                    </CardAction>
                )}
            </CardHeader>
            <CardContent className="grid gap-4">
                {!available && (
                    <p className="rounded-lg border bg-muted/30 p-3 text-muted-foreground">
                        {t('signin.passkeys.unavailable', { base })}
                    </p>
                )}
                {passkeys.length === 0 ? (
                    <p className="text-muted-foreground">
                        {t('signin.passkeys.none')}
                    </p>
                ) : (
                    <ul className="divide-y" data-testid="passkey-list">
                        {passkeys.map((p) => (
                            <li
                                key={p.id}
                                className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                            >
                                <Fingerprint
                                    className="size-4 shrink-0 text-muted-foreground"
                                    aria-hidden
                                />
                                <div className="min-w-0 flex-1 basis-48">
                                    {renaming === p.id ? (
                                        <Rename
                                            passkey={p}
                                            onDone={() => setRenaming(null)}
                                        />
                                    ) : (
                                        <p className="flex flex-wrap items-center gap-2 font-medium">
                                            {p.name}
                                            {p.synced && (
                                                <Badge variant="outline">
                                                    <RefreshCcw />
                                                    {t(
                                                        'signin.passkeys.synced',
                                                    )}
                                                </Badge>
                                            )}
                                        </p>
                                    )}
                                    <p className="text-xs text-muted-foreground">
                                        {t('signin.passkeys.created', {
                                            date: fmt(p.created_at),
                                        })}
                                        {' · '}
                                        {p.last_used_at
                                            ? t('signin.passkeys.lastUsed', {
                                                  date: fmt(p.last_used_at),
                                              })
                                            : t('signin.passkeys.neverUsed')}
                                    </p>
                                </div>
                                {renaming !== p.id && (
                                    <div className="flex">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setRenaming(p.id)}
                                        >
                                            <Pencil />{' '}
                                            {t('signin.passkeys.rename')}
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-destructive"
                                            onClick={() => setRemoving(p)}
                                        >
                                            <Trash2 />{' '}
                                            {t('signin.passkeys.remove')}
                                        </Button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
            {adding && <AddPasskey onClose={() => setAdding(false)} />}
            {removing && (
                <RemovePasskey
                    passkey={removing}
                    onClose={() => setRemoving(null)}
                />
            )}
        </Card>
    );
}

function Rename({ passkey, onDone }: { passkey: Passkey; onDone: () => void }) {
    const t = useT();
    const router = useRouter();
    const [name, setName] = useState(passkey.name);
    const [pending, start] = useTransition();
    return (
        <form
            className="mb-1 flex flex-wrap gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                    const r = await renamePasskeyAction(
                        true,
                        passkey.id,
                        name.trim(),
                    );
                    const message = t('signin.passkeys.renamed');
                    if (!notify(r.ok ? { ...r, message } : r)) return;
                    onDone();
                    router.refresh();
                });
            }}
        >
            <Input
                className="max-w-64 flex-1"
                value={name}
                maxLength={64}
                aria-label={t('signin.passkeys.name')}
                onChange={(e) => setName(e.target.value)}
                autoFocus
            />
            <Button type="submit" size="sm" disabled={pending || !name.trim()}>
                {t('signin.passkeys.save')}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onDone}>
                {t('common.cancel')}
            </Button>
        </form>
    );
}

function AddPasskey({ onClose }: { onClose: () => void }) {
    const t = useT();
    const router = useRouter();
    const [name, setName] = useState(() => deviceName(navigator.userAgent));
    const failed = (key: 'unsupported' | 'cancelled' | 'failed') => ({
        ok: false as const,
        code: 'PASSKEY',
        message:
            key === 'failed'
                ? t('signin.passkey.failed')
                : t(`signin.passkeys.${key}`),
    });
    const register = async (code: string): Promise<ActionResult<unknown>> => {
        const o = await startPasskeyRegistrationAction(true, code);
        if (!o.ok) return o;
        let cred: Record<string, unknown>;
        try {
            cred = await createPasskey(o.data.options);
        } catch (err) {
            return failed(isCancel(err) ? 'cancelled' : 'failed');
        }
        const r = await registerPasskeyAction(
            true,
            o.data.ceremony_token,
            name.trim(),
            cred,
        );
        if (r.ok) router.refresh();
        return r;
    };
    return (
        <StepUpDialog
            open
            onOpenChange={(o) => !o && onClose()}
            testId="passkey-add-dialog"
            title={t('signin.passkeys.add')}
            details={{
                content: (
                    <div className="grid gap-1.5">
                        <Label htmlFor="passkey-name">
                            {t('signin.passkeys.name')}
                        </Label>
                        <Input
                            id="passkey-name"
                            value={name}
                            maxLength={64}
                            placeholder={t('signin.passkeys.namePlaceholder')}
                            onChange={(e) => setName(e.target.value)}
                            autoFocus
                        />
                    </div>
                ),
                ready: name.trim() !== '',
                // Known before a code is spent on it.
                onNext: async () =>
                    passkeysSupported()
                        ? { ok: true, data: undefined }
                        : failed('unsupported'),
            }}
            summary={t('signin.passkeys.addHint')}
            confirmLabel={t('signin.passkeys.add')}
            onConfirm={register}
            done={{
                title: t('signin.passkeys.added'),
                body: t('signin.passkeys.addedBody', { name: name.trim() }),
            }}
        />
    );
}

function RemovePasskey({
    passkey,
    onClose,
}: {
    passkey: Passkey;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    return (
        <StepUpDialog
            open
            onOpenChange={(o) => !o && onClose()}
            testId="passkey-remove-dialog"
            title={t('signin.passkeys.removeTitle')}
            description={t('signin.passkeys.removeBody')}
            summary={passkey.name}
            confirmLabel={t('signin.passkeys.remove')}
            destructive
            onConfirm={async (code) => {
                const r = await deletePasskeyAction(true, passkey.id, code);
                if (r.ok) router.refresh();
                return r;
            }}
            done={{
                title: t('signin.passkeys.removed'),
                body: t('signin.passkeys.removedBody', { name: passkey.name }),
            }}
        />
    );
}

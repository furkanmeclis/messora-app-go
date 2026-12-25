'use client';

/* eslint-disable @next/next/no-img-element -- the QR code is a data: URL */

import {
    useActionState,
    useEffect,
    useRef,
    useState,
    useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import {
    Copy,
    Download,
    KeyRound,
    QrCode,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    ShieldOff,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { CopyButton } from '@/components/billing';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
    FormStatus,
    SubmitButton,
    TextField,
    fieldError,
} from '@/components/forms';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { ActionResult } from '@/lib/types';
import {
    confirmTotpAction,
    disableTotpAction,
    regenerateCodesAction,
    startTotpAction,
} from '../../actions';

function RecoveryCodes({
    codes,
    onDone,
}: {
    codes: string[];
    onDone: () => void;
}) {
    const t = useT();
    const text = codes.join('\n');
    // The codes are shown once: bring the keyboard and screen reader here.
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => box.current?.focus(), []);
    const download = () => {
        const url = URL.createObjectURL(
            new Blob(
                [
                    `Messora · ${window.location.host} · ${new Date().toISOString().slice(0, 10)}\n\n${text}\n`,
                ],
                { type: 'text/plain' },
            ),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = 'messora-recovery-codes.txt';
        a.click();
        URL.revokeObjectURL(url);
    };
    return (
        <div
            ref={box}
            tabIndex={-1}
            role="group"
            aria-label={t('account.twoFactor.recoveryTitle')}
            className="space-y-3 outline-none"
        >
            <p className="text-sm">
                {t('account.twoFactor.recoveryIntro')}{' '}
                <strong>{t('account.twoFactor.recoveryWarning')}</strong>
            </p>
            <pre className="grid grid-cols-2 gap-1 rounded-md bg-muted p-3 font-mono text-sm">
                {codes.map((c) => (
                    <span key={c}>{c}</span>
                ))}
            </pre>
            <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={download}>
                    <Download /> {t('common.download')}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                        void navigator.clipboard.writeText(text);
                        toast.success(t('account.twoFactor.recoveryCopied'));
                    }}
                >
                    <Copy /> {t('common.copy')}
                </Button>
                <Button type="button" onClick={onDone}>
                    {t('account.twoFactor.savedThem')}
                </Button>
            </div>
        </div>
    );
}

export function TwoFactorCard({
    enabled,
    required,
}: {
    enabled: boolean;
    required: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    const [pending, startTransition] = useTransition();
    const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(
        null,
    );
    const [codes, setCodes] = useState<string[] | null>(null);
    const [confirmState, confirm] = useActionState<
        ActionResult<string[]> | null,
        FormData
    >(async (prev, form) => {
        const r = await confirmTotpAction(prev, form);
        if (r.ok) {
            setSetup(null);
            setCodes(r.data);
        }
        return r;
    }, null);

    const confirmDialog = useConfirm();
    const finish = () => {
        setCodes(null);
        router.refresh();
    };

    return (
        <Card id="two-factor" className="scroll-mt-20 overflow-hidden">
            <CardHeader className="flex flex-row items-start gap-4">
                <span
                    className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-2xl',
                        enabled
                            ? 'bg-success/15 text-success'
                            : 'bg-warning/15 text-warning',
                    )}
                >
                    {enabled ? (
                        <ShieldCheck className="size-5" />
                    ) : (
                        <ShieldAlert className="size-5" />
                    )}
                </span>
                <div className="min-w-0 space-y-1.5">
                    <CardTitle
                        role="heading"
                        aria-level={2}
                        className="flex flex-wrap items-center gap-2"
                    >
                        {t('account.twoFactor.title')}
                        <Badge
                            variant="outline"
                            className={cn(
                                'gap-1.5',
                                enabled
                                    ? 'border-success/30 text-success'
                                    : 'text-muted-foreground',
                            )}
                        >
                            <span
                                className={cn(
                                    'size-1.5 rounded-full',
                                    enabled
                                        ? 'bg-success'
                                        : 'bg-muted-foreground',
                                )}
                            />
                            {enabled
                                ? t('account.twoFactor.on')
                                : t('account.twoFactor.off')}
                        </Badge>
                    </CardTitle>
                    <CardDescription>
                        {t('account.twoFactor.description')}
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {codes ? (
                    <RecoveryCodes codes={codes} onDone={finish} />
                ) : setup ? (
                    <div className="space-y-5 rounded-2xl border bg-muted/20 p-4">
                        <div className="flex flex-wrap items-start gap-6">
                            <img
                                src={setup.qr}
                                alt={t('account.twoFactor.qrAlt')}
                                width={180}
                                height={180}
                                className="rounded-md border bg-white p-1"
                            />
                            <div className="min-w-0 flex-1 space-y-2 text-sm">
                                <p className="flex items-start gap-2">
                                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                                        1
                                    </span>
                                    <QrCode className="mt-0.5 size-4 shrink-0 text-primary" />
                                    {t('account.twoFactor.scan')}
                                </p>
                                <code className="block rounded bg-muted p-2 font-mono break-all">
                                    {setup.secret}
                                </code>
                                <CopyButton value={setup.secret} />
                            </div>
                        </div>
                        <form action={confirm} className="max-w-xs space-y-3">
                            <p className="flex items-center gap-2 text-sm">
                                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                                    2
                                </span>
                                <KeyRound className="size-4 text-primary" />
                                {t('account.twoFactor.enterCode')}
                            </p>
                            <FormStatus state={confirmState} />
                            <TextField
                                label={t('account.twoFactor.code')}
                                name="code"
                                inputMode="numeric"
                                pattern="\d{6}"
                                maxLength={6}
                                autoComplete="one-time-code"
                                required
                                autoFocus
                                error={fieldError(confirmState, 'code')}
                            />
                            <div className="flex gap-2">
                                <SubmitButton>
                                    {t('account.twoFactor.turnOn')}
                                </SubmitButton>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setSetup(null)}
                                >
                                    {t('common.cancel')}
                                </Button>
                            </div>
                        </form>
                    </div>
                ) : enabled ? (
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() =>
                                startTransition(async () => {
                                    if (
                                        !(await confirmDialog({
                                            title: t(
                                                'account.twoFactor.newCodesTitle',
                                            ),
                                            description: t(
                                                'account.twoFactor.newCodesText',
                                            ),
                                            confirmLabel: t(
                                                'account.twoFactor.newCodes',
                                            ),
                                        }))
                                    )
                                        return;
                                    const r = await guard(() =>
                                        regenerateCodesAction(),
                                    );
                                    if (notify(r)) setCodes(r.data);
                                })
                            }
                        >
                            <RefreshCw />
                            {t('account.twoFactor.newCodes')}
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={pending}
                            onClick={() =>
                                startTransition(async () => {
                                    if (
                                        !(await confirmDialog({
                                            destructive: true,
                                            title: t(
                                                'account.twoFactor.turnOffTitle',
                                            ),
                                            description: t(
                                                'account.twoFactor.turnOffText',
                                            ),
                                            confirmLabel: t(
                                                'account.twoFactor.turnOff',
                                            ),
                                        }))
                                    )
                                        return;
                                    if (
                                        notify(
                                            await guard(() =>
                                                disableTotpAction(),
                                            ),
                                        )
                                    )
                                        router.refresh();
                                })
                            }
                        >
                            <ShieldOff />
                            {t('account.twoFactor.turnOff')}
                        </Button>
                    </div>
                ) : (
                    <Button
                        disabled={pending}
                        onClick={() =>
                            startTransition(async () => {
                                const r = await guard(() => startTotpAction());
                                if (notify(r)) setSetup(r.data);
                            })
                        }
                    >
                        <ShieldCheck />{' '}
                        {required
                            ? t('account.twoFactor.setUpNow')
                            : t('account.twoFactor.turnOn')}
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}

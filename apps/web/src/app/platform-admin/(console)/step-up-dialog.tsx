'use client';

import { useRef, useState, useTransition } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import {
    codeInput,
    isTotpCode,
    REASON_MAX,
    REASON_MIN,
} from '@/lib/platform-admins';
import type { ActionResult } from '@/lib/types';

type Props = {
    title: string;
    description?: string;
    /**
     * The first step (what and why). Without it the dialog asks for the
     * code at once. `onNext` may refuse: its message shows in the step.
     */
    details?: {
        content: React.ReactNode;
        ready: boolean;
        onNext?: () => Promise<ActionResult<unknown>>;
    };
    /** What is about to happen, above the code. */
    summary?: React.ReactNode;
    confirmLabel: string;
    destructive?: boolean;
    /** Acts with the code; a failure keeps the dialog open and says why. */
    onConfirm: (code: string) => Promise<ActionResult<unknown>>;
    /** The outcome, shown until the person closes the dialog. */
    done: { title: string; body: string };
    testId: string;
};

/**
 * A sensitive admin action in order: what and why, then the code from the
 * authenticator app as the last step, then the outcome. Errors stay in the
 * dialog, next to what they are about. The API checks the code and every
 * rule again; this is only the way there.
 */
export function StepUpDialog({
    open,
    onOpenChange,
    ...props
}: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent data-testid={props.testId}>
                {/* Mounted while open: each opening starts at step one. */}
                <Steps {...props} onClose={() => onOpenChange(false)} />
            </DialogContent>
        </Dialog>
    );
}

function Steps({
    title,
    description,
    details,
    summary,
    confirmLabel,
    destructive = false,
    onConfirm,
    done,
    testId,
    onClose,
}: Props & { onClose: () => void }) {
    const t = useT();
    const [step, setStep] = useState<'details' | 'code' | 'done'>(
        details ? 'details' : 'code',
    );
    const [code, setCode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, start] = useTransition();
    const field = useRef<HTMLInputElement>(null);

    if (step === 'done')
        return (
            <>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <CircleCheck
                            className="size-5 shrink-0 text-success"
                            aria-hidden
                        />
                        {done.title}
                    </DialogTitle>
                    <DialogDescription data-testid={`${testId}-done`}>
                        {done.body}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button onClick={onClose} autoFocus>
                        {t('common.close')}
                    </Button>
                </DialogFooter>
            </>
        );

    const next = () =>
        start(async () => {
            setError(null);
            const r = await details?.onNext?.();
            if (r && !r.ok) setError(r.message);
            else setStep('code');
        });
    const act = () =>
        start(async () => {
            setError(null);
            const r = await onConfirm(code);
            if (r.ok) return setStep('done');
            // The code is spent, whatever went wrong.
            setError(r.message);
            setCode('');
            field.current?.focus();
        });
    const inDetails = step === 'details';
    return (
        <form
            className="grid gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                if (inDetails) next();
                else act();
            }}
        >
            <DialogHeader>
                {details && (
                    <p
                        className="text-xs font-medium text-muted-foreground"
                        data-testid={`${testId}-step`}
                    >
                        {t('admin.stepUp.step', { n: inDetails ? 1 : 2 })}
                    </p>
                )}
                <DialogTitle>{title}</DialogTitle>
                {description && (inDetails || !details) && (
                    <DialogDescription>{description}</DialogDescription>
                )}
            </DialogHeader>
            {inDetails ? (
                details?.content
            ) : (
                <>
                    {summary && (
                        <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                            {summary}
                        </div>
                    )}
                    <div className="grid gap-1.5">
                        <Label htmlFor={`${testId}-code`}>
                            {t('admin.stepUp.code')}
                        </Label>
                        <Input
                            ref={field}
                            id={`${testId}-code`}
                            className="h-11 max-w-44 font-mono text-lg tracking-[0.3em]"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            autoFocus
                            readOnly={pending}
                            value={code}
                            aria-describedby={`${testId}-code-hint`}
                            onChange={(e) => setCode(codeInput(e.target.value))}
                        />
                        <p
                            id={`${testId}-code-hint`}
                            className="text-xs text-muted-foreground"
                        >
                            {t('admin.stepUp.codeHint')}
                        </p>
                    </div>
                </>
            )}
            {error && (
                <Alert variant="destructive" data-testid={`${testId}-error`}>
                    <CircleAlert />
                    <AlertTitle className="line-clamp-none">{error}</AlertTitle>
                    {!inDetails && (
                        <AlertDescription>
                            {t('admin.stepUp.codeRetry')}
                        </AlertDescription>
                    )}
                </Alert>
            )}
            <DialogFooter>
                {inDetails || !details ? (
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={pending}
                        onClick={onClose}
                    >
                        {t('common.cancel')}
                    </Button>
                ) : (
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => {
                            setError(null);
                            setCode('');
                            setStep('details');
                        }}
                    >
                        {t('common.back')}
                    </Button>
                )}
                {inDetails ? (
                    <Button
                        type="submit"
                        disabled={pending || !details?.ready}
                        data-testid={`${testId}-next`}
                    >
                        {pending && <Spinner aria-hidden />}
                        {t('common.continue')}
                    </Button>
                ) : (
                    <Button
                        type="submit"
                        variant={destructive ? 'destructive' : 'default'}
                        disabled={pending || !isTotpCode(code)}
                        data-testid={`${testId}-confirm`}
                    >
                        {pending && <Spinner aria-hidden />}
                        {confirmLabel}
                    </Button>
                )}
            </DialogFooter>
        </form>
    );
}

/** The reason field of a first step. */
export function ReasonField({
    id,
    value,
    placeholder,
    hint,
    onChange,
    autoFocus,
}: {
    id: string;
    value: string;
    placeholder?: string;
    /** Instead of the usual rule (3 characters, audit log). */
    hint?: string;
    onChange: (reason: string) => void;
    autoFocus?: boolean;
}) {
    const t = useT();
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>{t('admin.stepUp.reason')}</Label>
            <Textarea
                id={id}
                value={value}
                minLength={REASON_MIN}
                maxLength={REASON_MAX}
                placeholder={placeholder}
                autoFocus={autoFocus}
                aria-describedby={`${id}-hint`}
                onChange={(e) => onChange(e.target.value)}
            />
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                {hint ?? t('admin.stepUp.reasonHint')}
            </p>
        </div>
    );
}

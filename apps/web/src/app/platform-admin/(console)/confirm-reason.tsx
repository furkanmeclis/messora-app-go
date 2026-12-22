'use client';

import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';

/**
 * A button that asks for a reason before acting: every destructive or
 * audited admin action. `onConfirm` gets the trimmed reason and returns
 * true when it worked, which closes the dialog and clears the text.
 */
export function ConfirmReason({
    label,
    title,
    description,
    icon,
    reasonLabel,
    minLength = 3,
    maxLength = 500,
    variant = 'outline',
    size = 'sm',
    destructive = false,
    testId,
    onConfirm,
}: {
    label: string;
    title: string;
    /** A line above the length hint (what happens next). */
    description?: string;
    /** An icon before the label on the button that opens the dialog. */
    icon?: React.ReactNode;
    /** The label of the text box (default: the title). */
    reasonLabel?: string;
    minLength?: number;
    maxLength?: number;
    /** The look of the button that opens the dialog. */
    variant?: 'default' | 'outline' | 'ghost' | 'destructive';
    /** The size of the button that opens the dialog. */
    size?: 'xs' | 'sm';
    /** The confirm button in the dialog is red. */
    destructive?: boolean;
    testId?: string;
    onConfirm: (reason: string) => Promise<boolean>;
}) {
    const t = useT();
    const id = useId();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();
    const ready = reason.trim().length >= minLength;
    return (
        <>
            <Button
                size={size}
                variant={variant}
                onClick={() => setOpen(true)}
                data-testid={testId}
            >
                {icon}
                {label}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent data-testid={testId && `${testId}-dialog`}>
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>
                            {description}
                            {description && minLength > 0 && ' '}
                            {minLength > 0 &&
                                t('admin.table.reasonHint', {
                                    min: String(minLength),
                                })}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        {reasonLabel && (
                            <Label htmlFor={id}>{reasonLabel}</Label>
                        )}
                        <Textarea
                            id={id}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            maxLength={maxLength}
                            aria-label={reasonLabel ? undefined : title}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setOpen(false)}
                            disabled={pending}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            variant={destructive ? 'destructive' : 'default'}
                            disabled={pending || !ready}
                            data-testid={testId && `${testId}-confirm`}
                            onClick={() =>
                                start(async () => {
                                    if (await onConfirm(reason.trim())) {
                                        setOpen(false);
                                        setReason('');
                                    }
                                })
                            }
                        >
                            {label}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';

/** A dialog with a form, closed when saving worked. */
export function FormDialog({
    title,
    description,
    submitLabel,
    onSubmit,
    onClose,
    done,
    children,
}: {
    title: string;
    description?: string;
    submitLabel: string;
    /** Resolves with whether the dialog is done. */
    onSubmit: () => Promise<boolean>;
    onClose: () => void;
    /** Nothing is left to cancel. */
    done?: boolean;
    children: React.ReactNode;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    // The dialog has no trigger of its own, so it returns the focus itself.
    const [opener] = useState(() =>
        typeof document === 'undefined'
            ? null
            : (document.activeElement as HTMLElement | null),
    );
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                onCloseAutoFocus={(e) => {
                    e.preventDefault();
                    if (opener?.isConnected) opener.focus();
                }}
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
                {...(description ? {} : { 'aria-describedby': undefined })}
            >
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        start(async () => {
                            if (await onSubmit()) onClose();
                            router.refresh();
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        {description && (
                            <DialogDescription>{description}</DialogDescription>
                        )}
                    </DialogHeader>
                    {children}
                    <DialogFooter>
                        {!done && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                {t('common.cancel')}
                            </Button>
                        )}
                        <Button type="submit" disabled={pending}>
                            {pending && <Spinner />}
                            {submitLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

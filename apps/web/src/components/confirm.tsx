'use client';

import * as React from 'react';
import { CircleHelp, Trash2, TriangleAlert, X } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useT } from '@/i18n/client';

type Options = {
    title?: string;
    description?: React.ReactNode;
    confirmLabel?: string;
    /** For questions where a plain "Cancel" could mean either answer. */
    cancelLabel?: string;
    /** Stops or undoes something: red, with a warning sign. */
    destructive?: boolean;
    /** Takes something away for good: red, with a bin. Name it in `title`. */
    deletes?: boolean;
    /** In place of those signs. */
    icon?: React.ReactNode;
};

const ConfirmContext = React.createContext<
    ((o?: Options) => Promise<boolean>) | null
>(null);

/** Replaces window.confirm with the panel's own dialog. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
    const t = useT();
    const [state, setState] = React.useState<
        (Options & { resolve: (ok: boolean) => void }) | null
    >(null);
    const confirm = React.useCallback(
        (o: Options = {}) =>
            new Promise<boolean>((resolve) => {
                // In its own task: asked inside startTransition the update
                // would belong to that transition, which waits for the
                // answer, and the dialog would never show.
                queueMicrotask(() => setState({ ...o, resolve }));
            }),
        [],
    );
    const close = (ok: boolean) => {
        state?.resolve(ok);
        setState(null);
    };
    const red = state?.destructive || state?.deletes;
    const icon =
        state?.icon ??
        (state?.deletes ? <Trash2 /> : red ? <TriangleAlert /> : null);
    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <AlertDialog
                open={!!state}
                onOpenChange={(o) => !o && close(false)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader
                        icon={icon ?? <CircleHelp />}
                        tone={red ? 'danger' : 'primary'}
                    >
                        <AlertDialogTitle>
                            {state?.title ?? t('common.areYouSure')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {state?.description ?? t('common.cannotBeUndone')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => close(false)}>
                            <X />
                            {state?.cancelLabel ?? t('common.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            variant={red ? 'destructive' : 'default'}
                            onClick={() => close(true)}
                        >
                            {state?.deletes ? <Trash2 /> : state?.icon}
                            {state?.confirmLabel ?? t('common.confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </ConfirmContext.Provider>
    );
}

/** `if (await confirm({ destructive: true })) …` */
export function useConfirm() {
    const c = React.useContext(ConfirmContext);
    if (!c) throw new Error('useConfirm outside ConfirmProvider');
    return c;
}

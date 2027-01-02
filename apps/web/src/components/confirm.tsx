'use client';

import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogMedia,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useT } from '@/i18n/client';

type Options = {
    title?: string;
    description?: React.ReactNode;
    confirmLabel?: string;
    /** For questions where a plain "Cancel" could mean either answer. */
    cancelLabel?: string;
    destructive?: boolean;
    /** What it is about: beside the title and on the button. */
    icon?: LucideIcon;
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
    const Icon = state?.icon;
    const close = (ok: boolean) => {
        state?.resolve(ok);
        setState(null);
    };
    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <AlertDialog
                open={!!state}
                onOpenChange={(o) => !o && close(false)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        {Icon && (
                            <AlertDialogMedia className="bg-primary/10 text-primary">
                                <Icon aria-hidden className="size-5" />
                            </AlertDialogMedia>
                        )}
                        <AlertDialogTitle>
                            {state?.title ?? t('common.areYouSure')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {state?.description ?? t('common.cannotBeUndone')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => close(false)}>
                            {state?.cancelLabel ?? t('common.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            variant={
                                state?.destructive ? 'destructive' : 'default'
                            }
                            onClick={() => close(true)}
                        >
                            {Icon && <Icon aria-hidden />}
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

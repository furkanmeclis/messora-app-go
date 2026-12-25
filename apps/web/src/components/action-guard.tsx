'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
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
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import { SIGNED_IN } from '@/components/tab-identity';
import { guardedFetch } from '@/lib/action-guard';

const WAITING = { save: 'offline-save', page: 'offline-page' };

/** Whether this browser is signed in as the person whose page this is. */
async function sameSession(identity: string): Promise<boolean> {
    try {
        const res = await fetch('/bff/session', { cache: 'no-store' });
        if (!res.ok || res.redirected) return false;
        return (await res.json()).identity === identity;
    } catch {
        return false;
    }
}

/**
 * Holds a save while the browser is offline or the session has ended, so
 * that the form and what was typed stay (lib/action-guard.ts).
 */
export function ActionGuard({ identity }: { identity: string }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [wrong, setWrong] = useState(false);
    // Saves that wait for the same sign-in.
    const waiting = useRef<((again: boolean) => void)[]>([]);
    const texts = useRef({ save: '', page: '', back: '', pageBack: '' });
    useEffect(() => {
        texts.current = {
            save: t('common.guard.offline'),
            page: t('common.guard.offlinePage'),
            back: t('common.guard.online'),
            pageBack: t('common.guard.onlinePage'),
        };
    }, [t]);

    const settle = (again: boolean) => {
        setOpen(false);
        for (const done of waiting.current.splice(0)) done(again);
    };

    // The same person signed in again in another tab: nothing to press here.
    useEffect(() => {
        const onSignedIn = () => settle(true);
        window.addEventListener(SIGNED_IN, onSignedIn);
        return () => window.removeEventListener(SIGNED_IN, onSignedIn);
    }, []);

    useEffect(() => {
        const original = window.fetch;
        const guarded = guardedFetch({
            fetch: (...a) => original.apply(window, a),
            online: () => navigator.onLine,
            whenOnline: (kind) =>
                new Promise((resolve) => {
                    toast.warning(texts.current[kind], {
                        id: WAITING[kind],
                        duration: Infinity,
                    });
                    window.addEventListener(
                        'online',
                        () => {
                            toast.success(
                                kind === 'save'
                                    ? texts.current.back
                                    : texts.current.pageBack,
                                { id: WAITING[kind], duration: 3000 },
                            );
                            resolve();
                        },
                        { once: true },
                    );
                }),
            signIn: () =>
                new Promise((resolve) => {
                    waiting.current.push(resolve);
                    setWrong(false);
                    setOpen(true);
                }),
        });
        window.fetch = guarded;
        return () => {
            if (window.fetch === guarded) window.fetch = original;
        };
    }, []);

    return (
        <AlertDialog open={open}>
            <AlertDialogContent
                className="data-[size=default]:sm:max-w-lg"
                data-testid="session-ended"
            >
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('common.guard.title')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('common.guard.body')}
                    </AlertDialogDescription>
                    {wrong && (
                        <p role="alert" className="text-sm text-destructive">
                            {t('common.guard.notYet')}
                        </p>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => settle(false)}>
                        {t('common.guard.discard')}
                    </AlertDialogCancel>
                    <Button variant="outline" asChild>
                        <a href="/login" target="_blank" rel="noopener">
                            {t('common.guard.signIn')}
                        </a>
                    </Button>
                    <AlertDialogAction
                        onClick={async (e) => {
                            e.preventDefault();
                            if (await sameSession(identity)) settle(true);
                            else setWrong(true);
                        }}
                    >
                        {t('common.guard.retry')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

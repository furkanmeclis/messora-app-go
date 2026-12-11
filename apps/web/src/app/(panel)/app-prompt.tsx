'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Smartphone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import {
    APP_STORE_URL,
    needsAppPrompt,
    readPromptState,
    shouldShowAppPrompt,
    type PromptState,
} from '@/lib/mobile-app';

const KEY = 'messora.appPrompt';

function load(): PromptState {
    try {
        return readPromptState(localStorage.getItem(KEY));
    } catch {
        return {};
    }
}

function save(s: PromptState) {
    try {
        localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
        // Private mode or storage full: the prompt simply comes back.
    }
}

/**
 * A small, dismissible "Get the Messora app" card for Apple devices where
 * Safari's Smart App Banner does not show (other browsers on iPhone and
 * iPad, Macs). Shown at most once a week, never in the first minutes of
 * the first visit, never again for a user who dismissed it.
 */
export function AppPrompt({ userId }: { userId: string }) {
    const t = useT();
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (
            !needsAppPrompt({
                userAgent: navigator.userAgent,
                maxTouchPoints: navigator.maxTouchPoints ?? 0,
            })
        )
            return;
        const s = load();
        const now = Date.now();
        if (s.firstSeen === undefined) {
            save({ ...s, firstSeen: now });
            return;
        }
        if (!shouldShowAppPrompt(s, userId, pathname, now)) return;
        const timer = setTimeout(() => {
            save({ ...load(), lastShown: Date.now() });
            setOpen(true);
        }, 3000);
        return () => clearTimeout(timer);
    }, [pathname, userId]);
    if (!open) return null;
    const dismiss = () => {
        const s = load();
        save({
            ...s,
            dismissed: [
                ...(s.dismissed ?? []).filter((u) => u !== userId),
                userId,
            ],
        });
        setOpen(false);
    };
    return (
        <div
            role="dialog"
            aria-labelledby="app-prompt-title"
            data-testid="app-prompt"
            className="fixed right-4 bottom-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-card p-4 text-card-foreground shadow-lg"
        >
            <button
                type="button"
                onClick={dismiss}
                aria-label={t('mobileApp.prompt.dismiss')}
                className="absolute top-2 right-2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
                <X className="size-4" />
            </button>
            <div className="flex gap-3 pr-6">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Smartphone className="size-5" />
                </span>
                <div className="grid gap-1">
                    <p id="app-prompt-title" className="text-sm font-semibold">
                        {t('mobileApp.prompt.title')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        {t('mobileApp.prompt.body')}
                    </p>
                </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={dismiss}>
                    {t('mobileApp.prompt.dismiss')}
                </Button>
                <Button size="sm" asChild>
                    <a
                        href={APP_STORE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={dismiss}
                    >
                        {t('mobileApp.prompt.cta')}
                    </a>
                </Button>
            </div>
        </div>
    );
}

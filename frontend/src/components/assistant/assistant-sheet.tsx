'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Maximize2, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@/components/ui/sheet';
import { useT } from '@/i18n/client';
import { AssistantChat } from './assistant-chat';

/** The window event that opens the assistant (top bar, ⌘K). */
export const OPEN_EVENT = 'messora:assistant-open';

/** Opens the assistant's side panel, optionally with a first question. */
export function openAssistant(prompt?: string) {
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { prompt } }));
}

/**
 * The assistant as a side panel over any page of the panel (full width on
 * phones). ⌘J toggles it. With the plan lacking the assistant, opening it
 * goes to /assistant, which shows the feature's intro.
 */
export function AssistantSheet({
    userName,
    locked,
}: {
    userName: string;
    locked: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const [prompt, setPrompt] = useState<string | null>(null);
    // The chat mounts on first open (no request before the member asks).
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const onOpen = (e: Event) => {
            if (locked) {
                router.push('/assistant');
                return;
            }
            const p = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
            setPrompt(p ?? null);
            setMounted(true);
            setOpen(true);
        };
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
                e.preventDefault();
                if (locked) {
                    router.push('/assistant');
                    return;
                }
                setMounted(true);
                setOpen((o) => !o);
            }
        };
        window.addEventListener(OPEN_EVENT, onOpen);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener(OPEN_EVENT, onOpen);
            window.removeEventListener('keydown', onKey);
        };
    }, [locked, router]);

    // The full page has the assistant already.
    const onPage = pathname === '/assistant';
    if (onPage && open) setOpen(false);

    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent
                side="right"
                showCloseButton={false}
                className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[30rem]"
                data-testid="assistant-sheet"
            >
                <SheetTitle className="sr-only">
                    {t('assistant.title')}
                </SheetTitle>
                <SheetDescription className="sr-only">
                    {t('assistant.subtitle')}
                </SheetDescription>
                {mounted && (
                    <AssistantChat
                        compact
                        userName={userName}
                        initialPrompt={prompt}
                        onPromptUsed={() => setPrompt(null)}
                        header={(threads) => (
                            <div className="flex items-center gap-1 border-b px-3 py-2">
                                <span className="mr-1 flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                    <Sparkles className="size-4" />
                                </span>
                                {threads}
                                <Button
                                    asChild
                                    variant="ghost"
                                    size="icon"
                                    className="ml-auto"
                                    aria-label={t('assistant.fullPage')}
                                    title={t('assistant.fullPage')}
                                >
                                    <Link
                                        href="/assistant"
                                        onClick={() => setOpen(false)}
                                    >
                                        <Maximize2 />
                                    </Link>
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={t('assistant.close')}
                                    onClick={() => setOpen(false)}
                                    data-testid="assistant-close"
                                >
                                    <X />
                                </Button>
                            </div>
                        )}
                    />
                )}
            </SheetContent>
        </Sheet>
    );
}

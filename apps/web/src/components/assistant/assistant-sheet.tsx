'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Maximize2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SidePanel, useOnlySidePanel } from '@/components/side-panel';
import { OraLive } from '@/components/ora/ora-icon';
import { useOraState } from '@/components/ora/ora-live';
import { useBeside } from '@/hooks/use-dock';
import { useStoredFlag } from '@/hooks/use-stored-flag';
import { useT } from '@/i18n/client';
import { AssistantChat } from './assistant-chat';
import { OPEN_EVENT, type OpenDetail } from './events';
import { pressedKey } from '@/lib/pressed-key';

/**
 * The assistant beside any page of the panel. On wide screens it is pinned
 * to the right edge, the page makes room, and it stays open from page to
 * page and across reloads (kept in this browser); on small ones it covers
 * the screen until closed. ⌘J toggles it. With the plan lacking the
 * assistant, opening it goes to /assistant, which shows the feature's intro.
 */
export function AssistantSheet({
    userName,
    locked,
}: {
    userName: string;
    locked: boolean;
}) {
    const t = useT();
    const ora = useOraState(false);
    const router = useRouter();
    const path = usePathname();
    const onPage = path === '/assistant';
    // The inbox shows a list, a chat and the customer: there the panel only
    // stays open beside them on very wide screens.
    const wide = useBeside(1700);
    const desktop = useBeside();
    const beside = path.startsWith('/inbox') ? wide : desktop;
    const [pinned, setPinned] = useStoredFlag('messora:assistant-open', false);
    const [covering, setCovering] = useState(false);
    const [prompt, setPrompt] = useState<string | null>(null);
    // The field takes the focus when the person opens the panel, not when a
    // page loads with it open.
    const [asked, setAsked] = useState(false);

    // The full page has the assistant already.
    const open = !locked && !onPage && (beside ? pinned : covering);
    const setOpen = beside ? setPinned : setCovering;
    useOnlySidePanel('assistant', open, () => setOpen(false), !asked);

    useEffect(() => {
        const show = ({ prompt: p, toggle }: OpenDetail) => {
            if (locked) {
                router.push('/assistant');
                return;
            }
            if (onPage) return; // the page listens itself
            setAsked(true);
            if (p) setPrompt(p);
            setOpen(toggle ? !open : true);
        };
        const onOpen = (e: Event) =>
            show((e as CustomEvent<OpenDetail>).detail ?? {});
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && pressedKey(e) === 'j') {
                e.preventDefault();
                show({ toggle: true });
            }
        };
        window.addEventListener(OPEN_EVENT, onOpen);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener(OPEN_EVENT, onOpen);
            window.removeEventListener('keydown', onKey);
        };
    }, [locked, router, onPage, open, setOpen]);

    const chat = (
        <AssistantChat
            compact
            focus={asked}
            userName={userName}
            initialPrompt={prompt}
            onPromptUsed={() => setPrompt(null)}
            header={(threads) => (
                <div className="flex h-14 shrink-0 items-center gap-1 border-b px-3">
                    <span
                        className="mr-1 flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted"
                        title={t('assistant.titleExperimental')}
                    >
                        <OraLive state={ora} />
                    </span>
                    {threads}
                    <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="ml-auto"
                        title={t('assistant.fullPage')}
                    >
                        <Link
                            href="/assistant"
                            aria-label={t('assistant.fullPage')}
                            onClick={() => setCovering(false)}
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
    );

    return (
        <SidePanel
            dock="assistant"
            beside={beside}
            open={open}
            onClose={() => setOpen(false)}
            title={t('assistant.title')}
            description={t('assistant.subtitle')}
            testId="assistant-sheet"
        >
            {chat}
        </SidePanel>
    );
}

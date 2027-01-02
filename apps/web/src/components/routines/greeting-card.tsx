'use client';

import Link from 'next/link';
import {
    ArrowRight,
    FileSpreadsheet,
    Megaphone,
    MessageCircleQuestion,
    PencilLine,
    X,
} from 'lucide-react';
import { OraLive } from '@/components/ora/ora-icon';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { toolTitle } from '@/lib/assistant-facts';
import { initials } from '@/lib/people';
import { aboutCampaign, firstName } from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { Tile } from './tile';

export type GreetingItem = Schemas['AssistantGreetingItem'];

const MORE: Record<string, MessageKey> = {
    question: 'routines.greeting.moreQuestions',
    approval: 'routines.greeting.moreApprovals',
    file: 'routines.greeting.moreFiles',
};
const ACT: Record<string, MessageKey> = {
    question: 'routines.greeting.answer',
    approval: 'routines.greeting.review',
    file: 'routines.greeting.openFile',
};

/** Whether the card has words for a kind. */
export const knownKind = (kind: string) => kind in ACT;

/** "Welcome back, Deniz", with how much waits. */
export function GreetingHead({
    name,
    level: Title = 'h2',
    children,
}: {
    name: string;
    /** The sample in Ora's settings is no heading of its page. */
    level?: 'h2' | 'p';
    children: React.ReactNode;
}) {
    const t = useT();
    const first = firstName(name);
    return (
        <>
            <OraLive state="question" className="size-7" />
            <div className="min-w-0 flex-1">
                <Title className="text-base leading-snug font-semibold wrap-anywhere">
                    {first
                        ? t('routines.greeting.titleName', { name: first })
                        : t('routines.greeting.title')}
                </Title>
                <p className="text-xs text-muted-foreground">{children}</p>
            </div>
        </>
    );
}

/** What waits for the member: of each kind the newest, and how many more. */
export function GreetingCard({
    name,
    items,
    onClose,
    onOff,
}: {
    name: string;
    items: GreetingItem[];
    onClose: () => void;
    onOff: () => void;
}) {
    const t = useT();
    return (
        <section
            aria-label={t('routines.greeting.title')}
            role="status"
            data-testid="ora-greeting"
            className="fixed bottom-4 left-4 z-30 max-h-[calc(100dvh-2rem)] w-[min(25rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border bg-popover text-popover-foreground shadow-xl"
        >
            <div className="px-4 pt-4">
                <header className="flex items-center gap-3">
                    <GreetingHead name={name}>
                        {t('routines.greeting.total', {
                            count: items.reduce((n, x) => n + x.count, 0),
                        })}
                    </GreetingHead>
                    <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t('routines.greeting.close')}
                        onClick={onClose}
                    >
                        <X />
                    </Button>
                </header>
                <ul className="mt-2 divide-y">
                    {items.map((x) => (
                        <Waiting key={x.kind} x={x} onClose={onClose} />
                    ))}
                </ul>
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-4 py-2">
                <Button
                    size="sm"
                    variant="link"
                    className="px-0 text-xs text-muted-foreground"
                    onClick={onOff}
                >
                    {t('routines.greeting.off')}
                </Button>
                <Button
                    asChild
                    size="sm"
                    variant="link"
                    className="px-0 text-xs"
                >
                    <Link href="/assistant" onClick={onClose}>
                        {t('routines.greeting.openOra')} <ArrowRight />
                    </Link>
                </Button>
            </footer>
        </section>
    );
}

function Waiting({ x, onClose }: { x: GreetingItem; onClose: () => void }) {
    const t = useT();
    const campaign = x.kind === 'approval' && aboutCampaign(x.tool);
    const title =
        x.kind === 'question'
            ? x.person
                ? t('routines.greeting.asked', { name: firstName(x.person) })
                : t('routines.greeting.question', { count: 1 })
            : x.kind === 'file'
              ? t('routines.greeting.fileReady')
              : t(
                    campaign
                        ? 'routines.greeting.campaign'
                        : 'routines.greeting.change',
                );
    const about =
        x.kind === 'question'
            ? x.text && `“${x.text}”`
            : [
                  // The campaign's row says already what it is about.
                  x.tool && (!campaign || !x.text)
                      ? toolTitle(t, { name: x.tool })
                      : null,
                  x.text,
                  x.people !== undefined
                      ? t('routines.greeting.people', { count: x.people })
                      : null,
              ]
                  .filter(Boolean)
                  .join(', ');
    const act = t(ACT[x.kind]!);
    return (
        <li
            className="flex items-center gap-3 py-3"
            data-kind={x.kind}
            data-testid="greeting-item"
        >
            {x.kind === 'question' ? (
                <Asker name={x.person} />
            ) : (
                <Tile
                    icon={
                        x.kind === 'file'
                            ? FileSpreadsheet
                            : campaign
                              ? Megaphone
                              : PencilLine
                    }
                    tone={x.kind === 'file' ? 'teal' : 'orange'}
                />
            )}
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium wrap-anywhere">
                    {title}
                    {x.count > 1 &&
                        `, ${t(MORE[x.kind]!, { count: x.count - 1 })}`}
                </span>
                {about && (
                    <span className="line-clamp-2 text-xs wrap-anywhere text-muted-foreground">
                        {about}
                    </span>
                )}
            </span>
            <Button
                asChild
                size="sm"
                variant={x.kind === 'question' ? 'default' : 'outline'}
            >
                <Link
                    href={x.link}
                    onClick={onClose}
                    aria-label={`${act}: ${about || title}`}
                >
                    {act}
                </Link>
            </Button>
        </li>
    );
}

/** Who asks: their initials, with the mark of a question. */
function Asker({ name }: { name: string | undefined }) {
    if (!name) return <Tile icon={MessageCircleQuestion} tone="pink" />;
    return (
        <span aria-hidden className="relative">
            <span className="flex size-9 items-center justify-center rounded-full bg-pink-700/12 text-xs font-semibold text-pink-700 dark:bg-pink-300/12 dark:text-pink-300">
                {initials(name)}
            </span>
            <span className="absolute -right-1 -bottom-1 rounded-full bg-popover p-0.5 text-pink-700 dark:text-pink-300">
                <MessageCircleQuestion className="size-3" />
            </span>
        </span>
    );
}

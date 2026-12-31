'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { Tab } from '@/lib/knowledge';
import { cn } from '@/lib/utils';

/** The knowledge base's parts, each with its own address. */
export function KnowledgeTabs({
    tab,
    tabs,
    questions,
}: {
    tab: Tab;
    /** The parts the member may open; the first one has the page's address. */
    tabs: readonly Tab[];
    /** How many questions wait for an answer. */
    questions: number;
}) {
    const t = useT();
    const current = useRef<HTMLAnchorElement>(null);
    // On a phone the tabs scroll sideways; the open one must be in sight.
    useEffect(() => {
        current.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [tab]);
    return (
        <nav
            aria-label={t('knowledge.title')}
            className="mb-4 flex gap-1 overflow-x-auto border-b"
        >
            {tabs.map((x) => (
                <Link
                    key={x}
                    ref={x === tab ? current : undefined}
                    href={
                        x === tabs[0]
                            ? '/ai-knowledge'
                            : `/ai-knowledge?tab=${x}`
                    }
                    aria-current={x === tab ? 'page' : undefined}
                    className={cn(
                        '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset',
                        x === tab
                            ? 'border-foreground text-foreground'
                            : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                >
                    {t(`knowledge.tabs.${x}`)}
                    {x === 'questions' && questions > 0 && (
                        <Badge variant="secondary">{questions}</Badge>
                    )}
                </Link>
            ))}
        </nav>
    );
}

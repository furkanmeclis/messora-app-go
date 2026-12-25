'use client';

import Link from 'next/link';
import { BookOpenText } from 'lucide-react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

type Source = Schemas['AIAnswerSource'];

/** What an answer or a draft of the AI rests on. Only the team sees it. */
export function AISources({
    sources,
    canOpen,
}: {
    sources: Source[];
    /** The member may open the knowledge base. */
    canOpen: boolean;
}) {
    const t = useT();
    if (sources.length === 0) return null;
    return (
        <Popover>
            <PopoverTrigger
                className="inline-flex items-center gap-1 rounded text-[11px] font-medium text-violet-700 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-violet-300"
                data-testid="ai-sources"
            >
                <BookOpenText className="size-3" />
                {t('inbox.ai.sources', { count: sources.length })}
            </PopoverTrigger>
            <PopoverContent
                collisionPadding={12}
                className="w-80 max-w-[calc(100vw-2rem)] space-y-2 text-sm"
            >
                <ul className="space-y-2">
                    {sources.map((s) => (
                        <li key={s.document_id} className="min-w-0">
                            {canOpen ? (
                                <Link
                                    href={`/ai-knowledge/${s.source_id}`}
                                    className="font-medium break-words hover:underline"
                                >
                                    {s.title || s.source_name}
                                </Link>
                            ) : (
                                <span className="font-medium break-words">
                                    {s.title || s.source_name}
                                </span>
                            )}
                            {s.title && s.title !== s.source_name && (
                                <span className="block text-xs break-words text-muted-foreground">
                                    {s.source_name}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
                <p className="border-t pt-2 text-xs text-muted-foreground">
                    {t('inbox.ai.sourcesHint')}
                </p>
            </PopoverContent>
        </Popover>
    );
}

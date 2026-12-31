'use client';

import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { toggleAssistant } from '@/components/assistant/events';
import { useModKey } from '@/hooks/use-mod-key';
import { useT } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { OraLive } from './ora-icon';
import { useOraFacts, useOraState } from './ora-live';

/** Ora in the top bar: opens the side panel and shows what Ora is doing. */
export function OraButton({
    off,
    className,
}: {
    off: boolean;
    className?: string;
}) {
    const t = useT();
    const mod = useModKey();
    const state = useOraState(off);
    const facts = useOraFacts();
    const questions = facts.questions + facts.colleagues;
    const words = t(`assistant.state.${state}`, { count: questions });
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    aria-label={`${t('assistant.open')} · ${words}`}
                    onClick={() => toggleAssistant()}
                    className={cn(className)}
                    data-testid="topbar-assistant"
                    data-state-ora={state}
                >
                    <OraLive state={state} />
                    {(facts.colleagues > 0 || questions > 1) && (
                        <span
                            aria-hidden
                            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F5A524] px-1 text-[10px] font-semibold text-[#3A2400]"
                        >
                            {questions > 9 ? '9+' : questions}
                        </span>
                    )}
                </button>
            </TooltipTrigger>
            <TooltipContent>
                {t('assistant.open')} · {mod('J')}
                <br />
                {words}
            </TooltipContent>
        </Tooltip>
    );
}

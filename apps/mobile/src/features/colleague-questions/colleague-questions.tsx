import { usePathname } from 'expo-router';
import { useState } from 'react';

import { AskButton } from '@/features/assistant/ask-parts';
import { useQuestionCount } from '@/features/team-questions/api';
import { useT } from '@/i18n/i18n';

import { useColleagueQuestions, useColleagueQuestionsLive } from './api';
import { forMe, type ColleagueQuestion } from './logic';
import { QuestionSheet } from './question-sheet';

/**
 * Colleagues' questions over every screen: a small button that says who
 * asks. It never opens by itself, so somebody who is typing goes on; a tap
 * opens the card.
 */
export function ColleagueQuestions() {
    const t = useT();
    const pathname = usePathname();
    const team = useQuestionCount() > 0;
    const waiting = forMe(useColleagueQuestions().data ?? NONE);
    const [open, setOpen] = useState<string | null>(null);
    // What the member typed, by question: nothing that happens drops it.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    useColleagueQuestionsLive();
    const next = waiting[0];
    const shown = waiting.find((q) => q.id === open);
    const thread = /^\/(inbox|assistant)\/[^/]+$/.test(pathname);
    if (!next) return null;
    const label =
        waiting.length > 1
            ? t('colleagueQuestions.count', { count: waiting.length })
            : t('colleagueQuestions.asks', { name: next.asker.name });
    return (
        <>
            <AskButton
                testID="colleague-questions-pill"
                name={next.asker.name}
                title={next.asker.name}
                note={
                    waiting.length > 1 ? label : t('colleagueQuestions.asksYou')
                }
                label={label}
                thread={thread}
                // Ora's questions to the team have their button there.
                up={team ? 60 : 0}
                onPress={() => setOpen(next.id)}
            />
            {shown ? (
                <QuestionSheet
                    key={shown.id}
                    q={shown}
                    draft={drafts[shown.id] ?? ''}
                    onDraft={(text) =>
                        setDrafts((d) => ({ ...d, [shown.id]: text }))
                    }
                    onClose={() => setOpen(null)}
                />
            ) : null}
        </>
    );
}

const NONE: ColleagueQuestion[] = [];

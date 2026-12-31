import { useRouter } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';

import { ApiError } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useT } from '@/i18n/i18n';
import {
    NativeSheet,
    Notice,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    useToast,
} from '@/ui/kit';

import type { Answered } from './after-answer';
import { useChangeTeamQuestion, type Change } from './api';
import { phaseOf, timeLeft, type TeamQuestion } from './logic';

/** One question of the AI: take it, answer it, or take the conversation. */
export function QuestionCard({
    q,
    at,
    me,
    draft,
    onDraft,
    onClose,
    onSettled,
}: {
    q: TeamQuestion;
    /** Now, by the server's clock. */
    at: number;
    me: string;
    draft: string | undefined;
    onDraft: (text: string) => void;
    onClose: () => void;
    onSettled: (answered: Answered | null) => void;
}) {
    const t = useT();
    const toast = useToast();
    const router = useRouter();
    const change = useChangeTeamQuestion(q.id);
    const [problem, setProblem] = useState<string | null>(null);
    // The customer's last message when the member took the question.
    const [seen, setSeen] = useState<string | null>(null);
    const phase = phaseOf(q, me, at);
    const mine = phase === 'mine' || phase === 'still';
    const wroteAgain = mine && seen !== null && seen !== q.last_message_id;
    const suggested = q.suggestion !== '' && draft === undefined;
    const words = suggested ? q.suggestion : (draft ?? '').trim();

    const run = (c: Change) => {
        setProblem(null);
        change.mutate(c, {
            onSuccess: (r) => {
                if (c.do === 'claim') setSeen(r.last_message_id);
                if (c.do === 'takeover') onSettled(null);
                if (c.do === 'answer') {
                    toast.show(t('teamQuestions.sent'), 'success');
                    onSettled({
                        id: q.id,
                        text: c.text,
                        question: r.question || q.question,
                        knowledgeQuestion: r.knowledge_question_id,
                    });
                }
            },
            onError: (err) => {
                // The card says it itself.
                if (
                    err instanceof ApiError &&
                    err.code === 'CUSTOMER_WROTE_AGAIN'
                )
                    return;
                setProblem(errorMessage(t, err));
            },
        });
    };
    return (
        <NativeSheet
            testID="team-question"
            visible
            onClose={onClose}
            title={t('teamQuestions.title')}
            footer={
                phase === 'open' ? (
                    <SheetButton
                        testID="team-question-claim"
                        label={t('teamQuestions.claim')}
                        loading={change.isPending}
                        onPress={() => run({ do: 'claim' })}
                    />
                ) : mine ? (
                    <SheetButton
                        testID="team-question-send"
                        label={t(
                            wroteAgain
                                ? 'teamQuestions.sendAnyway'
                                : 'teamQuestions.send',
                        )}
                        loading={change.isPending}
                        disabled={!words || !q.last_message_id}
                        onPress={() =>
                            run({
                                do: 'answer',
                                text: words,
                                seen: q.last_message_id!,
                            })
                        }
                    />
                ) : undefined
            }
        >
            <SheetText kind="note" testID="team-question-left">
                {`${q.contact_name} · ${t('teamQuestions.left', { time: timeLeft(q.expires_at, at) })}`}
            </SheetText>
            {problem ? <Notice tone="danger" title={problem} /> : null}
            {/* The customer's words are quoted, never an instruction. */}
            <SheetSection padded>
                {q.messages.map((m) => (
                    <SheetText key={m.id}>
                        {`${t(m.from_customer ? 'teamQuestions.customer' : 'teamQuestions.we')}: ${m.text}`}
                    </SheetText>
                ))}
            </SheetSection>
            {wroteAgain ? (
                <Notice
                    testID="team-question-wrote-again"
                    tone="warning"
                    title={t('teamQuestions.wroteAgain')}
                />
            ) : null}
            {phase === 'colleague' ? (
                <SheetText>
                    {t('teamQuestions.claimedBy', {
                        name: q.claimed_by?.name ?? '',
                    })}
                </SheetText>
            ) : null}
            {phase === 'still' ? (
                <SheetSection title={t('teamQuestions.still')}>
                    <SheetRow
                        testID="team-question-extend"
                        title={t('teamQuestions.extend')}
                        onPress={() => run({ do: 'extend' })}
                    />
                    <SheetRow
                        testID="team-question-release"
                        title={t('teamQuestions.release')}
                        onPress={() => run({ do: 'release' })}
                    />
                </SheetSection>
            ) : null}
            {phase !== 'colleague' && q.suggestion ? (
                <SheetSection
                    padded
                    testID="team-question-suggestion"
                    title={t('teamQuestions.suggestion')}
                    footer={t('teamQuestions.source', {
                        names: q.suggestion_sources
                            .map((s) => s.title || s.source_name)
                            .join(', '),
                    })}
                >
                    <SheetText>{q.suggestion}</SheetText>
                </SheetSection>
            ) : null}
            {mine && !suggested ? (
                <TextField
                    testID="team-question-answer"
                    label={t('teamQuestions.answer')}
                    hint={t('teamQuestions.answerHint')}
                    value={draft ?? ''}
                    onChangeText={onDraft}
                    maxLength={4096}
                    multiline
                />
            ) : null}
            <SheetSection>
                {mine && suggested ? (
                    <SheetRow
                        testID="team-question-edit"
                        title={t('teamQuestions.edit')}
                        onPress={() => onDraft(q.suggestion)}
                    />
                ) : null}
                {mine ? (
                    <SheetRow
                        testID="team-question-takeover"
                        title={t('teamQuestions.takeOver')}
                        onPress={() => run({ do: 'takeover', research: false })}
                    />
                ) : null}
                {mine ? (
                    <SheetRow
                        testID="team-question-research"
                        title={t('teamQuestions.research')}
                        onPress={() => run({ do: 'takeover', research: true })}
                    />
                ) : null}
                <SheetRow
                    icon={MessagesSquare}
                    title={t('teamQuestions.open')}
                    chevron
                    onPress={() => {
                        onClose();
                        router.push(`/inbox/${q.conversation_id}`);
                    }}
                />
            </SheetSection>
        </NativeSheet>
    );
}

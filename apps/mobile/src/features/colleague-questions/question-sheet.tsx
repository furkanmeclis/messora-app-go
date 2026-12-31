import { useRouter } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';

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

import { useChangeColleagueQuestion, useColleagues, type Change } from './api';
import type { ColleagueQuestion } from './logic';

/** A colleague's question to the member: answered in their own words. */
export function QuestionSheet({
    q,
    draft,
    onDraft,
    onClose,
}: {
    q: ColleagueQuestion;
    draft: string;
    onDraft: (text: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const router = useRouter();
    const change = useChangeColleagueQuestion(q.id);
    const [naming, setNaming] = useState(false);
    const people = useColleagues(naming);
    const [problem, setProblem] = useState<string | null>(null);
    const others = (people.data ?? []).filter((c) => c.id !== q.asker.id);

    const run = (c: Change) => {
        setProblem(null);
        change.mutate(c, {
            onSuccess: () => {
                toast.show(
                    t('colleagueQuestions.sent', { name: q.asker.name }),
                    'success',
                );
                onClose();
            },
            onError: (err) => setProblem(errorMessage(t, err)),
        });
    };
    return (
        <NativeSheet
            testID="colleague-question"
            visible
            onClose={onClose}
            title={t('colleagueQuestions.asks', { name: q.asker.name })}
            footer={
                <SheetButton
                    testID="colleague-question-send"
                    label={t('colleagueQuestions.send')}
                    loading={change.isPending}
                    disabled={!draft.trim()}
                    onPress={() => run({ do: 'answer', text: draft.trim() })}
                />
            }
        >
            {problem ? <Notice tone="danger" title={problem} /> : null}
            <SheetSection padded>
                <SheetText>{q.question}</SheetText>
            </SheetSection>
            {q.customer_hidden ? (
                <SheetText kind="note">
                    {t('colleagueQuestions.hidden')}
                </SheetText>
            ) : null}
            <TextField
                testID="colleague-question-answer"
                label={t('colleagueQuestions.answer')}
                hint={t('colleagueQuestions.private', { name: q.asker.name })}
                value={draft}
                onChangeText={onDraft}
                maxLength={4000}
                multiline
            />
            <SheetSection>
                <SheetRow
                    testID="colleague-question-unknown"
                    title={t('colleagueQuestions.dontKnow')}
                    onPress={() => run({ do: 'unknown' })}
                />
                <SheetRow
                    testID="colleague-question-suggest"
                    title={t('colleagueQuestions.suggest')}
                    onPress={() => setNaming((v) => !v)}
                />
                {q.customer ? (
                    <SheetRow
                        icon={MessagesSquare}
                        title={t('colleagueQuestions.about', {
                            name: q.customer.name,
                        })}
                        chevron
                        onPress={() => {
                            onClose();
                            router.push(
                                `/inbox/${q.customer!.conversation_id}`,
                            );
                        }}
                    />
                ) : null}
            </SheetSection>
            {naming && people.data ? (
                <SheetSection>
                    {others.map((c) => (
                        <SheetRow
                            key={c.id}
                            testID={`colleague-${c.id}`}
                            title={c.name}
                            subtitle={[
                                t(`departments.status.${c.status}`),
                                ...c.departments,
                            ].join(' · ')}
                            onPress={() =>
                                run({ do: 'unknown', suggested: c.id })
                            }
                        />
                    ))}
                    {others.length === 0 ? (
                        <SheetText kind="note">
                            {t('colleagueQuestions.nobody')}
                        </SheetText>
                    ) : null}
                </SheetSection>
            ) : null}
        </NativeSheet>
    );
}

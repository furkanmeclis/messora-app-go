import { useRouter } from 'expo-router';
import {
    CircleCheck,
    CircleHelp,
    CircleMinus,
    Coffee,
    EyeOff,
    Lock,
    Moon,
    Send,
    UserPlus,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import {
    AboutLink,
    HueIcon,
    IconNote,
    Words,
} from '@/features/assistant/ask-parts';
import { useI18n } from '@/i18n/i18n';
import {
    Avatar,
    NativeSheet,
    Pill,
    SheetActions,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    useToast,
    type PillTone,
} from '@/ui/kit';

import { useChangeColleagueQuestion, useColleagues, type Change } from './api';
import type { Colleague, ColleagueQuestion } from './logic';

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
    const { t, locale } = useI18n();
    const { spacing } = useTheme();
    const [search, setSearch] = useState('');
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
    const found = others.filter((c) => hasWords(c.name, search, locale));
    return (
        <NativeSheet
            testID="colleague-question"
            visible
            onClose={onClose}
            leading={<Avatar name={q.asker.name} size={46} />}
            title={q.asker.name}
            subtitle={t('colleagueQuestions.asksYou')}
            error={problem}
            action={{
                testID: 'colleague-question-send',
                icon: Send,
                label: t('colleagueQuestions.send'),
                loading: change.isPending,
                disabled: !draft.trim(),
                onPress: () => run({ do: 'answer', text: draft.trim() }),
            }}
        >
            <View style={{ gap: spacing.sm }}>
                <Words tone="theirs" text={q.question} who={q.asker.name} />
                {q.customer ? (
                    <AboutLink
                        name={q.customer.name}
                        label={t('colleagueQuestions.about', {
                            name: q.customer.name,
                        })}
                        onPress={() => {
                            onClose();
                            router.push(
                                `/inbox/${q.customer!.conversation_id}`,
                            );
                        }}
                    />
                ) : null}
                {q.customer_hidden ? (
                    <IconNote icon={EyeOff}>
                        {t('colleagueQuestions.hidden')}
                    </IconNote>
                ) : null}
            </View>
            <TextField
                testID="colleague-question-answer"
                label={t('colleagueQuestions.answer')}
                value={draft}
                onChangeText={onDraft}
                maxLength={4000}
                multiline
            />
            <SheetActions>
                <SheetButton
                    plain
                    testID="colleague-question-unknown"
                    leading={<HueIcon icon={CircleHelp} hue="orange" />}
                    label={t('colleagueQuestions.dontKnow')}
                    onPress={() => run({ do: 'unknown' })}
                />
                <SheetButton
                    plain
                    testID="colleague-question-suggest"
                    leading={<HueIcon icon={UserPlus} hue="violet" />}
                    label={t('colleagueQuestions.suggest')}
                    onPress={() => setNaming((v) => !v)}
                />
            </SheetActions>
            {naming && people.data ? (
                <View style={{ gap: spacing.sm }}>
                    {others.length > 6 ? (
                        <TextField
                            testID="colleague-search"
                            label={t('colleagueQuestions.searchTeam')}
                            value={search}
                            onChangeText={setSearch}
                        />
                    ) : null}
                    <SheetSection>
                        {found.map((c) => (
                            <SheetRow
                                key={c.id}
                                testID={`colleague-${c.id}`}
                                leading={<Avatar name={c.name} size={38} />}
                                title={c.name}
                                subtitle={c.departments.join(' · ')}
                                trailing={
                                    <Pill
                                        icon={PRESENCE[c.status].icon}
                                        tone={PRESENCE[c.status].tone}
                                        label={t(
                                            `departments.status.${c.status}`,
                                        )}
                                    />
                                }
                                accessibilityLabel={[
                                    c.name,
                                    ...c.departments,
                                    t(`departments.status.${c.status}`),
                                ].join(', ')}
                                onPress={() =>
                                    run({ do: 'unknown', suggested: c.id })
                                }
                            />
                        ))}
                    </SheetSection>
                    {found.length === 0 ? (
                        <SheetText kind="note">
                            {t('colleagueQuestions.nobody')}
                        </SheetText>
                    ) : null}
                </View>
            ) : null}
            <IconNote icon={Lock}>
                {t('colleagueQuestions.private', { name: q.asker.name })}
            </IconNote>
        </NativeSheet>
    );
}

const PRESENCE: Record<
    Colleague['status'],
    { icon: LucideIcon; tone: PillTone }
> = {
    available: { icon: CircleCheck, tone: 'success' },
    busy: { icon: CircleMinus, tone: 'danger' },
    break: { icon: Coffee, tone: 'warning' },
    offline: { icon: Moon, tone: 'neutral' },
};
const hasWords = (name: string, search: string, locale: string) =>
    name
        .toLocaleLowerCase(locale)
        .includes(search.trim().toLocaleLowerCase(locale));

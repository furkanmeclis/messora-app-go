import { Stack, useRouter } from 'expo-router';
import { Lightbulb, MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import {
    Cell,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    Pill,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    systemType,
    TextField,
    useToast,
    type PillTone,
} from '@/ui/kit';

import {
    useDecideSuggestion,
    useSuggestions,
    type SuggestionChange,
} from './api';
import { addedPart, type Suggestion } from './logic';

const TONES: Record<Suggestion['status'], PillTone> = {
    open: 'warning',
    applied: 'success',
    dismissed: 'neutral',
    undone: 'neutral',
};

/** Texts Ora suggests for the AI profiles; a person applies them. */
export function SuggestionsScreen() {
    const { t } = useI18n();
    const list = useSuggestions();
    const [open, setOpen] = useState<string | null>(null);
    const selected = list.data?.find((s) => s.id === open);
    return (
        <>
            <Stack.Screen
                options={{ title: t('routines.suggestions.title') }}
            />
            <NativeList
                testID="suggestions"
                query={list}
                data={list.data ?? []}
                keyExtractor={(s) => s.id}
                separatorInset={16}
                empty={{
                    icon: Lightbulb,
                    title: t('routines.suggestions.none'),
                    body: t('routines.suggestions.noneBody'),
                }}
                renderItem={({ item: s }) => (
                    <Cell
                        testID={`suggestion-${s.id}`}
                        title={s.question || s.addition}
                        subtitle={`${s.profile_name} · ${t('routines.suggestions.asked', { count: s.asked })}`}
                        accessories={
                            <Pill
                                label={t(
                                    `routines.suggestions.status.${s.status}`,
                                )}
                                tone={TONES[s.status]}
                            />
                        }
                        onPress={() => setOpen(s.id)}
                    />
                )}
            />
            {selected ? (
                <SuggestionSheet
                    key={selected.id}
                    suggestion={selected}
                    onClose={() => setOpen(null)}
                    onReload={() => void list.refetch()}
                />
            ) : null}
        </>
    );
}

function SuggestionSheet({
    suggestion: s,
    onClose,
    onReload,
}: {
    suggestion: Suggestion;
    onClose: () => void;
    onReload: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const { zone } = useTimeZone();
    const toast = useToast();
    const router = useRouter();
    const decide = useDecideSuggestion();
    // The text as the person edits it; null: as suggested.
    const [draft, setDraft] = useState<string | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const open = s.status === 'open';
    const next = draft ?? s.new_text;
    const { kept, added } = addedPart(s.current_text, next);
    const run = (c: SuggestionChange, done: string) => {
        setProblem(null);
        decide.mutate(c, {
            onSuccess: () => {
                toast.show(done, 'success');
                onClose();
            },
            onError: (e) => {
                if (e instanceof ApiError && e.code === 'AI_PROFILE_CHANGED') {
                    // Compared with a text that is gone: read it again.
                    setDraft(null);
                    onReload();
                    setProblem(t('routines.suggestions.changed'));
                } else setProblem(errorMessage(t, e));
            },
        });
    };
    const body = [systemType.body, { color: colors.text }];
    return (
        <NativeSheet
            testID="suggestion"
            visible
            onClose={onClose}
            size="full"
            title={s.profile_name}
            error={problem}
            footer={
                open ? (
                    <SheetButton
                        testID="suggestion-apply"
                        label={t('routines.suggestions.apply')}
                        loading={decide.isPending}
                        disabled={!next.trim()}
                        onPress={() =>
                            run(
                                {
                                    do: 'apply',
                                    id: s.id,
                                    current: s.current_text,
                                    text: next,
                                },
                                t('routines.suggestions.applied'),
                            )
                        }
                    />
                ) : s.can_undo ? (
                    <SheetButton
                        testID="suggestion-undo"
                        label={t('routines.suggestions.undo')}
                        loading={decide.isPending}
                        onPress={() =>
                            run(
                                { do: 'undo', id: s.id },
                                t('routines.suggestions.undone'),
                            )
                        }
                    />
                ) : undefined
            }
        >
            <SheetText kind="heading">{s.question}</SheetText>
            <SheetText kind="note">
                {t('routines.suggestions.asked', { count: s.asked })}
            </SheetText>
            <SheetSection
                padded
                title={t(
                    open
                        ? 'routines.suggestions.current'
                        : 'routines.suggestions.before',
                )}
            >
                <SheetText testID="suggestion-current">
                    {s.current_text || t('routines.suggestions.empty')}
                </SheetText>
            </SheetSection>
            {draft !== null ? (
                <TextField
                    testID="suggestion-text"
                    label={t('routines.suggestions.new')}
                    value={draft}
                    onChangeText={setDraft}
                    maxLength={100_000}
                    multiline
                />
            ) : (
                <SheetSection padded title={t('routines.suggestions.new')}>
                    <View style={{ gap: 8 }}>
                        {kept ? (
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={body}
                            >
                                {kept}
                            </Text>
                        ) : null}
                        {added ? (
                            <Text
                                testID="suggestion-added"
                                accessibilityLabel={t(
                                    'routines.suggestions.added',
                                    { text: added },
                                )}
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.body,
                                    {
                                        color: colors.onSuccessSoft,
                                        backgroundColor: colors.successSoft,
                                        borderRadius: 8,
                                        padding: 8,
                                    },
                                ]}
                            >
                                {`+ ${added}`}
                            </Text>
                        ) : null}
                    </View>
                </SheetSection>
            )}
            {open ? (
                <SheetSection>
                    {draft === null ? (
                        <SheetRow
                            testID="suggestion-edit"
                            title={t('routines.suggestions.edit')}
                            onPress={() => setDraft(s.new_text)}
                        />
                    ) : null}
                    <SheetRow
                        testID="suggestion-dismiss"
                        title={t('routines.suggestions.dismiss')}
                        disabled={decide.isPending}
                        onPress={() =>
                            run(
                                { do: 'dismiss', id: s.id },
                                t('routines.suggestions.dismissed'),
                            )
                        }
                    />
                </SheetSection>
            ) : null}
            {s.sources.length > 0 ? (
                <SheetSection title={t('routines.suggestions.sources')}>
                    {s.sources.map((x) => (
                        <SheetRow
                            key={x.conversation_id}
                            testID={`source-${x.conversation_id}`}
                            icon={MessagesSquare}
                            title={x.question}
                            subtitle={formatIn(x.asked_at, zone, intl, {
                                dateStyle: 'medium',
                            })}
                            chevron
                            onPress={() => {
                                onClose();
                                router.push(`/inbox/${x.conversation_id}`);
                            }}
                        />
                    ))}
                </SheetSection>
            ) : null}
        </NativeSheet>
    );
}

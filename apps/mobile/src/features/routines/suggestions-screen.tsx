import { Stack, useRouter } from 'expo-router';
import {
    ArrowUpRight,
    Check,
    ChevronRight,
    CircleCheck,
    CircleX,
    FilePlus2,
    Lightbulb,
    MessageCircle,
    MessagesSquare,
    Pencil,
    Plus,
    Undo2,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { OraLive } from '@/features/assistant/ora-icon';
import { BlockTitle, HueBox } from '@/features/assistant/parts';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import {
    IconBox,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    SheetActions,
    SheetButton,
    systemType,
    TextField,
    useToast,
    type IconTone,
} from '@/ui/kit';

import {
    useDecideSuggestion,
    useSuggestions,
    type SuggestionChange,
} from './api';
import { addedPart, type Suggestion } from './logic';

const DECIDED: Record<
    Exclude<Suggestion['status'], 'open'>,
    { icon: LucideIcon; tone: IconTone; color: keyof Palette }
> = {
    applied: { icon: CircleCheck, tone: 'success', color: 'success' },
    dismissed: { icon: CircleX, tone: 'neutral', color: 'textMuted' },
    undone: { icon: Undo2, tone: 'warning', color: 'onWarningSoft' },
};

type Item =
    | { kind: 'title'; id: string; title: string; count: number }
    | { kind: 'open' | 'decided'; id: string; suggestion: Suggestion };

/** Texts Ora suggests for the AI profiles; a person applies them. */
export function SuggestionsScreen() {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const toast = useToast();
    const list = useSuggestions();
    const decide = useDecideSuggestion();
    const [open, setOpen] = useState<{ id: string; edit?: boolean } | null>(
        null,
    );
    const all = list.data ?? [];
    const selected = all.find((s) => s.id === open?.id);
    const waiting = all.filter((s) => s.status === 'open');
    const decided = all.filter((s) => s.status !== 'open');
    const block = (
        kind: 'open' | 'decided',
        title: string,
        rows: Suggestion[],
    ): Item[] =>
        rows.length
            ? [
                  { kind: 'title', id: kind, title, count: rows.length },
                  ...rows.map((s) => ({ kind, id: s.id, suggestion: s })),
              ]
            : [];
    const apply = (s: Suggestion) =>
        decide.mutate(
            {
                do: 'apply',
                id: s.id,
                current: s.current_text,
                text: s.new_text,
            },
            {
                onSuccess: () =>
                    toast.show(t('routines.suggestions.applied'), 'success'),
                onError: (e) => {
                    const changed =
                        e instanceof ApiError &&
                        e.code === 'AI_PROFILE_CHANGED';
                    if (changed) void list.refetch();
                    toast.show(
                        changed
                            ? t('routines.suggestions.changed')
                            : errorMessage(t, e),
                        'error',
                    );
                },
            },
        );
    return (
        <>
            <Stack.Screen
                options={{ title: t('routines.suggestions.title') }}
            />
            <NativeList
                testID="suggestions"
                query={list}
                data={[
                    ...block(
                        'open',
                        t('routines.suggestions.waiting'),
                        waiting,
                    ),
                    ...block(
                        'decided',
                        t('routines.suggestions.earlier'),
                        decided,
                    ),
                ]}
                keyExtractor={(x) => x.id}
                getItemType={(x) => x.kind}
                extraData={decide.isPending ? decide.variables.id : null}
                separatorInset={null}
                header={
                    all.length ? (
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.sm,
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.sm,
                            }}
                        >
                            <OraLive state="idle" size={20} />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted, flex: 1 },
                                ]}
                            >
                                {t('routines.suggestions.hint')}
                            </Text>
                        </View>
                    ) : null
                }
                empty={{
                    icon: Lightbulb,
                    title: t('routines.suggestions.none'),
                    body: t('routines.suggestions.noneBody'),
                }}
                renderItem={({ item: x }) => (
                    <View style={{ paddingHorizontal: spacing.lg }}>
                        {x.kind === 'title' ? (
                            <View style={{ paddingTop: spacing.md }}>
                                <BlockTitle title={x.title} count={x.count} />
                            </View>
                        ) : x.kind === 'open' ? (
                            <OpenCard
                                suggestion={x.suggestion}
                                busy={decide.isPending}
                                applying={
                                    decide.isPending &&
                                    decide.variables.id === x.id
                                }
                                onOpen={() => setOpen({ id: x.id })}
                                onEdit={() => setOpen({ id: x.id, edit: true })}
                                onApply={() => apply(x.suggestion)}
                            />
                        ) : (
                            <DecidedRow
                                suggestion={x.suggestion}
                                onOpen={() => setOpen({ id: x.id })}
                            />
                        )}
                    </View>
                )}
            />
            {selected ? (
                <SuggestionSheet
                    key={selected.id}
                    suggestion={selected}
                    edit={open?.edit}
                    onClose={() => setOpen(null)}
                    onReload={() => void list.refetch()}
                />
            ) : null}
        </>
    );
}

/** The profile it is for, under Ora's mark, and how often it was asked. */
function About({ suggestion: s }: { suggestion: Suggestion }) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const words = { ...systemType.footnote, color: colors.textMuted };
    return (
        <View
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                columnGap: 10,
                rowGap: 2,
            }}
        >
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
                <OraLive state="idle" size={15} />
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[words, { fontWeight: '600', flexShrink: 1 }]}
                >
                    {s.profile_name}
                </Text>
            </View>
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
                <MessagesSquare color={colors.textMuted} size={14} />
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[words, { flexShrink: 1 }]}
                >
                    {t('routines.suggestions.asked', { count: s.asked })}
                </Text>
            </View>
        </View>
    );
}

/** What is added to the profile's text. */
function Added({ text, testID }: { text: string; testID?: string }) {
    const { t } = useI18n();
    const { colors } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={t('routines.suggestions.added', { text })}
            style={{
                flexDirection: 'row',
                gap: 8,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.successSoft,
            }}
        >
            <View style={{ paddingTop: 2 }}>
                <Plus color={colors.onSuccessSoft} size={16} />
            </View>
            <Text
                testID={testID}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.onSuccessSoft, flex: 1 },
                ]}
            >
                {text}
            </Text>
        </View>
    );
}

function OpenCard({
    suggestion: s,
    busy,
    applying,
    onOpen,
    onEdit,
    onApply,
}: {
    suggestion: Suggestion;
    busy: boolean;
    applying: boolean;
    onOpen: () => void;
    onEdit: () => void;
    onApply: () => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const title = s.question || s.addition;
    return (
        <View
            style={{
                gap: spacing.md,
                marginBottom: spacing.md,
                padding: spacing.lg,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <Pressable
                testID={`suggestion-${s.id}`}
                role="button"
                accessibilityLabel={[
                    title,
                    s.profile_name,
                    t('routines.suggestions.asked', { count: s.asked }),
                ].join(', ')}
                onPress={onOpen}
                style={({ pressed }) => ({
                    flexDirection: 'row',
                    gap: spacing.md,
                    minHeight: 44,
                    opacity: pressed ? 0.6 : 1,
                })}
            >
                <HueBox icon={Lightbulb} hue="violet" />
                <View style={{ flex: 1, gap: 3 }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.bodyStrong, { color: colors.text }]}
                    >
                        {title}
                    </Text>
                    <About suggestion={s} />
                </View>
                <ChevronRight color={colors.textMuted} size={18} />
            </Pressable>
            <Added text={s.addition} />
            <SheetActions>
                <SheetButton
                    testID={`suggestion-edit-${s.id}`}
                    plain
                    icon={Pencil}
                    label={t('common.edit')}
                    accessibilityLabel={`${t('common.edit')}: ${title}`}
                    disabled={busy}
                    onPress={onEdit}
                />
                <SheetButton
                    testID={`suggestion-apply-${s.id}`}
                    size="card"
                    icon={Check}
                    label={t('routines.suggestions.apply')}
                    accessibilityLabel={`${t('routines.suggestions.apply')}: ${title}`}
                    loading={applying}
                    disabled={busy && !applying}
                    onPress={onApply}
                />
            </SheetActions>
        </View>
    );
}

function DecidedRow({
    suggestion: s,
    onOpen,
}: {
    suggestion: Suggestion;
    onOpen: () => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const look = DECIDED[s.status as keyof typeof DECIDED] ?? DECIDED.dismissed;
    const title = s.question || s.addition;
    const status = t(`routines.suggestions.status.${s.status}`);
    return (
        <Pressable
            testID={`suggestion-${s.id}`}
            role="button"
            accessibilityLabel={[title, s.profile_name, status].join(', ')}
            onPress={onOpen}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 60,
                paddingVertical: spacing.sm,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.borderStrong,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <IconBox icon={look.icon} tone={look.tone} size={38} />
            <View style={{ flex: 1, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {title}
                </Text>
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        columnGap: 6,
                    }}
                >
                    <OraLive state="idle" size={14} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {s.profile_name}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors[look.color], fontWeight: '600' },
                        ]}
                    >
                        {status}
                    </Text>
                </View>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
        </Pressable>
    );
}

function SuggestionSheet({
    suggestion: s,
    edit,
    onClose,
    onReload,
}: {
    suggestion: Suggestion;
    /** Opens with the text in a field. */
    edit?: boolean;
    onClose: () => void;
    onReload: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const { zone } = useTimeZone();
    const toast = useToast();
    const router = useRouter();
    const decide = useDecideSuggestion();
    const open = s.status === 'open';
    // The text as the person edits it; null: as suggested.
    const [draft, setDraft] = useState<string | null>(
        edit && open ? s.new_text : null,
    );
    const [problem, setProblem] = useState<string | null>(null);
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
    const card = {
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: 16,
        backgroundColor: colors.sheetCard,
    };
    const old = (
        <Text
            testID="suggestion-current"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.subhead, { color: colors.textMuted }]}
        >
            {s.current_text || t('routines.suggestions.empty')}
        </Text>
    );
    return (
        <NativeSheet
            testID="suggestion"
            visible
            onClose={onClose}
            size="full"
            title={s.question || s.addition}
            leading={<HueBox icon={Lightbulb} hue="violet" size={46} />}
            error={problem}
            footer={
                open ? (
                    <View style={{ gap: spacing.sm }}>
                        <SheetActions>
                            <SheetButton
                                testID="suggestion-dismiss"
                                plain
                                destructive
                                icon={X}
                                label={t('routines.suggestions.dismiss')}
                                disabled={decide.isPending}
                                onPress={() =>
                                    run(
                                        { do: 'dismiss', id: s.id },
                                        t('routines.suggestions.dismissed'),
                                    )
                                }
                            />
                            {draft === null ? (
                                <SheetButton
                                    testID="suggestion-edit"
                                    plain
                                    icon={Pencil}
                                    label={t('common.edit')}
                                    disabled={decide.isPending}
                                    onPress={() => setDraft(s.new_text)}
                                />
                            ) : null}
                        </SheetActions>
                        <SheetButton
                            testID="suggestion-apply"
                            icon={Check}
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
                    </View>
                ) : s.can_undo ? (
                    <SheetButton
                        testID="suggestion-undo"
                        plain
                        icon={Undo2}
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
            <About suggestion={s} />
            {draft !== null ? (
                <>
                    <Part
                        icon={FilePlus2}
                        title={t('routines.suggestions.current')}
                    >
                        <View style={card}>{old}</View>
                    </Part>
                    <TextField
                        testID="suggestion-text"
                        label={t('routines.suggestions.new')}
                        value={draft}
                        onChangeText={setDraft}
                        maxLength={100_000}
                        multiline
                    />
                </>
            ) : (
                <Part
                    icon={FilePlus2}
                    title={t(
                        open
                            ? 'routines.suggestions.toAdd'
                            : 'routines.suggestions.before',
                    )}
                >
                    <View style={card}>
                        {old}
                        {added ? (
                            <Added
                                testID="suggestion-added"
                                // A text changed in the middle is all new.
                                text={kept || !s.current_text ? added : next}
                            />
                        ) : null}
                    </View>
                </Part>
            )}
            {s.sources.length > 0 ? (
                <Part
                    icon={MessagesSquare}
                    title={t('routines.suggestions.sources', {
                        count: s.asked,
                    })}
                >
                    <View style={[card, { gap: 0, paddingVertical: 0 }]}>
                        {s.sources.map((x, i) => (
                            <Pressable
                                key={x.conversation_id}
                                testID={`source-${x.conversation_id}`}
                                role="button"
                                onPress={() => {
                                    onClose();
                                    router.push(`/inbox/${x.conversation_id}`);
                                }}
                                style={({ pressed }) => ({
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: spacing.md,
                                    minHeight: 48,
                                    paddingVertical: spacing.sm,
                                    borderTopWidth:
                                        i > 0 ? StyleSheet.hairlineWidth : 0,
                                    borderTopColor: colors.borderStrong,
                                    opacity: pressed ? 0.6 : 1,
                                })}
                            >
                                <MessageCircle
                                    color={colors.primary}
                                    size={18}
                                />
                                <Text
                                    numberOfLines={2}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        { color: colors.text, flex: 1 },
                                    ]}
                                >
                                    {x.question}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {formatIn(x.asked_at, zone, intl, {
                                        day: 'numeric',
                                        month: 'short',
                                    })}
                                </Text>
                                <ArrowUpRight
                                    color={colors.textMuted}
                                    size={16}
                                />
                            </Pressable>
                        ))}
                    </View>
                </Part>
            ) : null}
        </NativeSheet>
    );
}

/** A part of the sheet under an icon and its name. */
function Part({
    icon: Icon,
    title,
    children,
}: {
    icon: LucideIcon;
    title: string;
    children: ReactNode;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View style={{ gap: spacing.sm }}>
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
                <Icon color={colors.primary} size={18} />
                <Text
                    role="heading"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600', flex: 1 },
                    ]}
                >
                    {title}
                </Text>
            </View>
            {children}
        </View>
    );
}

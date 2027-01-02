import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import {
    CalendarClock,
    History,
    Pause,
    Pencil,
    Play,
    Plus,
    Trash2,
    Zap,
} from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useAssistantInfo } from '@/features/assistant/api';
import { FloatingLayer, RoundButton } from '@/features/assistant/composer';
import { OraLive } from '@/features/assistant/ora-icon';
import { BlockTitle, HueBox, WaitingCard } from '@/features/assistant/parts';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    MAX_FONT_SCALE,
    NativeSheet,
    Notice,
    READABLE_WIDTH,
    ScrollBody,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    systemType,
    useConfirm,
    useToast,
} from '@/ui/kit';

import {
    routineKeys,
    useChangeRoutine,
    useRoutineOptions,
    useRoutines,
    useRuns,
    type RoutineChange,
} from './api';
import { RoutineEditor } from './editor';
import { JobRow, ReadyRow } from './job-row';
import { jobLook, readyJobs, type Draft } from './jobs';
import {
    daysLabel,
    inWork,
    nameOf,
    runText,
    type Kind,
    type Options,
    type Routine,
} from './logic';
import { RunSheet } from './run-view';

type Open =
    | { view: 'routine'; id: string }
    | { view: 'edit'; kind: Kind; routine?: Routine; draft?: Draft }
    | { view: 'run'; id: string };

/**
 * What Ora does by itself for the member. Nothing is here until they add it;
 * `runId` opens the run a notification is about.
 */
export function RoutinesScreen({ runId }: { runId?: string }) {
    const { t } = useI18n();
    const { ws } = useApi();
    const qc = useQueryClient();
    const options = useRoutineOptions();
    const list = useRoutines();
    const info = useAssistantInfo();
    const can = useCan();
    const change = useChangeRoutine();
    const toast = useToast();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    const [floating, setFloating] = useState(0);
    const [open, setOpen] = useState<Open | null>(
        runId ? { view: 'run', id: runId } : null,
    );
    // Another notification while the screen is open.
    const [shown, setShown] = useState(runId);
    if (runId !== shown) {
        setShown(runId);
        if (runId) setOpen({ view: 'run', id: runId });
    }
    const rows = list.data ?? [];
    const failed = options.isError || list.isError || options.data === null;
    const selected =
        open?.view === 'routine'
            ? rows.find((r) => r.id === open.id)
            : undefined;
    const ready = options.data
        ? readyJobs(
              t,
              options.data,
              rows,
              info.data?.tools,
              can('contacts.export'),
          )
        : [];
    const mayAsk = options.data?.kinds.some((k) => k.kind === 'task');
    const waiting = rows.filter((r) => r.last_run?.waits_for_approval);
    const toggle = (r: Routine, active: boolean) =>
        change.mutate(
            { do: 'change', id: r.id, body: { active } },
            {
                onSuccess: () => toast.show(t('routines.saved'), 'success'),
                onError: (e) => toast.show(errorMessage(t, e), 'error'),
            },
        );
    return (
        <>
            <Stack.Screen options={{ title: t('routines.title') }} />
            <ScrollBody
                testID="routines"
                contentContainerStyle={{
                    paddingBottom: floating + spacing.lg,
                }}
                refreshing={list.isRefetching && !rows.some(hasWork)}
                onRefresh={() =>
                    void qc.invalidateQueries({
                        queryKey: routineKeys.all(ws.id),
                    })
                }
            >
                <OfflineBanner />
                {!options.data || !list.data ? (
                    failed ? (
                        <StateView
                            kind="error"
                            onRetry={() => {
                                void options.refetch();
                                void list.refetch();
                            }}
                        />
                    ) : (
                        <StateView kind="loading" />
                    )
                ) : (
                    <>
                        {waiting.map((r) => (
                            <WaitingCard
                                key={r.id}
                                testID={`routine-waiting-${r.id}`}
                                title={t('assistant.waiting.approval', {
                                    count: 1,
                                })}
                                body={nameOf(t, r)}
                                action={t('assistant.waiting.open.approval')}
                                onPress={() => {
                                    const run = r.last_run!;
                                    if (run.thread_id)
                                        router.push(
                                            `/assistant/${run.thread_id}` as never,
                                        );
                                    else setOpen({ view: 'run', id: run.id });
                                }}
                            />
                        ))}
                        {rows.length > 0 ? (
                            <View>
                                <BlockTitle
                                    title={t('routines.mine')}
                                    count={rows.length}
                                />
                                {rows.map((r, i) => (
                                    <Fragment key={r.id}>
                                        {i > 0 ? <Line /> : null}
                                        <JobRow
                                            routine={r}
                                            busy={
                                                change.isPending &&
                                                change.variables.do !== 'add' &&
                                                change.variables.id === r.id
                                            }
                                            onOpen={() =>
                                                setOpen({
                                                    view: 'routine',
                                                    id: r.id,
                                                })
                                            }
                                            onToggle={(on) => toggle(r, on)}
                                        />
                                    </Fragment>
                                ))}
                            </View>
                        ) : null}
                        {ready.length > 0 ? (
                            <View>
                                <BlockTitle title={t('routines.ready')} />
                                {ready.map((job, i) => (
                                    <Fragment key={job.key}>
                                        {i > 0 ? <Line /> : null}
                                        <ReadyRow
                                            job={job}
                                            onAdd={() =>
                                                setOpen({
                                                    view: 'edit',
                                                    kind: job.kind,
                                                    draft: job.draft,
                                                })
                                            }
                                        />
                                    </Fragment>
                                ))}
                            </View>
                        ) : null}
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t('routines.hint')}
                        </Text>
                    </>
                )}
            </ScrollBody>
            {mayAsk ? (
                <FloatingLayer onSize={(x) => setFloating(x.height)}>
                    <AskField
                        onAsk={(instructions) =>
                            setOpen({
                                view: 'edit',
                                kind: 'task',
                                draft: { instructions },
                            })
                        }
                    />
                </FloatingLayer>
            ) : null}
            {selected ? (
                <RoutineSheet
                    routine={selected}
                    onClose={() => setOpen(null)}
                    onEdit={() =>
                        setOpen({
                            view: 'edit',
                            kind: selected.kind,
                            routine: selected,
                        })
                    }
                    onRun={(id) => setOpen({ view: 'run', id })}
                />
            ) : open?.view === 'edit' && options.data ? (
                <RoutineEditor
                    kind={open.kind}
                    routine={open.routine}
                    draft={open.draft}
                    options={options.data satisfies Options}
                    onClose={() => setOpen(null)}
                />
            ) : open?.view === 'run' ? (
                <RunSheet
                    key={open.id}
                    id={open.id}
                    onClose={() => setOpen(null)}
                />
            ) : null}
        </>
    );
}

/** Between two rows, from where their words begin. */
function Line() {
    const { colors } = useTheme();
    return (
        <View
            style={{
                height: StyleSheet.hairlineWidth,
                marginLeft: 56,
                backgroundColor: colors.borderStrong,
            }}
        />
    );
}

/** What Ora should do again and again, in the member's words. */
function AskField({ onAsk }: { onAsk: (text: string) => void }) {
    const { t } = useI18n();
    const { colors, elevation, spacing } = useTheme();
    const [text, setText] = useState('');
    const ask = () => {
        onAsk(text.trim());
        setText('');
    };
    return (
        <View
            style={{
                width: '100%',
                maxWidth: READABLE_WIDTH,
                alignSelf: 'center',
                paddingHorizontal: spacing.lg,
                paddingBottom: spacing.sm,
            }}
        >
            <View
                style={[
                    elevation.medium,
                    {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        minHeight: 52,
                        paddingLeft: 14,
                        paddingRight: 6,
                        borderRadius: 26,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                    },
                ]}
            >
                <OraLive state="idle" size={20} />
                <TextInput
                    testID="routine-ask"
                    accessibilityLabel={t('routines.ask')}
                    placeholder={t('routines.ask')}
                    placeholderTextColor={colors.placeholder}
                    value={text}
                    onChangeText={setText}
                    maxLength={2000}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    returnKeyType="next"
                    onSubmitEditing={ask}
                    style={[
                        systemType.body,
                        {
                            flex: 1,
                            minWidth: 0,
                            minHeight: 44,
                            color: colors.text,
                        },
                    ]}
                />
                <RoundButton
                    testID="routine-add-task"
                    icon={Plus}
                    label={t('routines.add')}
                    onPress={ask}
                />
            </View>
        </View>
    );
}

const hasWork = (r: Routine) => inWork(r.last_run);

/** A routine: what can be done with it and how it went lately. */
function RoutineSheet({
    routine: r,
    onClose,
    onEdit,
    onRun,
}: {
    routine: Routine;
    onClose: () => void;
    onEdit: () => void;
    onRun: (id: string) => void;
}) {
    const { t, intl } = useI18n();
    const { zone } = useTimeZone();
    const toast = useToast();
    const confirm = useConfirm();
    const change = useChangeRoutine();
    const runs = useRuns(r.id);
    const when = (iso: string, at = zone) =>
        formatIn(iso, at, intl, { dateStyle: 'medium', timeStyle: 'short' });
    const act = (c: RoutineChange, done: string, close = false) =>
        change.mutate(c, {
            onSuccess: () => {
                toast.show(done, 'success');
                if (close) onClose();
            },
        });
    const remove = async () => {
        const sure = await confirm({
            title: t('routines.removeTitle'),
            name: nameOf(t, r),
            body: t('routines.removeBody'),
            confirmLabel: t('common.delete'),
            deletes: true,
        });
        if (sure) act({ do: 'remove', id: r.id }, t('routines.removed'), true);
    };
    const look = jobLook(t, r);
    return (
        <NativeSheet
            testID="routine-sheet"
            visible
            onClose={onClose}
            size="full"
            title={nameOf(t, r)}
            leading={<HueBox icon={look.icon} hue={look.hue} size={46} />}
            error={change.isError ? errorMessage(t, change.error) : null}
        >
            {r.stop_reason ? (
                <Notice
                    tone="warning"
                    title={t(`routines.stopReasons.${r.stop_reason}`)}
                />
            ) : null}
            {r.instructions ? <SheetText>{r.instructions}</SheetText> : null}
            <SheetText kind="note">
                {[
                    `${daysLabel(t, r.days, intl)}, ${r.time} (${r.timezone})`,
                    r.next_run_at
                        ? t('routines.next', {
                              when: when(r.next_run_at, r.timezone),
                          })
                        : '',
                ]
                    .filter(Boolean)
                    .join('\n')}
            </SheetText>
            <SheetSection>
                <SheetRow
                    testID="routine-run-now"
                    icon={Zap}
                    title={t('routines.runNow')}
                    disabled={change.isPending || inWork(runs.data?.[0])}
                    onPress={() =>
                        act({ do: 'run', id: r.id }, t('routines.started'))
                    }
                />
                <SheetRow
                    testID="routine-toggle"
                    icon={r.status === 'active' ? Pause : Play}
                    title={t(
                        r.status === 'active'
                            ? 'routines.pause'
                            : 'routines.start',
                    )}
                    disabled={change.isPending}
                    onPress={() =>
                        act(
                            {
                                do: 'change',
                                id: r.id,
                                body: { active: r.status !== 'active' },
                            },
                            t('routines.saved'),
                        )
                    }
                />
                <SheetRow
                    testID="routine-edit"
                    icon={Pencil}
                    title={t('routines.edit')}
                    onPress={onEdit}
                />
                <SheetRow
                    testID="routine-remove"
                    icon={Trash2}
                    destructive
                    title={t('common.delete')}
                    onPress={() => void remove()}
                />
            </SheetSection>
            <SheetSection title={t('routines.runs')}>
                {runs.data?.length ? (
                    runs.data.map((x) => (
                        <SheetRow
                            key={x.id}
                            testID={`run-${x.id}`}
                            icon={History}
                            title={when(x.due_at)}
                            subtitle={runText(t, x)}
                            chevron
                            onPress={() => onRun(x.id)}
                        />
                    ))
                ) : (
                    <SheetRow
                        icon={CalendarClock}
                        title={t(
                            runs.isPending
                                ? 'common.loading'
                                : runs.isError
                                  ? 'errors.generic'
                                  : 'routines.noRuns',
                        )}
                    />
                )}
            </SheetSection>
        </NativeSheet>
    );
}

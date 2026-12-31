import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import {
    CalendarClock,
    History,
    Pause,
    Pencil,
    Play,
    Trash2,
    Zap,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    BoxRow,
    BoxRows,
    GroupBox,
    NativeSheet,
    Notice,
    Pill,
    ScrollBody,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    useToast,
    type PillTone,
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

const TONES: Record<Routine['status'], PillTone> = {
    active: 'success',
    paused: 'neutral',
    stopped: 'danger',
};

type Open =
    | { view: 'routine'; id: string }
    | { view: 'edit'; kind: Kind; routine?: Routine }
    | { view: 'run'; id: string };

/**
 * What Ora does by itself for the member. Nothing is here until they add it;
 * `runId` opens the run a notification is about.
 */
export function RoutinesScreen({ runId }: { runId?: string }) {
    const { t, intl } = useI18n();
    const { ws } = useApi();
    const qc = useQueryClient();
    const options = useRoutineOptions();
    const list = useRoutines();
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
    const may = (options.data?.kinds ?? []).filter(
        ({ kind }) =>
            kind in ICONS &&
            (kind === 'task' || !rows.some((r) => r.kind === kind)),
    );
    return (
        <>
            <Stack.Screen options={{ title: t('routines.title') }} />
            <ScrollBody
                testID="routines"
                grouped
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
                        <GroupBox
                            title={t('routines.mine')}
                            footer={t('routines.hint')}
                            padded={false}
                        >
                            {rows.length === 0 ? (
                                <BoxRow title={t('routines.none')} />
                            ) : (
                                <BoxRows inset={16}>
                                    {rows.map((r) => (
                                        <BoxRow
                                            key={r.id}
                                            testID={`routine-${r.id}`}
                                            title={nameOf(t, r)}
                                            strong
                                            note={[
                                                `${daysLabel(t, r.days, intl)}, ${r.time} (${r.timezone})`,
                                                r.status === 'stopped' &&
                                                r.stop_reason
                                                    ? t(
                                                          `routines.stopReasons.${r.stop_reason}`,
                                                      )
                                                    : r.last_run
                                                      ? runText(t, r.last_run)
                                                      : t('routines.noRuns'),
                                            ].join('\n')}
                                            noteLines={4}
                                            trailing={
                                                <Pill
                                                    label={t(
                                                        `routines.status.${r.status}`,
                                                    )}
                                                    tone={TONES[r.status]}
                                                />
                                            }
                                            onPress={() =>
                                                setOpen({
                                                    view: 'routine',
                                                    id: r.id,
                                                })
                                            }
                                        />
                                    ))}
                                </BoxRows>
                            )}
                        </GroupBox>
                        {may.length > 0 ? (
                            <GroupBox title={t('routines.add')} padded={false}>
                                <BoxRows inset={16}>
                                    {may.map(({ kind }) => (
                                        <BoxRow
                                            key={kind}
                                            testID={`routine-add-${kind}`}
                                            title={t(`routines.kinds.${kind}`)}
                                            note={t(`routines.about.${kind}`)}
                                            noteLines={4}
                                            onPress={() =>
                                                setOpen({ view: 'edit', kind })
                                            }
                                        />
                                    ))}
                                </BoxRows>
                            </GroupBox>
                        ) : null}
                    </>
                )}
            </ScrollBody>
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

/** The kinds this version can show and add. */
const ICONS = { summary: true, suggestions: true, task: true };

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
    const remove = () =>
        Alert.alert(t('routines.removeTitle'), t('routines.removeBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
                text: t('common.delete'),
                style: 'destructive',
                onPress: () =>
                    act(
                        { do: 'remove', id: r.id },
                        t('routines.removed'),
                        true,
                    ),
            },
        ]);
    return (
        <NativeSheet
            testID="routine-sheet"
            visible
            onClose={onClose}
            size="full"
            title={nameOf(t, r)}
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
                    onPress={remove}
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

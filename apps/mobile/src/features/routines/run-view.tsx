import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import {
    NativeSheet,
    Notice,
    SheetButton,
    SheetInfo,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
} from '@/ui/kit';

import { useRun } from './api';
import {
    creditsUsed,
    figureLabel,
    nameOf,
    reasonLabel,
    runText,
    screenOf,
    type Run,
} from './logic';

/** One run: how it went, and the figures of a summary. */
export function RunSheet({ id, onClose }: { id: string; onClose: () => void }) {
    const { t } = useI18n();
    const run = useRun(id);
    const gone = run.error instanceof ApiError && run.error.status === 404;
    return (
        <NativeSheet
            testID="routine-run"
            visible
            onClose={onClose}
            size="full"
            title={run.data ? nameOf(t, run.data) : t('routines.title')}
        >
            {run.data ? (
                <RunBody run={run.data} onLeave={onClose} />
            ) : run.isError ? (
                <StateView
                    kind="error"
                    title={gone ? t('routines.gone') : undefined}
                    onRetry={gone ? undefined : () => void run.refetch()}
                />
            ) : (
                <StateView kind="loading" />
            )}
        </NativeSheet>
    );
}

export function RunBody({ run, onLeave }: { run: Run; onLeave: () => void }) {
    const { t, intl } = useI18n();
    const { zone } = useTimeZone();
    const router = useRouter();
    const when = (iso: string) =>
        formatIn(iso, zone, intl, { dateStyle: 'medium', timeStyle: 'short' });
    const go = (href: string) => {
        onLeave();
        router.push(href as never);
    };
    const s = run.summary;
    const bad = run.status === 'failed' || run.status === 'skipped';
    return (
        <View style={{ gap: 16 }}>
            {bad ? (
                <Notice tone="warning" title={runText(t, run)} />
            ) : (
                <SheetText testID="routine-run-status">
                    {runText(t, run)}
                </SheetText>
            )}
            <SheetText kind="note">
                {[when(run.due_at), creditsUsed(t, run.credits, intl)]
                    .filter(Boolean)
                    .join(' · ')}
            </SheetText>
            {s ? (
                <>
                    <SheetText kind="note">
                        {t('routines.summary.period', {
                            from: when(s.from),
                            to: when(s.to),
                        })}
                    </SheetText>
                    {s.comment ? (
                        <SheetSection
                            padded
                            title={t('routines.summary.comment')}
                        >
                            <SheetText testID="routine-comment">
                                {s.comment}
                            </SheetText>
                        </SheetSection>
                    ) : null}
                    <SheetSection>
                        {s.items.flatMap((x) => {
                            const label = figureLabel(t, x.key);
                            if (!label) return [];
                            const href = screenOf(x.link);
                            return [
                                <SheetRow
                                    key={x.key}
                                    testID={`figure-${x.key}`}
                                    title={`${label}: ${new Intl.NumberFormat(intl).format(x.count)}`}
                                    subtitle={
                                        x.conversations !== undefined
                                            ? t(
                                                  'routines.summary.conversations',
                                                  { count: x.conversations },
                                              )
                                            : x.since
                                              ? t('routines.summary.since', {
                                                    when: when(x.since),
                                                })
                                              : undefined
                                    }
                                    chevron={href !== null}
                                    onPress={href ? () => go(href) : undefined}
                                />,
                            ];
                        })}
                    </SheetSection>
                    {s.reasons.length > 0 ? (
                        <SheetSection title={t('routines.summary.reasons')}>
                            {s.reasons.map((r) => (
                                <SheetInfo
                                    key={r.reason}
                                    label={reasonLabel(t, r.reason)}
                                    value={String(r.count)}
                                />
                            ))}
                        </SheetSection>
                    ) : null}
                    {s.questions.length > 0 ? (
                        <SheetSection title={t('routines.summary.questions')}>
                            {s.questions.map((q, i) => (
                                <SheetRow
                                    key={i}
                                    title={q.question}
                                    subtitle={t(
                                        'routines.summary.conversations',
                                        { count: q.asked },
                                    )}
                                />
                            ))}
                        </SheetSection>
                    ) : null}
                </>
            ) : null}
            {run.thread_id ? (
                <SheetButton
                    testID="routine-chat"
                    label={t('routines.openChat')}
                    onPress={() => go(`/assistant/${run.thread_id}`)}
                />
            ) : null}
        </View>
    );
}

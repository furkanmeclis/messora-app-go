import { Check, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { errorMessage } from '@/api/error-message';
import { HueBox } from '@/features/assistant/parts';
import { TimeZoneSheet } from '@/features/settings/time-zone-sheet';
import { useI18n } from '@/i18n/i18n';
import {
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    useToast,
} from '@/ui/kit';

import { useChangeRoutine } from './api';
import { jobLook, type Draft } from './jobs';
import {
    creditsText,
    DAYS,
    parseTime,
    type Day,
    type Kind,
    type Options,
    type Routine,
} from './logic';

const WORKDAYS = DAYS.slice(0, 5);

/** Adds or changes a routine: what (of a task), days, time and time zone. */
export function RoutineEditor({
    kind,
    routine,
    draft,
    options,
    onClose,
}: {
    kind: Kind;
    routine?: Routine;
    /** A ready job's words and times, or what was asked for on the screen. */
    draft?: Draft;
    options: Options;
    onClose: () => void;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const change = useChangeRoutine();
    const [title, setTitle] = useState(routine?.title ?? draft?.title ?? '');
    const [instructions, setInstructions] = useState(
        routine?.instructions ?? draft?.instructions ?? '',
    );
    const [days, setDays] = useState<readonly Day[]>(
        routine?.days ??
            draft?.days ??
            (kind === 'suggestions' ? ['mon'] : WORKDAYS),
    );
    const [time, setTime] = useState(routine?.time ?? draft?.time ?? '08:30');
    const [zone, setZone] = useState(routine?.timezone ?? options.timezone);
    const [picking, setPicking] = useState(false);
    const at = parseTime(time);
    const task = kind === 'task';
    const ready = at && days.length > 0 && (!task || instructions.trim());

    const save = () => {
        if (!at || !ready) return;
        const body = {
            days: DAYS.filter((d) => days.includes(d)),
            time: at,
            timezone: zone,
            ...(task
                ? { title: title.trim(), instructions: instructions.trim() }
                : {}),
        };
        change.mutate(
            routine
                ? { do: 'change', id: routine.id, body }
                : { do: 'add', body: { kind, ...body } },
            {
                onSuccess: () => {
                    toast.show(t('routines.saved'), 'success');
                    onClose();
                },
            },
        );
    };
    const look = jobLook(t, routine ?? { kind, title });
    const cost = options.kinds.find((k) => k.kind === kind);
    return (
        <>
            <NativeSheet
                testID="routine-editor"
                visible={!picking}
                onClose={() => {
                    // Hidden while the time zone is chosen, not closed.
                    if (!picking) onClose();
                }}
                title={t(`routines.kinds.${kind}`)}
                leading={<HueBox icon={look.icon} hue={look.hue} size={46} />}
                size="full"
                error={change.isError ? errorMessage(t, change.error) : null}
                action={{
                    testID: 'routine-save',
                    icon: routine ? Check : Plus,
                    label: t(routine ? 'common.save' : 'routines.add'),
                    loading: change.isPending,
                    disabled: !ready,
                    onPress: save,
                }}
            >
                <SheetText kind="note">{t(`routines.about.${kind}`)}</SheetText>
                {task ? (
                    <>
                        <TextField
                            testID="routine-instructions"
                            label={t('routines.instructions')}
                            value={instructions}
                            onChangeText={setInstructions}
                            maxLength={2000}
                            multiline
                        />
                        <TextField
                            testID="routine-title"
                            label={t('routines.name')}
                            optional
                            value={title}
                            onChangeText={setTitle}
                            maxLength={120}
                        />
                    </>
                ) : null}
                <SheetSection title={t('routines.days')}>
                    {DAYS.map((d) => (
                        <SheetRow
                            key={d}
                            testID={`routine-day-${d}`}
                            title={t(`assistant.values.${d}`)}
                            choice="checkbox"
                            checked={days.includes(d)}
                            onPress={() =>
                                setDays((now) =>
                                    now.includes(d)
                                        ? now.filter((x) => x !== d)
                                        : [...now, d],
                                )
                            }
                        />
                    ))}
                </SheetSection>
                <TextField
                    testID="routine-time"
                    label={t('routines.time')}
                    hint={t('routines.timeHint')}
                    value={time}
                    onChangeText={setTime}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                />
                <SheetSection>
                    <SheetRow
                        testID="routine-zone"
                        title={t('routines.timezone')}
                        subtitle={zone}
                        chevron
                        onPress={() => setPicking(true)}
                    />
                </SheetSection>
                <SheetText kind="note" testID="routine-credits">
                    {creditsText(t, cost?.credits_per_run, days.length, intl)}
                </SheetText>
            </NativeSheet>
            <TimeZoneSheet
                visible={picking}
                value={zone}
                onClose={() => setPicking(false)}
                onPick={setZone}
            />
        </>
    );
}

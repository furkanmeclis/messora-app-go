import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useT } from '@/i18n/i18n';
import {
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
} from '@/ui/kit';

import { useSetFrequency } from './api';
import { FREQUENCIES, type Frequency } from './logic';

/**
 * How often the person is asked, saved at once. After "Never" one question
 * may be answered or skipped; that is the last one.
 */
export function FrequencyField({ value }: { value: Frequency }) {
    const t = useT();
    const set = useSetFrequency();
    const [why, setWhy] = useState(false);
    return (
        <View style={{ gap: 12 }}>
            <SheetSection title={t('feedback.frequency.label')}>
                {FREQUENCIES.map((f) => (
                    <SheetRow
                        key={f}
                        testID={`feedback-frequency-${f}`}
                        title={t(`feedback.frequency.${f}`)}
                        choice="radio"
                        checked={value === f}
                        disabled={set.isPending}
                        onPress={() =>
                            set.mutate(
                                { frequency: f },
                                { onSuccess: () => setWhy(f === 'never') },
                            )
                        }
                    />
                ))}
            </SheetSection>
            {set.isError ? (
                <SheetText kind="note">{errorMessage(t, set.error)}</SheetText>
            ) : null}
            {value === 'never' ? (
                <SheetText kind="note">
                    {t('feedback.frequency.neverSaved')}
                </SheetText>
            ) : null}
            {why ? <Why onDone={() => setWhy(false)} /> : null}
        </View>
    );
}

/** The one question after "Never", which may be skipped. */
export function Why({ onDone }: { onDone: () => void }) {
    const t = useT();
    const set = useSetFrequency();
    const [reason, setReason] = useState('');
    return (
        <View testID="feedback-why" style={{ gap: 12 }}>
            <TextField
                testID="feedback-reason"
                label={t('feedback.frequency.why')}
                value={reason}
                onChangeText={setReason}
                maxLength={2000}
                multiline
            />
            {set.isError ? (
                <SheetText kind="note">{errorMessage(t, set.error)}</SheetText>
            ) : null}
            <SheetButton
                testID="feedback-reason-send"
                label={t('feedback.panel.send')}
                loading={set.isPending}
                disabled={!reason.trim()}
                onPress={() =>
                    set.mutate(
                        { frequency: 'never', reason: reason.trim() },
                        { onSuccess: onDone },
                    )
                }
            />
            <SheetButton
                plain
                testID="feedback-reason-skip"
                label={t('feedback.frequency.skip')}
                onPress={onDone}
            />
        </View>
    );
}

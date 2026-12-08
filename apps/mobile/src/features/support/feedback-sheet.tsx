import {
    Angry,
    Frown,
    Laugh,
    Meh,
    Smile,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import {
    FieldFrame,
    NativeSheet,
    TextField,
    useFormErrors,
    useToast,
} from '@/ui/kit';

import { clientContext, useSendFeedback, type SupportAttachment } from './api';
import { AttachmentPicker } from './attachments';

const FACES: { value: number; icon: LucideIcon }[] = [
    { value: 1, icon: Angry },
    { value: 2, icon: Frown },
    { value: 3, icon: Meh },
    { value: 4, icon: Smile },
    { value: 5, icon: Laugh },
];

/** Quick feedback about Messora: a mood, a message, up to three files. */
function FeedbackForm({
    visible,
    onClose,
    fromRoute,
}: {
    visible: boolean;
    onClose: () => void;
    fromRoute: string;
}) {
    const t = useT();
    const { intl } = useI18n();
    const toast = useToast();
    const { ws } = useApi();
    const win = useWindowDimensions();
    const { colors } = useTheme();
    const errors = useFormErrors<'mood'>();
    const send = useSendFeedback();
    const [rating, setRating] = useState(0);
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<SupportAttachment[]>([]);

    const submit = () => {
        if (
            !errors.check({
                mood: rating === 0 && t('support.feedback.moodMissing'),
            })
        )
            return;
        send.mutate(
            {
                rating,
                ...(message.trim() ? { message: message.trim() } : {}),
                ...(files.length
                    ? { attachment_ids: files.map((f) => f.id) }
                    : {}),
                context: clientContext(ws, fromRoute, win, intl),
            },
            {
                onSuccess: () => {
                    toast.show(t('support.feedback.thanks'), 'success');
                    onClose();
                },
            },
        );
    };

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('support.feedback.title')}
            size="full"
            testID="feedback-sheet"
            subtitle={t('support.feedback.body')}
            error={
                send.isError
                    ? `${t('support.form.failed')}. ${errorMessage(t, send.error)}`
                    : null
            }
            action={{
                testID: 'feedback-send',
                label: t('common.send'),
                loading: send.isPending,
                onPress: submit,
            }}
        >
            <FieldFrame
                label={t('support.feedback.mood')}
                error={errors.errors.mood}
                errorTestID="feedback-mood-error"
            >
                <View
                    role="radiogroup"
                    accessibilityLabel={t('support.feedback.mood')}
                    style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                    }}
                >
                    {FACES.map((f) => {
                        const Icon = f.icon;
                        const on = rating === f.value;
                        return (
                            <Pressable
                                key={f.value}
                                testID={`feedback-${f.value}`}
                                role="radio"
                                accessibilityLabel={t(
                                    `support.feedback.moods.m${f.value}` as 'support.feedback.moods.m1',
                                )}
                                accessibilityState={{ checked: on }}
                                onPress={() => {
                                    errors.clear('mood');
                                    setRating(f.value);
                                }}
                                style={{
                                    width: 52,
                                    height: 52,
                                    borderRadius: 26,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: on
                                        ? colors.primarySoft
                                        : colors.sheetCard,
                                }}
                            >
                                <Icon
                                    size={26}
                                    color={
                                        on
                                            ? colors.onPrimarySoft
                                            : colors.textMuted
                                    }
                                />
                            </Pressable>
                        );
                    })}
                </View>
            </FieldFrame>
            <TextField
                testID="feedback-message"
                label={t('support.feedback.message')}
                value={message}
                onChangeText={setMessage}
                maxLength={5000}
                multiline
                optional
            />
            <AttachmentPicker value={files} onChange={setFiles} max={3} />
        </NativeSheet>
    );
}

/** Quick feedback; the form starts empty each time the sheet opens. */
export function FeedbackSheet(props: {
    visible: boolean;
    onClose: () => void;
    fromRoute: string;
}) {
    if (!props.visible) return null;
    return <FeedbackForm {...props} />;
}

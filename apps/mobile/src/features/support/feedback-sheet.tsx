import {
    Angry,
    Frown,
    Laugh,
    Meh,
    Smile,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import { NativeSheet, SheetButton, SheetField, useToast } from '@/ui/kit';

import { clientContext, useSendFeedback, type SupportAttachment } from './api';
import { AttachmentPicker } from './attachments';
import { ErrorNote, Muted } from './parts';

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
    const { colors, spacing } = useTheme();
    const send = useSendFeedback();
    const [rating, setRating] = useState(0);
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<SupportAttachment[]>([]);

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('support.feedback.title')}
            size="full"
        >
            <ScrollView
                testID="feedback-sheet"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    padding: spacing.lg,
                    gap: spacing.lg,
                }}
            >
                <Muted>{t('support.feedback.body')}</Muted>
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
                                onPress={() => setRating(f.value)}
                                style={{
                                    width: 52,
                                    height: 52,
                                    borderRadius: 26,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: on
                                        ? colors.primarySoft
                                        : colors.surfaceSunken,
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
                <SheetField
                    testID="feedback-message"
                    label={t('support.feedback.message')}
                    value={message}
                    onChangeText={setMessage}
                    maxLength={5000}
                    multiline
                    placeholder={t('common.optional')}
                />
                <AttachmentPicker value={files} onChange={setFiles} max={3} />
                {send.isError ? (
                    <ErrorNote
                        title={t('support.form.failed')}
                        body={errorMessage(t, send.error)}
                    />
                ) : null}
                <SheetButton
                    testID="feedback-send"
                    label={t('support.feedback.send')}
                    disabled={rating === 0}
                    loading={send.isPending}
                    onPress={() =>
                        send.mutate(
                            {
                                rating,
                                ...(message.trim()
                                    ? { message: message.trim() }
                                    : {}),
                                ...(files.length
                                    ? { attachment_ids: files.map((f) => f.id) }
                                    : {}),
                                context: clientContext(
                                    ws,
                                    fromRoute,
                                    win,
                                    intl,
                                ),
                            },
                            {
                                onSuccess: () => {
                                    toast.show(
                                        t('support.feedback.thanks'),
                                        'success',
                                    );
                                    onClose();
                                },
                            },
                        )
                    }
                />
            </ScrollView>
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

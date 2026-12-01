import { Stack } from 'expo-router';
import { useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import {
    FilterChip,
    GroupBox,
    HeaderTextButton,
    MAX_FONT_SCALE,
    READABLE_WIDTH,
    Segmented,
    SheetField,
    StateView,
    systemType,
    useBottomSpace,
} from '@/ui/kit';

import {
    clientContext,
    newTicketBody,
    supportUserAgent,
    useCreateTicket,
    useSupportOptions,
    type SupportAttachment,
    type TicketDetail,
} from './api';
import { AttachmentPicker } from './attachments';
import { MarkdownEditor } from './markdown-editor';
import { ErrorNote, Muted } from './parts';

type Priority = 'low' | 'normal' | 'high';

/**
 * A new support ticket: category, priority, subject, a Markdown
 * description, screenshots, and what the app sends along (shown first).
 * Send sits in the native header; mistakes show under their fields.
 */
export function NewTicketForm({
    fromRoute,
    onCreated,
}: {
    /** The screen the person came from, sent as the ticket's page. */
    fromRoute: string;
    onCreated: (t: TicketDetail) => void;
}) {
    const t = useT();
    const { intl, locale } = useI18n();
    const { ws } = useApi();
    const win = useWindowDimensions();
    const { colors, spacing } = useTheme();
    const bottom = useBottomSpace();
    const options = useSupportOptions();
    const create = useCreateTicket();
    const [category, setCategory] = useState<string | undefined>();
    const [priority, setPriority] = useState<Priority>('normal');
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');
    const [files, setFiles] = useState<SupportAttachment[]>([]);
    const [tried, setTried] = useState(false);

    const o = options.data;
    const context = clientContext(ws, fromRoute, win, intl || locale);
    const errors = {
        category: !category ? t('support.form.categoryRequired') : undefined,
        subject:
            subject.trim().length < 3
                ? t('support.form.subjectShort')
                : undefined,
        description: !description.trim()
            ? t('support.form.descriptionRequired')
            : undefined,
    };
    const valid = !errors.category && !errors.subject && !errors.description;
    const submit = () => {
        setTried(true);
        if (!valid || !category) return;
        create.mutate(
            newTicketBody({
                category,
                subject,
                description,
                priority,
                attachmentIds: files.map((f) => f.id),
                context,
            }),
            { onSuccess: onCreated },
        );
    };

    const header = (
        <Stack.Screen
            options={{
                title: t('support.newTicket'),
                headerRight: o
                    ? () => (
                          <HeaderTextButton
                              testID="ticket-send"
                              label={t('common.send')}
                              prominent
                              loading={create.isPending}
                              onPress={submit}
                          />
                      )
                    : undefined,
            }}
        />
    );
    if (options.isPending)
        return (
            <>
                {header}
                <StateView kind="loading" />
            </>
        );
    if (options.isError || !o)
        return (
            <>
                {header}
                <StateView
                    kind="error"
                    body={errorMessage(t, options.error)}
                    onRetry={() => void options.refetch()}
                />
            </>
        );

    return (
        <KeyboardAwareScrollView
            testID="new-ticket"
            bottomOffset={spacing.xl}
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="automatic"
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={{
                padding: spacing.lg,
                paddingBottom: bottom,
                gap: spacing.lg,
                width: '100%',
                maxWidth: READABLE_WIDTH,
                alignSelf: 'center',
            }}
        >
            {header}
            <GroupBox title={t('support.form.category')}>
                <View
                    role="radiogroup"
                    accessibilityLabel={t('support.form.category')}
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    {o.categories.map((c) => (
                        <FilterChip
                            key={c.key}
                            testID={`ticket-category-${c.key}`}
                            label={c.label}
                            selected={category === c.key}
                            onPress={() => setCategory(c.key)}
                        />
                    ))}
                </View>
                {tried && errors.category ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.danger, marginTop: spacing.sm },
                        ]}
                    >
                        {errors.category}
                    </Text>
                ) : null}
            </GroupBox>
            {o.priorities.length > 1 ? (
                <GroupBox title={t('support.form.priority')}>
                    <Segmented<Priority>
                        testID="ticket-priority"
                        label={t('support.form.priority')}
                        value={priority}
                        onChange={setPriority}
                        options={o.priorities.map((p) => ({
                            value: p,
                            label: t(`support.priority.${p}`),
                        }))}
                    />
                </GroupBox>
            ) : null}
            <GroupBox>
                <View style={{ gap: spacing.lg }}>
                    <SheetField
                        testID="ticket-subject"
                        label={t('support.form.subject')}
                        value={subject}
                        onChangeText={setSubject}
                        maxLength={200}
                        returnKeyType="next"
                        error={tried ? errors.subject : undefined}
                    />
                    <MarkdownEditor
                        testID="ticket-description"
                        label={t('support.form.description')}
                        value={description}
                        onChange={setDescription}
                        placeholder={t('support.form.descriptionPlaceholder')}
                        maxLength={20000}
                        minHeight={180}
                        error={tried ? errors.description : undefined}
                    />
                </View>
            </GroupBox>
            <GroupBox>
                <AttachmentPicker value={files} onChange={setFiles} />
            </GroupBox>
            <GroupBox
                title={t('support.form.context')}
                footer={t('support.form.contextBody')}
                testID="ticket-context"
            >
                <View style={{ gap: spacing.xxs }}>
                    {[
                        [t('support.context.screen'), context.page_url],
                        [t('support.context.app'), supportUserAgent()],
                        [t('support.context.window'), context.viewport],
                        [t('support.context.timezone'), context.timezone],
                    ].map(([k, v]) => (
                        <Muted key={k}>
                            {k}: {v}
                        </Muted>
                    ))}
                </View>
            </GroupBox>
            {create.isError ? (
                <ErrorNote
                    title={t('support.form.failed')}
                    body={errorMessage(t, create.error)}
                />
            ) : null}
        </KeyboardAwareScrollView>
    );
}

import { Stack } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import {
    ErrorNotice,
    FieldFrame,
    FilterChip,
    GroupBox,
    HeaderTextButton,
    ScrollBody,
    Segmented,
    TextField,
    StateView,
    useFormErrors,
} from '@/ui/kit';
import { MarkdownEditor } from '@/ui/markdown';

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
import { Muted } from './parts';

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
    const { spacing } = useTheme();
    const options = useSupportOptions();
    const create = useCreateTicket();
    const [category, setCategory] = useState<string | undefined>();
    const [priority, setPriority] = useState<Priority>('normal');
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');
    const [files, setFiles] = useState<SupportAttachment[]>([]);

    const o = options.data;
    const context = clientContext(ws, fromRoute, win, intl || locale);
    const errors = useFormErrors<'category' | 'subject' | 'description'>();
    const submit = () => {
        const ok = errors.check({
            category: !category && t('support.form.categoryRequired'),
            subject:
                subject.trim().length < 3 && t('support.form.subjectShort'),
            description:
                !description.trim() && t('support.form.descriptionRequired'),
        });
        if (!ok || !category) return;
        create.mutate(
            newTicketBody({
                category,
                subject,
                description,
                priority,
                attachmentIds: files.map((f) => f.id),
                context,
            }),
            {
                onSuccess: onCreated,
                onError: (err) =>
                    errors.fromApi(err, ['category', 'subject', 'description']),
            },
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
        <ScrollBody testID="new-ticket" keyboard>
            {header}
            <GroupBox>
                <FieldFrame
                    label={t('support.form.category')}
                    errorTestID="ticket-category-error"
                    {...errors.field('category')}
                >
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
                                onPress={() => {
                                    errors.clear('category');
                                    setCategory(c.key);
                                }}
                            />
                        ))}
                    </View>
                </FieldFrame>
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
                    <TextField
                        testID="ticket-subject"
                        label={t('support.form.subject')}
                        value={subject}
                        onChangeText={setSubject}
                        maxLength={200}
                        returnKeyType="next"
                        {...errors.field('subject')}
                    />
                    <MarkdownEditor
                        testID="ticket-description"
                        label={t('support.form.description')}
                        value={description}
                        onChange={setDescription}
                        placeholder={t('support.form.descriptionPlaceholder')}
                        maxLength={20000}
                        minHeight={180}
                        {...errors.field('description')}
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
                <ErrorNotice
                    title={t('support.form.failed')}
                    body={errorMessage(t, create.error)}
                />
            ) : null}
        </ScrollBody>
    );
}

import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import {
    Banner,
    Button,
    Chip,
    ChipRow,
    ErrorState,
    LoadingState,
    SegmentedControl,
    Text,
    TextField,
} from '@/ui';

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

type Priority = 'low' | 'normal' | 'high';

/**
 * A new support ticket: category, priority, subject, a Markdown
 * description, screenshots, and what the app sends along (shown first).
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
    const [tried, setTried] = useState(false);

    if (options.isPending) return <LoadingState />;
    if (options.isError || !options.data)
        return (
            <ErrorState
                body={errorMessage(t, options.error)}
                onRetry={() => void options.refetch()}
            />
        );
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

    return (
        <View
            testID="new-ticket"
            style={{ padding: spacing.lg, gap: spacing.lg }}
        >
            <View style={{ gap: spacing.xs }}>
                <Text variant="label">{t('support.form.category')}</Text>
                <ChipRow>
                    {o.categories.map((c) => (
                        <Chip
                            key={c.key}
                            testID={`ticket-category-${c.key}`}
                            label={c.label}
                            selected={category === c.key}
                            onPress={() => setCategory(c.key)}
                        />
                    ))}
                </ChipRow>
                {tried && errors.category ? (
                    <Text variant="caption" color="danger">
                        {errors.category}
                    </Text>
                ) : null}
            </View>
            {o.priorities.length > 1 ? (
                <SegmentedControl<Priority>
                    label={t('support.form.priority')}
                    value={priority}
                    onChange={setPriority}
                    options={o.priorities.map((p) => ({
                        value: p,
                        label: t(`support.priority.${p}`),
                    }))}
                />
            ) : null}
            <TextField
                testID="ticket-subject"
                label={t('support.form.subject')}
                value={subject}
                onChangeText={setSubject}
                maxLength={200}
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
            <AttachmentPicker value={files} onChange={setFiles} />
            <View style={{ gap: spacing.xxs }} testID="ticket-context">
                <Text variant="label">{t('support.form.context')}</Text>
                <Text variant="caption" color="textMuted">
                    {t('support.form.contextBody')}
                </Text>
                {[
                    [t('support.context.screen'), context.page_url],
                    [t('support.context.app'), supportUserAgent()],
                    [t('support.context.window'), context.viewport],
                    [t('support.context.timezone'), context.timezone],
                ].map(([k, v]) => (
                    <Text
                        key={k}
                        variant="caption"
                        color="textMuted"
                        selectable
                    >
                        {k}: {v}
                    </Text>
                ))}
            </View>
            {create.isError ? (
                <Banner
                    tone="danger"
                    title={t('support.form.failed')}
                    body={errorMessage(t, create.error)}
                />
            ) : null}
            <Button
                testID="ticket-send"
                label={t('support.form.send')}
                icon={Send}
                onPress={submit}
                loading={create.isPending}
                block
            />
        </View>
    );
}

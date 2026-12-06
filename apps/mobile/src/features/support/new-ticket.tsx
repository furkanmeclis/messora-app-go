import { Stack } from 'expo-router';
import {
    Bug,
    CircleHelp,
    Info,
    Lightbulb,
    MessageCircle,
    ReceiptText,
    Send,
    ShieldCheck,
    UserRound,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import {
    BoxRow,
    BoxRows,
    ErrorNotice,
    FieldFrame,
    FilterChip,
    GroupBox,
    HeaderTextButton,
    ScrollBody,
    SheetButton,
    SheetIcon,
    SheetRow,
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
import { AttachmentRows } from './attachments';
import { Muted } from './parts';

/** Icons of the usual categories; the platform may add others. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
    question: CircleHelp,
    bug: Bug,
    feature: Lightbulb,
    billing: ReceiptText,
    account: UserRound,
    general: MessageCircle,
    kvkk: ShieldCheck,
};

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
        <ScrollBody testID="new-ticket" keyboard grouped>
            {header}
            <FieldFrame
                label={t('support.form.categoryAsk')}
                errorTestID="ticket-category-error"
                {...errors.field('category')}
            >
                <GroupBox padded={false}>
                    <BoxRows>
                        {o.categories.map((c) => (
                            <SheetRow
                                key={c.key}
                                testID={`ticket-category-${c.key}`}
                                icon={CATEGORY_ICONS[c.key] ?? CircleHelp}
                                title={c.label}
                                choice="radio"
                                checked={category === c.key}
                                onPress={() => {
                                    errors.clear('category');
                                    setCategory(c.key);
                                }}
                            />
                        ))}
                    </BoxRows>
                </GroupBox>
            </FieldFrame>
            {o.priorities.length > 1 ? (
                <FieldFrame label={t('support.form.priorityAsk')}>
                    <View
                        role="radiogroup"
                        accessibilityLabel={t('support.form.priorityAsk')}
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        {o.priorities.map((p) => (
                            <FilterChip
                                key={p}
                                testID={`ticket-priority-${p}`}
                                label={t(`support.priority.${p}`)}
                                selected={priority === p}
                                onPress={() => setPriority(p)}
                            />
                        ))}
                    </View>
                </FieldFrame>
            ) : null}
            <TextField
                testID="ticket-subject"
                label={t('support.form.subject')}
                placeholder={t('support.form.subjectExample')}
                value={subject}
                onChangeText={setSubject}
                maxLength={200}
                returnKeyType="next"
                {...errors.field('subject')}
            />
            <MarkdownEditor
                testID="ticket-description"
                label={t('support.form.descriptionAsk')}
                value={description}
                onChange={setDescription}
                placeholder={t('support.form.descriptionPlaceholder')}
                maxLength={20000}
                minHeight={180}
                {...errors.field('description')}
            />
            <FieldFrame
                label={t('support.attach.title')}
                optional
                hint={t('support.attach.hint')}
            >
                <GroupBox padded={false}>
                    <AttachmentRows value={files} onChange={setFiles} />
                </GroupBox>
            </FieldFrame>
            <GroupBox padded={false} testID="ticket-context">
                <BoxRow
                    testID="ticket-context-toggle"
                    title={t('support.form.context')}
                    note={t('support.form.contextBody')}
                    noteLines={0}
                    leading={<SheetIcon icon={Info} tone="neutral" />}
                />
                {[
                    [t('support.context.screen'), context.page_url],
                    [t('support.context.app'), supportUserAgent()],
                    [t('support.context.window'), context.viewport],
                    [t('support.context.timezone'), context.timezone],
                ].map(([k, v]) => (
                    <View
                        key={k}
                        style={{
                            paddingLeft: 62,
                            paddingRight: spacing.lg,
                            paddingBottom: spacing.xs,
                        }}
                    >
                        <Muted>
                            {k}: {v}
                        </Muted>
                    </View>
                ))}
            </GroupBox>
            {create.isError ? (
                <ErrorNotice
                    title={t('support.form.failed')}
                    body={errorMessage(t, create.error)}
                />
            ) : null}
            <SheetButton
                testID="ticket-send-bottom"
                label={t('support.form.send')}
                icon={Send}
                loading={create.isPending}
                onPress={submit}
            />
        </ScrollBody>
    );
}

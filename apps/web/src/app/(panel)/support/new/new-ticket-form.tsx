'use client';

import { useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Info, Send } from 'lucide-react';
import { RichTextEditor } from '@/components/editor';
import { notify } from '@/components/notify';
import {
    AttachmentPicker,
    type Pending,
} from '@/components/support/attachments';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useUnsaved } from '@/components/unsaved-guard';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    browserOS,
    readClientContext,
    referringPage,
    type ClientContext,
    type SupportPriority,
} from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { createTicketAction } from '../actions';

const noSubscribe = () => () => {};

/** The details sent with a ticket, shown before sending. */
export function ContextPreview({
    context,
    appVersion,
    workspace,
    user,
}: {
    context: ClientContext | null;
    appVersion: string;
    workspace: string;
    user: string;
}) {
    const t = useT();
    const ua = useSyncExternalStore(
        noSubscribe,
        () => navigator.userAgent,
        () => '',
    );
    const { browser, os } = browserOS(ua);
    const rows: [MessageKey, string | undefined][] = [
        ['support.context.page_url', context?.page_url],
        ['support.context.browser', browser],
        ['support.context.os', os],
        ['support.context.app_version', appVersion],
        ['support.context.workspace', workspace],
        ['support.context.user', user],
        ['support.context.viewport', context?.viewport],
        ['support.context.timezone', context?.timezone],
    ];
    return (
        <section
            className="grid gap-2 rounded-xl border bg-muted/30 p-4"
            data-testid="support-context"
        >
            <div className="flex items-center gap-2 text-sm font-medium">
                <Info className="size-4 text-primary" />
                {t('support.form.context')}
            </div>
            <p className="text-xs text-muted-foreground">
                {t('support.form.contextHint')}
            </p>
            <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
                {rows
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                        <div key={k} className="contents">
                            <dt className="text-muted-foreground">{t(k)}</dt>
                            <dd className="truncate font-mono">{v}</dd>
                        </div>
                    ))}
            </dl>
        </section>
    );
}

export function NewTicketForm({
    options,
    workspace,
    user,
}: {
    options: Schemas['SupportOptions'];
    workspace: string;
    user: string;
}) {
    const t = useT();
    const router = useRouter();
    const params = useSearchParams();
    const [category, setCategory] = useState(
        params.get('category') ?? options.categories[0]?.key ?? '',
    );
    const [priority, setPriority] = useState<SupportPriority>('normal');
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');
    const [files, setFiles] = useState<Pending[]>([]);
    const paste = useRef<((files: File[]) => void) | null>(null);
    const from = params.get('from');
    // Read from the browser once it renders there (a JSON snapshot keeps
    // the value stable between renders).
    const snapshot = useSyncExternalStore(
        noSubscribe,
        () =>
            JSON.stringify(
                readClientContext(
                    window,
                    referringPage(from, window.location.origin) || undefined,
                ),
            ),
        () => '',
    );
    const context: ClientContext | null = snapshot
        ? JSON.parse(snapshot)
        : null;
    const [pending, start] = useTransition();
    useUnsaved(!!(subject.trim() || description.trim() || files.length));

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        start(async () => {
            const r = await createTicketAction({
                category,
                priority,
                subject: subject.trim(),
                description: description.trim(),
                context: context ?? undefined,
                attachment_ids: files.map((f) => f.id),
            });
            if (notify(r)) router.push(`/support/${r.data.id}`);
        });
    };

    return (
        <form
            onSubmit={submit}
            className="grid max-w-3xl gap-5"
            data-testid="support-new-form"
        >
            <div className="grid items-start gap-4 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                    <Label htmlFor="support-category">
                        {t('support.form.category')}
                    </Label>
                    <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger
                            id="support-category"
                            data-testid="support-category"
                            className="w-full data-[size=default]:h-10"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {options.categories.map((c) => (
                                <SelectItem key={c.key} value={c.key}>
                                    {c.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid content-start gap-2">
                    <Label>{t('support.form.priority')}</Label>
                    <Segmented
                        fill
                        aria-label={t('support.form.priority')}
                        value={priority}
                        onValueChange={setPriority}
                        options={options.priorities.map((p) => ({
                            value: p,
                            label: t(`support.priority.${p}`),
                        }))}
                    />
                </div>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="support-subject">
                    {t('support.form.subject')}
                </Label>
                <Input
                    id="support-subject"
                    name="subject"
                    required
                    minLength={3}
                    maxLength={200}
                    value={subject}
                    placeholder={t('support.form.subjectPlaceholder')}
                    onChange={(e) => setSubject(e.target.value)}
                />
            </div>
            <div className="grid gap-2">
                <Label id="support-description-label">
                    {t('support.form.description')}
                </Label>
                <RichTextEditor
                    id="support-description"
                    testId="support-description-input"
                    ariaLabelledBy="support-description-label"
                    value={description}
                    onChange={setDescription}
                    placeholder={t('support.form.descriptionPlaceholder')}
                    minHeight={200}
                    maxLength={20000}
                    onPasteFiles={(f) => paste.current?.(f)}
                />
            </div>
            <div className="grid gap-2">
                <Label>{t('support.form.attachments')}</Label>
                <AttachmentPicker
                    uploadUrl="/bff/support-upload"
                    limits={options.attachments}
                    value={files}
                    onChange={setFiles}
                    pasteRef={paste}
                />
            </div>
            <ContextPreview
                context={context}
                appVersion={options.app_version}
                workspace={workspace}
                user={user}
            />
            <div>
                <Button
                    type="submit"
                    disabled={
                        pending ||
                        subject.trim().length < 3 ||
                        description.trim() === ''
                    }
                    data-testid="support-submit"
                >
                    {pending ? <Spinner /> : <Send />}
                    {pending
                        ? t('support.form.sending')
                        : t('support.form.submit')}
                </Button>
            </div>
        </form>
    );
}

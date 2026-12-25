'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Building2,
    GitMerge,
    KeyRound,
    LifeBuoy,
    Lock,
    Mail,
    MessagesSquare,
    Reply,
    Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import {
    AttachmentPicker,
    type Pending,
} from '@/components/support/attachments';
import { RichTextEditor } from '@/components/editor';
import { Thread } from '@/components/support/thread';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    PRIORITIES,
    STATUSES,
    type SupportStatus,
    adminStatus,
    statusVariant,
} from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    mergeTicketAction,
    replyAdminTicketAction,
    ticketSupportAccessAction,
    updateTicketAction,
} from '../../../support-actions';
import { AdminDetailPage, FactsCard } from '../../detail-page';
import { categoryLabelOf, SlaState } from '../inbox-client';

type Detail = Schemas['PlatformSupportTicketDetail'];

export function AdminTicket({
    ticket,
    title,
    description,
    settings,
    admins,
    canned,
    siblings,
}: {
    ticket: Detail;
    title: string;
    description: string;
    settings: Schemas['SupportSettings'];
    admins: Schemas['SupportPerson'][];
    canned: Schemas['CannedResponse'][];
    siblings: Schemas['PlatformSupportTicket'][];
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const [pending, start] = useTransition();
    const label = categoryLabelOf(settings.categories, locale);
    const change = (body: Schemas['PlatformSupportTicketPatch']) =>
        start(async () => {
            if (notify(await updateTicketAction(ticket.id, body)))
                router.refresh();
        });
    const none = '_';
    const company = ticket.tenant ?? ticket.linked_tenant;
    const contextKeys = Object.keys(ticket.context).filter(
        (k) => k !== 'user_agent' && !k.endsWith('_id'),
    );
    return (
        <AdminDetailPage
            back={{ href: '/tickets', label: t('support.admin.ticket.back') }}
            icon={<LifeBuoy />}
            title={title}
            description={description}
            status={
                <Badge variant={statusVariant(ticket.status)}>
                    {adminStatus(t, ticket.status)}
                </Badge>
            }
            actions={
                company && (
                    <Button asChild variant="outline">
                        <Link
                            href={`/tenants/${company.id}`}
                            data-testid="ticket-company"
                        >
                            <Building2 />
                            {t('support.admin.ticket.openCompany')}
                        </Link>
                    </Button>
                )
            }
            facts={
                <>
                    <FactsCard
                        title={t('support.admin.ticket.sections.handling')}
                        data-testid="ticket-handling"
                    >
                        <Field label={t('support.admin.ticket.status')}>
                            <Select
                                value={ticket.status}
                                disabled={pending || !!ticket.merged_into}
                                onValueChange={(v) =>
                                    change({ status: v as SupportStatus })
                                }
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-full"
                                    data-testid="ticket-status"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {STATUSES.map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {adminStatus(t, s)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {t('support.admin.ticket.statusMail')}
                            </p>
                        </Field>
                        <Field label={t('support.admin.ticket.priority')}>
                            <Select
                                value={ticket.priority}
                                disabled={pending}
                                onValueChange={(v) =>
                                    change({
                                        priority: v as Detail['priority'],
                                    })
                                }
                            >
                                <SelectTrigger size="sm" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PRIORITIES.map((p) => (
                                        <SelectItem key={p} value={p}>
                                            {t(`support.priority.${p}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label={t('support.admin.ticket.category')}>
                            <Select
                                value={ticket.category}
                                disabled={pending}
                                onValueChange={(v) => change({ category: v })}
                            >
                                <SelectTrigger size="sm" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {settings.categories.map((c) => (
                                        <SelectItem key={c.key} value={c.key}>
                                            {label(c.key)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label={t('support.admin.ticket.assignee')}>
                            <Select
                                value={ticket.assignee?.id ?? none}
                                disabled={pending}
                                onValueChange={(v) =>
                                    change(
                                        v === none
                                            ? { unassign: true }
                                            : { assignee_id: v },
                                    )
                                }
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-full"
                                    data-testid="ticket-assignee"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={none}>
                                        {t('support.admin.ticket.unassigned')}
                                    </SelectItem>
                                    {admins.map((a) => (
                                        <SelectItem key={a.id} value={a.id}>
                                            {a.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                    </FactsCard>
                    <FactsCard
                        title={t('support.admin.ticket.sections.customer')}
                        data-testid="ticket-customer"
                    >
                        {company ? (
                            <div className="min-w-0">
                                <div className="text-xs text-muted-foreground">
                                    {ticket.tenant
                                        ? t('support.admin.ticket.company')
                                        : t(
                                              'support.admin.email.linkedCompany',
                                          )}
                                </div>
                                <div className="truncate font-medium">
                                    {company.name}
                                </div>
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                {t('support.admin.email.noCompany')}
                            </p>
                        )}
                        {ticket.requester && (
                            <div data-testid="ticket-requester">
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    {t('support.admin.email.requester')}
                                    <Badge variant="secondary">
                                        <Mail />
                                        {t('support.admin.email.badge')}
                                    </Badge>
                                </div>
                                <div>{ticket.requester.name || '—'}</div>
                                <div className="text-xs break-all text-muted-foreground">
                                    {ticket.requester.email}
                                    {ticket.requester.user_id &&
                                        ` · ${t('support.admin.email.linked')}`}
                                </div>
                                {ticket.inbound_address && (
                                    <div className="text-xs text-muted-foreground">
                                        {t('support.admin.email.address')}:{' '}
                                        <span className="font-mono">
                                            {ticket.inbound_address}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}
                        <div hidden={!!ticket.requester}>
                            <div className="text-xs text-muted-foreground">
                                {t('support.admin.ticket.creator')}
                            </div>
                            <div>{ticket.created_by?.name ?? '—'}</div>
                            <div className="text-xs text-muted-foreground">
                                {ticket.created_by?.email}
                            </div>
                            {ticket.creator_locale && (
                                <div className="text-xs text-muted-foreground">
                                    {t('support.admin.ticket.locale', {
                                        locale: ticket.creator_locale,
                                    })}
                                </div>
                            )}
                        </div>
                    </FactsCard>
                    <FactsCard
                        title={t('support.admin.ticket.sections.sla')}
                        data-testid="ticket-sla"
                    >
                        <div className="grid gap-1">
                            <SlaState
                                s={ticket.sla.first_response}
                                label={t('support.admin.sla.firstResponse')}
                            />
                            <SlaState
                                s={ticket.sla.resolution}
                                label={t('support.admin.sla.resolution')}
                            />
                        </div>
                    </FactsCard>
                    {ticket.rating && (
                        <FactsCard
                            title={t('support.admin.ticket.sections.rating')}
                            data-testid="ticket-rating"
                        >
                            <div>
                                {t('support.events.rated', {
                                    rating: ticket.rating,
                                })}
                                {ticket.rating_comment && (
                                    <p className="text-muted-foreground">
                                        “{ticket.rating_comment}”
                                    </p>
                                )}
                            </div>
                        </FactsCard>
                    )}
                    <FactsCard
                        title={t('support.admin.ticket.context')}
                        data-testid="ticket-context"
                    >
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                            {contextKeys.map((k) => (
                                <div key={k} className="contents">
                                    <dt className="text-muted-foreground">
                                        {t(
                                            `support.context.${k}` as MessageKey,
                                        ).startsWith('support.')
                                            ? k
                                            : t(
                                                  `support.context.${k}` as MessageKey,
                                              )}
                                    </dt>
                                    <dd className="font-mono break-all">
                                        {ticket.context[k]}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </FactsCard>
                    {company && <Access ticket={ticket} />}
                    {!ticket.merged_into && siblings.length > 0 && (
                        <Merge ticket={ticket} siblings={siblings} />
                    )}
                </>
            }
        >
            <div className="grid gap-6">
                <Part
                    icon={<MessagesSquare />}
                    title={t('support.admin.ticket.sections.conversation')}
                    testId="ticket-conversation"
                >
                    <Thread
                        ticket={ticket}
                        messages={ticket.messages}
                        attachments={ticket.attachments}
                        attachmentHref={(id) =>
                            `/bff/support/attachments/${id}`
                        }
                        categoryLabel={label}
                        side="support"
                        requesterName={
                            ticket.requester
                                ? ticket.requester.name ||
                                  ticket.requester.email
                                : undefined
                        }
                        emailHtmlHref={(id) =>
                            `/bff/support/messages/${id}/html`
                        }
                    />
                </Part>
                {!ticket.merged_into && (
                    <Composer
                        ticket={ticket}
                        canned={canned}
                        limits={settings.attachments}
                    />
                )}
            </div>
        </AdminDetailPage>
    );
}

/** A titled part of the ticket: the conversation, the answer. */
function Part({
    icon,
    title,
    className,
    testId,
    children,
}: {
    icon: React.ReactNode;
    title: string;
    className?: string;
    testId: string;
    children: React.ReactNode;
}) {
    return (
        <section
            className={cn(
                'overflow-hidden rounded-2xl border bg-card shadow-xs',
                className,
            )}
            data-testid={testId}
        >
            <h2 className="flex items-center gap-2 border-b px-4 py-3 font-semibold [&_svg]:size-4 [&_svg]:text-muted-foreground">
                {icon}
                {title}
            </h2>
            <div className="grid gap-3 p-4">{children}</div>
        </section>
    );
}

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="grid gap-1">
            <Label className="text-xs text-muted-foreground">{label}</Label>
            {children}
        </div>
    );
}

/** The reply / internal note composer with canned responses. */
function Composer({
    ticket,
    canned,
    limits,
}: {
    ticket: Detail;
    canned: Schemas['CannedResponse'][];
    limits: Schemas['SupportAttachmentLimits'];
}) {
    const t = useT();
    const router = useRouter();
    const [mode, setMode] = useState<'reply' | 'note'>('reply');
    const [body, setBody] = useState('');
    const paste = useRef<((files: File[]) => void) | null>(null);
    const [after, setAfter] = useState<SupportStatus>('pending');
    const [files, setFiles] = useState<Pending[]>([]);
    const [pending, start] = useTransition();
    const fitting = canned.filter(
        (c) =>
            c.locale === 'any' ||
            !ticket.creator_locale ||
            c.locale === ticket.creator_locale.slice(0, 2),
    );
    const send = () =>
        start(async () => {
            const r = await replyAdminTicketAction(ticket.id, {
                body: body.trim(),
                internal: mode === 'note',
                status: mode === 'reply' ? after : undefined,
                attachment_ids: files.map((f) => f.id),
            });
            if (notify(r)) {
                setBody('');
                setFiles([]);
                router.refresh();
            }
        });
    return (
        <Part
            icon={mode === 'note' ? <Lock /> : <Reply />}
            title={t('support.admin.ticket.sections.answer')}
            className={cn(
                mode === 'note' &&
                    'border-dashed border-amber-500/50 bg-amber-500/5',
            )}
            testId="admin-composer"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Segmented
                    value={mode}
                    onValueChange={setMode}
                    options={[
                        {
                            value: 'reply',
                            label: t('support.admin.ticket.reply'),
                        },
                        {
                            value: 'note',
                            label: t('support.admin.ticket.note'),
                        },
                    ]}
                />
                {fitting.length > 0 && (
                    <Select
                        value=""
                        onValueChange={(id) => {
                            const c = canned.find((x) => x.id === id);
                            if (c)
                                setBody((b) =>
                                    b.trim()
                                        ? `${b.trimEnd()}\n\n${c.body}`
                                        : c.body,
                                );
                        }}
                    >
                        <SelectTrigger
                            size="sm"
                            className="w-52"
                            data-testid="admin-canned"
                        >
                            <SelectValue
                                placeholder={t('support.admin.ticket.canned')}
                            />
                        </SelectTrigger>
                        <SelectContent>
                            {fitting.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                    {c.title}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                )}
            </div>
            {mode === 'note' && (
                <p className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                    <Lock className="size-3" />
                    {t('support.admin.ticket.noteHint')}
                </p>
            )}
            {mode === 'reply' && ticket.requester && (
                <p
                    className="flex items-center gap-1 text-xs text-muted-foreground"
                    data-testid="admin-email-reply-hint"
                >
                    <Mail className="size-3" />
                    {t('support.admin.email.replyHint', {
                        address: ticket.inbound_address ?? '',
                        email: ticket.requester.email,
                        locale: ticket.requester.locale.toUpperCase(),
                    })}
                </p>
            )}
            <RichTextEditor
                value={body}
                onChange={setBody}
                ariaLabel={
                    mode === 'note'
                        ? t('support.admin.ticket.note')
                        : t('support.admin.ticket.reply')
                }
                testId="admin-reply-body"
                minHeight={160}
                maxLength={20000}
                onPasteFiles={(f) => paste.current?.(f)}
            />
            <AttachmentPicker
                uploadUrl={`/bff/support/tickets/${ticket.id}/upload`}
                limits={limits}
                value={files}
                onChange={setFiles}
                pasteRef={paste}
            />
            <div className="flex flex-wrap items-end gap-3">
                {mode === 'reply' && (
                    <div className="grid gap-1">
                        <Label className="text-xs text-muted-foreground">
                            {t('support.admin.ticket.after')}
                        </Label>
                        <Select
                            value={after}
                            onValueChange={(v) => setAfter(v as SupportStatus)}
                        >
                            <SelectTrigger size="sm" className="w-52">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STATUSES.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {adminStatus(t, s)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
                <Button
                    onClick={send}
                    disabled={pending || !body.trim()}
                    data-testid="admin-reply-send"
                >
                    {pending ? (
                        <Spinner />
                    ) : mode === 'note' ? (
                        <Lock />
                    ) : (
                        <Send />
                    )}
                    {mode === 'note'
                        ? t('support.admin.ticket.sendNote')
                        : t('support.admin.ticket.send')}
                </Button>
            </div>
        </Part>
    );
}

/** One-click support access for the ticket's company. */
function Access({ ticket }: { ticket: Detail }) {
    const t = useT();
    const router = useRouter();
    const [minutes, setMinutes] = useState(30);
    const [write, setWrite] = useState(false);
    const [pending, start] = useTransition();
    const open = () => {
        const tab = window.open('', '_blank');
        start(async () => {
            const r = await ticketSupportAccessAction(ticket.id, {
                minutes,
                write,
            });
            if (!r.ok) {
                tab?.close();
                notify(r);
                return;
            }
            if (tab) tab.location.href = r.data.redirect_url;
            else window.location.href = r.data.redirect_url;
            toast.success(t('support.admin.ticket.started'));
            router.refresh();
        });
    };
    return (
        <FactsCard
            title={t('support.admin.ticket.supportAccess')}
            data-testid="ticket-access"
        >
            <p className="text-xs text-muted-foreground">
                {t('support.admin.ticket.supportAccessHint')}
            </p>
            <div className="flex flex-wrap items-center gap-3">
                <Label className="flex items-center gap-2 font-normal">
                    {t('support.admin.ticket.minutes')}
                    <NumberField
                        min={5}
                        max={240}
                        value={minutes}
                        onValueChange={(v) => setMinutes(v ?? 30)}
                        className="w-24"
                    />
                </Label>
                <Label className="flex items-center gap-2 font-normal">
                    <Checkbox
                        checked={write}
                        onCheckedChange={(v) => setWrite(v === true)}
                    />
                    {t('support.admin.ticket.write')}
                </Label>
            </div>
            <div>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={open}
                    disabled={pending}
                    data-testid="ticket-support-access"
                >
                    {pending ? <Spinner /> : <KeyRound />}
                    {t('support.admin.ticket.start')}
                </Button>
            </div>
        </FactsCard>
    );
}

/** Merges this ticket into another ticket of the same company. */
function Merge({
    ticket,
    siblings,
}: {
    ticket: Detail;
    siblings: Schemas['PlatformSupportTicket'][];
}) {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [into, setInto] = useState(siblings[0]?.id ?? '');
    const [pending, start] = useTransition();
    const merge = () =>
        start(async () => {
            const r = await mergeTicketAction(ticket.id, into);
            if (notify(r)) {
                setOpen(false);
                router.push(`/tickets/${r.data.id}`);
            }
        });
    return (
        <FactsCard
            title={t('support.admin.ticket.sections.duplicate')}
            data-testid="ticket-merge"
        >
            <p className="text-xs text-muted-foreground">
                {t('support.admin.ticket.sections.duplicateHint')}
            </p>
            <div>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOpen(true)}
                >
                    <GitMerge />
                    {t('support.admin.ticket.merge')}
                </Button>
            </div>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('support.admin.ticket.mergeTitle')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('support.admin.ticket.mergeHint')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label>{t('support.admin.ticket.mergeInto')}</Label>
                        <Select value={into} onValueChange={setInto}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {siblings.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {s.number} · {s.subject}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <DialogFooter>
                        <Button onClick={merge} disabled={pending || !into}>
                            {pending && <Spinner />}
                            {t('support.admin.ticket.merge')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </FactsCard>
    );
}

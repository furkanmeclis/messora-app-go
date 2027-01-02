'use client';

import { useRef, useState, useTransition } from 'react';
import {
    ArrowRight,
    Bot,
    Check,
    ChevronDown,
    Hand,
    MessagesSquare,
    Pencil,
    ScrollText,
    Send,
    StickyNote,
    Target,
    UserRound,
    Workflow,
    X,
} from 'lucide-react';
import { groupActivity } from '@/lib/activity-groups';
import { notify } from '@/components/notify';
import { OraLive, OraLogo } from '@/components/ora/ora-icon';
import { orUndelivered, UnsentNotice, useUnsent } from '@/components/unsent';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { useCaret } from '@/hooks/use-caret';
import { aiExtensionText, collapseExtensionErrors } from '@/lib/ai-extension';
import { lookupText } from '@/lib/ai-lookup';
import { formatTime } from '@/lib/format';
import { senderName, senderOf } from '@/lib/sender';
import { matchMentions, mentionQuery } from '@/lib/mentions';
import { useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import { cn } from '@/lib/utils';
import type {
    AIDraft,
    Conversation,
    ConversationActivity,
    ConversationAutomationRun,
    ConversationHandoff,
    ConversationNote,
    InboxMessage,
} from '@/lib/types';
import {
    addConversationNoteAction,
    decideDraftAction,
    olderActivityAction,
    setContactAIAction,
    takeOverAction,
} from './actions';
import { useInbox } from './inbox-live';

/** A message the AI wrote. */
export function isAIMessage(m: InboxMessage): boolean {
    return (
        m.direction === 'outbound' && (m.source === 'ai' || m.sent_by === 'ai')
    );
}

/** A translated text for a dynamic key, or the fallback. */
function tr(
    t: Translate,
    key: string,
    vars?: Record<string, string | number>,
    fallback = '',
) {
    const text = t(key as MessageKey, vars);
    return text === key ? fallback || key : text;
}

// ── Thread header ──────────────────────────────────────────────────────────

/** Owner badge, AI status, AI mode and the handoff buttons. */
/** Ora's state when it was Ora that handed over; null: a person, an
 * automation or a finished form did. */
function handoffFrom(
    reason: ConversationHandoff['reason'],
): 'question' | 'problem' | 'off' | null {
    switch (reason) {
        case 'manual':
        case 'automation':
        case 'profile_complete':
            return null;
        case 'no_answer':
        case 'ai_error':
            return 'problem';
        case 'ai_budget':
        case 'ai_credits':
        case 'extension_inactive':
            return 'off';
        default:
            return 'question';
    }
}

// ── Escalation banner ──────────────────────────────────────────────────────

export function EscalationBanner({
    c,
    handoff,
    canReply,
}: {
    c: Conversation;
    handoff: ConversationHandoff;
    canReply: boolean;
}) {
    const t = useT();
    const { store } = useInbox();
    const [pending, start] = useTransition();
    const fields = Object.entries(handoff.collected_fields ?? {});
    const from = handoffFrom(handoff.reason);
    const facts = [
        {
            icon: <ScrollText className="text-blue-600 dark:text-blue-400" />,
            label: t('inbox.ai.banner.summary'),
            text: handoff.summary,
        },
        {
            icon: <Target className="text-orange-600 dark:text-orange-400" />,
            label: t('inbox.ai.banner.need'),
            text: handoff.detected_need,
        },
        {
            icon: <ArrowRight className="text-teal-600 dark:text-teal-400" />,
            label: t('inbox.ai.banner.next'),
            text: handoff.suggested_next_action,
        },
    ].filter((f) => f.text);
    const summarized = handoff.summary_source !== 'none';
    return (
        <section
            role="status"
            aria-label={t('inbox.ai.banner.title')}
            className="max-h-[45%] shrink-0 overflow-y-auto border-b text-sm"
            data-testid="escalation-banner"
            data-reason={handoff.reason}
        >
            <div className="flex items-center gap-3 bg-amber-500/10 px-3 py-2.5 sm:px-4">
                {from ? (
                    <OraLive state={from} className="size-7" />
                ) : (
                    <Hand
                        aria-hidden
                        className="size-5 shrink-0 text-amber-700 dark:text-amber-400"
                    />
                )}
                <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                        {t(`inbox.ai.reasons.${handoff.reason}`)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {t(
                            from === 'off'
                                ? 'inbox.ai.banner.teamAnswers'
                                : from
                                  ? 'inbox.ai.banner.byOra'
                                  : 'inbox.ai.banner.title',
                        )}
                    </p>
                </div>
                {canReply && (
                    <Button
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                            start(async () => {
                                notify(await takeOverAction(c.id));
                                store.changed(c.id, [
                                    'conversation',
                                    'handoff',
                                    'drafts',
                                    'events',
                                ]);
                            })
                        }
                        shortcut="d"
                        data-testid="banner-take-over"
                    >
                        <Hand /> {t('inbox.ai.takeOver')}
                    </Button>
                )}
            </div>
            {(facts.length > 0 ||
                fields.length > 0 ||
                handoff.reason_detail ||
                summarized) && (
                <div className="space-y-1.5 px-3 py-2.5 sm:px-4">
                    {handoff.reason_detail && (
                        <p
                            className="text-xs text-muted-foreground"
                            data-testid="escalation-detail"
                        >
                            {aiDetail(t, handoff.reason_detail)}
                        </p>
                    )}
                    {facts.map((f) => (
                        <p
                            key={f.label}
                            className="flex gap-2 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0"
                        >
                            {f.icon}
                            <span className="min-w-0 break-words">
                                <span className="font-semibold">
                                    {f.label}:
                                </span>{' '}
                                {f.text}
                            </span>
                        </p>
                    ))}
                    {fields.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-muted-foreground">
                                {t('inbox.ai.banner.fields')}
                            </span>
                            <ul className="contents">
                                {fields.map(([k, v]) => (
                                    <li key={k} className="max-w-full">
                                        <Badge
                                            variant="outline"
                                            className="h-auto max-w-full whitespace-normal"
                                        >
                                            {k}: {v}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {summarized && (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            {handoff.summary_source === 'ai' ? (
                                <OraLogo className="size-4" />
                            ) : (
                                <MessagesSquare
                                    aria-hidden
                                    className="size-3.5"
                                />
                            )}
                            {handoff.summary_source === 'ai'
                                ? t('inbox.ai.banner.aiSummary')
                                : t('inbox.ai.banner.fallback')}
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}

// ── AI draft card ──────────────────────────────────────────────────────────

export function DraftCard({
    c,
    draft,
    canReply,
    sources,
}: {
    c: Conversation;
    draft: AIDraft;
    canReply: boolean;
    /** What the draft rests on. */
    sources?: React.ReactNode;
}) {
    const t = useT();
    const { store } = useInbox();
    const [pending, start] = useTransition();
    const [editing, setEditing] = useState(false);
    const [body, setBody] = useState(draft.body);
    const decide = (decision: 'accept' | 'reject', text?: string) =>
        start(async () => {
            // A draft is decided once, so trying again sends nothing twice.
            const r = await orUndelivered(
                () => decideDraftAction(c.id, draft.id, decision, text),
                t('inbox.unsent.toast'),
            );
            store.changed(c.id, ['conversation', 'messages', 'drafts']);
            if (notify(r)) setEditing(false);
        });
    return (
        <div
            className="space-y-2 rounded-xl border border-violet-300 bg-violet-500/5 p-3 dark:border-violet-800"
            data-testid="ai-draft"
            data-kind={draft.kind}
        >
            <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <OraLive
                        state={draft.kind === 'approval' ? 'approval' : 'news'}
                    />
                    {t(`inbox.ai.draft.${draft.kind}`)}
                </span>
                <span className="text-muted-foreground">
                    {t('inbox.ai.draft.confidence', {
                        value: Math.round(draft.confidence * 100),
                    })}
                </span>
                {draft.intent && (
                    <span className="text-muted-foreground">
                        {t('inbox.ai.draft.intent', { intent: draft.intent })}
                    </span>
                )}
            </div>
            {editing ? (
                <>
                    <Label htmlFor="draft-body" className="sr-only">
                        {t('inbox.ai.draft.edit')}
                    </Label>
                    <Textarea
                        id="draft-body"
                        // Opened by "Edit": what is typed next goes here.
                        autoFocus
                        rows={3}
                        maxLength={4096}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                    />
                </>
            ) : (
                <p
                    className="text-sm whitespace-pre-wrap"
                    data-testid="ai-draft-body"
                >
                    {draft.body}
                </p>
            )}
            {sources}
            {canReply && (
                <div className="flex flex-wrap gap-2">
                    {editing ? (
                        <>
                            <Button
                                size="sm"
                                disabled={pending || !body.trim()}
                                onClick={() => decide('accept', body.trim())}
                            >
                                <Send /> {t('inbox.ai.draft.send')}
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                disabled={pending}
                                onClick={() => {
                                    setEditing(false);
                                    setBody(draft.body);
                                }}
                            >
                                <X /> {t('inbox.ai.draft.cancel')}
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button
                                size="sm"
                                disabled={pending || !c.window_open}
                                onClick={() => decide('accept')}
                                data-testid="ai-draft-accept"
                            >
                                <Check /> {t('inbox.ai.draft.accept')}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={pending || !c.window_open}
                                onClick={() => setEditing(true)}
                                shortcut="e"
                                data-testid="ai-draft-edit"
                            >
                                <Pencil /> {t('inbox.ai.draft.edit')}
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                disabled={pending}
                                onClick={() => decide('reject')}
                                data-testid="ai-draft-reject"
                            >
                                <X /> {t('inbox.ai.draft.reject')}
                            </Button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// ── Notes ──────────────────────────────────────────────────────────────────

/** An internal note in the thread: clearly not a customer-visible message. */
export function NoteBubble({ n }: { n: ConversationNote }) {
    const t = useT();
    const prefs = useDisplayPrefs();
    const formatDateTime = useFormatDateTime();
    return (
        <li
            className="flex justify-center"
            data-testid="internal-note"
            data-for-ai={n.for_ai}
        >
            <div className="w-full max-w-[85%] space-y-1 rounded-md border border-dashed border-amber-500/60 bg-amber-50 px-2.5 py-1.5 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                <p className="flex items-center gap-1 text-[11px] font-medium tracking-wide uppercase opacity-80">
                    <StickyNote className="size-3" />
                    {t('inbox.ai.note.label')}
                    {n.for_ai && (
                        <Badge
                            variant="outline"
                            className="h-4 gap-0.5 px-1 text-[10px]"
                        >
                            <OraLogo className="size-3" />
                            {t('inbox.ai.note.forAI')}
                        </Badge>
                    )}
                </p>
                <p className="break-words whitespace-pre-wrap">{n.body}</p>
                <p className="text-right text-[11px] opacity-60">
                    {n.author?.name ? `${n.author.name} · ` : ''}
                    <time
                        dateTime={n.created_at}
                        title={formatDateTime(n.created_at)}
                    >
                        {formatTime(n.created_at, prefs)}
                    </time>
                </p>
            </div>
        </li>
    );
}

/** The composer's note mode. */
export function NoteComposer({
    c,
    me,
    colleagues,
}: {
    c: Conversation;
    me: string;
    /** Who can be mentioned with "@". */
    colleagues: { id: string; name: string }[];
}) {
    const t = useT();
    const { store } = useInbox();
    const [text, setText] = useState('');
    const [forAI, setForAI] = useState(false);
    const [pending, start] = useTransition();
    const { unsent, deliver, discard } = useUnsent<{
        body: string;
        forAI: boolean;
    }>(`${me}:note:${c.id}`);
    const add = (note: { body: string; forAI: boolean }) =>
        start(async () => {
            const r = await deliver(note, (n, key) =>
                addConversationNoteAction(c.id, n.body, n.forAI, key),
            );
            store.refresh(['convNotes'], 0);
            if (!notify(r)) return;
            setText((now) => (now.trim() === note.body ? '' : now));
            // The button is off now; the next note starts here.
            box.current?.focus();
        });
    const box = useRef<HTMLTextAreaElement>(null);
    const placeCaret = useCaret(box);
    // "@ay" offers the colleagues whose name starts with it.
    const [mention, setMention] = useState<{
        query: string;
        start: number;
    } | null>(null);
    const [active, setActive] = useState(0);
    const people = mention
        ? matchMentions(colleagues, mention.query).slice(0, 6)
        : [];
    const current = Math.min(active, Math.max(0, people.length - 1));
    const choose = (name: string) => {
        if (!mention) return;
        const end = mention.start + 1 + mention.query.length;
        const next = `${text.slice(0, mention.start)}@${name} ${text.slice(end).trimStart()}`;
        const caret = mention.start + name.length + 2;
        setText(next);
        setMention(null);
        placeCaret(caret);
    };
    return (
        <form
            className="relative space-y-2"
            data-testid="note-composer"
            onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) add({ body: text.trim(), forAI });
            }}
        >
            {unsent.map((u) => (
                <UnsentNotice
                    key={u.key}
                    title={t('inbox.unsent.note')}
                    preview={u.content.body}
                    pending={pending}
                    onRetry={() => add(u.content)}
                    onDiscard={() => discard(u.key)}
                />
            ))}
            <Label htmlFor="conversation-note" className="sr-only">
                {t('inbox.ai.composer.note')}
            </Label>
            {people.length > 0 && (
                <div
                    role="listbox"
                    id="mention-list"
                    aria-label={t('inbox.ai.composer.mention')}
                    data-testid="mention-picker"
                    className="absolute inset-x-0 bottom-full z-20 mb-1 max-h-60 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
                >
                    {people.map((p, i) => (
                        <button
                            key={p.id}
                            type="button"
                            role="option"
                            id={`mention-${i}`}
                            aria-selected={i === current}
                            className="block w-full truncate rounded-sm px-2 py-1.5 text-left text-sm aria-selected:bg-accent aria-selected:text-accent-foreground"
                            onMouseEnter={() => setActive(i)}
                            onMouseDown={(e) => {
                                // The box keeps the focus.
                                e.preventDefault();
                                choose(p.name);
                            }}
                        >
                            {p.name}
                        </button>
                    ))}
                </div>
            )}
            <Textarea
                id="conversation-note"
                // Opened by a click on the tab: what is typed next is the note.
                autoFocus
                ref={box}
                aria-autocomplete="list"
                aria-controls={people.length > 0 ? 'mention-list' : undefined}
                aria-activedescendant={
                    people.length > 0 ? `mention-${current}` : undefined
                }
                rows={2}
                maxLength={4000}
                value={text}
                className="max-h-48 min-h-10 resize-none border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20"
                placeholder={t('inbox.ai.composer.placeholder')}
                onChange={(e) => {
                    setText(e.target.value);
                    setMention(
                        mentionQuery(e.target.value, e.target.selectionStart),
                    );
                    setActive(0);
                }}
                onBlur={() => setMention(null)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                        return;
                    }
                    if (people.length === 0) return;
                    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
                    if (move) {
                        e.preventDefault();
                        setActive(
                            (current + move + people.length) % people.length,
                        );
                    } else if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        choose(people[current]!.name);
                    } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setMention(null);
                    }
                }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm">
                    <Switch
                        checked={forAI}
                        onCheckedChange={setForAI}
                        aria-label={t('inbox.ai.composer.forAI')}
                        data-testid="note-for-ai"
                    />
                    <span>
                        {t('inbox.ai.composer.forAI')}
                        <span className="block text-xs text-muted-foreground">
                            {t('inbox.ai.composer.forAIHint')}
                        </span>
                    </span>
                </label>
                <Button
                    size="sm"
                    type="submit"
                    disabled={pending || !text.trim()}
                >
                    {pending ? <Spinner /> : <StickyNote />}{' '}
                    {t('inbox.ai.composer.add')}
                </Button>
            </div>
        </form>
    );
}

// ── Contact AI switch ──────────────────────────────────────────────────────

export function ContactAISwitch({
    c,
    canEdit,
}: {
    c: Conversation;
    canEdit: boolean;
}) {
    const t = useT();
    const [pending, start] = useTransition();
    return (
        <label className="flex items-start justify-between gap-3 text-sm">
            <span>
                <span className="block font-medium">
                    {t('inbox.ai.panel.contactAI')}
                </span>
                <span className="block text-xs text-muted-foreground">
                    {t('inbox.ai.panel.contactAIHint')}
                </span>
            </span>
            <Switch
                checked={!c.contact.ai_disabled}
                disabled={!canEdit || pending}
                aria-label={t('inbox.ai.panel.contactAI')}
                data-testid="contact-ai"
                onCheckedChange={(on) =>
                    start(async () => {
                        notify(await setContactAIAction(c.contact.id, !on));
                    })
                }
            />
        </label>
    );
}

// ── Activity ───────────────────────────────────────────────────────────────

function str(v: unknown): string {
    return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
}

/** An AI failure's detail: the AI extension's state as text, else the
 * detail as the API gives it. */
export function aiDetail(
    t: Translate,
    detail: string | null | undefined,
): string {
    if (detail === 'lookup_failed')
        return t('inbox.ai.activity.lookup.unavailable');
    if (detail === 'sensitive_document')
        return t('inbox.ai.activity.sensitiveDocument');
    if (detail === 'file_not_read') return t('inbox.ai.activity.fileNotRead');
    const ext = aiExtensionText(detail);
    return ext ? t(ext) : (detail ?? '');
}

/** A readable line for one timeline item. */
/** The name the automation editor gives a step. */
function stepLabel(t: Translate, action: string): string {
    const key = `automations.steps.${action}.label`;
    const label = t(key as MessageKey);
    return label === key ? action : label;
}

export function activityText(t: Translate, a: ConversationActivity): string {
    const d = a.data ?? {};
    const k = 'inbox.ai.activity.';
    switch (a.kind) {
        case 'handed_to_ai':
            return d.profile_name
                ? t('inbox.ai.activity.handed_to_ai_profile', {
                      name: str(d.profile_name),
                  })
                : t('inbox.ai.activity.handed_to_ai');
        case 'handed_to_human':
            return d.to === 'pool'
                ? t('inbox.ai.activity.handed_to_pool')
                : t('inbox.ai.activity.handed_to_person');
        case 'ai_mode_changed':
            return t('inbox.ai.activity.ai_mode_changed', {
                mode: tr(
                    t,
                    `inbox.ai.mode.${str(d.mode)}`,
                    undefined,
                    str(d.mode),
                ),
            });
        case 'assignee_changed':
            return d.assignee_id
                ? t('inbox.ai.activity.assigned', {
                      name: str(d.assignee_name) || '—',
                  })
                : t('inbox.ai.activity.unassigned');
        case 'closed':
        case 'reopened':
            return t(`inbox.ai.activity.${a.kind}`);
        case 'note_added':
            return t(
                d.for_ai
                    ? 'inbox.ai.activity.note_ai'
                    : 'inbox.ai.activity.note',
                {
                    text: str(d.preview),
                },
            );
        case 'ai_action':
            if (d.action === 'start_automation') {
                if (d.status === 'unavailable')
                    return t('inbox.ai.activity.unavailable');
                return t('inbox.ai.activity.start_automation', {
                    name: str(d.automation_name),
                });
            }
            if (d.action === 'update_field') {
                const field = str(d.label) || str(d.field);
                if (d.status === 'invalid')
                    return t('inbox.ai.activity.field_invalid', { field });
                if (d.status === 'kept_existing')
                    return t('inbox.ai.activity.field_kept', { field });
                return t('inbox.ai.activity.update_field', { field });
            }
            if (d.status === 'not_allowed')
                return t('inbox.ai.activity.not_allowed', {
                    action: str(d.action),
                });
            return t('inbox.ai.activity.requested', { action: str(d.action) });
        case 'ai_reply_sent':
            return t('inbox.ai.activity.ai_reply_sent', {
                value: Math.round(Number(d.confidence ?? 0) * 100),
            });
        case 'ai_draft_created':
            return t(
                d.kind === 'approval'
                    ? 'inbox.ai.activity.draft_approval'
                    : 'inbox.ai.activity.draft_suggestion',
            );
        case 'ai_draft_decided':
            return tr(t, `${k}draft_${str(d.status)}`);
        case 'ai_error': {
            // The AI extension is not active: its state's own sentence.
            const ext = aiExtensionText(str(d.detail));
            if (ext) return t(ext);
            return t('inbox.ai.activity.ai_error', {
                detail: aiDetail(t, str(d.detail)) || '—',
            });
        }
        case 'escalation':
            return t('inbox.ai.activity.escalation', {
                reason: tr(
                    t,
                    `inbox.ai.reasons.${str(d.reason)}`,
                    undefined,
                    str(d.reason),
                ),
            });
        case 'handoff_accepted':
            return t('inbox.ai.activity.handoff_accepted');
        case 'automation_started':
            return t('inbox.ai.activity.automation_started', {
                name: str(d.automation_name),
                by: tr(
                    t,
                    `inbox.ai.run.startedBy.${str(d.started_by)}`,
                    undefined,
                    str(d.started_by),
                ),
            });
        case 'automation_completed':
            return t('inbox.ai.activity.automation_completed', {
                name: str(d.automation_name),
                steps: str(d.steps) || '0',
            });
        case 'automation_failed':
            return t('inbox.ai.activity.automation_failed', {
                name: str(d.automation_name),
                error: str(d.error) || str(d.status),
            });
        case 'message_sent':
            return t('inbox.ai.activity.message_sent', {
                source: senderName(t, senderOf({ source: str(d.source) }, '')),
            });
        case 'message_failed':
            return t('inbox.ai.activity.message_failed', {
                code: d.error_code ? ` (${str(d.error_code)})` : '',
            });
        case 'no_reply_needed':
        case 'reply_needed':
        case 'contact_ai_disabled':
        case 'contact_ai_enabled':
        case 'profile_completed':
            return t(`inbox.ai.activity.${a.kind}`);
        case 'transferred':
            return t('inbox.ai.activity.transferred', {
                from: deptName(d.from),
                to: deptName(d.to),
            });
        case 'ai_profile_changed':
            return t('inbox.ai.activity.ai_profile_changed', {
                to: deptName(d.to_department) || '—',
            });
        case 'automation_refused':
            return t('inbox.ai.activity.automation_refused');
        case 'team_question':
            return tr(
                t,
                `inbox.ai.activity.team_question.${str(d.event)}`,
                undefined,
                t('inbox.ai.activity.team_question.asked'),
            );
        case 'ai_lookup':
            return lookupText(t, d);
    }
    return a.kind;
}

/** A department named in a timeline item ({id, code, name}). */
function deptName(v: unknown): string {
    if (v && typeof v === 'object' && 'name' in v)
        return String((v as { name: unknown }).name);
    return '—';
}

function ActivityIcon({ a }: { a: ConversationActivity }) {
    if (a.actor_type === 'ai')
        return <Bot className="size-3.5 text-violet-600" />;
    if (a.kind.startsWith('automation'))
        return <Workflow className="size-3.5" />;
    if (a.kind === 'escalation')
        return <Hand className="size-3.5 text-amber-600" />;
    if (a.kind === 'note_added') return <StickyNote className="size-3.5" />;
    return <UserRound className="size-3.5" />;
}

/** One event: what happened, who did it and when. */
function ActivityRow({ a }: { a: ConversationActivity }) {
    const t = useT();
    return (
        <li
            data-testid="activity-item"
            data-kind={a.kind}
            className="flex gap-2.5"
        >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted">
                <ActivityIcon a={a} />
            </span>
            <span className="min-w-0 flex-1 pt-0.5 break-words">
                {activityText(t, a)}
                <span className="block text-xs text-muted-foreground">
                    {a.actor_name && `${a.actor_name} · `}
                    <ActivityTime at={a.created_at} />
                </span>
            </span>
        </li>
    );
}

function ActivityTime({ at }: { at: string }) {
    const formatDateTime = useFormatDateTime();
    return (
        <time dateTime={at} className="tabular-nums">
            {formatDateTime(at)}
        </time>
    );
}

/** Messages sent one after another: one line, opened on demand. */
function SentGroup({ items }: { items: ConversationActivity[] }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) return null;
    return (
        <li
            data-testid="activity-group"
            data-kind="message_sent"
            className="flex gap-2.5"
        >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted">
                <Send className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
                <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                    className="flex w-full items-center justify-between gap-2 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {t('inbox.ai.activity.messages_sent', {
                        count: items.length,
                    })}
                    <ChevronDown
                        className={cn(
                            'size-4 shrink-0 text-muted-foreground transition-transform',
                            open && 'rotate-180',
                        )}
                    />
                </button>
                {open ? (
                    <ul className="mt-1.5 space-y-1.5 border-l pl-3 text-xs">
                        {items.map((a) => (
                            <li key={a.id}>
                                {activityText(t, a)}
                                <span className="block text-muted-foreground">
                                    {a.actor_name && `${a.actor_name} · `}
                                    <ActivityTime at={a.created_at} />
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <span className="block text-xs text-muted-foreground">
                        <ActivityTime at={first.created_at} /> –{' '}
                        <ActivityTime at={last.created_at} />
                    </span>
                )}
            </div>
        </li>
    );
}

export function ActivityTimeline({
    c,
    items,
    cursor,
}: {
    c: Conversation;
    items: ConversationActivity[];
    cursor?: string;
}) {
    const t = useT();
    const [older, setOlder] = useState<ConversationActivity[]>([]);
    const [next, setNext] = useState<string | undefined>();
    const [loaded, setLoaded] = useState(false);
    const [pending, start] = useTransition();
    const ids = new Set(items.map((a) => a.id));
    // One "AI extension not active" line, not one per inbound message.
    const all = collapseExtensionErrors([
        ...older.filter((a) => !ids.has(a.id)),
        ...items,
    ]);
    const more = loaded ? next : cursor;
    return (
        <section className="space-y-2" data-testid="activity">
            {more && (
                <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                        start(async () => {
                            const r = await olderActivityAction(c.id, more);
                            if (notify(r)) {
                                setOlder((o) => [...r.data.items, ...o]);
                                setNext(r.data.next);
                                setLoaded(true);
                            }
                        })
                    }
                >
                    {pending ? <Spinner /> : null} {t('inbox.ai.panel.older')}
                </Button>
            )}
            {all.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('inbox.ai.panel.noActivity')}
                </p>
            ) : (
                <ol className="space-y-3 text-sm">
                    {groupActivity(all).map((g) =>
                        g.kind === 'one' ? (
                            <ActivityRow key={g.item.id} a={g.item} />
                        ) : (
                            <SentGroup key={g.id} items={g.items} />
                        ),
                    )}
                </ol>
            )}
        </section>
    );
}

export function AutomationRuns({
    runs,
}: {
    runs: ConversationAutomationRun[];
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <section className="space-y-2" data-testid="automation-runs">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t('inbox.ai.panel.automations')}
            </h3>
            {runs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('inbox.ai.panel.noRuns')}
                </p>
            ) : (
                <ul className="space-y-2 text-sm">
                    {runs.map((r) => (
                        <li
                            key={r.id}
                            className="space-y-0.5 rounded-md border p-2"
                            data-testid="automation-run"
                            data-status={r.status}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-medium">
                                    {r.automation_name}
                                </span>
                                <Badge
                                    variant={
                                        r.status === 'failed'
                                            ? 'destructive'
                                            : r.status === 'completed'
                                              ? 'secondary'
                                              : 'default'
                                    }
                                    className="shrink-0"
                                >
                                    {t(`inbox.ai.run.status.${r.status}`)}
                                </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {t(`inbox.ai.run.startedBy.${r.started_by}`)} ·{' '}
                                {t('inbox.ai.run.steps', {
                                    count: r.steps_done,
                                })}
                                {r.last_action
                                    ? ` · ${t('inbox.ai.run.last', { action: stepLabel(t, r.last_action) })}`
                                    : ''}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {t('inbox.ai.run.started', {
                                    time: formatDateTime(r.created_at),
                                })}
                                {r.finished_at
                                    ? ` · ${t('inbox.ai.run.finished', { time: formatDateTime(r.finished_at) })}`
                                    : ''}
                            </p>
                            {r.error && (
                                <p className={cn('text-xs text-destructive')}>
                                    {r.error}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

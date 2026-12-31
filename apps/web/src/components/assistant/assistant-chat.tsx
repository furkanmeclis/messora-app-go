'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    AssistantRuntimeProvider,
    ComposerPrimitive,
    MessagePrimitive,
    ThreadPrimitive,
    useAuiState,
    useExternalStoreRuntime,
    type AppendMessage,
    type ThreadMessageLike,
    type ToolCallMessagePartProps,
} from '@assistant-ui/react';
import { MarkdownTextPrimitive } from '@assistant-ui/react-markdown';
import remarkGfm from 'remark-gfm';
import {
    ArrowUp,
    Ban,
    BookUser,
    Bot,
    Check,
    ChevronDown,
    FileText,
    History,
    Inbox,
    LifeBuoy,
    Lock,
    Megaphone,
    MessageSquarePlus,
    MoreHorizontal,
    Paperclip,
    Pencil,
    Puzzle,
    ShieldAlert,
    ShieldCheck,
    Square,
    Trash2,
    TriangleAlert,
    Users,
    Wrench,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { OraLogo } from '@/components/ora/ora-icon';
import { oraDone, tellOra } from '@/components/ora/ora-live';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    applyEvent,
    internalHref,
    parseEvents,
    safeHref,
    suggestionsFor,
    threadTitle,
    type AssistantExtensionNotice,
    type AssistantInfo,
    type AssistantMessage,
    type AssistantPart,
    type AssistantThread,
    type LiveState,
    type SuggestionKey,
} from '@/lib/assistant';
import type { AssistantFile } from '@/lib/assistant-files';
import { approvalFacts, stepProblem, toolTitle } from '@/lib/assistant-facts';
import { chatFacts } from '@/lib/ora-state';
import { formatCredits } from '@/lib/plan';
import { cn } from '@/lib/utils';
import {
    assistantInfoAction,
    createAssistantThreadAction,
    deleteAssistantThreadAction,
    getAssistantThreadAction,
    listAssistantThreadsAction,
    renameAssistantThreadAction,
} from './actions';
import { assistantWorked, FeedbackPlace } from '@/components/feedback/in-chat';
import { finishedWork } from '@/lib/feedback';
import {
    QuestionsInChat,
    useQuestionsOfChat,
} from '@/components/colleague-questions/colleague-questions';
import { ChartPart } from './chart-part';
import { OPEN_EVENT, type OpenDetail } from './events';
import {
    chooseFiles,
    DropArea,
    GivenFiles,
    PreparedFile,
    SentFiles,
    useGivenFiles,
} from './files';
import { QuestionPart } from './question-part';
import { TablePart } from './table-part';
import { contentLocale } from '@/i18n/config';
import { stepLabel, triggerLabel } from '@/app/(panel)/automations/model';

// ── Context for the tool cards ─────────────────────────────────────────────

type ChatCtx = {
    decide: (callId: string, approve: boolean) => void;
    answer: (questionId: string, optionIds: string[], other: string) => void;
    running: boolean;
};
const Ctx = createContext<ChatCtx>({
    decide: () => {},
    answer: () => {},
    running: false,
});

/** A part that is not text: a tool's step, a chart, a table, a question. */
type PartArtifact = { part: AssistantPart };

// ── Conversion to assistant-ui's message shape ────────────────────────────

function convert(
    streaming: string | null,
): (m: AssistantMessage) => ThreadMessageLike {
    return (m) => {
        if (m.role === 'user') {
            const text = m.parts
                .filter((p) => p.type === 'text')
                .map((p) => p.text ?? '')
                .join('');
            return {
                id: m.id,
                role: 'user',
                content: [{ type: 'text', text }],
                createdAt: new Date(m.created_at),
                metadata: {
                    custom: {
                        files: m.parts.flatMap((p) => (p.file ? [p.file] : [])),
                    },
                },
            };
        }
        const content = m.parts.map((p) =>
            p.type === 'text'
                ? { type: 'text' as const, text: p.text ?? '' }
                : {
                      type: 'tool-call' as const,
                      toolCallId: p.id ?? '',
                      toolName: p.name ?? p.type,
                      args: {} as Record<string, never>,
                      result:
                          p.state === 'running' || p.state === 'pending'
                              ? undefined
                              : {},
                      isError: p.state === 'error',
                      artifact: { part: p } satisfies PartArtifact,
                  },
        );
        let status: ThreadMessageLike['status'] = {
            type: 'complete',
            reason: 'stop',
        };
        if (m.id === streaming) status = { type: 'running' };
        else if (m.status === 'pending_approval')
            status = { type: 'requires-action', reason: 'tool-calls' };
        else if (m.status === 'cancelled')
            status = { type: 'incomplete', reason: 'cancelled' };
        else if (m.status === 'error')
            status = { type: 'incomplete', reason: 'error' };
        return {
            id: m.id,
            role: 'assistant',
            content,
            status,
            createdAt: new Date(m.created_at),
            metadata: {
                custom: {
                    credits: m.usage.credits,
                    errorCode: m.error_code,
                },
            },
        };
    };
}

// ── Markdown (sanitised: no raw HTML, no images, safe links only) ─────────

function Anchor({ href, children }: { href?: string; children?: ReactNode }) {
    const safe = safeHref(href);
    if (!safe) return <span>{children}</span>;
    if (internalHref(safe))
        return (
            <Link href={safe} className="font-medium text-primary underline">
                {children}
            </Link>
        );
    return (
        <a
            href={safe}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="font-medium text-primary underline"
        >
            {children}
        </a>
    );
}

/** Images of an answer are not loaded (they could carry data out). */
function NoImage({ alt }: { alt?: string }) {
    return alt ? <span className="text-muted-foreground">[{alt}]</span> : null;
}

function MarkdownText() {
    return (
        <MarkdownTextPrimitive
            remarkPlugins={[remarkGfm]}
            skipHtml
            className={cn(
                'text-sm leading-relaxed break-words',
                '[&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
                '[&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5',
                '[&_h1]:mt-3 [&_h1]:mb-2 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:mb-2 [&_h2]:font-semibold [&_h3]:mt-2 [&_h3]:font-semibold',
                '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]',
                '[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0',
                '[&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:bg-muted/60 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left',
                '[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
            )}
            components={{ a: Anchor, img: NoImage }}
        />
    );
}

// ── Tool cards ────────────────────────────────────────────────────────────

const STATE_ICONS: Record<string, ReactNode> = {
    running: <Spinner className="size-3.5" />,
    done: <Check className="size-3.5 text-success" />,
    error: <TriangleAlert className="size-3.5 text-destructive" />,
    pending: <ShieldAlert className="size-3.5 text-warning" />,
    denied: <Ban className="size-3.5 text-muted-foreground" />,
    cancelled: <Ban className="size-3.5 text-muted-foreground" />,
};

function PartView(props: ToolCallMessagePartProps) {
    const { answer, running } = useContext(Ctx);
    const part = (props.artifact as PartArtifact | undefined)?.part;
    if (!part) return null;
    if (part.type === 'chart')
        return part.chart ? <ChartPart chart={part.chart} /> : null;
    if (part.type === 'table')
        return part.table ? <TablePart table={part.table} /> : null;
    if (part.type === 'question')
        return part.question ? (
            <QuestionPart
                question={part.question}
                disabled={running}
                onAnswer={(ids, other) => answer(part.id ?? '', ids, other)}
            />
        ) : null;
    if (part.type === 'file')
        return part.file ? <PreparedFile file={part.file} /> : null;
    return part.type === 'tool' ? <ToolCard part={part} /> : null;
}

/**
 * A step of the assistant: what it does and how it went. One that changes
 * data waits here, with everything it would do, until the member decides.
 */
function ToolCard({ part }: { part: AssistantPart }) {
    const t = useT();
    const { decide, running } = useContext(Ctx);
    const formatDateTime = useFormatDateTime();
    const numbers = useNumbers();
    const state = part.state ?? 'running';
    const title = toolTitle(t, part);
    const callId = part.id ?? '';
    const count = part.summary?.count;
    const facts =
        state === 'pending'
            ? approvalFacts(
                  {
                      t,
                      date: formatDateTime,
                      step: (type) => stepLabel(type, t),
                      trigger: (type) => triggerLabel(type, t),
                      records: part.records,
                      people: part.people,
                      cost: part.cost,
                      credits: part.credits,
                      money: numbers.amount,
                  },
                  part.name ?? '',
                  part.args,
              )
            : [];
    return (
        <div
            data-testid="assistant-tool"
            data-tool={part.name}
            data-state={state}
            className={cn(
                'my-2 overflow-hidden rounded-xl border bg-card text-card-foreground',
                state === 'pending' && 'border-warning/60 bg-warning/5',
            )}
        >
            <div className="flex w-full items-center gap-2 px-3 py-2 text-xs">
                <span
                    aria-hidden
                    className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-muted"
                >
                    {STATE_ICONS[state] ?? <Wrench className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1 font-medium break-words">
                    {title}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                    {state === 'done' && count !== undefined
                        ? t('assistant.tool.items', { count })
                        : t(`assistant.tool.${state}` as MessageKey)}
                </span>
            </div>
            {state === 'error' && (
                <p className="border-t px-3 py-2 text-xs text-destructive">
                    {stepProblem(t, part.summary?.code)}
                </p>
            )}
            {state === 'pending' && (
                <div
                    className="grid gap-2 border-t border-warning/40 px-3 py-3"
                    data-testid="assistant-approval"
                >
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                        {t('assistant.approval.title')}
                        {part.write && (
                            <Badge
                                variant="outline"
                                className="h-4 px-1 text-[10px]"
                            >
                                {t('assistant.tool.write')}
                            </Badge>
                        )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {t('assistant.approval.body', { tool: title })}
                    </p>
                    {facts.length > 0 && (
                        <dl
                            className="grid gap-2 rounded-lg border bg-background p-2.5 text-xs"
                            data-testid="assistant-approval-facts"
                        >
                            {facts.map((f, i) => (
                                <div key={i} className="min-w-0">
                                    <dt className="text-muted-foreground">
                                        {f.label}
                                    </dt>
                                    <dd className="text-sm break-words whitespace-pre-wrap">
                                        {f.value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    )}
                    {part.extension && <PrivacyNotice ext={part.extension} />}
                    <div className="flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            disabled={running}
                            onClick={() => decide(callId, true)}
                            data-testid="assistant-approve"
                        >
                            <Check /> {t('assistant.approval.approve')}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={running}
                            onClick={() => decide(callId, false)}
                            data-testid="assistant-deny"
                        >
                            <X /> {t('assistant.approval.deny')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * The privacy declaration of an extension a call installs: approving the
 * call accepts it for the workspace, as the Market's install button does.
 */
function PrivacyNotice({ ext }: { ext: AssistantExtensionNotice }) {
    const t = useT();
    const p = ext.privacy;
    return (
        <div
            className="grid gap-1.5 rounded-lg border bg-background p-2.5 text-xs"
            data-testid="assistant-extension-privacy"
        >
            <p className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="size-3.5 text-primary" />
                {t('assistant.approval.privacy', {
                    name: ext.name,
                    version: p.version,
                })}
            </p>
            <p>
                <span className="font-medium">{t('market.privacy.role')}:</span>{' '}
                {p.role}
            </p>
            <p>
                <span className="font-medium">
                    {t('market.privacy.flows')}:
                </span>{' '}
                {p.flows.length === 0
                    ? t('market.privacy.noFlows')
                    : p.flows
                          .map(
                              (f) =>
                                  `${f.purpose} (${f.data.join(', ')}${f.destination ? ` → ${f.destination}` : ''})`,
                          )
                          .join('; ')}
            </p>
            {p.stored.length > 0 && (
                <p>
                    <span className="font-medium">
                        {t('market.privacy.stored')}:
                    </span>{' '}
                    {p.stored
                        .map(
                            (s) =>
                                `${s.purpose ?? s.data.join(', ')} (${t(`market.privacy.forms.${s.form}` as MessageKey)}, ${t(`market.privacy.retention.${s.retention}` as MessageKey)})`,
                        )
                        .join('; ')}
                </p>
            )}
            {p.not_done.length > 0 && (
                <p>
                    <span className="font-medium">
                        {t('market.privacy.notDone')}:
                    </span>{' '}
                    {p.not_done.join('; ')}
                </p>
            )}
            <p>
                <span className="font-medium">
                    {t('market.privacy.responsibility')}:
                </span>{' '}
                {p.responsibility}
            </p>
            <p className="text-muted-foreground">
                {p.subprocessor
                    ? t('market.privacy.subprocessor')
                    : t('market.privacy.noSubprocessor')}{' '}
                {t('assistant.approval.privacyAccept')}
            </p>
            <Link
                href={`/market/${encodeURIComponent(ext.key)}`}
                target="_blank"
                className="font-medium text-primary underline-offset-4 hover:underline"
                data-testid="assistant-extension-privacy-link"
            >
                {t('assistant.approval.privacyFull')}
            </Link>
        </div>
    );
}

// ── Messages ──────────────────────────────────────────────────────────────

const NO_FILES: AssistantFile[] = [];

function UserMessage() {
    const files = useAuiState(
        (s) =>
            (s.message.metadata.custom.files as AssistantFile[] | undefined) ??
            NO_FILES,
    );
    const wrote = useAuiState((s) =>
        s.message.content.some((c) => c.type === 'text' && c.text !== ''),
    );
    return (
        <MessagePrimitive.Root
            className="flex flex-col items-end py-2"
            data-testid="assistant-user-message"
        >
            <SentFiles files={files} />
            {wrote && (
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
                    <MessagePrimitive.Parts />
                </div>
            )}
        </MessagePrimitive.Root>
    );
}

/**
 * Sends the message. Files alone are a message too, which the composer's own
 * button does not know.
 */
function SendButton({
    busy,
    withFiles,
    onFiles,
}: {
    busy: boolean;
    withFiles: boolean;
    onFiles: () => void;
}) {
    const t = useT();
    const empty = useAuiState((s) => s.composer.text.trim() === '');
    const props = {
        size: 'icon' as const,
        className: 'rounded-xl',
        'aria-label': t('assistant.send'),
        'data-testid': 'assistant-send',
        children: <ArrowUp />,
    };
    if (busy) return <Button type="button" {...props} disabled />;
    if (empty && withFiles)
        return <Button type="button" {...props} onClick={onFiles} />;
    return (
        <ComposerPrimitive.Send asChild>
            <Button {...props} />
        </ComposerPrimitive.Send>
    );
}

function AssistantMessageView() {
    const t = useT();
    return (
        <MessagePrimitive.Root
            className="group flex gap-2.5 py-2"
            data-testid="assistant-message"
        >
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
                <OraLogo className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
                {/* "Thinking" only before the first part arrives: a tool
                    card waiting for approval ends a message too. */}
                <MessagePrimitive.Parts
                    unstable_showEmptyOnNonTextEnd={false}
                    components={{
                        Text: MarkdownText,
                        tools: { Fallback: PartView },
                        Empty: () => (
                            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                                <Spinner className="size-3.5" />
                                {t('assistant.thinking')}
                            </span>
                        ),
                    }}
                />
            </div>
        </MessagePrimitive.Root>
    );
}

// ── The chat ──────────────────────────────────────────────────────────────

/** Codes of a failed run the panel explains. */
const KNOWN_ERRORS = [
    'AI_CREDITS_EXHAUSTED',
    'AI_BUDGET_EXCEEDED',
    'AI_BUSY',
    'AI_REFUSED',
    'AI_DISABLED',
    'ASSISTANT_BUSY',
    'ASSISTANT_RATE_LIMITED',
    'ASSISTANT_NOT_CONFIGURED',
    'ASSISTANT_QUESTION_CLOSED',
    'ASSISTANT_FILE_READING',
];

const UNAVAILABLE_LINK: Record<string, string> = {
    ai_disabled: '/settings/ai',
    budget_exceeded: '/settings/ai',
    credits_exhausted: '/settings/plan',
    not_in_plan: '/settings/plan',
};

const THREAD_KEY = 'messora:assistant-thread';
const THREAD_PARAM = 'chat';

/** The page keeps the open chat in its address, both views in the browser. */
function rememberThread(id: string | null, inAddress: boolean) {
    try {
        if (id) localStorage.setItem(THREAD_KEY, id);
        else localStorage.removeItem(THREAD_KEY);
    } catch {
        // storage unavailable: the address still has it
    }
    if (!inAddress) return;
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(THREAD_PARAM, id);
    else url.searchParams.delete(THREAD_PARAM);
    window.history.replaceState(null, '', url);
}

function rememberedThread(fromAddress: boolean): string | null {
    const named = fromAddress
        ? new URLSearchParams(window.location.search).get(THREAD_PARAM)
        : null;
    if (named) return named;
    try {
        return localStorage.getItem(THREAD_KEY);
    } catch {
        return null;
    }
}

const SUGGESTION_ICONS: Record<SuggestionKey, LucideIcon> = {
    unread: Inbox,
    contacts: BookUser,
    templates: FileText,
    campaigns: Megaphone,
    extensions: Puzzle,
    installedExtensions: Puzzle,
    aiProfiles: Bot,
    aiProfileHandoff: Users,
    supportTickets: LifeBuoy,
    supportWaiting: LifeBuoy,
};

/**
 * The assistant: chats of the member, a streamed answer with markdown, its
 * steps, charts, tables and questions, approve/deny for write tools,
 * suggested first questions. It
 * fills the side sheet (compact) and the /assistant page.
 */
export function AssistantChat({
    userName,
    compact = false,
    focus = true,
    initialPrompt,
    onPromptUsed,
    header,
}: {
    userName: string;
    compact?: boolean;
    /** Puts the cursor in the field when the chat appears. */
    focus?: boolean;
    /** A question to send right away (the command palette). */
    initialPrompt?: string | null;
    onPromptUsed?: () => void;
    header?: (threads: ReactNode) => ReactNode;
}) {
    const t = useT();
    const locale = useLocale();
    const pathname = usePathname();
    const ask = useConfirm();
    const [info, setInfo] = useState<AssistantInfo | null>(null);
    const [threads, setThreads] = useState<AssistantThread[]>([]);
    const [threadId, setThreadId] = useState<string | null>(null);
    const [live, setLive] = useState<LiveState>({
        messages: [],
        streaming: null,
        error: null,
    });
    const [running, setRunning] = useState(false);
    // The open chat is being read: nothing can be sent into it yet.
    const [loading, setLoading] = useState(false);
    const [renaming, setRenaming] = useState<AssistantThread | null>(null);
    const abort = useRef<AbortController | null>(null);
    const given = useGivenFiles({
        max: info?.limits.max_files ?? 0,
        bytes: info?.limits.max_file_bytes ?? 0,
        readsImages: info?.reads_images,
    });
    const takesFiles = !!info?.available && !!info.limits.max_files;

    // The top bar's icon shows what this chat does. Closing the chat ends its
    // run; a change that waits for approval goes on waiting.
    const available = info ? info.available : null;
    const failed = live.error?.code ?? null;
    useEffect(() => {
        tellOra(
            chatFacts({
                available,
                running,
                error: failed,
                messages: live.messages,
            }),
        );
    }, [available, running, failed, live.messages]);
    useEffect(() => () => tellOra({ working: false, problem: false }), []);

    const loadThreads = useCallback(async () => {
        const r = await listAssistantThreadsAction();
        if (r.ok) setThreads(r.data);
    }, []);

    useEffect(() => {
        let alive = true;
        void (async () => {
            const [i] = await Promise.all([
                assistantInfoAction(),
                loadThreads(),
            ]);
            if (alive && i.ok) setInfo(i.data);
        })();
        return () => {
            alive = false;
            abort.current?.abort();
        };
    }, [loadThreads]);

    /** Makes a chat the open one; a reload and the other view find it. */
    const select = useCallback(
        (id: string | null) => {
            setThreadId(id);
            rememberThread(id, !compact);
        },
        [compact],
    );

    const opening = useRef(0);
    const openThread = useCallback(
        async (id: string | null, restored = false) => {
            const turn = ++opening.current;
            abort.current?.abort();
            select(id);
            setLive({ messages: [], streaming: null, error: null });
            setLoading(!!id);
            if (!id) return;
            const r = await getAssistantThreadAction(id);
            if (turn !== opening.current) return; // another chat since
            setLoading(false);
            if (r.ok) {
                setLive({
                    messages: r.data.messages,
                    streaming: null,
                    error: null,
                });
                return;
            }
            // A remembered chat may be deleted, or another workspace's or
            // person's: start a new one without a word.
            if (r.code === 'NOT_FOUND') select(null);
            if (!restored) notify(r);
        },
        [select],
    );

    // The chat that was open before a reload, or in the other view.
    const restore = useRef(!initialPrompt);
    useEffect(() => {
        if (!restore.current) return;
        restore.current = false;
        const id = rememberedThread(!compact);
        if (id) queueMicrotask(() => void openThread(id, true));
    }, [compact, openThread]);

    /** Runs one request of the assistant and folds its events in. */
    const stream = useCallback(async (url: string, body: unknown) => {
        const ctrl = new AbortController();
        abort.current = ctrl;
        let worked = false;
        setRunning(true);
        let ended = false;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'text/event-stream',
                },
                body: JSON.stringify(body),
                signal: ctrl.signal,
                cache: 'no-store',
            });
            const type = res.headers.get('content-type') ?? '';
            if (!type.startsWith('text/event-stream') || !res.body) {
                const j = (await res.json().catch(() => null)) as {
                    error?: { code?: string; message?: string };
                } | null;
                const code = j?.error?.code ?? 'generic';
                setLive((s) => ({
                    ...s,
                    messages: s.messages.filter(
                        (m) => !m.id.startsWith('local-'),
                    ),
                    error: { code, message: j?.error?.message ?? '' },
                }));
                return;
            }
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buf = '';
            for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                buf += decoder.decode(value, { stream: true });
                const { events, rest } = parseEvents(buf);
                buf = rest;
                // A question at the end is no finished work.
                ended ||= events.some(
                    (e) =>
                        e.event === 'done' &&
                        e.data.message.status === 'complete' &&
                        !e.data.message.parts.some(
                            (p) => p.question?.state === 'open',
                        ),
                );
                if (events.length) setLive((s) => events.reduce(applyEvent, s));
                worked ||= events.some(
                    (e) => e.event === 'done' && finishedWork(e.data.message),
                );
            }
        } catch {
            if (!ctrl.signal.aborted)
                setLive((s) => ({
                    ...s,
                    streaming: null,
                    error: { code: 'network', message: '' },
                }));
        } finally {
            if (abort.current === ctrl) abort.current = null;
            setRunning(false);
            setLive((s) => ({ ...s, streaming: null }));
            if (ended) oraDone();
            // A moment later the answer stands on the screen.
            if (worked && !ctrl.signal.aborted)
                setTimeout(assistantWorked, 1000);
        }
    }, []);

    const send = useCallback(
        async (text: string, fresh = false) => {
            const body = text.trim();
            // A question of the palette leaves waiting files alone.
            const withFiles = !fresh && given.sendable;
            if (!body && !withFiles) return;
            if (!fresh && (running || loading || given.busy)) return;
            let id = fresh ? null : threadId;
            if (!id) {
                const r = await createAssistantThreadAction();
                if (!notify(r)) return;
                id = r.data.id;
                select(id);
            }
            const files = withFiles ? given.take() : [];
            setLive((s) => ({
                ...s,
                error: null,
                messages: [
                    ...s.messages,
                    {
                        id: `local-${Date.now()}`,
                        role: 'user',
                        status: 'complete',
                        parts: [
                            ...files.map((file) => ({
                                type: 'file' as const,
                                id: file.id,
                                file,
                            })),
                            ...(body
                                ? [{ type: 'text' as const, text: body }]
                                : []),
                        ],
                        created_at: new Date().toISOString(),
                        error_code: null,
                        usage: {
                            input_tokens: null,
                            output_tokens: null,
                            credits: 0,
                            steps: 0,
                            tool_calls: 0,
                        },
                    },
                ],
            }));
            await stream(`/bff/assistant/threads/${id}/messages`, {
                text: body,
                ...(files.length ? { file_ids: files.map((f) => f.id) } : {}),
                locale: contentLocale(locale),
                file_locale: locale,
                page: pathname,
            });
            void loadThreads();
        },
        [
            running,
            loading,
            threadId,
            select,
            stream,
            locale,
            pathname,
            loadThreads,
            given,
        ],
    );

    const decide = useCallback(
        (callId: string, approve: boolean) => {
            if (!threadId || running) return;
            void stream(
                `/bff/assistant/threads/${threadId}/tool-calls/${encodeURIComponent(callId)}`,
                { approve, locale: contentLocale(locale), file_locale: locale },
            );
        },
        [threadId, running, stream, locale],
    );

    const answer = useCallback(
        (questionId: string, optionIds: string[], other: string) => {
            if (!threadId || running) return;
            void stream(
                `/bff/assistant/threads/${threadId}/questions/${encodeURIComponent(questionId)}/answer`,
                {
                    option_ids: optionIds,
                    ...(other ? { other } : {}),
                    locale: contentLocale(locale),
                    file_locale: locale,
                    page: pathname,
                },
            );
        },
        [threadId, running, stream, locale, pathname],
    );

    const cancel = useCallback(async () => {
        abort.current?.abort();
        // The API keeps what was produced and marks the turn cancelled.
        if (threadId) {
            setTimeout(() => void openThread(threadId), 400);
        }
    }, [threadId, openThread]);

    // A question handed over by the command palette.
    const sent = useRef<string | null>(null);
    useEffect(() => {
        if (
            !initialPrompt ||
            !info?.available ||
            sent.current === initialPrompt
        )
            return;
        sent.current = initialPrompt;
        void openThread(null).then(() => send(initialPrompt, true));
        onPromptUsed?.();
    }, [initialPrompt, info, openThread, send, onPromptUsed]);

    // The page answers the palette itself (the side panel is not there).
    useEffect(() => {
        if (compact || !info?.available) return;
        const onOpen = (e: Event) => {
            const p = (e as CustomEvent<OpenDetail>).detail?.prompt;
            if (p) void openThread(null).then(() => send(p, true));
        };
        window.addEventListener(OPEN_EVENT, onOpen);
        return () => window.removeEventListener(OPEN_EVENT, onOpen);
    }, [compact, info, openThread, send]);

    const questionsAfter = useQuestionsOfChat(threadId, live.messages, running);
    const converter = useMemo(() => convert(live.streaming), [live.streaming]);
    const runtime = useExternalStoreRuntime<AssistantMessage>({
        messages: live.messages,
        convertMessage: converter,
        isRunning: running,
        isDisabled: !info?.available || loading,
        onNew: async (m: AppendMessage) => {
            const text = m.content
                .map((c) => (c.type === 'text' ? c.text : ''))
                .join('');
            await send(text);
        },
        onCancel: cancel,
    });

    const remove = async (th: AssistantThread) => {
        const ok = await ask({
            title: t('assistant.removeTitle'),
            description: t('assistant.removeBody'),
            confirmLabel: t('assistant.remove'),
            destructive: true,
        });
        if (!ok) return;
        if (notify(await deleteAssistantThreadAction(th.id))) {
            if (th.id === threadId) void openThread(null);
            void loadThreads();
        }
    };

    const suggestions = info ? suggestionsFor(info.tools, compact) : [];
    const title = (th: AssistantThread) =>
        threadTitle(th, t('assistant.untitled'));
    const current = threads.find((x) => x.id === threadId);

    const threadMenu = (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="sm"
                    className="max-w-56 gap-1.5"
                    data-testid="assistant-threads"
                >
                    <History className="size-4" />
                    <span className="truncate">
                        {current ? title(current) : t('assistant.threads')}
                    </span>
                    <ChevronDown className="size-3.5 opacity-60" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
                <DropdownMenuItem onSelect={() => void openThread(null)}>
                    <MessageSquarePlus /> {t('assistant.newChat')}
                </DropdownMenuItem>
                {threads.length === 0 && (
                    <p className="px-2 py-3 text-xs text-muted-foreground">
                        {t('assistant.noThreads')}
                    </p>
                )}
                {threads.slice(0, 30).map((th) => (
                    <DropdownMenuItem
                        key={th.id}
                        onSelect={() => void openThread(th.id)}
                        className={cn(th.id === threadId && 'bg-accent')}
                    >
                        <span className="truncate">{title(th)}</span>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );

    const sidebar = (
        <aside className="hidden w-64 shrink-0 flex-col border-r lg:flex">
            <div className="p-3">
                <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => void openThread(null)}
                    data-testid="assistant-new"
                >
                    <MessageSquarePlus /> {t('assistant.newChat')}
                </Button>
            </div>
            <p className="px-4 pb-1 text-xs font-medium text-muted-foreground">
                {t('assistant.threads')}
            </p>
            <ul
                className="flex-1 overflow-y-auto px-2 pb-3"
                data-testid="assistant-thread-list"
            >
                {threads.length === 0 && (
                    <li className="px-2 py-3 text-xs text-muted-foreground">
                        {t('assistant.noThreads')}
                    </li>
                )}
                {threads.map((th) => (
                    <li key={th.id} className="group/item relative">
                        <button
                            type="button"
                            onClick={() => void openThread(th.id)}
                            className={cn(
                                'w-full truncate rounded-lg px-2.5 py-2 pr-8 text-left text-sm hover:bg-accent',
                                th.id === threadId && 'bg-accent font-medium',
                            )}
                        >
                            {title(th)}
                        </button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    aria-label={t('assistant.rename')}
                                    className="absolute top-1.5 right-1 rounded-md p-1 text-muted-foreground opacity-0 group-hover/item:opacity-100 hover:bg-background focus-visible:opacity-100"
                                >
                                    <MoreHorizontal className="size-4" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onSelect={() => setRenaming(th)}
                                >
                                    <Pencil /> {t('assistant.rename')}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => void remove(th)}
                                >
                                    <Trash2 /> {t('assistant.remove')}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </li>
                ))}
            </ul>
        </aside>
    );

    const unavailable =
        info && !info.available && info.reason ? info.reason : null;
    const errorText = live.error
        ? KNOWN_ERRORS.includes(live.error.code)
            ? t(`assistant.errors.${live.error.code}` as MessageKey)
            : live.error.code === 'network'
              ? t('assistant.errors.network')
              : t('assistant.errors.generic')
        : null;
    const lastAssistant = [...live.messages]
        .reverse()
        .find((m) => m.role === 'assistant');

    return (
        <Ctx.Provider value={{ decide, answer, running }}>
            <AssistantRuntimeProvider runtime={runtime}>
                <DropArea
                    enabled={takesFiles}
                    onFiles={given.add}
                    className={cn(
                        'flex min-h-0 flex-1 overflow-hidden',
                        !compact && 'rounded-2xl border bg-card',
                    )}
                    data-testid="assistant-chat"
                >
                    {!compact && sidebar}
                    <ThreadPrimitive.Root className="flex min-w-0 flex-1 flex-col">
                        {header ? (
                            header(threadMenu)
                        ) : (
                            <div className="flex items-center gap-2 border-b px-3 py-2 lg:hidden">
                                {threadMenu}
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="ml-auto"
                                    aria-label={t('assistant.newChat')}
                                    onClick={() => void openThread(null)}
                                >
                                    <MessageSquarePlus />
                                </Button>
                            </div>
                        )}
                        <QuestionsInChat />
                        <ThreadPrimitive.Viewport className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4">
                            <ThreadPrimitive.Empty>
                                {loading ? (
                                    <div className="flex flex-1 items-center justify-center">
                                        <Spinner className="size-5 text-muted-foreground" />
                                    </div>
                                ) : (
                                    <div
                                        className={cn(
                                            'mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 py-6',
                                            compact
                                                ? 'justify-end'
                                                : 'justify-center',
                                        )}
                                    >
                                        <div
                                            className={cn(
                                                'grid gap-2',
                                                !compact && 'text-center',
                                            )}
                                        >
                                            {!compact && (
                                                <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted">
                                                    <OraLogo className="size-7" />
                                                </span>
                                            )}
                                            <h2 className="text-xl font-semibold tracking-tight text-balance">
                                                {t('assistant.welcome.title', {
                                                    name:
                                                        userName.split(
                                                            ' ',
                                                        )[0] ?? userName,
                                                })}
                                            </h2>
                                            <p className="text-sm text-muted-foreground">
                                                {t(
                                                    compact
                                                        ? 'assistant.welcome.short'
                                                        : 'assistant.welcome.body',
                                                )}
                                            </p>
                                        </div>
                                        {info?.available && (
                                            <Suggestions
                                                keys={suggestions}
                                                compact={compact}
                                            />
                                        )}
                                    </div>
                                )}
                            </ThreadPrimitive.Empty>
                            <div className="mx-auto w-full max-w-3xl">
                                <ThreadPrimitive.Messages>
                                    {({ message }) => (
                                        <>
                                            {message.role === 'user' ? (
                                                <UserMessage />
                                            ) : (
                                                <AssistantMessageView />
                                            )}
                                            {questionsAfter(message.id)}
                                        </>
                                    )}
                                </ThreadPrimitive.Messages>
                                {lastAssistant &&
                                    !running &&
                                    lastAssistant.usage.credits > 0 && (
                                        <p className="pb-2 pl-10 text-[11px] text-muted-foreground">
                                            {t('assistant.usage', {
                                                credits: formatCredits(
                                                    lastAssistant.usage.credits,
                                                    locale,
                                                ),
                                            })}
                                            {lastAssistant.status ===
                                                'cancelled' &&
                                                ` · ${t('assistant.status.cancelled')}`}
                                            {lastAssistant.error_code ===
                                                'MAX_STEPS' &&
                                                ` · ${t('assistant.status.maxSteps')}`}
                                        </p>
                                    )}
                                {lastAssistant && (
                                    <FeedbackPlace hidden={running} />
                                )}
                            </div>
                            <div className="min-h-4 flex-1" />
                            <ThreadPrimitive.ViewportFooter className="sticky bottom-0 mx-auto w-full max-w-3xl bg-gradient-to-t from-card via-card to-transparent pt-2 pb-3">
                                {errorText && (
                                    <p
                                        role="alert"
                                        className="mb-2 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                                        data-testid="assistant-error"
                                    >
                                        <TriangleAlert className="size-3.5 shrink-0" />
                                        {errorText}
                                    </p>
                                )}
                                {unavailable ? (
                                    <div
                                        className="grid gap-1.5 rounded-xl border bg-muted/40 p-3 text-sm"
                                        data-testid="assistant-unavailable"
                                        data-reason={unavailable}
                                    >
                                        <p className="flex items-center gap-2 font-medium">
                                            <Lock className="size-4 text-muted-foreground" />
                                            {t(
                                                `assistant.unavailable.${unavailable}.title` as MessageKey,
                                            )}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {t(
                                                `assistant.unavailable.${unavailable}.body` as MessageKey,
                                            )}
                                        </p>
                                        {UNAVAILABLE_LINK[unavailable] && (
                                            <Button
                                                asChild
                                                size="sm"
                                                variant="outline"
                                                className="w-fit"
                                            >
                                                <Link
                                                    href={
                                                        UNAVAILABLE_LINK[
                                                            unavailable
                                                        ]
                                                    }
                                                >
                                                    {t(
                                                        `assistant.unavailable.${unavailable}.action` as MessageKey,
                                                    )}
                                                </Link>
                                            </Button>
                                        )}
                                    </div>
                                ) : (
                                    <ComposerPrimitive.Root className="rounded-2xl border bg-background p-2 shadow-xs focus-within:ring-3 focus-within:ring-ring/30">
                                        <GivenFiles
                                            files={given.files}
                                            onRemove={given.remove}
                                        />
                                        {given.blind && (
                                            <p
                                                className="mb-2 flex items-start gap-1.5 rounded-lg bg-warning/10 px-2.5 py-2 text-xs"
                                                data-testid="assistant-blind"
                                            >
                                                <TriangleAlert className="mt-px size-3.5 shrink-0 text-warning" />
                                                {t('assistant.files.blind')}
                                            </p>
                                        )}
                                        <div className="flex items-end gap-1.5">
                                            {takesFiles && (
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="shrink-0 rounded-xl text-muted-foreground"
                                                    aria-label={t(
                                                        'assistant.files.add',
                                                    )}
                                                    title={t(
                                                        'assistant.files.add',
                                                    )}
                                                    disabled={
                                                        given.files.length >=
                                                        (info?.limits
                                                            .max_files ?? 0)
                                                    }
                                                    onClick={() =>
                                                        chooseFiles(given.add)
                                                    }
                                                    data-testid="assistant-attach"
                                                >
                                                    <Paperclip />
                                                </Button>
                                            )}
                                            <ComposerPrimitive.Input
                                                submitMode={
                                                    given.busy
                                                        ? 'none'
                                                        : 'enter'
                                                }
                                                onPaste={(e) => {
                                                    const files = [
                                                        ...e.clipboardData
                                                            .files,
                                                    ];
                                                    if (
                                                        !takesFiles ||
                                                        !files.length
                                                    )
                                                        return;
                                                    e.preventDefault();
                                                    given.add(files);
                                                }}
                                                autoFocus={focus}
                                                rows={1}
                                                maxRows={8}
                                                maxLength={
                                                    info?.limits
                                                        .max_message_length ??
                                                    4000
                                                }
                                                placeholder={t(
                                                    'assistant.placeholder',
                                                )}
                                                aria-label={t(
                                                    'assistant.placeholder',
                                                )}
                                                data-testid="assistant-input"
                                                className="max-h-48 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
                                            />
                                            <ThreadPrimitive.If running={false}>
                                                <SendButton
                                                    busy={given.busy}
                                                    withFiles={given.sendable}
                                                    onFiles={() =>
                                                        void send('')
                                                    }
                                                />
                                            </ThreadPrimitive.If>
                                            <ThreadPrimitive.If running>
                                                <ComposerPrimitive.Cancel
                                                    asChild
                                                >
                                                    <Button
                                                        size="icon"
                                                        variant="outline"
                                                        className="rounded-xl"
                                                        aria-label={t(
                                                            'assistant.stop',
                                                        )}
                                                        data-testid="assistant-stop"
                                                    >
                                                        <Square className="fill-current" />
                                                    </Button>
                                                </ComposerPrimitive.Cancel>
                                            </ThreadPrimitive.If>
                                        </div>
                                    </ComposerPrimitive.Root>
                                )}
                                <p className="mt-1.5 px-1 text-center text-[11px] text-muted-foreground">
                                    {t('assistant.disclaimer')}
                                </p>
                            </ThreadPrimitive.ViewportFooter>
                        </ThreadPrimitive.Viewport>
                    </ThreadPrimitive.Root>
                </DropArea>
                <RenameDialog
                    thread={renaming}
                    onClose={() => setRenaming(null)}
                    onDone={() => {
                        setRenaming(null);
                        void loadThreads();
                    }}
                />
            </AssistantRuntimeProvider>
        </Ctx.Provider>
    );
}

/**
 * First questions. The side panel shows them as short labels side by side
 * (the question is the tooltip), the page as cards with the question.
 */
function Suggestions({
    keys,
    compact,
}: {
    keys: SuggestionKey[];
    compact: boolean;
}) {
    const t = useT();
    if (keys.length === 0) return null;
    return (
        <div
            className={
                compact ? 'flex flex-wrap gap-1.5' : 'grid gap-2 sm:grid-cols-2'
            }
        >
            {keys.map((k) => {
                const Icon = SUGGESTION_ICONS[k];
                const title = t(
                    `assistant.suggestions.${k}.title` as MessageKey,
                );
                const prompt = t(
                    `assistant.suggestions.${k}.prompt` as MessageKey,
                );
                return (
                    <ThreadPrimitive.Suggestion
                        key={k}
                        prompt={prompt}
                        send
                        title={compact ? prompt : undefined}
                        data-testid="assistant-suggestion"
                        className={cn(
                            'border bg-background text-left transition-colors hover:border-primary/40 hover:bg-accent',
                            compact
                                ? 'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium'
                                : 'flex items-start gap-3 rounded-xl p-3 text-sm',
                        )}
                    >
                        <Icon
                            className={cn(
                                'shrink-0 text-primary',
                                compact ? 'size-3.5' : 'mt-0.5 size-4',
                            )}
                            aria-hidden
                        />
                        {compact ? (
                            title
                        ) : (
                            <span>
                                <span className="block font-medium">
                                    {title}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {prompt}
                                </span>
                            </span>
                        )}
                    </ThreadPrimitive.Suggestion>
                );
            })}
        </div>
    );
}

function RenameDialog({
    thread,
    onClose,
    onDone,
}: {
    thread: AssistantThread | null;
    onClose: () => void;
    onDone: () => void;
}) {
    const t = useT();
    const [title, setTitle] = useState('');
    const [last, setLast] = useState<string | null>(null);
    if (thread && thread.id !== last) {
        setLast(thread.id);
        setTitle(thread.title);
    }
    return (
        <Dialog open={!!thread} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{t('assistant.renameTitle')}</DialogTitle>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={async (e) => {
                        e.preventDefault();
                        if (!thread) return;
                        if (
                            notify(
                                await renameAssistantThreadAction(
                                    thread.id,
                                    title,
                                ),
                            )
                        )
                            onDone();
                    }}
                >
                    <Input
                        aria-label={t('assistant.renameLabel')}
                        value={title}
                        maxLength={200}
                        onChange={(e) => setTitle(e.target.value)}
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button type="submit">{t('common.save')}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

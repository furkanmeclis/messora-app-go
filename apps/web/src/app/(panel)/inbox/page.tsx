import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { cn } from '@/lib/utils';
import { api, ApiError } from '@/lib/server/api';
import { can, requireMe } from '@/lib/server/auth';
import type {
    AIDraft,
    Contact,
    Conversation,
    ConversationActivity,
    ConversationAutomationRun,
    ConversationEvent,
    ConversationHandoff,
    ConversationNote,
    InboxMessage,
    Note,
    QuickReply,
    Template,
} from '@/lib/types';
import {
    activeFilters,
    inboxApiQuery,
    inboxParams,
    parseInboxFilters,
} from '@/lib/inbox-filters';
import { ConversationList, Thread } from './inbox-client';
import { InboxFilters } from './inbox-filters';
import { DisconnectedBanner } from './disconnected-banner';
import { InboxRealtime } from './inbox-realtime';
import { TeamWorkload } from './team-workload';
import {
    InboxDepartmentsProvider,
    type InboxDepartments,
} from './departments-context';
import type { Schemas } from '@/lib/types';
import { loadDepartments } from '../departments/data';

/** Departments mode for the inbox, null outside it (or without access). */
async function loadInboxDepartments(
    me: Awaited<ReturnType<typeof requireMe>>,
): Promise<InboxDepartments | null> {
    if (!can(me, 'departments.read')) return null;
    try {
        const list = await loadDepartments();
        if (!list) return null;
        const settings = (
            await api<Schemas['DepartmentSettings']>('/departments/settings')
        ).data;
        if (!settings.mode) return null;
        const readAll = can(me, 'conversations.read_all');
        const mine = list.filter((d) => d.my_role).map((d) => d.id);
        return {
            departments: list.map((d) => ({
                id: d.id,
                code: d.code,
                name: d.name,
            })),
            me: { id: me.user.id, departments: mine, readAll },
            canTransfer: can(me, 'conversations.transfer'),
        };
    } catch {
        return null;
    }
}

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('inbox.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Who a conversation can be given to. */
export type Assignee = Schemas['ConversationAssignee'];

export type ThreadData = {
    conversation: Conversation;
    messages: InboxMessage[];
    nextCursor?: string;
    events: ConversationEvent[];
    templates: Template[];
    /** The team's quick replies (the composer's "/" picker). */
    quickReplies: QuickReply[];
    contact?: Contact;
    notes: Note[];
    /** Internal notes of the conversation (never sent to the customer). */
    convNotes: ConversationNote[];
    /** The pending escalation, when one waits for a person. */
    pendingHandoff?: ConversationHandoff;
    drafts: AIDraft[];
    /** What the AI's answers and drafts rest on (the knowledge base). */
    aiSources: Schemas['AIAnswerSource'][];
    canOpenSources: boolean;
    /** Set for members who may open the settings of automatic replies. */
    autoReplySettings?: string;
    activity: ConversationActivity[];
    activityCursor?: string;
    runs: ConversationAutomationRun[];
    /** null without the tickets extension or the right to see them. */
    tickets: Schemas['Ticket'][] | null;
    canManageTickets: boolean;
    /** null without a connected store or the right to see orders. */
    orders: Schemas['StoreOrder'][] | null;
    /** null while SLA is not active. */
    sla: Schemas['SLAStatus'] | null;
};

/** Loads the selected conversation; null when it is not visible. */
async function loadThread(
    id: string,
    perms: string[],
): Promise<ThreadData | null> {
    try {
        const [
            conversation,
            messages,
            events,
            convNotes,
            drafts,
            activity,
            runs,
            tickets,
            orders,
            sla,
            aiSources,
        ] = await Promise.all([
            api<Conversation>(`/conversations/${id}`),
            api<InboxMessage[]>(`/conversations/${id}/messages?limit=50`),
            api<ConversationEvent[]>(`/conversations/${id}/events`),
            api<ConversationNote[]>(`/conversations/${id}/notes`)
                .then((r) => r.data)
                .catch(() => [] as ConversationNote[]),
            api<AIDraft[]>(`/conversations/${id}/ai-drafts?pending=true`)
                .then((r) => r.data)
                .catch(() => [] as AIDraft[]),
            api<ConversationActivity[]>(
                `/conversations/${id}/activity?limit=50`,
            ).catch(() => ({ data: [] as ConversationActivity[] })),
            api<ConversationAutomationRun[]>(
                `/conversations/${id}/automation-runs`,
            )
                .then((r) => r.data)
                .catch(() => [] as ConversationAutomationRun[]),
            perms.includes('tickets.read')
                ? api<Schemas['Ticket'][]>(`/conversations/${id}/tickets`)
                      .then((r) => r.data)
                      .catch(() => null)
                : null,
            perms.includes('commerce.read')
                ? api<Schemas['CustomerOrders']>(`/conversations/${id}/orders`)
                      .then((r) => (r.data.connected ? r.data.orders : null))
                      .catch(() => null)
                : null,
            api<Schemas['SLAStatus']>(`/conversations/${id}/sla`)
                .then((r) => r.data)
                .catch(() => null),
            api<Schemas['AIAnswerSource'][]>(`/conversations/${id}/ai-sources`)
                .then((r) => r.data)
                .catch(() => [] as Schemas['AIAnswerSource'][]),
        ]);
        const pendingId = conversation.data.pending_handoff_id;
        const pendingHandoff = pendingId
            ? await api<ConversationHandoff[]>(`/conversations/${id}/handoffs`)
                  .then((r) => r.data.find((h) => h.id === pendingId))
                  .catch(() => undefined)
            : undefined;
        const contactId = conversation.data.contact.id;
        const [templates, quickReplies, contact, notes] = await Promise.all([
            // Only the templates of the account the conversation's number
            // belongs to can be sent from it.
            perms.includes('templates.read')
                ? api<Template[]>(
                      `/templates?status=APPROVED&account_id=${conversation.data.phone_number.account_id}`,
                  )
                      .then((r) => r.data)
                      .catch(() => [])
                : Promise.resolve([] as Template[]),
            perms.includes('quick_replies.read')
                ? api<QuickReply[]>('/quick-replies')
                      .then((r) => r.data)
                      .catch(() => [] as QuickReply[])
                : Promise.resolve([] as QuickReply[]),
            perms.includes('contacts.read')
                ? api<Contact>(`/contacts/${contactId}`)
                      .then((r) => r.data)
                      .catch(() => undefined)
                : Promise.resolve(undefined),
            perms.includes('contacts.read')
                ? api<Note[]>(`/contacts/${contactId}/notes`)
                      .then((r) => r.data)
                      .catch(() => [])
                : Promise.resolve([] as Note[]),
        ]);
        return {
            conversation: conversation.data,
            messages: messages.data,
            nextCursor: messages.nextCursor,
            events: events.data,
            templates,
            quickReplies,
            contact,
            notes,
            convNotes,
            pendingHandoff,
            drafts,
            aiSources,
            canOpenSources: perms.includes('knowledge.read'),
            autoReplySettings: perms.includes('settings.read')
                ? '/settings/auto-replies'
                : undefined,
            activity: activity.data,
            activityCursor:
                'nextCursor' in activity ? activity.nextCursor : undefined,
            runs,
            tickets,
            orders,
            canManageTickets: perms.includes('tickets.manage'),
            sla,
        };
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
    }
}

export default async function InboxPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requireMe();
    if (!can(me, 'conversations.read') && !can(me, 'conversations.read_all')) {
        redirect('/');
    }
    const t = await getT();
    const sp = await searchParams;
    // "Open conversation" of a contact leads to the chat itself.
    if (sp.contact && UUID.test(sp.contact)) {
        const { data } = await api<Conversation[]>(
            `/conversations?contact_id=${sp.contact}&limit=1`,
        );
        redirect(
            data[0]
                ? `/inbox?status=all&c=${data[0].id}`
                : `/contacts/${sp.contact}`,
        );
    }
    const filters = parseInboxFilters(sp);
    const query = inboxApiQuery(filters);
    // Links in the page keep the UI's own parameters.
    const ui = inboxParams(filters);
    const backHref = ui.toString() ? `/inbox?${ui}` : '/inbox';

    const now = new Date().getTime();
    const selected = sp.c && UUID.test(sp.c) ? sp.c : undefined;
    const [list, thread, users, inboxDepartments] = await Promise.all([
        api<Conversation[]>(`/conversations?${query}`),
        selected ? loadThread(selected, me.permissions) : Promise.resolve(null),
        can(me, 'conversations.reply')
            ? api<Assignee[]>('/conversations/assignees')
                  .then((r) => r.data)
                  .catch(() => [] as Assignee[])
            : Promise.resolve([] as Assignee[]),
        loadInboxDepartments(me),
    ]);
    return (
        <InboxDepartmentsProvider value={inboxDepartments}>
            <InboxRealtime selected={thread ? selected : undefined} />
            {/* Full-bleed: fills the content area below the top bar, edge to
                edge (the panel's padding is cancelled). */}
            <div className="-m-4 flex h-[calc(100dvh-var(--topbar-h))] min-h-72 flex-col overflow-hidden bg-card md:-m-6 xl:-mx-8">
                <DisconnectedBanner
                    conversations={
                        thread ? [...list.data, thread.conversation] : list.data
                    }
                    canManage={can(me, 'channels.manage')}
                />
                <div className="grid min-h-0 flex-1 lg:grid-cols-[22rem_1fr]">
                    <section
                        aria-label={t('inbox.conversations')}
                        className={cn(
                            'flex min-h-0 min-w-0 flex-col border-r',
                            selected && 'hidden lg:flex',
                        )}
                    >
                        <InboxFilters
                            title={t('inbox.title')}
                            team={
                                can(me, 'conversations.assign') && (
                                    <TeamWorkload
                                        me={me.user.id}
                                        readAll={can(
                                            me,
                                            'conversations.read_all',
                                        )}
                                    />
                                )
                            }
                            people={
                                can(me, 'conversations.read_all') ? users : []
                            }
                            filters={filters}
                        />
                        <ConversationList
                            key={query.toString()}
                            initial={list.data}
                            initialCursor={list.nextCursor}
                            query={ui.toString()}
                            filtered={
                                !!filters.q ||
                                !!filters.assignee ||
                                filters.unread ||
                                filters.waiting ||
                                filters.overdue ||
                                activeFilters(filters).length > 0
                            }
                            search={filters.q}
                            narrowed={
                                !!filters.assignee ||
                                filters.unread ||
                                filters.waiting ||
                                filters.overdue ||
                                activeFilters({ ...filters, q: '' }).length > 0
                            }
                            selected={selected}
                            waiting={filters.waiting}
                            overdue={filters.overdue}
                            canReply={can(me, 'conversations.reply')}
                            me={me.user.id}
                            now={now}
                        />
                    </section>
                    <section
                        aria-label={t('inbox.conversation')}
                        className={cn(
                            'min-h-0 min-w-0',
                            !selected && 'hidden lg:block',
                        )}
                    >
                        <Thread
                            key={selected ?? 'none'}
                            selected={selected}
                            data={thread}
                            me={me.user.id}
                            meName={me.user.name}
                            users={users}
                            readAll={can(me, 'conversations.read_all')}
                            canReply={can(me, 'conversations.reply')}
                            canAssign={can(me, 'conversations.assign')}
                            canNote={can(me, 'contacts.update')}
                            backHref={backHref}
                            focus={sp.m && UUID.test(sp.m) ? sp.m : undefined}
                        />
                    </section>
                </div>
            </div>
        </InboxDepartmentsProvider>
    );
}

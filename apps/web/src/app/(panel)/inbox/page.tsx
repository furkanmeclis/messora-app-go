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
    User,
} from '@/lib/types';
import { ConversationList, InboxFilters, Thread } from './inbox-client';
import { DisconnectedBanner } from './disconnected-banner';
import { InboxRealtime } from './inbox-realtime';
import { DepartmentSidebar } from './department-sidebar';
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
    activity: ConversationActivity[];
    activityCursor?: string;
    runs: ConversationAutomationRun[];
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
            activity: activity.data,
            activityCursor:
                'nextCursor' in activity ? activity.nextCursor : undefined,
            runs,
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
    const status =
        sp.status === 'all'
            ? 'all'
            : sp.status === 'closed'
              ? 'closed'
              : 'open';
    const assignee =
        sp.assignee === 'me' || sp.assignee === 'unassigned' ? sp.assignee : '';
    const q = (sp.q ?? '').trim().slice(0, 100);
    const unread = sp.unread === '1' || sp.unread === 'true';
    const ai = sp.ai === 'ai' || sp.ai === 'waiting_human' ? sp.ai : '';
    const department =
        sp.department && UUID.test(sp.department) ? sp.department : '';
    const win =
        sp.window === 'open' ||
        sp.window === 'closing' ||
        sp.window === 'closed'
            ? sp.window
            : '';
    const query = new URLSearchParams();
    if (ai) query.set('ai', ai);
    if (win) query.set('window', win);
    if (department) query.set('department_id', department);
    if (status !== 'all') query.set('status', status);
    if (assignee) query.set('assignee', assignee);
    if (unread) query.set('unread', 'true');
    if (q) query.set('q', q);
    // Links in the page keep the UI's own parameters.
    const ui = new URLSearchParams();
    if (status !== 'open') ui.set('status', status);
    if (assignee) ui.set('assignee', assignee);
    if (unread) ui.set('unread', '1');
    if (q) ui.set('q', q);
    if (ai) ui.set('ai', ai);
    if (win) ui.set('window', win);
    if (department) ui.set('department', department);
    const backHref = ui.toString() ? `/inbox?${ui}` : '/inbox';

    const selected = sp.c && UUID.test(sp.c) ? sp.c : undefined;
    const [list, thread, users, inboxDepartments] = await Promise.all([
        api<Conversation[]>(`/conversations?${query}&limit=50`),
        selected ? loadThread(selected, me.permissions) : Promise.resolve(null),
        can(me, 'users.manage') && can(me, 'conversations.assign')
            ? api<User[]>('/users')
                  .then((r) => r.data.filter((u) => u.status === 'active'))
                  .catch(() => [] as User[])
            : Promise.resolve([] as User[]),
        loadInboxDepartments(me),
    ]);
    // The department chips keep the other filters.
    const chipQuery = new URLSearchParams(ui);
    chipQuery.delete('department');

    return (
        <InboxDepartmentsProvider value={inboxDepartments}>
            <InboxRealtime selected={thread ? selected : undefined} />
            {/* Full-bleed: fills the content area below the top bar, edge to
                edge (the panel's padding is cancelled). */}
            <div className="-m-4 flex h-[calc(100svh-var(--topbar-h))] min-h-[28rem] flex-col overflow-hidden bg-card md:-m-6 xl:-mx-8">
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
                            unreadTotal={list.data.reduce(
                                (n, c) => n + c.unread_count,
                                0,
                            )}
                            status={status}
                            assignee={assignee}
                            unread={unread}
                            ai={ai}
                            window={win}
                            q={q}
                        />
                        <DepartmentSidebar
                            selected={department || undefined}
                            query={chipQuery.toString()}
                        />
                        <ConversationList
                            key={query.toString()}
                            initial={list.data}
                            initialCursor={list.nextCursor}
                            query={ui.toString()}
                            selected={selected}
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
                            users={users.map((u) => ({
                                id: u.id,
                                name: u.name,
                            }))}
                            canReply={can(me, 'conversations.reply')}
                            canAssign={can(me, 'conversations.assign')}
                            canNote={can(me, 'contacts.update')}
                            backHref={backHref}
                        />
                    </section>
                </div>
            </div>
        </InboxDepartmentsProvider>
    );
}

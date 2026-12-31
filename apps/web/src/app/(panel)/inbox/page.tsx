import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requireMe } from '@/lib/server/auth';
import {
    loadThread,
    partsWithout,
    autoReplySettings,
} from '@/lib/server/inbox';
import type { Conversation } from '@/lib/types';
import {
    activeFilters,
    inboxApiQuery,
    inboxParams,
    parseInboxFilters,
} from '@/lib/inbox-filters';
import { ConversationList, Thread } from './inbox-client';
import { InboxFilters } from './inbox-filters';
import { DisconnectedBanner } from './disconnected-banner';
import { BulkReadBar, BulkReadButton } from './bulk-read';
import { InboxLive } from './inbox-live';
import { InboxPane } from './inbox-pane';
import { TeamWorkload } from './team-workload';
import {
    InboxDepartmentsProvider,
    type InboxDepartments,
} from './departments-context';
import type { Schemas } from '@/lib/types';
import { loadDepartments } from '../departments/data';

/** The session used up its requests for now (docs/INBOX.md). */
const refusedNow = (err: unknown) =>
    err instanceof ApiError && err.status === 429;

/** What a read gives, undefined when the request limit refused it: the
 * inbox stays on the screen and reads it again itself. */
const unlessRefused = <T,>(read: Promise<T>): Promise<T | undefined> =>
    read.catch((err: unknown) => {
        if (refusedNow(err)) return undefined;
        throw err;
    });

/** Departments mode for the inbox, null outside it (or without access);
 * undefined when it could not be read now. */
async function loadInboxDepartments(
    me: Awaited<ReturnType<typeof requireMe>>,
): Promise<InboxDepartments | null | undefined> {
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
    } catch (err) {
        return refusedNow(err) ? undefined : null;
    }
}

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('inbox.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Who a conversation can be given to. */
export type Assignee = Schemas['ConversationAssignee'];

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
    const [list, thread, assignees, inboxDepartments] = await Promise.all([
        unlessRefused(api<Conversation[]>(`/conversations?${query}`)),
        selected
            ? unlessRefused(loadThread(selected, me.permissions))
            : Promise.resolve(null),
        can(me, 'conversations.reply')
            ? api<Assignee[]>('/conversations/assignees')
                  .then((r) => r.data)
                  .catch((err: unknown) =>
                      refusedNow(err) ? undefined : ([] as Assignee[]),
                  )
            : Promise.resolve([] as Assignee[]),
        loadInboxDepartments(me),
    ]);
    const users = assignees ?? [];
    const narrowed =
        !!filters.assignee ||
        filters.unread ||
        filters.waiting ||
        filters.overdue ||
        !!filters.ai ||
        activeFilters({ ...filters, q: '' }).length > 0;
    return (
        <InboxDepartmentsProvider value={inboxDepartments}>
            <InboxLive
                page={{
                    query: ui.toString(),
                    rows: list?.data ?? [],
                    more: !!list?.nextCursor,
                    selected,
                    thread: thread ?? null,
                    now,
                    busy: { list: !list, thread: thread === undefined },
                }}
                refused={!assignees || inboxDepartments === undefined}
                can={{
                    canOpenSources: can(me, 'knowledge.read'),
                    canManageTickets: can(me, 'tickets.manage'),
                    autoReplySettings: autoReplySettings(me.permissions),
                }}
                skip={partsWithout(me.permissions)}
            >
                {/* Full-bleed: fills the content area below the top bar, edge
                    to edge (the panel's padding is cancelled). */}
                <div className="-m-4 flex h-[calc(100dvh-var(--topbar-h))] min-h-72 flex-col overflow-hidden bg-card md:-m-6 xl:-mx-8">
                    <DisconnectedBanner
                        canManage={can(me, 'channels.manage')}
                    />
                    <div className="grid min-h-0 flex-1 lg:grid-cols-[22rem_1fr]">
                        <InboxPane
                            of="list"
                            aria-label={t('inbox.conversations')}
                        >
                            <InboxFilters
                                title={t('inbox.title')}
                                team={
                                    <span className="flex items-center gap-1">
                                        <BulkReadButton />
                                        {can(me, 'conversations.assign') && (
                                            <TeamWorkload
                                                me={me.user.id}
                                                readAll={can(
                                                    me,
                                                    'conversations.read_all',
                                                )}
                                            />
                                        )}
                                    </span>
                                }
                                people={
                                    can(me, 'conversations.read_all')
                                        ? users
                                        : []
                                }
                                filters={filters}
                            />
                            <BulkReadBar
                                filtered={narrowed || !!filters.q}
                                canReply={can(me, 'conversations.reply')}
                            />
                            <ConversationList
                                key={query.toString()}
                                query={ui.toString()}
                                filtered={narrowed || !!filters.q}
                                search={filters.q}
                                narrowed={narrowed}
                                waiting={filters.waiting}
                                overdue={filters.overdue}
                                canReply={can(me, 'conversations.reply')}
                                me={me.user.id}
                            />
                        </InboxPane>
                        <InboxPane
                            of="thread"
                            aria-label={t('inbox.conversation')}
                        >
                            <Thread
                                me={me.user.id}
                                meName={me.user.name}
                                users={users}
                                readAll={can(me, 'conversations.read_all')}
                                canReply={can(me, 'conversations.reply')}
                                canAssign={can(me, 'conversations.assign')}
                                canNote={can(me, 'contacts.update')}
                                backHref={backHref}
                            />
                        </InboxPane>
                    </div>
                </div>
            </InboxLive>
        </InboxDepartmentsProvider>
    );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Filter, Info, X } from 'lucide-react';
import { AuditAction } from '@/components/audit-action';
import { ClientDataTable } from '@/components/client-data-table';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { useFormatDateTime } from '@/components/display-preferences';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { auditAction } from '@/i18n/audit-actions';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { AuditLog } from '@/lib/types';
import { loadAuditPage } from '../../actions';

const ANYONE = 'anyone';

/** A value of a change, in words. */
function plain(v: unknown): string {
    if (v === null || v === undefined || v === '') return '—';
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

function summarize(
    changes: Record<string, unknown>,
    label: (field: string) => string,
): string {
    return Object.entries(changes)
        .map(([k, v]) => {
            if (Array.isArray(v) && v.length === 2)
                return `${label(k)}: ${plain(v[0])} → ${plain(v[1])}`;
            return `${label(k)}: ${plain(v)}`;
        })
        .join(' · ');
}

export function AuditTable({
    initial,
    initialCursor,
    action,
    actor,
    members = [],
}: {
    initial: AuditLog[];
    initialCursor?: string;
    action?: string;
    /** Only what this member did. */
    actor?: string;
    /** The workspace's members, when the viewer may see them. */
    members?: { id: string; name: string }[];
}) {
    const t = useT();
    const locale = useLocale();
    const name = (a: string) => auditAction(locale, a) ?? a;
    const formatDateTime = useFormatDateTime();
    const router = useRouter();
    // The entry stays set while the sheet animates out.
    const [shown, setShown] = useState<AuditLog | null>(null);
    const [detail, setDetail] = useState(false);
    const open = (e: AuditLog) => {
        setShown(e);
        setDetail(true);
    };
    const { rows: entries, paging } = useCursorRows({
        initial,
        initialCursor,
        rowId: (e) => e.id,
        fetchPage: async (cursor) => {
            const r = await loadAuditPage(cursor, action, actor);
            return notify(r)
                ? { items: r.data.entries, next: r.data.next }
                : null;
        },
    });
    const show = (f: { action?: string; actor?: string }) => {
        const q = new URLSearchParams();
        if (f.action) q.set('action', f.action);
        if (f.actor) q.set('actor', f.actor);
        const s = q.toString();
        router.push('/settings/audit-log' + (s ? '?' + s : ''));
    };
    const filterBy = (a: string) => show({ action: a, actor });
    // Whom an entry about a member is about (their own actions name them
    // already).
    const about = (e: AuditLog) =>
        e.entity_type === 'user' && e.entity_id !== e.actor.id
            ? members.find((m) => m.id === e.entity_id)?.name
            : undefined;
    const field = (name: string) => {
        const key = `audit.fields.${name}` as MessageKey;
        const text = t(key);
        return text === key ? name : text;
    };
    const details = (e: AuditLog) =>
        [about(e), summarize(e.changes, field)].filter(Boolean).join(' · ');
    const who = (e: AuditLog) =>
        e.actor.name ??
        (e.actor.type === 'system' ? t('audit.system') : t('audit.unknown'));

    return (
        <>
            <ClientDataTable
                rows={entries}
                paging={paging}
                rowId={(e) => e.id}
                rowTestId="audit-row"
                onRowClick={open}
                storageKey="audit"
                initialSort="-when"
                pageSize={50}
                searchText={(e) =>
                    `${who(e)} ${e.actor.via_client ?? ''} ${e.ip ?? ''} ${name(e.action)} ${e.action} ${details(e)}`
                }
                searchPlaceholder={t('table.search')}
                toolbar={
                    <>
                        {members.length > 1 && (
                            <Select
                                value={actor ?? ANYONE}
                                onValueChange={(v) =>
                                    show({
                                        action,
                                        actor: v === ANYONE ? undefined : v,
                                    })
                                }
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-48"
                                    aria-label={t('audit.columns.who')}
                                    data-testid="audit-person"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ANYONE}>
                                        {t('audit.anyone')}
                                    </SelectItem>
                                    {members.map((m) => (
                                        <SelectItem key={m.id} value={m.id}>
                                            {m.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                        {action && (
                            <div className="flex items-center gap-2 text-sm">
                                {t('audit.filteredBy')}
                                <Badge variant="secondary">
                                    {name(action)}
                                </Badge>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={t('audit.clearFilter')}
                                    onClick={() => show({ actor })}
                                >
                                    <X />
                                </Button>
                            </div>
                        )}
                    </>
                }
                empty={
                    <p className="py-10 text-center text-sm text-muted-foreground">
                        {t('audit.empty')}
                    </p>
                }
                noMatch={
                    <p className="p-8 text-center text-sm text-muted-foreground">
                        {t('table.noMatch')}
                    </p>
                }
                columns={[
                    {
                        id: 'when',
                        header: t('audit.columns.when'),
                        sortValue: (e) => e.occurred_at,
                        cell: (e) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDateTime(e.occurred_at)}
                            </span>
                        ),
                    },
                    {
                        id: 'who',
                        header: t('audit.columns.who'),
                        sortValue: (e) => who(e),
                        cell: (e) => (
                            <div className="text-sm">
                                {who(e)}
                                {e.actor.via === 'mcp' && (
                                    <div data-testid="audit-via-mcp">
                                        <Badge
                                            variant="outline"
                                            className="mt-0.5 text-[11px]"
                                        >
                                            {t('mcp.via', {
                                                client:
                                                    e.actor.via_client ?? 'MCP',
                                            })}
                                        </Badge>
                                    </div>
                                )}
                                {e.actor.via === 'assistant' && (
                                    <div data-testid="audit-via-assistant">
                                        <Badge
                                            variant="outline"
                                            className="mt-0.5 text-[11px]"
                                        >
                                            {t('assistant.via')}
                                        </Badge>
                                    </div>
                                )}
                                {e.ip && (
                                    <div className="text-xs text-muted-foreground">
                                        {e.ip}
                                    </div>
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'action',
                        header: t('audit.columns.action'),
                        hideable: false,
                        sortValue: (e) => name(e.action),
                        cell: (e) => <AuditAction code={e.action} />,
                    },
                    {
                        id: 'details',
                        header: t('audit.columns.details'),
                        cell: (e) => (
                            <div
                                className="max-w-md truncate text-xs text-muted-foreground"
                                title={details(e)}
                            >
                                {details(e)}
                            </div>
                        ),
                    },
                ]}
                rowMenu={(e) => [
                    [
                        {
                            id: 'details',
                            label: t('audit.detail.open'),
                            icon: Info,
                            run: () => open(e),
                        },
                        {
                            id: 'filter',
                            label: t('audit.filterBy', {
                                action: name(e.action),
                            }),
                            icon: Filter,
                            disabled: e.action === action,
                            run: () => filterBy(e.action),
                        },
                    ],
                ]}
            />
            <EntrySheet
                entry={shown}
                open={detail}
                onOpenChange={setDetail}
                who={shown ? who(shown) : ''}
                about={shown ? about(shown) : undefined}
                onFilter={
                    shown && shown.action !== action
                        ? () => {
                              setDetail(false);
                              filterBy(shown.action);
                          }
                        : undefined
                }
            />
        </>
    );
}

/** One value of a change: text as it is, objects as readable JSON. */
function Value({ value }: { value: unknown }) {
    const t = useT();
    if (value === null || value === undefined || value === '')
        return <span className="text-muted-foreground">—</span>;
    if (typeof value === 'boolean')
        return <>{t(value ? 'common.yes' : 'common.no')}</>;
    if (typeof value === 'object')
        return (
            <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
                {JSON.stringify(value, null, 2)}
            </pre>
        );
    return <span className="break-words">{String(value)}</span>;
}

/** Everything the log holds about one entry. */
function EntrySheet({
    entry: e,
    open,
    onOpenChange,
    who,
    about,
    onFilter,
}: {
    entry: AuditLog | null;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    who: string;
    /** The member the entry is about. */
    about?: string;
    onFilter?: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const formatDateTime = useFormatDateTime();
    const via =
        e?.actor.via === 'mcp'
            ? t('mcp.via', { client: e.actor.via_client ?? 'MCP' })
            : e?.actor.via === 'assistant'
              ? t('assistant.via')
              : null;
    const changes = Object.entries(e?.changes ?? {});
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
                data-testid="audit-detail"
            >
                <SheetHeader className="border-b pr-12">
                    <SheetTitle className="text-lg font-semibold">
                        {e && (auditAction(locale, e.action) ?? e.action)}
                    </SheetTitle>
                    <SheetDescription className="font-mono text-xs">
                        {e?.action}
                    </SheetDescription>
                </SheetHeader>
                {e && (
                    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 text-sm sm:p-6">
                        <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-3">
                            <Fact label={t('audit.columns.when')}>
                                {formatDateTime(e.occurred_at)}
                            </Fact>
                            <Fact label={t('audit.columns.who')}>
                                {who}
                                {via && (
                                    <Badge variant="outline" className="ml-2">
                                        {via}
                                    </Badge>
                                )}
                            </Fact>
                            {about && (
                                <Fact label={t('audit.detail.person')}>
                                    {about}
                                </Fact>
                            )}
                            {e.ip && (
                                <Fact label={t('audit.detail.ip')}>{e.ip}</Fact>
                            )}
                            {e.entity_type && (
                                <Fact label={t('audit.detail.record')}>
                                    <span className="font-mono text-xs break-all">
                                        {e.entity_type}
                                        {e.entity_id && ` · ${e.entity_id}`}
                                    </span>
                                </Fact>
                            )}
                            {e.request_id && (
                                <Fact label={t('audit.detail.request')}>
                                    <span className="font-mono text-xs break-all">
                                        {e.request_id}
                                    </span>
                                </Fact>
                            )}
                        </dl>
                        <section className="space-y-3">
                            <h3 className="font-medium">
                                {t('audit.detail.changes')}
                            </h3>
                            {changes.length === 0 && (
                                <p className="text-muted-foreground">
                                    {t('audit.detail.noChanges')}
                                </p>
                            )}
                            <ul className="divide-y rounded-xl border empty:hidden">
                                {changes.map(([k, v]) => (
                                    <li key={k} className="space-y-1.5 p-3">
                                        <p className="font-mono text-xs text-muted-foreground">
                                            {k}
                                        </p>
                                        {Array.isArray(v) && v.length === 2 ? (
                                            <div className="grid gap-2 sm:grid-cols-2">
                                                {v.map((x, i) => (
                                                    <div
                                                        key={i}
                                                        className="min-w-0"
                                                    >
                                                        <p className="text-xs text-muted-foreground">
                                                            {t(
                                                                i === 0
                                                                    ? 'audit.detail.before'
                                                                    : 'audit.detail.after',
                                                            )}
                                                        </p>
                                                        <Value value={x} />
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <Value value={v} />
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>
                )}
                {onFilter && (
                    <footer className="border-t bg-muted/30 p-4">
                        <Button variant="outline" onClick={onFilter}>
                            <Filter /> {t('audit.detail.filter')}
                        </Button>
                    </footer>
                )}
            </SheetContent>
        </Sheet>
    );
}

function Fact({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0">{children}</dd>
        </>
    );
}

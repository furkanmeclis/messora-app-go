'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { Ban, Copy, Lock, Plug } from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { McpClientLogo, mcpClientName } from '@/components/mcp-client-logo';
import { notify } from '@/components/notify';
import { TabNav } from '@/components/tab-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { marketHref } from '@/lib/feature-gates';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { revokeConnectionAction } from './actions';
import { HelpLink } from '@/components/help-link';

type Connection = Schemas['MCPConnection'];

const HOW_TO = ['claude', 'chatgpt', 'cursor', 'vscode'] as const;

/** The MCP address with a copy button and how each client adds it. */
export function EndpointCard({ endpoint }: { endpoint: string }) {
    const t = useT();
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(endpoint);
            toast.success(t('mcp.page.copied'));
        } catch {
            // Clipboard access can be refused; the address stays selectable.
        }
    };
    return (
        <section
            aria-labelledby="mcp-endpoint-title"
            className="grid content-start gap-3 rounded-lg border bg-card p-4"
            data-testid="mcp-endpoint"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                    id="mcp-endpoint-title"
                    className="flex items-center gap-2 text-sm font-medium"
                >
                    <Plug className="size-4 text-primary" aria-hidden />
                    {t('mcp.page.endpointTitle')}
                </h2>
                <Button size="sm" variant="outline" onClick={copy}>
                    <Copy /> {t('mcp.page.copy')}
                </Button>
            </div>
            <code
                className="rounded bg-muted px-2 py-1.5 font-mono text-sm break-all select-all"
                data-testid="mcp-endpoint-url"
            >
                {endpoint}
            </code>
            <p className="text-xs text-muted-foreground">
                {t('mcp.page.endpointHint')}
            </p>
            <h3 className="mt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t('mcp.page.howTitle')}
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2">
                {HOW_TO.map((b) => (
                    <li
                        key={b}
                        className="flex items-start gap-2.5 rounded-md border p-2.5"
                    >
                        <McpClientLogo brand={b} size="sm" />
                        <div className="grid gap-0.5">
                            <span className="text-sm font-medium">
                                {mcpClientName(b, b)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {t(`mcp.page.how.${b}` as MessageKey)}
                            </span>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}

const PACK_STATE = {
    not_installed: 'mcp.page.notInstalled',
    paused: 'mcp.page.paused',
    requires_inactive: 'mcp.page.requiresInactive',
} as const satisfies Record<string, MessageKey>;

/** Why a pack is not usable, with the way to its Market page. */
function PackLock({
    pack: c,
}: {
    pack: Schemas['MCPInfo']['categories'][number];
}) {
    const t = useT();
    const state = c.extension_state;
    const label =
        state && state in PACK_STATE
            ? PACK_STATE[state as keyof typeof PACK_STATE]
            : 'mcp.page.locked';
    const badge = (
        <Badge variant="outline" className="gap-1 text-[11px]">
            <Lock className="size-3" /> {t(label)}
        </Badge>
    );
    return c.extension ? (
        <Link
            href={marketHref(c.extension)}
            className="rounded-full hover:opacity-80"
        >
            {badge}
        </Link>
    ) : (
        badge
    );
}

/** The plan's tool packs and how many tools the member's role gets. */
export function PacksCard({ info }: { info: Schemas['MCPInfo'] }) {
    const t = useT();
    return (
        <section
            aria-labelledby="mcp-packs-title"
            className="grid content-start gap-3 rounded-lg border bg-card p-4"
            data-testid="mcp-packs"
        >
            <div>
                <h2 id="mcp-packs-title" className="text-sm font-medium">
                    {t('mcp.page.packsTitle')}
                </h2>
                <p className="text-xs text-muted-foreground">
                    {t('mcp.page.packsHint', { count: info.tools })}
                </p>
            </div>
            <ul className="grid gap-1.5">
                {info.categories.map((c) => (
                    <li
                        key={c.key}
                        className="flex items-center justify-between gap-2 text-sm"
                        data-testid={`mcp-pack-${c.key}`}
                    >
                        <span
                            className={c.in_plan ? '' : 'text-muted-foreground'}
                        >
                            {t(`mcp.categories.${c.key}.name` as MessageKey)}
                        </span>
                        {c.in_plan ? (
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                {c.tools > 0
                                    ? t('mcp.consent.tools', { count: c.tools })
                                    : t('mcp.consent.noneForRole')}
                                {c.tools > 0 && c.read_only && (
                                    <Badge
                                        variant="secondary"
                                        className="text-[11px]"
                                    >
                                        {t('mcp.consent.readOnly')}
                                    </Badge>
                                )}
                            </span>
                        ) : (
                            <PackLock pack={c} />
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** The connected apps with their access and a disconnect action. */
export function ConnectionsTable({
    connections,
    admin,
    scope,
}: {
    connections: Connection[];
    admin: boolean;
    scope: 'mine' | 'workspace';
}) {
    const t = useT();
    const ask = useConfirm();
    const formatDateTime = useFormatDateTime();
    const [pending, start] = useTransition();
    const revoke = async (c: Connection) => {
        const ok = await ask({
            title: t('mcp.page.confirmTitle', {
                client: mcpClientName(c.client.brand, c.client.name),
            }),
            description: t('mcp.page.confirmBody'),
            confirmLabel: t('mcp.page.disconnect'),
            destructive: true,
        });
        if (!ok) return;
        start(async () => void notify(await revokeConnectionAction(c.id)));
    };
    return (
        <section className="mt-6 grid gap-3" aria-labelledby="mcp-list-title">
            <h2 id="mcp-list-title" className="text-base font-semibold">
                {t('mcp.page.listTitle')}
            </h2>
            {admin && (
                <TabNav
                    label={t('mcp.page.listTitle')}
                    items={[
                        {
                            href: '/settings/connected-apps',
                            label: t('mcp.page.mine'),
                            active: scope === 'mine',
                        },
                        {
                            href: '/settings/connected-apps?scope=workspace',
                            label: t('mcp.page.workspace'),
                            active: scope === 'workspace',
                        },
                    ]}
                />
            )}
            <ClientDataTable
                rows={connections}
                rowId={(c) => c.id}
                storageKey="mcp-connections"
                initialSort="-connected"
                searchText={(c) =>
                    `${c.client.name} ${c.user.name} ${c.user.email} ${c.scopes.join(' ')}`
                }
                searchPlaceholder={t('table.search')}
                empty={
                    <Empty className="py-12" data-testid="mcp-empty">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <Plug />
                            </EmptyMedia>
                            <EmptyTitle>{t('mcp.page.emptyTitle')}</EmptyTitle>
                            <EmptyDescription>
                                {t('mcp.page.emptyBody')}
                            </EmptyDescription>
                        </EmptyHeader>
                        <HelpLink article="mcp-connected-apps" />
                    </Empty>
                }
                noMatch={
                    <p className="p-8 text-center text-sm text-muted-foreground">
                        {t('table.noMatch')}
                    </p>
                }
                columns={[
                    {
                        id: 'app',
                        header: t('mcp.page.columns.app'),
                        hideable: false,
                        sortValue: (c) => c.client.name,
                        cell: (c) => (
                            <div
                                className="flex min-w-0 items-center gap-3"
                                data-testid="mcp-connection"
                            >
                                <McpClientLogo
                                    brand={c.client.brand}
                                    warn={!c.client.verified}
                                    size="sm"
                                />
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 font-medium">
                                        {mcpClientName(
                                            c.client.brand,
                                            c.client.name,
                                        )}
                                        {!c.client.verified && (
                                            <Badge
                                                variant="outline"
                                                className="border-amber-300 text-[11px] text-amber-700 dark:text-amber-300"
                                            >
                                                {t('mcp.page.unverified')}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="truncate text-xs text-muted-foreground">
                                        {c.client.redirect_host}
                                    </div>
                                </div>
                            </div>
                        ),
                    },
                    ...(scope === 'workspace'
                        ? [
                              {
                                  id: 'member',
                                  header: t('mcp.page.columns.member'),
                                  sortValue: (c: Connection) => c.user.name,
                                  cell: (c: Connection) => (
                                      <div className="min-w-0 text-sm">
                                          <div>{c.user.name}</div>
                                          <div className="text-xs text-muted-foreground">
                                              {c.user.email}
                                          </div>
                                      </div>
                                  ),
                              },
                          ]
                        : []),
                    {
                        id: 'access',
                        header: t('mcp.page.columns.access'),
                        sortValue: (c) => c.scopes.length,
                        cell: (c) => (
                            <div className="flex max-w-xs flex-wrap gap-1">
                                {c.scopes.length >= 9 ? (
                                    <Badge variant="outline">
                                        {t('mcp.page.all')}
                                    </Badge>
                                ) : (
                                    c.scopes.map((s) => (
                                        <Badge
                                            key={s}
                                            variant="outline"
                                            className="text-xs"
                                        >
                                            {t(
                                                `mcp.categories.${s}.name` as MessageKey,
                                            )}
                                        </Badge>
                                    ))
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'lastUsed',
                        header: t('mcp.page.columns.lastUsed'),
                        sortValue: (c) => c.last_used_at,
                        cell: (c) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {c.last_used_at
                                    ? formatDateTime(c.last_used_at)
                                    : t('mcp.page.never')}
                            </span>
                        ),
                    },
                    {
                        id: 'calls',
                        header: t('mcp.page.columns.calls'),
                        sortValue: (c) => c.tool_calls,
                        cell: (c) => (
                            <span className="text-sm tabular-nums">
                                {c.tool_calls}
                            </span>
                        ),
                    },
                    {
                        id: 'connected',
                        header: t('mcp.page.columns.connected'),
                        sortValue: (c) => c.created_at,
                        cell: (c) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDateTime(c.created_at)}
                            </span>
                        ),
                    },
                    {
                        id: 'status',
                        header: t('mcp.page.columns.status'),
                        sortValue: (c) => (c.revoked_at ? 1 : 0),
                        cell: (c) =>
                            c.revoked_at ? (
                                <Badge variant="outline">
                                    {t('mcp.page.revoked')}
                                </Badge>
                            ) : (
                                <Badge
                                    variant="secondary"
                                    className="text-emerald-700 dark:text-emerald-300"
                                >
                                    {t('mcp.page.active')}
                                </Badge>
                            ),
                    },
                ]}
                rowActions={(c) =>
                    c.revoked_at ? null : (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => void revoke(c)}
                            data-testid="mcp-disconnect"
                        >
                            {pending ? <Spinner /> : <Ban />}
                            {t('mcp.page.disconnect')}
                        </Button>
                    )
                }
            />
        </section>
    );
}

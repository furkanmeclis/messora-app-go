import {
    useMutation,
    useQueries,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';

export type Extension = Schemas['Extension'];
export type ExtensionDetail = Schemas['ExtensionDetail'];
export type InstalledExtension = Schemas['InstalledExtension'];
export type UninstallResult = Schemas['UninstallExtensionResult'];
export type ItemKind = Schemas['ExtensionItemKind'];

/** The order item kinds are listed in (as the panel does). */
export const ITEM_KINDS: ItemKind[] = [
    'tag',
    'group',
    'segment',
    'template_draft',
    'automation',
];

/** Items grouped by kind, empty kinds left out. */
export function byKind<T extends { kind: ItemKind }>(
    items: readonly T[],
): [ItemKind, T[]][] {
    return ITEM_KINDS.map(
        (k) => [k, items.filter((i) => i.kind === k)] as [ItemKind, T[]],
    ).filter(([, list]) => list.length > 0);
}

export type InstalledItem = Schemas['InstalledExtensionItem'];
export type MetaTemplate = Schemas['ExtensionMetaTemplate'];
export type ItemStatus =
    'missing' | 'submitted' | 'modified' | 'active' | 'present';

/**
 * What the detail screen says about an installed item, most important
 * first (as the panel does): deleted, submitted to Meta, edited, on, or
 * simply in the workspace.
 */
export function itemStatus(
    it: Pick<InstalledItem, 'kind' | 'state' | 'modified' | 'active'>,
): ItemStatus {
    if (it.state !== 'present') return it.state;
    if (it.modified) return 'modified';
    if (it.kind === 'automation' && it.active) return 'active';
    return 'present';
}

/** Restoring brings back automations and template drafts only. */
export function canRestore(it: Pick<InstalledItem, 'kind'>): boolean {
    return it.kind === 'automation' || it.kind === 'template_draft';
}

/** The items restoring changes: deleted or edited, restorable ones. */
export function needsRestore<
    T extends Pick<InstalledItem, 'kind' | 'state' | 'modified'>,
>(items: readonly T[]): T[] {
    return items.filter(
        (it) => canRestore(it) && (it.state !== 'present' || it.modified),
    );
}

/** The Meta templates of an installation's drafts, once each. */
export function metaTemplatesOf(
    items: readonly Pick<InstalledItem, 'meta_templates'>[],
): MetaTemplate[] {
    const seen = new Set<string>();
    const out: MetaTemplate[] = [];
    for (const it of items) {
        for (const m of it.meta_templates ?? []) {
            if (seen.has(m.id)) continue;
            seen.add(m.id);
            out.push(m);
        }
    }
    return out;
}

/** "tr · approved, en · pending": the Meta templates of an item. */
export const metaList = (list: readonly MetaTemplate[]) =>
    list.map((m) => `${m.language} · ${m.status.toLowerCase()}`).join(', ');

/** The Market category of the ready automations (content packs). */
export const AUTOMATION_RECIPES = 'automation-recipes';

/** A shelf of the Market: the extensions of one category, order kept. */
export function shelfOf<T extends Pick<Extension, 'categories'>>(
    list: readonly T[],
    category: string,
): T[] {
    return list.filter((e) => e.categories.includes(category));
}

export const marketKeys = {
    all: (ws: string) => wsKey(ws, 'market'),
    list: (ws: string, lang: string) => wsKey(ws, 'market', 'list', lang),
    one: (ws: string, key: string, lang: string) =>
        wsKey(ws, 'market', 'one', key, lang),
    installed: (ws: string, lang: string) =>
        wsKey(ws, 'market', 'installed', lang),
};

type Lang = Schemas['Locale'];

/** The catalogue in the app's language. */
export function useExtensions() {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    return useQuery({
        queryKey: marketKeys.list(ws.id, locale),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/extensions', {
                        params: { query: { lang: locale as Lang } },
                    }),
                )
            ).data,
    });
}

/** The installed extensions with their items. */
export function useInstalledExtensions() {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    return useQuery({
        queryKey: marketKeys.installed(ws.id, locale),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/extension-installations', {
                        params: { query: { lang: locale as Lang } },
                    }),
                )
            ).data,
    });
}

/** One extension: guide, privacy declaration, items, installation. */
export function useExtension(key: string | undefined) {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    return useQuery({
        queryKey: marketKeys.one(ws.id, key ?? '-', locale),
        enabled: Boolean(key),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/extensions/{extensionKey}', {
                        params: {
                            path: { extensionKey: key! },
                            query: { lang: locale as Lang },
                        },
                    }),
                )
            ).data,
    });
}

/**
 * The members of package key (extensions whose offer names it as their
 * package) with each one's privacy declaration, once read (spec §3.4: a
 * package shows its members' declarations together). Empty for an
 * extension that is no package's main.
 */
export function usePackageMembers(key: string) {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    const list = useExtensions();
    const members = (list.data ?? []).filter((e) => e.offer.package === key);
    const details = useQueries({
        queries: members.map((m) => ({
            queryKey: marketKeys.one(ws.id, m.key, locale),
            queryFn: async () =>
                (
                    await unwrap(
                        api.GET('/extensions/{extensionKey}', {
                            params: {
                                path: { extensionKey: m.key },
                                query: { lang: locale as Lang },
                            },
                        }),
                    )
                ).data,
        })),
    });
    return members.map((m, i) => ({
        key: m.key,
        name: m.name,
        privacy: details[i]?.data?.privacy,
    }));
}

/** Installs after the member accepted the declaration's version shown. */
export function useInstallExtension() {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (v: {
            key: string;
            privacyVersion: number;
            /** The language the pack's items are created in. */
            contentLanguage?: Lang;
        }) =>
            (
                await unwrap(
                    api.POST('/extensions/{extensionKey}/installation', {
                        params: { path: { extensionKey: v.key } },
                        body: {
                            accept_privacy: true,
                            privacy_version: v.privacyVersion,
                            lang: locale as Lang,
                            ...(v.contentLanguage
                                ? { content_language: v.contentLanguage }
                                : {}),
                        },
                    }),
                )
            ).data,
        onSettled: () =>
            qc.invalidateQueries({ queryKey: marketKeys.all(ws.id) }),
    });
}

/**
 * Removes an installation; the answer says what was kept and why. With
 * deleteMeta the pack's templates are deleted at Meta too (irreversible).
 */
export function useUninstallExtension() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (v: { key: string; deleteMeta?: boolean }) =>
            (
                await unwrap(
                    api.DELETE('/extensions/{extensionKey}/installation', {
                        params: {
                            path: { extensionKey: v.key },
                            ...(v.deleteMeta
                                ? { query: { delete_meta_templates: true } }
                                : {}),
                        },
                    }),
                )
            ).data,
        onSettled: () =>
            qc.invalidateQueries({ queryKey: marketKeys.all(ws.id) }),
    });
}

/**
 * Puts automations and template drafts back as installing created them:
 * the items given, or every deleted or edited one without items.
 */
export function useRestoreExtensionItems() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (v: {
            key: string;
            items?: Pick<InstalledItem, 'kind' | 'key'>[];
        }) =>
            (
                await unwrap(
                    api.POST(
                        '/extensions/{extensionKey}/installation/restore',
                        {
                            params: { path: { extensionKey: v.key } },
                            body: v.items
                                ? {
                                      items: v.items.map((it) => ({
                                          kind: it.kind as
                                              'automation' | 'template_draft',
                                          key: it.key,
                                      })),
                                  }
                                : {},
                        },
                    ),
                )
            ).data,
        onSettled: () =>
            qc.invalidateQueries({ queryKey: marketKeys.all(ws.id) }),
    });
}

export type Connection = Schemas['ExtensionConnection'];
export type ConnectionSpec = Schemas['ExtensionConnectionSpec'];
export type ConnectionField = Schemas['ExtensionConnectionField'];
export type ConnectionMethod = Connection['method'];
export type CreateConnection = Schemas['CreateExtensionConnectionRequest'];

/** How often, and how long, connections that are connecting are polled. */
export const CONNECTION_POLL_MS = 3_000;
export const CONNECTION_POLL_FOR_MS = 3 * 60_000;

/** Is the connection waiting for something (the screen polls it)? */
export const isConnecting = (c: Pick<Connection, 'status'>) =>
    c.status === 'pending' || c.status === 'connecting';

/** Another connection may be added: several allowed, or none yet. */
export function canAddConnection(
    spec: Pick<ConnectionSpec, 'multiple'>,
    list: readonly Pick<Connection, 'status'>[],
): boolean {
    return spec.multiple || list.every((c) => c.status === 'removing');
}

/** The fields the connect form asks for with a method. */
export function connectFields(
    spec: ConnectionSpec,
    method: ConnectionMethod,
): ConnectionField[] {
    return method === 'oauth2'
        ? spec.fields.filter((f) => spec.oauth_fields.includes(f.key))
        : spec.fields;
}

/** The request for the form's values: blank fields and name left out. */
export function connectBody(
    spec: ConnectionSpec,
    method: ConnectionMethod,
    values: Record<string, string>,
    name: string,
): CreateConnection {
    const fields: Record<string, string> = {};
    for (const f of connectFields(spec, method)) {
        const v = values[f.key]?.trim() ?? '';
        if (v) fields[f.key] = v;
    }
    const n = name.trim();
    return { method, fields, ...(n ? { name: n } : {}) };
}

/**
 * The polling interval while some connection is connecting, for at most
 * `CONNECTION_POLL_FOR_MS` after `since`; false when settled or too long.
 */
export function connectionPoll(
    list: readonly Pick<Connection, 'status'>[] | undefined,
    since: number,
    now = Date.now(),
): number | false {
    if (!list?.some(isConnecting)) return false;
    return now - since < CONNECTION_POLL_FOR_MS ? CONNECTION_POLL_MS : false;
}

const connectionKeys = {
    list: (ws: string, key: string) => wsKey(ws, 'market', 'connections', key),
};

/**
 * The installed extension's connections. While one is connecting it is
 * polled every few seconds, for a few minutes from `pollSince`.
 */
export function useConnections(key: string, pollSince: number, enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: connectionKeys.list(ws.id, key),
        enabled,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/extensions/{extensionKey}/connections', {
                        params: { path: { extensionKey: key } },
                    }),
                )
            ).data,
        refetchInterval: (q) => connectionPoll(q.state.data, pollSince),
    });
}

/** Puts a changed connection into the cached list (new ones first). */
function useReplaceConnection(key: string) {
    const { ws } = useApi();
    const qc = useQueryClient();
    return (c: Connection) =>
        qc.setQueryData<Connection[]>(connectionKeys.list(ws.id, key), (l) =>
            !l
                ? [c]
                : l.some((x) => x.id === c.id)
                  ? l.map((x) => (x.id === c.id ? c : x))
                  : [c, ...l],
        );
}

/** Connects an account: keys are checked, oauth2 answers authorize_url. */
export function useCreateConnection(key: string) {
    const { api } = useApi();
    const replace = useReplaceConnection(key);
    return useMutation({
        mutationFn: async (body: CreateConnection) =>
            (
                await unwrap(
                    api.POST('/extensions/{extensionKey}/connections', {
                        params: { path: { extensionKey: key } },
                        body,
                    }),
                )
            ).data,
        onSuccess: replace,
    });
}

/** Renames a connection. */
export function useRenameConnection(key: string) {
    const { api } = useApi();
    const replace = useReplaceConnection(key);
    return useMutation({
        mutationFn: async (v: { id: string; name: string }) =>
            (
                await unwrap(
                    api.PATCH(
                        '/extensions/{extensionKey}/connections/{connectionId}',
                        {
                            params: {
                                path: {
                                    extensionKey: key,
                                    connectionId: v.id,
                                },
                            },
                            body: { name: v.name },
                        },
                    ),
                )
            ).data,
        onSuccess: replace,
    });
}

/** Queues a check of the connection (it reconnects a failing one). */
export function useCheckConnection(key: string) {
    const { api } = useApi();
    const replace = useReplaceConnection(key);
    return useMutation({
        mutationFn: async (id: string) =>
            (
                await unwrap(
                    api.POST(
                        '/extensions/{extensionKey}/connections/{connectionId}/check',
                        {
                            params: {
                                path: { extensionKey: key, connectionId: id },
                            },
                        },
                    ),
                )
            ).data,
        onSuccess: replace,
    });
}

/** Removes a connection: its webhooks are deregistered, then it is deleted. */
export function useRemoveConnection(key: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            (
                await unwrap(
                    api.DELETE(
                        '/extensions/{extensionKey}/connections/{connectionId}',
                        {
                            params: {
                                path: { extensionKey: key, connectionId: id },
                            },
                        },
                    ),
                )
            ).data,
        onSuccess: (c) =>
            qc.setQueryData<Connection[]>(
                connectionKeys.list(ws.id, key),
                (l) => l?.filter((x) => x.id !== c.id),
            ),
    });
}

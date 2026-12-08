import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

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

/** Installs after the member accepted the declaration's version shown. */
export function useInstallExtension() {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (v: { key: string; privacyVersion: number }) =>
            (
                await unwrap(
                    api.POST('/extensions/{extensionKey}/installation', {
                        params: { path: { extensionKey: v.key } },
                        body: {
                            accept_privacy: true,
                            privacy_version: v.privacyVersion,
                            lang: locale as Lang,
                        },
                    }),
                )
            ).data,
        onSettled: () =>
            qc.invalidateQueries({ queryKey: marketKeys.all(ws.id) }),
    });
}

/** Removes an installation; the answer says what was kept and why. */
export function useUninstallExtension() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (key: string) =>
            (
                await unwrap(
                    api.DELETE('/extensions/{extensionKey}/installation', {
                        params: { path: { extensionKey: key } },
                    }),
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

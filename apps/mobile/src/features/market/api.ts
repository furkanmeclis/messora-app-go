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

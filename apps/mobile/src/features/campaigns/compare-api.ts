import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform } from 'react-native';

import { ApiError, unwrap, type ApiClient, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { isNetworkError } from '@/api/errors';
import { apiBaseUrl } from '@/api/host';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { sessions } from '@/auth/session';
import { useI18n } from '@/i18n/i18n';
import { useTimeZone } from '@/ui/date';
import { fromWall } from '@/ui/date/zoned';
import { useToast } from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import { compareRequest, type Selection } from './compare';

/** "2026-12-01T00:00" on the person's clock as an instant. */
export function wallToInstant(local: string, zone: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
    if (!m) return null;
    const [year, month, day, hour, minute] = m.slice(1).map(Number) as [
        number,
        number,
        number,
        number,
        number,
    ];
    return fromWall({ year, month, day, hour, minute }, zone);
}

/** The comparison of a selection; nothing is asked for fewer than two. */
export function useComparison(s: Selection) {
    const { api, ws } = useApi();
    const { zone } = useTimeZone();
    return useQuery({
        queryKey: wsKey(ws.id, 'campaigns', 'compare', s, zone),
        enabled: s.ids.length >= 2,
        placeholderData: keepPreviousData,
        staleTime: 30_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/compare', {
                        params: {
                            query: {
                                ...compareRequest(s, (local) =>
                                    wallToInstant(local, zone),
                                ),
                                tz: zone,
                            },
                        },
                        querySerializer: {
                            array: { style: 'form', explode: false },
                        },
                    }),
                )
            ).data,
    });
}

/** Campaigns that have started, to choose from; the server searches. */
export function useStartedCampaigns(text: string, enabled: boolean) {
    const { api, ws } = useApi();
    const q = text.trim().slice(0, 100);
    return useQuery({
        queryKey: wsKey(ws.id, 'campaigns', 'started', q),
        enabled,
        placeholderData: keepPreviousData,
        staleTime: 30_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns', {
                        params: {
                            query: {
                                limit: 50,
                                sort: 'activity',
                                ...(q ? { q } : {}),
                            },
                        },
                    }),
                )
            ).data.filter((c) => c.started_at),
    });
}

export const EXPORT_FORMATS = ['pdf', 'xlsx', 'csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type ExportSelection = Omit<
    Schemas['CampaignComparisonExportRequest'],
    'format' | 'locale' | 'timezone'
>;

const TYPES: Record<ExportFormat, { mimeType: string; UTI: string }> = {
    pdf: { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' },
    xlsx: {
        mimeType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        UTI: 'org.openxmlformats.spreadsheetml.sheet',
    },
    csv: {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
    },
};

export class ExportProblem extends Error {
    constructor(readonly reason: 'failed' | 'slow' | 'share') {
        super(reason);
    }
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Has the server make the file, waits until it is ready and opens the share
 * sheet with it. The file holds totals only; the newest one is kept.
 */
export async function shareComparison(
    api: ApiClient,
    ws: Workspace,
    body: Schemas['CampaignComparisonExportRequest'],
    title: string,
    sleep = wait,
): Promise<void> {
    if (!(await Sharing.isAvailableAsync())) throw new ExportProblem('share');
    const { id } = (
        await unwrap(api.POST('/campaigns/compare/exports', { body }))
    ).data;
    let filename: string | null | undefined;
    // Usually a second or two; a busy server may take longer.
    for (let i = 0; i < 40 && filename === undefined; i++) {
        await sleep(i < 5 ? 700 : 2000);
        const e = (
            await unwrap(api.GET('/campaigns/compare/exports'))
        ).data.find((x) => x.id === id);
        if (!e || e.status === 'failed' || e.status === 'expired')
            throw new ExportProblem('failed');
        if (e.status === 'done') filename = e.filename ?? null;
    }
    if (filename === undefined) throw new ExportProblem('slow');
    const dir = new Directory(Paths.cache, 'campaign-exports');
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
    const token = await sessions.accessToken(ws.id);
    const safe = (filename ?? '').replace(/[^\w.\- ]+/g, '_');
    const file = await File.downloadFileAsync(
        `${apiBaseUrl(ws.origin)}/campaigns/compare/exports/${id}/download`,
        new File(dir, safe || `messora.${body.format}`),
        {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            idempotent: true,
        },
    );
    try {
        await Sharing.shareAsync(file.uri, {
            ...TYPES[body.format],
            dialogTitle: title,
        });
    } finally {
        // Android's sheet closes before the chosen app has read the file.
        if (Platform.OS === 'ios') dir.delete();
    }
}

/** Runs an export and says how it goes. */
export function useComparisonExport() {
    const { api, ws } = useApi();
    const { t, locale } = useI18n();
    const { zone } = useTimeZone();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const run = async (format: ExportFormat, selection: ExportSelection) => {
        if (busy) return;
        setBusy(true);
        toast.show(t('compare.preparing'), 'info');
        try {
            await shareComparison(
                api,
                ws,
                { ...selection, format, locale, timezone: zone },
                t('compare.export'),
            );
        } catch (err) {
            toast.show(
                err instanceof ExportProblem
                    ? t(
                          err.reason === 'share'
                              ? 'contacts.shareUnavailable'
                              : err.reason === 'slow'
                                ? 'compare.exportSlow'
                                : 'compare.exportFailed',
                      )
                    : err instanceof ApiError || isNetworkError(err)
                      ? errorMessage(t, err)
                      : t('compare.exportFailed'),
                'error',
            );
        } finally {
            setBusy(false);
        }
    };
    return { busy, run };
}

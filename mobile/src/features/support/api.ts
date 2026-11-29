import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import { File, UploadType } from 'expo-file-system';
import { Platform } from 'react-native';

import { unwrap, type Schemas } from '@/api/client';
import { ApiError, toApiError } from '@/api/errors';
import { apiBaseUrl } from '@/api/host';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { appVersion } from '@/auth/device';
import { sessions } from '@/auth/session';
import type { LocalFile } from '@/features/library/api';
import type { Workspace } from '@/workspace/workspaces';

export type Ticket = Schemas['SupportTicket'];
export type TicketDetail = Schemas['SupportTicketDetail'];
export type TicketStatus = Schemas['SupportStatus'];
export type SupportAttachment = Schemas['SupportAttachment'];

export const supportKeys = {
    all: (ws: string) => wsKey(ws, 'support'),
    tickets: (ws: string, f: TicketFilter) =>
        wsKey(
            ws,
            'support',
            'tickets',
            f.status ?? 'any',
            f.mine ? 'mine' : 'all',
        ),
    ticket: (ws: string, id: string) => wsKey(ws, 'support', 'ticket', id),
    options: (ws: string) => wsKey(ws, 'support', 'options'),
    summary: (ws: string) => wsKey(ws, 'support', 'summary'),
};

export type TicketFilter = { status?: TicketStatus; mine?: boolean };

export function useTickets(filter: TicketFilter) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: supportKeys.tickets(ws.id, filter),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/support/tickets', {
                        params: {
                            query: {
                                status: filter.status,
                                mine: filter.mine || undefined,
                            },
                        },
                    }),
                )
            ).data,
    });
}

export function useTicket(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: supportKeys.ticket(ws.id, id ?? '-'),
        enabled: Boolean(id),
        meta: { persist: false },
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/support/tickets/{ticketId}', {
                        params: { path: { ticketId: id! } },
                    }),
                )
            ).data,
    });
}

export function useSupportOptions() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: supportKeys.options(ws.id),
        staleTime: 10 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/support/options'))).data,
    });
}

export function useSupportSummary() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: supportKeys.summary(ws.id),
        staleTime: 60_000,
        queryFn: async () => (await unwrap(api.GET('/support/summary'))).data,
    });
}

/**
 * What a ticket carries about the app (the server adds the workspace, the
 * person and parses the User-Agent): the screen the person came from as a
 * `messora-app://<host><route>` address, the window, locale and timezone.
 */
export function clientContext(
    ws: Pick<Workspace, 'host'>,
    route: string,
    window: { width: number; height: number },
    locale: string,
): Schemas['SupportClientContext'] {
    const path = route.startsWith('/') ? route : `/${route}`;
    const size = `${Math.round(window.width)}x${Math.round(window.height)}`;
    return {
        page_url: `messora-app://${ws.host}${path}`.slice(0, 2000),
        screen: size,
        viewport: size,
        locale: locale.slice(0, 20),
        timezone: (
            Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        ).slice(0, 64),
    };
}

/**
 * The User-Agent sent with tickets and feedback, so support sees the app
 * version, platform and OS version ("MessoraMobile/1.2.0 (12) (Android 15; Pixel 8)").
 */
export function supportUserAgent(): string {
    const os = `${Device.osName ?? (Platform.OS === 'ios' ? 'iOS' : 'Android')} ${Device.osVersion ?? String(Platform.Version)}`;
    const model = Device.modelName ? `; ${Device.modelName}` : '';
    return `MessoraMobile/${appVersion()} (${os}${model})`.slice(0, 200);
}

/** Uploads a screenshot or file (POST /support/attachments, raw bytes). */
export async function uploadSupportAttachment(
    ws: Workspace,
    file: LocalFile,
): Promise<SupportAttachment> {
    const q = new URLSearchParams({
        filename: file.filename.slice(0, 240) || 'file',
    });
    const url = `${apiBaseUrl(ws.origin)}/support/attachments?${q}`;
    const local = new File(file.uri);
    const send = async (token: string | null) =>
        local.upload(url, {
            httpMethod: 'POST',
            uploadType: UploadType.BINARY_CONTENT,
            mimeType: file.mimeType,
            headers: {
                Accept: 'application/json',
                'Content-Type': file.mimeType,
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
        });
    let token = await sessions.accessToken(ws.id);
    let res = await send(token);
    if (res.status === 401 && token) {
        token = await sessions.renewAfterExpiry(ws.id, token);
        res = await send(token);
    }
    let body: unknown;
    try {
        body = JSON.parse(res.body);
    } catch {
        body = undefined;
    }
    if (res.status < 200 || res.status >= 300)
        throw toApiError(res.status, body);
    const data = (body as { data?: SupportAttachment } | undefined)?.data;
    if (!data) throw new ApiError(res.status, 'upload_failed', 'Upload failed');
    return data;
}

export function attachmentUrl(ws: Workspace, id: string): string {
    return `${apiBaseUrl(ws.origin)}/support/attachments/${id}`;
}

/** Whether a file fits the platform's attachment limits. */
export function fitsLimits(
    file: { mimeType: string; size?: number },
    limits: Schemas['SupportAttachmentLimits'] | undefined,
): 'ok' | 'type' | 'size' {
    if (!limits) return 'ok';
    if (file.size !== undefined && file.size > limits.max_bytes) return 'size';
    const ok = limits.allowed_types.some((t) =>
        t.endsWith('/*')
            ? file.mimeType.startsWith(t.slice(0, -1))
            : t === file.mimeType,
    );
    return ok ? 'ok' : 'type';
}

/** The body of a new ticket (trimmed; context and attachments optional). */
export function newTicketBody(input: {
    category: string;
    subject: string;
    description: string;
    priority?: Schemas['SupportPriority'];
    attachmentIds: string[];
    context?: Schemas['SupportClientContext'];
}): Schemas['CreateSupportTicketRequest'] {
    return {
        category: input.category,
        subject: input.subject.trim().slice(0, 200),
        description: input.description.trim().slice(0, 20000),
        ...(input.priority && input.priority !== 'normal'
            ? { priority: input.priority }
            : {}),
        ...(input.attachmentIds.length
            ? { attachment_ids: input.attachmentIds.slice(0, 10) }
            : {}),
        ...(input.context ? { context: input.context } : {}),
    };
}

function useTicketMutation<A>(
    fn: (
        api: ReturnType<typeof useApi>['api'],
        args: A,
    ) => Promise<TicketDetail>,
) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (args: A) => fn(api, args),
        onSuccess: (t) => {
            qc.setQueryData(supportKeys.ticket(ws.id, t.id), t);
            void qc.invalidateQueries({ queryKey: supportKeys.all(ws.id) });
        },
    });
}

export function useCreateTicket() {
    return useTicketMutation(
        async (api, body: Schemas['CreateSupportTicketRequest']) =>
            (
                await unwrap(
                    api.POST('/support/tickets', {
                        body,
                        headers: { 'User-Agent': supportUserAgent() },
                    }),
                )
            ).data,
    );
}

export function useReplyTicket(id: string) {
    return useTicketMutation(
        async (api, body: Schemas['SupportReplyRequest']) =>
            (
                await unwrap(
                    api.POST('/support/tickets/{ticketId}/messages', {
                        params: { path: { ticketId: id } },
                        body,
                    }),
                )
            ).data,
    );
}

export function useCloseTicket(id: string) {
    return useTicketMutation(
        async (api, close: boolean) =>
            (
                await unwrap(
                    close
                        ? api.POST('/support/tickets/{ticketId}/close', {
                              params: { path: { ticketId: id } },
                          })
                        : api.POST('/support/tickets/{ticketId}/reopen', {
                              params: { path: { ticketId: id } },
                          }),
                )
            ).data,
    );
}

export function useRateTicket(id: string) {
    return useTicketMutation(
        async (api, body: Schemas['SupportRatingRequest']) =>
            (
                await unwrap(
                    api.PUT('/support/tickets/{ticketId}/rating', {
                        params: { path: { ticketId: id } },
                        body,
                    }),
                )
            ).data,
    );
}

export function useSendFeedback() {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (body: Schemas['CreateFeedbackRequest']) =>
            (
                await unwrap(
                    api.POST('/support/feedback', {
                        body,
                        headers: { 'User-Agent': supportUserAgent() },
                    }),
                )
            ).data,
    });
}

/** A ticket in this status may be rated (resolved or closed, not yet rated). */
export function canRate(t: Ticket): boolean {
    return t.can_reply && (t.status === 'resolved' || t.status === 'closed');
}

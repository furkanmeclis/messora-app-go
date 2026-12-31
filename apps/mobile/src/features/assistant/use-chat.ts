import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '@/api/errors';
import { useApi } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';

import {
    assistantKeys,
    useAssistantInfo,
    useAssistantThread,
    useCreateThread,
} from './api';
import {
    applyEvent,
    emptyLive,
    localUserMessage,
    messageText,
    type AssistantFile,
    type LiveState,
} from './logic';
import { DONE_MS, endedWell } from './ora-state';
import { streamAssistant } from './stream';
import { contentLocale } from '@/i18n/config';
import { finishedWork } from '@/features/feedback/logic';

/**
 * One chat with the assistant: the stored messages, the run streaming into
 * them, sending, approving or denying a write tool, and stopping. Leaving
 * the screen aborts the stream (the API keeps what was produced).
 */
export function useAssistantChat(
    threadId: string | undefined,
    onThreadCreated?: (id: string) => void,
    /** Ora finished a piece of work (not on every answer). */
    onWorked?: () => void,
) {
    const { ws } = useApi();
    const { locale, intl } = useI18n();
    const qc = useQueryClient();
    const thread = useAssistantThread(threadId);
    const create = useCreateThread();
    // A server from before the files refuses a field it does not know: the
    // files' language goes only to one that takes files.
    const takesFiles = !!useAssistantInfo().data?.limits.max_files;
    const language = useMemo(
        () => ({
            locale: contentLocale(locale),
            ...(takesFiles ? { file_locale: locale } : {}),
        }),
        [locale, takesFiles],
    );
    const [live, setLive] = useState<LiveState>(emptyLive);
    const [running, setRunning] = useState(false);
    // A run just ended well: Ora's icon says so for a moment.
    const [done, setDone] = useState(false);
    useEffect(() => {
        if (!done) return;
        const timer = setTimeout(() => setDone(false), DONE_MS);
        return () => clearTimeout(timer);
    }, [done]);
    const abort = useRef<AbortController | null>(null);
    const current = useRef(threadId);
    const onWorkedRef = useRef(onWorked);
    useEffect(() => {
        onWorkedRef.current = onWorked;
    });

    // The stored thread replaces the live state when it (re)loads, unless a
    // run is streaming into it right now.
    useEffect(() => {
        if (thread.data && !abort.current)
            setLive({
                messages: thread.data.messages,
                streaming: null,
                error: null,
            });
    }, [thread.data]);

    useEffect(() => {
        if (current.current !== threadId) {
            current.current = threadId;
            if (!abort.current) setLive(emptyLive);
        }
    }, [threadId]);

    useEffect(() => () => abort.current?.abort(), []);

    const run = useCallback(
        async (id: string, path: string, body: unknown) => {
            const ctrl = new AbortController();
            abort.current = ctrl;
            let worked = false;
            setRunning(true);
            try {
                await streamAssistant({
                    origin: ws.origin,
                    sessionId: ws.id,
                    path,
                    body,
                    locale: intl,
                    signal: ctrl.signal,
                    onEvents: (events) => {
                        if (events.some(endedWell)) setDone(true);
                        worked ||= events.some(
                            (e) =>
                                e.event === 'done' &&
                                finishedWork(e.data.message),
                        );
                        setLive((s) => {
                            const next = events.reduce(applyEvent, s);
                            const done = events.find((e) => e.event === 'done');
                            if (done && done.event === 'done') {
                                const text = messageText(done.data.message);
                                if (text)
                                    AccessibilityInfo.announceForAccessibility(
                                        text.slice(0, 600),
                                    );
                            }
                            return next;
                        });
                    },
                });
            } catch (err) {
                if (!ctrl.signal.aborted)
                    setLive((s) => ({
                        ...s,
                        messages: s.messages.filter(
                            (m) => !m.id.startsWith('local-'),
                        ),
                        streaming: null,
                        error:
                            err instanceof ApiError
                                ? { code: err.code, message: err.message }
                                : { code: 'network', message: '' },
                    }));
            } finally {
                if (abort.current === ctrl) abort.current = null;
                setRunning(false);
                setLive((s) => ({ ...s, streaming: null }));
                if (worked && !ctrl.signal.aborted) onWorkedRef.current?.();
                void qc.invalidateQueries({
                    queryKey: assistantKeys.threads(ws.id),
                });
                // The stored thread is the truth after a run (a stopped run
                // keeps what was produced). Re-reading also cancels a read
                // that started during the run and would bring older data.
                void qc.invalidateQueries({
                    queryKey: assistantKeys.thread(ws.id, id),
                });
            }
        },
        [ws.origin, ws.id, intl, qc],
    );

    const send = useCallback(
        async (text: string, files: AssistantFile[] = []) => {
            const body = text.trim();
            if ((!body && !files.length) || running) return;
            let id = threadId;
            setLive((s) => ({
                ...s,
                error: null,
                messages: [...s.messages, localUserMessage(body, files)],
            }));
            if (!id) {
                try {
                    id = (await create.mutateAsync(undefined)).id;
                } catch (err) {
                    setLive((s) => ({
                        ...s,
                        messages: s.messages.filter(
                            (m) => !m.id.startsWith('local-'),
                        ),
                        error:
                            err instanceof ApiError
                                ? { code: err.code, message: err.message }
                                : { code: 'network', message: '' },
                    }));
                    return;
                }
                current.current = id;
                onThreadCreated?.(id);
            }
            await run(id, `/assistant/threads/${id}/messages`, {
                text: body,
                ...(files.length ? { file_ids: files.map((f) => f.id) } : {}),
                ...language,
                page: '/mobile',
            });
        },
        [running, threadId, create, onThreadCreated, run, language],
    );

    const decide = useCallback(
        (callId: string, approve: boolean) => {
            const id = threadId ?? current.current;
            if (!id || running) return;
            void run(
                id,
                `/assistant/threads/${id}/tool-calls/${encodeURIComponent(callId)}`,
                {
                    approve,
                    ...language,
                },
            );
        },
        [threadId, running, run, language],
    );

    const answer = useCallback(
        (questionId: string, optionIds: string[], other: string) => {
            const id = threadId ?? current.current;
            if (!id || running) return;
            void run(
                id,
                `/assistant/threads/${id}/questions/${encodeURIComponent(questionId)}/answer`,
                {
                    option_ids: optionIds,
                    ...(other ? { other } : {}),
                    ...language,
                    page: '/mobile',
                },
            );
        },
        [threadId, running, run, language],
    );

    const stop = useCallback(() => abort.current?.abort(), []);

    return {
        live,
        running,
        done,
        loading: Boolean(threadId) && thread.isPending,
        loadError: thread.error,
        send,
        decide,
        answer,
        stop,
    };
}

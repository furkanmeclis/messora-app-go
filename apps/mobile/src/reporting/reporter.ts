import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { appVersionHeaders } from '@/api/app-version';
import type { Schemas } from '@/api/client';
import { apiBaseUrl } from '@/api/host';

import { messoraNative } from '../../modules/messora-native';

import { reportInstallId } from './install-id';
import { routePattern, scrubStack, scrubText } from './scrub';

/**
 * Messora's own crash and error reporting (docs/MOBILE.md, "Crash and
 * error reports"; the API contract is docs/MOBILE-101.md). JavaScript
 * errors and native crashes go into a small persistent queue and are sent
 * to `POST /mobile/error-reports` at launch and when the app returns to
 * the foreground, in batches of up to 20. No personal data: route
 * patterns, scrubbed text, a random installation ID.
 */

export type ErrorReport = Schemas['MobileErrorReport'];
export type ReportKind = ErrorReport['kind'];

const QUEUE_KEY = 'messora.reports.queue.v1';
export const MAX_QUEUE = 50;
export const BATCH = 20;
const MAX_BREADCRUMBS = 30;
const SEND_TIMEOUT_MS = 10_000;
/** The same error again within this window is not queued again. */
const REPEAT_MS = 60_000;

let breadcrumbs: string[] = [];
let screen: string | undefined;
let signedIn = false;
let queue: ErrorReport[] | null = null;
let sending = false;
const recent = new Map<string, number>();

/** The route the person is on (a pattern, never ids or queries). */
export function setScreen(path: string) {
    const pattern = routePattern(path);
    if (pattern === screen) return;
    screen = pattern;
    breadcrumbs = [...breadcrumbs, pattern].slice(-MAX_BREADCRUMBS);
}

export function setSignedIn(value: boolean) {
    signedIn = value;
}

/** Name, message and stack of anything thrown. */
export function errorParts(error: unknown): {
    name: string;
    message: string;
    stack?: string;
} {
    if (error instanceof Error)
        return {
            name: error.name || 'Error',
            message: error.message ?? '',
            stack: error.stack,
        };
    if (typeof error === 'string') return { name: 'Error', message: error };
    try {
        return { name: 'NonError', message: JSON.stringify(error) ?? '' };
    } catch {
        return { name: 'NonError', message: String(error) };
    }
}

function deviceModel(): string | undefined {
    const m =
        Platform.OS === 'ios'
            ? (Device.modelId ?? Device.modelName)
            : [Device.manufacturer, Device.modelName].filter(Boolean).join(' ');
    return m ? String(m).slice(0, 100) : undefined;
}

/** A report with the app's and the device's facts filled in. */
export async function buildReport(
    kind: ReportKind,
    parts: { name: string; message?: string; stack?: string },
    extra: Partial<ErrorReport> = {},
): Promise<ErrorReport> {
    const embedded = Updates.isEmbeddedLaunch;
    return {
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        app_version: (Application.nativeApplicationVersion ?? '0.0.0').slice(
            0,
            40,
        ),
        build_number: Application.nativeBuildVersion?.slice(0, 40),
        update_id: embedded ? null : (Updates.updateId ?? null),
        runtime_version: Updates.runtimeVersion?.slice(0, 64),
        os_version: (Device.osVersion ?? String(Platform.Version)).slice(0, 40),
        device_model: deviceModel(),
        locale: getLocales()[0]?.languageTag?.slice(0, 20),
        kind,
        name: scrubText(parts.name || 'Error', 200),
        message: scrubText(parts.message ?? '', 1000),
        stack: parts.stack ? scrubStack(parts.stack, 32_000) : undefined,
        screen,
        breadcrumbs: [...breadcrumbs],
        occurred_at: new Date().toISOString(),
        install_id: await reportInstallId(),
        signed_in: signedIn,
        ...extra,
    };
}

async function loadQueue(): Promise<ErrorReport[]> {
    if (queue) return queue;
    try {
        const raw = await AsyncStorage.getItem(QUEUE_KEY);
        const v = raw ? (JSON.parse(raw) as unknown) : [];
        queue = Array.isArray(v) ? (v as ErrorReport[]) : [];
    } catch {
        queue = [];
    }
    return queue;
}

async function saveQueue(items: ErrorReport[]) {
    queue = items.slice(-MAX_QUEUE);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue)).catch(
        () => undefined,
    );
}

/** Adds reports to the queue; the oldest go beyond 50. */
export async function enqueue(...reports: ErrorReport[]) {
    if (!reports.length) return;
    await saveQueue([...(await loadQueue()), ...reports]);
}

/** Reports an error (caught, or from an error boundary). Never throws. */
export async function captureError(
    error: unknown,
    kind: ReportKind = 'js_error',
): Promise<void> {
    try {
        const parts = errorParts(error);
        const key = `${kind}|${parts.name}|${parts.message}`;
        const now = Date.now();
        const last = recent.get(key);
        if (last !== undefined && now - last < REPEAT_MS) return;
        recent.set(key, now);
        await enqueue(await buildReport(kind, parts));
    } catch {
        // Reporting must never break the app.
    }
}

/** Native crashes and ANRs recorded since the last launch. */
export async function collectNativeCrashes(): Promise<void> {
    try {
        const found = (await messoraNative?.takeNativeCrashReports()) ?? [];
        const reports: ErrorReport[] = [];
        for (const c of found) {
            reports.push(
                await buildReport(
                    c.kind,
                    { name: c.name, message: c.message, stack: c.stack },
                    {
                        occurred_at: c.occurred_at,
                        // The crash happened in an earlier session.
                        screen: undefined,
                        breadcrumbs: [],
                        ...(c.build_number
                            ? { build_number: c.build_number.slice(0, 40) }
                            : {}),
                        ...(c.os_version ? { os_version: c.os_version } : {}),
                        ...(c.device_model
                            ? { device_model: c.device_model }
                            : {}),
                    },
                ),
            );
        }
        await enqueue(...reports);
    } catch {
        // Nothing to report.
    }
}

/**
 * Sends the queue in batches of 20. A batch the server accepted, or one it
 * will never accept (413, 422), leaves the queue; on any other failure the
 * rest waits for the next launch or foreground. Never retries in a loop.
 */
export async function flushReports(
    origin: string,
    fetchFn: typeof globalThis.fetch = globalThis.fetch,
): Promise<void> {
    if (sending) return;
    sending = true;
    try {
        let items = await loadQueue();
        while (items.length) {
            const batch = items.slice(0, BATCH);
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
            let status = 0;
            try {
                const res = await fetchFn(
                    `${apiBaseUrl(origin)}/mobile/error-reports`,
                    {
                        method: 'POST',
                        headers: {
                            Accept: 'application/json',
                            'Content-Type': 'application/json',
                            ...appVersionHeaders(),
                        },
                        body: JSON.stringify({ reports: batch }),
                        signal: controller.signal,
                    },
                );
                status = res.status;
            } catch {
                status = 0;
            } finally {
                clearTimeout(timer);
            }
            const done =
                (status >= 200 && status < 300) ||
                status === 413 ||
                status === 422;
            if (!done) break;
            items = (await loadQueue()).filter((r) => !batch.includes(r));
            await saveQueue(items);
        }
    } finally {
        sending = false;
    }
}

type Handler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsType = {
    getGlobalHandler(): Handler;
    setGlobalHandler(h: Handler): void;
};

let installed = false;

/**
 * The global JavaScript error handler and unhandled promise rejections.
 * A fatal error is written to the queue before the app ends (sent at the
 * next launch).
 */
export function installGlobalHandlers() {
    if (installed) return;
    installed = true;
    const utils = (globalThis as { ErrorUtils?: ErrorUtilsType }).ErrorUtils;
    if (utils) {
        const previous = utils.getGlobalHandler();
        utils.setGlobalHandler((error, isFatal) => {
            if (!isFatal) {
                void captureError(error, 'js_error');
                previous(error, isFatal);
                return;
            }
            // Give the queue a moment to reach storage, then let the
            // default handler end the app as before.
            let ended = false;
            const done = () => {
                if (ended) return;
                ended = true;
                previous(error, isFatal);
            };
            const timer = setTimeout(done, 1500);
            void captureError(error, 'js_fatal').finally(() => {
                clearTimeout(timer);
                done();
            });
        });
    }
    const hermes = (
        globalThis as {
            HermesInternal?: {
                enablePromiseRejectionTracker?: (o: {
                    allRejections: boolean;
                    onUnhandled: (id: number, error: unknown) => void;
                    onHandled?: (id: number) => void;
                }) => void;
            };
        }
    ).HermesInternal;
    // In development React Native tracks rejections itself (LogBox).
    if (!__DEV__ && hermes?.enablePromiseRejectionTracker) {
        hermes.enablePromiseRejectionTracker({
            allRejections: true,
            onUnhandled: (_id, error) => void captureError(error, 'js_error'),
            onHandled: () => undefined,
        });
    }
}

/** For tests. */
export function resetReporting() {
    breadcrumbs = [];
    screen = undefined;
    signedIn = false;
    queue = null;
    sending = false;
    recent.clear();
}

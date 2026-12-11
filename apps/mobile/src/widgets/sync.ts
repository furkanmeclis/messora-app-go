// When and what the app writes to the widgets (WIDGETS.md §9–10). The
// widgets never fetch by themselves: the app fetches widget-summary for the
// active workspace, builds the props (snapshot.ts) and writes all three,
// from the foreground app and from the background push task alike.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { ApiError, createApiClient, unwrap } from '@/api/client';
import { deviceLocale, intlLocale, type Locale } from '@/i18n/config';
import { parsePreferences, type Preferences } from '@/preferences/preferences';
import { parseWorkspaceState, type Workspace } from '@/workspace/workspaces';

import { ensureWidgetImages } from './assets';
import MessoraCampaign from './campaign-widget';
import MessoraGlance from './glance-widget';
import MessoraInbox from './inbox-widget';
import {
    buildSnapshot,
    staleOf,
    type Snapshot,
    type SnapshotInput,
    type WidgetSummary,
} from './snapshot';
import { hashOf, readWidgetStore, updateWidgetStore } from './state';
import type { WidgetBase } from './types';

// Stored by WorkspaceProvider and PreferencesProvider (read-only here: the
// background task runs without React).
const WORKSPACES_KEY = 'messora.workspaces.v1';
const PREFERENCES_KEY = 'messora.preferences.v1';

/** Realtime events and actions: one write per quiet period (§9). */
export const DEBOUNCE_MS = 15_000;
/** The iOS timeline's second entry: the stale note after half an hour. */
export const STALE_AFTER_MS = 30 * 60_000;
/** An unchanged snapshot is rewritten after this, to move its stale entry. */
const REWRITE_AFTER_MS = 10 * 60_000;

/**
 * The build and update the app runs: part of each widget's hash, so a new
 * build or update (which may bring a new widget layout) redraws the widgets
 * at once instead of after the next change of data.
 */
function runningBuild(): string {
    try {
        return [
            Application.nativeApplicationVersion ?? '',
            Application.nativeBuildVersion ?? '',
            Updates.updateId ?? '',
        ].join('|');
    } catch {
        return '';
    }
}

type Context = {
    workspace: Workspace | null;
    locale: Locale;
    preferences: Preferences;
};

async function readContext(
    override?: Workspace | null,
    changed?: Partial<Preferences>,
): Promise<Context> {
    const [ws, prefs] = await Promise.all([
        AsyncStorage.getItem(WORKSPACES_KEY).catch(() => null),
        AsyncStorage.getItem(PREFERENCES_KEY).catch(() => null),
    ]);
    // A change made this moment may not be in storage yet.
    const preferences = { ...parsePreferences(prefs), ...changed };
    const state = parseWorkspaceState(ws);
    const workspace =
        override !== undefined
            ? override
            : (state.workspaces.find((w) => w.id === state.activeId) ?? null);
    const locale =
        preferences.locale === 'system'
            ? deviceLocale(getLocales())
            : preferences.locale;
    return { workspace, locale, preferences };
}

/** The last summary of the shown workspace (rewrites without a fetch). */
let cache: { workspaceId: string; summary: WidgetSummary } | null = null;

/**
 * A copy without null or undefined values, at any depth: expo-widgets
 * writes props to UserDefaults, where an NSNull throws and stops the app.
 */
export function withoutNulls<T>(value: T): T {
    if (Array.isArray(value))
        return value
            .filter((v) => v !== null && v !== undefined)
            .map((v) => withoutNulls(v)) as T;
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value)) {
            if (v !== null && v !== undefined) out[k] = withoutNulls(v);
        }
        return out as T;
    }
    return value;
}

/** Writes one widget: a timeline with the stale entry on iOS (§9). */
function writeWidget<P extends WidgetBase>(
    name: string,
    widget: {
        updateTimeline: (e: { date: Date; props: P }[]) => void;
        updateSnapshot: (p: P) => void;
    } | null,
    props: P,
    now: number,
    written: Record<string, { hash: string; at: number }>,
    force: boolean,
): boolean {
    if (!widget) return false;
    // "Updated 14:32" changes with every fetch; it alone is no reason to
    // spend WidgetKit's reload budget.
    const hash = hashOf({
        ...props,
        updated: '',
        updatedStale: '',
        build: runningBuild(),
    });
    const last = written[name];
    if (!force && last?.hash === hash && now - last.at < REWRITE_AFTER_MS)
        return false;
    // Native storage (UserDefaults, SharedPreferences) takes no nulls.
    props = withoutNulls(props);
    if (Platform.OS === 'ios') {
        widget.updateTimeline([
            { date: new Date(now), props },
            {
                date: new Date(now + STALE_AFTER_MS),
                props: withoutNulls(staleOf(props)),
            },
        ]);
    } else {
        widget.updateSnapshot(props);
    }
    written[name] = { hash, at: now };
    return true;
}

async function writeAll(
    snapshot: Snapshot,
    now: number,
    patch: { shownWorkspace: string | null; shownHasData: boolean },
    force = false,
) {
    const store = await readWidgetStore();
    const written = { ...(store.written ?? {}) };
    try {
        writeWidget('inbox', MessoraInbox, snapshot.inbox, now, written, force);
        writeWidget(
            'campaign',
            MessoraCampaign,
            snapshot.campaign,
            now,
            written,
            force,
        );
        writeWidget(
            'glance',
            MessoraGlance,
            snapshot.glance,
            now,
            written,
            force,
        );
    } finally {
        await updateWidgetStore((s) => ({
            ...s,
            written,
            shownWorkspace: patch.shownWorkspace,
            shownHasData: patch.shownHasData,
        }));
    }
}

function clientOf(ws: Workspace, locale: Locale) {
    return createApiClient({
        origin: ws.origin,
        sessionId: ws.id,
        locale: intlLocale(locale),
    });
}

/**
 * The privacy switch's first value: the push previews setting (§8). Null
 * when it could not be read; the widgets hide names until it can.
 */
async function previewsDefault(
    ws: Workspace,
    locale: Locale,
): Promise<boolean | null> {
    try {
        const res = await unwrap(
            clientOf(ws, locale).GET('/me/notification-preferences'),
        );
        return res.data.mobile_previews === true;
    } catch {
        return null;
    }
}

/** Tells the workspace this device shows widgets (silent refresh pushes). */
async function reportEnabled(ws: Workspace, locale: Locale) {
    const store = await readWidgetStore();
    if (store.reported?.[ws.id] === true) return;
    try {
        await unwrap(
            clientOf(ws, locale).PUT('/mobile/device', {
                body: { widgets_enabled: true },
            }),
        );
        await updateWidgetStore((s) => ({
            ...s,
            reported: { ...(s.reported ?? {}), [ws.id]: true },
        }));
    } catch {
        // Next successful write tries again.
    }
}

export type RefreshOptions = {
    /** Fetch widget-summary (false: rewrite from the last summary). */
    fetch?: boolean;
    /** The workspace to show; default: the active one in storage. */
    workspace?: Workspace | null;
    /** Write even when nothing changed. */
    force?: boolean;
    /** A push of this workspace (tenant id): skip when another is shown. */
    onlyTenant?: string;
    /** Preferences changed this moment (language, app lock). */
    preferences?: Partial<Preferences>;
};

export type RefreshResult =
    'written' | 'signedOut' | 'error' | 'kept' | 'skipped';

async function run(opts: RefreshOptions): Promise<RefreshResult> {
    const now = Date.now();
    const ctx = await readContext(opts.workspace, opts.preferences);
    const store = await readWidgetStore();
    const img = await ensureWidgetImages();
    const ws = ctx.workspace;
    const input = (
        status: SnapshotInput['status'],
        summary: WidgetSummary | null,
        showContent: boolean,
    ): SnapshotInput => ({
        status,
        summary,
        locale: ctx.locale,
        workspace: ws ? { name: ws.name, tenantId: ws.tenantId } : null,
        showContent,
        appLock: ctx.preferences.biometricLock,
        now,
        img,
    });

    if (opts.onlyTenant && ws?.tenantId && ws.tenantId !== opts.onlyTenant)
        return 'skipped';

    if (!ws || !ws.signedIn) {
        cache = null;
        await writeAll(buildSnapshot(input('signedOut', null, false)), now, {
            shownWorkspace: null,
            shownHasData: false,
        });
        return 'signedOut';
    }

    // Another workspace: never show A's data under B's name (§10).
    let hasData = store.shownHasData === true;
    if (store.shownWorkspace !== ws.id) {
        cache = null;
        hasData = false;
        await writeAll(buildSnapshot(input('placeholder', null, false)), now, {
            shownWorkspace: ws.id,
            shownHasData: false,
        });
    }

    let summary = cache && cache.workspaceId === ws.id ? cache.summary : null;
    if (opts.fetch || !summary) {
        try {
            summary = (
                await unwrap(
                    clientOf(ws, ctx.locale).GET('/mobile/widget-summary'),
                )
            ).data;
            cache = { workspaceId: ws.id, summary };
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                cache = null;
                await writeAll(
                    buildSnapshot(input('signedOut', null, false)),
                    now,
                    { shownWorkspace: null, shownHasData: false },
                );
                return 'signedOut';
            }
            // Keep good data and let it go stale (§7).
            if (hasData) return 'kept';
            await writeAll(buildSnapshot(input('error', null, false)), now, {
                shownWorkspace: ws.id,
                shownHasData: false,
            });
            return 'error';
        }
    }

    let showContent = store.showContent;
    if (showContent === undefined) {
        const fromPreviews = await previewsDefault(ws, ctx.locale);
        if (fromPreviews !== null) {
            showContent = fromPreviews;
            await updateWidgetStore((s) =>
                s.showContent === undefined
                    ? { ...s, showContent: fromPreviews }
                    : s,
            );
        }
    }

    await writeAll(
        buildSnapshot(input('ok', summary, showContent === true)),
        now,
        { shownWorkspace: ws.id, shownHasData: true },
        opts.force,
    );
    await reportEnabled(ws, ctx.locale);
    return 'written';
}

// One refresh at a time; later callers wait for the running one.
let chain: Promise<unknown> = Promise.resolve();

/** Fetches (by default) and writes the widgets now. Never throws. */
export function refreshWidgets(
    opts: RefreshOptions = {},
): Promise<RefreshResult> {
    const next = chain.then(() =>
        run({ fetch: true, ...opts }).catch(() => 'skipped' as const),
    );
    chain = next;
    return next;
}

let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * A refresh after things settle: realtime events, actions, pushes while the
 * app runs (§9). Calls within the delay fold into one.
 */
export function scheduleWidgetRefresh(delay = DEBOUNCE_MS) {
    if (timer) return;
    timer = setTimeout(() => {
        timer = null;
        void refreshWidgets();
    }, delay);
}

/** Language, app lock or the privacy switch changed: rewrite, no fetch. */
export function rewriteWidgets(
    preferences?: Partial<Preferences>,
): Promise<RefreshResult> {
    return refreshWidgets({ fetch: false, force: true, preferences });
}

/**
 * The person opened another workspace (switcher, sign-in, push): its
 * placeholder first, then its data (§10).
 */
export function widgetsShowWorkspace(ws: Workspace): Promise<RefreshResult> {
    return refreshWidgets({ workspace: ws });
}

/**
 * A session ended (sign-out, sign-out everywhere, account deleted, refresh
 * refused). When the widgets show that workspace they go to the
 * signed-out state; the next refresh shows whatever is active then.
 */
export async function widgetsSessionEnded(workspaceId: string) {
    const store = await readWidgetStore();
    await updateWidgetStore((s) => ({
        ...s,
        reported: { ...(s.reported ?? {}), [workspaceId]: false },
    }));
    if (store.shownWorkspace !== workspaceId) return;
    if (cache?.workspaceId === workspaceId) cache = null;
    await refreshWidgets({ workspace: null });
}

/** "Show names and messages in widgets" (Settings › Notifications). */
export async function readShowContent(): Promise<boolean | undefined> {
    return (await readWidgetStore()).showContent;
}

export async function setShowContent(value: boolean) {
    await updateWidgetStore((s) => ({ ...s, showContent: value }));
    await rewriteWidgets();
}

/** Tests: forget the in-memory summary and timers. */
export function resetWidgetSyncForTests() {
    cache = null;
    if (timer) clearTimeout(timer);
    timer = null;
    chain = Promise.resolve();
}

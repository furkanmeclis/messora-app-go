// Imported for its side effects at the top of src/app/_layout.tsx: the
// background push task must be defined in module scope, before React, so
// the system can wake the app for a silent `widget_refresh` push (and any
// other push) and update the widgets while the app is closed (§9). Also
// starts the foreground triggers: app comes to the front, pushes while the
// app runs, and sessions ending.
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

import { sessions } from '@/auth/session';

import {
    refreshWidgets,
    scheduleWidgetRefresh,
    widgetsSessionEnded,
} from './sync';

export const WIDGET_REFRESH_TASK = 'messora-widget-refresh';
/** iOS gives a woken app about 30 s; stay well inside it. */
const BUDGET_MS = 18_000;

type Payload = Record<string, unknown> | null | undefined;

/** The `tenant_id` of a push, wherever the platform put the data. */
export function pushTenant(payload: Payload): string | null {
    if (!payload || typeof payload !== 'object') return null;
    const candidates: unknown[] = [payload];
    const data = (payload as { data?: unknown }).data;
    if (data && typeof data === 'object') {
        candidates.push(data);
        const raw = (data as { dataString?: unknown }).dataString;
        if (typeof raw === 'string') {
            try {
                candidates.push(JSON.parse(raw));
            } catch {
                // Not JSON: no tenant.
            }
        }
        candidates.push((data as { body?: unknown }).body);
    }
    candidates.push((payload as { body?: unknown }).body);
    for (const c of candidates) {
        const id =
            c && typeof c === 'object'
                ? (c as { tenant_id?: unknown }).tenant_id
                : undefined;
        if (typeof id === 'string' && id) return id;
    }
    return null;
}

function withinBudget<T>(p: Promise<T>): Promise<T | 'timeout'> {
    return new Promise((resolve) => {
        const t = setTimeout(() => resolve('timeout'), BUDGET_MS);
        p.then(
            (v) => {
                clearTimeout(t);
                resolve(v);
            },
            () => {
                clearTimeout(t);
                resolve('timeout');
            },
        );
    });
}

TaskManager.defineTask<Payload>(
    WIDGET_REFRESH_TASK,
    async ({ data, error }) => {
        if (error || !data)
            return Notifications.BackgroundNotificationTaskResult.NoData;
        // Android also runs the task for a tap on a notification's action.
        if ('actionIdentifier' in data)
            return Notifications.BackgroundNotificationTaskResult.NoData;
        if (AppState.currentState === 'active') {
            scheduleWidgetRefresh(1_000);
            return Notifications.BackgroundNotificationTaskResult.NoData;
        }
        const result = await withinBudget(
            refreshWidgets({ onlyTenant: pushTenant(data) ?? undefined }),
        );
        return result === 'written'
            ? Notifications.BackgroundNotificationTaskResult.NewData
            : result === 'timeout' || result === 'skipped'
              ? Notifications.BackgroundNotificationTaskResult.Failed
              : Notifications.BackgroundNotificationTaskResult.NoData;
    },
);

void Notifications.registerTaskAsync?.(WIDGET_REFRESH_TASK)?.catch(
    () => undefined,
);

// The app comes to the front: always write (§9). It goes to the back:
// rewrite from the last summary when the language, app lock or the privacy
// switch changed meanwhile, so the home screen never shows names the
// person just chose to hide (an unchanged snapshot is not written again).
AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshWidgets();
    else if (state === 'background') void refreshWidgets({ fetch: false });
});

// A push while the app runs (and a background task fallback on platforms
// that deliver it here).
Notifications.addNotificationReceivedListener?.(() =>
    scheduleWidgetRefresh(1_000),
);

// Sign-out, sign-out everywhere, account deletion, a refused refresh.
sessions.onSignedOut((id) => void widgetsSessionEnded(id));

// The first start of the app process.
if (AppState.currentState === 'active') void refreshWidgets();

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';

import { wsKey } from '@/api/query';
import { clearSession } from '@/auth/token-store';

/** A workspace this device knows: where it lives and what it is called. */
export type Workspace = {
    host: string;
    origin: string;
    name: string;
    addedAt: string;
};

export type WorkspaceState = {
    workspaces: Workspace[];
    activeHost: string | null;
};

export const emptyState: WorkspaceState = { workspaces: [], activeHost: null };

const STORAGE_KEY = 'messora.workspaces.v1';

/** Adds or refreshes a workspace and makes it the active one. */
export function addWorkspace(
    state: WorkspaceState,
    ws: Workspace,
): WorkspaceState {
    const rest = state.workspaces.filter((w) => w.host !== ws.host);
    return { workspaces: [...rest, ws], activeHost: ws.host };
}

/** Removes a workspace; the active one falls back to the first left. */
export function removeWorkspace(
    state: WorkspaceState,
    host: string,
): WorkspaceState {
    const workspaces = state.workspaces.filter((w) => w.host !== host);
    const activeHost =
        state.activeHost === host
            ? (workspaces[0]?.host ?? null)
            : state.activeHost;
    return { workspaces, activeHost };
}

export function switchWorkspace(
    state: WorkspaceState,
    host: string,
): WorkspaceState {
    return state.workspaces.some((w) => w.host === host)
        ? { ...state, activeHost: host }
        : state;
}

export function parseWorkspaceState(raw: string | null): WorkspaceState {
    if (!raw) return emptyState;
    try {
        const v = JSON.parse(raw) as Partial<WorkspaceState>;
        const workspaces = (
            Array.isArray(v.workspaces) ? v.workspaces : []
        ).filter(
            (w): w is Workspace =>
                !!w &&
                typeof w.host === 'string' &&
                typeof w.origin === 'string' &&
                typeof w.name === 'string',
        );
        const activeHost = workspaces.some((w) => w.host === v.activeHost)
            ? (v.activeHost as string)
            : (workspaces[0]?.host ?? null);
        return { workspaces, activeHost };
    } catch {
        return emptyState;
    }
}

type Ctx = WorkspaceState & {
    ready: boolean;
    active: Workspace | null;
    add: (ws: Workspace) => void;
    remove: (host: string) => Promise<void>;
    switchTo: (host: string) => void;
};

const WorkspaceContext = createContext<Ctx | null>(null);

export function WorkspaceProvider({
    children,
    initial,
}: {
    children: ReactNode;
    /** Skips storage (tests). */
    initial?: WorkspaceState;
}) {
    const queryClient = useQueryClient();
    const [state, setState] = useState<WorkspaceState>(initial ?? emptyState);
    const [ready, setReady] = useState(Boolean(initial));

    useEffect(() => {
        if (initial) return;
        let alive = true;
        AsyncStorage.getItem(STORAGE_KEY)
            .then((raw) => alive && setState(parseWorkspaceState(raw)))
            .catch(() => undefined)
            .finally(() => alive && setReady(true));
        return () => {
            alive = false;
        };
    }, [initial]);

    const update = useCallback((fn: (s: WorkspaceState) => WorkspaceState) => {
        setState((prev) => {
            const next = fn(prev);
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(
                () => undefined,
            );
            return next;
        });
    }, []);

    const add = useCallback(
        (ws: Workspace) => update((s) => addWorkspace(s, ws)),
        [update],
    );
    const switchTo = useCallback(
        (host: string) => update((s) => switchWorkspace(s, host)),
        [update],
    );
    const remove = useCallback(
        async (host: string) => {
            update((s) => removeWorkspace(s, host));
            queryClient.removeQueries({ queryKey: wsKey(host) });
            await clearSession(host).catch(() => undefined);
        },
        [update, queryClient],
    );

    const value = useMemo<Ctx>(
        () => ({
            ...state,
            ready,
            active:
                state.workspaces.find((w) => w.host === state.activeHost) ??
                null,
            add,
            remove,
            switchTo,
        }),
        [state, ready, add, remove, switchTo],
    );
    return (
        <WorkspaceContext.Provider value={value}>
            {children}
        </WorkspaceContext.Provider>
    );
}

export function useWorkspaces(): Ctx {
    const ctx = useContext(WorkspaceContext);
    if (!ctx) throw new Error('useWorkspaces outside WorkspaceProvider');
    return ctx;
}

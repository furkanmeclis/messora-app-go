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
import { sessions } from '@/auth/session';

/**
 * A workspace this device knows: where it lives, what it is called and
 * whether this installation is signed in to it. Several workspaces can
 * share a host (the shared app host), so each has its own id: the session
 * key in the keychain and the scope of its cached data.
 */
export type Workspace = {
    id: string;
    host: string;
    origin: string;
    name: string;
    tenantId?: string;
    slug?: string;
    logoUrl?: string | null;
    /** Who is signed in (shown in the switcher and Settings). */
    user?: { id: string; name: string; email: string };
    signedIn: boolean;
    addedAt: string;
};

export type WorkspaceState = {
    workspaces: Workspace[];
    activeId: string | null;
};

export const emptyState: WorkspaceState = { workspaces: [], activeId: null };

const STORAGE_KEY = 'messora.workspaces.v1';

/** The id of a workspace: its host, plus its tenant once known. */
export function workspaceId(host: string, tenantId?: string): string {
    return tenantId ? `${host}~${tenantId}` : host;
}

/** Adds or refreshes a workspace and makes it the active one. */
export function addWorkspace(
    state: WorkspaceState,
    ws: Workspace,
): WorkspaceState {
    // A host added before sign-in is replaced by its signed-in workspace.
    const rest = state.workspaces.filter(
        (w) => w.id !== ws.id && !(w.id === ws.host && !w.tenantId),
    );
    return { workspaces: [...rest, ws], activeId: ws.id };
}

/** Removes a workspace; the active one falls back to the first left. */
export function removeWorkspace(
    state: WorkspaceState,
    id: string,
): WorkspaceState {
    const workspaces = state.workspaces.filter((w) => w.id !== id);
    const activeId =
        state.activeId === id ? (workspaces[0]?.id ?? null) : state.activeId;
    return { workspaces, activeId };
}

export function switchWorkspace(
    state: WorkspaceState,
    id: string,
): WorkspaceState {
    return state.workspaces.some((w) => w.id === id)
        ? { ...state, activeId: id }
        : state;
}

export function patchWorkspace(
    state: WorkspaceState,
    id: string,
    patch: Partial<Omit<Workspace, 'id'>>,
): WorkspaceState {
    if (!state.workspaces.some((w) => w.id === id)) return state;
    return {
        ...state,
        workspaces: state.workspaces.map((w) =>
            w.id === id ? { ...w, ...patch } : w,
        ),
    };
}

type StoredWorkspace = Partial<Workspace> & {
    host?: unknown;
    origin?: unknown;
    name?: unknown;
};

/**
 * Reads stored workspaces. Entries of the first app version (host only,
 * keyed by `activeHost`) are kept as signed-out workspaces of that host.
 */
export function parseWorkspaceState(raw: string | null): WorkspaceState {
    if (!raw) return emptyState;
    try {
        const v = JSON.parse(raw) as {
            workspaces?: StoredWorkspace[];
            activeId?: unknown;
            activeHost?: unknown;
        };
        const workspaces: Workspace[] = [];
        for (const w of Array.isArray(v.workspaces) ? v.workspaces : []) {
            if (
                !w ||
                typeof w.host !== 'string' ||
                typeof w.origin !== 'string' ||
                typeof w.name !== 'string'
            )
                continue;
            workspaces.push({
                ...w,
                id: typeof w.id === 'string' && w.id ? w.id : w.host,
                host: w.host,
                origin: w.origin,
                name: w.name,
                signedIn: w.signedIn === true,
                addedAt:
                    typeof w.addedAt === 'string'
                        ? w.addedAt
                        : new Date(0).toISOString(),
            });
        }
        const wanted =
            typeof v.activeId === 'string' ? v.activeId : v.activeHost;
        const activeId = workspaces.some((w) => w.id === wanted)
            ? (wanted as string)
            : (workspaces[0]?.id ?? null);
        return { workspaces, activeId };
    } catch {
        return emptyState;
    }
}

type Ctx = WorkspaceState & {
    ready: boolean;
    active: Workspace | null;
    add: (ws: Workspace) => void;
    remove: (id: string) => Promise<void>;
    switchTo: (id: string) => void;
    patch: (id: string, patch: Partial<Omit<Workspace, 'id'>>) => void;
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
            if (next !== prev)
                AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(
                    () => undefined,
                );
            return next;
        });
    }, []);

    // A session the API ended (refresh refused, device revoked on the
    // web) marks its workspace signed out; the shell asks to sign in.
    useEffect(
        () =>
            sessions.onSignedOut((id) => {
                update((s) => patchWorkspace(s, id, { signedIn: false }));
                queryClient.removeQueries({ queryKey: wsKey(id) });
            }),
        [update, queryClient],
    );

    const add = useCallback(
        (ws: Workspace) => update((s) => addWorkspace(s, ws)),
        [update],
    );
    const switchTo = useCallback(
        (id: string) => update((s) => switchWorkspace(s, id)),
        [update],
    );
    const patch = useCallback(
        (id: string, p: Partial<Omit<Workspace, 'id'>>) =>
            update((s) => patchWorkspace(s, id, p)),
        [update],
    );
    const remove = useCallback(
        async (id: string) => {
            update((s) => removeWorkspace(s, id));
            queryClient.removeQueries({ queryKey: wsKey(id) });
            await sessions.signOut(id).catch(() => undefined);
        },
        [update, queryClient],
    );

    const value = useMemo<Ctx>(
        () => ({
            ...state,
            ready,
            active:
                state.workspaces.find((w) => w.id === state.activeId) ?? null,
            add,
            remove,
            switchTo,
            patch,
        }),
        [state, ready, add, remove, switchTo, patch],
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

/** The active, signed-in workspace (inside the app shell). */
export function useActiveWorkspace(): Workspace {
    const { active } = useWorkspaces();
    if (!active) throw new Error('no active workspace');
    return active;
}

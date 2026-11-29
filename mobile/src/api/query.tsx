import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import {
    focusManager,
    onlineManager,
    QueryClient,
} from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { ApiError } from './client';

const DAY = 24 * 60 * 60 * 1000;

/** Bumping this drops every persisted cache (shape changes). */
export const CACHE_BUSTER = 'v1';

export function createQueryClient(): QueryClient {
    return new QueryClient({
        defaultOptions: {
            queries: {
                // Lists stay usable offline: serve the cache, refetch when back.
                networkMode: 'offlineFirst',
                staleTime: 30_000,
                gcTime: DAY,
                retry: (count, error) =>
                    !(
                        error instanceof ApiError &&
                        error.status < 500 &&
                        error.status !== 429
                    ) && count < 3,
            },
            mutations: { networkMode: 'online' },
        },
    });
}

/** Query keys are scoped by workspace host so workspaces never share data. */
export const wsKey = (host: string, ...rest: unknown[]) =>
    ['ws', host, ...rest] as const;

onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
        setOnline(state.isConnected !== false);
    }),
);

const persister = createAsyncStoragePersister({
    storage: AsyncStorage,
    key: 'messora.query-cache',
    throttleTime: 1000,
});

export function QueryProvider({ children }: { children: ReactNode }) {
    const [client] = useState(createQueryClient);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (status) => {
            if (Platform.OS !== 'web')
                focusManager.setFocused(status === 'active');
        });
        return () => sub.remove();
    }, []);
    return (
        <PersistQueryClientProvider
            client={client}
            persistOptions={{
                persister,
                maxAge: DAY,
                buster: CACHE_BUSTER,
                dehydrateOptions: {
                    // Only successful workspace data; never anything auth-related.
                    shouldDehydrateQuery: (q) =>
                        q.state.status === 'success' &&
                        q.queryKey[0] === 'ws' &&
                        q.meta?.persist !== false,
                },
            }}
        >
            {children}
        </PersistQueryClientProvider>
    );
}
